'use strict';
// Construit pipeline/data/vainqueurs_liens.json (issue #1131) : pour chaque
// édition masculine, l'élément Wikidata du coureur que la cellule
// « vainqueur » de Wikipédia (stage_towns.json) désigne. Deux conditions :
// Wikidata crédite cet élément de cette étape-là, et le nom écrit par la
// cellule (hors GRAPHIES_RELUES) est l'un de ceux que l'élément porte (libellé ou alias, toutes
// langues, nom de naissance, titre de son article Wikipédia), accents et
// casse mis à part — égalité, jamais ressemblance. Sinon les sources ne
// s'accordent pas : aucun lien.
//
// Usage : NODE_USE_ENV_PROXY=1 node scripts/wikidata-liens-vainqueurs.js
// (réseau requis, après wikidata-vainqueurs.js ; la construction du site lit
// le fichier versionné).

const fs = require('fs');
const path = require('path');
const { sparql } = require('./lib/wikidata');
const { LIENS_FILE, clesEtapes, clesCreditees } = require('../pipeline/vainqueursFiches');
const { vainqueurEtape } = require('../pipeline/editionPages');
const { pli } = require('../pipeline/coureurs');

const DATA = path.join(__dirname, '..', 'pipeline', 'data');
const lire = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));

/** Tous les noms d'un lot d'éléments. */
const NOMS = (qids) => `SELECT ?w ?n WHERE { VALUES ?w { ${qids.map((q) => `wd:${q}`).join(' ')} }
  { ?w rdfs:label ?n } UNION { ?w skos:altLabel ?n } UNION { ?w wdt:P1477 ?n } UNION { ?w wdt:P1559 ?n }
  UNION { ?a schema:about ?w ; schema:name ?n ; schema:isPartOf ?site . FILTER(CONTAINS(STR(?site), "wikipedia.org")) } }`;

/** Lignes SPARQL → Map élément → noms pliés (la précision entre parenthèses
 * d'un titre d'article retirée). */
function versNoms(lignes) {
  const out = new Map();
  for (const b of lignes) {
    const q = String((b.w && b.w.value) || '').replace('http://www.wikidata.org/entity/', '');
    const n = pli(String((b.n && b.n.value) || '').replace(/\s*\([^)]*\)\s*$/, ''));
    if (!/^Q\d+$/.test(q) || !n) continue;
    if (!out.has(q)) out.set(q, new Set());
    out.get(q).add(n);
  }
  return out;
}

/** Graphies de Wikipédia qu'aucun nom de l'élément ne porte, rapprochées à la
 * main et relues une à une (29/12/2026) : même étape, un seul vainqueur dans
 * chaque source, une lettre ou une translittération d'écart. L'élément doit
 * toujours être crédité de l'étape. */
const GRAPHIES_RELUES = {
  'Rafaele di Paco': 'Q2039370', // Raffaele Di Paco
  'Jean Goldschmidt': 'Q973257', // Jean Goldschmit
  'Serhiy Ushakov': 'Q2714838', // Sergueï Outschakov
};

/** { année: { nom de la cellule: QID } }. Un nom qui désigne deux éléments la
 * même année n'est pas gardé. */
function assembler(editions, victoires, noms) {
  const annees = {};
  for (const [y, e] of Object.entries(editions).sort()) {
    if (e.category !== 'hommes') continue;
    const cles = clesEtapes(e.stages);
    const credites = clesCreditees(victoires, Number(y), cles);
    const trouves = new Map();
    e.stages.forEach((s, i) => {
      const v = vainqueurEtape(s.winner);
      for (const { nom } of (v && v.coureurs) || []) {
        for (const q of credites.get(cles[i]) || []) {
          if (GRAPHIES_RELUES[nom] !== q && !(noms.has(q) && noms.get(q).has(pli(nom)))) continue;
          if (!trouves.has(nom)) trouves.set(nom, new Set());
          trouves.get(nom).add(q);
        }
      }
    });
    const uniques = [...trouves].filter(([, s]) => s.size === 1).sort((a, b) => a[0].localeCompare(b[0], 'fr'));
    if (uniques.length) annees[y] = Object.fromEntries(uniques.map(([nom, s]) => [nom, [...s][0]]));
  }
  return annees;
}

async function main() {
  const victoires = lire('vainqueurs_etapes.json');
  const ids = Object.keys(victoires.coureurs);
  const lignes = [];
  for (let i = 0; i < ids.length; i += 100) lignes.push(...await sparql(NOMS(ids.slice(i, i + 100))));
  const doc = {
    _notes: [
      'Élément Wikidata du coureur que désigne le nom de vainqueur écrit par Wikipédia (stage_towns.json), éditions masculines, lu par scripts/wikidata-liens-vainqueurs.js (issue #1131).',
      'Clé : année, puis nom de la cellule. L’élément est crédité de l’étape par Wikidata et porte ce nom (libellé, alias, nom de naissance ou titre d’article). Sinon, rien.',
    ],
    source: 'https://www.wikidata.org/',
    licence: 'CC0',
    generatedAt: new Date().toISOString().slice(0, 10),
    annees: assembler(lire('stage_towns.json').editions, victoires, versNoms(lignes)),
  };
  const compte = (d) => Object.values((d && d.annees) || {}).reduce((n, a) => n + Object.keys(a).length, 0);
  let avant = 0;
  try { avant = compte(JSON.parse(fs.readFileSync(LIENS_FILE, 'utf8'))); } catch { /* premier relevé */ }
  const n = compte(doc);
  if (!n || n < avant * 0.9) throw new Error(`Réponse incomplète : ${n} noms contre ${avant} ; fichier non modifié.`);
  fs.writeFileSync(LIENS_FILE, JSON.stringify(doc) + '\n');
  console.log(`${n} noms liés sur ${Object.keys(doc.annees).length} éditions → ${LIENS_FILE}`);
}

if (require.main === module) main().catch((err) => { console.error(err); process.exit(1); });

module.exports = { versNoms, assembler };
