'use strict';
// Construit pipeline/data/chiffres_wikidata.json (issue #770, story 44.7) :
// pour chaque édition masculine, distance (P3157, en km), partants et
// arrivants (P1132 qualifié par P276 « début » Q529711 / « fin »
// Q12769393), ville et pays du Grand Départ (P1427 ; pays P17 sans date de
// fin, pour écarter les États disparus que Wikidata attache aussi à une
// ville). Lu dans Wikidata (CC0). Une valeur en double et contradictoire
// est écartée et signalée, jamais choisie au hasard.
//
// Usage : node scripts/wikidata-chiffres.js   (réseau requis, une requête)
// La construction du site lit le fichier versionné, sans réseau.

const { FILE, QID } = require('../pipeline/chiffres');
const { sparql, ecrireSansRegression } = require('./lib/wikidata');

const KM = 'Q828224';
const DEBUT = 'Q529711';
const FIN = 'Q12769393';
const FRANCE = 'Q142';

const QUERY = `SELECT ?l ?ed ?dist ?unit ?part ?lieu ?gd ?gdfr ?gden ?gdde ?gdnl ?gdes ?pays ?paysfr ?fin ?rang WHERE {
  ?ed wdt:P31 wd:Q33881; rdfs:label ?l .
  FILTER(LANG(?l) = "en" && REGEX(?l, "^[0-9]{4} Tour de France$"))
  { ?ed p:P3157 ?sd . ?sd psv:P3157 [ wikibase:quantityAmount ?dist; wikibase:quantityUnit ?unit ]; wikibase:rank ?rang .
    FILTER(?rang != wikibase:DeprecatedRank) }
  UNION { ?ed p:P1132 ?st . ?st ps:P1132 ?part; wikibase:rank ?rang . FILTER(?rang != wikibase:DeprecatedRank)
    OPTIONAL { ?st pq:P276 ?lieu } }
  UNION { ?ed wdt:P1427 ?gd .
    OPTIONAL { ?gd rdfs:label ?gdfr FILTER(LANG(?gdfr) = "fr") }
    OPTIONAL { ?gd rdfs:label ?gden FILTER(LANG(?gden) = "en") }
    OPTIONAL { ?gd rdfs:label ?gdde FILTER(LANG(?gdde) = "de") }
    OPTIONAL { ?gd rdfs:label ?gdnl FILTER(LANG(?gdnl) = "nl") }
    OPTIONAL { ?gd rdfs:label ?gdes FILTER(LANG(?gdes) = "es") }
    OPTIONAL { ?gd p:P17 ?ps . ?ps ps:P17 ?pays; wikibase:rank ?rp . FILTER(?rp != wikibase:DeprecatedRank) OPTIONAL { ?ps pq:P582 ?fin }
      OPTIONAL { ?pays rdfs:label ?paysfr FILTER(LANG(?paysfr) = "fr") } } }
}`;

