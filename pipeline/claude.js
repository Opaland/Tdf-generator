'use strict';
// Passerelle unique vers l'API Claude (harnais, issue #689, AGENTS.md
// règle 17). Tout appel à Claude du dépôt passe par ici, et nulle part
// ailleurs (test/harnaisClaude.test.js le vérifie sur tout le dépôt) :
//
// - seul fichier qui lit la clé (ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN),
//   charge le SDK et appelle `messages.create` ;
// - sous `node --test`, aucun vrai client : `clientReel()` refuse même avec
//   une clé présente — les tests injectent un double (test/helpers/fauxClaude.js) ;
// - délai d'abandon et nombre de reprises fixés à la construction du client ;
// - `rediger()` ne rend jamais un texte sans l'avoir passé à un vérificateur
//   obligatoire : sinon seconde demande avec les écarts, puis rejet ;
// - les motifs de rejet de chaque demande sont rendus (ou joints à l'erreur) ;
// - `Budget` : plafond de dépense par lancement, vérifié avant chaque demande ;
// - `Garde` (protection contre l'abus, à utiliser par toute route serveur ;
//   les lancements en Actions sont tenus par `Budget`, le déclenchement
//   manuel et la concurrence du workflow — demande de Cédric du 02/12/2026, en
//   plus de la limite de dépense posée dans la console Anthropic) : plafond
//   de dépense par jour conservé sur disque, limite d'appels par adresse IP
//   et par utilisateur avec blocage progressif des récidivistes, disjoncteur
//   global sur une rafale (attaque répartie sur plusieurs adresses), et
//   interrupteur ETAPEFORGE_CLAUDE_COUPE=1. Toute route serveur qui appelle
//   Claude passe par elle (vérifié par le harnais).
//
// La clé n'est jamais journalisée, jamais renvoyée, jamais écrite.

/** Délai d'abandon d'une demande (ms) et reprises du SDK sur erreur réseau
 * ou 429/5xx. Une demande avec réflexion peut durer plusieurs minutes. */
const DELAI_MS = 10 * 60 * 1000;
const REPRISES = 2;

function erreur(code, message, extra = {}) {
  return Object.assign(new Error(message), { code }, extra);
}

/** Vrai sous le lanceur de tests de Node (`node --test` pose cette variable
 * dans chaque processus de test isolé). Ce n'est qu'une défense de plus :
 * le vrai client exige surtout l'accord explicite ETAPEFORGE_CLAUDE_REEL=1,
 * que seul l'environnement d'un lancement réel pose (relecture adverse :
 * `--experimental-test-isolation=none` ou un test lancé à la main ne posent
 * pas NODE_TEST_CONTEXT). */
function sousTest(env = process.env) {
  return Boolean(env.NODE_TEST_CONTEXT);
}

/** Construit le vrai client du SDK. `Sdk` et `enTest` ne servent qu'aux
 * tests du harnais lui-même (vérifier les options sans réseau). */
function clientReel({ env = process.env, Sdk = null, enTest = sousTest(env) } = {}) {
  if (enTest) {
    throw erreur('HARNAIS', 'harnais : aucun vrai client Claude sous node --test — injecter un double (test/helpers/fauxClaude.js)');
  }
  if (env.ETAPEFORGE_CLAUDE_COUPE === '1') {
    throw erreur('COUPE', 'appels à Claude coupés (ETAPEFORGE_CLAUDE_COUPE=1)');
  }
  if (env.ETAPEFORGE_CLAUDE_REEL !== '1') {
    throw erreur('HARNAIS', 'harnais : appel réel non autorisé — poser ETAPEFORGE_CLAUDE_REEL=1 pour un lancement payant voulu, ou lancer avec --dry-run');
  }
  if (!env.ANTHROPIC_API_KEY && !env.ANTHROPIC_AUTH_TOKEN) {
    throw erreur('SANS_CLE', 'aucune clé : définir ANTHROPIC_API_KEY (appel payant), ou lancer avec --dry-run');
  }
  let Ctor = Sdk;
  if (!Ctor) {
    try {
      // Dépendance de développement : absente de l'image de production
      // (npm ci --omit=dev), où le serveur n'en a pas besoin.
      const m = require('@anthropic-ai/sdk');
      Ctor = m.default || m;
    } catch {
      throw erreur('SANS_SDK', 'SDK @anthropic-ai/sdk absent : lancer `npm ci` (dépendances de développement comprises)');
    }
  }
  // Le SDK lit lui-même la clé dans l'environnement : elle ne transite pas
  // par ce module, et n'apparaît dans aucun message d'erreur.
  return new Ctor({ timeout: DELAI_MS, maxRetries: REPRISES });
}

