'use strict';
// Tunnels : l'altitude de la chaussée, pas celle de la montagne (issue #729,
// story 44.23). Profils synthétiques, à l'échelle des cas publiés.
const os = require('os');
const path = require('path');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-tunnels-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test } = require('node:test');
const assert = require('node:assert');
const T = require('../pipeline/tunnels');
const { runChecks } = require('../pipeline/checks');

const profil = (eles, pas = 250) => eles.map((ele, i) => ({ dist: i * pas, ele }));
// Fréjus réduit : 3 km, montagne à +700 m, têtes à 1 200 et 1 250 m.
const MONTAGNE = [1180, 1190, 1200, 1320, 1480, 1650, 1820, 1900, 1810, 1650, 1480, 1330, 1250, 1240, 1230];

test('tunnel : têtes trouvées, altitude en ligne droite entre elles, rien d’autre ne bouge', () => {
  const pts = profil(MONTAGNE);
  const t = T.detecterTunnels(pts);
  assert.deepStrictEqual(t.map((x) => [x.de, x.a, x.longueurM]), [[2, 12, 2500]]);
  const e = T.altitudesDansTunnels(pts, t);
  assert.strictEqual(e[7], 1225);
  assert.deepStrictEqual([e.slice(0, 3), e.slice(12)], [MONTAGNE.slice(0, 3), MONTAGNE.slice(12)]);
  assert.strictEqual(Math.max(...e), 1250);
});

test('même tunnel au pas de 100 m, et dans l’autre sens', () => {
  const fin = [];
  for (let i = 0; i + 1 < MONTAGNE.length; i++) for (let k = 0; k < 5; k++) fin.push(MONTAGNE[i] + ((MONTAGNE[i + 1] - MONTAGNE[i]) * k) / 5);
  assert.strictEqual(T.detecterTunnels(profil(fin, 50)).length, 1);
  assert.strictEqual(T.detecterTunnels(profil([...MONTAGNE].reverse())).length, 1);
});

test('vrai col, même raide : jamais touché', () => {
  // 20 % sur tout le col : plus dur que n'importe quelle route du Tour.
  const col = [500, 550, 600, 650, 700, 750, 800, 750, 700, 650, 600, 550, 500];
  assert.deepStrictEqual(T.detecterTunnels(profil(col)), []);
  // Un col à 8 % encadré de deux erreurs ponctuelles d'altimétrie.
  const encadre = [500, 580, 520];
  for (let i = 0; i < 12; i++) encadre.push(520 + 20 * i);
  for (let i = 12; i >= 0; i--) encadre.push(520 + 20 * i);
  encadre.push(600, 520);
  assert.ok(T.detecterTunnels(profil(encadre)).every((x) => x.longueurM <= 750), 'le col reste');
});

test('ni bosse de moins de 80 m, ni montée sans redescente, ni vallée, ni trou d’altimétrie', () => {
  for (const e of [[100, 100, 170, 100, 100], [100, 200, 300, 400, 500, 600], [500, 400, 300, 400, 500], [100, null, 300, null, 100], []]) assert.deepStrictEqual(T.detecterTunnels(profil(e)), []);
  // Têtes à des niveaux sans rapport : pas une chaussée.
  assert.deepStrictEqual(T.detecterTunnels(profil([100, 100, 300, 500, 400, 400])), []);
});

test('sentier ou segment interpolé vers un col : pas un tunnel', () => {
  const pts = profil(MONTAGNE);
  const t = T.detecterTunnels(pts);
  const garde = (o) => T.ecarterSentiers(t, pts, o).length;
  assert.strictEqual(garde({}), 1);
  assert.strictEqual(garde({ surfaceStretches: [{ fromM: 0, toM: 9000, highway: 'primary' }] }), 1);
  assert.strictEqual(garde({ surfaceStretches: [{ fromM: 1000, toM: 2000, highway: 'path' }] }), 0);
  assert.strictEqual(garde({ approxSegments: [{ fromM: 2900, toM: 3500 }] }), 0);
  assert.strictEqual(garde({ approxSegments: [{ fromM: 3100, toM: 3500 }] }), 1);
});

