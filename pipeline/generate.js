'use strict';
// Orchestrateur du pipeline de génération — identique pour une étape créée dans
// l'éditeur ou une étape historique importée :
// 1. géocodage des waypoints  2. routage  3. altimétrie  4. détection des côtes
// 5. analyse km par km  6. audits qualité — le tout persisté en SQLite.

const EF = require('../frontend/common.js');
const { getDb } = require('../backend/db');
const { geocode, geocodeCol, reverseGeocode, isColQuery } = require('./geocode');
const { routeStage, COL_TOLERANCE_M } = require('./routing');
const { buildProfile } = require('./elevation');
const { detectClimbs, nameClimbs, detectBacktrackZones } = require('./climbs');
const { detectDescents, nameDescents, reconcileDescentSummits } = require('./descents');
const { analyzeByKm, detectFauxPlats, kmDepuisEchantillons } = require('./kmanalysis');
const { runChecks, assainirChecks, checksDeTrace } = require('./checks');
const { masque, parseZones, PRIVACY_ZONES_KEY } = require('./privacy');
const { getSetting } = require('../backend/settings');
const { editionPublique, noteVerificationPublique } = require('./notesPubliques');
const { etapeAffichee, deWikipedia, nomLieu } = require('./affichage');
const { isOffline } = require('./http');
const { stageConfidence } = require('./wikipedia');
const { consecutiveMountainDays, painIndex } = require('./pain');
const { summarizeSurfaces } = require('./surface');
const { inLatLonBounds, haversine } = require('./geo');
const { parcoursTranscrit, ROUTEUR } = require('./parcoursTranscrit');
const { victoireRetiree } = require('./editionPages');
const { extremitesMalPlacees, positionsVerifiees, decrire, SOURCE: SOURCE_VERIFIEE, SEUIL_KM } = require('./extremites');

/**
 * Options de géocodage pour un waypoint : `near` (biais de proximité, point
 * précédent), `countryHint` seulement si `wp.country_hint` (colonne DB,
 * indice de pays hors France extrait d'une annotation Wikipédia entre
 * parenthèses côté import — pipeline/wikipedia.js) est renseigné, et
 * `regionHint` de la même façon depuis `wp.region_hint` (colonne DB, nom de
 * département français extrait d'un qualificatif Wikipédia « Ville,
 * Département » — voir extractDepartment(), pipeline/wikipedia.js).
 *
 * `countryHint` n'est ajouté à `opts` QUE quand il est vrai (jamais posé à
 * `null` explicitement) : geocode() (pipeline/geocode.js) déstructure
 * `{ countryHint = 'fr' }` — cette valeur par défaut ne s'applique qu'à
 * `undefined`, jamais à `null`. Passer `country_hint: null` (le cas de
 * loin le plus fréquent, toute étape sans indice de pays) ferait donc
 * sauter la Géoplateforme pour aller direct à Nominatim sur CHAQUE
 * étape existante — régression massive, trouvaille en écrivant ce
 * correctif, jamais rencontrée en pratique puisque aucun appelant ne le
 * faisait avant l'ajout de ce champ. `regionHint` n'a pas cette régression
 * possible (sa valeur par défaut dans geocode() est déjà `null`), mais le
 * même garde-fou (n'ajouter la clé que si vraie) reste appliqué par
 * cohérence.
 */
function geocodeOptsFor(wp, prevPos) {
  const opts = { near: prevPos };
  if (wp.country_hint) opts.countryHint = wp.country_hint;
  if (wp.region_hint) opts.regionHint = wp.region_hint;
  return opts;
}

/**
 * tracks.communes relu défensivement, comme tracks.surfaces : une sauvegarde
 * importée peut y porter n'importe quelle chaîne — valeur illisible ou mal
 * formée = null (section masquée), jamais une exception.
 */
function parseCommunes(raw) {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    const optStr = (x) => x == null || typeof x === 'string';
    const count = (x) => x == null || (Number.isInteger(x) && x >= 0);
    const ok = v && typeof v === 'object' && Array.isArray(v.communes) &&
      Number.isInteger(v.points) && v.points >= 0 && Number.isFinite(v.stepM) && v.stepM > 0 && v.stepM <= 100000 &&
      count(v.pointsHorsFrance) && count(v.pointsSansCommune) &&
      v.communes.every((c) => c && typeof c.nom === 'string' && Number.isFinite(c.km) && c.km >= 0 && c.km < 10000 &&
        optStr(c.departement) && optStr(c.code));
    return ok ? v : null;
  } catch {
    return null;
  }
}

