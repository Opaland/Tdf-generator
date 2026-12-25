'use strict';
// Carte des départements (story 44.9, issue #769) : pour chaque département,
// les années où il a accueilli un départ ou une arrivée (toutes les éditions
// masculines, stage_towns.json) et celles où un itinéraire transcrit le
// traverse (éditions détaillées seulement). Les deux couches ne s'additionnent
// jamais. Sans réseau, lecture seule.

const fs = require('fs');
const path = require('path');
const { villesEtapes } = require('./villesEtapes');
const { passagesIndex } = require('./editionPages');
const { simplifie } = require('./geometrie');
const { decompte } = require('./textes');

const CONTOURS = path.join(__dirname, 'data', 'departements_contours.json');
const TOWNS = path.join(__dirname, 'data', 'stage_towns.json');
const ITINERAIRES = path.join(__dirname, 'data', 'stage_itineraries.json');
/** Largeur du dessin SVG de la métropole. */
const LARGEUR = 1000;
/** Parallèle moyen de la métropole, pour la projection. */
const K = Math.cos((46.5 * Math.PI) / 180);
/** Tolérance du dessin, en degrés : la carte n'a pas la finesse du comptage. */
const TOLERANCE_DESSIN = 0.01;
/** Un point hors de tout contour mais à moins de cette distance (km) d'une
 * limite est rattaché au département voisin (ponts, plages, jetées). */
const BORD_KM = 0.3;
/** Lieux étrangers à moins de BORD_KM de la France : jamais rattachés (Monaco
 * comptait six éditions aux Alpes-Maritimes, revue de fin de routine). */
