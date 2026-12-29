'use strict';
// Notes de transcription montrées au visiteur : repliées, sans renvoi interne
// (#1115, décision de Cédric du 29/12/2026).
const { test } = require('node:test');
const assert = require('node:assert');
const { noteEtapePublique: N } = require('../pipeline/notesPubliques');
const { editionIndex, editionPage } = require('../pipeline/editionPages');
const { pageEdition } = require('../pipeline/pagesLisibles');

const source = require('../pipeline/data/stage_itineraries.json');
const brutes = [];
(function visiter(o) {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o.towns) && typeof o.note === 'string') brutes.push(o.note);
  for (const k of Object.keys(o)) visiter(o[k]);
})(source);

test('renvois retirés, réserve et mesure gardées', () => {
  for (const [avant, apres] of [
    ['Gand → Deurle, 9,8 km pour 4 (règle 25, tronçon non mesuré).', 'Gand → Deurle, 9,8 km pour 4 (tronçon non mesuré).'],
    ['Boucle non tracée (règle 19).', 'Boucle non tracée.'],
    ['Un détour non nommé (règles 11, 20) ; (57,0 km en voiture pour 50,4, règle 20)', 'Un détour non nommé ; (57,0 km en voiture pour 50,4)'],
    ['Vers 253 (stage_towns : 258 km).', 'Vers 253 (la liste des étapes : 258 km).'],
    ['Hors tolérance avant le rejeu de la règle 4 (−5,3 %).', 'Hors tolérance avant la relecture (−5,3 %).'],
    ['Km relus (audit Mireille du 13/12, km 16 à 72), issue #801', 'Km relus (km 16 à 72),'],
    ['Côte (Nominatim) à 12 km', 'Côte (Nominatim) à 12 km'],
    ['Dans la tolérance depuis la reprise #551 : +5,0 %.', 'Dans la tolérance depuis la relecture : +5,0 %.'],
    ['Hors tolérance après tri (33.12) ; −5 % après 33.20', 'Hors tolérance après tri ; −5 % après la relecture'],
    ['lus ,5 comme les autres km', 'lus ,5 comme les autres km'],
  ]) assert.strictEqual(N(avant), apres);
  assert.strictEqual(N(null), null);
});

test('données réelles : aucun renvoi interne, aucune mesure perdue, parenthèses équilibrées', () => {
  assert.ok(brutes.length > 1000);
  const mesures = (t) => [...t.matchAll(/[−+]?\d+(?:,\d+)? ?(?:km|%|m\b)/g)].map((m) => m[0]);
  const solde = (t) => t.split('(').length - t.split(')').length;
  for (const n of brutes) {
    const o = N(n);
    assert.doesNotMatch(o, /règles? \d|#\d|Mireille|stage_towns|circuit_km|historic_routes|\.js\b|\(\s*\)|\(\s*[,;]|\b33\.\d/, o);
    assert.doesNotMatch(o, /(?<!\p{L})(?:la|le|la la|de le)(?=\s*[:;,(])/iu, o);
    assert.deepStrictEqual(mesures(o), mesures(n), n);
    assert.strictEqual(solde(o), solde(n), n);
  }
});

test('page d\'édition : la note est repliée et lisible sans script', () => {
  const y = editionIndex().map((e) => e.year).find((a) => editionPage(a).stages.some((s) => s.note));
  const page = editionPage(y);
  const { html } = pageEdition({ page, site: 'https://exemple.org' });
  const n = page.stages.filter((s) => s.note).length;
  assert.strictEqual((html.match(/<details class="note-transcription"><summary>Note de transcription<\/summary><p class="meta-line">/g) || []).length, n);
  assert.doesNotMatch(html, /règles? \d/);
});
