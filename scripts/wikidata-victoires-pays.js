'use strict';
// Construit pipeline/data/victoires_pays.json (issue #777, story 44.4) :
// victoires d'étape de chaque édition masculine, par pays et par année, lues
// dans Wikidata (CC0) — déclaration « vainqueur » (P1346) d'une étape
// (P361 → édition) qualifiée « stage winner » (P2501 = Q20882747).
//
// Règles (écrites aussi dans `_notes`) :
// - nationalité : « pays pour le sport » (P1532), sinon nationalité (P27) ;
//   rang déprécié exclu ; une déclaration bornée (P580/P582) ne vaut qu'aux
//   dates qu'elle couvre, comparées à la date de l'étape (P585, sinon le
//   1er juillet) ; le rang préféré l'emporte ; plusieurs pays
//   restants : victoire « ambiguë », listée nommément, jamais attribuée ;
// - Royaume des Pays-Bas (Q29999) compté avec les Pays-Bas (Q55) : deux
//   éléments Wikidata pour le même pays sportif ;
// - contre-la-montre par équipes gagné par une équipe : compté à part (le
//   libellé Wikidata d'une équipe est son nom actuel, anachronique) ; un
//   coureur vainqueur d'une étape courue par équipes (1927-1937) compte pour
//   son pays, comme une étape ordinaire ;
// - victoire au rang déprécié ou avec une cause de fin (P1534, ex.
//   disqualification) : déchue, exclue et listée ; étape annulée ou
//   neutralisée (vainqueur ni coureur ni équipe) : exclue et listée ;
// - ex aequo : chaque vainqueur compte.
// Recoupement : tableau « Stage wins per country » de la Wikipédia anglaise
// (CC BY-SA, révision citée), pour quatre pays, année par année.
//
// Usage : node scripts/wikidata-victoires-pays.js   (réseau requis)
// La construction du site lit le fichier versionné, sans réseau.

const fs = require('fs');
const { FILE } = require('../pipeline/victoiresPays');
const { QID, NOM } = require('../pipeline/palmares');
const { sparql, USER_AGENT } = require('./lib/wikidata');

// Élément remplacé → [élément compté, son libellé français].
const ALIAS = { Q29999: ['Q55', 'Pays-Bas'] };
const PAGE_WP = 'Tour_de_France_records_and_statistics';
// Pays recoupés : code du tableau Wikipédia → Q-id Wikidata.
const RECOUPES = [['FRA', 'Q142'], ['BEL', 'Q31'], ['NED', 'Q55'], ['LUX', 'Q32']];

const ETAPES = `SELECT ?l ?s ?sl ?d ?w ?wfr ?wen ?hum ?ttt ?tp ?rk ?cause WHERE {
  ?ed wdt:P31 wd:Q33881; rdfs:label ?l .
  FILTER(LANG(?l) = "en" && REGEX(?l, "^[0-9]{4} Tour de France$"))
  ?s wdt:P361 ?ed; p:P1346 ?st . ?st ps:P1346 ?w; pq:P2501 wd:Q20882747; wikibase:rank ?rk .
  OPTIONAL { ?st pq:P1534 ?cause }
  OPTIONAL { ?s rdfs:label ?sl FILTER(LANG(?sl) = "en") }
  OPTIONAL { ?w rdfs:label ?wfr FILTER(LANG(?wfr) = "fr") }
  OPTIONAL { ?w rdfs:label ?wen FILTER(LANG(?wen) = "en") }
  OPTIONAL { ?w wdt:P31 wd:Q5 . BIND(1 AS ?hum) }
  OPTIONAL { ?s wdt:P31 wd:Q2348250 . BIND(1 AS ?ttt) }
  OPTIONAL { ?s wdt:P585 ?d }
  OPTIONAL { ?w wdt:P17 ?tp }
}`;

