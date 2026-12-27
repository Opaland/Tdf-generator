'use strict';
// Tracés routés des étapes transcrites (Epic 49, issue #957).
//
// La transcription (pipeline/data/stage_itineraries.json) donne les lieux
// d'une étape ; scripts/tracer-itineraires.js les relie par la route
// (BRouter, routes d'aujourd'hui) et écrit ici, une édition par fichier
// (pipeline/data/traces/<année>.json), ce qu'il faut pour dessiner la
// route, son relief et en tirer un GPX. Ce module ne fait aucun appel
// réseau : il calcule, encode, relit et vérifie.
//
// Un tracé porte l'empreinte des points qu'il relie : dès que la
// transcription change, l'empreinte ne correspond plus et le tracé n'est
// plus servi (tracesEdition) — une carte en lignes droites vaut mieux
// qu'une route périmée.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { haversine } = require('./geo');

const DIR = path.join(__dirname, 'data', 'traces');
const ITIN_FILE = path.join(__dirname, 'data', 'stage_itineraries.json');
/** Version du format et de la méthode : entre dans l'empreinte, pour qu'un
 * changement de méthode périme tous les tracés d'un coup. */
const VERSION = 1;
// Méthode de tracé : entre dans l'empreinte (pas dans la clé du cache des
// routes). 2 : second avis au profil voiture (story 49.5) — un tracé de la
// méthode 1 n'est plus servi tant qu'il n'est pas recalculé.
const METHODE = 2;
const PROFIL = 'fastbike';
/** Écart maximal (m) entre la ligne simplifiée et la route reçue. */
const TOLERANCE_M = 12;
/** Au-delà (m), un lieu est dit non atteint par le tracé. */
const ECART_LIEU_M = 150;
/** Pas (m) de la série d'altitudes le long du tracé. */
const PAS_ALT_M = 200;

// États d'un tronçon (entre deux lieux routés voisins), additionnables.
const SAUTE = 1; // un lieu non placé est sauté : la route entre les deux est celle du routeur
const VOITURE = 2; // BRouter a refusé, routé par OSRM (profil voiture, sans altitude)
const DOUTEUX = 4; // la distance routée contredit le km imprimé (isSuspectLeg)
const AUTO = 8; // profil voiture de BRouter, plus proche du km imprimé que le profil vélo (story 49.5)
const PROFIL_AUTO = 'car-vario';

const r5 = (x) => Math.round(x * 1e5) / 1e5;

/**
 * Lieux à relier pour une étape transcrite : les mêmes que le contrôle de
 * distance (buildItinerary de pipeline/placeSearch.js, test d'égalité sur
 * les données réelles), circuit final exclu (scripts/check-itineraries.js,
 * measuredTowns) — les tours d'un circuit ne se routent pas d'un point au
 * suivant. Chaque lieu garde son rang `i` dans `towns`, et `saute` dit
 * qu'un lieu non placé le sépare du précédent.
 */
function pointsATracer(st) {
  const towns = st.towns || [];
  const fin = Number.isFinite(st.circuit_km);
  const out = [];
  let coupe = false;
  for (let i = 0; i < towns.length; i++) {
    const t = towns[i];
    if (fin && !(t.km <= st.circuit_km)) continue;
    if ((t.geocodeAs && t.kind !== 'ville') || !Number.isFinite(t.lat) || !Number.isFinite(t.lon)) { coupe = true; continue; }
    out.push({ i, label: t.label, km: t.km, lat: t.lat, lon: t.lon, saute: out.length > 0 && coupe });
    coupe = false;
  }
  return out;
}

/** Vrai si le circuit final de l'étape écarte au moins un lieu du tracé. */
function circuitCoupe(st) {
  return Number.isFinite(st.circuit_km) && (st.towns || []).some((t) => !(t.km <= st.circuit_km));
}

/** Clé de la route demandée : positions au 1e-5 degré, profil, version.
 * Deux demandes de même clé reçoivent la même route (cache du script). */
function cleRoute(points, profil = PROFIL) {
  const corps = JSON.stringify([VERSION, profil, points.map((p) => [r5(p.lat), r5(p.lon)])]);
  return crypto.createHash('sha256').update(corps).digest('hex').slice(0, 16);
}

