'use strict';
// Toit du Tour par édition (story 44.5, issue #771) : le plus haut col ou
// côte des itinéraires curés, recoupé avec la liste de la Wikipédia anglaise
// (pipeline/data/toit_wikipedia.json, scripts/wikipedia-toit.js). Altitude
// imprimée sur le profil, sinon celle du référentiel known_cols.json, la
// source étant toujours dite. Lecture seule.

const fs = require('fs');
const path = require('path');
const { colsIndex, colKey, NO_TOUR, distKm, COL_MERGE_KM } = require('./editionPages');

const FILE = path.join(__dirname, 'data', 'toit_wikipedia.json');
const KNOWN = path.join(__dirname, 'data', 'known_cols.json');
const PREMIERE = 1903;
/** Écart d'altitude au-delà duquel deux toits sont dits différents (m). */
const ECART_M = 10;

function lireJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

/** Altitudes du référentiel known_cols.json, par clé de nom : { ele, lat, lon }. */
function altitudesConnues(known = lireJson(KNOWN) || {}) {
  const out = new Map();
  for (const [nom, v] of Object.entries(known)) {
    if (nom.startsWith('_') || !v || !Number.isFinite(v.ele)) continue;
    out.set(colKey(nom), { ele: v.ele, lat: v.lat, lon: v.lon });
  }
  return out;
}

/** Altitude du référentiel pour une fiche de col, ou null. Un homonyme
 * (plusieurs fiches de même nom) ne la prend que si le point du référentiel
 * est à moins de COL_MERGE_KM de la fiche : le col du Calvaire des Vosges ne
 * prend pas l'altitude de celui des Pyrénées (relecture). */
function altitudeReferentiel(c, connues, homonymes) {
  const k = connues.get(colKey(c.name));
  if (!k) return null;
  const situes = Number.isFinite(c.lat) && Number.isFinite(c.lon) && Number.isFinite(k.lat) && Number.isFinite(k.lon);
  // Deux points connus : la distance tranche, homonyme ou non (relecture
  // de fin de routine). Sans point, seul un nom unique prend l'altitude.
  if (situes) return distKm(c.lat, c.lon, k.lat, k.lon) <= COL_MERGE_KM ? k.ele : null;
  return (homonymes.get(colKey(c.name)) || 0) <= 1 ? k.ele : null;
}

/** Notre toit de chaque année curée : { col, col_id, altitude_m, source, etape }. */
function toitsCures(idx = colsIndex(), connues = altitudesConnues()) {
  const par = new Map();
  const homonymes = new Map();
  for (const c of idx.cols) homonymes.set(colKey(c.name), (homonymes.get(colKey(c.name)) || 0) + 1);
  for (const c of idx.cols) {
    for (const p of c.passages) {
      let alt = Number.isFinite(p.altitude_m) ? p.altitude_m : null;
      let source = 'profil';
      if (alt == null) {
        const k = altitudeReferentiel(c, connues, homonymes);
        if (Number.isFinite(k)) { alt = k; source = 'référentiel'; }
      }
      if (alt == null) continue;
      const cur = par.get(p.year);
      if (!cur || alt > cur.altitude_m) par.set(p.year, { col: p.label || c.name, col_id: c.id, altitude_m: alt, source, etape: String(p.stage) });
    }
  }
  return par;
}

// Mots qui disent la nature du point, pas son nom ; « port » est un col
// dans les Pyrénées (Port de Pailhères, Col de Pailhères).
const GENERIQUES = new Set(['col', 'port', 'cote', 'cime', 'mont', 'montee', 'pas', 'passo', 'colle']);
// Même sommet sous deux noms (graphie ou nom de la route), vérifié sur
// les deux sources : même altitude imprimée.
const ALIAS = new Map([
  ['restefond', 'bonette'],
  ['bonette restefond', 'bonette'],
  ['sestrieres', 'sestriere'],
  ['courchevel loze', 'loze'],
]);
function nomPropre(v) {
  const k = colKey(v).split(' ').filter((w) => w && !GENERIQUES.has(w)).join(' ');
  return ALIAS.get(k) || k;
}
/** Même col ? Les noms propres (sans « col », « port », « cime »…) sont
 * égaux, ou alias connus ; jamais un sous-ensemble de mots (« Col de
 * Portet » n'est pas le « Col du Portet-d'Aspet »). */