const ETRANGERS = /^(Monaco\b|Pas[ -]de[ -]la[ -]Case|Schengen|Monniaz|Veyrier|Claviere|Wervik|Endarlaza|Lac d'Émosson)/;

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

/** Côté d'une case de la carte des lieux, en unités du dessin (≈ 6 km). */
const CASE = 6;

/** Projection plane de la métropole, partagée par les contours et les points. */
function projection(departements) {
  const metro = departements.filter((d) => !d.code.startsWith('97'));
  const [ouest, sud, est, nord] = boiteDe(metro.flatMap((d) => d.anneaux));
  const ech = LARGEUR / ((est - ouest) * K);
  return {
    metro,
    largeur: LARGEUR,
    hauteur: Math.ceil((nord - sud) * ech),
    point: (lon, lat) => [Math.round((lon - ouest) * K * ech), Math.round((nord - lat) * ech)],
  };
}

/** Chemins SVG de la métropole, points à l'unité près. */
function dessin(departements) {
  const { metro, largeur, hauteur, point } = projection(departements);
  const chemins = new Map();
  for (const d of metro) {
    chemins.set(d.code, d.anneaux.map((r, i) => {
      const fin = simplifie(r, TOLERANCE_DESSIN);
      // Un îlot réduit à un trait n'est pas dessiné (l'anneau principal l'est).
      if (i && fin.length < 4) return '';
      const proj = (fin.length < 4 ? r : fin).map(([x, y]) => point(x, y));
      // Points confondus après arrondi retirés.
      const net = proj.filter((p, i) => !i || p[0] !== proj[i - 1][0] || p[1] !== proj[i - 1][1]);
      return net.length < 3 ? '' : `M${net.map((p) => p.join(' ')).join('L')}Z`;
    }).join(''));
  }
  return { chemins, largeur, hauteur };
}

/** Département d'un point : dans un contour, sinon à moins de BORD_KM (sauf
 * lieu étranger). Commun aux couches par département et aux points. */
function rattacheur(deps) {
  const marge = 0.01;
  return (lat, lon, nom) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const dedans = deps.find((d) => contient(d, lon, lat));
    if (dedans) return dedans;
    if (ETRANGERS.test(nom || '')) return null;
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

/**
 * @param {object} opts
 * @param {object[]} opts.contours départements { code, nom, anneaux }
 * @param {object[]} opts.villes villes de villesEtapes() (lat, lon, etapes)
 * @param {object} opts.passages index de passagesIndex()
 * @param {number[]} opts.editions années des éditions masculines disputées
 * @param {number[]} [opts.partielles] années détaillées en partie seulement
 * @param {object} [opts.source] origine des contours
 */
function construire({ contours, villes, passages, editions, partielles = [], source = null }) {
  const deps = contours.map(avecBoite);
  const couches = new Map(deps.map((d) => [d.code, { villes: new Set(), traverse: new Set() }]));
  let horsDepartement = 0;
  let sansPosition = 0;
  const departementDe = rattacheur(deps);
  for (const v of villes) {
    const annees = v.etapes.filter((e) => !e.femmes).map((e) => e.annee);
    if (!annees.length) continue;
    if (!Number.isFinite(v.lat) || !Number.isFinite(v.lon)) { sansPosition++; continue; }
    const d = departementDe(v.lat, v.lon, v.nom);
    if (!d) { horsDepartement++; continue; }
    for (const a of annees) couches.get(d.code).villes.add(a);
  }
  const detaillees = new Set();
  for (const [nom, lat, lon, , occ] of passages.places) {
    const d = departementDe(lat, lon, nom);
    for (const [annee] of occ) {
      const a = Number(annee);
      // Tour Femmes (« 2022-femmes ») hors de cette carte.
      if (!Number.isInteger(a)) continue;
      detaillees.add(a);
      if (d) couches.get(d.code).traverse.add(a);
    }
  }
  const { chemins, largeur, hauteur } = dessin(deps);
  const tri = (s) => [...s].sort((a, b) => a - b);
  return {
    source,
    dessin: { largeur, hauteur },
    editions: [...editions].sort((a, b) => a - b),
    detaillees: tri(detaillees),
    partielles: tri(partielles.filter((a) => detaillees.has(a))),
    villes_hors_departement: horsDepartement,
    villes_sans_position: sansPosition,
    departements: deps.map((d) => ({
      code: d.code,
      nom: d.nom,
      chemin: chemins.get(d.code) || null,
      villes: tri(couches.get(d.code).villes),
      traverse: tri(couches.get(d.code).traverse),
    })),
  };
}

/**
 * Lieux de passage de la métropole regroupés par case (issue #772) : des
 * points, jamais des lignes. Chaque case : [x, y, nom le plus fréquent,
 * [années]], au centre de la case. Hommes seulement ; un lieu étranger ou
 * d'outre-mer n'est pas dessiné.
 */
function lieuxCumules({ contours, passages }) {
  const deps = contours.map(avecBoite).filter((d) => !d.code.startsWith('97'));
  const { largeur, hauteur, point } = projection(deps);
  const departementDe = rattacheur(deps);
  const cases = new Map();
  const detaillees = new Set();
  for (const [nom, lat, lon, , occ] of passages.places) {
    const annees = occ.map(([a]) => Number(a)).filter(Number.isInteger);
    for (const a of annees) detaillees.add(a);
    if (!annees.length || !departementDe(lat, lon, nom)) continue;
    const [x, y] = point(lon, lat).map((v) => Math.floor(v / CASE) * CASE + CASE / 2);
    const cle = `${x} ${y}`;
    if (!cases.has(cle)) cases.set(cle, { x, y, annees: new Set(), noms: new Map() });
    const c = cases.get(cle);
    for (const a of annees) c.annees.add(a);
    c.noms.set(nom, (c.noms.get(nom) || 0) + annees.length);
  }
  const tri = (s) => [...s].sort((a, b) => a - b);
  return {
    dessin: { largeur, hauteur, case: CASE },
    detaillees: tri(detaillees),
    cases: [...cases.values()].sort((a, b) => a.y - b.y || a.x - b.x)
      .map((c) => [c.x, c.y, [...c.noms].sort((p, q) => q[1] - p[1] || p[0].localeCompare(q[0], 'fr'))[0][0], tri(c.annees)]),
  };
}

let cacheLieux = null;
/** lieuxCumules() des données du dépôt, gardé tant qu'elles ne changent pas. */
function lieuxDepartements() {
  const passages = passagesIndex();
  if (cacheLieux && cacheLieux.passages === passages) return cacheLieux.resultat;
  let resultat;
  try {
    resultat = lieuxCumules({ contours: JSON.parse(fs.readFileSync(CONTOURS, 'utf8')).departements, passages });
  } catch (e) {
    console.warn(`[departements] ${e.message}`);
    return null;
  }
  cacheLieux = { passages, resultat };
  return resultat;
}

let cache = null;
/** Vue des données du dépôt, gardée tant que les fichiers ne changent pas. */
function departementsTour() {
  const empreinte = [CONTOURS, TOWNS, ITINERAIRES].map((f) => {
    try { const st = fs.statSync(f); return `${st.mtimeMs}:${st.size}`; } catch { return '-'; }
  }).join('|');
  if (cache && cache.empreinte === empreinte) return cache.resultat;
  let resultat;
  try {
    const doc = JSON.parse(fs.readFileSync(CONTOURS, 'utf8'));
    const towns = JSON.parse(fs.readFileSync(TOWNS, 'utf8')).editions;
    const editions = Object.keys(towns).filter((k) => /^\d{4}$/.test(k) && towns[k].category !== 'femmes').map(Number);
    const etapes = villesEtapes();
    const passages = passagesIndex();
    // Partielle : moins d'étapes transcrites qu'au programme, ou une étape
    // marquée partielle.
    const curees = JSON.parse(fs.readFileSync(ITINERAIRES, 'utf8')).editions;
    const partielles = Object.keys(curees).filter((y) => /^\d{4}$/.test(y)).filter((y) => {
      const d = decompte(y);
      return !d.programme || d.transcrites < d.programme || Object.values(curees[y].stages || {}).some((s) => s.partial);
    }).map(Number);
    resultat = construire({ contours: doc.departements, villes: etapes.villes, passages, editions, partielles, source: doc.source });
    // Venues écartées en amont (point incertain), dites sur la page.
    resultat.lieux_douteux = etapes.compte.exclus_lieux;
  } catch (e) {
    console.warn(`[departements] ${e.message}`);
    return null;
  }
  cache = { empreinte, resultat };
  return resultat;
}

module.exports = { departementsTour, lieuxDepartements, lieuxCumules, construire, contient, avecBoite };
