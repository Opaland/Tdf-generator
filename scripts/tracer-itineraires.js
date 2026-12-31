'use strict';
// Trace les étapes transcrites sur les routes d'aujourd'hui (Epic 49, issue
// #957) : les lieux routables d'une étape (pipeline/traces.js,
// pointsATracer) sont reliés par BRouter (profil vélo, altitudes
// comprises), et le résultat s'écrit dans pipeline/data/traces/<année>.json.
// Le site et l'application le lisent hors ligne ; ce script est le seul à
// appeler le réseau.
//
// Usage : node scripts/tracer-itineraires.js [--tout] [--force] [--cache-seul] [--sortie <dossier>] [--cache <dossier>] [année | année/étape …]
//   sans --force : seulement les étapes jamais tracées ou dont la
//     transcription a changé depuis (empreinte différente) ; --force
//     redemande aussi la route au réseau, sans lire le cache ;
//   --sans-second-avis : ne pas rejouer les tronçons longs avec le profil
//     voiture de BRouter (story 49.5)
//   --cache-seul : aucun appel réseau, seules les routes déjà en cache
//     sont recalculées (après un changement de méthode) ;
//   --cache : dossier où garder la route reçue, à pleine résolution (par
//     défaut data/traces-cache, hors dépôt) — changer la simplification ou
//     le pas des altitudes ne redemande rien au réseau.
//
// Une requête par étape, à la suite, 1,5 s entre deux : BRouter est un
// serveur public sans politique de débit publiée (pipeline/routing.js).
// Quand BRouter refuse une demande (« target island », lieu hors de sa
// carte), elle est découpée jusqu'au tronçon fautif, qui est routé en
// voiture par OSRM et marqué comme tel. Une panne (délai, 5xx) n'est pas
// un refus : l'étape est laissée pour la prochaine passe, jamais tracée en
// voiture faute de réponse. Un 403 ou un 429 s'attend, puis arrête la passe
// (#1197).

const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');

const T = require('../pipeline/traces');
const { haversine } = require('../pipeline/geo');

const ITIN_FILE = path.join(__dirname, '..', 'pipeline', 'data', 'stage_itineraries.json');

/** Refus de routage de BRouter (HTTP 400 avec son motif) : le réseau n'est
 * pas en cause, la demande est impossible telle quelle. */
function estRefus(err) {
  return !!(err && err.refus);
}

/**
 * Route les lieux `pts` (au moins deux) en découpant sur refus.
 * `brouter(pts)` → { ligne: [{lat, lon, ele}] } ou lève une erreur
 * `{ refus: true, section?: n }` (n : tronçon fautif, compté à partir de 0) ;
 * `osrm(a, b)` → { ligne: [{lat, lon}] }.
 * Retourne { ligne, rangs (rang de chaque lieu dans la ligne), voitures
 * (rangs des tronçons routés en voiture, le tronçon k arrive au lieu k) }.
 */
async function routerEtape(pts, { brouter, osrm }) {
  const ligne = [];
  const rangs = [0];
  const voitures = [];
  const ajouter = (morceau, rangsMorceau, premierLieu) => {
    const base = ligne.length ? ligne.length - 1 : 0;
    // Le premier point d'un morceau est le dernier du précédent.
    for (let k = ligne.length ? 1 : 0; k < morceau.length; k++) ligne.push(morceau[k]);
    for (let k = 1; k < rangsMorceau.length; k++) rangs[premierLieu + k] = base + rangsMorceau[k];
  };
  const faire = async (a, b, coupes = 0) => {
    // Lieux a..b (rangs dans pts), b > a.
    try {
      const r = await brouter(pts.slice(a, b + 1));
      ajouter(r.ligne, T.localiserVias(r.ligne, pts.slice(a, b + 1)), a);
      return;
    } catch (err) {
      // Serveur chargé (BRouter coupe une longue demande au bout d'une
      // seconde), encore après les reprises de httpJson : deux demandes plus
      // courtes passent souvent. Un tronçon seul refusé ainsi reste une
      // panne : il n'est ni routé en voiture ni écrit, on le retentera. Deux
      // coupes au plus : un serveur en panne ne reçoit pas dix fois la demande.
      if (err && err.serviceBusy && b - a > 1 && coupes < 2) {
        const m = a + Math.floor((b - a) / 2);
        await faire(a, m, coupes + 1);
        await faire(m, b, coupes + 1);
        return;
      }
      if (!estRefus(err)) throw err;
      if (b - a === 1) {
        const r = await osrm(pts[a], pts[b]);
        ajouter(r.ligne.map((p) => ({ lat: p.lat, lon: p.lon, ele: null })), [0, r.ligne.length - 1], a);
        voitures.push(b);
        return;
      }
      // Tronçon fautif désigné, compté à partir de 0 comme le fait BRouter
      // (« section N », RoutingEngine) : avant, lui seul, après. Sans
      // désignation crédible, on coupe en deux.
      const s = err.section;
      if (Number.isInteger(s) && s >= 0 && s < b - a) {
        if (s > 0) await faire(a, a + s);
        await faire(a + s, a + s + 1);
        if (a + s + 1 < b) await faire(a + s + 1, b);
      } else {
        const m = a + Math.floor((b - a) / 2);
        await faire(a, m);
        await faire(m, b);
      }
    }
  };
  await faire(0, pts.length - 1);
  return { ligne, rangs, voitures };
}

