'use strict';
// Construit pipeline/data/vainqueurs_etapes.json (issue #781, story 44.15) :
// les victoires d'étape de chaque coureur, éditions masculines, lues dans
// Wikidata (CC0) avec la même requête et les mêmes règles que
// scripts/wikidata-victoires-pays.js — victoire au rang déprécié ou avec une
// cause de fin (disqualification) : déchue, non comptée ; étape gagnée par
// une équipe ou sans vainqueur : hors fichier ; ex aequo : chaque vainqueur
// compte. L'identité d'un coureur est son élément Wikidata, jamais son nom.
//
// Usage : node scripts/wikidata-vainqueurs.js           (réseau requis)
//         node scripts/wikidata-vainqueurs.js --alias   autres noms des
//         coureurs → pipeline/data/coureurs_alias.json (issue #970)
// La construction du site lit le fichier versionné, sans réseau.

const fs = require('fs');
const { FILE, ALIAS_FILE, aliasGardes, coureurs: lesCoureurs } = require('../pipeline/coureurs');
const { QID, NOM } = require('../pipeline/palmares');
const { sparql } = require('./lib/wikidata');
const { ETAPES, libelleEtape } = require('./wikidata-victoires-pays');

const id = (v) => (typeof v === 'string' ? v.replace('http://www.wikidata.org/entity/', '') : null);
const val = (b, k) => (b[k] ? b[k].value : null);

/** Libellé « toutes langues » (mul) des éléments sans libellé français ni
 * anglais : Wikidata y range désormais le nom de certains coureurs (Peter
 * Sagan, lu le 26/12/2026). */
const LIBELLES_MUL = (qids) => `SELECT ?w ?l WHERE { VALUES ?w { ${qids.map((q) => `wd:${q}`).join(' ')} } ?w rdfs:label ?l FILTER(LANG(?l) = "mul") }`;

/** Éléments de coureurs vainqueurs sans libellé français ni anglais. */
function sansLibelle(etapes) {
  return [...new Set(etapes.filter((b) => val(b, 'hum') && !val(b, 'wfr') && !val(b, 'wen')).map((b) => id(val(b, 'w'))).filter((q) => QID.test(q || '')))];
}

/** Lignes SPARQL → { coureurs: { Q: { nom, victoires: [[année, étape]] } },
 * dechues, sans_nom }. `noms` : libellés de repli (élément → nom). Une
 * victoire sans nom lisible est comptée dans `sans_nom`, jamais affichée
 * sous un Q-id nu. */
