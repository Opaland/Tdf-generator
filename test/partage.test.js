'use strict';
// Story 44.8 (issue #779) : pages de partage OpenGraph et sitemap.
const { test } = require('node:test');
const assert = require('node:assert');
const { descriptionEdition, descriptionCol, pagesPartage, sitemapXml } = require('../pipeline/partage');

const ED = { year: 1953, stages: 22, points: 686, placed: 529, checked: 20, within: 14 };
const HOSTILE = { id: 'col-x', name: 'Col "<script>alert(1)</script>" & co', kind: 'col', passages: [{ year: 1953 }, { year: 1960 }, { year: 1953 }] };

const meta = (html, prop) => {
  const m = new RegExp(`<meta (?:property|name)="${prop}" content="([^"]*)">`).exec(html);
  return m && m[1];
};

test('description d’édition tirée de l’index, sans contrôle inventé', () => {
  assert.strictEqual(descriptionEdition(ED), 'Tour de France 1953 : 22 étapes transcrites village par village depuis les profils publiés, 686 points de passage, dont 529 placés sur la carte ; 14 des 20 étapes contrôlées par routage sont dans la tolérance.');
  assert.match(descriptionEdition({ ...ED, stages: 1, checked: 0, within: 0 }), /1 étape transcrite .* aucune étape n’est encore contrôlée/);
});

test('description de col : passages comptés, années distinctes et triées', () => {
  assert.match(descriptionCol(HOSTILE), /: 3 passages du Tour de France de 1953 à 1960,/);
  assert.match(descriptionCol({ ...HOSTILE, name: 'Côte de Laffrey', passages: [{ year: 1970 }] }), /^Côte de Laffrey : 1 passage du Tour de France en 1970,/);
  // Une seule venue : son étape (deux « Côte de Mane » en 2008, #1109).
  assert.match(descriptionCol({ name: 'Côte de Mane', passages: [{ year: 2008, stage: '9' }] }), /en 2008 \(étape 9\),/);
});

test('une page par édition et par col, balises OpenGraph absolues, cible interactive', () => {
  const pages = pagesPartage({ editions: [ED], cols: [HOSTILE], site: 'https://exemple.test/site' });
  assert.deepStrictEqual(pages.map((p) => p.chemin), ['partage/edition-1953.html', 'partage/col-col-x.html']);
  const [ed, col] = pages.map((p) => p.html);
  assert.strictEqual(meta(ed, 'og:url'), 'https://exemple.test/site/partage/edition-1953.html');
  assert.strictEqual(meta(ed, 'og:image'), 'https://exemple.test/site/icons/partage.png');
  assert.strictEqual(meta(ed, 'og:title'), 'Tour de France 1953, village par village');
  assert.strictEqual(meta(ed, 'og:description'), descriptionEdition(ED));
  assert.match(ed, /<link rel="canonical" href="https:\/\/exemple\.test\/site\/partage\/edition-1953\.html">/);
  assert.match(ed, /<meta http-equiv="refresh" content="0; url=\.\.\/edition\.html\?annee=1953">/);
  assert.match(ed, /<a class="btn" href="\.\.\/edition\.html\?annee=1953">Voir le parcours de 1953<\/a>/);
  assert.match(col, /url=\.\.\/col\.html\?id=col-x"/);
  // Ni « de Le Cratère » ni « de Col » : le nom après deux-points (#1109).
  const [, ancienne] = pagesPartage({ editions: [], cols: [{ ...HOSTILE, name: 'Le Cratère', alias: ['cratere'] }] }).map((p) => p.html);
  for (const h of [pagesPartage({ editions: [], cols: [{ ...HOSTILE, name: 'Le Cratère' }] })[0].html, ancienne]) assert.match(h, />Voir les passages : Le Cratère<\/a>/);
  assert.doesNotMatch(ed + col, /<script/);
});

test('nom de col hostile : échappé partout, jamais de balise injectée', () => {
  const [, col] = pagesPartage({ editions: [ED], cols: [HOSTILE] }).map((p) => p.html);
  assert.doesNotMatch(col, /<script|alert\(1\)<\/script>/);
  assert.match(col, /Col &quot;&lt;script&gt;alert\(1\)&lt;\/script&gt;&quot; &amp; co/);
  const id = pagesPartage({ editions: [], cols: [{ ...HOSTILE, id: 'a"b<c' }] })[0];
  assert.strictEqual(id.chemin, 'partage/col-a%22b%3Cc.html');
  assert.doesNotMatch(id.html, /id=a"b|<c/);
});

test('sitemap : XML conforme, URL absolues et échappées', () => {
  const xml = sitemapXml(['', 'edition.html', 'partage/col-a%26b.html', 'x.html?a=1&b=2'], 'https://exemple.test/site/');
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  const locs = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
  assert.deepStrictEqual(locs, ['https://exemple.test/site/', 'https://exemple.test/site/edition.html', 'https://exemple.test/site/partage/col-a%26b.html', 'https://exemple.test/site/x.html?a=1&amp;b=2']);
  assert.doesNotMatch(xml.replace(/&amp;/g, ''), /&/);
});

test('garde réseau : générer les pages et le sitemap ne fait aucune requête', () => {
  const vrai = global.fetch;
  let appels = 0;
  global.fetch = () => { appels++; throw new Error('requête réseau interdite à la construction'); };
  try {
    const pages = pagesPartage({ editions: [ED], cols: [HOSTILE], site: 'https://exemple.test/site' });
    sitemapXml(pages.map((p) => p.chemin), 'https://exemple.test/site');
  } finally {
    global.fetch = vrai;
  }
  assert.strictEqual(appels, 0);
});
