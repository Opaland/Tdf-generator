'use strict';
// GET /api/traces/climb-efforts (Epic 31.3) de bout en bout : deux imports
// réels de la même montée, à des allures différentes, + rendu frontend.

const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-efforts-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test, before, after } = require('node:test');
const assert = require('node:assert');

global.EF = { dec: (v) => (v == null ? v : String(v).replace('.', ',')), esc: (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') };
const { buildEffortRows, buildEffortRetime, formatEffort } = require('../frontend/traces.js');

let appServer;
let base;
before(async () => {
  const { app } = require('../backend/server');
  await new Promise((r) => (appServer = app.listen(0, '127.0.0.1', r)));
  base = `http://127.0.0.1:${appServer.address().port}`;
});
after(() => {
  appServer?.close();
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

// 1 km de plat, 4 km à 7 %, 1 km de plat ; vitesse constante (m/s).
function ride(speed, day) {
  const pts = [];
  for (let d = 0; d <= 6000; d += 20) {
    const ele = 400 + Math.max(0, Math.min(d, 5000) - 1000) * 0.07;
    pts.push({ lat: 45.2 + d / 111195, lon: 6.1, ele, time: new Date(Date.UTC(2026, 5, day, 8, 0, 0) + (d / speed) * 1000) });
  }
  return pts;
}

test('deux montées de la même côte : un groupe, deux temps cohérents avec les allures', async () => {
  const { importTrackAsStage } = require('../pipeline/importTrack');
  await importTrackAsStage(ride(4, 1), { name: 'Lente' });
  await importTrackAsStage(ride(5, 8), { name: 'Rapide' });
  const { climbs } = await (await fetch(`${base}/api/traces/climb-efforts`)).json();
  assert.strictEqual(climbs.length, 1, JSON.stringify(climbs));
  const [c] = climbs;
  assert.strictEqual(c.count, 2);
  assert.strictEqual(c.timedCount, 2);
  const [lente, rapide] = c.passages;
  assert.strictEqual(lente.stageName, 'Lente');
  // Même longueur de référence pour les deux : le rapport des temps est celui des allures.
  const ratio = lente.timeS / rapide.timeS;
  assert.ok(Math.abs(ratio - 5 / 4) < 0.02, `rapport ${ratio}`);
  assert.ok(Math.abs(lente.timeS - (c.refLengthKm * 1000) / 4) <= 60, `${lente.timeS} s pour ${c.refLengthKm} km à 4 m/s`);
  assert.strictEqual(c.bestTimeS, rapide.timeS);
});

test('buildEffortRows : textes échappés, meilleur temps marqué, raison lisible si pas de temps', () => {
  const html = buildEffortRows([{
    name: '<img src=x>', category: '3', summitEleM: 680, refLengthKm: 4, count: 2, timedCount: 1, bestTimeS: 900,
    passages: [
      { stageId: 1, stageName: '<b>A</b>', date: '2026-06-01', timeS: 900, reason: null },
      { stageId: 2, stageName: 'B', date: null, timeS: null, reason: 'sans-temps' },
    ],
  }]);
  assert.ok(!html.includes('<img') && !html.includes('<b>A</b>'));
  assert.match(html, /★/);
  assert.match(html, /pas de temps enregistré/);
  assert.match(html, /2 passages \(1 chronométré\)/);
});

test('formatEffort : à la seconde (31.4)', () => {
  assert.strictEqual(formatEffort(45), '45 s');
  assert.strictEqual(formatEffort(1085), '18 min 05 s');
  assert.strictEqual(formatEffort(3600 + 62), '1 h 01 min 02 s');
  assert.match(buildEffortRows([{ count: 1, timedCount: 1, bestTimeS: 1085, refLengthKm: 4, passages: [{ stageId: 1, stageName: 'A', timeS: 1085 }] }]), /18 min 05 s/);
});

test('buildEffortRetime : sorties sans temps listées une fois, échappées ; consigne sans risque (31.4)', () => {
  const p = (stageId, stageName, reason) => ({ stageId, stageName, timeS: null, reason });
  const climbs = [
    { passages: [p(1, '<i>A</i>', 'sans-temps'), p(2, 'Trouée', 'trou')] },
    { passages: [p(1, '<i>A</i>', 'sans-temps')] },
  ];
  const html = buildEffortRetime(climbs, true);
  assert.strictEqual(html.match(/stage\.html\?id=1"/g).length, 1);
  assert.ok(!html.includes('<i>') && !html.includes('Trouée'));
  // Ni cause affirmée, ni « fichier » seul (Strava, Suunto, lien).
  assert.ok(!/import ancien|leur fichier/.test(html), html);
  assert.match(html, /Strava/);
  assert.match(html, /seconde sortie/);
  assert.match(html, /matériel/);
  assert.match(html, /la plus haute des deux/);
  // Sans droit de supprimer : aucune consigne de suppression à suivre soi-même.
  const sansDroit = buildEffortRetime(climbs, false);
  assert.ok(!/supprimez|la plus haute/.test(sansDroit), sansDroit);
  assert.match(sansDroit, /administrateur/);
  assert.strictEqual(buildEffortRetime([{ passages: [p(2, 'x', 'trou')] }], true), '');
});

test('« Étapes existantes » : après un réimport, l\'ancienne sortie est au-dessus de la nouvelle (31.4)', async () => {
  const { importTrackAsStage } = require('../pipeline/importTrack');
  const ancienne = await importTrackAsStage(ride(4, 20), { name: 'Même nom' });
  const nouvelle = await importTrackAsStage(ride(4, 20), { name: 'Même nom' });
  const ids = (await (await fetch(`${base}/api/stages`)).json()).map((x) => x.id);
  assert.ok(ids.indexOf(Number(ancienne)) < ids.indexOf(Number(nouvelle)), ids.join(','));
});

test('sauvegarde JSON : elapsed_s fait l\'aller-retour, un texte est refusé sans rien toucher (31.4)', async () => {
  const times = async () => (await (await fetch(`${base}/api/traces/climb-efforts`)).json()).climbs[0].passages.map((x) => x.timeS);
  const avant = await times();
  const dump = await (await fetch(`${base}/api/backup/export`)).json();
  assert.ok(dump.tables.elevation_samples.some((s) => s.elapsed_s > 0));
  const restore = (tables) => fetch(`${base}/api/backup/import`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: true, tables }) });
  assert.strictEqual((await restore(dump.tables)).status, 200);
  assert.deepStrictEqual(await times(), avant);
  const forge = structuredClone(dump.tables);
  forge.elevation_samples[3].elapsed_s = '<img src=x onerror=alert(1)>';
  const r = await restore(forge);
  assert.strictEqual(r.status, 400);
  assert.match((await r.json()).error, /elapsed_s/);
  assert.deepStrictEqual(await times(), avant);
});
