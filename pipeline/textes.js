'use strict';
// Textes rédigés par Claude, par type (issue #677, socle des usages A de la
// décision du 02/12/2026). Chaque type fournit ses FAITS, assemblés par le
// code seul, sa consigne et sa vérification ; le stockage garde l'empreinte
// des faits (un texte périmé n'est plus affiché). Même passerelle et même
// harnais que les récits d'étape (pipeline/claude.js, règle 17) ; le serveur
// et le site ne font que lire les fichiers.
//
// Types : « etape » (pipeline/recits.js, inchangé) et « edition » (récit de
// l'édition en tête de edition.html). Les types « col », « commune » et
// « comparaison » (#678, #679, #680) s'ajoutent ici.

const fs = require('fs');
const path = require('path');
const recits = require('./recits');

const { numberKind, NUMBER_WORDS, COMMON, fold, dateText, printedAltitude, printedCategory } = recits;

// --- Vérification générique ---------------------------------------------

/** Nature d'un nombre des faits d'après sa clé : km (…_km), altitude
 * (altitude_m), sinon nombre simple (année, numéro, compte). */
function natureCle(cle) {
  if (/_km$/.test(cle) || cle === 'km') return 'km';
  if (/altitude/.test(cle)) return 'alt';
  return 'plain';
}

/** Corpus des faits, parcourus récursivement : nombres rangés par nature,
 * mots des chaînes (noms propres), nombres écrits dans les chaînes (dates)
 * comme nombres simples, catégories imprimées. */
function corpus(facts) {
  const c = { km: new Set(), alt: new Set(), cat: new Set(), plain: new Set(), pct: new Set(), words: new Set() };
  const mots = (v) => { for (const w of fold(v).split(/[^a-z0-9]+/)) if (w) c.words.add(w); };
  const visite = (v, cle) => {
    if (v == null) return;
    if (Array.isArray(v)) { for (const x of v) visite(x, cle); return; }
    if (typeof v === 'object') { for (const [k, x] of Object.entries(v)) visite(x, k); return; }
    if (typeof v === 'number') { if (Number.isFinite(v)) c[natureCle(cle || '')].add(v); return; }
    if (typeof v === 'string') {
      mots(v);
      for (const n of recits.numbersIn(v)) (cle === 'categorie' ? c.cat : c.plain).add(n);
      if (cle === 'categorie' && v === 'hors catégorie') c.words.add('hc');
    }
  };
  visite(facts, '');
  return c;
}

/** Mots à majuscule propres aux textes d'édition, tolérés hors des faits. */
const COMMUN_EDITION = new Set(('edition editions grand boucle nouvelles nouveaux nouveautes precedente '
  + 'annee etapes chemin programme menu juillet juin aout wikipedia').split(' '));

/** Vérifie un texte contre ses faits : mêmes garanties et limites que
 * recits.verifyNarrative (nombre de même nature qu'un fait, aucun nombre en
 * lettres, chaque nom propre tiré des faits). */