/** Vrai si un appel réel est possible : clé de l'utilisateur présente,
 * accord explicite ETAPEFORGE_CLAUDE_REEL=1, interrupteur non posé, hors
 * tests. Ne rend qu'un booléen : la clé ne sort jamais de ce module
 * (usages B de l'éditeur local, issue #681). */
function disponible(env = process.env) {
  if (sousTest(env)) return false;
  return env.ETAPEFORGE_CLAUDE_COUPE !== '1' && env.ETAPEFORGE_CLAUDE_REEL === '1'
    && Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN);
}

/** Plafond de dépense d'un lancement, en dollars. `verifier(prevision)`
 * refuse une demande dont le coût maximal prévu (entrée estimée + sortie
 * plafonnée par max_tokens) dépasserait le plafond : une seule demande ne
 * peut plus le crever. Un coût inconnu (modèle hors tarif) est refusé :
 * un budget qu'on ne peut pas débiter ne protège rien. */
class Budget {
  constructor(plafondUsd) {
    if (!(Number.isFinite(plafondUsd) && plafondUsd > 0)) throw erreur('HARNAIS', 'Budget : plafond en dollars > 0 attendu');
    this.plafond = plafondUsd;
    this.depense = 0;
  }
  debiter(usd) {
    if (!Number.isFinite(usd)) throw erreur('BUDGET', 'coût inconnu (modèle hors tarif) : budget impossible à tenir');
    this.depense += usd;
  }
  verifier(prevision = 0) {
    if (!Number.isFinite(prevision)) throw erreur('BUDGET', 'coût inconnu (modèle hors tarif) : budget impossible à tenir');
    if (this.depense + prevision > this.plafond) {
      throw erreur('BUDGET', `plafond de dépense atteint (${this.depense.toFixed(4)} $ dépensés, demande prévue ≤ ${prevision.toFixed(4)} $, plafond ${this.plafond} $)`);
    }
  }
}

/** Jetons comptés pour une image, par excès : l'API la ramène à environ
 * 1,15 mégapixel, soit environ 1 600 jetons au plus (relecture adverse de la
 * story 43.3 : compter son base64 comme du texte prévoyait 2 $ pour une image
 * de 1 Mo qui en coûte moins d'un centime). */
const IMAGE_JETONS = 1600;

/** Jetons d'entrée estimés d'une demande, par excès (≈ 3 caractères par
 * jeton pour le texte, IMAGE_JETONS par image). */
function jetonsEstimes(params, fil) {
  let images = 0;
  const texte = JSON.stringify(fil, (k, v) => {
    if (v && typeof v === 'object' && v.type === 'image') { images++; return null; }
    return v;
  });
  return Math.ceil((JSON.stringify(params.system || '').length + texte.length) / 3) + images * IMAGE_JETONS;
}

