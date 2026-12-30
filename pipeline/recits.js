'use strict';
// Récits d'étapes rédigés par Claude (story 41.4, étude docs/ETUDE-NETATMO-
// SITE-TOUR.md § 4). Le code assemble les FAITS d'une étape curée ; Claude
// n'écrit qu'à partir d'eux ; chaque nombre et chaque nom propre du texte est
// ensuite vérifié contre ces faits (règle 12 : aucune donnée historique
// inventée). Un texte qui échoue est redemandé une fois avec la liste des
// écarts, puis écarté — jamais stocké non vérifié.
//
// Ce module n'appelle l'API qu'à travers un client passé en paramètre
// (scripts/generate-recits.js le crée ; les tests passent un faux client) :
// le serveur ne génère jamais rien, il lit seulement le fichier des récits.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { townsStageFor } = require('./placeSearch');
const { kmIsPrinted, etapeWikipedia, finManquante, PART_MINIMALE } = require('./editionPages');
const { ANNEES_ITINERAIRE } = require('../frontend/common.js');

// Édition sans profil (CURATION-REGLES, règle 27) : les faits le disent et
// la consigne change. Les faits des autres éditions restent identiques, donc
// leurs textes restent à jour.
const NATURE_ITINERAIRE = 'itinéraire publié par un site tiers, faute de profil : ni altitude ni catégorie';

const DATA_DIR = path.join(__dirname, 'data');
const NARRATIVES_FILE = path.join(DATA_DIR, 'stage_narratives.json');

/** Modèle par défaut : Claude Opus 5.5 ; ETAPEFORGE_RECITS_MODEL le change
 * (choix du propriétaire, story 41.2), lu par le script seulement. */
const DEFAULT_MODEL = 'claude-opus-5-5';
const claude = require('./claude');

/** Tarifs publics en $ par million de jetons (entrée, sortie), d'après la
 * table des modèles de la référence de l'API Claude (en cache au 03/11/2026,
 * lue le 11/11/2026) ; à revérifier sur la page des tarifs avant un
 * lancement complet. Un modèle absent de la table
 * donne un coût inconnu (null), jamais un coût faux. */
const PRICES = {
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
};

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet',
  'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const KIND = { ville: 'ville', 'lieu-dit': 'lieu-dit', côte: 'côte', col: 'col' };

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

let cache = null;
function sources() {
  if (!cache) {
    cache = {
      itineraries: readJson(path.join(DATA_DIR, 'stage_itineraries.json')).editions || {},
      towns: readJson(path.join(DATA_DIR, 'stage_towns.json')).editions || {},
    };
  }
  return cache;
}

/** Étapes curées (itinéraire détaillé) d'une édition masculine : [clé…]. */
function curatedKeys(year) {
  const ed = sources().itineraries[String(year)];
  // Ordre des étapes, pas celui des clés d'objet JS (qui place « 2 » … « 22 »
  // avant « 1a », « 12a »).
  const order = (k) => [parseInt(k, 10), k];
  return ed && ed.stages ? Object.keys(ed.stages).sort((x, y) => {
    const [a, ka] = order(x);
    const [b, kb] = order(y);
    return a - b || (ka < kb ? -1 : ka > kb ? 1 : 0);
  }) : [];
}

function dateText(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return null;
  // « 1er » pour le premier du mois (#675) : le modèle reprend la forme des
  // faits, et « Le 1 juillet » n'est pas du français.
  const jour = Number(m[3]) === 1 ? '1er' : String(Number(m[3]));
  return `${jour} ${MOIS[Number(m[2]) - 1]} ${m[1]}`;
}

/** Altitude et catégorie imprimées, lues dans la note du point (format de
 * la transcription : « 1415 m imprimés ; 1re catégorie »). */
function printedAltitude(note) {
  const m = /(?:^|; )(\d{1,4}) m imprimés/.exec(note || '');
  return m ? Number(m[1]) : null;
}
function printedCategory(note) {
  const n = note || '';
  if (/\bHC\b|hors catégorie/i.test(n)) return 'hors catégorie';
  const m = /\b([1-4])(?:re|e|ère)\s*cat(?:\.|égorie)/i.exec(n);
  return m ? `${m[1]}${m[1] === '1' ? 're' : 'e'} catégorie` : null;
}

