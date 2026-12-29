'use strict';
// Issue #1131 : chaque vainqueur d'étape mène à sa fiche par identifiant
// Wikidata, même quand les sources le nomment autrement.
const { test } = require('node:test');
const assert = require('node:assert');

const S = require('../scripts/wikidata-liens-vainqueurs');
const F = require('../pipeline/vainqueursFiches');
const { editionPage, vainqueurEtape, victoireRetiree } = require('../pipeline/editionPages');
const { coureurs } = require('../pipeline/coureurs');
const E = require('../frontend/edition.js');
global.EF = require('../frontend/common.js');
const towns = require('../pipeline/data/stage_towns.json').editions;

test('relevé : crédité de l’étape et porteur du nom, sinon rien', () => {
  const noms = S.versNoms([
    { w: { value: 'http://www.wikidata.org/entity/Q1' }, n: { value: 'Philippa York' } },
    { w: { value: 'http://www.wikidata.org/entity/Q1' }, n: { value: 'Robert Millar (cyclist)' } },
    { w: { value: 'http://www.wikidata.org/entity/Q2' }, n: { value: 'Autre Coureur' } },
  ]);
  const editions = { 1983: { category: 'hommes', stages: [{ number: 10, winner: 'Robert Millar (GBR)' }, { number: 11, winner: 'Robert Millar (GBR)' }] } };
  const doc = { coureurs: { Q1: { victoires: [[1983, 'étape 10']] }, Q2: { victoires: [[1983, 'étape 11']] } } };
  assert.deepStrictEqual(S.assembler(editions, doc, noms), { 1983: { 'Robert Millar': 'Q1' } });
  // Ressemblance seule (« Millar ») : rien.
  editions[1983].stages[0].winner = 'R. Millar (GBR)';
  assert.deepStrictEqual(S.assembler(editions, doc, noms), {});
});

const vainqueur = (annee, cle) => editionPage(annee).stages.find((s) => s.key === cle).vainqueur.coureurs[0];

test('page d’édition : lié sous deux noms, le nom de la source reste affiché', () => {
  const fiche = new Map(coureurs().coureurs.map((c) => [c.id, c.nom]));
  const millar = vainqueur(1983, '10');
  assert.strictEqual(millar.nom, 'Robert Millar');
  assert.strictEqual(fiche.get(millar.id), 'Philippa York');
  assert.match(E.vainqueurHtml({ coureurs: [millar] }), new RegExp(`<a href="/coureurs\\.html\\?id=${millar.id}">Robert Millar</a>`));
  assert.doesNotMatch(E.vainqueurHtml({ coureurs: [{ nom: 'X', id: '"><i>' }] }), /<a|<i>/);
});

test('désaccord entre sources (1904) : aucun lien', () => {
  const r = F.avecFiches([{ nom: 'Maurice Garin' }], 1904, '1', F.clesEtapes(towns['1904'].stages));
  assert.strictEqual(r[0].id, undefined);
});

test('1967 : le prologue et l’étape 1 de Wikidata sont les étapes 1a et 1b', () => {
  const cles = F.clesEtapes(towns['1967'].stages);
  assert.ok(F.avecFiches([{ nom: 'Walter Godefroot' }], 1967, '1b', cles)[0].id);
});

test('toutes les victoires du Tour : les non liées sont listées une à une', () => {
  const sans = [];
  let total = 0;
  for (const [y, e] of Object.entries(towns)) {
    if (e.category !== 'hommes') continue;
    const cles = F.clesEtapes(e.stages);
    e.stages.forEach((s, i) => {
      const dechu = victoireRetiree({ year: Number(y) }, s.number, s.winner);
      const v = vainqueurEtape(s.winner);
      // Victoires retirées : Wikidata ne les crédite plus, la page les barre.
      if (!v || !v.coureurs || dechu) return;
      for (const c of F.avecFiches(v.coureurs, Number(y), cles[i], cles)) {
        total++;
        if (!c.id) sans.push(`${y}/${cles[i]} ${c.nom}`);
      }
    });
  }
  assert.ok(total > 2000, String(total));
  assert.deepStrictEqual(sans, [
    // Les sources ne nomment pas le même vainqueur.
    '1904/1 Maurice Garin', '1904/2 Hippolyte Aucouturier', '1904/3 Hippolyte Aucouturier',
    '1904/4 Lucien Pothier', '1904/5 Hippolyte Aucouturier', '1904/6 Hippolyte Aucouturier',
    '1907/2 Louis Trousselier',
    // Une équipe, écrite comme un coureur.
    '1985/3 La Vie Claire',
    // Wikidata ne dit pas de quelle étape il s'agit.
    '2003/10 Jakob Piil',
  ]);
});

test('page à lire : le lien de la fiche part de partage/', () => {
  const { pageEdition } = require('../pipeline/pagesLisibles');
  const { html } = pageEdition({ page: editionPage(1983), site: 'https://exemple.test/' });
  const id = vainqueur(1983, '10').id;
  assert.ok(html.includes(`href="../coureurs.html?id=${id}">Robert Millar</a>`));
  assert.ok(!html.includes('href="/coureurs.html'));
});
