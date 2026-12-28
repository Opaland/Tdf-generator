'use strict';
// Socle des usages B de Claude (éditeur local, clé de l'utilisateur ;
// issues #681, #682, #683) : une seule Garde pour toutes les routes (un seul
// plafond par jour), boucle locale et page de l'éditeur exigées, dépense
// réelle débitée même en échec. La clé ne sort jamais de pipeline/claude.js :
// ici, seul un booléen est lu.

const path = require('path');
const claude = require('../pipeline/claude');
const { DEFAULT_MODEL, costUsd } = require('../pipeline/recits');
const { httpError } = require('./apiHelpers');

/** Adresse de boucle locale : l'éditeur ne répond qu'à la machine où il
 * tourne (un poste du réseau local ne dépense pas la clé de l'hôte). */
function estBoucleLocale(adresse) {
  return typeof adresse === 'string' && /^(127\.\d+\.\d+\.\d+|::1|::ffff:127\.\d+\.\d+\.\d+)$/.test(adresse);
}

const HOTE_LOCAL = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:\d+)?$/i;

/** Requête venue de la page de l'éditeur : hôte local (contre le rebinding
 * DNS), origine absente ou égale à l'hôte, et corps déclaré JSON (une page
 * tierce ne peut poser ce type sans prévol CORS, que le serveur ne lui
 * accorde pas). */
function memeOrigine(req) {
  if (!HOTE_LOCAL.test(String(req.get('Host') || ''))) return false;
  const origine = req.get('Origin');
  if (origine) {
    try {
      if (new URL(origine).host !== req.get('Host')) return false;
    } catch { return false; }
  }
  return req.is('application/json') === 'application/json';
}

const MESSAGES = {
  UNVERIFIED: [502, 'texte non vérifié contre les faits calculés : réessayer plus tard'],
  REFUSAL: [502, 'Claude a refusé de rédiger ce texte'],
  BUDGET: [503, 'plafond de dépense de cette demande atteint'],
};

/**
 * @param o.env       environnement (disponibilité, interrupteur)
 * @param o.client    () => client Claude (tests : double fauxClaude)
 * @param o.garde     Garde anti-abus (tests : en mémoire)
 * @param o.adresse   (req) => adresse de l'appelant (tests)
 */
function creerSocle(o = {}) {
  const env = o.env || process.env;
  const dispo = () => (o.client ? env.ETAPEFORGE_CLAUDE_COUPE !== '1' : claude.disponible(env));
  const adresse = o.adresse || ((req) => req.socket.remoteAddress);
  const client = o.client || (() => claude.clientReel({ env }));
  const garde = o.garde || new claude.Garde({
    registre: path.join(require('./db').DATA_DIR, 'claude-depense.json'), env,
  });

  return {
    garde,
    /** Booléen seulement : ni la clé, ni sa forme, ni sa présence partielle. */
    disponible: (req) => dispo() && estBoucleLocale(adresse(req)),

    /** Refuse un appelant qui n'est pas la page de l'éditeur sur cette machine. */
    verifierAppelant(req) {
      if (!estBoucleLocale(adresse(req))) throw httpError(403, 'réservé à l’éditeur local (même machine)');
      if (!memeOrigine(req)) throw httpError(403, 'requête refusée : elle ne vient pas de la page de l’éditeur');
    },

    /** Sans clé : 503, après la validation des entrées (400 et 404 d'abord). */
    exigerDisponible() {
      if (!dispo()) throw httpError(503, 'Claude n’est pas configuré dans cet éditeur local (voir le README)');
    },

    /** Fait rédiger `requete` (params, messages, verifier, relance ; avec
     * `outils`, c'est la boucle d'agent) derrière
     * la Garde ; rend { text, model, cost_usd }. La dépense réelle est
     * débitée même en échec ; un registre en échec ne fait pas tomber
     * l'éditeur (illisible, la Garde refusera les appels suivants ;
     * impossible à écrire, cette dépense est perdue pour le plafond du jour,
     * et seul le journal le dit). */
    async executer(req, requete, { plafondUsd = 0.5, model = DEFAULT_MODEL } = {}) {
      this.exigerDisponible();
      const params = { ...requete.params, model };
      // Une boucle d'agent enchaîne les demandes : son pire cas est le plafond.
      const prevision = requete.outils ? plafondUsd
        : costUsd(model, { input_tokens: claude.jetonsEstimes(params, requete.messages), output_tokens: params.max_tokens });
      try {
        garde.autoriser({ ip: req.ip, utilisateur: req.user && req.user.id != null ? String(req.user.id) : null, prevision });
      } catch (e) {
        throw httpError(e.status || 503, e.message);
      }
      let usage = { input_tokens: 0, output_tokens: 0 };
      try {
        const lancer = requete.outils ? claude.agir : claude.rediger;
        const r = await lancer(client(), {
          ...requete, params, cout: (u) => costUsd(model, u), budget: new claude.Budget(plafondUsd),
        });
        usage = r.usage;
        return { text: r.text, model: r.model, cost_usd: r.cost_usd, appels: r.appels };
      } catch (e) {
        if (e.usage) usage = e.usage;
        // Code seulement : le message d'une erreur du SDK n'est pas relayé.
        console.error(`Claude (éditeur local) : échec ${e.code || e.status || 'inconnu'}`);
        const [status, message] = MESSAGES[e.code] || [502, 'appel à Claude en échec (clé, réseau ou service : voir le journal du serveur)'];
        throw httpError(status, message);
      } finally {
        try {
          garde.debiter(costUsd(model, usage) || 0, { prevision });
        } catch (e) {
          console.error(`Claude (éditeur local) : dépense non enregistrée (${e.code || 'erreur'})`);
        }
      }
    },
  };
}

module.exports = { creerSocle, estBoucleLocale, memeOrigine, HOTE_LOCAL };
