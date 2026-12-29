'use strict';
// Du vainqueur d'étape lu dans Wikipédia à sa fiche coureur (issue #1131).
// Jointure par identifiant Wikidata seulement : l'élément que désigne le nom
// de la cellule (vainqueurs_liens.json) doit être celui que Wikidata crédite
// de cette étape-là (vainqueurs_etapes.json). Sinon, les sources ne
// s'accordent pas, ou ne se prononcent pas : aucun lien.

const fs = require('fs');
const path = require('path');
const { numeroEtape } = require('./coureurs');
const { stageLabels } = require('./placeSearch');

const LIENS_FILE = path.join(__dirname, 'data', 'vainqueurs_liens.json');
const VICTOIRES_FILE = path.join(__dirname, 'data', 'vainqueurs_etapes.json');
const lire = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };

/** Clés du site d'une liste d'étapes de stage_towns.json : « 0 » pour un
 * prologue, « 12a » pour une demi-étape (stageLabels). */
function clesEtapes(stages) {
  const libelles = stageLabels((stages || []).map((s) => s.number));
  return libelles.map((l, i) => (stages[i].prologue ? '0' : l));
}

/** Clés du site pour les clés d'étape de Wikidata : en 1967 et 1968, le
 * prologue (« 0 ») et l'étape « 1 » sont les étapes 1a et 1b de Wikipédia.
 * `prologue` : Wikidata donne un prologue cette année-là ; `existe(cle)` :
 * la liste des étapes porte cette clé. */
function cleSite(cle, prologue, existe) {
  if (prologue && !existe('0') && existe('1a')) {
    if (cle === '0') return '1a';
    if (cle === '1') return '1b';
  }
  return cle;
}

/** Clé d'étape du site → éléments que Wikidata crédite, pour une édition.
 * `doc` : vainqueurs_etapes.json ; `cles` : toutes les clés de l'édition. */
function clesCreditees(doc, annee, cles) {
  const toutes = new Set(cles);
  const lignes = [];
  for (const [qid, c] of Object.entries((doc && doc.coureurs) || {})) {
    for (const [an, libelle] of c.victoires || []) {
      const n = an === annee && numeroEtape(libelle);
      if (n) lignes.push([n.cle, qid]);
    }
  }
  const prologue = lignes.some(([k]) => k === '0');
  const out = new Map();
  for (const [k, qid] of lignes) {
    const cle = cleSite(k, prologue, (x) => toutes.has(x));
    if (!out.has(cle)) out.set(cle, new Set());
    out.get(cle).add(qid);
  }
  return out;
}

let cache = null;
function donnees() {
  if (!cache) cache = { liens: lire(LIENS_FILE).annees || {}, victoires: lire(VICTOIRES_FILE), annees: new Map() };
  return cache;
}

/**
 * Les coureurs d'une étape, chacun avec `id` (élément Wikidata) quand les
 * deux sources le désignent. `cle` : clé de l'étape sur le site ;
 * `cles` : toutes les clés de l'édition.
 */
function avecFiches(coureurs, annee, cle, cles) {
  const { liens, victoires, annees } = donnees();
  const noms = Object.prototype.hasOwnProperty.call(liens, String(annee)) ? liens[String(annee)] : {};
  if (!annees.has(annee)) annees.set(annee, clesCreditees(victoires, annee, cles));
  const la = annees.get(annee).get(cle);
  return coureurs.map((c) => {
    const q = Object.prototype.hasOwnProperty.call(noms, c.nom) ? noms[c.nom] : null;
    return q && la && la.has(q) ? { ...c, id: q } : c;
  });
}

module.exports = { LIENS_FILE, clesEtapes, cleSite, clesCreditees, avecFiches };
