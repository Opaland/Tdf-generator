'use strict';
// Construit pipeline/data/edition_links.json (issue #774, story 44.1) : pour
// chaque édition masculine du Tour, son Q-id Wikidata et les identifiants de
// ses pages ailleurs (articles Wikipédia FR et EN, catégorie Commons, fichier
// de carte, ProCyclingStats, FirstCycling). Wikidata est sous CC0 ; seuls des
// identifiants sont gardés, aucune donnée de ProCyclingStats ni de
// FirstCycling (Epic 44). Chaque valeur est validée par
// pipeline/editionLinks.js (MOTIFS) : une valeur malformée est écartée et
// signalée, jamais corrigée à la main.
//
// Usage : node scripts/build-edition-links.js   (réseau requis, une requête)

const fs = require('fs');
const { MOTIFS, FILE } = require('../pipeline/editionLinks');

const ENDPOINT = 'https://query.wikidata.org/sparql';
const USER_AGENT = 'EtapeForge-curation/1.0 (https://github.com/Opaland/Tdf-generator)';

// Éditions masculines : instance de « Tour de France » (Q33881), libellé
// anglais « AAAA Tour de France » (le Tour Femmes a un autre libellé).
const QUERY = `SELECT ?ed ?l ?map ?commons ?pcs ?fc ?fr ?en WHERE {
  ?ed wdt:P31 wd:Q33881; rdfs:label ?l .
  FILTER(LANG(?l) = "en" && REGEX(?l, "^[0-9]{4} Tour de France$"))
  OPTIONAL { ?ed wdt:P242 ?map }
  OPTIONAL { ?ed wdt:P373 ?commons }
  OPTIONAL { ?ed wdt:P2327 ?pcs }
  OPTIONAL { ?ed wdt:P13447 ?fc }
  OPTIONAL { ?fr schema:about ?ed; schema:isPartOf <https://fr.wikipedia.org/> }
  OPTIONAL { ?en schema:about ?ed; schema:isPartOf <https://en.wikipedia.org/> }
}`;

/** Partie d'une URL après son préfixe, décodée ; null si absente ou mal
 * encodée (signalée par le motif, jamais une exception qui arrête tout). */
function apres(url, prefixe) {
  if (typeof url !== 'string' || !url.startsWith(prefixe)) return null;
  try { return decodeURIComponent(url.slice(prefixe.length)); } catch { return url.slice(prefixe.length); }
}

/** Lignes SPARQL → { année: entrée }, rejets signalés. Plusieurs valeurs
 * pour un champ : la plus petite (ordre stable), les autres signalées. */
function versEditions(bindings) {
  const editions = {};
  const rejets = [];
  const multiples = new Set();
  const val = (b, k) => (b[k] ? b[k].value : null);
  for (const b of bindings) {
    const year = (val(b, 'l') || '').slice(0, 4);
    const qid = apres(val(b, 'ed'), 'http://www.wikidata.org/entity/');
    if (!/^\d{4}$/.test(year)) continue;
    const brut = {
      qid,
      wikipedia_fr: apres(val(b, 'fr'), 'https://fr.wikipedia.org/wiki/'),
      wikipedia_en: apres(val(b, 'en'), 'https://en.wikipedia.org/wiki/'),
      commons: val(b, 'commons'),
      carte: apres(val(b, 'map'), 'http://commons.wikimedia.org/wiki/Special:FilePath/'),
      procyclingstats: val(b, 'pcs'),
      firstcycling: val(b, 'fc'),
    };
    const e = editions[year] || (editions[year] = {});
    for (const [k, v] of Object.entries(brut)) {
      if (v == null) continue;
      const propre = k.startsWith('wikipedia') ? v.replace(/_/g, ' ') : v;
      if (!MOTIFS[k].test(propre)) { rejets.push(`${year} ${k} : ${JSON.stringify(v).slice(0, 80)}`); continue; }
      if (e[k] && e[k] !== propre) multiples.add(`${year} ${k}`);
      if (!e[k] || propre < e[k]) e[k] = propre;
    }
  }
  return { editions, rejets, multiples: [...multiples] };
}

async function main() {
  const res = await fetch(`${ENDPOINT}?query=${encodeURIComponent(QUERY)}`, {
    headers: { Accept: 'application/sparql-results+json', 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(90000),
  });
  if (!res.ok) throw new Error(`Wikidata ${res.status}`);
  const { editions, rejets, multiples } = versEditions((await res.json()).results.bindings);
  const sorted = Object.fromEntries(Object.keys(editions).sort().map((y) => [y, editions[y]]));
  const doc = {
    _notes: 'Liens externes de chaque édition masculine (issue #774) : identifiants seulement, lus dans Wikidata (CC0) par scripts/build-edition-links.js. '
      + 'Les URL sont construites par pipeline/editionLinks.js (https, hôtes connus). ProCyclingStats et FirstCycling : liens seulement, aucune donnée reprise. '
      + 'La carte est liée à sa page Commons (licence et auteurs), jamais copiée.',
    source: 'Wikidata (CC0), query.wikidata.org',
    generatedAt: new Date().toISOString().slice(0, 10),
    editions: sorted,
  };
  fs.writeFileSync(FILE, JSON.stringify(doc, null, 1) + '\n');
  console.log(`${Object.keys(sorted).length} éditions → ${FILE}`);
  if (multiples.length) console.log(`Plusieurs valeurs (la plus petite gardée) : ${multiples.join(' ; ')}`);
  if (rejets.length) console.log(`Valeurs écartées (motif) : ${rejets.join(' ; ')}`);
}

if (require.main === module) main().catch((err) => { console.error(err); process.exit(1); });

module.exports = { QUERY, versEditions };
