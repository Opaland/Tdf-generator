'use strict';
// Liens externes de chaque édition (issue #774, story 44.1) : tirés de
// pipeline/data/edition_links.json (Wikidata, CC0), construit par
// scripts/build-edition-links.js. Seuls des identifiants y sont gardés ; les
// URL sont construites ici, toujours en https, vers des hôtes connus.
// ProCyclingStats et FirstCycling : liens seulement, aucune donnée reprise
// (Epic 44, règle commune). La carte de l'édition n'est pas copiée : elle est
// liée à sa page Commons, qui porte sa licence et ses auteurs.

const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'data', 'edition_links.json');

/** Motif de chaque champ : une valeur qui n'y répond pas est refusée. */
const MOTIFS = {
  qid: /^Q[1-9]\d{0,9}$/,
  wikipedia_fr: /^[^\s#<>[\]{}|/][^#<>[\]{}|\n]{0,200}$/,
  wikipedia_en: /^[^\s#<>[\]{}|/][^#<>[\]{}|\n]{0,200}$/,
  commons: /^[^\s#<>[\]{}|/][^#<>[\]{}|\n]{0,200}$/,
  carte: /^[^\s#<>[\]{}|/:][^#<>[\]{}|/:\n]{0,200}\.(png|svg|jpe?g|gif)$/i,
  procyclingstats: /^[1-9]\d{0,8}$/,
  firstcycling: /^[1-9]\d{0,5}&y=\d{4}$/,
};

/** Valeurs valides d'une entrée (les autres sont retirées). */
function valide(entree) {
  const out = {};
  if (!entree || typeof entree !== 'object') return out;
  for (const [k, re] of Object.entries(MOTIFS)) {
    if (typeof entree[k] === 'string' && re.test(entree[k])) out[k] = entree[k];
  }
  return out;
}

const titre = (t) => encodeURIComponent(t.replace(/ /g, '_')).replace(/%2F/g, '/');

let cache = null;
function lire(file = FILE) {
  if (file !== FILE) return JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!cache) cache = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { editions: {} };
  return cache;
}

/** Liens d'une édition masculine : { qid, liens: [{ libelle, url, note? }] },
 * ou { qid: null, liens: [] } sans correspondance Wikidata. */
function liensEdition(year, doc = lire()) {
  const e = valide(((doc && doc.editions) || {})[String(year)]);
  if (!e.qid) return { qid: null, liens: [] };
  const liens = [];
  if (e.wikipedia_fr) liens.push({ libelle: 'Wikipédia (fr)', url: `https://fr.wikipedia.org/wiki/${titre(e.wikipedia_fr)}` });
  if (e.wikipedia_en) liens.push({ libelle: 'Wikipédia (en)', url: `https://en.wikipedia.org/wiki/${titre(e.wikipedia_en)}` });
  // Relecture adverse : 1908, 1909, 1912 et 1923 pointaient la carte d'une
  // autre année (« Tour_de_France_1907_map-fr.svg » pour 1908). Une carte
  // n'est liée que si son nom porte l'année de l'édition.
  if (e.carte && e.carte.includes(String(year))) liens.push({ libelle: 'Carte du parcours (Wikimedia Commons)', url: `https://commons.wikimedia.org/wiki/File:${titre(e.carte)}`, note: 'licence et auteurs sur sa page' });
  if (e.commons) liens.push({ libelle: 'Images (Wikimedia Commons)', url: `https://commons.wikimedia.org/wiki/Category:${titre(e.commons)}` });
  liens.push({ libelle: 'Wikidata', url: `https://www.wikidata.org/wiki/${e.qid}` });
  if (e.procyclingstats) liens.push({ libelle: 'ProCyclingStats', url: `https://www.procyclingstats.com/race.php?id=${e.procyclingstats}`, note: 'lien seulement' });
  if (e.firstcycling) {
    const [r, y] = e.firstcycling.split('&y=');
    liens.push({ libelle: 'FirstCycling', url: `https://firstcycling.com/race.php?r=${r}&y=${y}`, note: 'lien seulement' });
  }
  return { qid: e.qid, liens };
}

/** Hôtes admis dans un lien (test). */
const HOTES = new Set(['fr.wikipedia.org', 'en.wikipedia.org', 'commons.wikimedia.org', 'www.wikidata.org', 'www.procyclingstats.com', 'firstcycling.com']);

module.exports = { MOTIFS, HOTES, valide, liensEdition, FILE, _resetCache: () => { cache = null; } };
