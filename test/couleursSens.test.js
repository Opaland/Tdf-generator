'use strict';
// Une couleur, un sens (issue #708) : les types d'étape (EF.typeColors) et
// les catégories de col (CAT_COLORS de profile.js) ne se confondent pas.
// Écart mesuré dans OKLab (distance perceptuelle) : l'orange « accidentée »
// était à 0,04 de la catégorie 2, le rouge « montagne » à 0,05 de la 1.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const EF = require('../frontend/common.js');

const lin = (c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function oklab(hex) {
  const [r, g, b] = rgb(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const ecart = (a, b) => Math.hypot(...oklab(a).map((v, i) => v - oklab(b)[i]));
const lum = (h) => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// CAT_COLORS n'est pas exporté : lu dans le source, puis recoupé avec catStyle.
const profileSrc = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'profile.js'), 'utf8');
const CATS = Object.fromEntries([...profileSrc.match(/const CAT_COLORS = \{([^}]+)\}/)[1].matchAll(/(\w+): '(#[0-9a-f]{6})'/g)].map((m) => [m[1], m[2]]));
const SEUIL = 0.15;

test('la mesure distingue : repères connus de l’écart OKLab', () => {
  assert.ok(ecart('#000000', '#ffffff') > 0.99);
  assert.strictEqual(ecart('#3a3fa0', '#3a3fa0'), 0);
  // Les deux confusions de l'issue #708, avant correction.
  assert.ok(ecart('#e67e22', '#f08c00') < 0.06 && ecart('#c0392b', '#d7263d') < 0.06);
});

test('chaque type d’étape est à au moins 0,15 de chaque catégorie de col', () => {
  assert.deepStrictEqual(Object.keys(CATS).sort(), ['1', '2', '3', '4', 'HC']);
  const Profile = require('../frontend/profile.js');
  assert.ok(Profile.CAT_RANK, 'profile.js chargé');
  assert.deepStrictEqual(Object.keys(EF.typeColors), ['plaine', 'accidentée', 'montagne', 'clm', 'clm par équipes']);
  for (const [t, ct] of Object.entries(EF.typeColors)) {
    for (const [c, cc] of Object.entries(CATS)) {
      assert.ok(ecart(ct, cc) >= SEUIL, `${t} ${ct} / cat. ${c} ${cc} : ${ecart(ct, cc).toFixed(3)}`);
    }
  }
});

test('deux types d’étape ne se confondent pas entre eux', () => {
  const t = Object.entries(EF.typeColors);
  for (let i = 0; i < t.length; i++) {
    for (let j = i + 1; j < t.length; j++) {
      assert.ok(ecart(t[i][1], t[j][1]) >= SEUIL, `${t[i][0]} / ${t[j][0]} : ${ecart(t[i][1], t[j][1]).toFixed(3)}`);
    }
  }
});

test('variantes de texte : 4,5:1 sur blanc, carte, fond et en-tête de tableau ; même teinte que le tracé', () => {
  assert.deepStrictEqual(Object.keys(EF.typeTextColors), Object.keys(EF.typeColors));
  for (const [t, c] of Object.entries(EF.typeTextColors)) {
    for (const fond of ['#ffffff', '#fffdf8', '#f6f1e7', '#ead9b0']) {
      assert.ok(contraste(c, fond) >= 4.5, `${t} ${c} sur ${fond} : ${contraste(c, fond).toFixed(2)}`);
    }
    // Le texte reste de la famille de son tracé, pas de celle d'un autre type.
    const proche = Object.entries(EF.typeColors).sort((a, b) => ecart(c, a[1]) - ecart(c, b[1]))[0][0];
    assert.strictEqual(proche, t, `texte « ${t} » plus proche du tracé « ${proche} »`);
  }
});

test('export HTML d’un tour : la table du site, pas une copie', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'backend', 'exports.js'), 'utf8');
  assert.match(src, /const TYPE_COLORS = require\('\.\.\/frontend\/common\.js'\)\.typeColors;/);
  assert.match(src, /const TYPE_COLORS = \$\{JSON\.stringify\(TYPE_COLORS\)\};/);
  // Plus aucune couleur de type en dur dans le dépôt servi.
  for (const f of ['backend/exports.js', 'frontend/tourmap.js', 'frontend/editor.js']) {
    const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.ok(!/#e67e22|#8a4208|#a52a1e/i.test(s), `${f} garde une ancienne couleur de type`);
  }
});