function versCoureurs(etapes, noms = {}) {
  const coureurs = {};
  const vus = new Set();
  let dechues = 0;
  let sansNom = 0;
  for (const b of etapes) {
    const annee = Number((val(b, 'l') || '').slice(0, 4));
    const s = id(val(b, 's'));
    const w = id(val(b, 'w'));
    if (!annee || !QID.test(s || '') || !QID.test(w || '') || !val(b, 'hum')) continue;
    const dechue = (val(b, 'rk') || '').endsWith('DeprecatedRank') || !!val(b, 'cause');
    const cle = `${s}/${w}/${dechue}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    if (dechue) { dechues++; continue; }
    const nom = String(val(b, 'wfr') || val(b, 'wen') || noms[w] || '').trim();
    if (!NOM.test(nom)) { sansNom++; continue; }
    (coureurs[w] || (coureurs[w] = { nom, victoires: [] })).victoires.push([annee, libelleEtape(val(b, 'sl'), annee)]);
  }
  const ordre = (a, b) => a[0] - b[0] || a[1].localeCompare(b[1], 'fr', { numeric: true });
  const tries = {};
  for (const q of Object.keys(coureurs).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))) {
    tries[q] = { nom: coureurs[q].nom, victoires: coureurs[q].victoires.sort(ordre) };
  }
  return { coureurs: tries, dechues, sans_nom: sansNom };
}

const total = (doc) => Object.values((doc && doc.coureurs) || {}).reduce((n, c) => n + c.victoires.length, 0);

/** N'écrase jamais le fichier par une réponse vide ou nettement plus courte. */
function ecrireSansRecul(file, doc) {
  let avant;
  try { avant = total(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { avant = 0; }
  const n = total(doc);
  if (!n || n < avant * 0.9) throw new Error(`Réponse incomplète : ${n} victoires contre ${avant} dans ${file} ; fichier non modifié.`);
  fs.writeFileSync(file, JSON.stringify(doc) + '\n');
  return n;
}

/** Alias français et anglais d'un lot d'éléments. */
const ALIAS = (qids) => `SELECT ?w ?a WHERE { VALUES ?w { ${qids.map((q) => `wd:${q}`).join(' ')} } ?w skos:altLabel ?a FILTER(LANG(?a) IN ("fr", "en")) }`;

/** Lignes SPARQL → { Q: [alias gardés] }, clés triées ; `noms` : élément →
 * nom affiché (un alias égal au nom n'apprend rien). */
function versAlias(lignes, noms) {
  const bruts = {};
  for (const b of lignes) {
    const w = id(val(b, 'w'));
    if (QID.test(w || '') && Object.prototype.hasOwnProperty.call(noms, w) && val(b, 'a')) (bruts[w] || (bruts[w] = [])).push(val(b, 'a'));
  }
  const out = {};
  for (const q of Object.keys(bruts).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))) {
    const gardes = aliasGardes(bruts[q], noms[q]);
    if (gardes.length) out[q] = gardes;
  }
  return out;
}

/** N'écrase jamais le fichier d'alias par une réponse vide ou nettement plus courte. */
function ecrireAliasSansRecul(file, doc) {
  let avant;
  try { avant = Object.keys(JSON.parse(fs.readFileSync(file, 'utf8')).alias || {}).length; } catch { avant = 0; }
  const n = Object.keys(doc.alias || {}).length;
  if (!n || n < avant * 0.9) throw new Error(`Réponse incomplète : ${n} coureurs avec alias contre ${avant} dans ${file} ; fichier non modifié.`);
  fs.writeFileSync(file, JSON.stringify(doc) + '\n');
  return n;
}

/** Alias absents du fichier en place : [[élément, alias]]. */
function aliasNouveaux(file, doc) {
  let avant;
  try { avant = JSON.parse(fs.readFileSync(file, 'utf8')).alias || {}; } catch { avant = {}; }
  return Object.entries(doc.alias || {}).flatMap(([q, l]) => l.filter((a) => !(avant[q] || []).includes(a)).map((a) => [q, a]));
}

async function mainAlias() {
  const vue = lesCoureurs();
  if (!vue) throw new Error('Aucun coureur : lancer d’abord le relevé des victoires.');
  const noms = Object.fromEntries(vue.coureurs.map((c) => [c.id, c.nom]));
  const ids = Object.keys(noms);
  const lignes = [];
  for (let i = 0; i < ids.length; i += 250) lignes.push(...await sparql(ALIAS(ids.slice(i, i + 250))));
  const doc = {
    _notes: [
      'Autres noms des coureurs (alias français et anglais de Wikidata, CC0), lus par scripts/wikidata-vainqueurs.js --alias.',
      'Servent à la recherche seulement, jamais affichés : un alias Wikidata n’est pas vérifié. Filtre : pipeline/coureurs.js, aliasGardes.',
    ],
    source: 'https://www.wikidata.org/',
    licence: 'CC0',
    generatedAt: new Date().toISOString().slice(0, 10),
    alias: versAlias(lignes, noms),
  };
  // Un alias nouveau se relit avant d'être publié : il parle d'une personne.
  const nouveaux = aliasNouveaux(ALIAS_FILE, doc);
  const n = ecrireAliasSansRecul(ALIAS_FILE, doc);
  for (const [q, a] of nouveaux) console.log(`À relire avant de commiter : ${noms[q]} (${q}) — ${a}`);
  console.log(`${n} coureurs avec alias, ${Object.values(doc.alias).reduce((t, a) => t + a.length, 0)} alias gardés sur ${lignes.length} lus → ${ALIAS_FILE}`);
}

async function main() {
  const etapes = await sparql(ETAPES);
  const manquants = sansLibelle(etapes);
  const noms = {};
  if (manquants.length) for (const b of await sparql(LIBELLES_MUL(manquants))) noms[id(val(b, 'w'))] = val(b, 'l');
  const v = versCoureurs(etapes, noms);
  const doc = {
    _notes: [
      "Victoires d'étape de chaque coureur, éditions masculines du Tour de France, lues dans Wikidata (CC0) par scripts/wikidata-vainqueurs.js.",
      "Clé : élément Wikidata du coureur. victoires : [année, libellé d'étape], dans l'ordre.",
      'Victoire déchue (rang déprécié ou cause de fin) : non comptée. Étape gagnée par une équipe : absente. Ex aequo : chaque vainqueur compte.',
    ],
    source: 'https://www.wikidata.org/',
    licence: 'CC0',
    generatedAt: new Date().toISOString().slice(0, 10),
    dechues: v.dechues,
    sans_nom: v.sans_nom,
    coureurs: v.coureurs,
  };
  const n = ecrireSansRecul(FILE, doc);
  console.log(`${n} victoires, ${Object.keys(doc.coureurs).length} coureurs, ${doc.dechues} déchues, ${doc.sans_nom} sans nom → ${FILE}`);
}

if (require.main === module) (process.argv.includes('--alias') ? mainAlias() : main()).catch((err) => { console.error(err); process.exit(1); });

module.exports = { versCoureurs, sansLibelle, ecrireSansRecul, versAlias, ecrireAliasSansRecul, aliasNouveaux };
