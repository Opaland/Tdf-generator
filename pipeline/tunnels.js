'use strict';
// Tunnels d'un tracé routé (issue #729, story 44.23) : l'altimétrie rend le
// terrain, donc la montagne AU-DESSUS du tunnel (Mont-Blanc : 3 756 m au
// lieu de 1 390). Ni BRouter ni OSRM ne signalent les tunnels de façon sûre ;
// la pente, elle, les trahit : aucune route ne monte à plus de 25 % sur
// 200 m, puis ne redescend de même, entre deux points presque au même niveau.

const { haversine } = require('./geo');

/** Pente d'entrée et de sortie, au-delà de ce que fait une route sur FENETRE_M. */
const PENTE_ENTREE = 0.25;
const FENETRE_M = 200;
/** Longueur maximale : Fréjus, 12,9 km. */
const LONGUEUR_MAX_M = 15000;
/** Relief minimal au-dessus de la ligne des deux têtes. */
const HAUTEUR_MIN_M = 80;
/** Pente maximale de la chaussée dans le tunnel. */
const PENTE_TUNNEL = 0.12;
/** Part du passage où la pente du terrain dépasse PENTE_RELIEF : un vrai col
 * encadré de deux erreurs ponctuelles d'altimétrie n'en a presque pas. */
const PENTE_RELIEF = 0.15;
const PART_RAIDE = 0.5;
/** Le terrain ne passe pas sous la chaussée (vallée : ce serait un pont). */
const CREUX_MAX_M = 30;

/**
 * @param {{dist: number, ele: number|null}[]} pts échantillons dans l'ordre
 * @returns {{de: number, a: number, longueurM: number, hauteurM: number}[]}
 *   indices des deux têtes, sans recouvrement
 */
function detecterTunnels(pts) {
  const fini = (i) => Number.isFinite(pts[i].ele);
  const debut = new Array(pts.length).fill(null); // début de la fenêtre finissant en i
  const pente = new Array(pts.length).fill(0);
  for (let i = 1, j = 0; i < pts.length; i++) {
    while (j + 1 < i && pts[i].dist - pts[j + 1].dist >= FENETRE_M) j++;
    const d = pts[i].dist - pts[j].dist;
    if (d < FENETRE_M || !fini(i) || !fini(j)) continue;
    debut[i] = j;
    pente[i] = (pts[i].ele - pts[j].ele) / d;
  }
  const out = [];
  let i = 1;
  while (i < pts.length) {
    if (pente[i] <= PENTE_ENTREE) { i++; continue; }
    const de = debut[i];
    let trouve = null;
    // Le plus long passage admissible : le relief peut redescendre et remonter.
    for (let a = i + 1; a < pts.length && pts[a].dist - pts[de].dist <= LONGUEUR_MAX_M; a++) {
      if (pente[a] < -PENTE_ENTREE) trouve = mesurer(pts, pente, de, a) || trouve;
    }
    if (trouve) { out.push(trouve); i = trouve.a + 1; } else i++;
  }
  return out;
}

function mesurer(pts, pente, de, a) {
  const longueurM = pts[a].dist - pts[de].dist;
  const p = (pts[a].ele - pts[de].ele) / longueurM;
  if (Math.abs(p) > PENTE_TUNNEL) return null;
  let hauteurM = 0;
  let raide = 0;
  for (let k = de + 1; k <= a; k++) {
    if (!Number.isFinite(pts[k].ele)) continue;
    const h = pts[k].ele - (pts[de].ele + p * (pts[k].dist - pts[de].dist));
    if (h < -CREUX_MAX_M) return null;
    hauteurM = Math.max(hauteurM, h);
    if (Math.abs(pente[k]) > PENTE_RELIEF) raide += pts[k].dist - pts[k - 1].dist;
  }
  if (hauteurM < HAUTEUR_MIN_M || raide < PART_RAIDE * longueurM) return null;
  return { de, a, longueurM, hauteurM };
}