test('tunnel sous un col routier : le col reste, plafonné à son altitude, et la fiche le dit', () => {
  // Envalira : têtes à 2 115 et 2 092 m, terrain à 2 445 m, col à 2 408 m.
  const eles = [2100, 2115, 2200, 2290, 2380, 2445, 2380, 2290, 2200, 2092, 2080];
  const la = (lat, lon) => eles.map((ele, i) => ({ dist: i * 250, ele, lat, lon: lon + i * 0.003 }));
  const sous = T.profilTunnels(la(42.5445, 1.704), {});
  assert.deepStrictEqual(sous.tunnels.map((t) => t.col), [{ nom: 'Port d’Envalira', ele: 2408 }]);
  assert.deepStrictEqual(sous.eles, eles.map((e) => Math.min(e, 2408)));
  const ailleurs = T.profilTunnels(la(42.7, 1.704), {});
  assert.strictEqual(ailleurs.tunnels[0].col, null);
  assert.strictEqual(Math.max(...ailleurs.eles), 2115);
  const it = runChecks({ stage: {}, distanceM: 1e4, waypointsOnTrack: [], climbs: [], tunnels: sous.tunnels }).items.find((i) => i.id === 'tunnels');
  assert.strictEqual(it.status, 'warn');
  assert.match(it.detail, /Port d’Envalira \(2408 m\).*à reprendre/);
});

test('contrôles de l’étape : tunnel dit avec ses km ; aucun sans donnée', () => {
  const base = { stage: {}, distanceM: 10000, waypointsOnTrack: [], climbs: [] };
  const item = (tunnels) => runChecks({ ...base, tunnels }).items.find((i) => i.id === 'tunnels');
  assert.match(item([{ fromM: 500, toM: 3000, col: null }]).detail, /^km 0,5–3(,0)? : .*ligne droite/);
  assert.strictEqual(item([]).detail, 'aucun repéré');
  assert.strictEqual(item(undefined), undefined);
});

test('reprise : une étape au profil faux revient une fois, avec ses points', async () => {
  const { getDb } = require('../backend/db');
  const { reprendreTout, aReprendre } = require('../scripts/reprendre-mal-placees');
  const db = getDb();
  const ed = db.prepare("INSERT INTO editions (year, name) VALUES (1994, 'T')").run().lastInsertRowid;
  const id = db.prepare("INSERT INTO stages (edition_id, stage_order, name, date, state) VALUES (?, 1, 'Étape 1 : A → B', '1994-07-02', 'done')").run(ed).lastInsertRowid;
  const wp = db.prepare("INSERT INTO waypoints (stage_id, idx, label, kind, lat, lon, geocode) VALUES (?, ?, ?, 'via', ?, 6, '{\"source\":\"geopf\"}')");
  wp.run(id, 0, 'A', 45);
  wp.run(id, 1, 'B', 45.1);
  profil(MONTAGNE).forEach((p, i) => db.prepare('INSERT INTO elevation_samples (stage_id, idx, dist_m, lat, lon, ele_raw_m, ele_smooth_m) VALUES (?, ?, ?, 45, 6, ?, ?)').run(id, i, p.dist, p.ele, p.ele));
  assert.deepStrictEqual(aReprendre(db).map((s) => [s.id, s.oublier, s.motif]), [[id, false, '1 tunnel(s) au profil faux']]);
  assert.deepStrictEqual(await reprendreTout(db, { log: () => {} }), { reprises: 1, restent: 0, echecs: [] });
  assert.deepStrictEqual(db.prepare('SELECT lat FROM waypoints WHERE stage_id = ? ORDER BY idx').all(id).map((w) => w.lat), [45, 45.1]);
});