const nationalites = (P) => `SELECT ?w ?c ?cfr ?rk ?deb ?fin WHERE {
  ?s wdt:P361/wdt:P31 wd:Q33881; p:P1346 ?st . ?st ps:P1346 ?w; pq:P2501 wd:Q20882747 .
  ?w p:${P} ?ns . ?ns ps:${P} ?c; wikibase:rank ?rk .
  OPTIONAL { ?ns pq:P580 ?deb } OPTIONAL { ?ns pq:P582 ?fin }
  OPTIONAL { ?c rdfs:label ?cfr FILTER(LANG(?cfr) = "fr") }
}`;

const id = (v) => (typeof v === 'string' ? v.replace('http://www.wikidata.org/entity/', '') : null);
const val = (b, k) => (b[k] ? b[k].value : null);

/** « 2004 Tour de France, Stage 17b » → « étape 17b » ; « prologue of the
 * Tour de France 2006 » → « prologue » ; sinon le libellé anglais, tronqué. */
function libelleEtape(label, annee) {
  const l = String(label || '').replace(new RegExp(`^(${annee} )?Tour de France( ${annee})?,?\\s*`, 'i'), '').trim();
  const m = l.match(/^stage\s+(\d{1,2}[a-c]?)$/i);
  if (m) return `étape ${m[1].toLowerCase()}`;
  if (/^prologue\b/i.test(l)) return 'prologue';
  return l.replace(/[^\p{L}\d .'’-]/gu, '').slice(0, 40) || 'étape';
}

/** Date Wikidata → « AAAA-MM-JJ » ; null si absente ou illisible. Une borne
 * de fin au 1er janvier est une date à l'année près (Wikidata la range au
 * 1er janvier) : elle vaut jusqu'au 31 décembre de cette année. */
function jour(v, fin = false) {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(v || '');
  if (!m || m[1] < '1800') return null;
  return fin && m[2] === '01' && m[3] === '01' ? `${m[1]}-12-31` : m[0];
}

/** Lignes des deux requêtes de nationalité → { coureur: [{ prop, c, nom, rk, deb, fin }] }. */
function indexNationalites(parProp) {
  const out = {};
  for (const [prop, lignes] of Object.entries(parProp)) {
    for (const b of lignes) {
      const w = id(val(b, 'w'));
      const alias = ALIAS[id(val(b, 'c'))];
      const c = alias ? alias[0] : id(val(b, 'c'));
      if (!QID.test(w || '') || !QID.test(c || '')) continue;
      const e = { prop, c, nom: alias ? alias[1] : (val(b, 'cfr') || '').trim(), rk: (val(b, 'rk') || '').split('#')[1] || '',
        deb: jour(val(b, 'deb')), fin: jour(val(b, 'fin'), true) };
      const l = out[w] || (out[w] = []);
      if (!l.some((x) => JSON.stringify(x) === JSON.stringify(e))) l.push(e);
    }
  }
  return out;
}

/** Pays d'un coureur le jour `quand` (« AAAA-MM-JJ ») : { c, nom } |
 * { ambigu: [{ c, nom }] } | null. */
function paysDe(decl, quand) {
  for (const prop of ['P1532', 'P27']) {
    let a = (decl || []).filter((x) => x.prop === prop && x.rk !== 'DeprecatedRank');
    a = a.filter((x) => (!x.deb || x.deb <= quand) && (!x.fin || x.fin >= quand));
    if (!a.length) continue;
    const pref = a.filter((x) => x.rk === 'PreferredRank');
    if (pref.length) a = pref;
    const pays = [...new Map(a.map((x) => [x.c, { c: x.c, nom: x.nom }])).values()];
    return pays.length === 1 ? pays[0] : { ambigu: pays };
  }
  return null;
}

/** Lignes SPARQL → { pays, equipes, ambigues, exclues, rejets }. */
function versVictoires(etapes, decl) {
  const pays = {};
  const equipes = { annees: {}, pays: {} };
  const ambigues = [];
  const exclues = [];
  const rejets = [];
  const vus = new Set();
  const parEtape = {};
  const plus = (o, a) => { o[a] = (o[a] || 0) + 1; };
  for (const b of etapes) {
    const annee = Number((val(b, 'l') || '').slice(0, 4));
    const s = id(val(b, 's'));
    const w = id(val(b, 'w'));
    if (!annee || !QID.test(s || '') || !QID.test(w || '')) continue;
    // Une ligne normale et une ligne dépréciée pour le même couple : les deux
    // sont gardées (l'une compte, l'autre est listée), sans dépendre de l'ordre.
    const cle = `${s}/${w}/${(val(b, 'rk') || '').endsWith('DeprecatedRank') || !!val(b, 'cause')}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    const etape = libelleEtape(val(b, 'sl'), annee);
    const nom = (val(b, 'wfr') || val(b, 'wen') || '').trim();
    const coureur = NOM.test(nom) ? { qid: w, nom } : null;
    if ((val(b, 'rk') || '').endsWith('DeprecatedRank') || val(b, 'cause')) {
      exclues.push({ annee, etape, motif: 'dechue', coureur });
      continue;
    }
    if (!val(b, 'hum')) {
      if (val(b, 'ttt')) {
        plus(equipes.annees, annee);
        // Pays de l'équipe (P17), pour la seule cause des écarts de recoupement.
        const tp = id(val(b, 'tp'));
        if (QID.test(tp || '')) plus(equipes.pays[ALIAS[tp] ? ALIAS[tp][0] : tp] || (equipes.pays[ALIAS[tp] ? ALIAS[tp][0] : tp] = {}), annee);
      }
      else exclues.push({ annee, etape, motif: 'sans-vainqueur', coureur: null });
      continue;
    }
    // Sans libellé (élément vidé de ses noms dans Wikidata) : la victoire
    // compte pour son pays, le nom n'est simplement pas affichable.
    // Date de l'étape (P585) ; à défaut le 1er juillet, cœur de chaque Tour.
    const p = paysDe(decl[w], jour(val(b, 'd')) || `${annee}-07-01`);
    if (!p) { rejets.push(`${annee} ${etape} : ${nom || w} sans nationalité dans Wikidata`); continue; }
    if (p.ambigu && !coureur) { rejets.push(`${annee} ${etape} : ${w} sans nom et de nationalité ambiguë`); continue; }
    if (p.ambigu) {
      ambigues.push({ annee, etape, coureur, pays: p.ambigu.map((x) => ({ qid: x.c, nom: x.nom })) });
      continue;
    }
    if (!NOM.test(p.nom)) { rejets.push(`${annee} ${etape} : pays ${p.c} sans libellé français`); continue; }
    const e = pays[p.c] || (pays[p.c] = { nom: p.nom, annees: {} });
    plus(e.annees, annee);
    (parEtape[s] || (parEtape[s] = { annee, etape, vainqueurs: [] })).vainqueurs.push({ qid: w, nom: coureur ? coureur.nom : null, pays: p.c });
  }
  const ordre = (a, b) => a.annee - b.annee || a.etape.localeCompare(b.etape, 'fr', { numeric: true });
  // Ex aequo : chaque vainqueur a compté ; listés pour le recoupement.
  const exAequo = Object.values(parEtape).filter((e) => e.vainqueurs.length > 1).sort(ordre);
  return { pays, equipes, ambigues: ambigues.sort(ordre), exclues: exclues.sort(ordre), exAequo, rejets };
}

/** Tableau détaillé « Stage wins per country » (wikitext) → { CODE: { année: n } }. */
function lireTableauWikipedia(wikitext) {
  const debut = wikitext.indexOf('! Year');
  if (debut < 0) throw new Error('Tableau Wikipédia introuvable');
  const corps = wikitext.slice(debut);
  const codes = [];
  const entete = corps.slice(0, corps.indexOf('|-'));
  for (const m of entete.matchAll(/\{\{flagicon\|([A-Z]{3})/g)) codes.push(m[1]);
  const out = Object.fromEntries(codes.map((c) => [c, {}]));
  // Une ligne par édition, cellules séparées par « || » ou une par ligne
  // (« | 1 ») selon les rangées.
  for (const bloc of corps.split(/\n\|-[^\n]*/).slice(1)) {
    const m = bloc.match(/^\s*\|\s*\[\[(\d{4}) Tour de France\|\d{4}\]\]\s*(?:\|\||\n\s*\|)([\s\S]*)$/);
    if (!m) continue;
    const cellules = m[2].replace(/\n\s*\|/g, '||').split('||').map((x) => x.trim());
    codes.forEach((c, i) => {
      const n = Number((cellules[i] || '').replace(/\[\[[^|\]]*\|(\d+)\]\]/, '$1').replace(/'/g, ''));
      if (Number.isInteger(n) && n > 0) out[c][m[1]] = n;
    });
  }
  return out;
}

/** Cause vraisemblable d'un écart d'une année, d'après nos seules données ;
 * null quand aucune ne rend compte de l'écart entier. */
function causeEcart(qid, annee, ecart, v) {
  const n = (l) => l.filter((x) => x.annee === annee).length;
  if (ecart > 0 && ecart <= n(v.ambigues.filter((x) => x.pays.some((p) => p.qid === qid)))) return 'ambigue';
  if (ecart > 0 && ecart <= (((v.equipes.pays || {})[qid] || {})[annee] || 0)) return 'clm-equipes';
  if (ecart < 0 && -ecart <= v.exAequo.filter((e) => e.annee === annee)
    .reduce((t, e) => t + Math.max(0, e.vainqueurs.filter((x) => x.pays === qid).length - 1), 0)) return 'ex-aequo';
  return null;
}

/** Pays recoupés : totaux et années où les deux sources diffèrent, avec la
 * cause vraisemblable de chaque écart (`cause`, null si inexpliqué). */
function recouper(tableau, v) {
  const { pays, ambigues } = v;
  return RECOUPES.map(([code, qid]) => {
    const wd = (pays[qid] && pays[qid].annees) || {};
    const wp = tableau[code] || {};
    const annees = [...new Set([...Object.keys(wd), ...Object.keys(wp)])].sort()
      .filter((a) => (wd[a] || 0) !== (wp[a] || 0))
      .map((a) => ({ annee: Number(a), wikipedia: wp[a] || 0, wikidata: wd[a] || 0,
        cause: causeEcart(qid, Number(a), (wp[a] || 0) - (wd[a] || 0), v) }));
    const somme = (o) => Object.values(o).reduce((t, n) => t + n, 0);
    const nom = (pays[qid] && pays[qid].nom) || ambigues.flatMap((v) => v.pays).find((p) => p.qid === qid)?.nom;
    return { code, qid, nom, wikipedia: somme(wp), wikidata: somme(wd), annees };
  });
}

const totalVictoires = (d) => Object.values((d && d.pays) || {})
  .reduce((t, p) => t + Object.values((p && p.annees) || {}).reduce((s, n) => s + n, 0), 0);

/** Garde contre une réponse tronquée de Wikidata : refuse d'écrire `doc`
 * s'il compte zéro victoire ou moins de 90 % de celles du fichier en place.
 * Rend le nombre de victoires écrites. */
function ecrireSansRecul(file, doc) {
  let avant;
  try { avant = totalVictoires(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { avant = 0; }
  const n = totalVictoires(doc);
  if (!n || n < avant * 0.9) throw new Error(`Réponse incomplète : ${n} victoires contre ${avant} dans ${file} ; fichier non modifié.`);
  fs.writeFileSync(file, JSON.stringify(doc, null, 1) + '\n');
  return n;
}

async function wikitextSection(titre) {
  const api = 'https://en.wikipedia.org/w/api.php';
  const get = async (q) => {
    const res = await fetch(`${api}?${q}&format=json&formatversion=2`, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw new Error(`Wikipédia ${res.status}`);
    return res.json();
  };
  const sections = (await get(`action=parse&page=${PAGE_WP}&prop=sections`)).parse.sections;
  const s = sections.find((x) => x.line === titre);
  if (!s) throw new Error(`Section « ${titre} » introuvable`);
  const p = (await get(`action=parse&page=${PAGE_WP}&prop=wikitext|revid&section=${s.index}`)).parse;
  return { wikitext: p.wikitext, revid: p.revid };
}

async function main() {
  const etapes = await sparql(ETAPES);
  const decl = indexNationalites({ P1532: await sparql(nationalites('P1532')), P27: await sparql(nationalites('P27')) });
  const v = versVictoires(etapes, decl);
  const { wikitext, revid } = await wikitextSection('Detailed table');
  const date = new Date().toISOString().slice(0, 10);
  const doc = {
    _notes: "Victoires d'étape par pays et par année (issue #777), lues dans Wikidata (CC0) par scripts/wikidata-victoires-pays.js. "
      + 'Nationalité : « pays pour le sport » (P1532), sinon nationalité (P27), à la date de lecture ; rang déprécié exclu ; '
      + "déclaration bornée (P580/P582) valable aux dates couvertes, comparées à la date de l’étape (P585, sinon le 1er juillet) ; rang préféré prioritaire ; plusieurs pays restants : "
      + 'victoire listée dans `ambigues`, jamais attribuée. Royaume des Pays-Bas (Q29999) compté avec les Pays-Bas (Q55). '
      + 'Contre-la-montre par équipes gagnés par une équipe : `equipes`, à part. Victoire déchue (rang déprécié ou cause de fin P1534) '
      + 'et étape annulée ou neutralisée : `exclues`. Ex aequo : chaque vainqueur compte. '
      + '`ex_aequo` : étapes à plusieurs vainqueurs comptés. `recoupement` : tableau « Stage wins per country » de la Wikipédia anglaise (CC BY-SA), années où les deux sources diffèrent, avec la cause vraisemblable tirée de ces seules données '
      + '(ambigue, clm-equipes : contre-la-montre par équipes gagné cette année-là par une équipe de ce pays (P17 dans `equipes.pays`), que Wikipédia attribue vraisemblablement au pays de l’équipe, ex-aequo), null si aucune.',
    source: 'Wikidata (CC0), query.wikidata.org',
    generatedAt: date,
    pays: Object.fromEntries(Object.entries(v.pays).sort(([a], [b]) => a.localeCompare(b))
      .map(([q, p]) => [q, { nom: p.nom, annees: Object.fromEntries(Object.entries(p.annees).sort()) }])),
    equipes: {
      annees: Object.fromEntries(Object.entries(v.equipes.annees).sort()),
      pays: Object.fromEntries(Object.entries(v.equipes.pays).sort(([a], [b]) => a.localeCompare(b))),
    },
    ambigues: v.ambigues,
    exclues: v.exclues,
    ex_aequo: v.exAequo,
    recoupement: {
      source: `https://en.wikipedia.org/w/index.php?oldid=${revid}`,
      lu: date,
      pays: recouper(lireTableauWikipedia(wikitext), v),
    },
  };
  const n = ecrireSansRecul(FILE, doc);
  console.log(`${n} victoires, ${Object.keys(doc.pays).length} pays, ${doc.ambigues.length} ambiguës, ${doc.exclues.length} exclues → ${FILE}`);
  for (const p of doc.recoupement.pays) console.log(`${p.code} : Wikipédia ${p.wikipedia}, Wikidata ${p.wikidata}, ${p.annees.length} année(s) d'écart, ${p.annees.filter((a) => !a.cause).length} sans cause`);
  if (v.rejets.length) console.log(`Écartés : ${v.rejets.join(' ; ')}`);
}

if (require.main === module) main().catch((err) => { console.error(err); process.exit(1); });

module.exports = { ETAPES, ALIAS, libelleEtape, indexNationalites, paysDe, versVictoires, lireTableauWikipedia, causeEcart, recouper, ecrireSansRecul };