function texteDe(content) {
  return (content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
}

/**
 * Rédige un texte vérifié.
 * @param client  client du SDK (ou double de test) exposant beta.messages.create
 * @param o.params    paramètres de la demande, sans `messages`
 * @param o.messages  messages initiaux
 * @param o.verifier  (texte) => { ok, ecarts: string[] } — obligatoire
 * @param o.relance   (ecarts) => texte de la seconde demande
 * @param o.cout      (usage) => dollars (ou null si inconnu)
 * @param o.budget    Budget facultatif
 * @param o.demandes  nombre maximal de demandes (2 par défaut)
 * Rend { text, model, usage, cost_usd, attempts, rejets } ; sinon lève
 * UNVERIFIED (avec usage et rejets), REFUSAL ou BUDGET.
 */
async function rediger(client, { params, messages, verifier, relance, cout = () => null, budget = null, demandes = 2 } = {}) {
  if (typeof verifier !== 'function') throw erreur('HARNAIS', 'harnais : rediger() exige un vérificateur');
  if (typeof relance !== 'function') throw erreur('HARNAIS', 'harnais : rediger() exige une relance');
  if (!client || !client.beta || !client.beta.messages || typeof client.beta.messages.create !== 'function') {
    throw erreur('HARNAIS', 'harnais : client Claude invalide');
  }
  const fil = messages.slice();
  const usage = { input_tokens: 0, output_tokens: 0 };
  const rejets = [];
  for (let n = 1; n <= demandes; n++) {
    if (budget) {
      try {
        budget.verifier(cout({ input_tokens: jetonsEstimes(params, fil), output_tokens: params.max_tokens || 0 }));
      } catch (e) {
        throw Object.assign(e, { usage, rejets });
      }
    }
    const res = await client.beta.messages.create({ ...params, messages: fil });
    const u = { input_tokens: (res.usage && res.usage.input_tokens) || 0, output_tokens: (res.usage && res.usage.output_tokens) || 0 };
    usage.input_tokens += u.input_tokens;
    usage.output_tokens += u.output_tokens;
    if (budget) {
      try {
        budget.debiter(cout(u));
      } catch (e) {
        throw Object.assign(e, { usage, rejets });
      }
    }
    if (res.stop_reason === 'refusal') {
      const cat = res.stop_details && res.stop_details.category;
      throw erreur('REFUSAL', `refus du modèle${cat ? ` (${cat})` : ''}`, { usage, rejets });
    }
    const text = texteDe(res.content);
    const v = verifier(text) || { ok: false, ecarts: ['vérificateur sans verdict'] };
    const ecarts = Array.isArray(v.ecarts) ? v.ecarts : [];
    if (v.ok === true && text && res.stop_reason !== 'max_tokens') {
      return { text, model: res.model || params.model, usage, cost_usd: cout(usage), attempts: n, rejets };
    }
    rejets.push(ecarts.length ? ecarts : [res.stop_reason === 'max_tokens' ? 'texte tronqué' : 'texte vide']);
    // Seconde demande : la réponse entière (réflexion comprise) puis les écarts.
    fil.push({ role: 'assistant', content: res.content });
    fil.push({ role: 'user', content: relance(rejets[rejets.length - 1]) });
  }
  throw erreur('UNVERIFIED', `texte non vérifié après ${demandes} demandes : ${rejets[rejets.length - 1].join(', ')}`, { usage, rejets });
}

// --- Boucle d'agent (story 52.1) -------------------------------------------

/** Demandes au plus par question : un agent qui tourne en rond est coupé. */
const TOURS_MAX = 8;
/** Taille au plus d'un résultat d'outil rendu au modèle (caractères). */
const RESULTAT_MAX = 40000;

/** Exécute un appel d'outil. Une entrée refusée revient au modèle en erreur ;
 * une panne de l'outil aussi, sans son message (chemins du serveur). */
function executerOutil(outils, bloc) {
  const outil = outils.find((o) => o.name === bloc.name);
  if (!outil) return { erreur: `outil inconnu : ${String(bloc.name).slice(0, 50)}` };
  try {
    return { resultat: outil.run(bloc.input || {}) };
  } catch (e) {
    return { erreur: e && e.entree ? String(e.message).slice(0, 300) : 'échec de l’outil' };
  }
}

/**
 * Agent borné : le modèle choisit ses appels d'outils, le code les exécute,
 * et la réponse finale n'est rendue que vérifiée contre ce qu'ils ont lu.
 * @param client  client du SDK (ou double) exposant beta.messages.create
 * @param o.outils   [{ name, description, inputSchema, run(input) }] — run
 *                   synchrone, en lecture seule
 * @param o.verifier (texte, resultats) => { ok, ecarts } — obligatoire
 * @param o.relance  (ecarts) => texte de l'unique seconde demande
 * @param o.tours    demandes au plus, relance comprise
 * Les autres options sont celles de rediger(). Rend { text, model, usage,
 * cost_usd, appels, attempts, rejets } ; lève UNVERIFIED, REFUSAL ou BUDGET,
 * l'usage réel joint à l'erreur.
 */
async function agir(client, { params, messages, outils, verifier, relance, cout = () => null, budget = null, tours = TOURS_MAX } = {}) {
  if (typeof verifier !== 'function') throw erreur('HARNAIS', 'harnais : agir() exige un vérificateur');
  if (typeof relance !== 'function') throw erreur('HARNAIS', 'harnais : agir() exige une relance');
  if (!Array.isArray(outils) || !outils.length || outils.some((o) => !o || typeof o.run !== 'function')) {
    throw erreur('HARNAIS', 'harnais : agir() exige des outils');
  }
  if (!client || !client.beta || !client.beta.messages || typeof client.beta.messages.create !== 'function') {
    throw erreur('HARNAIS', 'harnais : client Claude invalide');
  }
  const tools = outils.map((o) => ({ name: o.name, description: o.description, input_schema: o.inputSchema }));
  const fil = messages.slice();
  const usage = { input_tokens: 0, output_tokens: 0 };
  const rejets = [];
  const resultats = [];
  const appels = [];
  try {
    for (let tour = 1; tour <= tours; tour++) {
      if (budget) {
        budget.verifier(cout({ input_tokens: jetonsEstimes({ system: [params.system, tools] }, fil), output_tokens: params.max_tokens || 0 }));
      }
      const res = await client.beta.messages.create({ ...params, tools, messages: fil });
      const u = { input_tokens: (res.usage && res.usage.input_tokens) || 0, output_tokens: (res.usage && res.usage.output_tokens) || 0 };
      usage.input_tokens += u.input_tokens;
      usage.output_tokens += u.output_tokens;
      if (budget) budget.debiter(cout(u));
      if (res.stop_reason === 'refusal') throw erreur('REFUSAL', 'refus du modèle');
      // La réponse entière (réflexion comprise) repart telle quelle.
      fil.push({ role: 'assistant', content: res.content });
      if (res.stop_reason === 'pause_turn') continue;
      if (res.stop_reason === 'tool_use') {
        const retours = [];
        for (const bloc of (res.content || []).filter((b) => b.type === 'tool_use')) {
          const r = executerOutil(outils, bloc);
          appels.push({ name: bloc.name, input: bloc.input, erreur: !!r.erreur });
          if (r.erreur) {
            retours.push({ type: 'tool_result', tool_use_id: bloc.id, content: r.erreur, is_error: true });
            continue;
          }
          let json = JSON.stringify(r.resultat);
          // Coupé : le vérificateur ne reçoit, comme le modèle, que le début
          // (sans le nombre que la coupure aurait entamé).
          const coupe = json.length > RESULTAT_MAX;
          if (coupe) json = json.slice(0, RESULTAT_MAX).replace(/[\d.]+$/, '');
          resultats.push(coupe ? json : r.resultat);
          retours.push({ type: 'tool_result', tool_use_id: bloc.id, content: coupe ? `${json}… (résultat tronqué : préciser la recherche)` : json });
        }
        fil.push({ role: 'user', content: retours });
        continue;
      }
      const text = texteDe(res.content);
      const v = verifier(text, resultats) || { ok: false, ecarts: ['vérificateur sans verdict'] };
      if (v.ok === true && text && res.stop_reason !== 'max_tokens') {
        return { text, model: res.model || params.model, usage, cost_usd: cout(usage), appels, attempts: tour, rejets };
      }
      rejets.push(Array.isArray(v.ecarts) && v.ecarts.length ? v.ecarts : [res.stop_reason === 'max_tokens' ? 'texte tronqué' : 'texte vide']);
      // Une seule seconde demande ; une réponse tronquée en plein appel
      // d'outil ne se reprend pas (l'appel resterait sans résultat).
      if (rejets.length > 1 || (res.content || []).some((b) => b.type === 'tool_use')) break;
      fil.push({ role: 'user', content: relance(rejets[0]) });
    }
    const motif = rejets.length ? rejets[rejets.length - 1].join(', ') : `plus de ${tours} demandes sans réponse`;
    throw erreur('UNVERIFIED', `réponse non vérifiée : ${motif}`);
  } catch (e) {
    throw Object.assign(e, { usage, rejets, appels });
  }
}

// --- Garde contre l'abus --------------------------------------------------

/** Remise de l'API Message Batches : moitié prix (#674). */
const REMISE_LOT = 0.5;
/** Paramètres refusés dans une demande de lot (fallbacks, stream) ou
 * propres au client beta (betas) : retirés. */
const HORS_LOT = ['fallbacks', 'betas', 'stream'];

/**
 * Rédige des textes vérifiés par l'API Message Batches (#674) : moitié prix,
 * même vérification que rediger(). Un texte rejeté repart, avec ses écarts,
 * dans le lot suivant (`tours` lots au plus, 2 par défaut).
 * @param client  client du SDK (ou double) exposant messages.batches
 * @param o.demandes  [{ id, messages, verifier }] — un vérificateur par demande
 * @param o.params    paramètres communs, sans `messages`
 * @param o.relance   (ecarts) => texte de la seconde demande
 * @param o.cout      (usage) => dollars au tarif standard (la remise est appliquée ici)
 * @param o.budget    Budget facultatif, vérifié avant chaque lot sur son coût maximal
 * Rend { [id]: { ok: true, text, model, usage, cost_usd, attempts, rejets }
 *            | { ok: false, code, motif, usage, cost_usd, attempts, rejets } }.
 * code : UNVERIFIED, REFUSAL, BUDGET, DELAI, ERREUR, absent, errored, expired, canceled.
 * Délai global `delaiMaxMs`, tous lots compris ; au-delà, le lot est annulé et
 * ce qu'il a déjà rédigé est lu. Une panne rend les textes déjà vérifiés.
 */
async function redigerLot(client, {
  demandes, params, relance, cout = () => null, budget = null, tours = 2,
  intervalleMs = 60 * 1000, delaiMaxMs = 5 * 60 * 60 * 1000, delaiAnnulationMs = 15 * 60 * 1000,
  attendre = (ms) => new Promise((r) => setTimeout(r, ms)), maintenant = () => Date.now(),
} = {}) {
  if (!Array.isArray(demandes) || demandes.some((d) => !d || typeof d.verifier !== 'function')) {
    throw erreur('HARNAIS', 'harnais : redigerLot() exige un vérificateur par demande');
  }
  if (new Set(demandes.map((d) => d.id)).size !== demandes.length) {
    throw erreur('HARNAIS', 'harnais : redigerLot() exige des identifiants de demande uniques');
  }
  if (typeof relance !== 'function') throw erreur('HARNAIS', 'harnais : redigerLot() exige une relance');
  const api = client && client.messages && client.messages.batches;
  if (!api || ['create', 'retrieve', 'results', 'cancel'].some((f) => typeof api[f] !== 'function')) {
    throw erreur('HARNAIS', 'harnais : client Claude sans API de lots');
  }
  const p = { ...params };
  for (const k of HORS_LOT) delete p[k];
  const coutLot = (u) => {
    const c = cout(u);
    return c == null ? null : Math.round(c * REMISE_LOT * 1e5) / 1e5;
  };
  const etats = demandes.map((d) => ({ d, fil: d.messages.slice(), usage: { input_tokens: 0, output_tokens: 0 }, rejets: [], attempts: 0 }));
  const res = {};
  const finir = (e, extra) => {
    res[e.d.id] = { ...extra, usage: e.usage, cost_usd: coutLot(e.usage), attempts: e.attempts, rejets: e.rejets };
  };
  // Délai global, tous lots compris (relecture adverse : 5 h par lot et deux
  // lots dépassaient la limite d'un job Actions, qui tuait le lancement).
  const debut = maintenant();
  let enCours = null;
  try {
    for (let tour = 1; tour <= tours; tour++) {
      const lot = etats.filter((e) => !(e.d.id in res));
      if (!lot.length) break;
      if (budget) {
        // Un coût inconnu n'est jamais compté pour 0 (règle 10) : la
        // prévision devient inconnue, et le budget la refuse.
        const prevs = lot.map((e) => coutLot({ input_tokens: jetonsEstimes(p, e.fil), output_tokens: p.max_tokens || 0 }));
        try {
          budget.verifier(prevs.some((x) => x == null) ? null : prevs.reduce((t, x) => t + x, 0));
        } catch (err) {
          for (const e of lot) finir(e, { ok: false, code: 'BUDGET', motif: err.message });
          break;
        }
      }
      // custom_id : l'API n'accepte que [a-zA-Z0-9_-] — l'index, pas l'id.
      const parId = new Map(lot.map((e, i) => [`r${i}`, e]));
      const cree = await api.create({ requests: [...parId].map(([cid, e]) => ({ custom_id: cid, params: { ...p, messages: e.fil } })) });
      enCours = cree.id;
      for (const e of lot) e.attempts++;
      let fini = false;
      let annule = false;
      for (;;) {
        const b = await api.retrieve(cree.id);
        if (b.processing_status === 'ended') { fini = true; break; }
        if (!annule && maintenant() - debut > delaiMaxMs) {
          // Délai dépassé : annulation, puis lecture de ce qui est déjà
          // rédigé (et payé) — jamais jeté (relecture adverse).
          await api.cancel(cree.id);
          annule = true;
        } else if (annule && maintenant() - debut > delaiMaxMs + delaiAnnulationMs) {
          break;
        }
        await attendre(intervalleMs);
      }
      if (!fini) {
        for (const e of lot) finir(e, { ok: false, code: 'DELAI', motif: `lot ${cree.id} annulé, toujours pas terminé : résultats non lus` });
        enCours = null;
        break;
      }
      const vus = new Set();
      for await (const r of await api.results(cree.id)) {
        const e = parId.get(r.custom_id);
        if (!e || e.d.id in res) continue;
        vus.add(r.custom_id);
        const type = r.result && r.result.type;
        if (type !== 'succeeded') {
          const code = type === 'canceled' && annule ? 'DELAI' : (type || 'errored');
          finir(e, { ok: false, code, motif: code === 'DELAI' ? `délai de ${Math.round(delaiMaxMs / 60000)} min dépassé : lot ${cree.id} annulé` : `demande ${type || 'en erreur'} dans le lot` });
          continue;
        }
        const m = r.result.message;
        const u = { input_tokens: (m.usage && m.usage.input_tokens) || 0, output_tokens: (m.usage && m.usage.output_tokens) || 0 };
        e.usage.input_tokens += u.input_tokens;
        e.usage.output_tokens += u.output_tokens;
        if (budget) {
          const c = coutLot(u);
          if (c != null) budget.debiter(c);
        }
        if (m.stop_reason === 'refusal') {
          finir(e, { ok: false, code: 'REFUSAL', motif: 'refus du modèle' });
          continue;
        }
        const text = texteDe(m.content);
        const v = e.d.verifier(text) || { ok: false, ecarts: ['vérificateur sans verdict'] };
        if (v.ok === true && text && m.stop_reason !== 'max_tokens') {
          finir(e, { ok: true, text, model: m.model || p.model });
          continue;
        }
        const ecarts = Array.isArray(v.ecarts) && v.ecarts.length ? v.ecarts : [m.stop_reason === 'max_tokens' ? 'texte tronqué' : 'texte vide'];
        e.rejets.push(ecarts);
        if (tour === tours || annule) {
          finir(e, { ok: false, code: 'UNVERIFIED', motif: `texte non vérifié après ${e.attempts} demande(s) : ${ecarts.join(', ')}` });
        } else {
          e.fil.push({ role: 'assistant', content: m.content });
          e.fil.push({ role: 'user', content: relance(ecarts) });
        }
      }
      enCours = null;
      for (const [cid, e] of parId) {
        if (!vus.has(cid) && !(e.d.id in res)) finir(e, { ok: false, code: annule ? 'DELAI' : 'absent', motif: 'demande absente des résultats du lot' });
      }
      if (annule) break;
    }
  } catch (err) {
    // Panne (réseau, API) : les textes déjà vérifiés sont rendus, pas
    // perdus avec l'exception (relecture adverse) ; le lot en cours est
    // annulé si possible, son identifiant gardé dans le motif.
    if (enCours) {
      try { await api.cancel(enCours); } catch { /* l'identifiant reste dans le motif */ }
    }
    for (const e of etats) {
      if (!(e.d.id in res)) finir(e, { ok: false, code: 'ERREUR', motif: `${err.message}${enCours ? ` (lot ${enCours})` : ''}` });
    }
  }
  // Ordre de sortie : celui des demandes.
  const out = {};
  for (const d of demandes) out[d.id] = res[d.id];
  return out;
}

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const GARDE_DEFAUT = {
  parCle: { max: 5, fenetreMs: 60 * 1000 }, // par IP et par utilisateur
  parHeure: { max: 30, fenetreMs: 60 * 60 * 1000 }, // par IP et par utilisateur
  global: { max: 60, fenetreMs: 60 * 1000 }, // tous appelants confondus
  blocageMs: 15 * 60 * 1000, // premier blocage ; doublé à chaque récidive
  blocageMaxMs: 24 * 60 * 60 * 1000, // plafond du blocage, et délai d'oubli d'une récidive
  disjoncteurMs: 30 * 60 * 1000,
  plafondJourUsd: 5,
  joursGardes: 7,
  attenteVerrouMs: 2000, // attente du verrou du registre
  verrouMortMs: 10 * 1000, // au-delà, son porteur est tenu pour mort
};

/** Erreurs passagères de Windows : un fichier qu'un autre processus lit,
 * renomme ou supprime au même instant. */
const PASSAGERES = new Set(['EPERM', 'EACCES', 'EBUSY']);
const ESSAIS = 20;

/** Pause synchrone : debiter() l'est. Durée tirée au hasard, pour que les
 * concurrents ne reviennent pas ensemble. */
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1 + Math.random() * ms);

