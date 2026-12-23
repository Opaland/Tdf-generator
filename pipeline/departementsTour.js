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

const CONTOURS = path.join(__dirname, 'data', 'departements_contours.json');
const TOWNS = path.join(__dirname, 'data', 'stage_towns.json');
/** Largeur du dessin SVG de la métropole. */
const LARGEUR = 1000;
/** Parallèle moyen de la métropole, pour la projection. */
const K = Math.cos((46.5 * Math.PI) / 180);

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

function avecBoite(dep) {
  const xs = dep.anneaux.flat().map((p) => p[0]);
  const ys = dep.anneaux.flat().map((p) => p[1]);
  return { ...dep, boite: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
}

/** Chemins SVG de la métropole : projection plane, points à l'unité près. */
function dessin(departements) {
  const metro = departements.filter((d) => !d.code.startsWith('97'));
  const pts = metro.flatMap((d) => d.anneaux.flat());
  const ouest = Math.min(...pts.map((p) => p[0]));
  const est = Math.max(...pts.map((p) => p[0]));
  const nord = Math.max(...pts.map((p) => p[1]));
  const sud = Math.min(...pts.map((p) => p[1]));
  const ech = LARGEUR / ((est - ouest) * K);
  const chemins = new Map();
  for (const d of metro) {
    chemins.set(d.code, d.anneaux.map((r) => {
      const proj = r.map(([x, y]) => [Math.round((x - ouest) * K * ech), Math.round((nord - y) * ech)]);
      // Points confondus après arrondi retirés.
      const net = proj.filter((p, i) => !i || p[0] !== proj[i - 1][0] || p[1] !== proj[i - 1][1]);
      return net.length < 3 ? '' : `M${net.map((p) => p.join(' ')).join('L')}Z`;
    }).join(''));
  }
  return { chemins, largeur: LARGEUR, hauteur: Math.ceil((nord - sud) * ech) };
}

/**
 * @param {object} opts
 * @param {object[]} opts.contours départements { code, nom, anneaux }
 * @param {object[]} opts.villes villes de villesEtapes() (lat, lon, etapes)
 * @param {object} opts.passages index de passagesIndex()
 * @param {number[]} opts.editions années des éditions masculines disputées
 * @param {object} [opts.source] origine des contours
 */
function construire({ contours, villes, passages, editions, source = null }) {
  const deps = contours.map(avecBoite);
  const couches = new Map(deps.map((d) => [d.code, { villes: new Set(), traverse: new Set() }]));
  let horsDepartement = 0;
  const departementDe = (lat, lon) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return deps.find((d) => contient(d, lon, lat)) || null;
  };
  for (const v of villes) {
    const d = departementDe(v.lat, v.lon);
    const annees = v.etapes.filter((e) => !e.femmes).map((e) => e.annee);
    if (!d) { horsDepartement += annees.length ? 1 : 0; continue; }
    for (const a of annees) couches.get(d.code).villes.add(a);
  }
  const detaillees = new Set();
  for (const [, lat, lon, , occ] of passages.places) {
    const d = departementDe(lat, lon);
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
    villes_hors_departement: horsDepartement,
    departements: deps.map((d) => ({
      code: d.code,
      nom: d.nom,
      chemin: chemins.get(d.code) || null,
      villes: tri(couches.get(d.code).villes),
      traverse: tri(couches.get(d.code).traverse),
    })),
  };
}

let cache = null;
/** Vue des données du dépôt, gardée tant que les fichiers ne changent pas. */
function departementsTour() {
  const empreinte = [CONTOURS, TOWNS, path.join(__dirname, 'data', 'stage_itineraries.json')].map((f) => {
    try { const st = fs.statSync(f); return `${st.mtimeMs}:${st.size}`; } catch { return '-'; }
  }).join('|');
  if (cache && cache.empreinte === empreinte) return cache.resultat;
  let resultat;
  try {
    const doc = JSON.parse(fs.readFileSync(CONTOURS, 'utf8'));
    const towns = JSON.parse(fs.readFileSync(TOWNS, 'utf8')).editions;
    const editions = Object.keys(towns).filter((k) => /^\d{4}$/.test(k) && towns[k].category !== 'femmes').map(Number);
    resultat = construire({ contours: doc.departements, villes: villesEtapes().villes, passages: passagesIndex(), editions, source: doc.source });
  } catch { resultat = null; }
  cache = { empreinte, resultat };
  return resultat;
}

module.exports = { departementsTour, construire, contient, avecBoite };
