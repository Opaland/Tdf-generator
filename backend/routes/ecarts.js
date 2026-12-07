'use strict';
// Explication des écarts entre ma trace et un parcours (issue #681, usage
// B1, éditeur local seulement) : les écarts sont calculés par
// pipeline/ecartsTrace.js, Claude ne fait que les mettre en mots, avec la
// clé de l'utilisateur, par le socle commun des usages B
// (backend/claudeLocal.js : boucle locale, Garde, débit). Sans clé, la route
// répond 503 et le bouton n'est pas affiché.

const { ecartsFacts, requeteEcarts } = require('../../pipeline/ecartsTrace');
const { wrap, httpError } = require('../apiHelpers');
const { creerSocle, estBoucleLocale, HOTE_LOCAL } = require('../claudeLocal');

const ID_RE = /^[1-9]\d{0,9}$/;

function idDe(v, champ) {
  if (typeof v !== 'string' || !ID_RE.test(v)) throw httpError(400, `${champ} invalide`);
  return Number(v);
}

/**
 * @param o.socle     socle B partagé (server.js) ; sinon construit avec
 *                    o.env, o.client, o.garde, o.adresse (tests)
 * @param o.charger   (id) => étape complète (tests : sans base)
 */
function ecartsRoutes(app, o = {}) {
  const socle = o.socle || creerSocle(o);
  const charger = o.charger || ((id) => require('../../pipeline/generate').loadStageFull(id));

  app.get('/api/claude/etat', (req, res) => res.json({ disponible: socle.disponible(req) }));

  app.post('/api/stages/:id/ecarts/:ref', wrap(async (req, res) => {
    socle.verifierAppelant(req);
    const id = idDe(req.params.id, 'trace');
    const ref = idDe(req.params.ref, 'parcours');
    if (id === ref) throw httpError(400, 'la trace et le parcours doivent différer');
    const trace = charger(id);
    const parcours = charger(ref);
    if (!trace || !parcours) throw httpError(404, 'Étape introuvable');
    const facts = ecartsFacts(trace, parcours);
    if (!facts) throw httpError(409, 'tracé absent : générer ou importer les deux étapes d’abord');
    const r = await socle.executer(req, requeteEcarts(facts, {}));
    res.json({ texte: r.text, faits: facts, cout_usd: r.cost_usd });
  }));
}

module.exports = ecartsRoutes;
module.exports.estBoucleLocale = estBoucleLocale;
module.exports.HOTE_LOCAL = HOTE_LOCAL;
module.exports.idDe = idDe;
