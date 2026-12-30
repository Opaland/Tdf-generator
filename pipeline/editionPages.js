'use strict';
// Page par édition du site public (story 41.6, issue #631) : les itinéraires
// curés village par village de pipeline/data/stage_itineraries.json,
// préparés pour l'affichage. Lecture seule : ce module ne réécrit jamais le
// fichier de données (la curation est faite par la routine quotidienne).
//
// L'écart entre le profil et la reconstitution routée (route_check, écrit
// par scripts/check-itineraries.js) est toujours rendu, même hors tolérance
// (AGENTS.md règle 12) ; une étape sans contrôle le dit.

const fs = require('fs');
const { liensEdition } = require('./editionLinks');
const { palmaresEdition } = require('./palmares');
const path = require('path');
const { noteEtapePublique } = require('./notesPubliques');
const EFTrace = require('../frontend/trace.js');
const { townsStageFor } = require('./placeSearch');
const { avecFiches, clesEtapes } = require('./vainqueursFiches');

const DATA_FILE = path.join(__dirname, 'data', 'stage_itineraries.json');
const YEAR_RE = /^\d{4}$/;

/** Le km d'un point n'est pas lu sur le profil (mesuré à l'échelle, porté
 * par une graduation, illisible ou approché) : il s'affiche « ≈ ». */
const KM_NOT_PRINTED = /aucun km|km imprimé illisible|km illisible|km peu lisible|km approché|km de la graduation|km interpolé/;
/** Altitude imprimée mais mal lue : jamais affichée comme certaine. */
const ALT_DOUBTFUL = /altitude (?:peu lisible|illisible)/;

function kmIsPrinted(note) {
  return !KM_NOT_PRINTED.test(note || '');
}

/** Altitude imprimée lue dans la note (« 1415 m imprimés »), ou null. */
function printedAltitude(note) {
  const m = /(?:^|; )(\d{1,4}) m imprimés/.exec(note || '');
  return m ? Number(m[1]) : null;
}

/** Catégorie imprimée d'une côte ou d'un col (« 1re cat. »), ou null. */
function printedCategory(note) {
  const n = note || '';
  if (/\bHC\b|hors catégorie/i.test(n)) return 'HC';
  const m = /\b([1-4])(?:re|e|ère)\s*cat(?:\.|égorie)/i.exec(n);
  return m ? m[1] : null;
}

/** Ordre des étapes (« 1a » avant « 2 », « 12a » avant « 12b »), pas celui
 * des clés d'objet JS, qui place les clés numériques en premier. */
function stageOrder(keys) {
  const parts = (k) => [parseInt(k, 10), k];
  return [...keys].sort((x, y) => {
    const [a, ka] = parts(x);
    const [b, kb] = parts(y);
    return a - b || (ka < kb ? -1 : ka > kb ? 1 : 0);
  });
}

// Relu seulement quand le fichier change (le serveur local le sert à
// chaque requête ; la routine de curation le réécrit en dehors).
let cached = null;
function readEditions(file = DATA_FILE) {
  const { mtimeMs, size } = fs.statSync(file);
  if (cached && cached.file === file && cached.mtimeMs === mtimeMs && cached.size === size) return cached.editions;
  const editions = JSON.parse(fs.readFileSync(file, 'utf8')).editions || {};
  cached = { file, mtimeMs, size, editions };
  return editions;
}

/** Un point est sur la carte s'il est placé à sa position propre : une côte
 * placée au village éponyme (geocodeAs) n'est pas sur la route. */
const onMap = (t) => Number.isFinite(t.lat) && Number.isFinite(t.lon) && !t.geocodeAs;

function point(t, colId) {
  const note = t.note || '';
  const alt = printedAltitude(note);
  const p = {
    label: t.label,
    km: t.km,
    km_printed: kmIsPrinted(note),
    kind: t.kind,
    altitude_m: alt,
    altitude_doubtful: alt != null && ALT_DOUBTFUL.test(note),
    placed: onMap(t),
  };
  if (t.kind === 'côte' || t.kind === 'col') {
    p.category = printedCategory(note);
    if (colId) p.col_id = colId;
  }
  if (p.placed) {
    p.lat = t.lat;
    p.lon = t.lon;
  } else if (t.geocodeAs) {
    p.at_village = true;
  }
  // Les notes de curation des points ne sont pas publiées : détails
  // internes, et un quart du poids des fichiers (relecture adverse).
  return p;
}

/** Écart profil / reconstitution d'une étape, ou null si elle n'a pas été
 * contrôlée. `within` : dans la tolérance du contrôle. */
