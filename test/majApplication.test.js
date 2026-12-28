'use strict';
// Stories 52.2 et 52.3 : installation proposée, nouvelle version signalée
// sans jamais recharger seul, empreinte du contenu publié.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const EF = require('../frontend/common.js');
const { versionPubliee } = require('../pipeline/versionPubliee');

test('empreinte : stable à contenu égal, différente dès qu’un fichier change, version.json ignoré', (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ef-version-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  fs.mkdirSync(path.join(d, 'data'));
  fs.writeFileSync(path.join(d, 'data', 'a.json'), '1');
  const a = versionPubliee(d);
  fs.writeFileSync(path.join(d, 'version.json'), 'x');
  assert.deepStrictEqual(versionPubliee(d), a);
  assert.strictEqual(a.version, require('../package.json').version);
  assert.match(a.build, /^[0-9a-f]{16}$/);
  fs.writeFileSync(path.join(d, 'data', 'a.json'), '2');
  assert.notStrictEqual(versionPubliee(d).build, a.build);
});

test('suivi : la première lecture fait référence, seul un changement est signalé, une fois', async () => {
  let publie = { version: '2.1.0', build: 'aaa' };
  const vus = [];
  const suivi = EF.suiviVersion({
    lire: async () => publie,
    signaler: (avant, apres) => vus.push([avant.build, apres.build]),
  });
  await suivi.verifier();
  await suivi.verifier();
  assert.strictEqual(vus.length, 0);
  publie = { version: '2.1.0', build: 'bbb' };
  await suivi.verifier();
  await suivi.verifier();
  assert.deepStrictEqual(vus, [['aaa', 'bbb']]);
  publie = { version: '2.2.0', build: 'ccc' };
  await suivi.verifier();
  assert.strictEqual(vus.length, 2);
});

test('suivi : réseau en panne ou réponse malformée, rien n’est signalé', async () => {
  const reponses = [() => { throw new Error('réseau'); }, () => null, () => ({ build: 3 }), () => ({ build: 'a' }), () => ({})];
  const vus = [];
  const suivi = EF.suiviVersion({ lire: async () => reponses.shift()(), signaler: () => vus.push(1) });
  for (let i = 0; i < 5; i++) await suivi.verifier();
  assert.strictEqual(vus.length, 0);
});

test('bandeau : les 3 points d’un nouveau numéro, échappés ; sinon la seule mise à jour', () => {
  const notes = [{ version: '2.2.0', resume: ['<b>un</b>', 'deux', 'trois'] }];
  const nouveau = EF.majHtml({ version: '2.1.0' }, { version: '2.2.0' }, notes, true);
  assert.match(nouveau, /Le site a été mis à jour[\s\S]*&lt;b&gt;un&lt;\/b&gt;[\s\S]*Recharger[\s\S]*Plus tard/);
  const meme = EF.majHtml({ version: '2.2.0' }, { version: '2.2.0' }, notes, false);
  assert.match(meme, /L’application a été mise à jour/);
  assert.doesNotMatch(meme, /deux/);
});

test('installation : rien si déjà installée, indication sur iPhone, bouton si le navigateur le permet', () => {
  const win = (ua, installee = false) => ({ navigator: { userAgent: ua }, matchMedia: () => ({ matches: installee }) });
  assert.strictEqual(EF.installationHtml(win('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)', true), null), '');
  assert.match(EF.installationHtml(win('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'), null), /Sur l’écran d’accueil/);
  assert.match(EF.installationHtml(win('Mozilla/5.0 (X11; Linux)'), {}), /<button[^>]*installer-btn"/);
  assert.strictEqual(EF.installationHtml(win('Mozilla/5.0 (X11; Linux)'), null), '');
});

test('site construit : service worker, identité de l’application et empreinte publiés', (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ef-pwa-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const dist = path.join(tmp, 'dist');
  execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'build-site.js')],
    { env: { ...process.env, ETAPEFORGE_DATA_DIR: path.join(tmp, 'data'), ETAPEFORGE_DIST_DIR: dist }, stdio: 'pipe', timeout: 120000 });
  assert.ok(fs.existsSync(path.join(dist, 'sw.js')));
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dist, 'manifest.json'), 'utf8')).id, '/Tdf-generator/');
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(dist, 'version.json'), 'utf8')), versionPubliee(dist));
});

test('serveur : /version.json sans cache', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ef-srv-'));
  const script = `
    const { app } = require(${JSON.stringify(path.join(__dirname, '..', 'backend', 'server.js'))});
    const s = app.listen(0, '127.0.0.1', async () => {
      const r = await fetch('http://127.0.0.1:' + s.address().port + '/version.json');
      console.log(JSON.stringify([r.status, r.headers.get('cache-control'), await r.json()]));
      s.close(); process.exit(0);
    });`;
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const out = execFileSync(process.execPath, ['-e', script], { env: { ...process.env, ETAPEFORGE_DATA_DIR: tmp }, encoding: 'utf8', timeout: 60000 });
  const [status, cache, corps] = JSON.parse(out.trim().split('\n').pop());
  assert.strictEqual(status, 200);
  assert.strictEqual(cache, 'no-store');
  assert.deepStrictEqual(corps, versionPubliee(path.join(__dirname, '..', 'frontend')));
});

test('iPad qui s’annonce « Macintosh » : l’indication s’affiche ; un Mac n’en a pas', () => {
  const EF = require('../frontend/common.js');
  const ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15';
  const win = (points) => ({ navigator: { userAgent: ua, maxTouchPoints: points }, matchMedia: () => ({ matches: false }) });
  assert.match(EF.installationHtml(win(5), null), /Sur l’écran d’accueil/);
  assert.strictEqual(EF.installationHtml(win(0), null), '');
});