test('reprise : arrêtée avant le délai du job, elle garde le fait et continue au lancement suivant', async () => {
  const { getDb } = require('../backend/db');
  const { reprendreTout, aReprendre } = require('../scripts/reprendre-mal-placees');
  const db = getDb();
  const ed = db.prepare("INSERT INTO editions (year, name) VALUES (1995, 'T')").run().lastInsertRowid;
  for (let n = 1; n <= 10; n++) {
    const id = db.prepare("INSERT INTO stages (edition_id, stage_order, name, date, state) VALUES (?, ?, 'Étape : A → B', '1995-07-02', 'done')").run(ed, n).lastInsertRowid;
    profil(MONTAGNE).forEach((p, i) => db.prepare('INSERT INTO elevation_samples (stage_id, idx, dist_m, lat, lon, ele_raw_m, ele_smooth_m) VALUES (?, ?, ?, 45, 6, ?, ?)').run(id, i, p.dist, p.ele, p.ele));
  }
  const total = aReprendre(db).length;
  assert.strictEqual(total, 10);
  let t = 1e12;
  const vues = [];
  const generer = async (id) => { vues.push(id); t += 60000; db.prepare(`UPDATE stages SET state = 'done', checks = '[{"id":"tunnels"}]' WHERE id = ?`).run(id); };
  const lignes = [];
  const un = await reprendreTout(db, { generer, minutes: 3, maintenant: () => t, log: (l) => lignes.push(l) });
  assert.ok(un.reprises >= 3 && un.reprises < 10, `${un.reprises} reprises`);
  assert.deepStrictEqual([un.restent, un.echecs], [10 - un.reprises, []]);
  assert.match(lignes.at(-2), /^::warning::.*arrêt après 3 min : \d+ étape\(s\) non commencée/);
  const deux = await reprendreTout(db, { generer, log: () => {} });
  assert.deepStrictEqual([deux.reprises, deux.restent], [un.restent, 0]);
  assert.strictEqual(new Set(vues).size, vues.length, 'aucune étape refaite');
});

test('reprise : une étape déjà commencée qui ne finit pas est abandonnée, son ancien tracé rendu', async () => {
  const { getDb } = require('../backend/db');
  const { reprendreTout } = require('../scripts/reprendre-mal-placees');
  const db = getDb();
  const ed = db.prepare("INSERT INTO editions (year, name) VALUES (1996, 'T')").run().lastInsertRowid;
  const id = db.prepare("INSERT INTO stages (edition_id, stage_order, name, date, state) VALUES (?, 1, 'Étape : A → B', '1996-07-02', 'done')").run(ed).lastInsertRowid;
  profil(MONTAGNE).forEach((p, i) => db.prepare('INSERT INTO elevation_samples (stage_id, idx, dist_m, lat, lon, ele_raw_m, ele_smooth_m) VALUES (?, ?, ?, 45, 6, ?, ?)').run(id, i, p.dist, p.ele, p.ele));
  const generer = (n) => { db.prepare("UPDATE stages SET state = 'running' WHERE id = ?").run(n); return new Promise(() => {}); };
  const lignes = [];
  const r = await reprendreTout(db, { generer, minutes: 0.0005, grace: 0.0005, log: (l) => lignes.push(l) });
  assert.deepStrictEqual(r, { reprises: 0, restent: 1, echecs: [id] });
  assert.strictEqual(db.prepare('SELECT state FROM stages WHERE id = ?').get(id).state, 'done');
  assert.ok(lignes.some((l) => /trop longue, abandonnée/.test(l)));
  db.prepare('DELETE FROM stages WHERE id = ?').run(id);
});

test('reprise : la ligne de commande transmet le délai et refuse ce qu’elle ne comprend pas', async () => {
  const { principal, lireArguments } = require('../scripts/reprendre-mal-placees');
  const vus = [];
  const reprise = (rep) => async (_, o) => { vus.push(o.minutes); return rep; };
  assert.strictEqual(await principal(['--minutes', '240'], { reprise: reprise({ reprises: 3, restent: 1, echecs: [9] }) }), 0);
  assert.strictEqual(await principal([], { reprise: reprise({ reprises: 0, restent: 1, echecs: [9] }) }), 1);
  assert.deepStrictEqual(vus, [240, Infinity]);
  for (const args of [['--minutes'], ['--minutes', 'x'], ['--minutes=240'], ['--minute', '240']]) assert.throws(() => lireArguments(args), /nombre positif|inconnu/);
});

test('workflow : la reprise s’arrête, étapes en cours comprises, au moins 30 minutes avant le délai du job', () => {
  const y = require('fs').readFileSync(require('path').join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  const reprise = Number(/reprendre-mal-placees\.js --minutes (\d+)/.exec(y)[1]);
  assert.ok(Number(/timeout-minutes: (\d+)/.exec(y)[1]) - reprise - require('../scripts/reprendre-mal-placees').GRACE_MIN >= 30);
});
