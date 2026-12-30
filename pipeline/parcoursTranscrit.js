'use strict';
// Le parcours transcrit, quand il est tracé, remplace le routage départ →
// arrivée d'une étape du Tour (issue #984, suite de la story 39.6).
//
// Les tracés (pipeline/data/traces/, epic 49) relient les villages imprimés
// sur le profil officiel. Sans eux, la fiche de 1952/9 fait 32 km pour 238.
// Ce module ne fait aucun appel réseau : il rend ce que routeStage()
// (pipeline/routing.js) rendrait, à partir du tracé déjà calculé.

const { haversine } = require('./geo');
const T = require('./traces');
const { printedAltitude } = require('./editionPages');

/** Un bout du tracé plus loin que cela du point de l'étape : quelqu'un a
 * changé ce point (éditeur, curation), ou ce n'est pas la même étape. */
const ECART_BOUT_KM = 10;
/** Valeur de tracks.router : la ligne vient des tracés, pas d'un routage. */
const ROUTEUR = 'itineraire';

const NOM_COL = { col: 1, 'côte': 1 };

const parAnnee = new Map();
/** Tracés servis de l'année et sa transcription (données du dépôt, lues une
 * fois par processus). */
function charger(annee) {
  if (!parAnnee.has(annee)) {
    const t = T.tracesEdition(annee);
    const it = t && require('./data/stage_itineraries.json').editions[String(annee)];
    parAnnee.set(annee, t ? { etapes: t.etapes, stages: it.stages } : null);
  }
  return parAnnee.get(annee);
}

/** Tracé et transcription d'une étape de la base, ou null. */
function traceDe(db, stageId, lire = charger) {
  const k = require('../backend/routes/recits').itineraireDe(db, stageId);
  const an = k && lire(k.year);
  const trace = an && an.etapes[k.key];
  return trace ? { trace, etape: an.stages[k.key] } : null;
}

/** Part, avant le circuit final, qu'un tracé à circuit doit au moins relier
 * (la moitié, comme pour le contrôle des distances). */
const PART_AVANT_CIRCUIT = 0.5;

/** Le tracé part du premier lieu et finit au dernier : sinon il lui manque un
 * bout, le routage fait mieux. Avec un circuit final, il peut s'arrêter avant
 * son entrée (lieux non placés, dit par circuitNonTrace), pas avant la moitié. */
function complet({ trace, etape }) {
  const der = trace.lieux[trace.lieux.length - 1];
  if (trace.lieux[0] !== 0) return false;
  if (trace.circuit !== true) return der === etape.towns.length - 1;
  return etape.towns[der].km >= etape.circuit_km * PART_AVANT_CIRCUIT;
}

/** Une étape à deux points posés par l'import : la curation (vias) et les
 * points ajoutés ou changés dans l'éditeur priment sur la transcription. */
const sansPassage = (waypoints) => waypoints.length === 2 && !waypoints.some((w) => w.source === 'éditeur');

/** Au-delà de cet écart, le tracé s'arrête « avant » le circuit (#1017). */
const AVANT_CIRCUIT_KM = 2;

/** Circuit final que le tracé ne parcourt pas : { depuisKm, km } en km
 * imprimés, ou null. Le tracé s'arrête au dernier lieu relié : quand il est
 * loin de l'entrée du circuit (lieux non placés), `arret` le dit et les km
 * manquants partent de lui (#1166). */
function circuitNonTrace({ trace, etape }) {
  if (trace.circuit !== true) return null;
  const fin = etape.towns[etape.towns.length - 1].km;
  if (!(fin > etape.circuit_km)) return null;
  const der = etape.towns[trace.lieux[trace.lieux.length - 1]];
  const loin = etape.circuit_km - der.km >= AVANT_CIRCUIT_KM;
  return {
    depuisKm: etape.circuit_km,
    km: Math.round((fin - (loin ? der.km : etape.circuit_km)) * 10) / 10,
    ...(loin ? { arret: { lieu: der.label, km: der.km } } : {}),
  };
}

/**
 * Même forme que routeStage(). `waypointsOnTrack` porte les lieux transcrits
 * (cols et côtes compris, pour nommer les montées), pas les points de la base.
 */
