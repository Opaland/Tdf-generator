'use strict';
// Analyse km par km : pour chaque kilomètre du tracé — altitude début/fin,
// pente moyenne, pente max sur 100 m (ou la résolution d'échantillonnage
// si > 100 m), D+ du km et D+ cumulé.

/**
 * @param samples [{dist, eleRaw, eleSmooth}] triés par dist (m)
 * @returns [{ km, eleStart, eleEnd, avgGradient, maxGradient100, ascent, cumAscent }]
 */
function analyzeByKm(samples) {
  if (samples.length < 2) return [];
  const smooth = (s) => (s.eleSmooth != null ? s.eleSmooth : s.ele);
  const raw = (s) => (s.eleRaw != null ? s.eleRaw : smooth(s));
  const totalM = samples[samples.length - 1].dist;
  const nKm = Math.ceil(totalM / 1000);

  const eleAt = (target) => {
    let lo = 0;
    let hi = samples.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (samples[mid].dist <= target) lo = mid;
      else hi = mid;
    }
    const d0 = samples[lo].dist;
    const d1 = samples[hi].dist;
    const t = d1 > d0 ? (target - d0) / (d1 - d0) : 0;
    return smooth(samples[lo]) + t * (smooth(samples[hi]) - smooth(samples[lo]));
  };

  const rows = [];
  let cumAscent = 0;
  let si = 0;
  for (let km = 0; km < nKm; km++) {
    const fromM = km * 1000;
    const toM = Math.min((km + 1) * 1000, totalM);
    const eleStart = eleAt(fromM);
    const eleEnd = eleAt(toM);

    let maxGradient = 0;
    let ascent = 0;
    // Chaque segment [a, b] est réparti au prorata de sa longueur entre les
    // km qu'il recouvre. Avant : un segment à cheval sur une borne de km
    // n'était compté par aucun des deux (`a.dist >= fromM - 1` le rejetait
    // au km suivant), et le « D+ cumulé » finissait ~25 % sous le D+ de
    // l'étape au pas de 250 m (revue globale du 19/10/2026). Un segment dont
    // une altitude manque est ignoré, jamais compté comme 0 m (règle 10).
    while (si < samples.length - 1 && samples[si].dist < toM) {
      const a = samples[si];
      const b = samples[si + 1];
      const dd = b.dist - a.dist;
      const overlap = Math.min(b.dist, toM) - Math.max(a.dist, fromM);
      if (dd > 0 && overlap > 0) {
        // La pente d'un segment ne compte que pour le km qui en porte la
        // plus grande part (au moins la moitié, ou 500 m d'un segment plus
        // long qu'un km) : un segment qui effleure un km plat de 1 m n'y
        // affiche pas sa pente (relecture adverse).
        if (overlap >= Math.min(dd / 2, 500) && Number.isFinite(raw(a)) && Number.isFinite(raw(b))) {
          const g = ((raw(b) - raw(a)) / dd) * 100;
          if (g > maxGradient) maxGradient = g;
        }
        if (Number.isFinite(smooth(a)) && Number.isFinite(smooth(b))) {
          const ds = smooth(b) - smooth(a);
          if (ds > 0) ascent += ds * (overlap / dd);
        }
      }
      if (b.dist > toM) break; // la suite du segment appartient au km suivant
      si++;
    }

    cumAscent += ascent;
    rows.push({
      km: km + 1,
      eleStart: Math.round(eleStart),
      eleEnd: Math.round(eleEnd),
      avgGradient: Math.round(((eleEnd - eleStart) / (toM - fromM)) * 1000) / 10,
      maxGradient100: Math.round(maxGradient * 10) / 10,
      ascent: Math.round(ascent),
      cumAscent: Math.round(cumAscent),
    });
  }
  return rows;
}

/**
 * Lignes km par km d'une fiche, recalculées à la lecture depuis les
 * échantillons stockés : les lignes en cache peuvent dater d'un calcul
 * corrigé depuis (#1040). Une altitude manquante : les lignes stockées.
 */
function kmDepuisEchantillons(stageId, samples, stockees) {
  const saines = stockees.every((r) => Number.isFinite(r.ele_end_m) && Number.isFinite(r.cum_ascent_m));
  if (!saines || !samples.length || !samples.every((s) => Number.isFinite(s.ele_smooth_m))) return stockees;
  return analyzeByKm(samples.map((s) => ({ dist: s.dist_m, eleRaw: s.ele_raw_m, eleSmooth: s.ele_smooth_m })))
    .map((r) => ({
      stage_id: stageId, km: r.km, ele_start_m: r.eleStart, ele_end_m: r.eleEnd, avg_gradient: r.avgGradient,
      max_gradient_100m: r.maxGradient100, ascent_m: r.ascent, cum_ascent_m: r.cumAscent,
    }));
}

const { MIN_AVG_GRADIENT } = require('./climbs');