function memeCol(a, b) {
  const x = nomPropre(a);
  const y = nomPropre(b);
  return Boolean(x) && x === y;
}

/** Frise du toit de chaque année de 1903 à la dernière édition (curée ou
 * listée par Wikipédia), ou null sans le relevé de Wikipédia. */
function toit({ idx = colsIndex(), wiki = lireJson(FILE), connues = altitudesConnues() } = {}) {
  if (!wiki || !Array.isArray(wiki.toits)) return null;
  const nos = toitsCures(idx, connues);
  const curees = new Set(idx.years);
  const parWiki = new Map(wiki.toits.map((t) => [t.year, t]));
  const derniere = Math.max(PREMIERE - 1, ...idx.years, ...wiki.toits.map((t) => t.year));
  const annees = [];
  for (let y = PREMIERE; y <= derniere; y++) {
    if (NO_TOUR.includes(y)) continue;
    const w = parWiki.get(y) || null;
    const n = nos.get(y) || null;
    let statut;
    if (!curees.has(y)) statut = 'non transcrite';
    else if (!n) statut = 'sans altitude';
    else if (!w) statut = 'absent de Wikipédia';
    else if (!memeCol(n.col, w.col)) statut = 'col différent';
    else if (Math.abs(n.altitude_m - w.altitude_m) > ECART_M) statut = 'altitude différente';
    else statut = 'accord';
    annees.push({
      annee: y,
      statut,
      notre: n,
      wikipedia: w ? { col: w.col, altitude_m: w.altitude_m, etape: w.stage } : null,
    });
  }
  const compte = {};
  for (const a of annees) compte[a.statut] = (compte[a.statut] || 0) + 1;
  return { source: wiki.source, ecart_m: ECART_M, compte, annees };
}

/** Altitude du référentiel des cols (known_cols.json) quand un profil en
 * imprime une à moins de ECART_REF_M ; sinon null : un homonyme (col de la
 * Madeleine, 1993 m ou 448 m) ou le sommet plutôt que la route (cime de la
 * Bonette, 2860 m ou 2802 m) ne la reçoit pas (issue #1109). */
const ECART_REF_M = 30;
function altitudeReference(c, connues) {
  const imprimees = [...c.passages, ...(c.arrivees || [])].map((p) => p.altitude_m).filter(Number.isFinite);
  const k = connues.get(colKey(c.name));
  return k && imprimees.some((a) => Math.abs(a - k.ele) < ECART_REF_M) ? k.ele : null;
}

/**
 * Index des cols augmenté de l'altitude du référentiel (`altitude_ref_m`, #1109) et
 * du premier au sommet (issue #780), là où une source ouverte le donne : le toit de l'édition selon Wikipédia, même année, même
 * étape, même col. Copie : l'index d'origine n'est pas modifié.
 */
function colsAvecPremiers(idx = colsIndex(), wiki = lireJson(FILE)) {
  const source = wiki && wiki.source;
  const toits = (source && source.url ? wiki.toits : [])
    .flatMap((t) => [t, ...(t.autres || []).map((a) => ({ year: t.year, col: t.col, ...a }))])
    .filter((t) => t.premier);
  const connues = altitudesConnues();
  const cols = idx.cols.map((c) => ({
    ...c,
    ...(altitudeReference(c, connues) != null ? { altitude_ref_m: altitudeReference(c, connues) } : {}),
    passages: c.passages.map((p) => {
      const t = toits.find((x) => x.year === p.year && x.stage === String(p.stage) && memeCol(p.label || c.name, x.col));
      if (!t) return p;
      return { ...p, premier_au_sommet: { ...t.premier, source: `${source.url}?oldid=${source.revision}` } };
    }),
  }));
  return { ...idx, cols };
}

module.exports = { colsAvecPremiers, toit, toitsCures, memeCol, nomPropre, altitudesConnues, ECART_M };
