'use strict';
// « Décris ton étape » (story 43.5, issue #760, usage B de l'éditeur local) :
// la demande en langage naturel devient des contraintes validées par schéma,
// par le socle commun des usages B (backend/claudeLocal.js : boucle locale,
// page de l'éditeur, Garde, débit même en échec). Rien n'est écrit : la page
// remplit l'éditeur, et l'étape est créée au geste de l'utilisateur par les
// routes existantes.

const { wrap, httpError } = require('../apiHelpers');
const { creerSocle } = require('../claudeLocal');
const { requeteDecris, parseContraintes, pourEditeur, demandeValide, DEMANDE_MAX } = require('../../pipeline/decrisEtape');

/** @param o.socle socle B partagé (server.js) ; sinon construit (tests :
 * o.env, o.client, o.garde, o.adresse). */
function decrisRoutes(app, o = {}) {
  const socle = o.socle || creerSocle(o);

  app.get('/api/claude/decris', (req, res) => {
    res.json({ disponible: socle.disponible(req) });
  });

  app.post('/api/claude/decris', wrap(async (req, res) => {
    socle.verifierAppelant(req);
    const demande = req.body && req.body.demande;
    if (!demandeValide(demande)) throw httpError(400, `demande : texte de 3 à ${DEMANDE_MAX} caractères`);
    const r = await socle.executer(req, requeteDecris(demande.trim()), { plafondUsd: 0.2 });
    res.json({ ...pourEditeur(parseContraintes(r.text)), cout_usd: r.cost_usd });
  }));
}

module.exports = decrisRoutes;
