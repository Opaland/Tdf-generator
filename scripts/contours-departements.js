'use strict';
// Contours des départements (story 44.9, issue #769) : lit la couche WFS
// ADMINEXPRESS-COG-CARTO-PE de la Géoplateforme (IGN, Licence Ouverte 2.0),
// simplifie et écrit pipeline/data/departements_contours.json. Réseau, lancé
// à la main : node scripts/contours-departements.js [fichier-geojson-local]

const fs = require('fs');
const path = require('path');

const SORTIE = path.join(__dirname, '..', 'pipeline', 'data', 'departements_contours.json');
const COUCHE = 'ADMINEXPRESS-COG-CARTO-PE.2026:departement';
const URL_WFS = 'https://data.geopf.fr/wfs?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature'
  + `&TYPENAMES=${COUCHE}&OUTPUTFORMAT=application/json&SRSNAME=CRS:84`;
/** Tolérance de simplification, en degrés (≈ 300 m). */
const TOLERANCE = 0.003;
/** Îlots sous cette surface (degrés²) écartés, sauf l'anneau principal. */
const AIRE_MIN = 0.0004;

/** Douglas-Peucker sur une suite de [lon, lat]. */
function simplifie(points, tol) {
  if (points.length < 3) return points;
  const garde = new Uint8Array(points.length);
  garde[0] = garde[points.length - 1] = 1;
  const pile = [[0, points.length - 1]];
  while (pile.length) {
    const [a, b] = pile.pop();
    const [ax, ay] = points[a];
    const dx = points[b][0] - ax;
    const dy = points[b][1] - ay;
    const n2 = dx * dx + dy * dy;
    let max = 0;
    let k = -1;
    for (let i = a + 1; i < b; i++) {
      const t = n2 ? Math.max(0, Math.min(1, ((points[i][0] - ax) * dx + (points[i][1] - ay) * dy) / n2)) : 0;
      const d = Math.hypot(points[i][0] - ax - t * dx, points[i][1] - ay - t * dy);
      if (d > max) { max = d; k = i; }
    }
    if (max > tol) { garde[k] = 1; pile.push([a, k], [k, b]); }
  }
  return points.filter((_, i) => garde[i]);
}

function aire(anneau) {
  let s = 0;
  for (let i = 0; i + 1 < anneau.length; i++) s += anneau[i][0] * anneau[i + 1][1] - anneau[i + 1][0] * anneau[i][1];
  return Math.abs(s) / 2;
}

/** Anneaux extérieurs et intérieurs d'une géométrie, simplifiés. */
function anneaux(geometry) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const tous = polys.flat().sort((a, b) => aire(b) - aire(a));
  return tous.filter((r, i) => i === 0 || aire(r) >= AIRE_MIN)
    .map((r) => simplifie(r, TOLERANCE).map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4]))
    .filter((r) => r.length >= 4);
}

async function main() {
  const local = process.argv[2];
  let geo;
  if (local) geo = JSON.parse(fs.readFileSync(local, 'utf8'));
  else {
    const { httpJson } = require('../pipeline/http');
    geo = await httpJson(URL_WFS, { timeoutMs: 60000 });
  }
  const departements = geo.features.map((f) => ({
    code: f.properties.code_insee,
    nom: f.properties.nom_officiel,
    anneaux: anneaux(f.geometry),
  })).sort((a, b) => a.code.localeCompare(b.code));
  if (departements.length !== 101) throw new Error(`101 départements attendus, ${departements.length} lus`);
  const doc = {
    source: {
      titre: 'IGN — ADMIN EXPRESS COG CARTO PE, édition 2026',
      couche: COUCHE,
      url: 'https://www.data.gouv.fr/datasets/admin-express-admin-express-cog-admin-express-cog-carto-admin-express-cog-carto-pe-admin-express-cog-carto-plus-pe',
      licence: 'Licence Ouverte 2.0',
      lu: new Date().toISOString().slice(0, 10),
      traitement: `contours simplifiés (tolérance ${TOLERANCE}°, îlots de moins de ${AIRE_MIN}°² écartés)`,
    },
    departements,
  };
  fs.writeFileSync(SORTIE, `${JSON.stringify(doc)}\n`);
  console.log(`✔ ${departements.length} départements, ${Math.round(fs.statSync(SORTIE).size / 1024)} Ko`);
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });

module.exports = { simplifie, anneaux, TOLERANCE };
