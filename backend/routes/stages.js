'use strict';
// Étapes : CRUD, génération, étapes similaires.
// Extrait de backend/server.js (Epic 27.2, recommandation R3 de
// docs/ARCHITECTURE-REVIEW.md) — code des routes inchangé, enregistré dans
// le même ordre par server.js.

const { notifyGenerationFailure } = require('../notify');
const { getDb } = require('../db');
const { generateStage, refusRemplacementTrace, loadStageFull, nombresSurs, aliasSurs } = require('../../pipeline/generate');
const { wrap, httpError, idUrl, requireString, optionalString, optionalNumber, optionalIsoDay, assertLatLonPaired, CLIMB_CATEGORY_RANK, FIELD_MAX: MAX, WAYPOINT_KINDS } = require('../apiHelpers');

const { isOffline } = require('../../pipeline/http');
const { itineraireDe, cleEtape } = require('./recits');
const { ligneAffichee, etapeAffichee } = require('../../pipeline/affichage');
const { communesAlong } = require('../../pipeline/communes');
const { ORDRE_ETAPES } = require('../../pipeline/ordreEtapes');
const { communeDe } = require('../../pipeline/importTrack');
const { masque, parseZones, PRIVACY_ZONES_KEY } = require('../../pipeline/privacy');
const { getSetting } = require('../settings');
const { requireAdmin } = require('../auth');

/** Waypoints reçus par POST/PUT /api/stages → lignes validées (règle 8).
 * Tous les champs que l'import d'une édition écrit (pipeline/importer.js)
 * sont acceptés et réécrits : le PUT supprime puis réinsère les waypoints,
 * et l'ancien INSERT n'avait ni bonus_sec, ni country_hint, ni region_hint —
 * modifier le nom d'une étape curée depuis l'éditeur effaçait ces données et
 * la provenance « parcours curé » (revue globale du 19/10/2026). */
function parseWaypoints(list) {
  if (list.length > MAX_WAYPOINTS) throw httpError(400, `waypoints : ${MAX_WAYPOINTS} points au plus`);
  const waypoints = list.map((w, i) => {
    const f = `waypoints[${i}]`;
    const bonus = w?.bonus_sec;
    if (bonus != null && !(Array.isArray(bonus) && bonus.length <= 10 && bonus.every((b) => Number.isFinite(b) && b >= 0))) {
      throw httpError(400, `${f}.bonus_sec doit être une liste de secondes (ou absent)`);
    }
    return {
      label: typeof w?.label === 'string' && w.label ? optionalString(w.label, `${f}.label`, MAX.label) : `Point ${i + 1}`,
      kind: waypointKind(w?.kind, `${f}.kind`),
      lat: optionalNumber(w?.lat, `${f}.lat`),
      lon: optionalNumber(w?.lon, `${f}.lon`),
      altitude_hint_m: optionalNumber(w?.altitude_hint_m, `${f}.altitude_hint_m`),
      bonus_sec: bonus && bonus.length ? JSON.stringify(bonus) : null,
      source: optionalString(w?.source, `${f}.source`, MAX.source) || 'éditeur',
      country_hint: optionalString(w?.country_hint, `${f}.country_hint`, MAX.hint),
      region_hint: optionalString(w?.region_hint, `${f}.region_hint`, MAX.hint),
    };
  });
  assertLatLonPaired(waypoints, 'waypoints');
  return waypoints;
}

/** Identifiant d'étape lu dans l'URL (garde commune : `idUrl`). */
const stageId = (raw) => idUrl(raw, 'Étape introuvable');

// Plafond de points par étape (issue #837) : un POST de 60 000 points était
// accepté, autant d'appels de géocodage à la génération. Les parcours curés
// les plus longs comptent moins de 200 points.
const MAX_WAYPOINTS = 2000;

function waypointKind(v, field) {
  const kind = optionalString(v, field) || 'via';
  if (!WAYPOINT_KINDS.has(kind)) throw httpError(400, `${field} : ${[...WAYPOINT_KINDS].join(', ')} attendu`);
  return kind;
}

/** edition_id d'une étape : nombre (optionalNumber) ET édition existante —
 * un id inconnu faisait lever une violation de clé étrangère, en 500. */