/** Faits d'une étape curée, assemblés par le code seul. Rien des notes de
 * curation (hypothèses, écarts du profil) n'y entre : seulement ce que le
 * profil imprime et les champs structurés. null si l'étape n'est pas curée, n'a qu'un point, ou si son profil ne
 * couvre qu'une partie de l'étape. */
function stageFacts(year, key) {
  const { itineraries, towns } = sources();
  const it = itineraries[String(year)] && itineraries[String(year)].stages[String(key)];
  if (!it) return null;
  const st = townsStageFor((towns[String(year)] || {}).stages, key) || {};
  const pts = it.towns || [];
  // Un seul point (profil incomplet) ne fait pas un parcours : « 0 km » (41.9s).
  if (pts.length < 2) return null;
  // Arrivée portée mais fin du parcours non transcrite (2007/20).
  if (finManquante(it)) return null;
  // Un profil d'un seul tour de circuit, ou coupé avant l'arrivée, ferait
  // annoncer une arrivée et une distance fausses (1982/1 : 23 km pour 207).
  const fin = pts[pts.length - 1];
  if (st.distanceKm > 0 && fin.km < st.distanceKm * PART_MINIMALE) return null;
  // Circuit d'arrivée : un profil arrêté au premier passage, même long, ne
  // donne pas l'arrivée (1983/22 : km 157,1 pour 195).
  if (st.distanceKm > 0 && /1er passage/.test(fin.label) && fin.km < st.distanceKm - 1) return null;
  const facts = {
    edition: Number(year),
    etape: String(key),
    date_texte: dateText(st.date),
    depart: pts[0].label,
    arrivee: pts[pts.length - 1].label,
    // Distance de Wikipédia (stage_towns.json), pas une distance officielle
    // vérifiée : nommée d'après sa source.
    distance_wikipedia_km: Number.isFinite(st.distanceKm) ? st.distanceKm : null,
    ...(ANNEES_ITINERAIRE.includes(Number(year))
      ? { nature_source: NATURE_ITINERAIRE, distance_itineraire_km: pts[pts.length - 1].km }
      : { distance_profil_km: pts[pts.length - 1].km }),
    contre_la_montre: /contre-la-montre/i.test(it.note || '') || undefined,
    points: pts.map((t) => {
      const p = { nom: t.label, type: KIND[t.kind] || t.kind };
      // Un km mesuré à l'échelle ou mal lu n'est pas un fait : omis
      // (relecture adverse : 339 points « aucun km imprimé » repris tels quels).
      // Même règle que la page par édition (« km imprimé illisible », « km
      // de la graduation » échappaient à l'ancien motif).
      if (kmIsPrinted(t.note)) p.km = t.km;
      // Une altitude lue « peu lisible » n'est pas un fait certain : omise.
      const alt = /altitude peu lisible/.test(t.note || '') ? null : printedAltitude(t.note);
      if (alt != null) p.altitude_m = alt;
      if (t.kind === 'côte' || t.kind === 'col') {
        const cat = printedCategory(t.note);
        if (cat) p.categorie = cat;
      }
      return p;
    }),
    source: it.source_url || null,
  };
  if (!facts.contre_la_montre) delete facts.contre_la_montre;
  // Vainqueur (#688), ajouté en dernier (factsDuRecit le retire pour
  // retrouver les faits d'avant) : un seul coureur, victoire non retirée —
  // ni équipe, ni « no winner », ni arrivée partagée (règle 12).
  const v = etapeWikipedia(year, key).vainqueur;
  if (v && !v.retiree && v.coureurs && v.coureurs.length === 1) {
    facts.vainqueur = v.coureurs[0].nom;
    facts.source_vainqueur = `https://en.wikipedia.org/wiki/${Number(year)}_Tour_de_France`;
  }
  return facts;
}

