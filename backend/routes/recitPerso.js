'use strict';
// Récit de mon étape (issue #682, usage B2, éditeur local seulement) : faits
// tirés de l'étape générée (pipeline/recitPerso.js), rédaction par le socle
// commun des usages B (backend/claudeLocal.js : boucle locale, Garde,
// débit), récit stocké en base avec l'empreinte de ses faits et rendu
// seulement tant qu'elle est celle des faits actuels.

const { wrap, httpError } = require('../apiHelpers');
const { creerSocle } = require('../claudeLocal');
const { recitPersoFacts, requetePerso, empreinte, estHistorique } = require('../../pipeline/recitPerso');
const { idDe } = require('./ecarts');

/**
 * @param o.socle     socle B partagé (server.js) ; sinon construit avec
 *                    o.env, o.client, o.garde, o.adresse (tests)
 * @param o.charger   (id) => étape complète (tests : sans génération)
 * @param o.db        base (tests : en mémoire, migrée)
 */
function recitPersoRoutes(app, o = {}) {
  const socle = o.socle || creerSocle(o);
  const charger = o.charger || ((id) => require('../../pipeline/generate').loadStageFull(id));
  const base = () => o.db || require('../db').getDb();

  // Lecture seule, sans clé : le récit enregistré, s'il vaut encore.
  app.get('/api/stages/:id/recit-perso', (req, res) => {
    let id;
    try { id = idDe(req.params.id, 'étape'); } catch (e) { return res.status(400).json({ error: e.message }); }
    const full = charger(id);
    if (!full) return res.status(404).json({ error: 'Étape introuvable' });
    const facts = recitPersoFacts(full);
    const ligne = base().prepare('SELECT facts_hash, text, model, created_at FROM user_stage_narratives WHERE stage_id = ?').get(id);
    const valide = Boolean(ligne && facts && ligne.facts_hash === empreinte(facts));
    res.json({
      eligible: Boolean(facts),
      historique: estHistorique(full),
      disponible: socle.disponible(req),
      recit: valide ? { texte: ligne.text, model: ligne.model, cree_le: ligne.created_at } : null,
      perime: Boolean(ligne) && !valide,
    });
  });

  app.post('/api/stages/:id/recit-perso', wrap(async (req, res) => {
    socle.verifierAppelant(req);
    const id = idDe(req.params.id, 'étape');
    const full = charger(id);
    if (!full) throw httpError(404, 'Étape introuvable');
    if (estHistorique(full)) throw httpError(409, 'étape historique : son récit est rédigé à part, à partir du profil officiel');
    const facts = recitPersoFacts(full);
    if (!facts) throw httpError(409, 'étape non générée : la générer d’abord (tracé et points de passage)');
    const r = await socle.executer(req, requetePerso(facts));
    base().prepare(`INSERT INTO user_stage_narratives (stage_id, facts_hash, text, model, cost_usd) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(stage_id) DO UPDATE SET facts_hash = excluded.facts_hash, text = excluded.text, model = excluded.model,
      cost_usd = excluded.cost_usd, created_at = datetime('now')`)
      .run(id, empreinte(facts), r.text, typeof r.model === 'string' ? r.model : null, Number.isFinite(r.cost_usd) ? r.cost_usd : null);
    res.json({ texte: r.text, model: r.model, cout_usd: r.cost_usd });
  }));
}

module.exports = recitPersoRoutes;
