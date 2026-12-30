'use strict';
// Vue d'ensemble des tracés (story 55.1, issue #1169) : tous les tracés
// routés à jour (pipeline/traces.js, tracesEdition), simplifiés pour tenir
// sur une page, et la couverture de chaque année depuis 1903. Une étape sans
// tracé n'est pas dessinée — jamais de ligne droite à sa place. Sans réseau,
// lecture seule.

const fs = require('fs');
const path = require('path');
const T = require('./traces');
const { NO_TOUR, stageOrder } = require('./editionPages');

const TOWNS = path.join(__dirname, 'data', 'stage_towns.json');
/** Écart maximal (m) entre la ligne publiée et le tracé routé. La carte de la
 * page ne zoome pas au-delà de 9 (≈ 200 m par pixel). */
const TOLERANCE_M = 500;
/** Positions publiées au millième de degré (≈ 100 m). */
const PRECISION = 1000;

/** [[lat], [lon]] en écarts successifs (encoderEntiers). */
function alleger(trace) {
  const ligne = T.decoderLigne(trace.ligne);
  const pts = T.simplifier(ligne, TOLERANCE_M).map((i) => ligne[i]);
  return ['lat', 'lon'].map((k) => T.encoderEntiers(pts.map((p) => Math.round(p[k] * PRECISION))));
}

/**
 * @param {object} opts
 * @param {object} opts.programme année → nombre d'étapes au programme
 *   (demi-étapes et prologue comptés chacun)
 * @param {object} opts.transcrites année → clés des étapes transcrites
 * @param {Function} opts.traces année → tracesEdition()
 * @param {number[]} opts.sansTour années sans Tour
 */
function construire({ programme, transcrites, traces, sansTour }) {
  const ans = Object.keys(programme).map(Number).sort((a, b) => a - b);
  const sans = new Set(sansTour);
  const annees = [];
  for (let y = ans[0]; y <= ans[ans.length - 1]; y++) {
    const cles = stageOrder(transcrites[y] || []);
    const t = traces(y);
    const etapes = cles.filter((k) => t && t.etapes[k]).map((k) => [k, ...alleger(t.etapes[k])]);
    annees.push({
      annee: y,
      total: Math.max(programme[y] || 0, cles.length),
      tracees: etapes.length,
      manquantes: cles.filter((k) => !(t && t.etapes[k])),
      etapes,
      ...(sans.has(y) ? { sans_tour: true } : {}),
    });
  }
  return { tolerance_m: TOLERANCE_M, precision: PRECISION, annees };
}

let cache = null;
/** Vue des données du dépôt, gardée tant que les fichiers ne changent pas. */
function vueEnsemble() {
  const date = (f) => { const s = fs.statSync(f); return `${s.mtimeMs}:${s.size}`; };
  const cle = [date(TOWNS), date(path.join(__dirname, 'data', 'stage_itineraries.json')), T.cleFichiers()].join('|');
  if (cache && cache.cle === cle) return cache.vue;
  const towns = JSON.parse(fs.readFileSync(TOWNS, 'utf8')).editions;
  const programme = {};
  for (const [k, e] of Object.entries(towns)) if (/^\d{4}$/.test(k) && e.category !== 'femmes') programme[k] = e.stages.length;
  const transcrites = {};
  for (const [k, e] of Object.entries(T.editionsTranscrites())) if (T.YEAR_RE.test(k)) transcrites[k] = Object.keys(e.stages || {});
  const vue = construire({ programme, transcrites, traces: (y) => T.tracesEdition(y), sansTour: NO_TOUR });
  cache = { cle, vue };
  return vue;
}

module.exports = { vueEnsemble, construire, TOLERANCE_M, PRECISION };
