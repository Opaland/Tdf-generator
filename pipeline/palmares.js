'use strict';
// Palmarès de chaque édition (issue #767, story 44.3) : lu dans
// pipeline/data/palmares.json (Wikidata, CC0), construit par
// scripts/wikidata-palmares.js. Une place « déclarée vacante » reste
// vacante : elle n'est jamais comblée par le suivant. Les classements par
// équipes ne sont pas repris (le libellé Wikidata d'une équipe est son nom
// actuel, anachronique pour une édition ancienne).

const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'data', 'palmares.json');

/** Classements repris, dans l'ordre d'affichage : clé → [résultat(s) Wikidata, libellé]. */
const CLASSEMENTS = [
  ['vainqueur', 'Q20882667', 'Vainqueur'],
  ['deuxieme', 'Q20882668', '2e du classement général'],
  ['troisieme', 'Q20882669', '3e du classement général'],
  ['montagne', 'Q20883212', 'Meilleur grimpeur'],
  ['points', 'Q20883007', 'Classement par points'],
  // 1985 : Wikidata range le maillot blanc (Fabio Parra) sous « rookie
  // classification » (Q28092831) ; même classement (relecture adverse).
  ['jeune', ['Q20883139', 'Q28092831'], 'Meilleur jeune'],
];

const QID = /^Q[1-9]\d{0,9}$/;
// Un nom : lettres, espaces, points, apostrophes et traits d'union.
const NOM = /^\p{L}[\p{L}\p{M} .'’-]{0,79}$/u;

let cache = null;
function lire() {
  if (!cache) cache = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { editions: {} };
  return cache;
}

/** Palmarès d'une édition : { qid, source, lignes: [{ cle, libelle, coureur?:
 * { qid, nom, url }, vacant? }] }, ou null sans donnée (pas de section). Une
 * ligne malformée est omise. */
function palmaresEdition(year, doc = lire()) {
  const e = ((doc && doc.editions) || {})[String(year)];
  if (!e || !QID.test(e.qid || '')) return null;
  const lignes = [];
  for (const [cle, , libelle] of CLASSEMENTS) {
    const v = e[cle];
    if (!v) continue;
    if (v.vacant === true) lignes.push({ cle, libelle, vacant: true });
    else if (QID.test(v.qid || '') && NOM.test(v.nom || '')) {
      lignes.push({ cle, libelle, coureur: { qid: v.qid, nom: v.nom, url: `https://www.wikidata.org/wiki/${v.qid}` } });
    }
  }
  if (!lignes.length) return null;
  return { qid: e.qid, source: `https://www.wikidata.org/wiki/${e.qid}`, lignes };
}

module.exports = { CLASSEMENTS, QID, NOM, FILE, palmaresEdition, _resetCache: () => { cache = null; } };