/**
 * Refus de routage lu dans l'erreur de httpJson (« HTTP 400 sur <url> —
 * <corps> »), ou null. BRouter rend en 400 toute erreur de son moteur, y
 * compris un délai ou une limite de mémoire dépassés : seuls les motifs
 * qui tiennent à la carte (lieu hors du réseau, île sans accès) sont des
 * refus ; le reste est une panne, à retenter plus tard.
 */
function lireRefus(err) {
  // Requis ici : en tête de fichier, la base s'ouvrirait avant que main()
  // ait choisi son dossier (AGENTS.md règle 4).
  const { MOTIF_REFUS } = require('../pipeline/routing');
  const m = /HTTP 400 sur \S+ — (.*)$/s.exec((err && err.message) || '');
  if (!err || !err.nonRetryable || !m || !MOTIF_REFUS.test(m[1])) return null;
  const s = /section (\d+)/.exec(m[1]);
  return Object.assign(new Error(`BRouter refuse : ${m[1]}`), { refus: true, section: s ? Number(s[1]) : undefined });
}

/** Tronçon douteux : même règle que le contrôle de distance
 * (scripts/check-itineraries.js, isSuspectLeg), et comme lui sans le
 * premier tronçon quand il part du km 0 — le départ réel est souvent hors
 * de la ville de départ, ce tronçon n'est pas mesurable. */
function etatsDesTroncons(pts, ligne, rangs, voitures, isSuspectLeg, autos = []) {
  const c = T.cumuls(ligne);
  const car = new Set(voitures);
  const auto = new Set(autos);
  return pts.map((p, k) => {
    if (k === 0) return 0;
    const leg = { crowKm: haversine(pts[k - 1], p) / 1000, profileKm: p.km - pts[k - 1].km, routedKm: (c[rangs[k]] - c[rangs[k - 1]]) / 1000 };
    const mesurable = !(k === 1 && pts[0].km === 0);
    return (p.saute ? T.SAUTE : 0) | (car.has(k) ? T.VOITURE : 0) | (auto.has(k) ? T.AUTO : 0) | (mesurable && isSuspectLeg(leg) ? T.DOUTEUX : 0);
  });
}

/** Un tronçon est « long » quand la route des vélos dépasse le km imprimé
 * d'au moins 1 km et 10 % : c'est là qu'un second avis vaut une requête. */
const estLong = (routeKm, profilKm) => profilKm > 0 && routeKm - profilKm >= Math.max(1, 0.1 * profilKm);
/** Gain minimal (km) pour préférer la route des voitures à celle des vélos. */
const GAIN_MIN_KM = 0.3;
/** Écart maximal (m) entre les points de passage des deux routes à un lieu. */
const JOINTURE_MAX_M = 30;

/**
 * Second avis (story 49.5). Les étapes d'autrefois suivaient les grandes
 * routes ; le profil vélo de BRouter les évite souvent aujourd'hui et
 * allonge le tronçon. Quand un tronçon mesurable est long, l'étape est
 * routée une fois avec le profil voiture, et chaque tronçon garde la route
 * la plus proche de son km imprimé — le km imprimé est le seul témoin
 * d'époque. Jamais d'autoroute : elles n'existaient pas, un tronçon qui en
 * emprunte une garde la route des vélos. Un tronçon en voiture par OSRM
 * (refusé aux vélos) n'est pas rejoué.
 * Rend { ligne, rangs, voitures, autos } ; `autos` : rangs des lieux dont
 * le tronçon d'arrivée vient du profil voiture.
 */