function insister(operation) {
  for (let n = 1; ; n++) {
    try {
      return operation();
    } catch (e) {
      if (!PASSAGERES.has(e.code) || n >= ESSAIS) throw e;
      pause(Math.min(2 * n, 25));
    }
  }
}

/** Jour UTC « AAAA-MM-JJ » : clé du registre de dépense (format propre à ce
 * fichier, jamais comparé à une date SQLite — règle 3). */
const jourUtc = (ms) => new Date(ms).toISOString().slice(0, 10);
const identifiant = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

class Garde {
  /**
   * @param o.registre  fichier JSON de la dépense par jour (null : en mémoire)
   * @param o.horloge   () => ms (injectée par les tests)
   * @param o.env       environnement (interrupteur ETAPEFORGE_CLAUDE_COUPE)
   */
  constructor({ registre = null, horloge = Date.now, env = process.env, ...reglages } = {}) {
    this.r = { ...GARDE_DEFAUT, ...reglages };
    this.registre = registre;
    this.horloge = horloge;
    this.env = env;
    this.appels = new Map(); // clé → horodatages récents
    this.blocages = new Map(); // clé → { jusqua, niveau }
    this.globaux = [];
    this.disjoncteJusqua = 0;
    this.memoire = {}; // registre en mémoire si aucun fichier
    this.reserve = 0; // dépense prévue des demandes en cours (ce processus)
    this.dernierMenage = 0;
  }

