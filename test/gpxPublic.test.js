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
  assert.match(gpx, /Tracé simplifié pour le téléchargement : \d+ points sur 400, écart au tracé d'origine d'environ 10 m au plus à l'horizontale et 5 m en altitude/);
  assert.match(gpx, /Liste des étapes : en\.wikipedia\.org/);
  assert.match(gpx, /<name>A &lt;b&gt;<\/name>/);
  assert.ok((gpx.match(/<trkpt /g) || []).length < 200);
  // Sans option : tous les points, pas de mention de simplification (export local inchangé).
  const plein = stageToGpx(etape());
  assert.strictEqual((plein.match(/<trkpt /g) || []).length, 400);
  assert.doesNotMatch(plein, /simplifié/);
});

// Relecture adverse #684.
const { simplifier: simp } = require('../backend/exports');
const dplus = (pts) => pts.reduce((a, p, i) => a + (i && p.ele > pts[i - 1].ele ? p.ele - pts[i - 1].ele : 0), 0);

test('simplification en altitude : une montée en ligne droite garde son profil', () => {
  const droite = Array.from({ length: 601 }, (_, i) => ({ lat: 45 + i * 0.0005, lon: 6, ele: i <= 300 ? i * 5 : (600 - i) * 5 }));
  const s = simp(droite, 10);
  assert.ok(s.length >= 3, `${s.length} points`);
  assert.ok(Math.abs(dplus(s) - dplus(droite)) <= 10, `D+ ${dplus(s)} au lieu de ${dplus(droite)}`);
});

test('GPX : un trou du tracé (zone masquée) coupe le segment', () => {
  const e = etape();
  const c = e.track.geojson.geometry.coordinates;
  // Trou de 2 km au milieu : les points 150 à 199 retirés.
  e.track.geojson.geometry.coordinates = c.filter((_, i) => i < 150 || i >= 200);
  e.samples = e.samples.filter((_, i) => i < 150 || i >= 200);
  const gpx = stageToGpx(e, { simplifierM: 10 });
  assert.strictEqual((gpx.match(/<trkseg>/g) || []).length, 2);
});

test('GPX d’une trace importée : pas présentée comme une reconstitution', () => {
  const e = etape();
  e.track.router = 'trace';
  const gpx = stageToGpx(e, { simplifierM: 10 });
  assert.match(gpx, /Trace enregistrée \(GPS\), pas un tracé reconstitué\./);
  assert.doesNotMatch(gpx, /Tracé reconstitué/);
});

test('GPX : plafond de points, tolérance relevée et écrite', () => {
  // Zigzag de ±15 m à chaque point : à 10 m, rien ne se simplifie
  // (6 000 points : le pire cas est quadratique, 20 000 prenaient 30 s).
  const dense = Array.from({ length: 6000 }, (_, i) => ({ lat: 45 + i * 0.0001, lon: 6 + (i % 2 ? 0.0004 : 0) }));
  const e = etape();
  e.track.geojson.geometry.coordinates = dense.map((p) => [p.lon, p.lat]);
  e.samples = dense.map((p, i) => ({ idx: i, dist_m: i * 11, lat: p.lat, lon: p.lon, ele_raw_m: 500 }));
  const gpx = stageToGpx(e, { simplifierM: 10 });
  assert.ok((gpx.match(/<trkpt /g) || []).length <= 4000);
  assert.match(gpx, /d'environ (20|40|80|160) m au plus/);
});
