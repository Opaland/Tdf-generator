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
  // Lue avant le chargement de l'index (story 50.10), cherchée après.
  const lue = src.indexOf("const demande = EF.qs('q');");
  assert.ok(lue > 0 && lue < src.indexOf("EF.api('/api/passages')"), 'lecture de ?q= avant l\'index');
  assert.match(src.slice(lue, lue + 200), /getElementById\('q'\)\.value = demande/);
  const i = src.indexOf('const q = demande;');
  assert.ok(i > 0, 'recherche de ?q=');
  assert.match(src.slice(i, i + 300), /chercher\(q\)/);
  assert.match(src, /function chercher\(q\) \{\s+const m = EFPassages\.byName\(index\.places, q\);\s+show\(m,/);
});

// Story 46.7 (issue #923) : entrer par une année depuis l'accueil.
test('#923 frise des éditions : liens des années transcrites, états dits en texte, décennie récente d’abord', () => {
  const { friseAccueil } = require('../scripts/build-site');
  const f = friseAccueil([1951, 2026, 1989], { sansTour: [1915, 1940] });
  assert.match(f, /<a href="edition\.html\?annee=1989">1989<\/a>/);
  assert.doesNotMatch(f, /annee=1950/);
  assert.match(f, /<li class="a-venir"><span aria-hidden="true">1903<\/span><span class="sr-only">1903 : pas encore transcrite<\/span><\/li>/);
  assert.match(f, /<span class="sr-only">1940 : pas de Tour<\/span>/);
  assert.strictEqual((f.match(/<li class="annees-decennie">/g) || []).length, 13, 'de 1900 à 2020');
  assert.strictEqual((f.match(/<a href=/g) || []).length, 3);
  assert.ok(f.indexOf('Années 2020') < f.indexOf('Années 1900'), 'la plus récente d’abord');
  assert.ok(f.indexOf('>1903<') > 0 && f.indexOf('>1902<') < 0 && f.indexOf('>2027<') < 0, 'bornes : 1903 → dernière édition transcrite');
  // Relecture adverse : légende avant la frise, exemples tirés des données.
  assert.ok(f.indexOf('annees-legende') < f.indexOf('<ol class="annees">'), 'légende avant la frise');
  assert.match(f, /<span class="ok">2026<\/span> parcours transcrit village par village, en tout ou partie · <span>2025<\/span> pas encore transcrite · <span class="non">1940<\/span> pas de Tour\./);
  const pleine = friseAccueil([2001, 2002], { premiere: 2001, sansTour: [] });
  assert.doesNotMatch(pleine, /pas encore transcrite|pas de Tour/, 'pas d’état en légende sans année dans cet état');
  assert.strictEqual(friseAccueil([]), '');
  assert.strictEqual(friseAccueil(['<script>']), '', 'une année non entière ne passe pas');
});

test('#923 accueil généré : frise présente sans script, plus de tuiles en double, lien vers Explorer', () => {
  const itin = JSON.parse(fs.readFileSync(path.join(DIST, 'data', 'itineraries.json'), 'utf8'));
  assert.ok(itin.length > 0);
  for (const e of [itin[0], itin[itin.length - 1]]) assert.match(html, new RegExp(`<a href="edition\\.html\\?annee=${e.year}">${e.year}</a>`));
  assert.strictEqual((html.match(/<a href="edition\.html\?annee=\d{4}">/g) || []).length, itin.length, 'une année liée par édition transcrite');
  assert.doesNotMatch(html, /Explorer aussi|class="hub tiles"/);
  assert.match(html, /<a href="explorer\.html">/);
  assert.match(html, /<li class="a-venir">/, 'au moins une case « pas encore transcrite »');
  assert.match(html, /\.annees ol li a \{[^}]*min-height: 44px/, 'cible de 44 px sur le lien lui-même');
});
