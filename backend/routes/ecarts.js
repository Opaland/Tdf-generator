'use strict';
// Explication des écarts entre ma trace et un parcours (issue #681, usage
// B1, éditeur local seulement) : les écarts sont calculés par
// pipeline/ecartsTrace.js, Claude ne fait que les mettre en mots, avec la
// clé de l'utilisateur. Sans clé (ou sans l'accord ETAPEFORGE_CLAUDE_REEL=1),
// la route répond 503 et le bouton n'est pas affiché. La clé ne sort jamais
// de pipeline/claude.js : ici, seul un booléen est lu. Le site public
// statique n'a pas de serveur, donc pas cette route.

const path = require('path');
const claude = require('../../pipeline/claude');
const { DEFAULT_MODEL, costUsd } = require('../../pipeline/recits');
const { ecartsFacts, requeteEcarts } = require('../../pipeline/ecartsTrace');
const { wrap, httpError } = require('../apiHelpers');

const ID_RE = /^[1-9]\d{0,9}$/;
/** Plafond de dépense d'une explication, en dollars. */
const PLAFOND_USD = 0.5;

/** Adresse de boucle locale : l'éditeur ne répond qu'à la machine où il
 * tourne (un poste du réseau local ne dépense pas la clé de l'hôte). */
function estBoucleLocale(adresse) {
  return typeof adresse === 'string' && /^(127\.\d+\.\d+\.\d+|::1|::ffff:127\.\d+\.\d+\.\d+)$/.test(adresse);
}

const HOTE_LOCAL = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:\d+)?$/i;

/** Requête venue de la page de l'éditeur : origine absente ou égale à
 * l'hôte, et corps déclaré JSON (une page tierce ne peut poser ce type sans
 * prévol CORS, que le serveur ne lui accorde pas). */
function memeOrigine(req) {
  // Hôte local exigé : sans lui, une page dont le DNS bascule vers
  // 127.0.0.1 (rebinding) serait de même origine que l'éditeur (revue de
  // fin de routine du 07/12/2026).
  if (!HOTE_LOCAL.test(String(req.get('Host') || ''))) return false;
  const origine = req.get('Origin');
  if (origine) {
    try {
      if (new URL(origine).host !== req.get('Host')) return false;
    } catch { return false; }
  }
  return req.is('application/json') === 'application/json';
}

function idDe(v, champ) {
  if (typeof v !== 'string' || !ID_RE.test(v)) throw httpError(400, `${champ} invalide`);
  return Number(v);
}

/**
 * @param o.env       environnement (disponibilité, interrupteur)
 * @param o.client    () => client Claude (tests : double fauxClaude)
 * @param o.charger   (id) => étape complète (tests : sans base)
 * @param o.garde     Garde anti-abus (tests : en mémoire)
 */
function ecartsRoutes(app, o = {}) {
  const env = o.env || process.env;
  const dispo = () => (o.client ? env.ETAPEFORGE_CLAUDE_COUPE !== '1' : claude.disponible(env));
  const adresse = o.adresse || ((req) => req.socket.remoteAddress);
  const client = o.client || (() => claude.clientReel({ env }));
  const charger = o.charger || ((id) => require('../../pipeline/generate').loadStageFull(id));
  const garde = o.garde || new claude.Garde({
    registre: path.join(require('../db').DATA_DIR, 'claude-depense.json'), env,
  });

  // Un booléen seulement : ni la clé, ni sa forme, ni sa présence partielle.
  app.get('/api/claude/etat', (req, res) => res.json({ disponible: dispo() && estBoucleLocale(adresse(req)) }));

  app.post('/api/stages/:id/ecarts/:ref', wrap(async (req, res) => {
    if (!estBoucleLocale(adresse(req))) throw httpError(403, 'explication réservée à l’éditeur local (même machine)');
    if (!memeOrigine(req)) throw httpError(403, 'requête refusée : elle ne vient pas de la page de l’éditeur');
    const id = idDe(req.params.id, 'trace');
    const ref = idDe(req.params.ref, 'parcours');
    if (id === ref) throw httpError(400, 'la trace et le parcours doivent différer');
    if (!dispo()) throw httpError(503, 'Claude n’est pas configuré dans cet éditeur local (voir le README)');
    const trace = charger(id);
    const parcours = charger(ref);
    if (!trace || !parcours) throw httpError(404, 'Étape introuvable');
    const facts = ecartsFacts(trace, parcours);
    if (!facts) throw httpError(409, 'tracé absent : générer ou importer les deux étapes d’abord');
    const model = DEFAULT_MODEL;
    const d = requeteEcarts(facts, { model });
    const prevision = costUsd(model, { input_tokens: claude.jetonsEstimes(d.params, d.messages), output_tokens: d.params.max_tokens });
    try {
      garde.autoriser({ ip: req.ip, utilisateur: req.user && req.user.id != null ? String(req.user.id) : null, prevision });
    } catch (e) {
      throw httpError(e.status || 503, e.message);
    }
    let usage = { input_tokens: 0, output_tokens: 0 };
    let resultat = null;
    let echec = null;
    try {
      const r = await claude.rediger(client(), {
        ...d, cout: (u) => costUsd(model, u), budget: new claude.Budget(PLAFOND_USD),
      });
      usage = r.usage;
      resultat = { texte: r.text, faits: facts, cout_usd: r.cost_usd };
    } catch (e) {
      if (e.usage) usage = e.usage;
      // Code seulement : le message d'une erreur du SDK n'est pas relayé.
      console.error(`explication des écarts : échec ${e.code || e.status || 'inconnu'}`);
      if (e.code === 'UNVERIFIED') echec = httpError(502, 'explication non vérifiée contre les écarts calculés : réessayer plus tard');
      else if (e.code === 'REFUSAL') echec = httpError(502, 'Claude a refusé de rédiger cette explication');
      else if (e.code === 'BUDGET') echec = httpError(503, 'plafond de dépense de l’explication atteint');
      else echec = httpError(502, 'appel à Claude en échec (clé, réseau ou service : voir le journal du serveur)');
    } finally {
      // Dépense réelle débitée même en échec ; la réservation est libérée.
      // Un registre en échec ne fait pas tomber l'éditeur après la réponse
      // (relecture adverse). Illisible, la Garde refusera les appels
      // suivants ; impossible à écrire (disque plein), cette dépense est
      // perdue pour le plafond du jour, et seul le journal le dit.
      try {
        garde.debiter(costUsd(model, usage) || 0, { prevision });
      } catch (e) {
        console.error(`explication des écarts : dépense non enregistrée (${e.code || 'erreur'})`);
      }
    }
    if (echec) throw echec;
    res.json(resultat);
  }));
}

module.exports = ecartsRoutes;
module.exports.estBoucleLocale = estBoucleLocale;
module.exports.HOTE_LOCAL = HOTE_LOCAL;