function enRoute({ trace, etape }) {
  const points = T.decoderLigne(trace.ligne);
  const lieux = trace.lieux.map((r) => etape.towns[r]);
  // Distances relues sur la ligne simplifiée : lieux_km vient de la ligne
  // complète, un peu plus longue.
  const cum = T.cumuls(points);
  const along = trace.rangs.map((r) => cum[r]);
  const waypointsOnTrack = lieux.map((t, i) => ({
    label: t.label, lat: t.lat, lon: t.lon,
    kind: NOM_COL[t.kind] ? 'col' : i === 0 ? 'start' : i === lieux.length - 1 ? 'finish' : 'via',
    altitude_hint_m: printedAltitude(t.note),
    alongM: along[i], offTrackM: (trace.ecarts && trace.ecarts[i]) || 0, approximated: false,
  }));
  const legs = [];
  const approxSegments = [];
  for (let i = 1; i < lieux.length; i++) {
    const etat = parseInt(trace.etats[i - 1], 16) || 0;
    const [a, b] = [lieux[i - 1], lieux[i]];
    legs.push({ from: a.label, to: b.label, straightM: Math.round(haversine(a, b)), roadM: Math.round(along[i] - along[i - 1]), router: etat & T.VOITURE ? 'osrm' : 'brouter' });
    // Lieux non placés que ce tronçon enjambe : seul un col compte, la route
    // du routeur peut l'éviter.
    const saute = etape.towns.slice(trace.lieux[i - 1] + 1, trace.lieux[i]).filter((t) => NOM_COL[t.kind]).map((t) => t.label);
    const motifs = [
      etat & T.VOITURE ? 'routé en voiture, faute de route pour le vélo' : null,
      etat & T.DOUTEUX ? 'longueur loin du km imprimé' : null,
      saute.length ? `${saute.join(', ')} non placé${saute.length > 1 ? 's' : ''} sur la carte` : null,
    ].filter(Boolean);
    if (motifs.length) approxSegments.push({ fromM: along[i - 1], toM: along[i], reason: `${a.label} → ${b.label} : ${motifs.join(', ')}` });
  }
  return { points, distanceM: cum[cum.length - 1], waypointsOnTrack, approxSegments, legs, router: ROUTEUR, surfaceStretches: [], circuitNonTrace: circuitNonTrace({ trace, etape }) };
}

/**
 * Parcours transcrit à suivre pour cette étape, ou null (routage ordinaire).
 * `waypoints` : points de la base, une fois placés.
 */
function parcoursTranscrit(db, stageId, waypoints, lire) {
  if (!sansPassage(waypoints)) return null;
  const x = traceDe(db, stageId, lire);
  if (!x || !complet(x)) return null;
  const r = enRoute(x);
  const [d, f] = [r.waypointsOnTrack[0], r.waypointsOnTrack[r.waypointsOnTrack.length - 1]];
  // Seul un point placé par la curation (jamais géocodé) peut écarter le
  // tracé. Pas un géocodage (homonyme), ni la ville-étape vérifiée : la course
  // part parfois d'ailleurs (1951/5, « Paris », départ réel au Vésinet, 16 km).
  const loin = (w, p) => faitFoi(w) && haversine(w, p) / 1000 > ECART_BOUT_KM;
  return loin(waypoints[0], d) || loin(waypoints[1], f) ? null : r;
}

function faitFoi(w) {
  return w.lat != null && w.lon != null && !w.geocode;
}

/** Écart toléré entre un bout du profil en base et celui du tracé. */
const BOUT_PERIME_M = 1000;

/** La fiche suit un tracé qui a changé depuis (issue #728) : un de ses bouts
 * n'est plus celui du tracé publié. */
function tracePerime(db, id, r) {
  const bout = (ordre) => db.prepare(`SELECT lat, lon FROM elevation_samples WHERE stage_id = ? ORDER BY idx ${ordre} LIMIT 1`).get(id);
  return [[bout('ASC'), r.points[0]], [bout('DESC'), r.points[r.points.length - 1]]]
    .some(([enBase, trace]) => enBase && haversine(enBase, trace) > BOUT_PERIME_M);
}

/** Étapes faites, au tracé disponible, encore routées de bout en bout ou
 * restées sur un tracé périmé : [{ id, name, year }]. */
function etapesARetracer(db, lire) {
  const points = db.prepare('SELECT lat, lon, geocode, source FROM waypoints WHERE stage_id = ? ORDER BY idx');
  return db.prepare(`SELECT s.id, s.name, e.year, t.router FROM stages s JOIN editions e ON e.id = s.edition_id JOIN tracks t ON t.stage_id = s.id
    WHERE s.state = 'done' AND e.is_custom = 0 ORDER BY s.id`).all()
    .filter((s) => {
      const r = parcoursTranscrit(db, s.id, points.all(s.id), lire);
      return r && (s.router !== ROUTEUR || tracePerime(db, s.id, r));
    })
    .map(({ id, name, year }) => ({ id, name, year }));
}

module.exports = { parcoursTranscrit, etapesARetracer, enRoute, complet, ROUTEUR };