function verifier(text, facts) {
  const c = corpus(facts);
  const nombres = [];
  const re = /\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:,\d+)?|\d+(?:[,.]\d+)?/g;
  let m;
  while ((m = re.exec(text))) {
    const n = Number(m[0].replace(/[ \u00a0\u202f]/g, '').replace(',', '.'));
    const kind = numberKind(text.slice(Math.max(0, m.index - 4), m.index), text.slice(re.lastIndex, re.lastIndex + 12));
    if (!c[kind].has(n)) nombres.push(kind === 'plain' ? m[0] : `${m[0]} (${kind})`);
  }
  const w = NUMBER_WORDS.exec(text);
  if (w) nombres.push(w[0]);
  const noms = new Set();
  const nameRe = /\p{Lu}[\p{L}'’-]*/gu;
  while ((m = nameRe.exec(text))) {
    for (const part of fold(m[0]).split(/['’-]/)) {
      if (part.length < 2 || COMMON.has(part) || COMMUN_EDITION.has(part) || c.words.has(part)) continue;
      noms.add(m[0]);
    }
  }
  return { ok: !nombres.length && !noms.size, nombres: [...new Set(nombres)], noms: [...noms] };
}

// --- Type « edition » -----------------------------------------------------

const KIND_COLS = new Set(['col', 'côte']);

/** Villes-étapes d'une édition curée (départs et arrivées), dans l'ordre. */
function villesEtapes(year) {
  const ed = recits.sources().itineraries[String(year)];
  const out = [];
  for (const k of recits.curatedKeys(year)) {
    const pts = ed.stages[k].towns || [];
    for (const v of [pts[0], pts[pts.length - 1]]) if (v && !out.includes(v.label)) out.push(v.label);
  }
  return out;
}

/** Cols et côtes imprimés d'une édition curée : [{ nom, etape, altitude_m?, categorie? }]. */
function colsEdition(year) {
  const ed = recits.sources().itineraries[String(year)];
  const out = [];
  for (const k of recits.curatedKeys(year)) {
    for (const t of ed.stages[k].towns || []) {
      if (!KIND_COLS.has(t.kind)) continue;
      const p = { nom: t.label, etape: k };
      const alt = /altitude peu lisible/.test(t.note || '') ? null : printedAltitude(t.note);
      if (alt != null) p.altitude_m = alt;
      const cat = printedCategory(t.note);
      if (cat) p.categorie = cat;
      out.push(p);
    }
  }
  return out;
}

const RANG_CAT = { 'hors catégorie': 5, '1re catégorie': 4, '2e catégorie': 3, '3e catégorie': 2, '4e catégorie': 1 };

/** Faits d'une édition curée, assemblés par le code seul ; null si aucune
 * étape de l'édition n'est curée. Les distances viennent de Wikipédia
 * (stage_towns.json) et sont nommées ainsi ; rien des notes de curation. */
function editionFacts(year) {
  const y = String(year);
  const keys = recits.curatedKeys(y);
  if (!keys.length) return null;
  const ed = recits.sources().itineraries[y];
  const towns = (recits.sources().towns[y] || {}).stages || [];
  const premier = ed.stages[keys[0]].towns || [];
  const dernier = ed.stages[keys[keys.length - 1]].towns || [];
  const dates = towns.map((s) => s.date).filter(Boolean).sort();
  const total = towns.reduce((a, s) => a + (Number.isFinite(s.distanceKm) ? s.distanceKm : 0), 0);
  const clm = keys.filter((k) => /contre-la-montre/i.test(ed.stages[k].note || '')).length;
  // Cols marquants : les plus durs (catégorie, puis altitude), une fois chacun.
  const vus = new Set();
  const cols = colsEdition(y)
    .sort((a, b) => (RANG_CAT[b.categorie] || 0) - (RANG_CAT[a.categorie] || 0) || (b.altitude_m || 0) - (a.altitude_m || 0))
    .filter((c) => (vus.has(fold(c.nom)) ? false : vus.add(fold(c.nom))))
    .slice(0, 8);
  const facts = {
    edition: Number(y),
    etapes_au_programme: towns.length || null,
    etapes_transcrites: keys.length,
    date_debut_texte: dateText(dates[0]),
    date_fin_texte: dateText(dates[dates.length - 1]),
    premiere_ville_transcrite: premier.length ? premier[0].label : null,
    derniere_ville_transcrite: dernier.length ? dernier[dernier.length - 1].label : null,
    distance_totale_wikipedia_km: total ? Math.round(total * 10) / 10 : null,
    etapes_contre_la_montre_transcrites: clm || undefined,
    villes_etapes: villesEtapes(y),
    cols_marquants: cols,
  };
  // Comparaison factuelle avec l'édition précédente, si elle est curée.
  const prec = String(Number(y) - 1);
  if (recits.curatedKeys(prec).length) {
    const avant = new Set(villesEtapes(prec).map(fold));
    const colsAvant = new Set(colsEdition(prec).map((c) => fold(c.nom)));
    facts.par_rapport_a = {
      edition: Number(prec),
      villes_etapes_absentes_l_annee_precedente: facts.villes_etapes.filter((v) => !avant.has(fold(v))).slice(0, 8),
      cols_absents_l_annee_precedente: [...new Set(colsEdition(y).map((c) => c.nom))].filter((n) => !colsAvant.has(fold(n))).slice(0, 6),
    };
  }
  for (const k of Object.keys(facts)) if (facts[k] == null) delete facts[k];
  return facts;
}

const SYSTEM_EDITION = `Tu rédiges, en français, la présentation d'une édition du Tour de France pour un site d'histoire du Tour.
Tu reçois les FAITS de l'édition en JSON : ce sont les seules informations dont tu disposes.
Règles strictes :
- N'écris aucun nom de lieu, de personne ou d'équipe qui ne figure pas dans les faits.
- N'écris aucun nombre (km, altitude, date, catégorie, nombre d'étapes) qui ne figure pas dans les faits, et recopie-le tel quel. N'arrondis pas, ne calcule rien, n'écris aucun nombre en lettres.
- Ne cite ni vainqueur, ni coureur, ni météo, ni anecdote, ni enjeu sportif, ni le sens de la boucle : tu ne les connais pas par les faits.
- Seules les étapes « transcrites » sont détaillées : si etapes_transcrites est inférieur à etapes_au_programme, ne présente pas la liste des villes ou des cols comme complète.
- distance_totale_wikipedia_km vient de Wikipédia : ne la présente pas comme officielle.
- par_rapport_a (s'il existe) liste ce qui n'était pas au programme transcrit de l'édition précédente : présente-le comme tel, sans conclure au-delà.
- 150 à 250 mots, deux ou trois paragraphes séparés par une ligne vide, texte brut sans titre, sans liste ni mise en forme.`;

function requeteEdition(facts, { model = recits.DEFAULT_MODEL, effort = 'medium' } = {}) {
  return {
    params: {
      model, max_tokens: 16000, system: SYSTEM_EDITION, output_config: { effort },
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    },
    messages: [{ role: 'user', content: `FAITS :\n${JSON.stringify(facts, null, 1)}` }],
    verifier: (text) => {
      const v = verifier(text, facts);
      return { ok: v.ok, ecarts: [...v.nombres, ...v.noms] };
    },
    relance: (ecarts) => `Ce texte contient des éléments absents des faits : ${ecarts.join(', ')}. Réécris la présentation entière sans eux, en respectant toutes les règles.`,
  };
}

// --- Registre et stockage --------------------------------------------------

const FICHIERS = {
  etape: recits.NARRATIVES_FILE,
  edition: path.join(recits.DATA_DIR, 'edition_narratives.json'),
};

/** Un type de texte : cibles (clés), faits, requête, libellé. Clé d'une
 * étape : « année/étape » ; d'une édition : « année ». */
const TYPES = {
  etape: {
    nom: 'récit d\'étape',
    cles(cible) {
      const [year, key] = String(cible).split('/');
      return (key ? [key] : recits.curatedKeys(year)).map((k) => `${year}/${k}`);
    },
    faits(cle) { const [y, k] = cle.split('/'); return recits.stageFacts(y, k); },
    requete: (facts, o) => recits.narrativeRequest(facts, o),
    resume: (facts) => `${facts.points.length} points`,
    lire: (doc, cle) => { const [y, k] = cle.split('/'); return doc.narratives[y] && doc.narratives[y][k]; },
    ecrire: (doc, cle, v) => { const [y, k] = cle.split('/'); (doc.narratives[y] ||= {})[k] = v; },
    clesStockees: (doc) => Object.entries(doc.narratives).flatMap(([y, st]) => Object.keys(st || {}).map((k) => `${y}/${k}`)),
    annees: (doc) => Object.keys(doc.narratives).filter((y) => /^\d{4}$/.test(y)),
  },
  edition: {
    nom: 'récit d\'édition',
    cles: (cible) => (/^\d{4}$/.test(String(cible)) ? [String(cible)] : []),
    faits: (cle) => editionFacts(cle),
    requete: requeteEdition,
    resume: (facts) => `${facts.etapes_transcrites} étapes transcrites, ${facts.cols_marquants.length} cols marquants`,
    lire: (doc, cle) => doc.narratives[cle],
    ecrire: (doc, cle, v) => { doc.narratives[cle] = v; },
    clesStockees: (doc) => Object.keys(doc.narratives).filter((y) => /^\d{4}$/.test(y)),
    annees: (doc) => Object.keys(doc.narratives).filter((y) => /^\d{4}$/.test(y)),
  },
};

function lireDoc(type, file = FICHIERS[type]) {
  try {
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    return doc && typeof doc === 'object' && doc.narratives ? doc : { narratives: {} };
  } catch {
    return { narratives: {} };
  }
}

/** État d'un texte : 'absent', 'a_jour', 'perime' ou 'sans_faits'. */
function etat(type, cle, doc = lireDoc(type)) {
  const T = TYPES[type];
  const n = T.lire(doc, cle);
  const facts = T.faits(cle);
  if (!facts) return n ? 'sans_faits' : 'sans_faits';
  if (!n || typeof n.text !== 'string') return 'absent';
  return recits.factsHash(facts) === n.facts_hash ? 'a_jour' : 'perime';
}

/** Texte affichable : seulement si ses faits n'ont pas changé. */
function texteCourant(type, cle, doc = lireDoc(type)) {
  const n = TYPES[type].lire(doc, cle);
  if (!n || typeof n.text !== 'string' || etat(type, cle, doc) !== 'a_jour') return null;
  return { text: n.text, model: n.model, generated_at: n.generated_at };
}

module.exports = { TYPES, FICHIERS, SYSTEM_EDITION, editionFacts, requeteEdition, verifier, corpus, lireDoc, etat, texteCourant };
