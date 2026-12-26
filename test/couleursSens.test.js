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
// Vision daltonienne simulée (Machado et al., sévérité 1), en RVB linéaire.
const DALTO = {
  protanopie: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  'deutéranopie': [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
};
function oklabLin([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const vu = (hex, m) => { const c = rgb(hex).map(lin); return oklabLin(m.map((row) => Math.max(0, row[0] * c[0] + row[1] * c[1] + row[2] * c[2]))); };
const ecartDalto = (a, b, m) => Math.hypot(...vu(a, m).map((v, i) => v - vu(b, m)[i]));
const lum = (h) => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// CAT_COLORS n'est pas exporté : lu dans le source (cinq clés exigées plus bas).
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

test('vision daltonienne simulée : mieux qu’avant, entre types et face aux catégories', () => {
  const ANCIENS = { plaine: '#2e8b57', 'accidentée': '#e67e22', montagne: '#c0392b', clm: '#2980b9', 'clm par équipes': '#8e44ad' };
  const minima = (types, m) => {
    const v = Object.values(types);
    let tt = Infinity, tc = Infinity;
    for (let i = 0; i < v.length; i++) {
      for (let j = i + 1; j < v.length; j++) tt = Math.min(tt, ecartDalto(v[i], v[j], m));
      for (const c of Object.values(CATS)) tc = Math.min(tc, ecartDalto(v[i], c, m));
    }
    return { tt, tc };
  };
  for (const [nom, m] of Object.entries(DALTO)) {
    const avant = minima(ANCIENS, m);
    const apres = minima(EF.typeColors, m);
    assert.ok(apres.tt >= 0.08, `${nom}, entre types : ${apres.tt.toFixed(3)}`);
    assert.ok(apres.tc >= 0.05, `${nom}, type / catégorie : ${apres.tc.toFixed(3)}`);
    assert.ok(apres.tt > avant.tt && apres.tc > avant.tc, `${nom} : ${JSON.stringify({ avant, apres })}`);
  }
  // La simulation distingue : un rouge et un vert de même clarté se rapprochent.
  assert.ok(ecartDalto('#d7263d', '#5a8a00', DALTO['deutéranopie']) < ecart('#d7263d', '#5a8a00') / 2);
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
  // Repli d'un type inconnu : le gris de EF.typeColor, pas l'ancien rouge « montagne ».
  assert.match(src, /TYPE_COLORS\[st\.stage\.stage_type\] \|\| '#555'/);
  // Les fichiers qui colorent par type n'ont plus d'ancienne couleur de type.
  // (#c0392b reste ailleurs comme rouge de tracé générique, pas comme type.)
  for (const [f, re] of [['backend/exports.js', /#e67e22|#8a4208|#a52a1e/i], ['frontend/tourmap.js', /#e67e22|#8a4208|#a52a1e|#c0392b/i], ['frontend/editor.js', /#e67e22|#8a4208|#a52a1e/i]]) {
    assert.ok(!re.test(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')), `${f} garde une ancienne couleur de type`);
  }
});
