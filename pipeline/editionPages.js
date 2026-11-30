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
const path = require('path');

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

function point(t) {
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
  if (t.kind === 'côte' || t.kind === 'col') p.category = printedCategory(note);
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
  return {
    routed_km: rc.routed_km,
    profile_km: rc.profile_km,
    delta_pct: delta,
    tolerance_pct: tol,
    coverage_pct: Number.isFinite(rc.coverage_pct) ? rc.coverage_pct : null,
    within: Math.abs(delta) <= tol,
    car_legs: Number.isFinite(rc.car_legs) ? rc.car_legs : null,
  };
}

function stage(key, s) {
  const towns = s.towns || [];
  const first = towns[0];
  const last = towns[towns.length - 1];
  const out = {
    key,
    depart: first ? first.label : null,
    arrivee: last ? last.label : null,
    // Distance imprimée par le profil : son total quand la transcription le
    // donne, sinon le km de l'arrivée.
    distance_km: Number.isFinite(s.length_km) ? s.length_km : last ? last.km : null,
    // https seulement : le lien est rendu dans un href (relecture adverse).
    source_url: /^https:\/\/[^\s"<>]+$/.test(s.source_url || '') ? s.source_url : null,
    check: routeCheck(s.route_check),
    points: towns.map(point),
  };
  if (Number.isFinite(s.circuit_km)) out.circuit_km = s.circuit_km;
  if (s.partial) out.partial = true;
  if (s.note) out.note = s.note;
  out.placed = out.points.filter((p) => p.placed).length;
  return out;
}

/** Une édition prête à afficher, ou null si elle n'est pas curée. */
function editionPage(year, editions = readEditions()) {
  const y = String(year);
  if (!YEAR_RE.test(y) || !editions[y]) return null;
  const stages = editions[y].stages || {};
  return { year: Number(y), stages: stageOrder(Object.keys(stages)).map((k) => stage(k, stages[k])) };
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
function passagesIndex(editions = readEditions()) {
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

/** Index des cols et côtes des itinéraires curés (story 41.8) : une fiche
 * par col (nom et position), tous ses passages, et ce qu'il faut pour la
 * frise 1903 → dernière édition curée. Lecture seule. */
function colsIndex(editions = readEditions()) {
  const years = Object.keys(editions).filter((y) => YEAR_RE.test(y)).sort();
  const byKey = new Map();
  const cols = [];
  const slugs = new Map();
  for (const y of years) {
    const st = editions[y].stages || {};
    for (const k of stageOrder(Object.keys(st))) {
      for (const t of st[k].towns || []) {
        if (t.kind !== 'col' && t.kind !== 'côte') continue;
        const key = foldName(t.label);
        if (!key) continue;
        const hasPos = Number.isFinite(t.lat) && Number.isFinite(t.lon);
        if (!byKey.has(key)) byKey.set(key, []);
        const same = byKey.get(key);
        // Sans position, le passage rejoint la première fiche du même nom ;
        // avec, la fiche dont la position de référence est à moins de
        // COL_MERGE_KM, ou une fiche du même nom encore sans position.
        let col = hasPos
          ? same.find((c) => (c._ref ? distKm(c._ref[0], c._ref[1], t.lat, t.lon) <= COL_MERGE_KM : true))
          : same[0];
        if (!col) {
          const base = colSlug(t.label);
          const n = (slugs.get(base) || 0) + 1;
          slugs.set(base, n);
          col = { id: n === 1 ? base : `${base}-${n}`, name: t.label, kind: t.kind, passages: [], _ref: null };
          same.push(col);
          cols.push(col);
        }
        if (hasPos && !col._ref) col._ref = [t.lat, t.lon];
        if (onMap(t) && col.lat === undefined) {
          col.lat = Math.round(t.lat * 1e4) / 1e4;
          col.lon = Math.round(t.lon * 1e4) / 1e4;
        }
        if (t.geocodeAs) col._village = true;
        const note = t.note || '';
        col.passages.push({
          year: Number(y), stage: k, km: t.km, km_printed: kmIsPrinted(note),
          altitude_m: printedAltitude(note), category: printedCategory(note),
        });
      }
    }
  }
  for (const c of cols) {
    if (c.lat === undefined && c._village) c.at_village = true;
    delete c._ref;
    delete c._village;
  }
  const ys = years.map(Number);
  return { years: ys, first: FIRST_TOUR, last: ys.length ? ys[ys.length - 1] : FIRST_TOUR, no_tour: NO_TOUR, cols };
}

module.exports = {
  DATA_FILE, YEAR_RE, kmIsPrinted, printedAltitude, printedCategory,
  stageOrder, readEditions, editionPage, editionIndex, passagesIndex, distKm, MERGE_KM,
  colsIndex, colSlug, foldName, NO_TOUR, COL_MERGE_KM,
};