async function secondAvis(pts, brut, auto, { cache = null, sansCache = false, journal = null } = {}) {
  const c = T.cumuls(brut.ligne);
  const km = (k, cum, rangs) => (cum[rangs[k]] - cum[rangs[k - 1]]) / 1000;
  const mesurable = (k) => !(k === 1 && pts[0].km === 0) && !brut.voitures.includes(k);
  const longs = [];
  for (let k = 1; k < pts.length; k++) if (mesurable(k) && estLong(km(k, c, brut.rangs), pts[k].km - pts[k - 1].km)) longs.push(k);
  if (!longs.length) return { ...brut, autos: [] };
  const cle = T.cleRoute(pts, T.PROFIL_AUTO);
  let cand = cache && !sansCache ? cache.lire(cle) : null;
  // --cache-seul sans second avis en cache : la route des vélos reste, et
  // le journal le dit — l'étape n'échoue pas pour autant.
  if (!cand && auto.horsReseau) {
    if (journal) journal('second avis absent du cache : route des vélos gardée');
    return { ...brut, autos: [] };
  }
  if (!cand) {
    // Même découpe que pour les vélos quand la carte refuse un bout ; un
    // tronçon refusé seul reçoit une ligne droite, marquée comme interdite.
    const droit = async (p, q) => ({ ligne: [{ lat: p.lat, lon: p.lon }, { lat: q.lat, lon: q.lon }] });
    const r = await routerEtape(pts, { brouter: auto, osrm: droit });
    const bannis = r.voitures.map((k) => r.rangs[k]);
    r.ligne.forEach((p, i) => { if (p.autoroute) bannis.push(i); });
    cand = { ligne: r.ligne, rangs: r.rangs, voitures: bannis };
    if (cache) cache.ecrire(cle, cand);
  }
  if (cand.ligne.length < 2) return { ...brut, autos: [] };
  // `voitures` du candidat = rangs de ligne où finit un bout d'autoroute.
  const interdit = new Set();
  for (const j of cand.voitures) {
    const k = cand.rangs.findIndex((r, i) => i > 0 && cand.rangs[i - 1] < j && j <= r);
    if (k > 0) interdit.add(k);
  }
  const cc = T.cumuls(cand.ligne);
  const autos = longs.filter((k) => {
    if (interdit.has(k) || !(cand.rangs[k] > cand.rangs[k - 1])) return false;
    // Les deux routes doivent passer au même endroit aux deux bouts du
    // tronçon : sinon la couture sauterait de l'une à l'autre en ligne
    // droite (col ou centre fermé aux voitures, route qui s'arrête avant).
    const memeBout = (j) => haversine(cand.ligne[cand.rangs[j]], brut.ligne[brut.rangs[j]]) <= JOINTURE_MAX_M;
    if (!memeBout(k - 1) || !memeBout(k)) return false;
    const imprime = pts[k].km - pts[k - 1].km;
    return Math.abs(km(k, cc, cand.rangs) - imprime) <= Math.abs(km(k, c, brut.rangs) - imprime) - GAIN_MIN_KM;
  });
  if (!autos.length) return { ...brut, autos: [] };
  // Recoud la ligne tronçon par tronçon. Les deux routes passent au plus
  // près du même lieu : la jointure est le point de la route retenue.
  const pris = new Set(autos);
  const ligne = [];
  const rangs = [0];
  for (let k = 1; k < pts.length; k++) {
    const src = pris.has(k) ? cand : brut;
    const bout = src.ligne.slice(src.rangs[k - 1], src.rangs[k] + 1);
    for (let i = ligne.length ? 1 : 0; i < bout.length; i++) ligne.push(bout[i]);
    if (!ligne.length) ligne.push(bout[0]);
    rangs[k] = ligne.length - 1;
  }
  return { ligne, rangs, voitures: brut.voitures, autos };
}

