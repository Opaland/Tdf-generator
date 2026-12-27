'use strict';
// Le Tour en chiffres, 1903 → dernière édition (story 44.7, issue #770) :
// une ligne par année, construite sans réseau depuis
// pipeline/data/chiffres_wikidata.json (Wikidata, CC0, construit par
// scripts/wikidata-chiffres.js), pipeline/data/stage_towns.json (étapes
// et leurs distances) et, pour les éditions transcrites,
// pipeline/data/stage_itineraries.json (cols et côtes).

const fs = require('fs');
const path = require('path');
const { readEditions } = require('./editionPages');
const T = require('./traces');

const FILE = path.join(__dirname, 'data', 'chiffres_wikidata.json');
const TOWNS = path.join(__dirname, 'data', 'stage_towns.json');
const ITINERAIRES = path.join(__dirname, 'data', 'stage_itineraries.json');
const QID = /^Q[1-9]\d{0,9}$/;
/** Écart affiché entre la distance Wikidata et la somme des étapes (règle 12). */
const ECART_PCT = 1;
const PREMIERE = 1903;
/** Part des km d'une édition à tracer pour en dire le relief : en dessous,
 * quelques étapes de plaine ou de montagne feraient la moyenne. */
const RELIEF_PART_MIN = 0.8;

/** Relief d'une édition : mètres de dénivelé par km tracé (seule mesure qui
 * se compare quand toutes les étapes ne sont pas tracées), ou null. `traces` :
 * { étape: { km, d_plus, alt_trous } } ; les km sans altitude ne comptent pas,
 * leurs mètres manquant ; `km` : longueur de l'édition. */
function relief(traces, km) {
  const l = Object.entries(traces || {}).filter(([, t]) => t && Number.isFinite(t.d_plus) && t.km > 0);
  const mesures = (t) => t.km - ((t.alt_trous || []).reduce((s, [a, b]) => s + b - a + 1, 0) * T.PAS_ALT_M) / 1000;
  const total = l.reduce((s, [, t]) => s + mesures(t), 0);
  if (!(km > 0) || total < km * RELIEF_PART_MIN) return null;
  const d = l.reduce((s, [, t]) => s + t.d_plus, 0);
  return { denivele_km: Math.round((d / total) * 10) / 10, km_traces: Math.round(total), // Demi-étapes comptées une fois, comme `etapes`.
    etapes_tracees: new Set(l.map(([k]) => k.replace(/[a-z]$/, ''))).size };
}

/** Sources nommées sous chaque graphique. */
const SOURCES = {
  wikidata: { nom: 'Wikidata', licence: 'CC0', url: 'https://www.wikidata.org/' },
  etapes: { nom: 'étapes de stage_towns.json (Wikipédia, relevé ÉtapeForge)' },
  itineraires: { nom: 'itinéraires transcrits par ÉtapeForge (stage_itineraries.json)' },
  traces: { nom: 'tracés calculés par ÉtapeForge sur les routes d’aujourd’hui (BRouter, relief SRTM, © OpenStreetMap)', licence: 'ODbL', url: 'https://www.openstreetmap.org/copyright' },
};

function lireJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

/**
 * Séries par année.
 * @param {object} opts
 * @param {object} opts.wikidata éditions de chiffres_wikidata.json
 * @param {object} opts.towns éditions de stage_towns.json
 * @param {object} [opts.itineraires] éditions de stage_itineraries.json
 * @param {(annee: string) => object} [opts.traces] tracés d'une édition, par étape
 */
