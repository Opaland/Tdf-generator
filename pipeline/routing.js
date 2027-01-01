'use strict';
// Routage : BRouter public (brouter.de, profil vélo), leg par leg (chaque
// paire de waypoints est mise en cache indépendamment). Si un col est
// contourné (tracé à plus de 500 m du sommet), on route jusqu'au pied puis on
// interpole pied→sommet, et le segment est marqué « approximé ».
//
// Migration OSRM → BRouter (31/08/2026, issue #169) : router.project-osrm.org
// (serveur public) ignore intégralement le profil de routage demandé — vérifié
// en direct, `driving`/`cycling`/un nom bidon donnent un résultat identique au
// mètre près — et sert donc toujours un itinéraire voiture, y compris pour un
// usage cycliste (signalement utilisateur : le tracé « suit l'autoroute »,
// exemple vérifié Tour 1992 étape 10, Luxembourg City → Strasbourg, 255,4 km
// générés pour 217 km officiels via OSRM contre 209,7 km via BRouter — bien
// plus proche du réel). BRouter reste un service public tiers, sans politique
// de débit publiée (vérifié le 31/08/2026, aucune limite documentée sur
// brouter.de ni son dépôt GitHub) : `minDelayMs` appliqué par simple
// courtoisie, même esprit que le délai déjà imposé à OSRM ci-dessous. OSRM
// reste en repli si BRouter échoue (même mécanisme que le repli Nominatim de
// pipeline/geocode.js) — profil voiture en dernier recours plutôt qu'un échec
// total.

const { httpJson, isOffline } = require('./http');
const { cached } = require('./cache');
const { haversine, lerpPoint } = require('./geo');
const { simRouteLeg } = require('./simulator');
const { brouterSurfaceStretches } = require('./surface');

const OSRM_BASE = process.env.ETAPEFORGE_OSRM || 'https://router.project-osrm.org';
const BROUTER_BASE = process.env.ETAPEFORGE_BROUTER || 'https://brouter.de/brouter';
// "fastbike" (vélo route rapide) plutôt que "fastbike-lowtraffic" : ce dépôt
// reconstruit le tracé RÉEL d'une course professionnelle (souvent sur de
// grands axes fermés à la circulation le jour J), pas un itinéraire de
// loisir qui éviterait ces mêmes routes par préférence anti-trafic —
// vérifié sur la liste des profils disponibles (brouter.de/brouter/profiles2/,
// 31/08/2026).
const BROUTER_PROFILE = process.env.ETAPEFORGE_BROUTER_PROFILE || 'fastbike';
// Profils autorisés par étape curée (`routing_profile`, Epic 9, issue #243) :
// « shortest » fait entrer dans la tolérance des étapes anciennes ou
// urbaines où « fastbike » contourne trop (mesuré, voir historic_routes.json).
const ALLOWED_PROFILES = ['fastbike', 'shortest'];
const COL_TOLERANCE_M = 500;

function r5(x) {
  return Math.round(x * 1e5) / 1e5;
}

/** Refus passager du serveur public sous charge, rendu en 400 (issue #895). */
const brouterSurcharge = (status, corps) => status === 400 && /thread-priority-watchdog/.test(corps);

/** Attentes sur un 403 ou un 429 (#1197), 50 s au total pour un tronçon. Avec
 * les autres tronçons, cela dépasse ce qu'un appel du navigateur accorde : une
 * route synchrone passe une `echeance` à routeStage (#1204). Tableau
 * modifiable par les tests. */
const ATTENTES_REFUS_MS = [5000, 15000, 30000];
/** Après un refus qui a survécu aux attentes, la génération n'attend plus
 * pendant ce délai : un essai par tronçon, puis la voiture. Sans cela, une
 * passe de milliers de tronçons dépasserait le délai du job (pages.yml). */
const PAUSE_REFUS = { ms: 5 * 60000 }; // modifiable par les tests
let refusDepuis = -Infinity;
const oublierRefus = () => { refusDepuis = -Infinity; };

/** Motifs de refus qui tiennent à la carte (lieu hors du réseau, île sans
 * accès) ; tout autre 400 est une panne. */
const MOTIF_REFUS = /island|not mapped|no track found|position not/i;
const refusDeCarte = (err) => {
  const m = /HTTP 400 sur \S+ — (.*)$/s.exec(err.message || '');
  return !!m && MOTIF_REFUS.test(m[1]);
};