  /** Registre relu à chaque décision (plusieurs processus peuvent le
   * partager). Illisible ou corrompu : refus (jamais « dépense 0 »). */
  lireRegistre() {
    if (!this.registre) return { ...this.memoire };
    const doc = this.lireFichier();
    let annexes;
    try {
      annexes = this.debitsAnnexes();
    } catch {
      throw erreur('GARDE', 'registre de dépense illisible : appels refusés', { status: 503, reessayerDansMs: 0 });
    }
    for (const { j, usd } of annexes) doc[j] = (Number.isFinite(doc[j]) ? doc[j] : 0) + usd;
    return doc;
  }

  /** Le fichier du registre seul, sans les débits annexes. */
  lireFichier() {
    let brut;
    try {
      brut = insister(() => fs.readFileSync(this.registre, 'utf8'));
    } catch (e) {
      if (e.code === 'ENOENT') return {};
      throw erreur('GARDE', 'registre de dépense illisible : appels refusés', { status: 503, reessayerDansMs: 0 });
    }
    try {
      const d = JSON.parse(brut);
      if (d && typeof d === 'object' && !Array.isArray(d)) return d;
    } catch { /* corrompu : refus ci-dessous */ }
    throw erreur('GARDE', 'registre de dépense corrompu : appels refusés', { status: 503, reessayerDansMs: 0 });
  }