/**
 * tracks.surfaces relu défensivement : la colonne peut venir d'une sauvegarde
 * importée (POST /api/backup/import n'accepte que des types SQLite, pas une
 * forme JSON) — une valeur illisible ou mal formée donne `null` (section
 * masquée sur la fiche), jamais une exception qui ferait tomber la fiche et
 * les exports (trouvaille de relecture adverse).
 */
function parseSurfaces(raw) {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    const ok = v && typeof v === 'object' && v.meters && typeof v.meters === 'object' && Array.isArray(v.stretches) &&
      ['revetu', 'revetu_presume', 'paves', 'non_revetu', 'non_revetu_presume', 'inconnu'].every((k) => Number.isFinite(v.meters[k])) &&
      v.stretches.every((st) => st && Number.isFinite(st.fromM) && Number.isFinite(st.toM) && typeof st.cls === 'string' && Array.isArray(st.surfaces));
    return ok ? v : null;
  } catch {
    return null;
  }
}

/**
 * Au démarrage du serveur : une étape restée `generating` en base vient
 * forcément d'une génération interrompue (crash, redémarrage) — la promesse
 * qui l'aurait terminée est morte avec l'ancien process. Sans ce passage,
 * la fiche d'étape interroge indéfiniment (frontend/stage.js) et l'écran
 * Archives masque le bouton de relance (frontend/archives.js).
 *
 * Appelé depuis backend/server.js au lancement seulement, jamais depuis
 * getDb() : un `pipeline/cli.js` lancé en parallèle ouvrirait la même base et
 * marquerait en erreur une génération réellement en cours dans l'autre
 * process. Renvoie le nombre d'étapes remises en état.
 */
function resetInterruptedGenerations() {
  const db = getDb();
  // Une étape sans waypoint vient d'un import de trace (pipeline/importTrack.js) :
  // generateStage() la rejetterait (« au moins deux waypoints ») et la trace
  // source n'est pas conservée — seul un réimport peut aboutir.
  const reset = db.prepare(
    `UPDATE stages SET state = 'error', error = ?, progress = NULL, updated_at = datetime('now')
     WHERE state = 'generating' AND ? = EXISTS (SELECT 1 FROM waypoints w WHERE w.stage_id = stages.id)`
  );
  // Remplacement d'une trace interrompu : elle n'a pas été touchée.
  const trace = db.prepare(
    `UPDATE stages SET state = 'done', error = NULL, progress = NULL, updated_at = datetime('now')
     WHERE state = 'generating' AND EXISTS (SELECT 1 FROM tracks t WHERE t.stage_id = stages.id AND t.router = 'trace')`
  );
  return db.transaction(() =>
    trace.run().changes +
    reset.run('Génération interrompue (serveur redémarré pendant le calcul) — relancer la génération.', 1).changes +
    reset.run('Import interrompu (serveur redémarré pendant le calcul) — réimporter la trace.', 0).changes
  )();
}

function setProgress(stageId, progress) {
  const db = getDb();
  db.prepare(`UPDATE stages SET progress = ?, updated_at = datetime('now') WHERE id = ?`).run(
    JSON.stringify(progress),
    stageId
  );
}

/**
 * Génère (ou régénère) une étape complète.
 * @param stageId id dans la table stages (les waypoints doivent exister)
 * @param onProgress callback optionnel {step, detail, percent}
 * @returns l'étape complète (voir loadStageFull)
 */
/**
 * Point posé à sa position vérifiée. Un col garde l'altitude du géocodeur,
 * et son sommet, quand celui-ci a trouvé le même col (à SEUIL_KM près) ; un
 * géocodeur qui se trompe ou ne répond pas ne change rien.
 */
async function poserVerifiee(connue, libelle, kind, opts) {
  const ici = { lat: connue.lat, lon: connue.lon, label: connue.lieu, source: SOURCE_VERIFIEE, query: libelle };
  if (kind !== 'col') return ici;
  try {
    const col = await geocodeCol(libelle, { ...opts, near: { lat: connue.lat, lon: connue.lon } });
    return haversine(connue, col) / 1000 <= SEUIL_KM ? { ...col, source: SOURCE_VERIFIEE } : ici;
  } catch {
    return ici;
  }
}