/** Route un leg a→b via BRouter (profil vélo). Lève en cas d'échec — le repli OSRM est géré par routeLeg(). */
async function routeLegBrouter(a, b, profile = BROUTER_PROFILE, attentes = ATTENTES_REFUS_MS, surReponse = () => {}, echeance = null) {
  const req = { a: { lat: r5(a.lat), lon: r5(a.lon) }, b: { lat: r5(b.lat), lon: r5(b.lon) }, profile };
  const { value } = await cached('api', 'brouter', req, async () => {
    const lonlats = `${r5(a.lon)},${r5(a.lat)}|${r5(b.lon)},${r5(b.lat)}`;
    const url = `${BROUTER_BASE}?lonlats=${lonlats}&profile=${profile}&format=geojson`;
    const json = await httpJson(url, { minDelayMs: 1000, retryIf: brouterSurcharge, attentesRefus: attentes, echeance }); // courtoisie serveur public, sans politique de débit publiée
    const feature = json.features && json.features[0];
    if (!feature || feature.geometry?.type !== 'LineString' || !feature.geometry.coordinates?.length) {
      throw new Error(`BRouter sans itinéraire entre ${req.a.lat},${req.a.lon} et ${req.b.lat},${req.b.lon}`);
    }
    // BRouter renvoie track-length sous forme de CHAÎNE (ex. "2477", pas 2477)
    // — vérifié en direct (issue #169) — Number.isFinite() ne coerce pas les
    // chaînes (contrairement à isFinite() global) et rejetterait donc chaque
    // réponse réelle, faisant retomber silencieusement sur OSRM à chaque
    // appel (trouvé par relecture adverse avant tout commit).
    const distanceM = Number(feature.properties?.['track-length']);
    if (!Number.isFinite(distanceM)) {
      throw new Error(`BRouter : track-length absente ou invalide entre ${req.a.lat},${req.a.lon} et ${req.b.lat},${req.b.lon}`);
    }
    // Coordonnées BRouter en 3D [lon, lat, ele] — seules lon/lat retenues :
    // pipeline/elevation.js reste l'unique source d'altitude du pipeline
    // (décision volontaire, voir issue #169 — dupliquer/mélanger deux
    // sources d'altitude sans arbitrage explicite serait un chantier séparé,
    // plus risqué qu'une simple migration de routage).
    const points = feature.geometry.coordinates.map(([lon, lat]) => ({ lat, lon }));
    // Revêtement par tronçon (tags OSM surface=*), déjà présent dans la
    // réponse — voir pipeline/surface.js. Un leg relu depuis un cache plus
    // ancien n'a pas ce champ : traité comme « inconnu » en aval, jamais
    // comme revêtu.
    const surfaces = brouterSurfaceStretches(feature.properties?.messages);
    surReponse(); // BRouter a vraiment répondu (un tronçon en cache ne passe pas ici)
    return { points, distanceM, router: 'brouter', surfaces };
  });
  return {
    ...value,
    // BRouter ne renvoie pas de distance de "snap" explicite (contrairement
    // à OSRM json.waypoints[].distance) — recalculée directement à partir
    // du premier/dernier point réellement retourné, même usage en aval
    // (détection de col contourné, routeStage() plus bas).
    snapStartM: haversine(a, value.points[0]),
    snapEndM: haversine(b, value.points[value.points.length - 1]),
  };
}

/** Route un leg a→b via OSRM (profil voiture — repli seulement, voir routeLeg()). */
async function routeLegOsrm(a, b) {
  const req = { a: { lat: r5(a.lat), lon: r5(a.lon) }, b: { lat: r5(b.lat), lon: r5(b.lon) } };
  const { value } = await cached('api', 'osrm', req, async () => {
    const coords = `${r5(a.lon)},${r5(a.lat)};${r5(b.lon)},${r5(b.lat)}`;
    const url = `${OSRM_BASE}/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=false`;
    const json = await httpJson(url, { minDelayMs: 700 }); // courtoisie serveur public
    if (json.code !== 'Ok' || !json.routes || !json.routes.length) {
      throw new Error(`OSRM sans itinéraire (${json.code}) entre ${req.a.lat},${req.a.lon} et ${req.b.lat},${req.b.lon}`);
    }
    const route = json.routes[0];
    const points = route.geometry.coordinates.map(([lon, lat]) => ({ lat, lon }));
    return {
      points,
      distanceM: route.distance,
      snapStartM: json.waypoints?.[0]?.distance ?? 0,
      snapEndM: json.waypoints?.[1]?.distance ?? 0,
      router: 'osrm',
    };
  });
  return value;
}

