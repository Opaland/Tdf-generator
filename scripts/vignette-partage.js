'use strict';
// Image de partage du site (`og:image`, issue #347) : 1200 × 630, écrite dans
// frontend/icons/partage.png. Elle montre les villes de départ et d'arrivée
// de stage_towns.json (Wikipédia, coordonnées IGN et OpenStreetMap) sur les
// contours IGN, sans lieu traversé ni tracé tirés des profils du Dico du
// Tour, dont le statut reste à confirmer (NOTICE.md).
//
//   node scripts/vignette-partage.js
//   E2E_CHROMIUM=/opt/pw-browsers/chromium node scripts/vignette-partage.js
//
// À la main seulement : le rendu dépend des polices de la machine.

const fs = require('node:fs');
const path = require('node:path');
const { LARGEUR, HAUTEUR } = require('../pipeline/imagePartage');
const { retenue } = require('../pipeline/donneesOuvertes');

const SORTIE = path.join(__dirname, '..', 'frontend', 'icons', 'partage.png');
const CARTE = { x: 610, y: 25, taille: 560 };

/** Villes-étapes, une fois chacune, avec leur nombre d'accueils : ni position
 * douteuse, ni position corrigée d'après un profil (`retenue`). Tour masculin seul : le texte de l'image parle du Tour. */
function villesEtapes(donnees) {
  const vues = new Map();
  for (const e of Object.values(donnees.editions)) {
    if (e.category !== 'hommes') continue;
    for (const s of e.stages) {
      for (const v of [s.start, s.finish]) {
        if (!v || !Number.isFinite(v.lat) || !Number.isFinite(v.lon) || v.confidence === 'douteux' || retenue(v)) continue;
        const cle = `${v.lat.toFixed(2)},${v.lon.toFixed(2)}`;
        const deja = vues.get(cle);
        if (deja) deja.n += 1;
        else vues.set(cle, { lat: v.lat, lon: v.lon, n: 1 });
      }
    }
  }
  return [...vues.values()];
}

/** SVG de l'image. Projection plate, corrigée à la latitude moyenne. */
function svgVignette(villes, departements) {
  const metropole = departements.filter((d) => !/^97/.test(d.code));
  const pts = metropole.flatMap((d) => d.anneaux.flat());
  const k = Math.cos((46.5 * Math.PI) / 180);
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [lon, lat] of pts) {
    x0 = Math.min(x0, lon * k); x1 = Math.max(x1, lon * k);
    y0 = Math.min(y0, lat); y1 = Math.max(y1, lat);
  }
  const ech = CARTE.taille / Math.max(x1 - x0, y1 - y0);
  const px = (lon, lat) => [CARTE.x + (lon * k - x0) * ech, CARTE.y + (y1 - lat) * ech];
  const contours = metropole.flatMap((d) => d.anneaux)
    .map((a) => `M${a.map(([lon, lat]) => px(lon, lat).map((v) => v.toFixed(1)).join(' ')).join('L')}Z`).join('');
  const points = villes.map((v) => ({ n: v.n, p: px(v.lon, v.lat) }))
    // Les villes hors du cadre de la carte (départs à l'étranger) sont omises.
    .filter(({ p: [x, y] }) => x >= CARTE.x && x <= LARGEUR - 15 && y >= 15 && y <= HAUTEUR - 45)
    .map(({ n, p: [x, y] }) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${Math.min(9, 2.2 + Math.sqrt(n) * 0.7).toFixed(1)}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LARGEUR}" height="${HAUTEUR}" viewBox="0 0 ${LARGEUR} ${HAUTEUR}">
<rect width="100%" height="100%" fill="#16243a"/>
<path d="${contours}" fill="#22344f" stroke="#3a4f70" stroke-width="0.8" stroke-linejoin="round"/>
<g fill="#ffd320" fill-opacity="0.85">${points}</g>
<g font-family="Inter, 'Segoe UI', system-ui, sans-serif" fill="#fff">
<text x="60" y="92" font-size="34" font-weight="800"><tspan fill="#ffd320">Étape</tspan>Forge</text>
<g font-size="66" font-weight="800"><text x="60" y="240">Le Tour est-il</text><text x="60" y="318">passé chez</text><text x="60" y="396">vous ?</text></g>
<g font-size="28" fill="#d6dce6"><text x="60" y="466">Cherchez votre commune, un col,</text><text x="60" y="504">une édition. Gratuit, sans compte.</text></g>
<g font-size="15" fill="#9fb0c8"><text x="60" y="576">Points : villes de départ et d’arrivée (Wikipédia, CC BY-SA).</text><text x="60" y="598">© IGN, © OpenStreetMap contributors. Non affilié à ASO.</text></g>
</g></svg>`;
}

async function main() {
  const lire = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'pipeline', 'data', f), 'utf8'));
  const svg = svgVignette(villesEtapes(lire('stage_towns.json')), lire('departements_contours.json').departements);
  const { chromium } = require('playwright');
  const navigateur = await chromium.launch(process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {});
  try {
    const page = await navigateur.newPage({ viewport: { width: LARGEUR, height: HAUTEUR } });
    await page.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`);
    await page.screenshot({ path: SORTIE });
  } finally {
    await navigateur.close();
  }
  console.log(`✔ ${path.relative(process.cwd(), SORTIE)} : ${fs.statSync(SORTIE).size} octets`);
}

if (require.main === module) main().catch((e) => { console.error(e); process.exitCode = 1; });

module.exports = { villesEtapes, svgVignette };
