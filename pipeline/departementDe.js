'use strict';
// Département d'un point, d'après les contours officiels
// (data/departements_contours.json). Sans réseau, lecture seule.

const fs = require('fs');
const path = require('path');

const CONTOURS = path.join(__dirname, 'data', 'departements_contours.json');
/** Parallèle moyen de la métropole, pour la projection. */
const K = Math.cos((46.5 * Math.PI) / 180);
/** Un point hors de tout contour mais à moins de cette distance (km) d'une
 * limite est rattaché au département voisin (ponts, plages, jetées). */
const BORD_KM = 0.3;
/** Lieu français absent des contours (îlot généralisé). */
const HORS_CONTOURS = [[/^(Le )?Mont[ -]Saint[ -]Michel\b/, '50']];
/** Lieux étrangers à moins de BORD_KM de la France : jamais rattachés (Monaco
 * comptait six éditions aux Alpes-Maritimes, revue de fin de routine). */
const ETRANGERS = /^(Monaco\b|(El )?Pas[ -]de[ -]la[ -]Cas[ea]|Schengen|Monniaz|Veyrier|Claviere|Wervik|Endarlaza|Lac d'Émosson)/;

/** Distance (km) d'un point au contour le plus proche. */
function distanceBord(dep, lon, lat) {
  let min = Infinity;
  for (const r of dep.anneaux) {
    for (let i = 0; i + 1 < r.length; i++) {
      const ax = (r[i][0] - lon) * 111.32 * K;
      const ay = (r[i][1] - lat) * 111.32;
      const dx = (r[i + 1][0] - r[i][0]) * 111.32 * K;
      const dy = (r[i + 1][1] - r[i][1]) * 111.32;
      const n2 = dx * dx + dy * dy;
      const t = n2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / n2)) : 0;
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < min) min = d;
    }
  }
  return min;
}

function dansAnneau(lon, lat, r) {
  let dedans = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i];
    const [xj, yj] = r[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

/** Règle pair-impair sur tous les anneaux (les trous comptent). */
function contient(dep, lon, lat) {
  const [o, s, e, n] = dep.boite;
  if (lon < o || lon > e || lat < s || lat > n) return false;
  return dep.anneaux.reduce((dedans, r) => dedans !== dansAnneau(lon, lat, r), false);
}

/** [ouest, sud, est, nord] d'anneaux (sans étaler de grands tableaux). */
function boiteDe(anneaux) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of anneaux) {
    for (const [x, y] of r) {
      if (x < b[0]) b[0] = x;
      if (y < b[1]) b[1] = y;
      if (x > b[2]) b[2] = x;
      if (y > b[3]) b[3] = y;
    }
  }
  return b;
}

const avecBoite = (dep) => ({ ...dep, boite: boiteDe(dep.anneaux) });

/** Département d'un point : dans un contour, sinon à moins de BORD_KM (sauf
 * lieu étranger). Commun aux couches par département et aux points. */
function rattacheur(deps) {
  const marge = 0.01;
  return (lat, lon, nom) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const dedans = deps.find((d) => contient(d, lon, lat));
    if (dedans) return dedans;
    if (ETRANGERS.test(nom || '')) return null;
    const connu = HORS_CONTOURS.find(([re]) => re.test(nom || ''));
    if (connu) return deps.find((d) => d.code === connu[1]) || null;
    let best = null;
    let min = BORD_KM;
    for (const d of deps) {
      const [o, s, e, n] = d.boite;
      if (lon < o - marge || lon > e + marge || lat < s - marge || lat > n + marge) continue;
      const km = distanceBord(d, lon, lat);
      if (km <= min) { min = km; best = d; }
    }
    return best;
  };
}

let parDefaut = null;
/** Code du département d'un point (« 29 »), ou null hors de France. */
function departementDe(lat, lon, nom) {
  if (!parDefaut) parDefaut = rattacheur(JSON.parse(fs.readFileSync(CONTOURS, 'utf8')).departements.map(avecBoite));
  return parDefaut(lat, lon, nom)?.code ?? null;
}

module.exports = { CONTOURS, K, BORD_KM, boiteDe, avecBoite, contient, distanceBord, rattacheur, departementDe };
