'use strict';
// Issue #706 : design system tenu. Aucune couleur hexadécimale hors de
// :root dans style.css (sauf #fff/#000) ; composants uniques ; plus de
// style= dans les pages, hormis l'état display:none basculé par le JS.
const fs = require('fs');
const path = require('path');
const { test } = require('node:test');
const assert = require('node:assert');

const FRONT = path.join(__dirname, '..', 'frontend');
const css = fs.readFileSync(path.join(FRONT, 'style.css'), 'utf8');
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

test('aucune couleur en dur hors de :root (sauf #fff/#000)', () => {
  const debut = css.indexOf(':root');
  const fin = css.indexOf('}', debut);
  const reste = sansCommentaires(css.slice(0, debut) + css.slice(fin + 1));
  const hors = [...reste.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0].toLowerCase())
    .filter((h) => !['#fff', '#ffffff', '#000', '#000000'].includes(h));
  assert.deepStrictEqual(hors, []);
});

test('chaque variable utilisée est définie dans :root', () => {
  const root = css.slice(css.indexOf(':root'), css.indexOf('}', css.indexOf(':root')));
  const definies = new Set([...root.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const utilisees = new Set([...sansCommentaires(css).matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
  for (const v of utilisees) assert.ok(definies.has(v), `${v} non définie`);
});

test('composants uniques : .tile, .swatch, .close-btn, .num/.txt', () => {
  for (const sel of ['.tile {', '.tiles {', '.swatch {', '.close-btn {', 'table.stats.aligne .num', 'table.stats.aligne .txt']) {
    assert.ok(css.includes(sel), `${sel} absent`);
  }
  // Anciennes variantes retirées.
  for (const old of ['.legend .sw ', '.explorer-legend-swatch', '#edition-stages :is(th, td):nth-child']) assert.ok(!css.includes(old), old);
  const build = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'build-site.js'), 'utf8');
  assert.doesNotMatch(build, /\.hub a\b|\.entrees a\b/, 'l’accueil refait encore .tile en ligne');
});

test('pages HTML : plus de style= hormis display:none', () => {
  for (const f of fs.readdirSync(FRONT).filter((x) => x.endsWith('.html'))) {
    const styles = [...fs.readFileSync(path.join(FRONT, f), 'utf8').matchAll(/\sstyle="([^"]*)"/g)].map((m) => m[1]);
    assert.deepStrictEqual(styles.filter((v) => v !== 'display:none'), [], f);
  }
});

test('EF.labelCells recopie .num de l’en-tête sur la cellule', () => {
  const EF = require('../frontend/common.js');
  const cls = () => { const set = new Set(); return { contains: (c) => set.has(c), add: (c) => set.add(c), set }; };
  const th = (num) => ({ textContent: 'x', classList: num ? { contains: (c) => c === 'num' } : cls(), setAttribute() {} });
  const ths = [th(false), th(true)];
  const tds = [{ colSpan: 1, dataset: {}, classList: cls(), setAttribute() {} }, { colSpan: 1, dataset: {}, classList: cls(), setAttribute() {} }];
  const tr = { parentNode: { tagName: 'TBODY' }, children: tds, setAttribute() {} };
  const table = { setAttribute() {}, querySelectorAll: (q) => (q === 'thead th' ? ths : [tr]) };
  EF.labelCells(table);
  assert.ok(!tds[0].classList.set.has('num'));
  assert.ok(tds[1].classList.set.has('num'));
});

// Relecture adverse : stage.js bascule le curseur du ruban 3D en ligne
// (grab ↔ grabbing) ; un !important dans la classe l'aurait figé.
test('classe du ruban 3D : curseur sans !important', () => {
  const regle = css.slice(css.indexOf('.ruban-3d {'), css.indexOf('}', css.indexOf('.ruban-3d {')));
  assert.match(regle, /cursor: grab/);
  assert.doesNotMatch(regle, /!important/);
});

// Colonnes numériques : mêmes colonnes que les anciennes règles nth-child
// (relecture adverse : rien n'empêchait un en-tête de perdre sa classe).
test('colonnes .num : celles des anciennes règles nth-child', () => {
  const ATTENDU = {
    'edition.html#edition-stages': [4, 5, 7], 'edition.html#edition-controle-table': [2, 3, 4], 'edition.html#stage-points': [1, 4],
    'tour.html#tour-stages': [1, 5, 6, 7, 8, 9, 11, 12], 'cols.html#cols-table': [3, 4, 5, 6, 7],
    'col.html#col-list-table': [2, 3, 4, 5, 6], 'col.html#col-passages': [1, 3, 4],
  };
  for (const [cle, cols] of Object.entries(ATTENDU)) {
    const [f, id] = cle.split('#');
    const html = fs.readFileSync(path.join(FRONT, f), 'utf8');
    const i = html.indexOf(`id="${id}"`);
    const tete = html.slice(i, html.indexOf('</thead>', i));
    const num = [...tete.matchAll(/<th\b([^>]*)>/g)].map((m, k) => (/class="[^"]*\bnum\b/.test(m[1]) ? k + 1 : 0)).filter(Boolean);
    assert.deepStrictEqual(num, cols, cle);
  }
  // Chaque tableau à colonnes .num repasse par EF.labelCells après rendu.
  for (const [f, id] of [['edition.js', 'edition-stages'], ['edition.js', 'edition-controle-table'], ['edition.js', 'stage-points'], ['tourmap.js', 'tour-stages'], ['cols.js', 'cols-table'], ['col.js', 'col-list-table'], ['col.js', 'col-passages']]) {
    assert.match(fs.readFileSync(path.join(FRONT, f), 'utf8'), new RegExp(`labelCells\\(document\\.getElementById\\('${id}'\\)\\)`), `${f} ${id}`);
  }
});