/**
 * Empreinte de tout ce dont un tracé écrit dépend : la route demandée
 * (cleRoute), mais aussi le rang de chaque lieu dans la transcription
 * (`lieux`), son km et le lieu non placé sauté (`etats`), et le circuit
 * final. Relecture adverse du 27/12 : avec les seules positions, un lieu
 * non placé inséré dans la transcription laissait servir un tracé dont
 * les rangs désignaient les mauvais lieux.
 */
function empreinte(points, { profil = PROFIL, circuit = false } = {}) {
  const corps = JSON.stringify([METHODE, cleRoute(points, profil), circuit ? 1 : 0, points.map((p) => [p.i, p.km, p.saute ? 1 : 0])]);
  return crypto.createHash('sha256').update(corps).digest('hex').slice(0, 16);
}

// --- Encodage -------------------------------------------------------------

function ecrireEntier(v, out) {
  let u = v < 0 ? ~(v << 1) : v << 1;
  while (u >= 0x20) {
    out.push(String.fromCharCode((0x20 | (u & 0x1f)) + 63));
    u >>>= 5;
  }
  out.push(String.fromCharCode(u + 63));
}

/** Suite d'entiers → chaîne : écarts successifs, en varint à la manière des
 * polylignes de Google (caractères ASCII 63 à 126, sûrs dans du JSON). */
function encoderEntiers(valeurs) {
  const out = [];
  let prec = 0;
  for (const v of valeurs) {
    if (!Number.isInteger(v)) throw new Error(`encoderEntiers : ${v} n'est pas un entier`);
    ecrireEntier(v - prec, out);
    prec = v;
  }
  return out.join('');
}

function decoderEntiers(s) {
  const out = [];
  let i = 0;
  let prec = 0;
  while (i < s.length) {
    let res = 0;
    let dec = 0;
    let b;
    do {
      b = s.charCodeAt(i++) - 63;
      res |= (b & 0x1f) << dec;
      dec += 5;
    } while (b >= 0x20);
    prec += res & 1 ? ~(res >> 1) : res >> 1;
    out.push(prec);
  }
  return out;
}

/** [{lat, lon}] → polyligne encodée, précision 1e-5 degré (≈ 1 m). */
function encoderLigne(points) {
  const out = [];
  let plat = 0;
  let plon = 0;
  for (const p of points) {
    const lat = Math.round(p.lat * 1e5);
    const lon = Math.round(p.lon * 1e5);
    ecrireEntier(lat - plat, out);
    ecrireEntier(lon - plon, out);
    plat = lat;
    plon = lon;
  }
  return out.join('');
}

function decoderLigne(s) {
  const v = [];
  let i = 0;
  while (i < s.length) {
    let res = 0;
    let dec = 0;
    let b;
    do {
      b = s.charCodeAt(i++) - 63;
      res |= (b & 0x1f) << dec;
      dec += 5;
    } while (b >= 0x20);
    v.push(res & 1 ? ~(res >> 1) : res >> 1);
  }
  const out = [];
  let lat = 0;
  let lon = 0;
  for (let k = 0; k + 1 < v.length; k += 2) {
    lat += v[k];
    lon += v[k + 1];
    out.push({ lat: lat / 1e5, lon: lon / 1e5 });
  }
  return out;
}

// --- Géométrie ------------------------------------------------------------