/** Faits contre lesquels un récit d'empreinte `hash` a été écrit : ceux
 * d'aujourd'hui, ou les mêmes sans le vainqueur (récit d'avant #688, toujours
 * vrai, il ne nomme personne). null si aucun ne correspond : périmé. */
function factsDuRecit(year, key, hash) {
  const facts = stageFacts(year, key);
  if (!facts) return null;
  if (factsHash(facts) === hash) return facts;
  const avant = { ...facts };
  delete avant.vainqueur;
  delete avant.source_vainqueur;
  return factsHash(avant) === hash ? avant : null;
}

/** Date ISO d'une étape d'après stage_towns.json (null si inconnue). */
function stageDate(year, key) {
  const st = townsStageFor((sources().towns[String(year)] || {}).stages, key);
  return (st && st.date) || null;
}

/** Empreinte stable des faits : un récit n'est plus affiché quand elle change. */
function factsHash(facts) {
  return crypto.createHash('sha256').update(JSON.stringify(facts)).digest('hex').slice(0, 16);
}

// --- Vérification -----------------------------------------------------

// « œ » et « æ » ne se décomposent pas en NFD (41.9s).
const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/œ/g, 'oe').replace(/æ/g, 'ae');

/** Nombres d'un texte français : « 1 473 », « 1 473 », « 135,5 », « 1978 ». */
function numbersIn(text) {
  const out = [];
  const re = /\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:,\d+)?|\d+(?:[,.]\d+)?/g;
  let m;
  while ((m = re.exec(text))) out.push(Number(m[0].replace(/[ \u00a0\u202f]/g, '').replace(',', '.')));
  return out;
}

/** Nombres autorisés par les faits, rangés par nature : un nombre du texte
 * n'est accepté que s'il est de la même nature qu'un fait (relecture
 * adverse : un ensemble plat laissait « 7 échappés » passer parce qu'un
 * point est au km 7). Et les mots des faits, pour les noms propres. */
function factCorpus(facts) {
  const km = new Set();
  const alt = new Set();
  const cat = new Set();
  const plain = new Set([facts.edition]);
  const stageNum = parseInt(facts.etape, 10);
  if (Number.isFinite(stageNum)) plain.add(stageNum);
  for (const n of numbersIn(facts.date_texte || '')) plain.add(n);
  for (const k of [facts.distance_profil_km, facts.distance_itineraire_km, facts.distance_wikipedia_km]) if (Number.isFinite(k)) km.add(k);
  const words = new Set();
  const addWords = (v) => { for (const w of fold(v).split(/[^\p{L}\p{N}]+/u)) if (w) words.add(w); };
  for (const v of [facts.depart, facts.arrivee, facts.date_texte, facts.vainqueur]) if (v) addWords(v);
  for (const p of facts.points || []) {
    addWords(p.nom);
    if (Number.isFinite(p.km)) km.add(p.km);
    if (Number.isFinite(p.altitude_m)) alt.add(p.altitude_m);
    if (p.categorie) {
      addWords(p.categorie);
      for (const n of numbersIn(p.categorie)) cat.add(n);
      if (p.categorie === 'hors catégorie') words.add('hc');
    }
  }
  if (Number.isFinite(facts.distance_wikipedia_km)) words.add('wikipedia');
  return { km, alt, cat, plain, words };
}

/** Nature d'un nombre d'après son voisinage : km, m (altitude), catégorie,
 * pourcentage, ou rien (année, jour, numéro d'étape). */
function numberKind(before, after) {
  const a = fold(after);
  if (/^\s*(km\b|kilometres?\b)/.test(a) || /\bkm\s*$/.test(fold(before))) return 'km';
  if (/^\s*(m\b|metres?\b)/.test(a)) return 'alt';
  if (/^\s*(re|e|er|eme|ᵉ|ʳᵉ)?\s*cat/.test(a)) return 'cat';
  if (/^\s*(%|pour\s*cent)/.test(a)) return 'pct';
  return 'plain';
}

/** Nombres écrits en lettres : interdits par la consigne, refusés ici (sauf
 * « un/une », article). « neuf » est omis (adjectif). */