/** Route un leg a→b. Retourne { points, distanceM, snapStartM, snapEndM, router }.
 * Un 403 ou un 429 de BRouter est attendu puis réessayé (#1197).
 * Génération (défaut) : s'il persiste, repli voiture, signalé sur la fiche.
 * `repli: 'carte'` (contrôle écrit dans pipeline/data) : la voiture seulement
 * si la carte refuse la demande ; refus persistant ou panne lèvent
 * (`refusPersistant`, `sansRepli`), et un échec d'OSRM porte `garderControle`. */
async function routeLeg(a, b, { profile, repli, echeance } = {}) {
  if (isOffline()) {
    const req = { a: { lat: r5(a.lat), lon: r5(a.lon) }, b: { lat: r5(b.lat), lon: r5(b.lon) } };
    const { value } = await cached('api', 'simulateur-route', req, async () => {
      const leg = simRouteLeg(a, b);
      return { ...leg, snapStartM: 0, snapEndM: 0, router: 'simulateur' };
    });
    return value;
  }
  const strict = repli === 'carte';
  const enPause = !strict && Date.now() - refusDepuis < PAUSE_REFUS.ms;
  try {
    return await routeLegBrouter(a, b, profile || BROUTER_PROFILE, enPause ? [] : ATTENTES_REFUS_MS, oublierRefus, echeance);
  } catch (err) {
    // À l'échéance : ni voiture, ni pause de la génération.
    if (err.horsDelai) throw err;
    if (strict && !refusDeCarte(err)) throw err.refusPersistant ? err : Object.assign(err, { sansRepli: true });
    if (err.refusPersistant && !enPause) refusDepuis = Date.now();
    // Repli OSRM (profil voiture, moins fidèle qu'un vrai tracé vélo mais
    // mieux qu'un échec total) — même esprit que le repli Nominatim de
    // pipeline/geocode.js quand Géoplateforme échoue. L'erreur BRouter est
    // volontairement absorbée ici (pas remontée) : le repli est censé être
    // transparent tant qu'il réussit, seul un double échec (BRouter ET OSRM)
    // doit faire échouer routeLeg() — l'erreur de ce second échec sera alors
    // la bonne. `console.warn` reste le seul signal opérationnel qu'un leg a
    // basculé sur le profil voiture (GET /api/diagnostic ne sonde qu'un
    // aller-retour trivial, pas chaque leg réellement routé) — trouvaille de
    // relecture adverse : un bug de parsing BRouter non détecté ferait
    // retomber toute génération sur OSRM sans qu'aucun signal ne le montre.
    console.warn(`[routing] BRouter a échoué, repli OSRM (profil voiture) : ${err.message}`);
    try {
      return await routeLegOsrm(a, b);
    } catch (errOsrm) {
      // Contrôle : un OSRM muet n'efface pas la mesure précédente. S'il a
      // fait passer hors ligne, la suite serait simulée : on s'arrête.
      if (strict) errOsrm[errOsrm.becameOffline ? 'sansRepli' : 'garderControle'] = true;
      throw errOsrm;
    }
  }
}

/** Interpolation pied→sommet (route inexistante ou col contourné) : ligne droite échantillonnée. */
function interpolateSegment(from, to) {
  const d = haversine(from, to);
  const n = Math.max(1, Math.round(d / 100));
  const pts = [];
  for (let i = 1; i <= n; i++) pts.push(lerpPoint(from, to, i / n));
  return { points: pts, distanceM: d };
}

/**
 * Route une étape en chaînant les waypoints [{lat, lon, label, kind}].
 * Retourne {
 *   points: [{lat,lon}], distanceM,
 *   waypointsOnTrack: [{...wp, alongM, offTrackM, approximated}],
 *   approxSegments: [{fromM, toM, reason}], router
 * }
 */