/** Distance (m) de p au segment [a, b], projection locale. */
function distSegmentM(p, a, b) {
  const kx = 111320 * Math.cos((p.lat * Math.PI) / 180);
  const ky = 110540;
  const ax = (a.lon - p.lon) * kx;
  const ay = (a.lat - p.lat) * ky;
  const bx = (b.lon - p.lon) * kx;
  const by = (b.lat - p.lat) * ky;
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/**
 * Douglas-Peucker sans récursion : rangs des points gardés, tels que la
 * ligne simplifiée ne s'écarte jamais de plus de `tolM` de la ligne reçue.
 * Les rangs de `garder` (lieux de l'étape) sont toujours conservés.
 */
function simplifier(points, tolM = TOLERANCE_M, garder = []) {
  const n = points.length;
  if (n <= 2) return points.map((_, i) => i);
  const gardes = new Uint8Array(n);
  gardes[0] = 1;
  gardes[n - 1] = 1;
  for (const g of garder) if (g >= 0 && g < n) gardes[g] = 1;
  const bornes = [];
  for (let i = 0; i < n; i++) if (gardes[i]) bornes.push(i);
  const pile = [];
  for (let k = 0; k + 1 < bornes.length; k++) pile.push([bornes[k], bornes[k + 1]]);
  while (pile.length) {
    const [a, b] = pile.pop();
    let pire = -1;
    let dmax = tolM;
    for (let i = a + 1; i < b; i++) {
      const d = distSegmentM(points[i], points[a], points[b]);
      if (d > dmax) { dmax = d; pire = i; }
    }
    if (pire >= 0) {
      gardes[pire] = 1;
      pile.push([a, pire], [pire, b]);
    }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (gardes[i]) out.push(i);
  return out;
}

/** Distances cumulées (m) le long d'une ligne. */
function cumuls(points) {
  const c = new Float64Array(points.length);
  for (let i = 1; i < points.length; i++) c[i] = c[i - 1] + haversine(points[i - 1], points[i]);
  return c;
}

/**
 * Rang, sur la route reçue, de chaque lieu demandé — dans l'ordre. BRouter
 * rend une seule ligne pour plusieurs lieux ; chacun y est à son point
 * d'accroche. On cherche le premier passage à moins de `margeM` du plus
 * près possible, à partir du lieu précédent : une route qui repasse au même
 * endroit plus tard ne déplace pas le lieu.
 */
function localiserVias(ligne, vias, margeM = 15) {
  const out = [0];
  let depuis = 0;
  for (let k = 1; k < vias.length - 1; k++) {
    let dmin = Infinity;
    const d = new Float64Array(ligne.length - depuis);
    for (let j = depuis; j < ligne.length; j++) {
      d[j - depuis] = haversine(ligne[j], vias[k]);
      if (d[j - depuis] < dmin) dmin = d[j - depuis];
    }
    let j = depuis;
    while (d[j - depuis] > dmin + margeM) j++;
    // Le premier passage sous la marge peut encore s'approcher : on suit la
    // descente jusqu'à son creux.
    while (j + 1 < ligne.length && d[j + 1 - depuis] < d[j - depuis]) j++;
    out.push(j);
    depuis = j;
  }
  if (vias.length > 1) out.push(ligne.length - 1);
  return out;
}

/**
 * Altitudes par pas fixe le long de la ligne : `points` [{lat, lon, ele}],
 * `ele` null ou absent là où le routeur n'en donne pas (tronçon en
 * voiture). Une altitude absente reste absente (AGENTS.md règle 10) :
 * `trous` liste les plages [premier rang, dernier rang] sans mesure, et la
 * valeur écrite dans `alt` à ces rangs (la dernière connue) n'est jamais
 * à lire.
 */
function serieAltitudes(points, pasM = PAS_ALT_M) {
  const c = cumuls(points);
  const total = c[c.length - 1] || 0;
  const n = Math.max(1, Math.ceil(total / pasM));
  const alt = [];
  const absent = [];
  let j = 0;
  for (let k = 0; k <= n; k++) {
    const d = Math.min(total, k * pasM);
    while (j + 1 < points.length - 1 && c[j + 1] < d) j++;
    const a = points[j];
    const b = points[Math.min(j + 1, points.length - 1)];
    const ea = Number.isFinite(a.ele) ? a.ele : null;
    const eb = Number.isFinite(b.ele) ? b.ele : null;
    if (ea == null || eb == null) { alt.push(null); absent.push(true); continue; }
    const seg = c[Math.min(j + 1, points.length - 1)] - c[j];
    const t = seg > 0 ? Math.max(0, Math.min(1, (d - c[j]) / seg)) : 0;
    alt.push(Math.round(ea + (eb - ea) * t));
    absent.push(false);
  }
  const trous = [];
  let dernier = 0;
  for (let k = 0; k < alt.length; k++) {
    if (!absent[k]) { dernier = alt[k]; continue; }
    if (trous.length && trous[trous.length - 1][1] === k - 1) trous[trous.length - 1][1] = k;
    else trous.push([k, k]);
    alt[k] = dernier;
  }
  return { alt, trous };
}

/** Dénivelé positif d'une série, avec un seuil d'hystérésis : le bruit du
 * modèle de terrain (± quelques mètres par pas) ne s'additionne pas. Les
 * plages sans mesure ne comptent pas, et la série repart après elles. */
function denivelePositif(alt, trous = [], seuilM = 10) {
  const absent = new Set();
  for (const [a, b] of trous) for (let k = a; k <= b; k++) absent.add(k);
  let total = 0;
  let ref = null;
  for (let k = 0; k < alt.length; k++) {
    if (absent.has(k)) { ref = null; continue; }
    if (ref == null) { ref = alt[k]; continue; }
    const d = alt[k] - ref;
    if (d >= seuilM) { total += d; ref = alt[k]; } else if (d <= -seuilM) ref = alt[k];
  }
  return total;
}

/**
 * Tracé d'une étape prêt à écrire.
 * @param points lieux reliés (pointsATracer), chacun avec `etat` du tronçon
 *   qui y arrive (0 pour le premier) — SAUTE, VOITURE, DOUTEUX, AUTO additionnés (un chiffre hexadécimal)
 * @param ligne route reçue [{lat, lon, ele}]
 * @param rangs rang de chaque lieu dans `ligne`
 */
function construireTrace(points, ligne, rangs, { profil = PROFIL, circuit = false } = {}) {
  if (points.length < 2 || rangs.length !== points.length) throw new Error('construireTrace : il faut au moins deux lieux, et un rang par lieu');
  const gardes = simplifier(ligne, TOLERANCE_M, rangs);
  const rangSimple = new Map(gardes.map((g, k) => [g, k]));
  const c = cumuls(ligne);
  const { alt, trous } = serieAltitudes(ligne);
  const trace = {
    e: empreinte(points, { profil, circuit }),
    km: Math.round(c[c.length - 1] / 100) / 10,
    ligne: encoderLigne(gardes.map((g) => ligne[g])),
    lieux: points.map((p) => p.i),
    rangs: rangs.map((r) => rangSimple.get(r)),
    lieux_km: rangs.map((r) => Math.round(c[r] / 10) / 100),
    etats: points.slice(1).map((p) => (p.etat || 0).toString(16)).join(''),
    alt: encoderEntiers(alt),
  };
  if (trous.length) trace.alt_trous = trous;
  // Sans aucune altitude (étape entièrement en voiture), pas de dénivelé :
  // null, jamais 0 (AGENTS.md règle 10). Avec des trous, il est partiel.
  const mesures = alt.length - trous.reduce((n, [a, b]) => n + b - a + 1, 0);
  trace.d_plus = mesures >= 2 ? denivelePositif(alt, trous) : null;
  // Lieux que la route n'atteint pas : distance (m) entre le lieu et le
  // point du tracé qui le représente, quand elle dépasse ECART_LIEU_M
  // (sommet sans route ouverte au routeur, 1975/14 : Puy de Dôme, 916 m).
  const ecarts = {};
  points.forEach((p, k) => {
    const d = Math.round(haversine(p, ligne[rangs[k]]));
    if (d > ECART_LIEU_M) ecarts[k] = d;
  });
  if (Object.keys(ecarts).length) trace.ecarts = ecarts;
  if (circuit) trace.circuit = true;
  return trace;
}

// --- Lecture --------------------------------------------------------------

const YEAR_RE = /^\d{4}$/;

function lireFichier(annee, dir = DIR) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, `${annee}.json`), 'utf8'));
  } catch {
    return null;
  }
}