function existingEditionId(db, v) {
  const id = optionalNumber(v, 'edition_id');
  if (id != null && !db.prepare('SELECT 1 FROM editions WHERE id = ?').get(id)) throw httpError(400, `edition_id : édition ${id} introuvable`);
  return id;
}

function insertWaypoints(db, stageId, waypoints) {
  const ins = db.prepare(
    `INSERT INTO waypoints (stage_id, idx, label, kind, lat, lon, altitude_hint_m, bonus_sec, source, country_hint, region_hint)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  waypoints.forEach((w, i) =>
    ins.run(stageId, i, w.label, w.kind, w.lat, w.lon, w.altitude_hint_m, w.bonus_sec, w.source, w.country_hint, w.region_hint)
  );
}

/** Champs que le PUT peut vider : null y veut dire « inchangé » (COALESCE). */
const EFFACABLES = ['date', 'edition_id'];

module.exports = function register(app) {
  // Générations en cours (une par étape).
  const running = new Map(); // stageId -> Promise

  // ---------------------------------------------------------------- étapes
  app.get('/api/stages', (req, res) => {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT s.id, s.name, s.date, s.stage_type, s.status, s.state, s.stage_order,
                s.official_distance_km, s.generated_distance_km, s.total_ascent_m, s.checks,
                -- Départ et arrivée (premier et dernier point placés) : le
                -- comparateur propose l'étape la plus proche (issue #710). Jamais
                -- pour une trace importée : son départ peut être un domicile (zones
                -- de confidentialité, relecture adverse).
                CASE WHEN EXISTS (SELECT 1 FROM tracks t WHERE t.stage_id = s.id AND t.router = 'trace') THEN NULL ELSE (SELECT w.lat FROM waypoints w WHERE w.stage_id = s.id AND w.lat IS NOT NULL AND w.lon IS NOT NULL ORDER BY w.idx LIMIT 1) END AS start_lat,
                CASE WHEN EXISTS (SELECT 1 FROM tracks t WHERE t.stage_id = s.id AND t.router = 'trace') THEN NULL ELSE (SELECT w.lon FROM waypoints w WHERE w.stage_id = s.id AND w.lat IS NOT NULL AND w.lon IS NOT NULL ORDER BY w.idx LIMIT 1) END AS start_lon,
                CASE WHEN EXISTS (SELECT 1 FROM tracks t WHERE t.stage_id = s.id AND t.router = 'trace') THEN NULL ELSE (SELECT w.lat FROM waypoints w WHERE w.stage_id = s.id AND w.lat IS NOT NULL AND w.lon IS NOT NULL ORDER BY w.idx DESC LIMIT 1) END AS end_lat,
                CASE WHEN EXISTS (SELECT 1 FROM tracks t WHERE t.stage_id = s.id AND t.router = 'trace') THEN NULL ELSE (SELECT w.lon FROM waypoints w WHERE w.stage_id = s.id AND w.lat IS NOT NULL AND w.lon IS NOT NULL ORDER BY w.idx DESC LIMIT 1) END AS end_lon,
                s.edition_id, s.is_transfer, e.name AS edition_name, e.year AS edition_year, s.source AS etape_source
         FROM stages s LEFT JOIN editions e ON e.id = s.edition_id
         ORDER BY COALESCE(e.year, 9999), ${ORDRE_ETAPES}`
      )
      .all()
      .map((s) => {
        nombresSurs(db, 'stages', s); // la liste va dans du HTML (issue #949)
        // Colonnes venues d'autres tables sous un autre nom.
        aliasSurs(s, ['start_lat', 'start_lon', 'end_lat', 'end_lon', 'edition_year']);
        let checks = null;
        try { checks = s.checks ? JSON.parse(s.checks) : null; } catch { /* checks corrompu : ignoré plutôt que de faire planter toute la liste */ }
        // Liste : résumé seulement ({ ok, offline, imported }, champs lus par les
        // écrans de liste — badge d'état, frontend/common.js stateBadge). Le
        // détail des audits (~2 Ko par étape) reste dans GET /api/stages/:id.
        // Mesuré (scripts/scale-bench.js, 2 200 étapes) : la liste complète
        // pesait 5,2 Mo pour 251 ms, presque entièrement ce détail.
        // Toute autre forme (tableau, scalaire — jamais écrite par le pipeline) : null.
        checks = checks && typeof checks === 'object' && !Array.isArray(checks) ? { ok: checks.ok, offline: checks.offline, ...(checks.imported ? { imported: true } : {}) } : null;
        return ligneAffichee({ ...s, checks });
      });
    res.json(rows);
  });

  app.post('/api/stages', (req, res) => {
    const body = req.body || {};
    const name = requireString(body.name, 'name', MAX.name);
    if (!Array.isArray(body.waypoints) || body.waypoints.length < 2) {
      return res.status(400).json({ error: 'name et au moins 2 waypoints requis' });
    }
    const date = optionalIsoDay(body.date, 'date');
    const stage_type = optionalString(body.stage_type, 'stage_type', MAX.stage_type);
    const status = optionalString(body.status, 'status', MAX.status);
    const edition_id = existingEditionId(getDb(), body.edition_id);
    const stage_order = optionalNumber(body.stage_order, 'stage_order');
    const waypoints = parseWaypoints(body.waypoints);
    const db = getDb();
    const r = db
      .prepare(
        `INSERT INTO stages (name, date, stage_type, status, edition_id, stage_order, state)
         VALUES (?, ?, ?, ?, ?, ?, 'draft')`
      )
      .run(name, date, stage_type, status, edition_id, stage_order);
    const id = r.lastInsertRowid;
    insertWaypoints(db, id, waypoints);
    res.json({ id });
  });

  app.put('/api/stages/:id', wrap(async (req, res) => {
    const db = getDb();
    const id = stageId(req.params.id);
    const stage = db.prepare('SELECT id, name, stage_type, source FROM stages WHERE id = ?').get(id);
    if (!stage) return res.status(404).json({ error: 'Étape introuvable' });
    // Un PUT pendant la génération était écrasé à la fin (l'étape repassait
    // « done » avec l'ancien tracé) ou faisait échouer la génération par
    // violation de clé étrangère (revue globale du 19/10/2026).
    if (running.has(id)) return res.status(409).json({ error: 'Génération en cours : modifiez l\'étape une fois la génération terminée' });
    const body = req.body || {};
    let name = optionalString(body.name, 'name', MAX.name);
    const date = optionalIsoDay(body.date, 'date');
    // '' (sélecteur de l'éditeur sans option correspondante, ex. type
    // Wikipédia brut) ne doit pas effacer le type stocké.
    let stage_type = optionalString(body.stage_type, 'stage_type', MAX.stage_type) || null;
    // Le nom et le type d'une étape importée sont traduits à la lecture
    // (#1046) : l'éditeur les renvoie tels qu'il les a reçus. Inchangés,
    // ils ne remplacent pas la valeur en base.
    const lu = etapeAffichee(stage);
    if (name === lu.name) name = null;
    if (stage_type === lu.stage_type) stage_type = null;
    const status = optionalString(body.status, 'status', MAX.status);
    const edition_id = existingEditionId(getDb(), body.edition_id);
    const stage_order = optionalNumber(body.stage_order, 'stage_order');
    // Waypoints validés AVANT toute écriture, et le tout en une transaction :
    // un waypoint invalide renvoyait 400 après avoir déjà renommé l'étape.
    // Absents (ou null) : l'étape garde ses points. Présents mais pas une
    // liste d'au moins deux points : 400 — un PUT invalide répondait 200 sans
    // rien écrire (relecture adverse de la revue globale du 12/12/2026, #844).
    let waypoints = null;
    if (body.waypoints !== undefined && body.waypoints !== null) {
      if (!Array.isArray(body.waypoints) || body.waypoints.length < 2) {
        throw httpError(400, 'waypoints : une liste d\'au moins 2 points est attendue');
      }
      waypoints = parseWaypoints(body.waypoints);
    }
    const effacer = body.effacer ?? [];
    if (!Array.isArray(effacer) || effacer.some((c) => !EFFACABLES.includes(c))) throw httpError(400, `effacer : une liste parmi ${EFFACABLES.join(', ')} est attendue`);
    db.transaction(() => {
      db.prepare(
        `UPDATE stages SET name = COALESCE(?, name), date = COALESCE(?, date),
           stage_type = COALESCE(?, stage_type), status = COALESCE(?, status),
           edition_id = COALESCE(?, edition_id), stage_order = COALESCE(?, stage_order),
           updated_at = datetime('now') WHERE id = ?`
      ).run(name, date, stage_type, status, edition_id, stage_order, id);
      for (const champ of EFFACABLES) if (effacer.includes(champ)) db.prepare(`UPDATE stages SET ${champ} = NULL WHERE id = ?`).run(id);
      if (waypoints) {
        db.prepare('DELETE FROM waypoints WHERE stage_id = ?').run(id);
        insertWaypoints(db, id, waypoints);
        // Une trace reste consultable tant qu'elle n'est pas remplacée.
        db.prepare(`UPDATE stages SET state = 'draft' WHERE id = ?
          AND NOT EXISTS (SELECT 1 FROM tracks t WHERE t.stage_id = stages.id AND t.router = 'trace')`).run(id);
      }
    })();
    res.json({ ok: true });
  }));

  app.delete('/api/stages/:id', (req, res) => {
    const db = getDb();
    const id = stageId(req.params.id);
    const stage = db.prepare('SELECT id FROM stages WHERE id = ?').get(id);
    if (!stage) return res.status(404).json({ error: 'Étape introuvable' });
    if (running.has(id)) return res.status(409).json({ error: 'Génération en cours : supprimez l\'étape une fois la génération terminée' });
    db.prepare('DELETE FROM stages WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  app.get('/api/stages/:id', (req, res) => {
    const full = loadStageFull(stageId(req.params.id));
    if (!full) return res.status(404).json({ error: 'Étape introuvable' });
    // Itinéraire curé de l'étape (issue #697), comme sur le site public.
    const k = itineraireDe(getDb(), full.stage.id);
    if (k) full.itineraire = { year: k.year, key: k.key };
    // Clé de l'étape dans son édition (#1127) : titre d'onglet et nom du GPX.
    const cle = cleEtape(getDb(), full.stage.id);
    if (cle != null) full.cle_etape = cle;
    res.json(full);
  });

  // Communes de départ et d'arrivée d'une trace importée (#587). Proposées sur
  // demande seulement (le départ est souvent le domicile), écrites une par une
  // après acceptation, sans toucher au tracé ni au nom.
  const EXTREMITES = { depart: 'start', arrivee: 'finish' };
  const traceAExtremites = (db, id) => {
    if (!db.prepare('SELECT 1 FROM stages WHERE id = ?').get(id)) throw httpError(404, 'Étape introuvable');
    if (running.has(id)) throw httpError(409, 'Génération en cours : réessayez une fois l\'étape générée');
    const trace = db.prepare("SELECT 1 FROM tracks WHERE stage_id = ? AND router = 'trace'").get(id);
    const bout = (sens) => db.prepare(`SELECT lat, lon FROM elevation_samples WHERE stage_id = ? ORDER BY idx ${sens} LIMIT 1`).get(id);
    const depart = trace && bout('ASC');
    if (!depart) throw httpError(409, 'Étape sans trace importée');
    return { depart, arrivee: bout('DESC') };
  };

  app.post('/api/stages/:id/extremites', wrap(async (req, res) => {
    const points = traceAExtremites(getDb(), stageId(req.params.id));
    const zones = parseZones(getSetting(PRIVACY_ZONES_KEY));
    const out = {};
    for (const [nom, p] of Object.entries(points)) {
      // Zone de confidentialité (ou réglage illisible) : les coordonnées ne
      // partent pas vers le géocodeur.
      if (masque(p, zones)) { out[nom] = { masque: true }; continue; }
      const r = await communeDe(p).catch(() => null);
      out[nom] = r ? { label: r.label } : {};
    }
    res.json(out);
  }));

  app.put('/api/stages/:id/extremites', wrap(async (req, res) => {
    const db = getDb();
    const id = stageId(req.params.id);
    const points = traceAExtremites(db, id);
    const { extremite, label } = req.body || {};
    if (!Object.hasOwn(EXTREMITES, extremite)) throw httpError(400, 'extremite : depart ou arrivee attendu');
    const kind = EXTREMITES[extremite];
    const point = {
      label: requireString(label, 'label', MAX.label), kind, ...points[extremite],
      altitude_hint_m: null, bonus_sec: null, source: 'éditeur', country_hint: null, region_hint: null,
    };
    db.transaction(() => {
      const autres = db.prepare('SELECT * FROM waypoints WHERE stage_id = ? AND kind <> ? ORDER BY idx').all(id, kind);
      db.prepare('DELETE FROM waypoints WHERE stage_id = ?').run(id);
      insertWaypoints(db, id, kind === 'start' ? [point, ...autres] : [...autres, point]);
      db.prepare("UPDATE stages SET updated_at = datetime('now') WHERE id = ?").run(id);
    })();
    res.json({ waypoints: db.prepare('SELECT * FROM waypoints WHERE stage_id = ? ORDER BY idx').all(id) });
  }));

  // Communes traversées, à la demande (Epic 12, option B) : ~1 requête
  // geo.api.gouv.fr par km de tracé, donc jamais pendant la génération.
  // Synchrone (≈ 45 s pour 170 km), une seule à la fois par étape.
  const communesRunning = new Set();
  app.post('/api/stages/:id/communes', wrap(async (req, res) => {
    const id = stageId(req.params.id);
    if (isOffline()) {
      throw Object.assign(new Error('Calcul des communes traversées indisponible hors ligne (geo.api.gouv.fr requis)'), { status: 503 });
    }
    const full = loadStageFull(id);
    if (!full) throw Object.assign(new Error(`Étape ${id} introuvable`), { status: 404 });
    if (!full.track || !full.samples?.length) throw Object.assign(new Error('Étape non générée : aucun tracé'), { status: 409 });
    if (communesRunning.has(id)) throw Object.assign(new Error('Calcul déjà en cours pour cette étape'), { status: 409 });
    if (running.has(id)) throw Object.assign(new Error('Génération en cours : relancer le calcul une fois l\'étape générée'), { status: 409 });
    // Trace importée : aucun point d'une zone de confidentialité ne part. Rien
    // à envoyer : la liste déjà calculée reste.
    const zones = full.track.router === 'trace' ? parseZones(getSetting(PRIVACY_ZONES_KEY)) : [];
    const envoyes = full.samples.filter((p) => !masque(p, zones));
    if (!envoyes.length) {
      throw httpError(422, zones === null
        ? 'Zones de confidentialité illisibles (page Mes traces) : aucun point n\'est envoyé, la liste des communes est inchangée'
        : 'Tous les points de la trace sont dans des zones de confidentialité : aucun n\'est envoyé, la liste des communes est inchangée');
    }
    // Tracé exact sur lequel porte le calcul : une régénération pendant les
    // minutes d'attente remplace la ligne tracks — l'écriture finale est
    // conditionnée à ce même tracé, sinon la liste de l'ancien tracé serait
    // posée sur le nouveau (trouvaille de relecture adverse).
    const trackBefore = getDb().prepare('SELECT geojson FROM tracks WHERE stage_id = ?').get(id)?.geojson;
    communesRunning.add(id);
    try {
      let result;
      try {
        result = await communesAlong(envoyes);
      } catch (err) {
        throw Object.assign(new Error(`geo.api.gouv.fr injoignable ou en erreur : ${err.message}`), { status: 502 });
      }
      const written = getDb().prepare('UPDATE tracks SET communes = ? WHERE stage_id = ? AND geojson = ?')
        .run(JSON.stringify(result), id, trackBefore).changes;
      if (!written) throw Object.assign(new Error('Étape régénérée pendant le calcul : relancer le calcul sur le nouveau tracé'), { status: 409 });
      res.json(result);
    } finally {
      communesRunning.delete(id);
    }
  }));

  // Remplacer une trace importée la détruit, comme DELETE : réservé à l'admin
  // en mode public (#1101 ; sans effet en usage local).
  const adminSiRemplacement = (req, res, next) => (req.body?.remplacerTrace === true ? requireAdmin(req, res, next) : next());
  app.post('/api/stages/:id/generate', adminSiRemplacement, wrap(async (req, res) => {
    const id = stageId(req.params.id);
    // Étape inexistante : 404, pas un 202 suivi d'un échec qui notifiait le
    // webhook à volonté (issue #837).
    if (!getDb().prepare('SELECT 1 FROM stages WHERE id = ?').get(id)) return res.status(404).json({ error: 'Étape introuvable' });
    if (running.has(id)) return res.status(202).json({ running: true });
    // Une trace importée ne se remplace que sur demande explicite ; refusé ici,
    // avant le 202, plutôt qu'en échec de génération.
    const remplacerTrace = req.body?.remplacerTrace === true;
    const refus = refusRemplacementTrace(id, remplacerTrace);
    if (refus) throw refus;
    const p = generateStage(id, { remplacerTrace })
      .catch((err) => {
        console.error(`Génération étape ${id} :`, err.message);
        const stage = getDb().prepare('SELECT name FROM stages WHERE id = ?').get(id);
        notifyGenerationFailure({ stageId: id, stageName: stage?.name || `#${id}`, error: err.message });
      })
      .finally(() => running.delete(id));
    running.set(id, p);
    res.status(202).json({ running: true });
  }));


  /** Signature de profil d'une étape : D+ total et, parmi ses côtes, la catégorie
   * la plus dure et la pente la plus raide — utilisée par /similar pour rapprocher
   * des étapes au ressenti proche (backlog #10, section D, "étapes similaires"). */
  function stageSignature(stage, climbsByStage) {
    const climbs = climbsByStage.get(stage.id) || [];
    let maxCategoryRank = 0;
    let maxCategory = null;
    let maxGradient = 0;
    for (const c of climbs) {
      const rank = CLIMB_CATEGORY_RANK[c.category] || 0;
      if (rank > maxCategoryRank) { maxCategoryRank = rank; maxCategory = c.category; }
      if (c.max_gradient > maxGradient) maxGradient = c.max_gradient;
    }
    return { totalAscentM: stage.total_ascent_m || 0, maxCategoryRank, maxCategory, maxGradient };
  }

  /** Distance heuristique entre deux signatures — échelles choisies pour que
   * 1000 m de D+, 1 catégorie de côte et 5 % de pente pèsent grossièrement pareil
   * dans le rapprochement ; pas une formule validée, juste un ordre de grandeur
   * raisonnable (même esprit documenté que pipeline/pain.js). */
  function signatureDistance(a, b) {
    const dAscent = (a.totalAscentM - b.totalAscentM) / 1000;
    const dCategory = a.maxCategoryRank - b.maxCategoryRank;
    const dGradient = (a.maxGradient - b.maxGradient) / 5;
    return Math.sqrt(dAscent ** 2 + dCategory ** 2 + dGradient ** 2);
  }

  app.get('/api/stages/:id/similar', wrap(async (req, res) => {
    const db = getDb();
    const id = stageId(req.params.id);
    const target = db.prepare('SELECT * FROM stages WHERE id = ?').get(id);
    if (!target) return res.status(404).json({ error: 'Étape introuvable' });
    if (target.state !== 'done') return res.json({ similar: [] });

    const candidates = db
      .prepare(
        `SELECT s.id, s.name, s.stage_type, s.total_ascent_m, e.year AS edition_year, e.name AS edition_name, s.source AS etape_source
         FROM stages s LEFT JOIN editions e ON e.id = s.edition_id
         WHERE s.state = 'done' AND s.id != ?
         ORDER BY s.id`
      )
      .all(id);
    aliasSurs(nombresSurs(db, 'stages', candidates), ['edition_year']);
    if (!candidates.length) return res.json({ similar: [] });

    const allClimbs = nombresSurs(db, 'climbs', db.prepare('SELECT stage_id, category, max_gradient FROM climbs').all());
    const climbsByStage = new Map();
    for (const c of allClimbs) {
      if (!climbsByStage.has(c.stage_id)) climbsByStage.set(c.stage_id, []);
      climbsByStage.get(c.stage_id).push(c);
    }

    const targetSig = stageSignature(target, climbsByStage);
    const ranked = candidates
      .map(ligneAffichee)
      .map((c) => ({ ...c, signature: stageSignature({ id: c.id, total_ascent_m: c.total_ascent_m }, climbsByStage) }))
      .map((c) => ({ ...c, distance: signatureDistance(targetSig, c.signature) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5)
      .map((c) => ({
        id: c.id, name: c.name, stage_type: c.stage_type, edition_year: c.edition_year, edition_name: c.edition_name,
        total_ascent_m: c.total_ascent_m, max_category: c.signature.maxCategory, max_gradient: c.signature.maxGradient,
      }));
    res.json({ similar: ranked });
  }));
};