const NUMBER_WORDS = /\b(deux|trois|quatre|cinq|six|sept|huit|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille|milliers?|centaines?|dizaines?|douzaines?)\b/i;

/** Mots à majuscule tolérés hors des faits : mots courants qui ouvrent une
 * phrase, et le nom de la course. Tout autre nom propre doit venir des faits. */
const COMMON = new Set(('le la les l un une des du de d au aux en dans sur sous par pour avec sans '
  + 'entre vers apres avant puis ensuite enfin alors ainsi cette ce cet ces son sa ses leur leurs '
  + 'il elle ils elles on c est etait fut qui que quand ou et mais car donc or ni si tout toute '
  + 'tous toutes depuis plus moins tres deja encore premier premiere derniere dernier '
  + 'tour france etape cote cotes col cols partie parcours route course coureurs peloton '
  + 'a dela haut lundi mardi mercredi jeudi vendredi samedi dimanche '
  + 'depart arrivee arrive distance soit lorsque lors des la ici la-bas bas pres loin '
  + 'montee ascension descente sommet profil journee matin jour ville villes village villages '
  + 'contre montre clm long longue court courte celle celui ceux cela ca tandis quant '
  + 'kilometre kilometres metre metres altitude categorie categories hors finale final '
  + 'grimpe gravit franchit traverse rejoint longe quitte part monte descend termine '
  // Mots rejetés à tort dans les journaux du lot complet (41.9s).
  + 'vient viennent venait venaient commence commencait passe parti partis '
  + 'juste peu reste suit suivent classe classee franchi situe seule chaque quelques '
  + 'parmi faute point remarque aussitot sitot jusque se ci ultime effort approche '
  + 'entree itineraire ouvre enchainent grande boucle selon').split(' '));

/** Vérifie un récit contre ses faits : { ok, nombres: [...], noms: [...] }.
 * Garanties et limites (documentées, README) : chaque nombre écrit en
 * chiffres doit être un fait de même nature (km, altitude, catégorie, ou
 * année / jour / numéro d'étape) — mais il peut être attribué au mauvais
 * point ; tout nombre en lettres est refusé ; chaque mot à majuscule doit
 * venir des faits ou d'une liste de mots courants — un nom écrit sans
 * majuscule n'est pas détecté. */
