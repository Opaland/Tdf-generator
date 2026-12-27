'use strict';
// Construit pipeline/data/palmares.json (issue #767, story 44.3) : pour
// chaque édition masculine, vainqueur, 2e, 3e, meilleur grimpeur, classement
// par points et meilleur jeune, lus dans Wikidata (CC0) — déclaration
// « vainqueur » (P1346) qualifiée par son résultat (P2501). Une place
// « déclarée vacante » (P1534 = Q45123627) est gardée vacante. Jamais de
// complément depuis ProCyclingStats ni FirstCycling (Epic 44).
//
// Usage : node scripts/wikidata-palmares.js            (réseau requis, une requête)
//         node scripts/wikidata-palmares.js --femmes   Tour de France Femmes
//           → pipeline/data/palmares_femmes.json (issue #976)
// La construction du site lit le fichier versionné, sans réseau.

const { CLASSEMENTS, QID, NOM, FILE } = require('../pipeline/palmares');
const { FILE: FILE_FEMMES } = require('../pipeline/femmes');

const { sparql, ecrireSansRegression } = require('./lib/wikidata');
const VACANT = 'Q45123627';

/** Éditions à lire : classe Wikidata et libellé anglais. */
const requete = (femmes) => `SELECT ?l ?ed ?w ?wfr ?wen ?res ?fin WHERE {
  ${femmes ? '?ed wdt:P361|wdt:P3450|wdt:P31 wd:Q1542952' : '?ed wdt:P31 wd:Q33881'}; rdfs:label ?l .
  FILTER(LANG(?l) = "en" && REGEX(?l, "^[0-9]{4} Tour de France${femmes ? ' Femmes' : ''}$"))
  ?ed p:P1346 ?st . ?st ps:P1346 ?w; pq:P2501 ?res .
  VALUES ?res { ${CLASSEMENTS.flatMap(([, q]) => [].concat(q)).map((q) => `wd:${q}`).join(' ')} }
  OPTIONAL { ?st pq:P1534 ?fin }
  OPTIONAL { ?w rdfs:label ?wfr FILTER(LANG(?wfr) = "fr") }
  OPTIONAL { ?w rdfs:label ?wen FILTER(LANG(?wen) = "en") }
}`;
const QUERY = requete(false);

const id = (v) => (typeof v === 'string' ? v.replace('http://www.wikidata.org/entity/', '') : null);

/** Lignes SPARQL → { année: { qid, <classement>: { qid, nom } | { vacant: true } } }.
 * Deux titulaires pour un même classement (ex aequo ou donnée en double) :
 * la ligne est écartée et signalée, jamais choisie au hasard. */
function versPalmares(bindings) {
  const parRes = Object.fromEntries(CLASSEMENTS.flatMap(([cle, q]) => [].concat(q).map((x) => [x, cle])));
  const editions = {};
  const rejets = [];
  const vus = {};
  for (const b of bindings) {
    const val = (k) => (b[k] ? b[k].value : null);
    const year = (val('l') || '').slice(0, 4);
    const cle = parRes[id(val('res'))];
    if (!/^\d{4}$/.test(year) || !cle) continue;
    const ed = id(val('ed'));
    const e = editions[year] || (editions[year] = { qid: ed });
    const vacant = id(val('fin')) === VACANT;
    const nom = (val('wfr') || val('wen') || '').trim();
    const ligne = vacant ? { vacant: true } : { qid: id(val('w')), nom };
    if (!vacant && !(QID.test(ligne.qid || '') && NOM.test(nom))) { rejets.push(`${year} ${cle} : ${JSON.stringify(ligne).slice(0, 80)}`); continue; }
    const k = `${year}/${cle}`;
    if (vus[k] && JSON.stringify(vus[k]) !== JSON.stringify(ligne)) { rejets.push(`${year} ${cle} : plusieurs titulaires`); e[cle] = null; continue; }
    vus[k] = ligne;
    if (e[cle] !== null) e[cle] = ligne;
  }
  for (const e of Object.values(editions)) for (const k of Object.keys(e)) if (e[k] === null) delete e[k];
  return { editions, rejets };
}

async function main() {
  const femmes = process.argv.includes('--femmes');
  const fichier = femmes ? FILE_FEMMES : FILE;
  const { editions, rejets } = versPalmares(await sparql(requete(femmes)));
  const ordre = (e) => Object.fromEntries(['qid', ...CLASSEMENTS.map(([c]) => c)].filter((k) => k in e).map((k) => [k, e[k]]));
  const doc = {
    _notes: `Palmarès de chaque édition ${femmes ? 'du Tour de France Femmes (issue #976)' : 'masculine (issue #767)'}, lu dans Wikidata (CC0) par scripts/wikidata-palmares.js : vainqueur, 2e, 3e, `
      + 'meilleur grimpeur, classement par points, meilleur jeune ; Q-id du coureur et nom (libellé français, sinon anglais). '
      + '{ vacant: true } : place déclarée vacante dans Wikidata (déclassement), jamais comblée par le suivant. Classements par équipes non repris.',
    source: 'Wikidata (CC0), query.wikidata.org',
    generatedAt: new Date().toISOString().slice(0, 10),
    editions: Object.fromEntries(Object.keys(editions).sort().map((y) => [y, ordre(editions[y])])),
  };
  ecrireSansRegression(fichier, doc);
  console.log(`${Object.keys(editions).length} éditions → ${fichier}`);
  if (rejets.length) console.log(`Écartés : ${rejets.join(' ; ')}`);
}

if (require.main === module) main().catch((err) => { console.error(err); process.exit(1); });

module.exports = { QUERY, requete, versPalmares };
