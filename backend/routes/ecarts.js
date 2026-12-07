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
module.exports = function ecartsRoutes(app, o = {}) {
  const env = o.env || process.env;
  const dispo = () => (o.client ? env.ETAPEFORGE_CLAUDE_COUPE !== '1' : claude.disponible(env));
  const client = o.client || (() => claude.clientReel({ env }));
  const charger = o.charger || ((id) => require('../../pipeline/generate').loadStageFull(id));
  const garde = o.garde || new claude.Garde({
    registre: path.join(require('../db').DATA_DIR, 'claude-depense.json'), env,
  });

  // Un booléen seulement : ni la clé, ni sa forme, ni sa présence partielle.
  app.get('/api/claude/etat', (req, res) => res.json({ disponible: dispo() }));

  app.post('/api/stages/:id/ecarts/:ref', wrap(async (req, res) => {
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
    try {
      const r = await claude.rediger(client(), {
        ...d, cout: (u) => costUsd(model, u), budget: new claude.Budget(PLAFOND_USD),
      });
      usage = r.usage;
      res.json({ texte: r.text, faits: facts, cout_usd: r.cost_usd });
    } catch (e) {
      if (e.usage) usage = e.usage;
      if (e.code === 'UNVERIFIED') throw httpError(502, 'explication non vérifiée contre les écarts calculés : réessayer plus tard');
      if (e.code === 'REFUSAL') throw httpError(502, 'Claude a refusé de rédiger cette explication');
      if (e.code === 'BUDGET') throw httpError(503, 'plafond de dépense de l’explication atteint');
      throw httpError(502, 'appel à Claude en échec');
    } finally {
      // Dépense réelle débitée même en échec ; la réservation est libérée.
      garde.debiter(costUsd(model, usage) || 0, { prevision });
    }
  }));
};
