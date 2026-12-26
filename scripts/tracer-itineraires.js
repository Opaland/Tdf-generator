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
// voiture faute de réponse.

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
  const faire = async (a, b) => {
    // Lieux a..b (rangs dans pts), b > a.
    try {
      const r = await brouter(pts.slice(a, b + 1));
      ajouter(r.ligne, T.localiserVias(r.ligne, pts.slice(a, b + 1)), a);
      return;
    } catch (err) {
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
const MOTIF_REFUS = /island|not mapped|no track found|position not/i;
function lireRefus(err) {
  const m = /HTTP 400 sur \S+ — (.*)$/s.exec((err && err.message) || '');
  if (!err || !err.nonRetryable || !m || !MOTIF_REFUS.test(m[1])) return null;
  const s = /section (\d+)/.exec(m[1]);
  return Object.assign(new Error(`BRouter refuse : ${m[1]}`), { refus: true, section: s ? Number(s[1]) : undefined });
}

/** Tronçon douteux : même règle que le contrôle de distance
 * (scripts/check-itineraries.js, isSuspectLeg), et comme lui sans le
 * premier tronçon quand il part du km 0 — le départ réel est souvent hors
 * de la ville de départ, ce tronçon n'est pas mesurable. */
function etatsDesTroncons(pts, ligne, rangs, voitures, isSuspectLeg) {
  const c = T.cumuls(ligne);
  const car = new Set(voitures);
  return pts.map((p, k) => {
    if (k === 0) return 0;
    const leg = { crowKm: haversine(pts[k - 1], p) / 1000, profileKm: p.km - pts[k - 1].km, routedKm: (c[rangs[k]] - c[rangs[k - 1]]) / 1000 };
    const mesurable = !(k === 1 && pts[0].km === 0);
    return (p.saute ? T.SAUTE : 0) | (car.has(k) ? T.VOITURE : 0) | (mesurable && isSuspectLeg(leg) ? T.DOUTEUX : 0);
  });
}

/** Trace une étape transcrite ; null si elle a moins de deux lieux routables. */
async function tracerEtape(st, routeurs, { isSuspectLeg, cache = null, sansCache = false } = {}) {
  const pts = T.pointsATracer(st);
  if (pts.length < 2) return null;
  // La route ne dépend que des positions : le cache est rangé par cleRoute.
  const cle = T.cleRoute(pts);
  let brut = cache && !sansCache ? cache.lire(cle) : null;
  if (!brut) {
    brut = await routerEtape(pts, routeurs);
    if (cache) cache.ecrire(cle, brut);
  }
  const etats = etatsDesTroncons(pts, brut.ligne, brut.rangs, brut.voitures, isSuspectLeg);
  return T.construireTrace(pts.map((p, k) => ({ ...p, etat: etats[k] })), brut.ligne, brut.rangs, { circuit: T.circuitCoupe(st) });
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
  fs.writeFileSync(path.join(dir, `${annee}.json`), corps);
}

async function main() {
  process.env.ETAPEFORGE_DATA_DIR = process.env.ETAPEFORGE_DATA_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-traces-'));
  const { httpJson } = require('../pipeline/http');
  const { routeLegOsrm, brouterSurcharge, BROUTER_BASE } = require('../pipeline/routing');
  const { isSuspectLeg } = require('./check-itineraries');
  const { stageOrder } = require('../pipeline/editionPages');

  const args = process.argv.slice(2);
  const CONNUES = ['--tout', '--force', '--cache-seul', '--sortie', '--cache'];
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
  const brouter = opts['--cache-seul'] ? horsReseau : async (pts) => {
    const lonlats = pts.map((p) => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join('|');
    let json;
    try {
      json = await httpJson(`${BROUTER_BASE}?lonlats=${lonlats}&profile=${T.PROFIL}&alternativeidx=0&format=geojson`,
        { minDelayMs: 1500, timeoutMs: 120000, retryIf: brouterSurcharge });
    } catch (err) {
      throw lireRefus(err) || err;
    }
    const coords = json.features?.[0]?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) throw new Error('BRouter : réponse sans ligne');
    return { ligne: coords.map(([lon, lat, ele]) => ({ lat, lon, ele: Number.isFinite(ele) ? ele : null })) };
  };
  const osrm = async (a, b) => ({ ligne: (await routeLegOsrm(a, b)).points });

  const doc = JSON.parse(fs.readFileSync(ITIN_FILE, 'utf8'));
  // Une cible qui ne désigne rien est une erreur, pas « 0 étape tracée ».
  for (const c of only) {
    const [an, et] = c.split('/');
    const ed = T.YEAR_RE.test(an) ? doc.editions[an] : null;
    if (!ed || (et !== undefined && !(ed.stages || {})[et])) { console.error(`Cible inconnue : ${c}`); process.exit(2); }
  }
  const bilan = { tracees: 0, a_jour: 0, echecs: 0, voitures: 0, douteux: 0, km: 0 };
  for (const annee of Object.keys(doc.editions).filter((k) => T.YEAR_RE.test(k)).sort()) {
    const stages = doc.editions[annee].stages || {};
    const ordre = stageOrder(Object.keys(stages));
    const cibles = ordre.filter((k) => !only.length || only.includes(annee) || only.includes(`${annee}/${k}`));
    if (!cibles.length) continue;
    const existant = T.lireFichier(annee, sortie);
    const etapes = { ...(existant && existant.etapes) };
    let change = false;
    for (const k of cibles) {
      const pts = T.pointsATracer(stages[k]);
      if (pts.length < 2) {
        if (etapes[k]) { delete etapes[k]; change = true; }
        console.log(`${annee}/${k} : non traçable (moins de deux lieux placés)`);
        continue;
      }
      if (!force && etapes[k] && etapes[k].e === T.empreinte(pts, { circuit: T.circuitCoupe(stages[k]) })) { bilan.a_jour++; continue; }
      const t0 = Date.now();
      try {
        const t = await tracerEtape(stages[k], { brouter, osrm }, { isSuspectLeg, cache, sansCache: force });
        t.le = new Date().toISOString().slice(0, 10);
        etapes[k] = t;
        change = true;
        const nv = [...t.etats].filter((c) => Number(c) & T.VOITURE).length;
        const nd = [...t.etats].filter((c) => Number(c) & T.DOUTEUX).length;
        bilan.tracees++; bilan.voitures += nv; bilan.douteux += nd; bilan.km += t.km;
        console.log(`${annee}/${k} : ${t.km} km, ${t.etats.length} tronçons${nv ? `, ${nv} en voiture` : ''}${nd ? `, ${nd} douteux` : ''}, D+ ${t.d_plus ?? '—'} m (${Date.now() - t0} ms)`);
      } catch (err) {
        bilan.echecs++;
        console.log(`${annee}/${k} : ÉCHEC — ${String(err.message).slice(0, 200)}`);
      }
      // Écrit après chaque étape : une passe interrompue ne perd rien.
      if (change) ecrireEdition(sortie, annee, etapes, ordre);
    }
    if (change) ecrireEdition(sortie, annee, etapes, ordre);
  }
  console.log(`Bilan : ${bilan.tracees} étapes tracées (${Math.round(bilan.km)} km), ${bilan.a_jour} déjà à jour, ${bilan.echecs} échecs, ${bilan.voitures} tronçons en voiture, ${bilan.douteux} douteux.`);
  if (bilan.echecs) process.exitCode = 1;
}

if (require.main === module) main().catch((err) => { console.error(err); process.exit(1); });

module.exports = { routerEtape, tracerEtape, etatsDesTroncons, estRefus, lireRefus, cacheDisque, ecrireEdition };