async function routeStage(waypoints, { onProgress, profile, echeance } = {}) {
  if (profile != null && !ALLOWED_PROFILES.includes(profile)) {
    throw new Error(`Profil de routage inconnu : ${profile} (autorisés : ${ALLOWED_PROFILES.join(', ')})`);
  }
  if (waypoints.length < 2) throw new Error('Il faut au moins deux waypoints (départ et arrivée).');
  const allPoints = [];
  const approxSegments = [];
  const wpOnTrack = [];
  const legs = []; // diagnostic : distance routée vs vol d'oiseau par leg, et routeur par leg
  const surfaceStretches = []; // [{fromM, toM, cls, surface}] depuis le départ, legs BRouter seulement
  let cum = 0;

  const pushPoints = (pts) => {
    for (const p of pts) {
      const last = allPoints[allPoints.length - 1];
      if (last && Math.abs(last.lat - p.lat) < 1e-7 && Math.abs(last.lon - p.lon) < 1e-7) continue;
      if (last) cum += haversine(last, p);
      allPoints.push(p);
    }
  };

  pushPoints([{ lat: waypoints[0].lat, lon: waypoints[0].lon }]);
  wpOnTrack.push({ ...waypoints[0], alongM: 0, offTrackM: 0, approximated: false });

  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    if (onProgress) {
      onProgress({
        step: 'routage',
        detail: `Leg ${i + 1}/${waypoints.length - 1} : ${a.label || 'wp'} → ${b.label || 'wp'}`,
        percent: Math.round((i / (waypoints.length - 1)) * 100),
      });
    }
    if (echeance && Date.now() >= echeance) throw Object.assign(new Error('délai accordé au routage dépassé'), { horsDelai: true });
    const leg = await routeLeg(a, b, { profile, echeance });
    legs.push({
      from: a.label || `wp${i}`,
      to: b.label || `wp${i + 1}`,
      straightM: Math.round(haversine(a, b)),
      roadM: Math.round(leg.distanceM),
      router: leg.router,
    });

    const isColB = b.kind === 'col' || b.kind === 'peak';
    const legEnd = leg.points[leg.points.length - 1];
    const endGap = haversine(legEnd, b);

    // Si le départ du leg est loin du waypoint précédent qui était un col :
    // le col a été atteint par interpolation, on redescend du sommet vers la route.
    const legStart = leg.points[0];
    const startGap = haversine(legStart, a);
    const isColA = a.kind === 'col' || a.kind === 'peak';
    if (startGap > COL_TOLERANCE_M && isColA) {
      const seg = interpolateSegment({ lat: a.lat, lon: a.lon }, legStart);
      const fromM = cum;
      pushPoints(seg.points);
      approxSegments.push({ fromM, toM: cum, reason: `descente interpolée depuis ${a.label || 'col'}` });
    }

    const legStartM = cum;
    pushPoints(leg.points);
    // Tronçons de surface du leg replacés sur la distance cumulée de l'étape.
    // La longueur BRouter et la somme haversine des points diffèrent de
    // quelques mètres : mise à l'échelle sur la longueur réellement ajoutée,
    // pour qu'un tronçon ne déborde jamais sur le leg suivant.
    if (Array.isArray(leg.surfaces) && leg.surfaces.length) {
      const legLen = leg.surfaces[leg.surfaces.length - 1].toM;
      const k = legLen > 0 ? (cum - legStartM) / legLen : 0;
      for (const st of leg.surfaces) {
        surfaceStretches.push({ ...st, fromM: legStartM + st.fromM * k, toM: legStartM + st.toM * k });
      }
    }

    if (endGap > COL_TOLERANCE_M && isColB) {
      // Col contourné : la route s'arrête au pied → interpolation pied→sommet.
      const fromM = cum;
      const seg = interpolateSegment(legEnd, { lat: b.lat, lon: b.lon });
      pushPoints(seg.points);
      approxSegments.push({ fromM, toM: cum, reason: `montée interpolée vers ${b.label || 'col'} (col contourné par la route)` });
      wpOnTrack.push({ ...b, alongM: cum, offTrackM: 0, approximated: true });
    } else {
      wpOnTrack.push({ ...b, alongM: cum, offTrackM: Math.round(endGap), approximated: false });
    }
  }

  // Un seul champ `router` par étape, dérivé du routeur réellement utilisé sur
  // CHAQUE leg (pas seulement le premier, voir le bug ci-dessous) : avant ce
  // correctif, un leg qui basculait sur OSRM après un échec BRouter isolé
  // restait invisible dès que ce n'était pas le premier leg de l'étape — le
  // seul signal était un `console.warn` (routeLeg() ci-dessus), jamais
  // persisté ni affiché. `routers.size > 1` expose ce repli partiel comme
  // 'mixed' plutôt que de masquer l'étape entière sous le routeur du premier
  // leg (voir le nouveau check dédié, pipeline/checks.js).
  const routers = new Set(legs.map((l) => l.router).filter(Boolean));
  const router = routers.size === 1 ? [...routers][0] : routers.size > 1 ? 'mixed' : 'osrm';
  return { points: allPoints, distanceM: cum, waypointsOnTrack: wpOnTrack, approxSegments, legs, router, surfaceStretches };
}

module.exports = { brouterSurcharge, routeStage, routeLeg, routeLegOsrm, COL_TOLERANCE_M, OSRM_BASE, BROUTER_BASE, BROUTER_PROFILE, ALLOWED_PROFILES, ATTENTES_REFUS_MS, MOTIF_REFUS, PAUSE_REFUS, oublierRefus };
