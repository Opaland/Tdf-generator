'use strict';
// Issue #684 : GPX d'une étape téléchargeable sur le site public — tracé
// simplifié (Douglas-Peucker), écart introduit et écart à la distance
// officielle écrits dans les métadonnées.
const { test } = require('node:test');
const assert = require('node:assert');
const { simplifier, longueurM, stageToGpx } = require('../backend/exports');
const { haversine } = require('../pipeline/geo');

/** Distance d'un point au tracé simplifié (segments), en mètres. */
function ecartMax(orig, simple) {
  let max = 0;
  for (const p of orig) {
    let best = Infinity;
    for (let i = 1; i < simple.length; i++) {
      const a = simple[i - 1];
      const b = simple[i];
      for (let t = 0; t <= 1; t += 0.001) best = Math.min(best, haversine(p, { lat: a.lat + t * (b.lat - a.lat), lon: a.lon + t * (b.lon - a.lon) }));
    }
    max = Math.max(max, best);
  }
  return max;
}

const zigzag = Array.from({ length: 400 }, (_, i) => ({ lat: 45 + i * 0.0005, lon: 6 + Math.sin(i / 7) * 0.002 + (i % 2 ? 0.00003 : 0), ele: 500 + i }));

test('simplification : moins de points, écart ≤ tolérance, extrémités gardées', () => {
  const s = simplifier(zigzag, 10);
  assert.ok(s.length < zigzag.length / 2, `${s.length} points`);
  assert.deepStrictEqual([s[0], s[s.length - 1]], [zigzag[0], zigzag[zigzag.length - 1]]);
  // Échantillonnage du segment au millième : marge d’un mètre au plus.
  assert.ok(ecartMax(zigzag, s) <= 11, `écart ${ecartMax(zigzag, s)}`);
  assert.ok(Math.abs(longueurM(s) - longueurM(zigzag)) / longueurM(zigzag) < 0.01);
  // Sans tolérance ou trop peu de points : inchangé.
  assert.deepStrictEqual(simplifier(zigzag, 0), zigzag);
  assert.deepStrictEqual(simplifier(zigzag.slice(0, 2), 10), zigzag.slice(0, 2));
});

function etape() {
  const samples = zigzag.map((p, i) => ({ idx: i, dist_m: i * 56, lat: p.lat, lon: p.lon, ele_raw_m: p.ele }));
  return {
    stage: { name: 'Étape 1 : A → B', official_distance_km: 20, generated_distance_km: 22.4 },
    edition: { name: 'Tour de France 1978', year: 1978, source: JSON.stringify({ liste_etapes: 'en.wikipedia.org — « 1978 Tour de France » (CC BY-SA)' }) },
    samples, waypoints: [{ lat: 45, lon: 6, label: 'A <b>', kind: 'start' }], climbs: [],
    track: { geojson: { geometry: { coordinates: zigzag.map((p) => [p.lon, p.lat]) } } },
  };
}

test('GPX publié : métadonnées (édition, écart, simplification, source), texte échappé', () => {
  const gpx = stageToGpx(etape(), { simplifierM: 10 });
  assert.match(gpx, /Édition : Tour de France 1978 \(1978\)\./);
  assert.match(gpx, /écart à la distance officielle \(20,0 km\) : \+12,0 %/);
  assert.match(gpx, /Tracé simplifié pour le téléchargement : \d+ points sur 400, écart au tracé routé de 10 m au plus/);
  assert.match(gpx, /Liste des étapes : en\.wikipedia\.org/);
  assert.match(gpx, /<name>A &lt;b&gt;<\/name>/);
  assert.ok((gpx.match(/<trkpt /g) || []).length < 200);
  // Sans option : tous les points, pas de mention de simplification (export local inchangé).
  const plein = stageToGpx(etape());
  assert.strictEqual((plein.match(/<trkpt /g) || []).length, 400);
  assert.doesNotMatch(plein, /simplifié/);
});