/**
 * Cols routiers au-dessus d'un tunnel (OSM, `mountain_pass`, lus le
 * 27/12/2026 autour de chaque tunnel repéré sur le site). Le routeur prend le
 * tunnel, la course passait souvent par le col : aplatir le ferait
 * disparaître du profil (Envalira 2016, relecture adverse).
 */
const COLS_A_TUNNEL = [
  { nom: 'Port d’Envalira', ele: 2408, lat: 42.54018, lon: 1.71938 },
  { nom: 'Col de Puymorens', ele: 1915, lat: 42.55962, lon: 1.81084 },
  { nom: 'Col du Galibier', ele: 2642, lat: 45.06414, lon: 6.40786 },
  { nom: 'Col du Chat', ele: 638, lat: 45.69273, lon: 5.84745 },
  { nom: 'Col de l’Épine', ele: 987, lat: 45.58104, lon: 5.8231 },
  { nom: 'Col de Font de Cère', ele: 1289, lat: 45.0852, lon: 2.73309 },
  { nom: 'Vue des Alpes', ele: 1283, lat: 47.07272, lon: 6.86982 },
  { nom: 'Colle San Bartolomeo', ele: 625, lat: 44.01022, lon: 7.95205 },
];
const COL_PROCHE_M = 1000;

/** Col routier à moins de COL_PROCHE_M du passage, ou null. */
function colAuDessus(pts, { de, a }) {
  for (const c of COLS_A_TUNNEL) {
    for (let k = de; k <= a; k++) {
      if (Number.isFinite(pts[k].lat) && haversine(c, pts[k]) <= COL_PROCHE_M) return c;
    }
  }
  return null;
}

/** Altitudes, avec la ligne droite d'une tête à l'autre dans chaque tunnel.
 * Sous un col routier (`col`), le terrain reste, plafonné à l'altitude du col. */
function altitudesDansTunnels(pts, tunnels) {
  const ele = pts.map((p) => p.ele);
  for (const { de, a, col } of tunnels) {
    for (let k = de + 1; k < a; k++) {
      if (col) {
        if (Number.isFinite(ele[k])) ele[k] = Math.min(ele[k], col.ele);
        continue;
      }
      ele[k] = pts[de].ele + ((pts[a].ele - pts[de].ele) * (pts[k].dist - pts[de].dist)) / (pts[a].dist - pts[de].dist);
    }
  }
  return ele;
}

/** Voies où un tracé vélo peut vraiment monter à plus de 25 %. */
const SENTIER = new Set(['path', 'track', 'footway', 'steps', 'bridleway']);

/**
 * Garde les seuls passages qui peuvent être des tunnels : ni sentier (tags
 * OSM de BRouter : plus d'un cinquième du passage), ni segment interpolé en
 * ligne droite vers un col que la route contourne.
 */
function ecarterSentiers(tunnels, pts, { surfaceStretches = [], approxSegments = [] } = {}) {
  const commun = (s, t) => Math.max(0, Math.min(s.toM, pts[t.a].dist) - Math.max(s.fromM, pts[t.de].dist));
  return tunnels.filter((t) => !approxSegments.some((s) => commun(s, t) > 0)
    && surfaceStretches.filter((s) => SENTIER.has(s.highway)).reduce((m, s) => m + commun(s, t), 0) <= t.longueurM / 5);
}

/**
 * Altitudes d'un tracé routé, tunnels compris : { eles, tunnels: [{ fromM,
 * toM, col: { nom, ele } | null }] }. Pas pour une trace importée : à pied ou
 * en VTT, une pente de 25 % est réelle.
 */
function profilTunnels(pts, contexte) {
  const tunnels = ecarterSentiers(detecterTunnels(pts), pts, contexte).map((t) => ({ ...t, col: colAuDessus(pts, t) }));
  return {
    eles: altitudesDansTunnels(pts, tunnels),
    tunnels: tunnels.map((t) => ({ fromM: pts[t.de].dist, toM: pts[t.a].dist, col: t.col && { nom: t.col.nom, ele: t.col.ele } })),
  };
}

module.exports = { detecterTunnels, ecarterSentiers, altitudesDansTunnels, profilTunnels, LONGUEUR_MAX_M };
