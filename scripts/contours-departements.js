'use strict';
// Contours des départements (story 44.9, issue #769) : lit la couche WFS
// ADMINEXPRESS-COG-CARTO de la Géoplateforme (IGN, Licence Ouverte 2.0),
// simplifie et écrit pipeline/data/departements_contours.json. Réseau, lancé
// à la main : node scripts/contours-departements.js [fichier-geojson-local]

const fs = require('fs');
const path = require('path');
const { simplifie } = require('../pipeline/geometrie');

const SORTIE = path.join(__dirname, '..', 'pipeline', 'data', 'departements_contours.json');
// Couche « CARTO », pas « CARTO PE » (petite échelle) : celle-ci, simplifiée,
// sortait Martigues, Calvi et le pont d'Oléron de tout département, et plaçait
// le Parc des Princes hors de Paris (relecture adverse de la story 44.9).
const COUCHE = 'ADMINEXPRESS-COG-CARTO.LATEST:departement';
const URL_WFS = 'https://data.geopf.fr/wfs?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature'
  + `&TYPENAMES=${COUCHE}&OUTPUTFORMAT=application/json&SRSNAME=CRS:84`;
/** Tolérance de simplification pour le comptage, en degrés (≈ 30 m). */
const TOLERANCE = 0.0004;
/** Îlots sous cette surface (degrés²) écartés, sauf l'anneau principal. */
const AIRE_MIN = 0.00005;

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
    geo = await httpJson(URL_WFS, { timeoutMs: 180000 });
  }
  const departements = geo.features.map((f) => ({
    code: f.properties.code_insee,
    nom: f.properties.nom_officiel,
    anneaux: anneaux(f.geometry),
  })).sort((a, b) => a.code.localeCompare(b.code));
  if (departements.length !== 101) throw new Error(`101 départements attendus, ${departements.length} lus`);
  const doc = {
    source: {
      titre: 'IGN — ADMIN EXPRESS COG CARTO (dernière édition publiée à la date de lecture)',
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

module.exports = { anneaux, TOLERANCE };
