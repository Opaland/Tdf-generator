'use strict';
// Palmarès de chaque édition (issue #767, story 44.3).
const os = require('os');
const path = require('path');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-palmares-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test } = require('node:test');
const assert = require('node:assert');
const P = require('../pipeline/palmares');
const { versPalmares } = require('../scripts/wikidata-palmares');
const { editionPage } = require('../pipeline/editionPages');

global.EF = require('../frontend/common.js');
const EFEdition = require('../frontend/edition.js');

const noms = (y) => Object.fromEntries(P.palmaresEdition(y).lignes.map((l) => [l.cle, l.vacant ? 'VACANT' : l.coureur.nom]));

test('1903 et 1910 : podium lu dans Wikidata, Q-id et lien par ligne', () => {
  assert.deepStrictEqual([noms(1903).vainqueur, noms(1903).deuxieme, noms(1903).troisieme], ['Maurice Garin', 'Lucien Pothier', 'Fernand Augereau']);
  assert.deepStrictEqual([noms(1910).vainqueur, noms(1910).deuxieme, noms(1910).troisieme], ['Octave Lapize', 'François Faber', 'Gustave Garrigou']);
  for (const l of P.palmaresEdition(1910).lignes) assert.strictEqual(l.coureur.url, `https://www.wikidata.org/wiki/${l.coureur.qid}`);
  assert.strictEqual(P.palmaresEdition(1910).source, 'https://www.wikidata.org/wiki/Q634350');
});

test('1999 : vainqueur vacant, jamais comblé par le 2e', () => {
  const n = noms(1999);
  assert.strictEqual(n.vainqueur, 'VACANT');
  assert.strictEqual(n.deuxieme, 'Alex Zülle');
  assert.strictEqual(n.montagne, 'Richard Virenque');
  const h = EFEdition.palmaresHtml(P.palmaresEdition(1999));
  assert.match(h, /<th scope="row">Vainqueur<\/th><td><em>place déclarée vacante<\/em>/);
  assert.doesNotMatch(h.split('2e du classement')[0], /Zülle/);
});

test('sans donnée : null, et pas de section', () => {
  assert.strictEqual(P.palmaresEdition(1915), null);
  assert.strictEqual(EFEdition.palmaresHtml(null), '');
  assert.strictEqual(P.palmaresEdition(1999, { editions: { 1999: { qid: 'Q1', vainqueur: { qid: 'Q2', nom: '<script>' } } } }), null);
});

test('editionPage porte le palmarès (1978) ; la construction lit le fichier versionné', () => {
  assert.strictEqual(editionPage(1978).palmares.lignes[0].coureur.nom, 'Bernard Hinault');
});

test('versPalmares : place vacante gardée ; deux titulaires différents écartés ; nom malformé écarté', () => {
  const b = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
  const E = 'http://www.wikidata.org/entity/';
  const { editions, rejets } = versPalmares([
    b({ l: '2005 Tour de France', ed: `${E}Q655118`, w: `${E}Q66666778`, wfr: 'non attribué', res: `${E}Q20882667`, fin: `${E}Q45123627` }),
    b({ l: '2005 Tour de France', ed: `${E}Q655118`, w: `${E}Q1`, wfr: 'Un', res: `${E}Q20883212` }),
    b({ l: '2005 Tour de France', ed: `${E}Q655118`, w: `${E}Q2`, wfr: 'Deux', res: `${E}Q20883212` }),
    b({ l: '2005 Tour de France', ed: `${E}Q655118`, w: `${E}Q3`, wfr: '<img onerror=x>', res: `${E}Q20883007` }),
  ]);
  assert.deepStrictEqual(editions['2005'], { qid: 'Q655118', vainqueur: { vacant: true } });
  assert.strictEqual(rejets.length, 2);
});

test('palmaresHtml : échappement, fiche du coureur pour un élément Wikidata seulement', () => {
  const h = EFEdition.palmaresHtml({ qid: 'Q1', source: 'https://www.wikidata.org/wiki/Q1', lignes: [
    { cle: 'vainqueur', libelle: '<b>V</b>', coureur: { nom: '<i>x</i>', url: 'https://www.wikidata.org/wiki/Q2' } },
    { cle: 'deuxieme', libelle: 'D', coureur: { nom: 'y', url: 'javascript:alert(1)' } },
  ] });
  assert.match(h, /&lt;b&gt;V&lt;\/b&gt;/);
  assert.match(h, /<a href="\/coureurs\.html\?id=Q2">&lt;i&gt;x&lt;\/i&gt;<\/a>/);
  assert.doesNotMatch(h, /javascript:/);
  assert.doesNotMatch(h, />y</, 'coureur sans élément Wikidata valide : ligne omise');
  assert.strictEqual(EFEdition.palmaresHtml({ source: 'https://evil.example/', lignes: [{ libelle: 'V', vacant: true }] }), '');
});

test('1985 : meilleur jeune rangé sous « rookie » dans Wikidata, repris (relecture adverse)', () => {
  assert.strictEqual(noms(1985).jeune, 'Fabio Parra');
});

test('note de place vacante seulement là où une place est vacante', () => {
  assert.match(EFEdition.palmaresHtml(P.palmaresEdition(1999)), /Place déclarée vacante par Wikidata/);
  assert.doesNotMatch(EFEdition.palmaresHtml(P.palmaresEdition(1978)), /vacante/);
});
