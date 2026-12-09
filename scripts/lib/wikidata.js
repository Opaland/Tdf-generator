'use strict';
// Client SPARQL commun aux scripts qui construisent un fichier versionné
// depuis Wikidata (scripts/build-edition-links.js, scripts/wikidata-palmares.js ;
// revue de fin de routine du 09/12/2026). Une relance après 429 ou 5xx,
// User-Agent du projet, délai d'abandon ; et un garde : une réponse vide ou
// nettement plus courte que le fichier en place n'écrase jamais ce fichier
// (un incident passager de Wikidata reconstruirait sinon le site sans données).

const fs = require('fs');

const ENDPOINT = 'https://query.wikidata.org/sparql';
const USER_AGENT = 'EtapeForge-curation/1.0 (https://github.com/Opaland/Tdf-generator)';

/** Lignes (`results.bindings`) d'une requête SPARQL. `fetchImpl` : injectable. */
async function sparql(query, { fetchImpl = fetch, attente = 10000 } = {}) {
  let res;
  for (let essai = 0; essai < 2; essai++) {
    if (essai) await new Promise((r) => setTimeout(r, attente));
    res = await fetchImpl(`${ENDPOINT}?query=${encodeURIComponent(query)}`, {
      headers: { Accept: 'application/sparql-results+json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(90000),
    });
    if (res.status !== 429 && res.status < 500) break;
  }
  if (!res.ok) throw new Error(`Wikidata ${res.status}`);
  const json = await res.json();
  return (json && json.results && json.results.bindings) || [];
}

/** Refuse d'écrire `doc` si son nombre d'éditions est nul ou inférieur à 90 %
 * de celui du fichier en place. Rend le nombre d'éditions écrites. */
function ecrireSansRegression(file, doc) {
  const n = Object.keys(doc.editions || {}).length;
  let avant;
  try { avant = Object.keys(JSON.parse(fs.readFileSync(file, 'utf8')).editions || {}).length; } catch { avant = 0; }
  if (!n || n < avant * 0.9) {
    throw new Error(`Réponse de Wikidata incomplète : ${n} édition(s) contre ${avant} dans ${file} ; fichier non modifié.`);
  }
  fs.writeFileSync(file, JSON.stringify(doc, null, 1) + '\n');
  return n;
}

module.exports = { ENDPOINT, USER_AGENT, sparql, ecrireSansRegression };
