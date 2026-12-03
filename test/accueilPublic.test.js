'use strict';
// Issue #691 : l'accueil public est l'entrée d'un site d'histoire du Tour —
// plus de « démo », un champ commune, trois entrées (éditions, cols, passé
// chez moi), mention d'indépendance dès le premier écran ; la commande
// d'installation seulement dans un encart en bas de l'accueil, captures
// repliées. Construction dans son propre processus (CLAUDE.md règle 4).
const os = require('os');
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { test, before, after } = require('node:test');
const assert = require('node:assert');

const ROOT = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-accueil-'));
const DIST = path.join(dir, 'dist');
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let html;

before(() => {
  const env = { ...process.env, ETAPEFORGE_DATA_DIR: path.join(dir, 'data'), ETAPEFORGE_OFFLINE: '1', ETAPEFORGE_DIST_DIR: DIST };
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/build-site.js')], { env, stdio: 'pipe', timeout: 120000 });
  html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
});

test('plus de « démo » dans le titre ni le h1', () => {
  const titre = html.match(/<title>([^<]*)<\/title>/)[1];
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1];
  assert.doesNotMatch(titre, /démo/i);
  assert.doesNotMatch(h1, /démo/i);
  assert.match(titre + h1, /Tour de France/);
});

test('champ commune vers passages.html, et les trois entrées', () => {
  assert.match(html, /<form[^>]*action="passages\.html"[^>]*>[\s\S]*?<input[^>]*name="q"/);
  for (const page of ['edition.html', 'col.html', 'passages.html']) assert.match(html, new RegExp(`href="${page.replace('.', '\\.')}"`), page);
});

test('indépendance vis-à-vis d’ASO dans le premier écran (avant les entrées)', () => {
  const i = html.search(/non affilié à ASO/);
  assert.ok(i > 0 && i < html.indexOf('class="entrees tiles"'), 'mention avant les entrées');
});

test('commande d’installation seulement dans l’encart en bas, captures repliées', () => {
  const encart = html.indexOf('id="creer-ses-etapes"');
  assert.ok(encart > html.indexOf('class="entrees tiles"'), 'encart après les entrées');
  assert.ok(html.indexOf('git clone') > encart, 'commande dans l’encart');
  assert.doesNotMatch(html.slice(0, encart), /git clone|npm (install|run|start)/);
  const caps = [...html.matchAll(/<img class="cap"/g)].map((m) => m.index);
  const det = html.indexOf('<details', encart);
  assert.ok(caps.length && caps.every((i) => i > det && i < html.indexOf('</details>', det)), 'captures dans un <details>');
});

test('plus de bandeau sur les autres pages : seul le « quoi de neuf » passe par insererBandeau', () => {
  const src = fs.readFileSync(path.join(ROOT, 'frontend/common.js'), 'utf8');
  assert.doesNotMatch(src, /git clone/);
  // Une définition et un seul appel (checkReleaseNotes, éditeur local) :
  // un bandeau rajouté sur le site public, quel que soit son texte, en
  // ajouterait un (relecture adverse).
  assert.strictEqual((src.match(/EF\.insererBandeau\(/g) || []).length, 1);
  const appel = src.lastIndexOf('EF.insererBandeau(');
  assert.ok(appel > src.indexOf('async checkReleaseNotes('), 'appel dans checkReleaseNotes');
});

test('captures chargées seulement à l’ouverture (loading=lazy)', () => {
  const caps = [...html.matchAll(/<img class="cap"[^>]*>/g)].map((m) => m[0]);
  assert.ok(caps.length);
  for (const c of caps) assert.match(c, /loading="lazy"/);
});

test('passages.html lance la recherche reçue en ?q= (formulaire de l’accueil)', () => {
  global.EF = require('../frontend/common.js');
  const src = fs.readFileSync(path.join(ROOT, 'frontend/passages.js'), 'utf8');
  const i = src.indexOf("const q = EF.qs('q');");
  assert.ok(i > 0, 'lecture de ?q=');
  assert.match(src.slice(i, i + 300), /EFPassages\.byName\(index\.places, q\)/);
});