function routeCheck(rc) {
  if (!rc || !Number.isFinite(rc.routed_km) || !Number.isFinite(rc.profile_km)) return null;
  const tol = Number.isFinite(rc.tolerance_pct) ? rc.tolerance_pct : 5;
  const delta = Number.isFinite(rc.delta_pct)
    ? rc.delta_pct
    : Math.round(((rc.routed_km - rc.profile_km) / rc.profile_km) * 1000) / 10;
  // Au dixième (issue #695) : une somme de km imprimés laissait du bruit de
  // flottant dans les données publiées (« 9.300000000000004 »).
  const r1 = (v) => Math.round(v * 10) / 10;
  return {
    routed_km: r1(rc.routed_km),
    profile_km: r1(rc.profile_km),
    delta_pct: delta,
    tolerance_pct: tol,
    coverage_pct: Number.isFinite(rc.coverage_pct) ? rc.coverage_pct : null,
    within: Math.abs(delta) <= tol,
    car_legs: Number.isFinite(rc.car_legs) ? rc.car_legs : null,
  };
}

// Dates et vainqueurs d'étape (issue #917) : stage_towns.json, lu dans la
// page Wikipédia (en) de chaque édition (CC BY-SA, #688) ; victoires
// retirées : victoires_pays.json (Wikidata, CC0, story 44.4).
let etapesWikipedia = null;
function sourcesEtapes() {
  if (!etapesWikipedia) {
    const lire = (f) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'data', f), 'utf8')); } catch { return {}; } };
    // Clé « année/étape » → nom du coureur déchu : l'année et l'étape ne
    // suffisent pas, la cellule de Wikipédia nomme parfois déjà le coureur
    // reclassé (relecture adverse : Sastre, Evans, Kirchen… étaient barrés).
    const retirees = new Map((lire('victoires_pays.json').exclues || [])
      .filter((x) => x && x.motif === 'dechue' && x.coureur && typeof x.coureur.nom === 'string' && x.coureur.nom)
      .map((x) => [`${x.annee}/${String(x.etape) === 'prologue' ? '0' : String(x.etape).replace(/^étape\s+/, '')}`, x.coureur.nom]));
    etapesWikipedia = { towns: lire('stage_towns.json').editions || {}, retirees };
  }
  return etapesWikipedia;
}

/** Vainqueur d'une étape d'après la cellule de Wikipédia : `{ coureurs:
 * [{ nom, pays }] }` pour un ou plusieurs « Nom (PAYS) » (arrivée
 * partagée), `{ equipe }` pour un nom sans pays (contre-la-montre par
 * équipes), null pour une cellule vide, « — », « no winner » ou une étape
 * annulée. `dechu` : nom du coureur dont Wikidata déclare la victoire
 * retirée. `retiree: true` seulement quand la cellule le nomme ; si elle
 * nomme un autre coureur (le reclassé), celui-ci est rendu sans mention ;
 * si elle est vide, le coureur déchu est rendu, victoire retirée — elle
 * est dite, pas effacée. */
function vainqueurEtape(cellule, dechu = null) {
  const v = typeof cellule === 'string' ? cellule.trim() : '';
  const fold = (x) => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  if (!v || !/\p{L}/u.test(v) || /^(no winner|none|cancel|annul)/i.test(v)) {
    return dechu && !/^(cancel|annul)/i.test(v) ? { coureurs: [{ nom: dechu }], retiree: true } : null;
  }
  const coureurs = [...v.matchAll(/([^()]+?)\s*\(([A-Z]{3})\)/g)].map((m) => ({ nom: m[1].trim(), pays: m[2] }));
  if (coureurs.length) {
    // Tout le texte doit être fait de « Nom (PAYS) » : sinon, rien.
    if (coureurs.map((c) => `${c.nom} (${c.pays})`).join(' ') !== v.replace(/\s+/g, ' ')) return null;
    // « Team Jumbo–Visma (NED) » (2019/2) : une équipe suivie de son pays,
    // pas un coureur — nom en « Team … » ou à tiret demi-cadratin.
    if (coureurs.length === 1 && /^(Team\s|U\.S\. Postal)|–/.test(coureurs[0].nom)) return { equipe: coureurs[0].nom };
    return dechu && coureurs.some((c) => fold(c.nom) === fold(dechu)) ? { coureurs, retiree: true } : { coureurs };
  }
  return /[()]/.test(v) ? null : { equipe: v };
}

/** Date ISO et vainqueur d'une étape transcrite, ou {} sans correspondance
 * sûre dans stage_towns.json. */