/** Pourquoi une trace importée ne peut pas être remplacée par un tracé
 * calculé (erreur 409), ou null. La trace ne se retrouve pas : le
 * remplacement se demande (`remplacerTrace`), et aucun point de passage d'une
 * zone de confidentialité ne part au routeur. */
function refusRemplacementTrace(stageId, remplacerTrace) {
  const db = getDb();
  if (!db.prepare("SELECT 1 FROM tracks WHERE stage_id = ? AND router = 'trace'").get(stageId)) return null;
  const refus = (message) => Object.assign(new Error(message), { status: 409 });
  if (!remplacerTrace) {
    return refus('Cette étape est une trace importée : la remplacer se confirme dans l\'éditeur (« Remplacer la trace par un tracé calculé »).');
  }
  const zones = parseZones(getSetting(PRIVACY_ZONES_KEY));
  const points = db.prepare('SELECT lat, lon FROM waypoints WHERE stage_id = ?').all(stageId);
  if (zones === null || points.some((p) => masque(p, zones))) {
    return refus('Des points de passage sont dans une zone de confidentialité (ou le réglage des zones est illisible) : rien n\'est envoyé au routeur et la trace est gardée. Retirez ces points, puis recommencez.');
  }
  return null;
}

async function generateStage(stageId, { onProgress, remplacerTrace = false } = {}) {
  const db = getDb();
  const stage = db.prepare('SELECT * FROM stages WHERE id = ?').get(stageId);
  if (!stage) throw new Error(`Étape ${stageId} introuvable`);
  const waypoints = db.prepare('SELECT * FROM waypoints WHERE stage_id = ? ORDER BY idx').all(stageId);
  if (waypoints.length < 2) throw new Error('Il faut au moins deux waypoints (départ et arrivée).');
  const refus = refusRemplacementTrace(stageId, remplacerTrace);
  if (refus) throw refus;

  const progress = (p) => {
    setProgress(stageId, p);
    if (onProgress) onProgress(p);
  };

  db.prepare(`UPDATE stages SET state = 'generating', error = NULL WHERE id = ?`).run(stageId);

  try {
    // --- 1. Géocodage -----------------------------------------------------
    progress({ step: 'géocodage', detail: `${waypoints.length} waypoints`, percent: 0 });
    // Départ et arrivée du Tour : position vérifiée avant tout géocodage
    // (issue #977). Une position déjà posée (curation, éditeur) reste.
    const edition = stage.edition_id ? db.prepare('SELECT year, category, is_custom FROM editions WHERE id = ?').get(stage.edition_id) : null;
    const verifiees = edition && !edition.is_custom
      ? positionsVerifiees(decrire(edition, stage, waypoints))
      : { depart: null, arrivee: null };
    let prevPos = null; // biais de proximité : chaque waypoint est cherché près du précédent
    for (let i = 0; i < waypoints.length; i++) {
      const wp = waypoints[i];
      let kind = wp.kind;
      if (kind === 'via' && isColQuery(wp.label)) kind = 'col';
      if (i === 0) kind = 'start';
      if (i === waypoints.length - 1 && kind !== 'col') kind = 'finish';
      if (wp.lat == null || wp.lon == null) {
        const opts = geocodeOptsFor(wp, prevPos);
        const connue = i === 0 ? verifiees.depart : i === waypoints.length - 1 ? verifiees.arrivee : null;
        const res = connue ? await poserVerifiee(connue, wp.label, kind, opts) : kind === 'col' ? await geocodeCol(wp.label, opts) : await geocode(wp.label, opts);
        // Le géocodeur sait parfois qu'un lieu est un sommet (ex. « Hautacam ») :
        // on le traite alors comme un col, même en position d'arrivée.
        if (res.kind === 'peak' && kind !== 'start') kind = 'col';
        wp.lat = res.lat;
        wp.lon = res.lon;
        wp.geocode = JSON.stringify(res);
        if (kind === 'col' && wp.altitude_hint_m == null && res.ele != null) {
          wp.altitude_hint_m = res.ele;
        }
      }
      wp.kind = kind;
      // Une ligne en base d'avant les bornes de l'API (ou un géocodeur qui
      // dérape) ne doit pas atteindre le routage : hors bornes, la génération
      // saturait la mémoire jusqu'à l'arrêt du process.
      if (wp.lat != null && !inLatLonBounds(wp.lat, wp.lon)) {
        throw new Error(`Waypoint « ${wp.label} » hors bornes (lat ${wp.lat}, lon ${wp.lon}) : à corriger dans l'éditeur`);
      }
      if (wp.lat != null) prevPos = { lat: wp.lat, lon: wp.lon };
      db.prepare(
        `UPDATE waypoints SET lat=?, lon=?, kind=?, altitude_hint_m=?, geocode=? WHERE id=?`
      ).run(wp.lat, wp.lon, wp.kind, wp.altitude_hint_m, wp.geocode || null, wp.id);
      progress({
        step: 'géocodage',
        detail: `${wp.label}`,
        percent: Math.round(((i + 1) / waypoints.length) * 100),
      });
    }

    // --- 2. Routage -------------------------------------------------------
    progress({ step: 'routage', detail: 'calcul du tracé', percent: 0 });
    // Une étape transcrite village par village et tracée suit ce tracé (#984) ;
    // hors ligne, le simulateur garde la main (démo et tests sans réseau).
    const transcrit = isOffline() ? null : parcoursTranscrit(db, stageId, waypoints);
    const routed = transcrit || await routeStage(waypoints, { onProgress: progress, profile: stage.routing_profile || undefined });

    // --- 3. Altimétrie ----------------------------------------------------
    progress({ step: 'altimétrie', detail: 'échantillonnage du profil', percent: 0 });
    const profile = await buildProfile(routed.points, { onProgress: progress, surfaceStretches: routed.surfaceStretches, 
      // Les tronçons incertains d'un parcours transcrit suivent une vraie route :
      // un tunnel y reste un tunnel (ecarterSentiers ne vise que l'interpolé).
      approxSegments: transcrit ? [] : routed.approxSegments });

    // --- 4. Détection des côtes ------------------------------------------
    progress({ step: 'côtes', detail: 'détection et catégorisation', percent: 50 });
    const climbs = detectClimbs(profile.samples.map((s) => ({ dist: s.dist, eleRaw: s.eleRaw, eleSmooth: s.eleSmooth })));
    // Un sommet que la route n'atteint pas (Puy de Dôme, à 916 m) ne donne pas
    // son nom à la montée qui s'arrête en dessous (#984).
    const passages = routed.waypointsOnTrack.filter((w) => !(w.offTrackM > COL_TOLERANCE_M));
    await nameClimbs(climbs, passages, profile.samples, reverseGeocode);

    // --- 4b. Détection des descentes (symétrique, backlog #10) -----------
    const descents = detectDescents(profile.samples.map((s) => ({ dist: s.dist, eleRaw: s.eleRaw, eleSmooth: s.eleSmooth })));
    await nameDescents(descents, climbs, passages, profile.samples, reverseGeocode);
    // Aligne l'altitude de sommet des descentes sur celle de la côte
    // correspondante — sans ça, le même col peut afficher deux altitudes
    // différentes selon la fiche (côte vs descente), trouvaille de
    // revue-personas. Voir pipeline/descents.js pour le détail.
    reconcileDescentSummits(descents, climbs);

    // --- 5. Analyse km par km --------------------------------------------
    progress({ step: 'analyse', detail: 'analyse km par km', percent: 80 });
    const kmRows = analyzeByKm(profile.samples.map((s) => ({ dist: s.dist, eleRaw: s.eleRaw, eleSmooth: s.eleSmooth })));

    // --- 6. Audits qualité ------------------------------------------------
    const backtrackZones = detectBacktrackZones(profile.samples);
    const checks = runChecks({
      stage,
      distanceM: routed.distanceM,
      waypointsOnTrack: routed.waypointsOnTrack,
      approxSegments: routed.approxSegments,
      climbs,
      samples: profile.samples,
      tunnels: profile.tunnels,
      legs: routed.legs,
      backtrackZones,
      transcrit: !!transcrit,
      circuitNonTrace: routed.circuitNonTrace,
    });

    // --- Persistance ------------------------------------------------------
    const geojson = {
      type: 'Feature',
      properties: { name: stage.name, router: routed.router },
      geometry: { type: 'LineString', coordinates: routed.points.map((p) => [p.lon, p.lat]) },
    };
    const save = db.transaction(() => {
      // Le tracé calculé remplace une trace importée : l'étape n'est plus une
      // sortie. Sa commune de départ, que plus aucune zone de confidentialité
      // ne masquerait, ses durées et sa fréquence cardiaque partent avec (#985).
      db.prepare(`UPDATE stages SET source = NULL, city_hint = NULL, region_hint = NULL, country_hint = NULL, gear_id = NULL,
           elapsed_time_s = NULL, avg_speed_kmh = NULL, max_speed_kmh = NULL, avg_hr_bpm = NULL, max_hr_bpm = NULL
         WHERE id = ? AND EXISTS (SELECT 1 FROM tracks t WHERE t.stage_id = stages.id AND t.router = 'trace')`).run(stageId);
      db.prepare(
        `INSERT OR REPLACE INTO tracks (stage_id, geojson, distance_m, approx_segments, router, surfaces)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        stageId, JSON.stringify(geojson), routed.distanceM, JSON.stringify(routed.approxSegments), routed.router,
        // Simulateur : aucun tag OSM, un résumé « 100 % inconnu » ne serait que du bruit sur la fiche. Tracé transcrit : tags non conservés.
        routed.router === 'simulateur' || transcrit ? null : JSON.stringify(summarizeSurfaces(routed.surfaceStretches || [], routed.distanceM))
      );

      db.prepare('DELETE FROM elevation_samples WHERE stage_id = ?').run(stageId);
      const insSample = db.prepare(
        `INSERT INTO elevation_samples (stage_id, idx, dist_m, lat, lon, ele_raw_m, ele_smooth_m)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const s of profile.samples) {
        insSample.run(stageId, s.idx, s.dist, s.lat, s.lon, s.eleRaw, s.eleSmooth);
      }

      db.prepare('DELETE FROM climbs WHERE stage_id = ?').run(stageId);
      const insClimb = db.prepare(
        `INSERT INTO climbs (stage_id, name, category, score, start_km, end_km, length_km,
           start_ele_m, summit_ele_m, avg_gradient, max_gradient, irregularity_index, km_blocks, name_source)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const c of climbs) {
        insClimb.run(
          stageId, c.name, c.category, c.score,
          Math.round((c.startM / 1000) * 100) / 100, Math.round((c.endM / 1000) * 100) / 100,
          c.lengthKm, c.startEle, c.summitEle, c.avgGradient, c.maxGradient, c.irregularityIndex,
          JSON.stringify(c.kmBlocks), c.nameSource
        );
      }

      db.prepare('DELETE FROM descents WHERE stage_id = ?').run(stageId);
      const insDescent = db.prepare(
        `INSERT INTO descents (stage_id, name, start_km, end_km, length_km,
           top_ele_m, bottom_ele_m, avg_gradient, max_gradient, irregularity_index, km_blocks, name_source)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const d of descents) {
        insDescent.run(
          stageId, d.name,
          Math.round((d.startM / 1000) * 100) / 100, Math.round((d.endM / 1000) * 100) / 100,
          d.lengthKm, d.topEle, d.bottomEle, d.avgGradient, d.maxGradient, d.irregularityIndex,
          JSON.stringify(d.kmBlocks), d.nameSource
        );
      }

      db.prepare('DELETE FROM km_analysis WHERE stage_id = ?').run(stageId);
      const insKm = db.prepare(
        `INSERT INTO km_analysis (stage_id, km, ele_start_m, ele_end_m, avg_gradient, max_gradient_100m, ascent_m, cum_ascent_m)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const r of kmRows) {
        insKm.run(stageId, r.km, r.eleStart, r.eleEnd, r.avgGradient, r.maxGradient100, r.ascent, r.cumAscent);
      }

      // Position des waypoints le long du tracé.
      const updWp = db.prepare('UPDATE waypoints SET approximated = ? WHERE id = ?');
      for (let i = 0; i < waypoints.length; i++) {
        const w = routed.waypointsOnTrack[i];
        if (w) updWp.run(w.approximated ? 1 : 0, waypoints[i].id);
      }

      db.prepare(
        `UPDATE stages SET state = 'done', generated_distance_km = ?, total_ascent_m = ?,
           checks = ?, progress = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(
        Math.round((routed.distanceM / 1000) * 10) / 10,
        profile.totalAscentM,
        JSON.stringify({ ...checks, offline: isOffline() }),
        JSON.stringify({ step: 'terminé', detail: '', percent: 100 }),
        stageId
      );
    });
    save();

    return loadStageFull(stageId);
  } catch (err) {
    db.prepare(`UPDATE stages SET state = 'error', error = ? WHERE id = ?`).run(String(err.message || err), stageId);
    throw err;
  }
}

/** Charge une étape complète (fiche) : métadonnées, waypoints, tracé, profil, côtes, km, checks. */
// Colonnes déclarées REAL ou INTEGER, par table (schéma lu une fois).
const COLONNES_NUMERIQUES = new Map();
function colonnesNumeriques(db, table) {
  if (!COLONNES_NUMERIQUES.has(table)) {
    COLONNES_NUMERIQUES.set(table, db.prepare(`PRAGMA table_info(${table})`).all()
      .filter((c) => /^(REAL|INT)/i.test(c.type)).map((c) => c.name));
  }
  return COLONNES_NUMERIQUES.get(table);
}
/** Met à null, dans les lignes lues, toute colonne numérique qui ne porte
 * pas un nombre. SQLite garde un texte non numérique dans une colonne REAL
 * (base antérieure à la garde de type de l'import de sauvegarde, fichier
 * modifié à la main), et l'interface comme les exports interpolent ces
 * valeurs dans du HTML sans échappement (issue #949). */
function nombresSurs(db, table, lignes) {
  const cols = colonnesNumeriques(db, table);
  for (const l of Array.isArray(lignes) ? lignes : [lignes]) {
    if (!l) continue;
    for (const c of cols) if (l[c] != null && typeof l[c] !== 'number') l[c] = null;
  }
  return lignes;
}

/** Même garde pour des colonnes numériques lues sous un autre nom ou
 * depuis une table jointe (`e.year AS edition_year`). */
function aliasSurs(lignes, noms) {
  for (const l of Array.isArray(lignes) ? lignes : [lignes]) {
    if (!l) continue;
    for (const c of noms) if (l[c] != null && typeof l[c] !== 'number') l[c] = null;
  }
  return lignes;
}

function loadStageFull(stageId) {
  const db = getDb();
  const stage = db.prepare('SELECT * FROM stages WHERE id = ?').get(stageId);
  if (!stage) return null;
  nombresSurs(db, 'stages', stage);
  const waypoints = db.prepare('SELECT * FROM waypoints WHERE stage_id = ? ORDER BY idx').all(stageId);
  const track = db.prepare('SELECT * FROM tracks WHERE stage_id = ?').get(stageId);
  const samples = db
    .prepare('SELECT idx, dist_m, lat, lon, ele_raw_m, ele_smooth_m, hr_bpm, elapsed_s FROM elevation_samples WHERE stage_id = ? ORDER BY idx')
    .all(stageId);
  const climbs = db.prepare('SELECT * FROM climbs WHERE stage_id = ? ORDER BY start_km').all(stageId);
  const descents = db.prepare('SELECT * FROM descents WHERE stage_id = ? ORDER BY start_km').all(stageId);
  let kmAnalysis = db.prepare('SELECT * FROM km_analysis WHERE stage_id = ? ORDER BY km').all(stageId);
  // Dérivé de kmAnalysis à la lecture, pas persisté : déterministe et bon marché
  // à recalculer, pas besoin d'une table dédiée ni de la resynchroniser (backlog
  // issue #10, section C, "faux-plats classés à part du plat").
  nombresSurs(db, 'waypoints', waypoints);
  nombresSurs(db, 'tracks', track);
  nombresSurs(db, 'elevation_samples', samples);
  nombresSurs(db, 'climbs', climbs);
  nombresSurs(db, 'descents', descents);
  nombresSurs(db, 'km_analysis', kmAnalysis);
  kmAnalysis = kmDepuisEchantillons(stage.id, samples, kmAnalysis);
  const fauxPlats = detectFauxPlats(kmAnalysis, samples);
  const edition = stage.edition_id
    ? db.prepare('SELECT * FROM editions WHERE id = ?').get(stage.edition_id)
    : null;
  nombresSurs(db, 'editions', edition);
  // Réserves de confiance (backlog #10, section A/D) : rattachées à un couple
  // (année, numéro d'étape) dans historic_routes.json, pas à l'id de base — se
  // résout donc via l'édition importée, pas via une colonne dédiée sur `stages`.
  // occurrenceIndex/occurrenceCount (voir stageCurationKey(), pipeline/wikipedia.js)
  // : `stage_order` seul ne distingue pas deux étapes d'une même édition qui
  // partagent le même numéro officiel (étape scindée en deux journées, ex.
  // 1934 étape 21) — reconstitués ici depuis l'ordre d'insertion (`id`) des
  // lignes `stages` partageant ce (edition_id, stage_order), le même ordre que
  // celui utilisé à l'import (pipeline/importer.js) pour calculer ces mêmes
  // valeurs, donc cohérent avec la clé choisie par reconstructionWaypoints().
  let confidence = [];
  if (edition && edition.year && !EF.etapePersonnelle(stage.source)) {
    // Une étape personnelle au même numéro ne scinde pas la vraie (#1166).
    const siblingStages = db
      .prepare('SELECT id, source FROM stages WHERE edition_id = ? AND stage_order = ? ORDER BY id')
      .all(stage.edition_id, stage.stage_order)
      .filter((s) => !EF.etapePersonnelle(s.source));
    const occurrenceIndex = Math.max(0, siblingStages.findIndex((s) => s.id === stage.id));
    const occurrenceCount = siblingStages.length || 1;
    // Journal de curation : sans renvoi interne à l'affichage (#1116).
    confidence = stageConfidence(edition.year, stage.stage_order, edition.category, occurrenceIndex, occurrenceCount)
      .map((c) => ({ ...c, claim: noteVerificationPublique(c.claim), ...(c.detail ? { detail: noteVerificationPublique(c.detail) } : {}) }));
  }
  // Indice de pénibilité cumulée (backlog issue #10, section C) : dérivé à la
  // lecture comme fauxPlats ci-dessus, pas persisté (bon marché à recalculer,
  // dépend de l'état d'autres étapes de l'édition qui peut changer).
  const mountainStreak = stage.state === 'done'
    ? consecutiveMountainDays(db, stage.edition_id, stage.stage_order)
    : 0;
  // Départ ou arrivée loin de sa position vérifiée (issue #977) : dit sur la
  // fiche. Éditions du Tour seulement ; dérivé à la lecture, pas persisté.
  // Un tracé qui suit la transcription part d'où la course est partie (#984).
  const extremites = edition && !edition.is_custom && samples.length && !(track && track.router === ROUTEUR)
    ? extremitesMalPlacees(decrire(edition, stage, waypoints), samples[0], samples[samples.length - 1])
    : [];
  // Victoire retirée depuis (Wikidata, #986) : dite sur la fiche comme sur la
  // page de l'édition. Dérivée à la lecture.
  const retiree = victoireRetiree(edition, stage.stage_order, stage.source ? (JSON.parse(stage.source) || {}).vainqueur : null);
  const pain = painIndex({ totalAscentM: stage.total_ascent_m, climbs, mountainStreak });
  return {
    stage: {
      ...etapeAffichee(stage),
      checks: (track && track.router === 'trace' ? checksDeTrace : (c) => c)(
        assainirChecks(stage.checks ? JSON.parse(stage.checks) : null)),
      progress: stage.progress ? JSON.parse(stage.progress) : null,
      source: stage.source ? JSON.parse(stage.source) : null,
    },
    edition: editionPublique(edition),
    waypoints: waypoints.map((w) => ({
      ...w,
      // Nom en français à montrer ; `label`, lui, sert au géocodage.
      ...(deWikipedia(stage.source) && nomLieu(w.label) !== w.label ? { label_affiche: nomLieu(w.label) } : {}),
      geocode: w.geocode ? JSON.parse(w.geocode) : null,
      bonus_sec: w.bonus_sec ? JSON.parse(w.bonus_sec) : null,
    })),
    track: track
      ? { ...track, geojson: JSON.parse(track.geojson), approx_segments: track.approx_segments ? JSON.parse(track.approx_segments) : [], surfaces: parseSurfaces(track.surfaces), communes: parseCommunes(track.communes) }
      : null,
    samples,
    climbs: climbs.map((c) => ({ ...c, km_blocks: c.km_blocks ? JSON.parse(c.km_blocks) : [] })),
    descents: descents.map((d) => ({ ...d, km_blocks: d.km_blocks ? JSON.parse(d.km_blocks) : [] })),
    kmAnalysis,
    fauxPlats,
    confidence,
    ...(retiree ? { victoire_retiree: retiree } : {}),
    extremites,
    pain,
  };
}

module.exports = { generateStage, refusRemplacementTrace, loadStageFull, nombresSurs, aliasSurs, setProgress, geocodeOptsFor, resetInterruptedGenerations, parseSurfaces, parseCommunes };
