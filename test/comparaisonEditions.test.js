'use strict';
// Issue #680, partie 1 : différences calculées (sans LLM) entre une édition
// curée et la précédente — villes-étapes, cols, étendue des transcriptions.
const { test } = require('node:test');
const assert = require('node:assert');
const textes = require('../pipeline/textes');
const recits = require('../pipeline/recits');

const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s*\(.*?\)\s*/g, ' ').trim();

test('édition précédente : années sans Tour sautées', () => {
  assert.strictEqual(textes.editionPrecedente(1979), 1978);
  assert.strictEqual(textes.editionPrecedente(1947), 1939);
  assert.strictEqual(textes.editionPrecedente(1919), 1914);
});

test('1979 / 1978 : ensembles cohérents, transcriptions décrites', () => {
  const c = textes.comparaison(1979);
  assert.strictEqual(c.precedente, 1978);
  for (const [k, n, p, plus, moins, communs] of [['villes_etapes', 'nombre', 'nombre_precedente', 'nouvelles', 'absentes', 'communes'], ['cols', 'nombre', 'nombre_precedente', 'nouveaux', 'absents', 'communs']]) {
    const x = c[k];
    assert.strictEqual(x[n] - x[plus].length, x[communs], k);
    assert.strictEqual(x[p] - x[moins].length, x[communs], `${k} : communs vus des deux côtés`);
    const a = new Set(x[plus].map(fold));
    for (const v of x[moins]) assert.ok(!a.has(fold(v)), `${v} à la fois nouveau et absent`);
  }
  assert.deepStrictEqual(Object.keys(c.transcriptions).sort(), ['1978', '1979']);
  for (const t of Object.values(c.transcriptions)) {
    assert.strictEqual(t.complete, !!t.etapes_numerotees_au_programme && t.etapes_numerotees_transcrites >= t.etapes_numerotees_au_programme);
  }
});

// Relecture adverse : variantes de graphie d'un même lieu.
test('clé de lieu : articles, prépositions, ponctuation et précisions ignorés', () => {
  const k = textes.cleLieu;
  assert.strictEqual(k('Col du Soulor'), k('Col de Soulor'));
  assert.strictEqual(k('Alpe d\'Huez'), k('L\'Alpe d\'Huez'));
  assert.strictEqual(k('Mur-de-Grammont'), k('Mur de Grammont'));
  assert.strictEqual(k('Serre-Chevalier (Chantemerle)'), k('Serre Chevalier'));
  assert.notStrictEqual(k('Col du Soulor'), k('Col d\'Aubisque'));
  // Sur toutes les comparaisons : aucun lieu à la fois nouveau et absent
  // sous la même clé.
  const annees = Object.keys(recits.sources().itineraries).filter((y) => /^\d{4}$/.test(y));
  for (const y of annees) {
    const c = textes.comparaison(y);
    if (!c) continue;
    for (const [p, m] of [[c.villes_etapes.nouvelles, c.villes_etapes.absentes], [c.cols.nouveaux, c.cols.absents]]) {
      const s = new Set(m.map(k));
      for (const v of p) assert.ok(!s.has(k(v)), `${y} : ${v}`);
    }
  }
  const c61 = textes.comparaison(1961);
  assert.ok(!c61.cols.nouveaux.includes('Col du Soulor') && !c61.cols.absents.includes('Col de Soulor'));
});

test('première édition curée, ou précédente non curée : pas de comparaison', () => {
  const annees = Object.keys(recits.sources().itineraries).filter((y) => /^\d{4}$/.test(y)).sort();
  assert.strictEqual(textes.comparaison(annees[0]), null);
  assert.strictEqual(textes.comparaison(1903), null, 'édition non curée');
});

test('lecture : /api/recits/:année porte la comparaison', () => {
  const { recitsEtEdition } = require('../backend/routes/recits');
  assert.deepStrictEqual(recitsEtEdition(1979).comparaison, textes.comparaison(1979));
});

test('affichage : HTML échappé, transcription partielle signalée, rien sans comparaison', () => {
  global.EF = require('../frontend/common.js');
  const EFEdition = require('../frontend/edition.js');
  assert.strictEqual(EFEdition.comparaisonHtml(null), null);
  const c = {
    edition: 1979, precedente: 1978,
    transcriptions: { 1978: { etapes_numerotees_transcrites: 22, etapes_numerotees_au_programme: 22, complete: true }, 1979: { etapes_numerotees_transcrites: 23, etapes_numerotees_au_programme: 24, complete: false } },
    villes_etapes: { nombre: 2, nombre_precedente: 1, nouvelles: ['<img src=x onerror=1>'], absentes: [], communes: 1 },
    cols: { nombre: 0, nombre_precedente: 1, nouveaux: [], absents: ['Col du Tourmalet'], communs: 0 },
  };
  const h = EFEdition.comparaisonHtml(c);
  assert.doesNotMatch(h, /<img/);
  assert.match(h, /&lt;img/);
  assert.match(h, /Par rapport à <a href="edition\.html\?annee=1978">1978<\/a>/);
  assert.match(h, /Transcription partielle — 1979 : 23 étapes transcrites sur 24, un lieu « absent » peut figurer dans une étape non transcrite de 1979\./);
  c.transcriptions[1978].complete = false;
  assert.match(EFEdition.comparaisonHtml(c), /1978 : 22 étapes transcrites sur 22, un lieu « nouveau » peut figurer/);
  c.transcriptions[1978].complete = true;
  assert.match(h, /Villes-étapes de 1978 absentes : aucune\./);
  assert.match(h, /Nouveaux cols et côtes : aucun\./);
  assert.match(h, /Cols et côtes de 1978 absents \(1\)/);
  c.transcriptions[1979].complete = true;
  assert.doesNotMatch(EFEdition.comparaisonHtml(c), /partielle/);
});