function etapeWikipedia(year, key) {
  const { towns, retirees } = sourcesEtapes();
  const st = townsStageFor((towns[String(year)] || {}).stages, key);
  if (!st) return {};
  const out = {};
  if (/^\d{4}-\d{2}-\d{2}$/.test(st.date || '')) out.date = st.date;
  const v = vainqueurEtape(st.winner, retirees.get(`${year}/${String(key).toLowerCase()}`) || null);
  // Chaque coureur porte l'identifiant de sa fiche quand les sources
  // s'accordent (issue #1131).
  if (v) out.vainqueur = v.coureurs && !v.retiree ? { ...v, coureurs: avecFiches(v.coureurs, Number(year), String(key).toLowerCase(), clesEtapes(towns[String(year)].stages)) } : v;
  return out;
}

/** Nom du coureur dont Wikidata déclare la victoire retirée sur cette étape
 * du Tour, ou null : la règle de la page d'édition, pour la fiche (#986).
 * `cellule` : vainqueur lu par l'import. */
function victoireRetiree(edition, numero, cellule) {
  if (!edition || edition.is_custom || (edition.category && edition.category !== 'hommes')) return null;
  const dechu = sourcesEtapes().retirees.get(`${edition.year}/${numero}`) || null;
  const v = dechu && vainqueurEtape(cellule, dechu);
  return v && v.retiree ? dechu : null;
}