function verifyNarrative(text, facts) {
  const { km, alt, cat, plain, words } = factCorpus(facts);
  const allowed = { km, alt, cat, plain, pct: new Set() };
  const nombres = [];
  const re = /\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:,\d+)?|\d+(?:[,.]\d+)?/g;
  let m;
  while ((m = re.exec(text))) {
    const n = Number(m[0].replace(/[ \u00a0\u202f]/g, '').replace(',', '.'));
    const kind = numberKind(text.slice(Math.max(0, m.index - 4), m.index), text.slice(re.lastIndex, re.lastIndex + 12));
    if (!allowed[kind].has(n)) nombres.push(kind === 'plain' ? m[0] : `${m[0]} (${kind})`);
  }
  const w = NUMBER_WORDS.exec(text);
  if (w) nombres.push(w[0]);
  const noms = new Set();
  const nameRe = /\p{Lu}[\p{L}'’-]*/gu;
  while ((m = nameRe.exec(text))) {
    // « Aucun » est aussi un village près du Soulor : toléré seulement comme
    // déterminant, en tête de phrase devant un mot en minuscule (41.9s).
    if (/^Aucune?$/.test(m[0]) && /(^|[.!?…]\s+|\n)$/.test(text.slice(0, m.index))
      && /^\s+\p{Ll}/u.test(text.slice(nameRe.lastIndex))) continue;
    for (const part of fold(m[0]).split(/['’-]/)) {
      if (part.length < 2 || COMMON.has(part) || words.has(part)) continue;
      noms.add(m[0]);
    }
  }
  return { ok: !nombres.length && !noms.size, nombres: [...new Set(nombres)], noms: [...noms] };
}

// --- Génération (client injecté) ---------------------------------------

const SYSTEM = `Tu rédiges, en français, le récit d'une étape historique du Tour de France pour un site d'histoire du Tour.
Tu reçois les FAITS de l'étape en JSON : ce sont les seules informations dont tu disposes.
Règles strictes :
- N'écris aucun nom de lieu, de personne ou d'équipe qui ne figure pas dans les faits.
- N'écris aucun nombre (km, altitude, date, catégorie) qui ne figure pas dans les faits, et recopie-le tel quel (virgule décimale, km au dixième s'il est donné ainsi). N'arrondis pas, ne calcule rien (pas de différence, de somme ni de pente), n'écris aucun nombre en lettres.
- Si les faits donnent un champ vainqueur, nomme-le comme vainqueur de l'étape, son nom recopié tel quel et en entier. Sans champ vainqueur, ne dis pas qui a gagné.
- Ne cite aucun autre coureur, ni équipe, nationalité, écart, temps, météo, anecdote ou enjeu sportif : tu ne les connais pas par les faits.
- distance_profil_km est la longueur imprimée sur le profil de l'étape ; distance_wikipedia_km vient de Wikipédia. Donne la distance du profil ; ne présente jamais l'une ou l'autre comme officielle.
- Choisis les passages marquants (départ, arrivée, cols et côtes avec leur altitude et leur catégorie) ; ne recopie pas la liste entière.
- 120 à 200 mots, deux ou trois paragraphes séparés par une ligne vide, texte brut sans titre, sans liste ni mise en forme.`;

function costUsd(model, usage) {
  const p = PRICES[model];
  if (!p) return null;
  return Math.round(((usage.input_tokens * p[0] + usage.output_tokens * p[1]) / 1e6) * 1e5) / 1e5;
}

/** Rédige le récit d'une étape. `client` : instance du SDK Anthropic (ou un
 * double de test exposant beta.messages.create). Rend { text, model,
 * usage, cost_usd, attempts } si le texte passe la vérification, sinon
 * lève une erreur `code: 'UNVERIFIED'` (ou 'REFUSAL'). */
/** Consigne du récit d'étape selon la nature de la source. */
function systemRecit(facts) {
  if (!facts.nature_source) return SYSTEM;
  return SYSTEM
    .replace(/- distance_profil_km est .*\n/, '- nature_source : cette étape n\'a pas de profil. Les lieux et les km viennent d\'un itinéraire publié par un site tiers : ne parle jamais de profil et ne donne ni altitude ni catégorie. distance_itineraire_km est la longueur de cet itinéraire ; distance_wikipedia_km vient de Wikipédia. Ne présente jamais l\'une ou l\'autre comme officielle.\n')
    .replace('cols et côtes avec leur altitude et leur catégorie', 'cols et côtes');
}

/** Demande de récit d'une étape, commune à l'appel direct et au lot (#674) :
 * paramètres, message des faits, vérificateur et relance. */
function narrativeRequest(facts, { model = DEFAULT_MODEL, effort = 'medium' } = {}) {
  return {
    params: {
      model,
      max_tokens: 16000,
      system: systemRecit(facts),
      output_config: { effort },
      // Repli côté serveur sur un refus de classifieur (sinon la demande
      // s'arrête) : forme « default », sans liste de modèles à entretenir.
      // Retiré par la passerelle dans un lot, qui ne l'accepte pas.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    },
    messages: [{ role: 'user', content: `FAITS :\n${JSON.stringify(facts, null, 1)}` }],
    verifier: (text) => {
      const v = verifyNarrative(text, facts);
      const ecarts = [...v.nombres, ...v.noms];
      // Un récit qui tairait le vainqueur serait stocké comme le citant.
      if (facts.vainqueur && !fold(text).replace(/’/g, "'").includes(fold(facts.vainqueur).replace(/’/g, "'"))) ecarts.push(`vainqueur non cité : ${facts.vainqueur}`);
      return { ok: !ecarts.length, ecarts };
    },
    relance: (ecarts) => `Ce texte ne respecte pas les faits (éléments absents des faits, ou vainqueur non cité) : ${ecarts.join(', ')}. Réécris le récit entier en corrigeant ces écarts et en respectant toutes les règles.`,
  };
}

async function writeNarrative(client, facts, { model = DEFAULT_MODEL, effort = 'medium', budget = null } = {}) {
  // Passerelle unique (harnais, AGENTS.md règle 17) : vérification
  // obligatoire, seconde demande avec les écarts, motifs de rejet rendus.
  const d = narrativeRequest(facts, { model, effort });
  try {
    return await claude.rediger(client, { ...d, cout: (usage) => costUsd(model, usage), budget });
  } catch (err) {
    if (err.code === 'UNVERIFIED') err.message = err.message.replace('texte non vérifié', 'récit non vérifié');
    throw err;
  }
}

// --- Stockage -----------------------------------------------------------

function readNarratives(file = NARRATIVES_FILE) {
  try {
    const doc = readJson(file);
    return doc && typeof doc === 'object' && doc.narratives ? doc : { narratives: {} };
  } catch {
    return { narratives: {} };
  }
}

/** Récits lus pour l'affichage, gardés tant que le fichier ne change pas
 * (taille et date de modification) : le build du site appelait
 * `currentNarrative` une fois par étape et relisait 2,1 Mo à chaque fois
 * (story 50.2 : 12 s sur 20). Lecture seule — une écriture passe par
 * `readNarratives`, qui relit toujours le fichier. */
let narrativesCache = null;
function narrativesLues(file = NARRATIVES_FILE) {
  let empreinte;
  try {
    const st = fs.statSync(file);
    empreinte = `${st.size}:${st.mtimeMs}`;
  } catch {
    return { narratives: {} };
  }
  if (!narrativesCache || narrativesCache.file !== file || narrativesCache.empreinte !== empreinte) {
    narrativesCache = { file, empreinte, doc: readNarratives(file) };
  }
  return narrativesCache.doc;
}

/** Récit affichable d'une étape : seulement si l'empreinte stockée est celle
 * des faits actuels, avec ou sans vainqueur (factsDuRecit) ; sinon les faits
 * ont changé depuis la rédaction. */
function currentNarrative(year, key, doc = narrativesLues()) {
  const n = doc.narratives[String(year)] && doc.narratives[String(year)][String(key)];
  if (!n || typeof n.text !== 'string') return null;
  if (!factsDuRecit(year, key, n.facts_hash)) return null;
  return { text: n.text, model: n.model, generated_at: n.generated_at };
}

/** État du récit d'une étape (#672) : 'absent' (jamais rédigé), 'a_jour',
 * 'perime' (faits changés depuis la rédaction : plus affiché) ou
 * 'non_curee' (récit stocké d'une étape qui n'a plus de faits). */
function narrativeState(year, key, doc = readNarratives()) {
  const n = doc.narratives[String(year)] && doc.narratives[String(year)][String(key)];
  const facts = stageFacts(year, key);
  if (!n || typeof n.text !== 'string') return facts ? 'absent' : 'non_curee';
  if (!facts) return 'non_curee';
  return factsDuRecit(year, key, n.facts_hash) ? 'a_jour' : 'perime';
}

/** Récits stockés périmés et régénérables : [[année, étape], …]. */
function staleNarratives(doc = readNarratives()) {
  const out = [];
  for (const [year, stages] of Object.entries(doc.narratives)) {
    for (const key of Object.keys(stages || {})) {
      if (narrativeState(year, key, doc) === 'perime') out.push([year, key]);
    }
  }
  return out;
}

module.exports = {
  DEFAULT_MODEL, NARRATIVES_FILE, PRICES, SYSTEM, DATA_DIR,
  // Briques de vérification partagées avec les autres types de texte
  // (pipeline/textes.js, issue #677).
  numberKind, NUMBER_WORDS, COMMON, fold, dateText, printedAltitude, printedCategory, sources,
  curatedKeys, stageFacts, factsDuRecit, stageDate, factsHash, numbersIn, verifyNarrative,
  narrativeRequest, writeNarrative, costUsd, readNarratives, narrativesLues, currentNarrative, narrativeState, staleNarratives,
  _resetCache: () => { cache = null; },
};