/** Empreinte des fichiers de tracés (nom, date, taille), pour savoir si un
 * calcul gardé en mémoire vaut encore. Seulement `<année>.json` : un fichier
 * provisoire de scripts/tracer-itineraires.js peut disparaître entre-temps. */
function cleFichiers(dir = DIR) {
  let noms = [];
  try { noms = fs.readdirSync(dir).filter((f) => /^\d{4}\.json$/.test(f)).sort(); } catch { /* aucun tracé */ }
  return noms.map((f) => { const { mtimeMs, size } = fs.statSync(path.join(dir, f)); return `${f}:${mtimeMs}:${size}`; }).join('|');
}

let itinCache = null;
function editionsTranscrites(file = ITIN_FILE) {
  const { mtimeMs, size } = fs.statSync(file);
  if (itinCache && itinCache.file === file && itinCache.mtimeMs === mtimeMs && itinCache.size === size) return itinCache.editions;
  const editions = JSON.parse(fs.readFileSync(file, 'utf8')).editions || {};
  itinCache = { file, mtimeMs, size, editions };
  return editions;
}

/**
 * Pourquoi une étape ne se trace pas, ou null. Deux lieux voisins à plus de
 * 100 km à vol d'oiseau : la route entre eux serait le seul choix du
 * routeur (Dijon → Paris 1951, transcrite par ses deux bouts). Le seuil suit
 * les données : 13 étapes sur 1 646 le dépassent (104 km et plus), la
 * suivante est à 75 km.
 */