/** Trace une étape transcrite ; null si elle a moins de deux lieux routables. */
async function tracerEtape(st, routeurs, { isSuspectLeg, cache = null, sansCache = false, journal = null } = {}) {
  const pts = T.pointsATracer(st);
  if (pts.length < 2) return null;
  // La route ne dépend que des positions : le cache est rangé par cleRoute.
  const cle = T.cleRoute(pts);
  let brut = cache && !sansCache ? cache.lire(cle) : null;
  if (!brut) {
    brut = await routerEtape(pts, routeurs);
    if (cache) cache.ecrire(cle, brut);
  }
  if (routeurs.auto) brut = await secondAvis(pts, brut, routeurs.auto, { cache, sansCache, journal });
  const etats = etatsDesTroncons(pts, brut.ligne, brut.rangs, brut.voitures, isSuspectLeg, brut.autos);
  return T.construireTrace(pts.map((p, k) => ({ ...p, etat: etats[k] })), brut.ligne, brut.rangs, { circuit: T.circuitCoupe(st) });
}

/**
 * Rangs de la ligne où finit un bout d'autoroute, lus dans les
 * « messages » de BRouter (une ligne par bout de voie : longitude et
 * latitude en millionièmes de degré, puis ses étiquettes OSM). Un bout
 * d'autoroute qu'on ne sait pas situer marque toute la ligne : le second
 * avis de cette requête est alors écarté en entier (prudence).
 */
function autoroutes(feature, coords) {
  const m = feature && feature.properties && feature.properties.messages;
  if (!Array.isArray(m) || m.length < 2) return [];
  const iLon = m[0].indexOf('Longitude');
  const iLat = m[0].indexOf('Latitude');
  const iTags = m[0].indexOf('WayTags');
  if (iLon < 0 || iLat < 0 || iTags < 0) return [];
  const rang = new Map();
  coords.forEach((p, i) => rang.set(`${Math.round(p[0] * 1e6)},${Math.round(p[1] * 1e6)}`, i));
  const out = [];
  for (const r of m.slice(1)) {
    if (!/(^| )(highway=motorway(_link)?|motorroad=yes)( |$)/.test(String(r[iTags]))) continue;
    const i = rang.get(`${Number(r[iLon])},${Number(r[iLat])}`);
    if (i === undefined) return coords.map((_, k) => k);
    out.push(i);
  }
  return out;
}

/** Cache disque des routes reçues, une par empreinte, compressée. */
function cacheDisque(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const f = (e) => path.join(dir, `${e}.json.gz`);
  return {
    lire(e) {
      try {
        const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(f(e))).toString('utf8'));
        return { ligne: d.ligne.map(([lat, lon, ele]) => ({ lat, lon, ele })), rangs: d.rangs, voitures: d.voitures };
      } catch {
        return null;
      }
    },
    ecrire(e, r) {
      const d = { ligne: r.ligne.map((p) => [p.lat, p.lon, Number.isFinite(p.ele) ? p.ele : null]), rangs: r.rangs, voitures: r.voitures };
      fs.writeFileSync(f(e), zlib.gzipSync(JSON.stringify(d)));
    },
  };
}

