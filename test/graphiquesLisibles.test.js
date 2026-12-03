'use strict';
// Issue #703 : profils lisibles sur téléphone — texte d'au moins 11 px
// rendus (viewBox à la largeur réelle, 1 unité = 1 px), légende de la bande
// de pente, titre de côte qui tient dans le graphique.
const { test } = require('node:test');
const assert = require('node:assert');
global.EF = require('../frontend/common.js');
const P = require('../frontend/profile.js');

const tailles = (svg) => [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));

test('viewBox à la largeur du conteneur (1 unité = 1 px), bornée', () => {
  assert.strictEqual(P.responsiveWidth(301, 1040), 301);
  assert.strictEqual(P.responsiveWidth(1118, 1080), 1080);
  assert.strictEqual(P.responsiveWidth(200, 1040), 280);
  assert.strictEqual(P.responsiveWidth(0, 1040), 1040);
});

test('aucun texte sous 11 unités dans un profil de côte ni d’étape (hors mini-profil)', () => {
  const climb = { name: 'Côte de Lannemezan-la-Très-Longue-Montée', category: '2', length_km: 4.2, avg_gradient: 6.1, max_gradient: 9.8,
    start_km: 10, end_km: 14.2, start_ele_m: 400, summit_ele_m: 656,
    km_blocks: [{ fromM: 0, toM: 1000, ele0: 400, ele1: 460, gradient: 6 }, { fromM: 1000, toM: 4200, ele0: 460, ele1: 656, gradient: 6.1 }] };
  for (const width of [301, 1040]) {
    const svg = P.renderClimbSVG(climb, { width, height: 300 });
    assert.ok(tailles(svg).length && Math.min(...tailles(svg)) >= 11, `côte ${width} : ${Math.min(...tailles(svg))}`);
  }
  const prof = Array.from({ length: 50 }, (_, i) => ({ d: i * 1000, e: 400 + i * 20 }));
  const etape = P.renderProfileSVG({ profile: prof, climbs: [], waypoints: [], stage: {} }, { width: 320, height: 260 });
  assert.ok(Math.min(...tailles(etape)) >= 11);
  const mini = P.renderProfileSVG({ profile: prof, climbs: [], waypoints: [], stage: {} }, { width: 340, height: 90, mini: true });
  assert.ok(mini.length > 0, 'mini-profil inchangé (vignettes de carte)');
});

test('titre de côte trop long : raccourci dans le graphique, nom complet en <title>', () => {
  const climb = { name: 'Côte de Lannemezan-la-Très-Longue-Montée-du-Plateau', category: '2', length_km: 4.2, avg_gradient: 6.1, max_gradient: 9.8,
    start_km: 10, end_km: 14.2, start_ele_m: 400, summit_ele_m: 656, km_blocks: [{ fromM: 0, toM: 4200, ele0: 400, ele1: 656, gradient: 6.1 }] };
  const svg = P.renderClimbSVG(climb, { width: 301, height: 300 });
  assert.match(svg, /<title>Côte de Lannemezan-la-Très-Longue-Montée-du-Plateau — 4,2 km/);
  assert.match(svg, /…<\/text>/);
});

test('légende de la bande de pente sous le profil 2D', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'frontend', 'stage.js'), 'utf8');
  const i = src.indexOf('function profileLegendHtml');
  assert.match(src.slice(i, i + 1200), /< 5 %.*5–8 %.*8–10 %.*> 10 %/s);
});

// Relecture adverse #703 : trois cols rapprochés — les obliques parallèles
// ne se recouvrent pas, aucun nom ne doit disparaître ; un nom réellement
// omis reste en infobulle du repère ; un HC passe avant une 4e catégorie.
function profil(km) {
  const profile = [];
  for (let k = 0; k <= km; k++) profile.push({ d: k * 1000, e: 300 + Math.round(400 * Math.sin(k / 8) ** 2), r: 300, lat: 45, lon: 6 });
  return profile;
}
const col = (name, km, cat, ele) => ({ name, end_km: km, summit_ele_m: ele, category: cat, start_km: km - 5, length_km: 5 });
const noms = (svg) => [...svg.matchAll(/<text class="som"[^>]*>(?:<title>[^<]*<\/title>)?([^<]*)<\/text>/g)].map((m) => m[1]);

test('cols rapprochés : obliques parallèles toutes gardées', () => {
  const svg = P.renderProfileSVG({ stage: {}, climbs: [col('Col Alpha', 60, '2', 700), col('Col Beta', 70, '2', 750), col('Col Gamma', 80, '2', 800)], waypoints: [], profile: profil(200) }, { width: 1080, height: 300 });
  const n = noms(svg).join(' | ');
  for (const c of ['Alpha', 'Beta', 'Gamma']) assert.match(n, new RegExp(c), `Col ${c} absent : ${n}`);
});

test('nom omis faute de place : infobulle sur le repère, le HC est gardé', () => {
  const climbs = [col('Côte de la Petite Colline Très Longue', 100, '4', 700), col('Col du Grand Sommet Très Long Aussi', 100.3, 'HC', 702)];
  const svg = P.renderProfileSVG({ stage: {}, climbs, waypoints: [], profile: profil(200) }, { width: 330, height: 300 });
  const n = noms(svg).join(' | ');
  assert.match(n, /Grand Sommet|Col du/, `HC absent : ${n}`);
  for (const c of climbs) {
    const affiche = noms(svg).some((t) => c.name.startsWith(t.replace(/….*$/, '')));
    if (!affiche) assert.ok(svg.includes(`<title>${c.name} (${c.summit_ele_m} m)</title></line>`), `${c.name} perdu sans infobulle`);
  }
});
