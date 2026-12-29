'use strict';
const { inLatLonBounds } = require('../pipeline/geo');
// Helpers partagés par les routes de l'API (extraits de backend/server.js,
// Epic 27.2). CLAUDE.md règle 5 : un helper transverse se relit à chaque
// nouvel appelant ; règle 8 : toute route qui écrit en base valide le type
// de chaque champ avant l'écriture SQL.

const wrap = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((err) => {
    if (err.status) return res.status(err.status).json({ error: err.message }); // rejet de validation attendu, pas de log
    console.error(err);
    res.status(500).json({ error: String(err.message || err) });
  });

// Validation d'entrée minimale : SQLite (better-sqlite3) n'accepte comme
// paramètre lié qu'un nombre, une chaîne, un bigint, un buffer ou null — un
// objet/tableau/booléen envoyé par erreur (ou par un client hostile) fait
// planter .run() avec une exception non gérée (500 + fuite de stack trace).
function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}
/** Identifiant d'URL (`/api/stages/:id`…) : entier strictement positif,
 * sinon 404 — jamais `parseInt`, qui lit « 66;drop table » ou « 1e3 » comme
 * 66 et 1 : `DELETE /api/stages/66%3Bdrop%20table` supprimait l'étape 66
 * (revue globale du 26/12/2026, issue #949 ; première garde : issue #837). */
const ID_URL_RE = /^[1-9]\d{0,15}$/;
function idUrl(raw, message = 'introuvable') {
  if (typeof raw !== 'string' || !ID_URL_RE.test(raw)) throw httpError(404, message);
  return Number(raw);
}
// maxLen (facultatif) : un nom de 200 000 caractères passait, et élargissait
// le tableau de l'éditeur mobile à plus de 2 millions de pixels (revue
// globale du 19/10/2026).
function checkLength(v, field, maxLen) {
  if (maxLen != null && v.length > maxLen) throw httpError(400, `${field} : ${maxLen} caractères au plus`);
  return v;
}
function requireString(v, field, maxLen) {
  if (typeof v !== 'string' || !v.trim()) throw httpError(400, `${field} doit être une chaîne non vide`);
  return checkLength(v, field, maxLen);
}
function optionalString(v, field, maxLen) {
  if (v == null) return null;
  if (typeof v !== 'string') throw httpError(400, `${field} doit être une chaîne (ou absent)`);
  return checkLength(v, field, maxLen);
}
/** Réglage ou nom facultatif d'un connecteur (Strava, Suunto) : un champ vide
 * vaut absent, et la longueur est bornée (issue #837 : seul le plafond global
 * de 20 Mo du corps limitait ces champs, stockés tels quels dans la base).
 * Sans ce refus, setSetting() enregistrait un objet envoyé par erreur sous la
 * chaîne « [object Object] », avec un 200 : la panne n'apparaissait qu'à la
 * connexion. L'erreur porte `status` 400, rendu par le middleware d'erreur
 * global en route synchrone. */
function champReglage(v, field, maxLen = 500) {
  return v === '' ? null : optionalString(v, field, maxLen);
}
/** Paramètre de requête (?name=…) : `?name=a&name=b` en fait un tableau, que
 * le bind SQL refusait en 500 (« Too many parameter values »). */
function queryString(v, field, maxLen) {
  if (v == null || v === '') return null;
  if (typeof v !== 'string') throw httpError(400, `${field} : une seule valeur texte attendue`);
  return checkLength(v, field, maxLen);
}
/** Jour calendaire AAAA-MM-JJ réel (aller-retour exact), ou null si vide. */
function optionalIsoDay(v, field) {
  if (v == null || v === '') return null;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw httpError(400, `${field} : date AAAA-MM-JJ attendue`);
  const t = Date.parse(`${v}T00:00:00Z`);
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== v) throw httpError(400, `${field} : date inexistante (${v})`);
  return v;
}
function optionalNumber(v, field) {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : NaN;
  if (!Number.isFinite(n)) throw httpError(400, `${field} doit être un nombre (ou absent)`);
  return n;
}
// lat/optionalNumber(lon) sont validés indépendamment ci-dessus (chacun
// accepte null séparément) — un waypoint avec lat défini et lon absent (ou
// l'inverse) passait donc la validation et finissait en base ainsi.
// frontend/editor.js:85 fait `wp.lon.toFixed(4)` dès que `wp.lat != null`,
// sans re-vérifier lon : une paire dépareillée y lève une TypeError qui
// casse tout le rendu de la liste de waypoints (trouvaille de sprint dédié).
// Bornes : un waypoint {lat: 999, lon: -500} passait, et sa génération
// saturait la mémoire jusqu'à l'arrêt du process ; une longitude de 359,6
// (clic sur une copie du monde dans la carte de l'éditeur) donnait une étape
// de 29 000 km (revue globale du 19/10/2026).
function assertLatLonPaired(waypoints, prefix) {
  waypoints.forEach((w, i) => {
    if ((w.lat == null) !== (w.lon == null)) {
      throw httpError(400, `${prefix}[${i}] : lat et lon doivent être fournis ensemble ou absents tous les deux`);
    }
    if (w.lat != null && !inLatLonBounds(w.lat, w.lon)) {
      throw httpError(400, `${prefix}[${i}] : lat doit être entre -90 et 90, lon entre -180 et 180`);
    }
  });
}

// Bornes des champs texte (revue globale du 19/10/2026) et valeurs de kind
// admises par le schéma (backend/db.js : start | via | col | sprint | finish).
// Partagées par routes/stages.js et l'import de sauvegarde (routes/admin.js).
const FIELD_MAX = { name: 200, status: 200, stage_type: 40, label: 200, source: 60, hint: 60 };
const WAYPOINT_KINDS = new Set(['start', 'via', 'col', 'sprint', 'finish']);
// États d'une étape (backend/db.js : draft | generating | done | error), seuls
// admis à l'import de sauvegarde (issue #486 : un state forgé finissait dans
// le HTML du badge).
const STAGE_STATES = new Set(['draft', 'generating', 'done', 'error']);

/** Texte ramené à `max` unités UTF-16 (la mesure de checkLength) sans couper
 * un caractère en deux (emoji). Non-chaîne : rendue telle quelle. */
function truncateText(v, max) {
  if (typeof v !== 'string' || v.length <= max) return v;
  let out = '';
  for (const ch of v) {
    if (out.length + ch.length > max) break;
    out += ch;
  }
  return out;
}

/** Rang numérique d'une catégorie de côte (plus haut = plus dur) — pour comparer
 * des étapes entre elles, pas pour un affichage (voir climbs.js pour le libellé).
 * Partagé par routes/stages.js (étapes similaires) et routes/traces.js (bilan). */
const { CATEGORY_RANK: CLIMB_CATEGORY_RANK } = require('../pipeline/climbs');

module.exports = { truncateText, FIELD_MAX, WAYPOINT_KINDS, STAGE_STATES, CLIMB_CATEGORY_RANK, wrap, httpError, idUrl, ID_URL_RE, requireString, optionalString, champReglage, optionalNumber, queryString, optionalIsoDay, assertLatLonPaired };
