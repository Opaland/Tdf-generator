'use strict';
// Coureurs du palmarès et des victoires d'étape (issue #781, story 44.15).
// Périmètre étroit : un index vers les éditions, jamais une biographie —
// ni temps, ni classement complet, ni nationalité, ni date de naissance.
// Identité : l'élément Wikidata du coureur, seule clé de jointure entre
// pipeline/data/vainqueurs_etapes.json (scripts/wikidata-vainqueurs.js) et
// pipeline/data/palmares.json ; jamais le nom. Notre liste d'étapes
// (Wikipédia) ne sert qu'au recoupement, affiché.

const fs = require('fs');
const path = require('path');
const { CLASSEMENTS, QID, NOM, FILE: PALMARES } = require('./palmares');

const FILE = path.join(__dirname, 'data', 'vainqueurs_etapes.json');
const VILLES = path.join(__dirname, 'data', 'stage_towns.json');
const DATE = /^\d{4}-\d\d-\d\d$/;
// Libellé d'étape : « étape 13 », « étape 17b », « prologue »…
const ETAPE = /^[\p{L}\d .'’-]{1,40}$/u;

const lireJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

/** Nom comparable : sans accents, casse, espaces ni ponctuation. */
const pli = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');

/** « étape 17b » → { numero: 17, cle: '17b' } ; « prologue » → { numero: 0,
 * cle: '0' } (clé d'un prologue transcrit) ; libellé non reconnu → null. */
function numeroEtape(libelle) {
  if (libelle === 'prologue') return { numero: 0, cle: '0' };
  const m = /^étape (\d{1,2})([a-c]?)$/.exec(libelle || '');
  return m ? { numero: Number(m[1]), cle: `${Number(m[1])}${m[2]}` } : null;
}

const rangEtape = (libelle) => { const n = numeroEtape(libelle); return n ? n.numero : 99; };

/**
 * @param {object} opts
 * @param {object} opts.victoires doc de vainqueurs_etapes.json
 * @param {object} [opts.palmares] doc de palmares.json
 * @param {object} [opts.editions] éditions de stage_towns.json (recoupement)
 * @param {(annee:number)=>string[]} [opts.transcrites] clés des étapes transcrites d'une année
 */
function construire({ victoires, palmares = null, editions = null, transcrites = () => [] }) {
  if (!victoires || !victoires.coureurs) return null;
  const par = new Map();
  const fiche = (qid, nom) => {
    if (!QID.test(qid || '') || !NOM.test(nom || '')) return null;
    if (!par.has(qid)) par.set(qid, { id: qid, nom, etapes: [], palmares: {} });
    return par.get(qid);
  };
  const cles = new Map();
  const transcrite = (annee, cle) => {
    if (!cles.has(annee)) cles.set(annee, new Set(transcrites(annee)));
    return cles.get(annee).has(cle);
  };
  // Années dont au moins une étape est transcrite : la page de l'édition existe.
  const editionTranscrite = (annee) => { transcrite(annee, ''); return cles.get(annee).size > 0; };

  let concordantes = 0;
  const ecarts = [];
  for (const [qid, c] of Object.entries(victoires.coureurs)) {
    const f = fiche(qid, c && c.nom);
    if (!f) continue;
    for (const v of Array.isArray(c.victoires) ? c.victoires : []) {
      const [annee, etape] = Array.isArray(v) ? v : [];
      if (!Number.isInteger(annee) || annee < 1903 || annee > 2100 || !ETAPE.test(etape || '')) continue;
      const n = numeroEtape(etape);
      const e = { annee, etape };
      if (n && transcrite(annee, n.cle)) e.cle = n.cle;
      f.etapes.push(e);
      // Recoupement : le vainqueur que notre liste d'étapes (Wikipédia)
      // donne à l'étape du même numéro — plusieurs pour des demi-étapes.
      const ed = editions && editions[String(annee)];
      if (!ed || !n) { ecarts.push({ annee, etape, id: qid, wikidata: c.nom, nous: null }); continue; }
      const noms = ed.stages.filter((s) => s.number === n.numero).map((s) => String(s.winner || ''));
      if (noms.some((x) => pli(x).includes(pli(c.nom)))) concordantes++;
      else ecarts.push({ annee, etape, id: qid, wikidata: c.nom, nous: noms.length ? noms.join(' ; ') : null });
    }
  }

  const libelles = Object.fromEntries(CLASSEMENTS.map(([cle, , libelle]) => [cle, libelle]));
  for (const [y, e] of Object.entries((palmares && palmares.editions) || {})) {
    const annee = Number(y);
    if (!Number.isInteger(annee)) continue;
    for (const cle of Object.keys(libelles)) {
      const x = e && e[cle];
      if (!x || x.vacant === true) continue;
      const f = fiche(x.qid, x.nom);
      if (f) (f.palmares[cle] || (f.palmares[cle] = [])).push(annee);
    }
  }

  const coureurs = [...par.values()].filter((f) => f.etapes.length || Object.keys(f.palmares).length).map((f) => {
    const lignes = CLASSEMENTS.filter(([cle]) => f.palmares[cle]).map(([cle, , libelle]) => ({ cle, libelle, annees: f.palmares[cle].sort((a, b) => a - b) }));
    const annees = [...f.etapes.map((e) => e.annee), ...lignes.flatMap((l) => l.annees)];
    return {
      id: f.id, nom: f.nom,
      victoires: f.etapes.length,
      tours: (f.palmares.vainqueur || []).length,
      premiere: Math.min(...annees), derniere: Math.max(...annees),
      palmares: lignes,
      // Prologue avant l'étape 1 de son année (issue #966) ; libellé non
      // reconnu : après les étapes numérotées.
      etapes: f.etapes.sort((a, b) => a.annee - b.annee || rangEtape(a.etape) - rangEtape(b.etape) || a.etape.localeCompare(b.etape, 'fr', { numeric: true })),
    };
  }).sort((a, b) => b.victoires - a.victoires || b.tours - a.tours || a.nom.localeCompare(b.nom, 'fr'));

  const total = coureurs.reduce((n, c) => n + c.victoires, 0);
  const annees = new Set(coureurs.flatMap((c) => [...c.etapes.map((e) => e.annee), ...c.palmares.flatMap((l) => l.annees)]));
  return {
    source: { url: 'https://www.wikidata.org/', licence: 'CC0', lu: DATE.test(victoires.generatedAt || '') ? victoires.generatedAt : null },
    compte: {
      coureurs: coureurs.length,
      vainqueurs_etape: coureurs.filter((c) => c.victoires).length,
      sans_victoire: coureurs.filter((c) => !c.victoires).length,
      victoires: total,
      dechues: Number(victoires.dechues) || 0,
      sans_nom: Number(victoires.sans_nom) || 0,
    },
    // Éditions qui ont leur page (edition.html) : une année s'y lie.
    transcrites: [...annees].filter(editionTranscrite).sort((a, b) => a - b),
    recoupement: { concordantes, ecarts: ecarts.sort((a, b) => a.annee - b.annee || a.etape.localeCompare(b.etape, 'fr', { numeric: true })) },
    coureurs,
  };
}

let cache = null;
/** Vue complète, calculée une fois ; null sans fichier de victoires. */
function coureurs() {
  if (cache) return cache.vue;
  const victoires = lireJson(FILE);
  const villes = lireJson(VILLES);
  let transcrites = () => [];
  try { transcrites = require('./recits').curatedKeys; } catch { /* pas d'itinéraires */ }
  const vue = construire({ victoires, palmares: lireJson(PALMARES), editions: villes && villes.editions, transcrites });
  cache = { vue };
  return vue;
}

module.exports = { FILE, coureurs, construire, numeroEtape, pli, _resetCache: () => { cache = null; } };