/** Fichier d'édition : une étape par ligne, pour des diffs lisibles. */
function ecrireEdition(dir, annee, etapes, ordre) {
  fs.mkdirSync(dir, { recursive: true });
  const tete = {
    _source: 'Tracé routé entre les lieux transcrits de pipeline/data/stage_itineraries.json — scripts/tracer-itineraires.js. Routes et altitudes : BRouter (brouter.de), données © les contributeurs d\'OpenStreetMap (ODbL), relief SRTM. Routes d\'aujourd\'hui, pas le tracé officiel de l\'époque.',
    annee: Number(annee),
    profil: T.PROFIL,
    tolerance_m: T.TOLERANCE_M,
    pas_alt_m: T.PAS_ALT_M,
  };
  const lignes = ordre.filter((k) => etapes[k]).map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(etapes[k])}`);
  const corps = `${JSON.stringify(tete, null, 1).replace(/\n}$/, '')},\n "etapes": {\n${lignes.join(',\n')}\n }\n}\n`;
  // Écrit à côté puis renommé : une interruption laisse l'ancien fichier.
  const f = path.join(dir, `${annee}.json`);
  fs.writeFileSync(`${f}.tmp`, corps);
  fs.renameSync(`${f}.tmp`, f);
}

/** Tracés déjà écrits d'une édition. Un fichier présent mais illisible arrête
 * tout : le tenir pour absent le réécrirait avec les seules étapes demandées. */
function tracesExistantes(annee, dir) {
  const d = T.lireFichier(annee, dir);
  if (d && d.etapes) return d.etapes;
  if (fs.existsSync(path.join(dir, `${annee}.json`))) throw new Error(`${path.join(dir, `${annee}.json`)} illisible : à rétablir (git checkout) ou à supprimer avant de retracer`);
  return {};
}

/** Ligne d'une réponse BRouter ([lon, lat, altitude?]) ; toute position non
 * finie est refusée plutôt que tracée. */
function ligneBrouter(coords) {
  if (!Array.isArray(coords) || coords.length < 2) throw new Error('BRouter : réponse sans ligne');
  return coords.map((c) => {
    const [lon, lat, ele] = Array.isArray(c) ? c : [];
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) throw new Error('BRouter : position illisible dans la ligne');
    return { lat, lon, ele: Number.isFinite(ele) ? ele : null };
  });
}

async function main(args = process.argv.slice(2)) {
  process.env.ETAPEFORGE_DATA_DIR = process.env.ETAPEFORGE_DATA_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-traces-'));
  const { httpJson } = require('../pipeline/http');
  const { routeLegOsrm, brouterSurcharge, BROUTER_BASE, ATTENTES_REFUS_MS } = require('../pipeline/routing');
  const { isSuspectLeg } = require('./check-itineraries');
  const { stageOrder } = require('../pipeline/editionPages');

  const CONNUES = ['--tout', '--force', '--cache-seul', '--sans-second-avis', '--sortie', '--cache'];
  const AVEC_VALEUR = ['--sortie', '--cache'];
  const opts = {};
  const only = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith('--')) { only.push(a); continue; }
    if (!CONNUES.includes(a)) { console.error(`Option inconnue : ${a}`); process.exit(2); }
    if (AVEC_VALEUR.includes(a)) {
      const v = args[++i];
      if (!v || v.startsWith('--')) { console.error(`${a} attend un dossier.`); process.exit(2); }
      opts[a] = v;
    } else opts[a] = true;
  }
  const force = !!opts['--force'];
  const sortie = opts['--sortie'] || T.DIR;
  const cache = cacheDisque(opts['--cache'] || path.join(__dirname, '..', 'data', 'traces-cache'));
  if (!only.length && !opts['--tout']) {
    console.error('Préciser une édition (1975), une étape (1975/14) ou --tout.');
    process.exit(2);
  }

  const horsReseau = () => { throw new Error('route absente du cache (--cache-seul)'); };
  const demander = (profil) => async (pts) => {
    const lonlats = pts.map((p) => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join('|');
    let json;
    try {
      json = await httpJson(`${BROUTER_BASE}?lonlats=${lonlats}&profile=${profil}&alternativeidx=0&format=geojson`,
        { minDelayMs: 1500, timeoutMs: 120000, retryIf: brouterSurcharge, attentesRefus: ATTENTES_REFUS_MS });
    } catch (err) {
      throw lireRefus(err) || err;
    }
    const coords = json.features?.[0]?.geometry?.coordinates;
    const ligne = ligneBrouter(coords);
    const mw = new Set(autoroutes(json.features[0], coords));
    return { ligne: ligne.map((p, i) => (mw.has(i) ? { ...p, autoroute: true } : p)) };
  };
  const brouter = opts['--cache-seul'] ? horsReseau : demander(T.PROFIL);
  const auto = opts['--sans-second-avis'] ? null : opts['--cache-seul'] ? Object.assign(() => horsReseau(), { horsReseau: true }) : demander(T.PROFIL_AUTO);
  const osrm = async (a, b) => ({ ligne: (await routeLegOsrm(a, b)).points });

  const doc = JSON.parse(fs.readFileSync(ITIN_FILE, 'utf8'));
  // Une cible qui ne désigne rien est une erreur, pas « 0 étape tracée ».
  for (const c of only) {
    const [an, et] = c.split('/');
    const ed = T.YEAR_RE.test(an) ? doc.editions[an] : null;
    if (!ed || (et !== undefined && !(ed.stages || {})[et])) { console.error(`Cible inconnue : ${c}`); process.exit(2); }
  }
  const bilan = { non_tracables: 0, sans_avis: 0, autos: 0, ecartees: 0, tracees: 0, a_jour: 0, echecs: 0, voitures: 0, douteux: 0, km: 0 };
  for (const annee of Object.keys(doc.editions).filter((k) => T.YEAR_RE.test(k)).sort()) {
    const stages = doc.editions[annee].stages || {};
    const ordre = stageOrder(Object.keys(stages));
    const cibles = ordre.filter((k) => !only.length || only.includes(annee) || only.includes(`${annee}/${k}`));
    if (!cibles.length) continue;
    const etapes = { ...tracesExistantes(annee, sortie) };
    let change = false;
    for (const k of cibles) {
      const pts = T.pointsATracer(stages[k]);
      const non = T.nonTracable(pts);
      if (non) {
        bilan.non_tracables++;
        if (etapes[k]) { delete etapes[k]; change = true; }
        console.log(`${annee}/${k} : non traçable (${non})`);
        continue;
      }
      if (!force && etapes[k] && etapes[k].e === T.empreinte(pts, { circuit: T.circuitCoupe(stages[k]) })) { bilan.a_jour++; continue; }
      const t0 = Date.now();
      try {
        const t = await tracerEtape(stages[k], { brouter, osrm, auto }, { isSuspectLeg, cache, sansCache: force, journal: (m) => { bilan.sans_avis++; console.log(`${annee}/${k} : ${m}`); } });
        if (T.horsDeProportion(t.km, pts)) {
          if (etapes[k]) { delete etapes[k]; change = true; }
          bilan.ecartees++;
          console.log(`${annee}/${k} : écartée — ${t.km} km tracés pour ${Math.round((pts[pts.length - 1].km - pts[0].km) * 10) / 10} km imprimés`);
          continue;
        }
        t.le = new Date().toISOString().slice(0, 10);
        etapes[k] = t;
        change = true;
        const nv = [...t.etats].filter((c) => parseInt(c, 16) & T.VOITURE).length;
        const nd = [...t.etats].filter((c) => parseInt(c, 16) & T.DOUTEUX).length;
        const na = [...t.etats].filter((c) => parseInt(c, 16) & T.AUTO).length;
        bilan.autos += na;
        bilan.tracees++; bilan.voitures += nv; bilan.douteux += nd; bilan.km += t.km;
        console.log(`${annee}/${k} : ${t.km} km, ${t.etats.length} tronçons${nv ? `, ${nv} en voiture` : ''}${nd ? `, ${nd} douteux` : ''}${na ? `, ${na} au profil voiture` : ''}, D+ ${t.d_plus ?? '—'} m (${Date.now() - t0} ms)`);
      } catch (err) {
        if (err.refusPersistant) {
          if (change) ecrireEdition(sortie, annee, etapes, ordre);
          throw new Error(`Arrêt à ${annee}/${k} : ${err.message}. Étape non tracée, aucune voiture à la place ; relancer plus tard.`, { cause: err });
        }
        bilan.echecs++;
        console.log(`${annee}/${k} : ÉCHEC — ${String(err.message).slice(0, 200)}`);
      }
      // Écrit après chaque étape : une passe interrompue ne perd rien.
      if (change) ecrireEdition(sortie, annee, etapes, ordre);
    }
    if (change) ecrireEdition(sortie, annee, etapes, ordre);
  }
  console.log(`Bilan : ${bilan.tracees} étapes tracées (${Math.round(bilan.km)} km), ${bilan.a_jour} déjà à jour, ${bilan.non_tracables} non traçables, ${bilan.ecartees} écartées (hors de proportion avec les km imprimés), ${bilan.echecs} échecs, ${bilan.voitures} tronçons en voiture (OSRM), ${bilan.autos} au profil voiture, ${bilan.sans_avis} étapes sans second avis en cache, ${bilan.douteux} douteux.`);
  if (bilan.echecs) process.exitCode = 1;
}

if (require.main === module) main().catch((err) => { console.error(err); process.exit(1); });

module.exports = { main, routerEtape, tracerEtape, secondAvis, estLong, autoroutes, etatsDesTroncons, estRefus, lireRefus, cacheDisque, ecrireEdition, tracesExistantes, ligneBrouter };