const id = (v) => (typeof v === 'string' ? v.replace('http://www.wikidata.org/entity/', '') : null);
const NOM = /^\p{L}[\p{L}\p{M}\p{N} .'’()-]{0,79}$/u;

/** Lignes SPARQL → { editions: { année: { qid, distance_km?, partants?,
 * arrivants?, grand_depart? } }, rejets }. */
function versChiffres(bindings) {
  const editions = {};
  const valeurs = {};
  const rejets = [];
  // Rang « préféré » d'une déclaration : s'il y en a, seules celles-là
  // comptent (une valeur de rang normal à côté n'est pas une contradiction).
  // Les déclarations « obsolètes » sont écartées dès la requête.
  const prefs = new Set();
  const poser = (year, cle, v, pref) => {
    const k = `${year}/${cle}`;
    (valeurs[k] = valeurs[k] || new Map()).set(JSON.stringify(v), v);
    if (pref) prefs.add(`${k}/${JSON.stringify(v)}`);
  };
  for (const b of bindings) {
    const val = (k) => (b[k] ? b[k].value : null);
    const pref = /PreferredRank$/.test(val('rang') || '');
    const year = (val('l') || '').slice(0, 4);
    if (!/^\d{4}$/.test(year)) continue;
    const ed = id(val('ed'));
    if (!QID.test(ed || '')) continue;
    editions[year] = editions[year] || { qid: ed };
    if (val('dist') !== null) {
      const d = Number(val('dist'));
      if (id(val('unit')) === KM && d > 0 && d < 10000) poser(year, 'distance_km', Math.round(d), pref);
      else rejets.push(`${year} distance : ${val('dist')} ${id(val('unit'))}`);
    }
    if (val('part') !== null) {
      const n = Number(val('part'));
      const cle = { [DEBUT]: 'partants', [FIN]: 'arrivants' }[id(val('lieu'))];
      if (cle && Number.isInteger(n) && n > 0 && n < 1000) poser(year, cle, n, pref);
      else if (!cle) rejets.push(`${year} participants sans « début » ni « fin » : ${n}`);
    }
    if (val('gd') !== null) {
      // Nom français, sinon anglais, allemand, néerlandais, espagnol
      // (Charleroi n'a ni libellé français ni anglais dans Wikidata).
      const nom = (val('gdfr') || val('gden') || val('gdde') || val('gdnl') || val('gdes') || '').trim();
      const pays = id(val('pays'));
      if (!NOM.test(nom)) { rejets.push(`${year} Grand Départ sans nom : ${id(val('gd'))}`); continue; }
      poser(year, 'grand_depart', { qid: id(val('gd')), nom, pays: pays || null,
        pays_nom: (val('paysfr') || '').trim() || null, france: pays ? pays === FRANCE : null, fin: val('fin') });
    }
  }
  for (const [k, m] of Object.entries(valeurs)) {
    const [year, cle] = k.split('/');
    let vs = [...m.values()];
    const preferees = vs.filter((v) => prefs.has(`${k}/${JSON.stringify(v)}`));
    if (preferees.length) vs = preferees;
    if (cle === 'grand_depart') {
      // Pays courant (P17 sans date de fin) ; à défaut, le dernier en date
      // (Berlin-Ouest : Allemagne de l'Ouest, disparue en 1990).
      const courants = vs.filter((v) => !v.fin);
      if (courants.length) vs = courants;
      else {
        const der = vs.map((v) => v.fin).sort().at(-1);
        vs = vs.filter((v) => v.fin === der);
      }
      vs = [...new Map(vs.map((v) => { const sansFin = { ...v }; delete sansFin.fin; return [JSON.stringify(sansFin), sansFin]; })).values()];
    }
    if (vs.length === 1) { editions[year][cle] = vs[0]; continue; }
    // Une même ville rattachée à deux pays courants (Copenhague : Danemark et
    // royaume de Danemark) : la ville est gardée, le pays seulement si
    // toutes les lignes disent pareil pour « en France ou non ».
    if (cle === 'grand_depart' && vs.every((v) => v.qid === vs[0].qid && v.nom === vs[0].nom)
      && vs.every((v) => v.france === vs[0].france)) {
      editions[year][cle] = { qid: vs[0].qid, nom: vs[0].nom, pays: null, pays_nom: null, france: vs[0].france };
      rejets.push(`${year} grand_depart : ${vs.length} pays, nom du pays omis`);
      continue;
    }
    rejets.push(`${year} ${cle} : ${vs.length} valeurs contradictoires`);
  }
  return { editions, rejets };
}

async function main() {
  const { editions, rejets } = versChiffres(await sparql(QUERY));
  const ordre = (e) => Object.fromEntries(['qid', 'distance_km', 'partants', 'arrivants', 'grand_depart']
    .filter((k) => k in e).map((k) => [k, e[k]]));
  const doc = {
    _notes: 'Chiffres de chaque édition masculine (issue #770), lus dans Wikidata (CC0) par scripts/wikidata-chiffres.js : '
      + 'distance (P3157, km), partants et arrivants (P1132, qualifiés « début » / « fin »), Grand Départ (P1427) et son pays '
      + '(P17 sans date de fin, sinon le dernier en date). Une valeur contradictoire est écartée, jamais choisie.',
    source: 'Wikidata (CC0), query.wikidata.org',
    generatedAt: new Date().toISOString().slice(0, 10),
    editions: Object.fromEntries(Object.keys(editions).sort().map((y) => [y, ordre(editions[y])])),
  };
  ecrireSansRegression(FILE, doc);
  console.log(`${Object.keys(editions).length} éditions → ${FILE}`);
  if (rejets.length) console.log(`Écartés : ${rejets.join(' ; ')}`);
}

if (require.main === module) main().catch((err) => { console.error(err); process.exit(1); });

module.exports = { QUERY, versChiffres };
