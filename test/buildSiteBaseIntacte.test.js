'use strict';
// Revue de fin de routine du 28/12 : la correction des tunnels vaut pour le
// site construit, pas pour la base de l'utilisateur.
const os = require('os');
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { test, after } = require('node:test');
const assert = require('node:assert');

const ROOT = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-buildsite-base-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('build:site corrige les tunnels dans dist/ sans modifier la base', () => {
  const env = { ...process.env, ETAPEFORGE_DATA_DIR: path.join(dir, 'data'), ETAPEFORGE_OFFLINE: '1', ETAPEFORGE_DIST_DIR: path.join(dir, 'dist') };
  const db = `require(${JSON.stringify(path.join(ROOT, 'backend/db'))}).getDb()`;
  const run = (code) => execFileSync(process.execPath, ['-e', code], { env, encoding: 'utf8' });
  run(`
    const db = ${db};
    const eles = [1180, 1190, 1200, 1900, 2600, 3200, 3756, 3400, 2700, 2000, 1500, 1330, 1250, 1240, 1230];
    const id = db.prepare("INSERT INTO stages (name, state, checks) VALUES ('É', 'done', '{}')").run().lastInsertRowid;
    db.prepare("INSERT INTO tracks (stage_id, geojson, distance_m, router) VALUES (?, '{}', 3500, 'brouter')").run(id);
    const s = db.prepare('INSERT INTO elevation_samples (stage_id, idx, dist_m, lat, lon, ele_raw_m, ele_smooth_m) VALUES (?, ?, ?, 45.9, 6.9, ?, ?)');
    eles.forEach((e, i) => s.run(id, i, i * 250, e, e));
    db.prepare("INSERT INTO climbs (stage_id, name, start_km, end_km, summit_ele_m, max_gradient) VALUES (?, 'Côte', 0.5, 1.5, 3756, 99)").run(id);`);
  const sortie = execFileSync(process.execPath, [path.join(ROOT, 'scripts/build-site.js')], { env, encoding: 'utf8', timeout: 120000 });
  assert.match(sortie, /1 étape\(s\) au profil corrigé/, 'test non discriminant sans correction');
  const apres = JSON.parse(run(`const db = ${db}; console.log(JSON.stringify([db.prepare('SELECT max(ele_raw_m) m FROM elevation_samples').get().m, db.prepare('SELECT count(*) n FROM climbs').get().n]))`));
  assert.deepStrictEqual(apres, [3756, 1]);
});