const TROU_MAX_KM = 100;
function nonTracable(points) {
  if (points.length < 2) return 'moins de deux lieux placés';
  const pas = points.slice(1).map((p, k) => haversine(points[k], p) / 1000);
  if (Math.max(...pas) > TROU_MAX_KM) return `${Math.round(Math.max(...pas))} km à vol d'oiseau sans lieu placé`;
  if (Math.max(...pas) < 0.05) return 'tous les lieux au même point';
  return null;
}

/**
 * Un tracé dont la longueur contredit en bloc les km imprimés entre son
 * premier et son dernier lieu (moins de 70 % ou plus de 140 %) n'est pas
 * une image de l'étape : il n'est pas publié, la page garde ses lignes
 * droites. Cas type : un contre-la-montre transcrit par ses deux bouts
 * (Versailles → Paris 1965, 37,8 km imprimés, 12,6 km par la route directe).
 */
const RAPPORT_MIN = 0.7;
const RAPPORT_MAX = 1.4;
function horsDeProportion(km, points) {
  if (!Number.isFinite(km)) return true;
  const imprime = points[points.length - 1].km - points[0].km;
  if (!(imprime > 0)) return false;
  return km / imprime < RAPPORT_MIN || km / imprime > RAPPORT_MAX;
}

/**
 * Tracés d'une édition tels qu'ils se publient : seulement les étapes dont
 * l'empreinte correspond à la transcription du moment. null si l'édition
 * n'a aucun tracé à jour.
 */
function tracesEdition(annee, { editions = editionsTranscrites(), dir = DIR } = {}) {
  const y = String(annee);
  if (!YEAR_RE.test(y) || !editions[y]) return null;
  const doc = lireFichier(y, dir);
  if (!doc || !doc.etapes) return null;
  const etapes = {};
  for (const [k, st] of Object.entries(editions[y].stages || {})) {
    const t = doc.etapes[k];
    if (!t) continue;
    const pts = pointsATracer(st);
    if (nonTracable(pts) || empreinte(pts, { profil: doc.profil || PROFIL, circuit: circuitCoupe(st) }) !== t.e) continue;
    if (horsDeProportion(t.km, pts)) continue;
    etapes[k] = t;
  }
  if (!Object.keys(etapes).length) return null;
  return { annee: Number(y), profil: doc.profil || PROFIL, tolerance_m: doc.tolerance_m, pas_alt_m: doc.pas_alt_m, etapes };
}

module.exports = {
  DIR, VERSION, METHODE, PROFIL, TOLERANCE_M, PAS_ALT_M, ECART_LIEU_M, cleRoute, cleFichiers, editionsTranscrites, nonTracable, TROU_MAX_KM, horsDeProportion, RAPPORT_MIN, RAPPORT_MAX, SAUTE, VOITURE, DOUTEUX, AUTO, PROFIL_AUTO, YEAR_RE,
  pointsATracer, circuitCoupe, empreinte,
  encoderEntiers, decoderEntiers, encoderLigne, decoderLigne,
  distSegmentM, simplifier, cumuls, localiserVias, serieAltitudes, denivelePositif,
  construireTrace, tracesEdition, lireFichier,
};