  ecrireRegistre(doc) {
    if (!this.registre) {
      this.memoire = doc;
      return;
    }
    fs.mkdirSync(path.dirname(this.registre), { recursive: true });
    // Nom temporaire propre à l'écriture : deux processus ne se volent plus
    // le même fichier (relecture adverse : ENOENT et débits perdus).
    const tmp = `${this.registre}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(doc));
    try {
      insister(() => fs.renameSync(tmp, this.registre));
    } catch (e) {
      try { fs.unlinkSync(tmp); } catch { /* le registre, lui, est intact */ }
      throw e;
    }
  }

  /** Débits qui n'ont pas pu entrer dans le registre : un fichier vide par
   * débit, jour et montant dans son nom. Sa création est atomique, sans
   * verrou ni renommage ; il n'est jamais réécrit ni fusionné. */
  debitsAnnexes() {
    const prefixe = `${path.basename(this.registre)}.debit_`;
    let noms;
    try {
      noms = fs.readdirSync(path.dirname(this.registre));
    } catch (e) {
      if (e.code === 'ENOENT') return [];
      throw e;
    }
    return noms.filter((n) => n.startsWith(prefixe)).map((nom) => {
      const [j, montant] = nom.slice(prefixe.length).split('_');
      return { nom, j, usd: Number(montant) };
    }).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.j) && Number.isFinite(d.usd) && d.usd > 0);
  }

  noterDebit(j, usd) {
    fs.mkdirSync(path.dirname(this.registre), { recursive: true });
    const nom = `${this.registre}.debit_${j}_${usd}_${process.pid}-${crypto.randomBytes(8).toString('hex')}`;
    insister(() => fs.writeFileSync(nom, '', { flag: 'wx' }));
  }

  /** Exécute `operation` seul parmi les processus qui partagent le registre.
   * Rend false sans l'exécuter si le verrou reste pris. Un verrou n'est
   * jamais volé : deux voleurs entreraient ensemble. Celui d'un processus
   * mort reste donc en place, et les débits passent en annexe. */
  sousVerrou(operation) {
    const verrou = `${this.registre}.verrou`;
    fs.mkdirSync(path.dirname(this.registre), { recursive: true });
    const fin = Date.now() + this.r.attenteVerrouMs;
    let fd = null;
    while (fd === null) {
      try {
        fd = fs.openSync(verrou, 'wx');
      } catch (e) {
        // Sous Windows, un verrou en cours de suppression répond EPERM.
        if (e.code !== 'EEXIST' && !PASSAGERES.has(e.code)) throw e;
        let age = 0;
        try { age = Date.now() - fs.statSync(verrou).mtimeMs; } catch { /* libéré entre-temps */ }
        if (age > this.r.verrouMortMs) {
          console.warn(`[claude] verrou abandonné, à supprimer à la main : ${verrou}`);
          return false;
        }
        if (Date.now() >= fin) return false;
        pause(5);
      }
    }
    try {
      operation();
    } finally {
      fs.closeSync(fd);
      try { insister(() => fs.unlinkSync(verrou)); } catch { /* vu comme abandonné ensuite */ }
    }
    return true;
  }

  depenseDuJour() {
    const v = this.lireRegistre()[jourUtc(this.horloge())];
    return Number.isFinite(v) ? v : 0;
  }

  /** Oublie les horodatages hors fenêtre, les blocages expirés depuis plus
   * de `blocageMaxMs` (la récidive est alors pardonnée). */
  menage(t) {
    if (t - this.dernierMenage < this.r.parCle.fenetreMs) return;
    this.dernierMenage = t;
    for (const [c, liste] of this.appels) {
      const restants = liste.filter((x) => t - x < this.r.parHeure.fenetreMs);
      if (restants.length) this.appels.set(c, restants);
      else this.appels.delete(c);
    }
    for (const [c, b] of this.blocages) if (t - b.jusqua > this.r.blocageMaxMs) this.blocages.delete(c);
  }

  /** À appeler avant toute demande. `ip` ou `utilisateur` obligatoire (un
   * appelant anonyme est refusé : il échapperait aux limites par clé).
   * `prevision` : coût maximal prévu de la demande, réservé jusqu'à
   * `debiter`. Lève GARDE (status 400, 429, ou 503) avec `reessayerDansMs`. */
  autoriser({ ip = null, utilisateur = null, prevision = 0 } = {}) {
    const t = this.horloge();
    const refus = (message, status, ms) => erreur('GARDE', message, { status, reessayerDansMs: Math.max(0, Math.ceil(ms)) });
    if (this.env.ETAPEFORGE_CLAUDE_COUPE === '1') throw refus('appels à Claude coupés (ETAPEFORGE_CLAUDE_COUPE=1)', 503, 0);
    const cles = [identifiant(ip) && `ip:${identifiant(ip)}`, identifiant(utilisateur) && `u:${identifiant(utilisateur)}`].filter(Boolean);
    if (!cles.length) throw refus('appelant non identifié : appel refusé', 400, 0);
    if (!Number.isFinite(prevision) || prevision < 0) throw refus('coût prévu inconnu : appel refusé', 503, 0);
    this.menage(t);
    if (t < this.disjoncteJusqua) throw refus('appels à Claude suspendus : trop d\'appels en peu de temps', 503, this.disjoncteJusqua - t);
    if (this.depenseDuJour() + this.reserve + prevision > this.r.plafondJourUsd) {
      const demain = Date.parse(`${jourUtc(t)}T00:00:00Z`) + 86400000;
      throw refus(`plafond de dépense du jour atteint (${this.r.plafondJourUsd} $)`, 503, demain - t);
    }
    for (const c of cles) {
      const b = this.blocages.get(c);
      if (b && t < b.jusqua) throw refus('trop d\'appels : appelant bloqué', 429, b.jusqua - t);
    }
    for (const c of cles) {
      const recents = (this.appels.get(c) || []).filter((x) => t - x < this.r.parHeure.fenetreMs);
      const minute = recents.filter((x) => t - x < this.r.parCle.fenetreMs).length;
      if (minute >= this.r.parCle.max || recents.length >= this.r.parHeure.max) {
        const prec = this.blocages.get(c);
        const niveau = prec ? prec.niveau + 1 : 0;
        const duree = Math.min(this.r.blocageMs * 2 ** niveau, this.r.blocageMaxMs);
        this.blocages.set(c, { jusqua: t + duree, niveau });
        throw refus('trop d\'appels : appelant bloqué', 429, duree);
      }
      this.appels.set(c, recents);
    }
    this.globaux = this.globaux.filter((x) => t - x < this.r.global.fenetreMs);
    if (this.globaux.length >= this.r.global.max) {
      this.disjoncteJusqua = t + this.r.disjoncteurMs;
      throw refus('appels à Claude suspendus : trop d\'appels en peu de temps', 503, this.r.disjoncteurMs);
    }
    for (const c of cles) this.appels.get(c).push(t);
    this.globaux.push(t);
    this.reserve += prevision;
    return { prevision };
  }

  /** Dépense réelle d'une demande autorisée (avec sa `prevision`), cumulée
   * dans le registre du jour ; la réservation est libérée. Fusion, jamais
   * remplacement : un recul d'horloge n'efface pas les autres jours.
   * Aucun débit perdu entre processus : verrou, et à défaut (verrou pris,
   * registre impossible à lire ou à remplacer) débit annexe. */
  debiter(usd, { prevision = 0 } = {}) {
    this.reserve = Math.max(0, this.reserve - (Number.isFinite(prevision) ? prevision : 0));
    if (!Number.isFinite(usd)) throw erreur('BUDGET', 'coût inconnu : dépense impossible à compter');
    if (usd <= 0) return;
    const t = this.horloge();
    const j = jourUtc(t);
    const cumuler = (doc) => {
      doc[j] = (Number.isFinite(doc[j]) ? doc[j] : 0) + usd;
      const jours = Object.keys(doc).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort();
      for (const k of jours.slice(0, Math.max(0, jours.length - this.r.joursGardes))) delete doc[k];
      return doc;
    };
    if (!this.registre) {
      this.ecrireRegistre(cumuler({ ...this.memoire }));
      return;
    }
    let ecrit = false;
    try {
      ecrit = this.sousVerrou(() => this.ecrireRegistre(cumuler(this.lireFichier())));
    } catch { /* registre illisible ou impossible à remplacer : annexe */ }
    if (!ecrit) this.noterDebit(j, usd);
    this.oublierAnnexes(t);
  }

  /** Retire les débits annexes plus vieux que les jours gardés. */
  oublierAnnexes(t) {
    const limite = jourUtc(t - this.r.joursGardes * 86400000);
    try {
      for (const d of this.debitsAnnexes()) {
        if (d.j < limite) fs.unlinkSync(path.join(path.dirname(this.registre), d.nom));
      }
    } catch { /* au prochain débit */ }
  }
}

module.exports = { DELAI_MS, REPRISES, GARDE_DEFAUT, disponible, IMAGE_JETONS, Budget, Garde, clientReel, jetonsEstimes, rediger, redigerLot, agir, TOURS_MAX, REMISE_LOT, sousTest, texteDe };
