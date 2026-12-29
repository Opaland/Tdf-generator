'use strict';
// Catalogue des cols.
// Extrait de backend/server.js (Epic 27.2, recommandation R3 de
// docs/ARCHITECTURE-REVIEW.md) — code des routes inchangé, enregistré dans
// le même ordre par server.js.

const { getDb } = require('../db');
const { ligneAffichee } = require('../../pipeline/affichage');
const { nombresSurs, aliasSurs } = require('../../pipeline/generate');
const { ID_URL_RE } = require('../apiHelpers');
const { sqlCourue } = require('../../pipeline/parcoursAnnonces');

module.exports = function register(app) {
  // ---------------------------------------------------------------- catalogue des cols
  // Toutes les côtes détectées, toutes étapes confondues (liste dense façon VeloViewer).
  app.get('/api/climbs', (req, res) => {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT c.*, s.name AS stage_name, s.date AS stage_date, s.state AS stage_state, s.checks AS stage_checks,
                e.name AS edition_name, e.year AS edition_year, e.id AS edition_id, s.source AS etape_source
         FROM climbs c
         JOIN stages s ON s.id = c.stage_id
         LEFT JOIN editions e ON e.id = s.edition_id
         WHERE s.state = 'done'  -- une étape modifiée (draft) garde ses anciennes côtes jusqu'à regénération
           AND ${sqlCourue('e')}  -- un parcours seulement annoncé n'a pas de côtes courues (#1120)
         ORDER BY c.summit_ele_m DESC`
      )
      .all()
      .map((c) => {
        nombresSurs(db, 'climbs', c); // le catalogue va dans du HTML (issue #949)
        aliasSurs(c, ['edition_year', 'edition_id']);
        // simulated : reprend le même drapeau offline posé à la génération
        // (pipeline/generate.js, stages.checks JSON) plutôt qu'un nouveau
        // JOIN sur tracks — un profil de montée généré par le simulateur peut
        // afficher des pentes irréalistes (ex. 17,7 % de moyenne sur 8 km,
        // aucune ascension réelle n'en approche), jusqu'ici signalé
        // uniquement par un bandeau global de page, jamais par ligne dans ce
        // catalogue qui prétend cataloguer « toutes les côtes détectées »
        // (trouvaille de revue-personas, persona ancien coureur).
        let simulated = false;
        let trace = false;
        try { ({ offline: simulated, imported: trace } = JSON.parse(c.stage_checks || '{}')); simulated = simulated === true; trace = trace === true; } catch { /* stage_checks absent/corrompu : simulated reste false, pas de crash */ }
        delete c.stage_checks; // détail d'implémentation, pas une donnée à exposer
        return ligneAffichee({ ...c, km_blocks: c.km_blocks ? JSON.parse(c.km_blocks) : [], simulated, ...(trace ? { trace } : {}) });
      });
    res.json(rows);
  });

  // Profils (km_blocks) des côtes d'une étape terminée, par id de côte : ce
  // que le site statique lit au dépliage du catalogue (issue #705).
  app.get('/api/climbs/stage/:id', (req, res) => {
    // Forme stricte (issue #949) : `Number` lisait « 01 », « 1e0 » ou « 0x1 ».
    if (!ID_URL_RE.test(req.params.id)) return res.status(400).json({ error: 'identifiant d\'étape invalide' });
    const id = Number(req.params.id);
    res.json(climbBlocksByStage(getDb(), id));
  });
};

/** { [id de côte]: km_blocks } pour une étape terminée ({} sinon). */
function climbBlocksByStage(db, stageId) {
  const out = {};
  const rows = db
    .prepare(`SELECT c.id, c.km_blocks FROM climbs c JOIN stages s ON s.id = c.stage_id WHERE c.stage_id = ? AND s.state = 'done'`)
    .all(stageId);
  for (const r of rows) {
    let b = [];
    try { b = r.km_blocks ? JSON.parse(r.km_blocks) : []; } catch { /* profil corrompu : vide */ }
    out[r.id] = Array.isArray(b) ? b : [];
  }
  return out;
}
module.exports.climbBlocksByStage = climbBlocksByStage;
