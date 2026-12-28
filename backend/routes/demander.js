'use strict';
// « Interroger le Tour » (story 52.1, usage B de l'éditeur local) : la
// question part à un agent qui lit les itinéraires transcrits, derrière le
// socle commun des usages B (boucle locale, page de l'éditeur, Garde, débit
// même en échec). Rien n'est écrit.

const { wrap, httpError } = require('../apiHelpers');
const { creerSocle } = require('../claudeLocal');
const { requeteDemander, questionValide, QUESTION_MAX } = require('../../pipeline/demanderTour');

/** @param o.socle socle B partagé (server.js) ; sinon construit (tests). */
function demanderRoutes(app, o = {}) {
  const socle = o.socle || creerSocle(o);

  app.get('/api/claude/demander', (req, res) => {
    res.json({ disponible: socle.disponible(req) });
  });

  app.post('/api/claude/demander', wrap(async (req, res) => {
    socle.verifierAppelant(req);
    const question = req.body && req.body.question;
    if (!questionValide(question)) throw httpError(400, `question : texte de 3 à ${QUESTION_MAX} caractères`);
    const r = await socle.executer(req, requeteDemander(question.trim()), { plafondUsd: 0.5 });
    res.json({ reponse: r.text, outils: (r.appels || []).filter((a) => !a.erreur).map((a) => a.name), cout_usd: r.cost_usd });
  }));
}

module.exports = demanderRoutes;