function stage(key, s, ids = null, year = null) {
  const towns = s.towns || [];
  const first = towns[0];
  const last = towns[towns.length - 1];
  const out = {
    key,
    depart: first ? first.label : null,
    arrivee: last ? last.label : null,
    // Distance imprimée par le profil : son total quand la transcription le
    // donne, sinon le km de l'arrivée. Un seul point transcrit, au km 0 :
    // distance inconnue, pas nulle (#1111).
    distance_km: Number.isFinite(s.length_km) ? s.length_km : last && last.km > 0 ? last.km : null,
    // https seulement : le lien est rendu dans un href (relecture adverse).
    source_url: /^https:\/\/[^\s"<>]+$/.test(s.source_url || '') ? s.source_url : null,
    check: routeCheck(s.route_check),
    points: towns.map((t, i) => point(t, ids && ids.get(`${year}/${key}/${i}`))),
  };
  if (Number.isFinite(s.circuit_km)) out.circuit_km = s.circuit_km;
  if (s.partial) out.partial = true;
  if (s.source_kind === 'itineraire') out.source_kind = s.source_kind;
  if (s.note) out.note = noteEtapePublique(s.note);
  out.placed = out.points.filter((p) => p.placed).length;
  if (year != null) Object.assign(out, etapeWikipedia(year, key));
  return out;
}

/** Une édition prête à afficher, ou null si elle n'est pas curée. */
function editionPage(year, editions = readEditions()) {
  const y = String(year);
  if (!YEAR_RE.test(y) || !editions[y]) return null;
  const stages = editions[y].stages || {};
  const ids = colIds(editions);
  // Liens externes de l'édition (issue #774) : Wikidata (CC0), https
  // seulement ; { qid: null, liens: [] } sans correspondance.
  // Palmarès (issue #767) : Wikidata (CC0), null sans donnée.
  const etapes = stageOrder(Object.keys(stages)).map((k) => stage(k, stages[k], ids, Number(y)));
  const page = { year: Number(y), liens: liensEdition(y), palmares: palmaresEdition(y), stages: etapes };
  // Source des dates et des vainqueurs d'étape, citée par la page (#917).
  if (etapes.some((e) => e.date || e.vainqueur)) page.source_etapes = `https://en.wikipedia.org/wiki/${y}_Tour_de_France`;
  // Éditions transcrites voisines : liens précédente / suivante.
  const annees = Object.keys(editions).filter((k) => YEAR_RE.test(k)).map(Number).sort((a, b) => a - b);
  const i = annees.indexOf(Number(y));
  // Tracés routés (Epic 49) : la page ne les demande que s'ils existent —
  // un fichier absent ferait une erreur 404 dans la console du visiteur.
  const traces = require('./traces').tracesEdition(y, { editions });
  if (traces) {
    page.traces = true;
    // Un seul écart publié par étape : celui du tracé affiché (#1015), pour
    // la page, les pages à lire, l'index, les données et le serveur MCP.
    for (const s of etapes) if (traces.etapes[s.key]) s.check = EFTrace.ecartAffiche(traces.etapes[s.key], s);
  }
  page.precedente = i > 0 ? annees[i - 1] : null;
  page.suivante = i >= 0 && i < annees.length - 1 ? annees[i + 1] : null;
  return page;
}

/** Index des éditions curées : année, étapes, points, points placés,
 * étapes contrôlées et dans la tolérance. */
function editionIndex(editions = readEditions()) {
  return Object.keys(editions)
    .filter((y) => YEAR_RE.test(y))
    .sort()
    .map((y) => {
      const page = editionPage(y, editions);
      const checked = page.stages.filter((s) => s.check);
      return {
        year: page.year,
        stages: page.stages.length,
        points: page.stages.reduce((n, s) => n + s.points.length, 0),
        placed: page.stages.reduce((n, s) => n + s.placed, 0),
        checked: checked.length,
        within: checked.filter((s) => s.check.within).length,
      };
    });
}

/** Distance en km entre deux points (haversine). */
function distKm(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Un même nom placé à moins de MERGE_KM d'un lieu déjà vu est le même
 * lieu (chaque édition a ses propres coordonnées : Tournai était en trois
 * points à quelques centaines de mètres, relecture adverse). Au-delà, ce
 * sont des homonymes, gardés séparés. */
const MERGE_KM = 1;

/** Index des lieux de passage (story 41.7) : chaque point placé à sa
 * position propre, regroupé par nom et position, avec tous ses passages.
 * Format compact, pour le navigateur :
 *   places = [[nom, lat, lon, type, [[année, étape, km, kmImprimé], …]], …]
 *   stages = { "année/étape": "départ → arrivée" } (pour distinguer les
 *   homonymes dans les résultats). */
// Mis en cache par objet d'éditions (readEditions le garde tant que le
// fichier ne change pas) : relecture adverse #679, l'index était recalculé
// (~30 ms) pour chaque texte de commune lu par le serveur.
const passagesCache = new WeakMap();
function passagesIndex(editions = readEditions()) {
  if (!passagesCache.has(editions)) passagesCache.set(editions, passagesCompute(editions));
  return passagesCache.get(editions);
}

function passagesCompute(editions) {
  const years = Object.keys(editions).filter((y) => YEAR_RE.test(y)).sort();
  const byLabel = new Map();
  const places = [];
  const stages = {};
  for (const y of years) {
    const st = editions[y].stages || {};
    for (const k of stageOrder(Object.keys(st))) {
      const towns = st[k].towns || [];
      if (towns.length) stages[`${y}/${k}`] = `${towns[0].label} → ${towns[towns.length - 1].label}`;
      for (const t of towns) {
        if (!onMap(t)) continue;
        if (!byLabel.has(t.label)) byLabel.set(t.label, []);
        const same = byLabel.get(t.label);
        let place = same.find((p) => distKm(p[1], p[2], t.lat, t.lon) <= MERGE_KM);
        if (!place) {
          place = [t.label, Math.round(t.lat * 1e4) / 1e4, Math.round(t.lon * 1e4) / 1e4, t.kind, []];
          same.push(place);
          places.push(place);
        }
        place[4].push([Number(y), k, t.km, kmIsPrinted(t.note) ? 1 : 0]);
      }
    }
  }
  return { years: years.map(Number), stages: Object.keys(stages).length, stage_names: stages, places };
}

/** Années sans Tour de France (guerres), marquées sur la frise. */
const NO_TOUR = [1915, 1916, 1917, 1918, 1940, 1941, 1942, 1943, 1944, 1945, 1946];
const FIRST_TOUR = 1903;
/** Un même nom de col à plus de COL_MERGE_KM est un homonyme (« Côte de
 * Collat » dans le Cantal et ailleurs) : fiche séparée. Un col se place de
 * façon moins sûre qu'une ville (sommet, village éponyme) : marge plus
 * large que MERGE_KM. */
const COL_MERGE_KM = 5;
/** Une arrivée d'étape sous un autre libellé rejoint la fiche de col posée
 * au même point (issue #919). */
const ARRIVEE_KM = 0.1;

/** Fiches réunies ou tenues pour distinctes (issue #921). */
const ALIAS_FILE = path.join(__dirname, 'data', 'cols_alias.json');
let aliasCache = null;
function readAlias() {
  if (!aliasCache) aliasCache = JSON.parse(fs.readFileSync(ALIAS_FILE, 'utf8'));
  return aliasCache;
}

/** Part de l'étape qu'un profil doit couvrir : même marge de 25 % que le
 * contrôle `distance` de scripts/audit-curation.js. */
const PART_MINIMALE = 0.75;

/** Transcription partielle à qui il manque la fin : son dernier point ne dit
 * pas qu'on y est arrivé. Soit il s'arrête avant la longueur connue, soit
 * l'arrivée est portée sans être placée et le tracé s'arrête bien avant
 * (2007/20 : dernier lieu placé au km 74 pour 146) ; le circuit final, jamais
 * tracé, ne compte pas. Sans longueur connue, un dernier point qui est un col ou une
 * côte ne dit pas qu'on y arrive. */
function finManquante(st) {
  if (!st.partial) return false;
  const fin = st.towns[st.towns.length - 1];
  if (!Number.isFinite(st.length_km)) return fin.kind === 'col' || fin.kind === 'côte';
  if (st.length_km - fin.km > 1) return true;
  const place = (t) => Number.isFinite(t.lat) && Number.isFinite(t.lon);
  if (place(fin)) return false;
  const avant = st.towns.slice(0, -1).filter((t) => place(t) && !t.geocodeAs).pop();
  return !!avant && avant.km < (Number.isFinite(st.circuit_km) ? st.circuit_km : st.length_km) * PART_MINIMALE;
}

/** Nom comparable : sans accents, ligatures, casse ni ponctuation. */
function foldName(s) {
  return String(s || '').replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/æ/g, 'ae').replace(/Æ/g, 'AE')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Identifiant d'URL d'un col (« col-du-galibier ») : ASCII minuscule. */
function colSlug(name) {
  return foldName(name).replace(/ /g, '-') || 'col';
}

/** Clé de regroupement d'un col : nom comparable sans articles ni
 * prépositions (« Col de Soulor » et « Col du Soulor », « Le Mont Ventoux »
 * et « Mont Ventoux » : relecture adverse). */
const COL_STOP = new Set(['de', 'du', 'des', 'd', 'l', 'la', 'le', 'les']);
function colKey(label) {
  return foldName(label).split(' ').filter((w) => w && !COL_STOP.has(w)).join(' ');
}

/** Index des cols et côtes des itinéraires curés (story 41.8) : une fiche
 * par col (nom et position), tous ses passages, et ce qu'il faut pour la
 * frise 1903 → dernière édition curée. Lecture seule.
 *
 * Deux passes : les passages placés forment les fiches (même clé de nom à
 * moins de COL_MERGE_KM) ; un passage sans position ne rejoint une fiche que
 * si son nom n'en a qu'une, sinon il va dans une fiche « sans position »
 * (rattacher au premier homonyme mettait une côte suisse sur une fiche
 * normande : relecture adverse). Identifiant : le nom seul quand il est
 * unique (sans articles : « col-galibier ») ; avec des homonymes, le nom suivi de la position de la fiche au
 * dixième de degré (ou « sans-position », ou « vers » la position du voisin
 * placé quand le nom a plusieurs fiches sans position) — un numéro d'ordre
 * dépendrait des éditions transcrites, que la curation change. */
function colsIndex(editions = readEditions(), alias) {
  return colsBuild(editions, alias).index;
}

/** Identifiant de fiche de chaque col ou côte curé, par « année/étape/rang
 * du point » (issue #697 : le tableau d'une étape renvoie aux fiches). */
function colIds(editions = readEditions(), alias) {
  return colsBuild(editions, alias).ids;
}

const colsCache = new WeakMap();
function colsBuild(editions, alias) {
  // Une table d'alias passée par l'appelant (tests) ne se met pas en cache.
  if (alias) return colsCompute(editions, alias);
  if (colsCache.has(editions)) return colsCache.get(editions);
  const built = colsCompute(editions, readAlias());
  colsCache.set(editions, built);
  return built;
}

/** Identifiants des fiches, tels que le nom et la position les donnent
 * (avant toute réunion par la table d'alias, qui les cite). */
function nommerFiches(groups, byKey) {
  const used = new Set();
  for (const g of groups) {
    // Clé sans articles : une variante de libellé (« Col de l'Izoard »,
    // « Col d'Izoard ») ne change pas l'identifiant.
    const base = g.key.replace(/ /g, '-');
    let id = base;
    // Seule fiche placée de son nom : identifiant nu, même si des passages
    // hors de portée forment à côté une fiche sans position (issue #930) —
    // l'adresse de la fiche ne change pas.
    const memes = byKey.get(g.key);
    const placees = memes.filter((c) => c.ref).length;
    const seulePlacee = g.ref && placees === 1;
    const sansPosition = memes.filter((c) => !c.ref);
    // Identifiant d'une fiche sans position quand elle est la seule de son
    // nom à l'être : le nom nu, ou « -sans-position » à côté de fiches
    // placées.
    const ancien = placees > 0 ? `${base}-sans-position` : base;
    if (!g.ref && sansPosition.length > 1) {
      // Plusieurs lieux sans position sous un nom (issue #942) : chacun porte
      // la position de son ancre au dixième de degré, comme une fiche placée
      // — un numéro d'ordre changerait de lieu à chaque édition antérieure
      // transcrite (relecture adverse). L'ancien identifiant mène à la
      // première.
      const a = g.ancres[0];
      id = a ? `${base}-vers-${String(Math.round(a[0] * 10)).replace('-', 's')}-${String(Math.round(a[1] * 10)).replace('-', 'o')}` : ancien;
      if (g === sansPosition[0] && id !== ancien) (g.alias = g.alias || []).push(ancien);
    } else if (memes.length > 1 && !seulePlacee) {
      id = g.ref
        ? `${base}-${String(Math.round(g.ref[0] * 10)).replace('-', 's')}-${String(Math.round(g.ref[1] * 10)).replace('-', 'o')}`
        : ancien;
    }
    let u = id;
    for (let n = 2; used.has(u); n++) u = `${id}-${n}`;
    used.add(u);
    g.id = u;
  }
}

/** Réunit les fiches que la table d'alias dit être le même lieu sous
 * plusieurs libellés (issue #921 : « Pla d'Adet » et « Saint-Lary-Soulan
 * (Pla d'Adet) », Mûr-de-Bretagne en quatre fiches). La première de chaque
 * liste garde son identifiant, son nom, sa nature et sa position ; les
 * autres lui donnent leurs passages et deviennent ses `alias`. Un
 * identifiant que les données ne produisent plus est ignoré ici : un test
 * le refuse sur les données réelles. Rend les fiches restantes. */
function reunirFiches(groups, byKey, alias) {
  const parId = new Map(groups.map((g) => [g.id, g]));
  const absorbees = new Set();
  for (const { ids, nom } of (alias && alias.memes) || []) {
    const [tete, ...autres] = ids.map((id) => parId.get(id)).filter(Boolean);
    if (!tete || tete.id !== ids[0]) continue;
    for (const g of autres) {
      if (g === tete || absorbees.has(g)) continue;
      for (const e of g.items) tete.items.push(e);
      if (tete.lat === undefined && g.lat !== undefined) { tete.lat = g.lat; tete.lon = g.lon; }
      if (!tete.ref && g.ref) tete.ref = g.ref;
      if (g.village) tete.village = true;
      (tete.alias = tete.alias || []).push(g.id, ...(g.alias || []));
      if (typeof nom === 'string' && nom.trim()) tete.nom = nom.trim();
      absorbees.add(g);
      // Le nom de la fiche absorbée mène désormais à la fiche réunie.
      const l = byKey.get(g.key);
      l[l.indexOf(g)] = tete;
      byKey.set(g.key, [...new Set(l)]);
    }
  }
  return groups.filter((g) => !absorbees.has(g));
}

/** Position du voisin placé le plus proche d'un point dans son étape (par le
 * km quand il est connu, sinon par le rang), ou null. */
function ancreDe(towns, i) {
  const place = (t) => t && Number.isFinite(t.lat) && Number.isFinite(t.lon);
  let avant = null;
  let apres = null;
  for (let j = i - 1; j >= 0 && !avant; j--) if (place(towns[j])) avant = { t: towns[j], d: i - j };
  for (let j = i + 1; j < towns.length && !apres; j++) if (place(towns[j])) apres = { t: towns[j], d: j - i };
  if (!avant || !apres) return avant || apres ? [(avant || apres).t.lat, (avant || apres).t.lon] : null;
  const km = towns[i].km;
  const ecart = (v) => (Number.isFinite(km) && Number.isFinite(v.t.km) ? Math.abs(v.t.km - km) : null);
  const [ea, eb] = [ecart(avant), ecart(apres)];
  const v = ea !== null && eb !== null ? (ea <= eb ? avant : apres) : (avant.d <= apres.d ? avant : apres);
  return [v.t.lat, v.t.lon];
}

/**
 * Un passage sans position peut-il être au lieu `ref` ? Oui si un des deux
 * voisins placés de l'étape (le plus proche avant, le plus proche après) est
 * à portée : la distance à vol d'oiseau ne dépasse pas l'écart de km entre
 * les deux points, plus PORTEE_KM (route sinueuse, km approché). Sans km des
 * deux côtés, PORTEE_SANS_KM. Une étape sans aucun point placé ne permet pas
 * de trancher : le nom décide, comme avant.
 */
const PORTEE_KM = 25;
const PORTEE_SANS_KM = 60;
function aPortee(towns, i, ref) {
  const place = (t) => t && Number.isFinite(t.lat) && Number.isFinite(t.lon);
  const voisins = [];
  for (let j = i - 1; j >= 0; j--) if (place(towns[j])) { voisins.push(towns[j]); break; }
  for (let j = i + 1; j < towns.length; j++) if (place(towns[j])) { voisins.push(towns[j]); break; }
  if (!voisins.length) return true;
  const km = towns[i].km;
  return voisins.some((v) => {
    const ecart = Number.isFinite(km) && Number.isFinite(v.km) ? Math.abs(v.km - km) + PORTEE_KM : PORTEE_SANS_KM;
    return distKm(ref[0], ref[1], v.lat, v.lon) <= ecart;
  });
}

function colsCompute(editions, alias) {
  const years = Object.keys(editions).filter((y) => YEAR_RE.test(y)).sort();
  const entries = [];
  let seq = 0;
  for (const y of years) {
    const st = editions[y].stages || {};
    for (const k of stageOrder(Object.keys(st))) {
      // Rang par la boucle, pas indexOf : un même objet présent deux fois
      // n'aurait qu'un identifiant (relecture adverse #697).
      for (const [i, t] of (st[k].towns || []).entries()) {
        if (t.kind !== 'col' && t.kind !== 'côte') continue;
        const key = colKey(t.label);
        if (!key) continue;
        entries.push({ y: Number(y), k, i, t, key, seq: seq++, hasPos: Number.isFinite(t.lat) && Number.isFinite(t.lon) });
      }
    }
  }
  const byKey = new Map();
  const groups = [];
  const join = (e, g) => {
    g.items.push(e);
    const { t } = e;
    if (onMap(t) && g.lat === undefined) {
      g.lat = Math.round(t.lat * 1e4) / 1e4;
      g.lon = Math.round(t.lon * 1e4) / 1e4;
    }
    if (t.geocodeAs) g.village = true;
  };
  const make = (e, ref) => {
    const g = { key: e.key, name: e.t.label, kind: e.t.kind, ref, items: [] };
    if (!byKey.has(e.key)) byKey.set(e.key, []);
    byKey.get(e.key).push(g);
    groups.push(g);
    return g;
  };
  for (const e of entries.filter((x) => x.hasPos)) {
    const same = byKey.get(e.key) || [];
    const g = same.find((c) => distKm(c.ref[0], c.ref[1], e.t.lat, e.t.lon) <= COL_MERGE_KM) || make(e, [e.t.lat, e.t.lon]);
    join(e, g);
  }
  const placedCount = new Map([...byKey].map(([k, v]) => [k, v.length]));
  for (const e of entries.filter((x) => !x.hasPos)) {
    const same = byKey.get(e.key) || [];
    // Le nom seul ne suffit pas (issue #930) : la « côte de la Citadelle »
    // de Bayonne (1964) rejoignait la fiche de Namur, à 900 km.
    const towns = editions[e.y].stages[e.k].towns;
    const proche = placedCount.get(e.key) === 1 && aPortee(towns, e.i, same[0].ref);
    // Fiches sans position (issue #942) : deux passages non placés d'un même
    // nom ne partagent une fiche que si leurs étapes passent au même
    // endroit — la « côte du Moulin » de Saintonge et celle du Gers
    // n'étaient qu'une. L'ancre d'un passage est son voisin placé le plus
    // proche dans l'étape ; sans ancre, rien ne permet de séparer.
    const ancre = ancreDe(towns, e.i);
    let g = proche ? same[0] : same.find((c) => !c.ref && (!ancre || !c.ancres.length
      || c.ancres.some((a) => distKm(a[0], a[1], ancre[0], ancre[1]) <= PORTEE_SANS_KM)));
    if (!g) { g = make(e, null); g.ancres = []; }
    if (!g.ref && ancre) g.ancres.push(ancre);
    join(e, g);
  }
  nommerFiches(groups, byKey);
  const fiches = reunirFiches(groups, byKey, alias);
  // Adresses déjà publiées qu'un homonyme ajouté depuis a fait changer
  // (#1175) : elles mènent encore à leur fiche.
  for (const [ancien, actuel] of Object.entries((alias && alias.anciens) || {})) {
    if (fiches.some((g) => g.id === ancien || (g.alias || []).includes(ancien))) continue;
    const g = fiches.find((x) => x.id === actuel);
    if (g) (g.alias = g.alias || []).push(ancien);
  }
  // Arrivées d'étape au lieu d'une fiche de col (issue #919) : une arrivée
  // au sommet est le plus souvent transcrite comme dernier point de
  // l'étape, « ville » ou « lieu-dit » — L'Alpe d'Huez n'avait que 4
  // passages. Elles sont rangées à part des passages. Fiches « col »
  // seulement : une côte est souvent placée au centre de la commune
  // éponyme, où une arrivée en ville n'est pas une ascension (relecture
  // adverse : Nogent-sur-Marne). Par le nom d'abord (position à
  // COL_MERGE_KM près quand les deux en ont une ; sinon seulement si le nom
  // n'a qu'une fiche) ; à défaut, par le lieu : une seule fiche de col à
  // moins d'ARRIVEE_KM (« Sestriere », « Morzine-Avoriaz »,
  // « Luchon-Superbagnères » : même point, autre libellé).
  const colGroups = fiches.filter((c) => c.kind === 'col');
  for (const y of years) {
    const st = editions[y].stages || {};
    for (const k of stageOrder(Object.keys(st))) {
      const towns = st[k].towns || [];
      const t = towns[towns.length - 1];
      if (!t || t.kind === 'col' || t.kind === 'côte' || typeof t.label !== 'string') continue;
      const same = (byKey.get(colKey(t.label)) || []).filter((c) => c.kind === 'col');
      const pos = Number.isFinite(t.lat) && Number.isFinite(t.lon);
      // « Une seule fiche du nom » : les fiches sans position nées de
      // passages hors de portée (issues #930, #942) ne comptent pas à côté
      // d'une fiche placée, sinon l'arrivée ne rejoindrait plus aucune
      // fiche. Sans fiche placée et avec plusieurs lieux sans position,
      // rien ne dit lequel : l'arrivée n'est rattachée à aucun.
      const places = same.filter((c) => c.ref);
      const seule = same.length === 1 ? same[0] : (places.length === 1 ? places[0] : null);
      let g = same.find((c) => pos && c.ref && distKm(c.ref[0], c.ref[1], t.lat, t.lon) <= COL_MERGE_KM)
        || (seule && !(pos && seule.ref) ? seule : null);
      if (!g && pos) {
        const pres = colGroups.filter((c) => c.ref && distKm(c.ref[0], c.ref[1], t.lat, t.lon) <= ARRIVEE_KM);
        if (pres.length === 1) [g] = pres;
      }
      if (!g || g.items.some((e) => e.y === Number(y) && e.k === k)) continue;
      const note = t.note || '';
      (g.arrivees = g.arrivees || []).push({ year: Number(y), stage: k, altitude_m: printedAltitude(note), category: printedCategory(note) });
    }
  }
  const cols = fiches.map((g) => {
    // Le nom de la fiche : son premier libellé à elle, pas celui d'une
    // fiche réunie plus ancienne (« Observatoire » 1958 sur le Ventoux).
    const propres = g.items.filter((e) => e.key === g.key).sort((a, b) => a.seq - b.seq);
    g.items.sort((a, b) => a.seq - b.seq);
    const c = { id: g.id, name: g.nom || propres[0].t.label, kind: g.kind, passages: [] };
    if (g.lat !== undefined) { c.lat = g.lat; c.lon = g.lon; } else if (g.village) c.at_village = true;
    c.passages = g.items.map(({ y, k, i, t }) => {
      const note = t.note || '';
      const p = { year: y, stage: k, km: t.km, km_printed: kmIsPrinted(note), altitude_m: printedAltitude(note), category: printedCategory(note) };
      // Relevé sous un autre nom que celui de la fiche : le libellé du
      // profil reste lisible (issue #921).
      if (colKey(t.label) !== g.key) p.label = t.label;
      // Dernier point de l'étape : une arrivée, pas un franchissement (« Puy
      // de Dôme : 14 dont 2 arrivées », alors que toutes en sont). Une
      // transcription arrêtée avant la fin ne dit rien.
      const st = editions[y].stages[k];
      if (i === st.towns.length - 1 && !finManquante(st)) p.arrivee = true;
      return p;
    });
    if (g.alias) {
      c.alias = g.alias;
      c.autres_noms = [...new Set(c.passages.filter((p) => p.label).map((p) => p.label))];
      if (!c.autres_noms.length) delete c.autres_noms;
    }
    c.arrivees = g.arrivees || [];
    c._first = g.items[0].seq;
    return c;
  }).sort((a, b) => a._first - b._first);
  for (const c of cols) delete c._first;
  const ids = new Map();
  for (const g of fiches) for (const e of g.items) ids.set(`${e.y}/${e.k}/${e.i}`, g.id);
  const ys = years.map(Number);
  return { index: { years: ys, first: FIRST_TOUR, last: ys.length ? ys[ys.length - 1] : FIRST_TOUR, no_tour: NO_TOUR, cols }, ids };
}

module.exports = {
  DATA_FILE, YEAR_RE, kmIsPrinted, printedAltitude, printedCategory,
  stageOrder, readEditions, editionPage, etapeWikipedia, vainqueurEtape, victoireRetiree, editionIndex, passagesIndex, distKm, MERGE_KM,
  colsIndex, colIds, colSlug, colKey, foldName, finManquante, PART_MINIMALE, NO_TOUR, COL_MERGE_KM, ARRIVEE_KM, ALIAS_FILE,
};