function construire({ wikidata, towns, itineraires = {}, traces = () => ({}) }) {
  if (!towns) return null;
  wikidata = wikidata || {};
  const hommes = {};
  for (const [cle, e] of Object.entries(towns)) {
    if (e && e.category !== 'femmes' && /^\d{4}$/.test(cle)) hommes[cle] = e;
  }
  const derniere = Math.max(...Object.keys(hommes).map(Number));
  if (!Number.isFinite(derniere)) return null;
  const annees = [];
  for (let a = PREMIERE; a <= derniere; a++) {
    const y = String(a);
    const e = hommes[y];
    const w = wikidata[y];
    if (!e && !w) { annees.push({ annee: a, tour: false }); continue; }
    const etapes = e ? e.stages || [] : [];
    const dists = etapes.map((s) => s.distanceKm);
    const somme = etapes.length && dists.every((d) => Number.isFinite(d) && d > 0)
      ? Math.round(dists.reduce((t, d) => t + d, 0)) : null;
    const dw = w && Number.isFinite(w.distance_km) ? w.distance_km : null;
    const ecart = somme !== null && dw ? Math.round(((somme - dw) / dw) * 1000) / 10 : null;
    const ligne = {
      annee: a, tour: true, qid: w && QID.test(w.qid || '') ? w.qid : null,
      distance_wikidata: dw, distance_etapes: somme,
      ecart_pct: ecart !== null && Math.abs(ecart) > ECART_PCT ? ecart : null,
      // Une demi-étape (1970 : 3a et 3b, même numéro) ne compte qu'une fois.
      etapes: e ? new Set(etapes.map((x) => String(x.number))).size : null,
      partants: w && Number.isInteger(w.partants) ? w.partants : null,
      arrivants: w && Number.isInteger(w.arrivants) ? w.arrivants : null,
      grand_depart: w && w.grand_depart ? { nom: w.grand_depart.nom, pays: w.grand_depart.pays_nom || null,
        france: typeof w.grand_depart.france === 'boolean' ? w.grand_depart.france : null } : null,
      transcrite: !!itineraires[y],
    };
    if (ligne.transcrite) {
      let cols = 0;
      let cotes = 0;
      for (const s of Object.values(itineraires[y].stages || {})) {
        for (const t of s.towns || []) {
          if (t.kind === 'col') cols++;
          else if (t.kind === 'côte') cotes++;
        }
      }
      ligne.cols = cols;
      ligne.cotes = cotes;
      // Édition transcrite en partie : nombre d'étapes transcrites et
      // d'étapes au profil incomplet, affichés à côté (règle 12).
      // Même base que `etapes` : numéros distincts (4a et 4b font l'étape 4,
      // le prologue est l'étape 0).
      const its = itineraires[y].stages || {};
      ligne.etapes_transcrites = new Set(Object.keys(its).map((k) => k.replace(/[a-z]$/, ''))).size;
      Object.assign(ligne, relief(traces(y), somme || dw));
      ligne.etapes_partielles = Object.values(its).filter((x) => x.partial).length;
    }
    annees.push(ligne);
  }
  const tours = annees.filter((x) => x.tour);
  return {
    sources: SOURCES,
    seuil_ecart_pct: ECART_PCT,
    compte: {
      editions: tours.length,
      sans_tour: annees.filter((x) => !x.tour).map((x) => x.annee),
      ecarts: tours.filter((x) => x.ecart_pct !== null).length,
      grands_departs_etranger: tours.filter((x) => x.grand_depart && x.grand_depart.france === false).length,
      // Années dont Wikidata ne situe pas le Grand Départ : le compte
      // ci-dessus est alors un minimum.
      grand_depart_inconnu: tours.filter((x) => !x.grand_depart || x.grand_depart.france === null).map((x) => x.annee),
    },
    annees,
  };
}

let cache = null;
/** Appel par défaut (route, site) : gardé tant que les sources ne changent pas. */
function chiffres(opts) {
  if (opts) return construire(opts);
  const fichiersTraces = fs.existsSync(T.DIR) ? fs.readdirSync(T.DIR).sort().map((f) => path.join(T.DIR, f)) : [];
  const empreinte = [FILE, TOWNS, ITINERAIRES, ...fichiersTraces].map((f) => {
    try { const st = fs.statSync(f); return `${st.mtimeMs}:${st.size}`; } catch { return '-'; }
  }).join('|');
  if (cache && cache.empreinte === empreinte) return cache.resultat;
  let itineraires = {};
  try { itineraires = readEditions(ITINERAIRES); } catch { /* pas d'itinéraires */ }
  const w = lireJson(FILE);
  const t = lireJson(TOWNS);
  const resultat = construire({ wikidata: w && w.editions, towns: t && t.editions, itineraires,
    traces: (y) => (T.tracesEdition(y, { editions: itineraires }) || { etapes: {} }).etapes });
  cache = { empreinte, resultat };
  return resultat;
}

module.exports = { chiffres, construire, relief, FILE, QID, ECART_PCT };
