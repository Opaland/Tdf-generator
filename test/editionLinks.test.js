'use strict';
// Liens externes de chaque édition (issue #774, story 44.1).
const os = require('os');
const path = require('path');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-liens-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test } = require('node:test');
const assert = require('node:assert');
const L = require('../pipeline/editionLinks');
const { versEditions } = require('../scripts/build-edition-links');
const { editionPage } = require('../pipeline/editionPages');

global.EF = require('../frontend/common.js');
const EFEdition = require('../frontend/edition.js');

const curees = Object.keys(require('../pipeline/data/stage_itineraries.json').editions).filter((k) => /^\d{4}$/.test(k));

test('chaque édition curée a un Q-id, ou la mention « sans correspondance »', () => {
  assert.ok(curees.length > 30);
  for (const y of curees) {
    const l = editionPage(y).liens;
    if (l.qid) assert.match(l.qid, /^Q\d+$/, y);
    else assert.match(EFEdition.liensHtml(l), /Sans correspondance Wikidata/, y);
  }
  // Mesuré le 09/12/2026 : toutes en ont un.
  assert.ok(curees.every((y) => editionPage(y).liens.qid), 'une édition curée a perdu son Q-id');
});

test('toute URL est https, vers un hôte attendu ; PCS et FirstCycling en lien seulement', () => {
  const doc = require('../pipeline/data/edition_links.json');
  for (const y of Object.keys(doc.editions)) {
    for (const x of L.liensEdition(y).liens) {
      const u = new URL(x.url);
      assert.strictEqual(u.protocol, 'https:', x.url);
      assert.ok(L.HOTES.has(u.hostname), x.url);
      if (/procyclingstats|firstcycling/.test(u.hostname)) assert.strictEqual(x.note, 'lien seulement');
    }
  }
  const l1978 = L.liensEdition(1978).liens.map((x) => x.url);
  assert.ok(l1978.includes('https://fr.wikipedia.org/wiki/Tour_de_France_1978'));
  assert.ok(l1978.includes('https://commons.wikimedia.org/wiki/File:Route_of_the_1978_Tour_de_France.png'));
  assert.ok(l1978.includes('https://firstcycling.com/race.php?r=17&y=1978'));
});

test('le fichier ne garde que des identifiants, chacun conforme à son motif', () => {
  const doc = require('../pipeline/data/edition_links.json');
  for (const [y, e] of Object.entries(doc.editions)) {
    assert.match(y, /^\d{4}$/);
    for (const [k, v] of Object.entries(e)) {
      assert.ok(L.MOTIFS[k], `${y} : champ inattendu ${k}`);
      assert.match(v, L.MOTIFS[k], `${y} ${k}`);
    }
  }
});

test('une valeur malformée est refusée, à la construction comme à la lecture', () => {
  const b = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
  const { editions, rejets } = versEditions([b({
    ed: 'http://www.wikidata.org/entity/Q1', l: '1999 Tour de France',
    pcs: '12"><script>', fc: 'javascript:x', map: 'http://commons.wikimedia.org/wiki/Special:FilePath/a%2Fb.png',
    fr: 'https://fr.wikipedia.org/wiki/Tour_de_France_1999',
  })]);
  assert.deepStrictEqual(editions['1999'], { qid: 'Q1', wikipedia_fr: 'Tour de France 1999' });
  assert.strictEqual(rejets.length, 3);
  assert.deepStrictEqual(L.liensEdition(2000, { editions: { 2000: { qid: 'Q2', procyclingstats: '1 OR 1' } } }).liens.map((x) => x.libelle), ['Wikidata']);
  assert.deepStrictEqual(L.liensEdition(2000, { editions: {} }), { qid: null, liens: [] });
});

test('liensHtml : échappement, https seulement, mention sans correspondance', () => {
  const h = EFEdition.liensHtml({ qid: 'Q1', liens: [
    { libelle: '<b>x</b>', url: 'https://fr.wikipedia.org/wiki/A"onmouseover=1', note: 'lien seulement' },
    { libelle: 'piège', url: 'javascript:alert(1)//' },
    { libelle: 'clair', url: 'http://fr.wikipedia.org/wiki/A' },
  ] });
  assert.match(h, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.doesNotMatch(h, /javascript:|http:\/\/|"onmouseover/);
  assert.match(EFEdition.liensHtml({ qid: null, liens: [] }), /Sans correspondance Wikidata/);
  assert.strictEqual(EFEdition.liensHtml(undefined), '', 'sans champ liens : rien');
});

test('carte liée seulement si son nom porte l\'année de l\'édition (1908 : carte de 1907)', () => {
  const cartes = (y) => L.liensEdition(y).liens.filter((x) => /File:/.test(x.url));
  assert.strictEqual(cartes(1908).length, 0);
  assert.strictEqual(cartes(1978).length, 1);
  for (const y of Object.keys(require('../pipeline/data/edition_links.json').editions)) {
    for (const c of cartes(y)) assert.ok(decodeURIComponent(c.url).includes(y), c.url);
  }
});

test('versEditions : une URL mal encodée est écartée, sans arrêter la construction', () => {
  const r = versEditions([{ ed: { value: 'http://www.wikidata.org/entity/Q1' }, l: { value: '1999 Tour de France' }, fr: { value: 'https://fr.wikipedia.org/wiki/%E0%A4%A' } }]);
  assert.ok(r.editions['1999']);
});
