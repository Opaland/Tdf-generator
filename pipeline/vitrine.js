'use strict';
// Vitrine du site public (issue #699) : l'étape mise en avant sur l'accueil
// doit arriver au lieu nommé. « Cahors → Hautacam » (1994) finissait à
// 296 m près de Tarbes, sans la montée finale, avec des contrôles au vert —
// la première fiche ouverte par un visiteur.
const { haversine } = require('./geo');

/** Distance maximale entre la fin du tracé et le lieu d'arrivée placé. */
const ARRIVEE_MAX_M = 500;

/** Vrai si la fin du tracé routé est à moins de ARRIVEE_MAX_M de l'arrivée. */
function arriveeAuLieu(full) {
  const coords = full && full.track && full.track.geojson && full.track.geojson.geometry && full.track.geojson.geometry.coordinates;
  // Lieu d'arrivée : le waypoint « finish », sinon le dernier placé (une
  // arrivée au sommet est un « col » en dernière position).
  // Une arrivée « finish » non placée n'est jamais remplacée par le départ
  // (relecture adverse).
  const wps = full ? full.waypoints || [] : [];
  const place = (w) => w && Number.isFinite(w.lat) && Number.isFinite(w.lon);
  const finish = wps.filter((w) => w.kind === 'finish').pop();
  const dernier = wps[wps.length - 1];
  const fin = finish ? (place(finish) ? finish : null) : (dernier && dernier.kind === 'col' && place(dernier) ? dernier : null);
  if (!Array.isArray(coords) || !coords.length || !fin) return false;
  const [lon, lat] = coords[coords.length - 1];
  return haversine({ lat, lon }, fin) <= ARRIVEE_MAX_M;
}

/** Étape vedette : la première au nom préféré qui arrive au lieu, sinon la
 * première qui y arrive, sinon aucune (pas de vitrine plutôt qu'une fausse). */
function choisirVitrine(fulls, prefere = null) {
  const fiables = (fulls || []).filter((f) => f && f.stage && arriveeAuLieu(f));
  return (prefere && fiables.find((f) => prefere.test(f.stage.name || ''))) || fiables[0] || null;
}

module.exports = { ARRIVEE_MAX_M, arriveeAuLieu, choisirVitrine };