// Faux-plat : portion longue et régulière sous le seuil de détection des
// côtes (< MIN_AVG_GRADIENT, importé de climbs.js pour ne jamais diverger
// silencieusement des deux définitions) mais sensiblement au-dessus du plat.
// Backlog issue #10, section C — ni signalé comme côte, ni distingué du plat
// aujourd'hui, alors qu'une longue portion à 1-3 % use plus l'organisme que
// le D+ ne le montre.
const FAUXPLAT_MIN_GRADIENT = 1; // %
const FAUXPLAT_MIN_LENGTH_KM = 3; // en dessous, un faux-plat isolé est du bruit de profil, pas un vrai segment notable

function toRad(deg) { return (deg * Math.PI) / 180; }
function toDeg(rad) { return (rad * 180) / Math.PI; }

/** Cap initial grand-cercle de (lat1,lon1) vers (lat2,lon2), en degrés [0, 360). */
function bearingDeg(lat1, lon1, lat2, lon2) {
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLambda = toRad(lon2 - lon1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

// Rose des vents à 8 directions — suffisant pour signaler une exposition
// probable au vent (backlog issue #10, section C), pas une prévision météo.
const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
function compassLabel(deg) {
  return COMPASS_POINTS[Math.round(deg / 45) % 8];
}

/** lat/lon interpolés au point du tracé à `targetM` (mètres) — même principe
 * que l'interpolation d'altitude d'analyzeByKm, appliqué aux coordonnées. */
function latLonAt(samples, targetM) {
  if (!samples || samples.length < 2) return null;
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].dist_m <= targetM) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const t = b.dist_m > a.dist_m ? (targetM - a.dist_m) / (b.dist_m - a.dist_m) : 0;
  return { lat: a.lat + t * (b.lat - a.lat), lon: a.lon + t * (b.lon - a.lon) };
}

/**
 * Cap du tronçon (début → fin, ligne directe) — pas une moyenne suivant les
 * courbes de la route, ce qui correspond à la notion utile pour l'exposition
 * au vent (un faux-plat qui va globalement plein ouest expose au vent
 * dominant même si la route serpente localement).
 */
function segmentBearing(samples, fromKm, toKm) {
  const a = latLonAt(samples, fromKm * 1000);
  const b = latLonAt(samples, toKm * 1000);
  if (!a || !b) return null;
  return Math.round(bearingDeg(a.lat, a.lon, b.lat, b.lon));
}

/**
 * @param kmRows [{ km, avgGradient|avg_gradient }] triés par km (sortie de analyzeByKm
 *               ou lignes km_analysis rechargées depuis la base — les deux formes de clé
 *               sont acceptées).
 * @param samples [{ dist_m, lat, lon }] optionnel, triés par dist_m — si fourni, chaque
 *               segment détecté porte aussi `bearingDeg`/`compass` (backlog issue #10,
 *               section C, "exposition au vent / orientation des tronçons"), et le
 *               dernier km, partiel, s'arrête à la distance totale (#1111).
 * @returns [{ fromKm, toKm, lengthKm, avgGradient, bearingDeg?, compass? }]
 */
function detectFauxPlats(kmRows, samples) {
  const grad = (r) => (r.avgGradient != null ? r.avgGradient : r.avg_gradient);
  const totalKm = samples && samples.length ? samples[samples.length - 1].dist_m / 1000 : Infinity;
  const segments = [];
  let cur = null;
  for (const r of kmRows) {
    const fin = Math.min(r.km, totalKm);
    const inRange = grad(r) >= FAUXPLAT_MIN_GRADIENT && grad(r) < MIN_AVG_GRADIENT;
    if (inRange) {
      if (!cur) cur = { fromKm: r.km - 1, toKm: fin, monte: grad(r) * (fin - r.km + 1) };
      else { cur.toKm = fin; cur.monte += grad(r) * (fin - r.km + 1); }
    } else if (cur) {
      segments.push(cur);
      cur = null;
    }
  }
  if (cur) segments.push(cur);
  return segments
    .filter((s) => s.toKm - s.fromKm >= FAUXPLAT_MIN_LENGTH_KM)
    .map((s) => {
      const fp = {
        fromKm: s.fromKm,
        toKm: Math.round(s.toKm * 10) / 10,
        lengthKm: Math.round((s.toKm - s.fromKm) * 10) / 10,
        avgGradient: Math.round((s.monte / (s.toKm - s.fromKm)) * 10) / 10,
      };
      const bearing = samples ? segmentBearing(samples, s.fromKm, s.toKm) : null;
      if (bearing != null) {
        fp.bearingDeg = bearing;
        fp.compass = compassLabel(bearing);
      }
      return fp;
    });
}

module.exports = {
  kmDepuisEchantillons,
  analyzeByKm, detectFauxPlats, FAUXPLAT_MIN_GRADIENT, FAUXPLAT_MIN_LENGTH_KM,
  bearingDeg, compassLabel, segmentBearing,
};
