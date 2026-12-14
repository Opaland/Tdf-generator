'use strict';
// Toit du Tour par édition (story 44.5, issue #771) : le plus haut col ou
// côte des itinéraires curés, recoupé avec la liste de la Wikipédia anglaise
// (pipeline/data/toit_wikipedia.json, scripts/wikipedia-toit.js). Altitude
// imprimée sur le profil, sinon celle du référentiel known_cols.json, la
// source étant toujours dite. Lecture seule.

const fs = require('fs');
const path = require('path');
const { colsIndex, colKey, NO_TOUR } = require('./editionPages');

const FILE = path.join(__dirname, 'data', 'toit_wikipedia.json');
const KNOWN = path.join(__dirname, 'data', 'known_cols.json');
const PREMIERE = 1903;
/** Écart d'altitude au-delà duquel deux toits sont dits différents (m). */
const ECART_M = 10;

function lireJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

/** Altitudes du référentiel known_cols.json, par clé de nom. */
function altitudesConnues(known = lireJson(KNOWN) || {}) {
  const out = new Map();
  for (const [nom, v] of Object.entries(known)) {
    if (nom.startsWith('_') || !v || !Number.isFinite(v.ele)) continue;
    out.set(colKey(nom), v.ele);
  }
  return out;
}

/** Notre toit de chaque année curée : { col, col_id, altitude_m, source, etape }. */
function toitsCures(idx = colsIndex(), connues = altitudesConnues()) {
  const par = new Map();
  for (const c of idx.cols) {
    for (const p of c.passages) {
      let alt = Number.isFinite(p.altitude_m) ? p.altitude_m : null;
      let source = 'profil';
      if (alt == null) {
        const k = connues.get(colKey(c.name));
        if (Number.isFinite(k)) { alt = k; source = 'référentiel'; }
      }
      if (alt == null) continue;
      const cur = par.get(p.year);
      if (!cur || alt > cur.altitude_m) par.set(p.year, { col: c.name, col_id: c.id, altitude_m: alt, source, etape: String(p.stage) });
    }
  }
  return par;
}

/** Même col ? Les mots de la clé du nom le plus court sont tous dans
 * l'autre (« Col de la Loze » et « Courchevel Col de la Loze ») ; « port »
 * vaut « col » dans les Pyrénées (Port de Pailhères, Col de Pailhères). */
const mots = (v) => colKey(v).split(' ').filter((w) => w && w !== 'port');
function memeCol(a, b) {
  const [x, y] = [mots(a), mots(b)].sort((p, q) => p.length - q.length);
  return x.length > 0 && x.every((w) => y.includes(w));
}

/** Frise du toit de chaque année de 1903 à la dernière édition (curée ou
 * listée par Wikipédia), ou null sans le relevé de Wikipédia. */
function toit({ idx = colsIndex(), wiki = lireJson(FILE), connues = altitudesConnues() } = {}) {
  if (!wiki || !Array.isArray(wiki.toits)) return null;
  const nos = toitsCures(idx, connues);
  const curees = new Set(idx.years);
  const parWiki = new Map(wiki.toits.map((t) => [t.year, t]));
  const derniere = Math.max(...idx.years, ...wiki.toits.map((t) => t.year));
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

module.exports = { toit, toitsCures, memeCol, altitudesConnues, ECART_M };
