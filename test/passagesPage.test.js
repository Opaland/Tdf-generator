'use strict';
// « Passé chez moi » sur le site statique (story 41.7, issue #633) :
// recherche par nom et par position faite dans le navigateur.
const { test } = require('node:test');
const assert = require('node:assert');
global.EF = require('../frontend/common.js');
const P = require('../frontend/passages.js');

const PLACES = [
  ['Saint-Gervais-les-Bains', 45.8921, 6.7121, 'ville', [[1966, '19', 0, 1]]],
  ['Gervais', 46.0, 6.0, 'ville', [[1980, '3', 12.5, 0]]],
  ['Col du Galibier', 45.064, 6.4078, 'col', [[1970, '10', 120, 1], [1965, '17', 98, 1]]],
  ['Saint-Étienne', 45.4397, 4.3872, 'ville', [[1975, '8', 0, 1]]],
];

test('fold : accents, casse et ponctuation ignorés', () => {
  assert.strictEqual(P.fold('Saint-Étienne  '), 'saint etienne');
  assert.strictEqual(P.fold('Col de l’Iseran'), 'col de l iseran');
});

test('par nom : mot entier en tête, nom exact puis début de nom puis le reste', () => {
  assert.deepStrictEqual(P.byName(PLACES, 'gervais').map((m) => m.place[0]), ['Gervais', 'Saint-Gervais-les-Bains']);
  assert.deepStrictEqual(P.byName(PLACES, 'saint etienne').map((m) => m.place[0]), ['Saint-Étienne']);
  assert.deepStrictEqual(P.byName(PLACES, 'galib').map((m) => m.place[0]), ['Col du Galibier']);
  // pas au milieu d'un mot
  assert.deepStrictEqual(P.byName(PLACES, 'ervais'), []);
  assert.deepStrictEqual(P.byName(PLACES, 'a'), []);
});

test('autour d’un point : rayon respecté, plus proche d’abord', () => {
  const m = P.near(PLACES, 45.9, 6.7, 30);
  assert.deepStrictEqual(m.map((x) => x.place[0]), ['Saint-Gervais-les-Bains']);
  assert.ok(m[0].distance < 2);
  assert.deepStrictEqual(P.near(PLACES, 45.9, 6.7, 100).map((x) => x.place[0]), ['Saint-Gervais-les-Bains', 'Gervais', 'Col du Galibier']);
  assert.ok(Math.abs(P.km(45, 6, 46, 6) - 111.2) < 0.2);
});

test('lignes : un passage par ligne, années croissantes, km non imprimé « ≈ », lien vers l’étape', () => {
  const rows = P.rows(P.byName(PLACES, 'galibier'));
  assert.deepStrictEqual(rows.map((r) => r.year), [1965, 1970]);
  const html = P.rowHtml(rows[0]);
  assert.ok(html.includes('href="/edition.html?annee=1965&amp;etape=17"'));
  assert.ok(html.includes('(col)'));
  assert.ok(P.rowHtml(P.rows(P.byName(PLACES, 'gervais'))[0]).includes('≈ 12,5'));
  const evil = P.rowHtml({ label: '<img src=x onerror=1>', kind: 'ville', distance: 1.26, year: 1965, stage: '"><b>', km: 3, printed: true });
  assert.ok(!evil.includes('<img') && !evil.includes('"><b>'));
  assert.ok(evil.includes('1,3 km'));
});

// Relecture adverse : rang « début de nom », bord du rayon, « St », homonymes.
test('rangs : identique, puis début de nom, puis mot plus loin', () => {
  const pl = [['Bains', 0, 0, 'ville', []], ['Saint-Gervais-les-Bains', 0, 0, 'ville', []], ['Bains-les-Bains', 0, 0, 'ville', []]];
  assert.deepStrictEqual(P.byName(pl, 'bains').map((m) => m.place[0]), ['Bains', 'Bains-les-Bains', 'Saint-Gervais-les-Bains']);
});

test('« St » et « Ste » trouvent « Saint » et « Sainte »', () => {
  assert.deepStrictEqual(P.byName(PLACES, 'St Gervais').map((m) => m.place[0]), ['Saint-Gervais-les-Bains']);
  assert.strictEqual(P.fold('Ste-Marie'), 'sainte marie');
  assert.strictEqual(P.fold('Stade'), 'stade');
  assert.strictEqual(P.fold('Saint-Étienne'), 'saint etienne');
});

test('rayon : un lieu juste au bord est compté, juste au-delà non', () => {
  const pl = [['A', 46, 6, 'ville', []]];
  const d = P.km(45.9, 6, 46, 6);
  assert.strictEqual(P.near(pl, 45.9, 6, d + 0.01).length, 1);
  assert.strictEqual(P.near(pl, 45.9, 6, d - 0.01).length, 0);
});

test('homonymes distingués par « départ → arrivée » de l’étape', () => {
  const pl = [['Saint-Gervais', 45.89, 6.71, 'ville', [[1966, '19', 0, 1]]], ['Saint-Gervais', 45.2, 5.48, 'ville', [[1970, '4', 80, 1]]]];
  const rows = P.rows(P.byName(pl, 'saint gervais'), { '1966/19': 'Saint-Gervais → Montreux', '1970/4': 'Grenoble → Valence' });
  assert.deepStrictEqual(rows.map((r) => r.route), ['Saint-Gervais → Montreux', 'Grenoble → Valence']);
  assert.ok(P.rowHtml(rows[1]).includes('Grenoble → Valence'));
});

// Issue #696 : résultats groupés par lieu, du plus récent au plus ancien ;
// pas de colonne vide ; état vide qui dit ce qui n'est pas couvert.
test('groupes : un bloc par lieu, passages du plus récent au plus ancien, distance seulement si connue', () => {
  const g = P.groups(P.byName(PLACES, 'galibier'), { '1966/10': 'A → B' });
  assert.strictEqual(g.length, 1);
  const ans = g[0].passages.map((x) => x.year);
  assert.deepStrictEqual(ans, [...ans].sort((a, b) => b - a), 'récent d’abord');
  const html = P.groupHtml(g[0]);
  assert.match(html, /<h2[^>]*>Col du Galibier/);
  assert.doesNotMatch(html, /—<\/|km de vous|à \d/, 'pas de distance en recherche par nom');
  assert.match(html, /href="\/edition\.html\?annee=\d+&amp;etape=[^"]+"/);
  const pres = P.groupHtml(P.groups(P.near(PLACES, 45.06, 6.41, 50))[0]);
  assert.match(pres, /à \d+(,\d)? km/);
  const evil = P.groupHtml({ label: '<img src=x onerror=1>', kind: 'ville', distance: null, passages: [{ year: 1965, stage: '"<x>', km: 3, printed: true, route: '<i>' }] });
  assert.ok(!evil.includes('<img') && !evil.includes('<x>') && !evil.includes('"<') && !evil.includes('<i>'));
});

test('éditions non couvertes : intervalles lisibles', () => {
  assert.deepStrictEqual(P.nonCouvertes([1959, 1960, 1961, 1965, 1966], 1903, 1966), ['1903–1958', '1962–1964']);
  assert.deepStrictEqual(P.nonCouvertes([1903, 1904], 1903, 1904), []);
  assert.deepStrictEqual(P.nonCouvertes([1910], 1903, 1911), ['1903–1909', '1911']);
});

test('edition.html : un lien ?etape= fait défiler jusqu’au détail et y place le focus (#696)', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'frontend', 'edition.js'), 'utf8');
  assert.match(src, /const lien = !!\(key && sel\.value === key\) && EFEdition\.arriveeParLien\(/, 'défilement seulement pour l’étape demandée');
  assert.match(src, /showStage\(sel\.value, lien \? 'direct' : false\)/);
  const i = src.indexOf('if (scroll) {');
  assert.ok(i > 0);
  const bloc = src.slice(i, i + 600);
  assert.match(bloc, /scrollIntoView/);
  assert.match(bloc, /titre\.focus\(/);
  assert.match(bloc, /setAttribute\('tabindex', '-1'\)/);
});

test('CSS : l’alignement à droite des nombres reste une règle fermée, sans le style des blocs de lieu (relecture adverse #696)', () => {
  const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'frontend', 'style.css'), 'utf8');
  // Règle d'alignement des colonnes numériques (classe .num, issue #706) :
  // elle se termine par text-align: right, et .passage-lieu n'en fait pas partie.
  const i = css.indexOf('table.stats.aligne .num');
  assert.ok(i > 0, 'règle .num absente');
  const bloc = css.slice(i, css.indexOf('}', i) + 1);
  assert.match(bloc, /\{\s*text-align:\s*right;\s*\}$/);
  assert.doesNotMatch(bloc, /passage-lieu/);
});

test('story 50.4 : une recherche par nom a une adresse partageable et un titre, jamais la position', () => {
  assert.strictEqual(P.adresse('/passages.html', '  Saint-Gervais & co  '), '/passages.html?q=Saint-Gervais%20%26%20co');
  assert.strictEqual(P.adresse('/Tdf-generator/passages.html', ''), '/Tdf-generator/passages.html');
  assert.strictEqual(P.adresse('/passages.html', null), '/passages.html');
  assert.strictEqual(P.adresse('/passages.html', 'x'.repeat(300)).length, '/passages.html?q='.length + 100);
  assert.strictEqual(P.titre(' Briançon ', 'défaut'), 'Le Tour de France à « Briançon » — ÉtapeForge');
  assert.strictEqual(P.titre('', 'défaut'), 'défaut');
  // Câblage : la recherche par nom écrit l'adresse, la recherche par
  // position la remet à nu (aucune coordonnée dans l'adresse).
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'frontend', 'passages.js'), 'utf8');
  assert.match(src, /adresser\(q\);\n\s+chercher\(q\)/);
  assert.match(src, /adresser\(''\);\n\s+const \{ latitude, longitude \} = pos\.coords;\n\s+const m = EFPassages\.near/);
  assert.doesNotMatch(src, /replaceState\([^)]*(latitude|longitude|coords)/);
});

test('page du lieu : un lien si l\'index publié en donne une, rien en local ni pour un identifiant douteux (story 50.10)', () => {
  const lieu = (...plus) => P.groupHtml(P.groups([{ place: ['Millau', 44.1, 3.07, 'ville', [[1990, '14', 100, 1]], ...plus] }])[0]);
  assert.match(lieu('millau'), /<a href="partage\/lieu-millau\.html">Page du lieu : Millau<\/a>/);
  assert.doesNotMatch(lieu(), /partage\//);
  assert.doesNotMatch(lieu('../x"'), /partage\//);
});

test('« Chez moi » : article initial facultatif (#1110)', () => {
  const lieux = [['Col du Galibier', 45, 6, 'col', []], ['Col de Manse', 44, 6, 'col', []]];
  assert.deepStrictEqual(P.byName(lieux, 'le Galibier').map((x) => x.place[0]), ['Col du Galibier']);
  assert.deepStrictEqual(P.byName(lieux, 'Le Mans'), []);
});

test('ville-étape ancienne citée par son nom, sans total additionné (issue #1126)', () => {
  const { villesEtapes } = require('../pipeline/villesEtapes');
  const { villes } = villesEtapes();
  for (const [q, an] of [['Arcachon', 1938], ['trouville sur mer', 1948]]) {
    const v = P.villesParNom(villes, q);
    assert.strictEqual(v.length, 1, q);
    const html = P.villeHtml(v[0]);
    assert.ok(html.includes(`Ville-étape : 1 accueil, ${an}.`), html);
    assert.ok(html.includes(`href="/villes.html?id=${v[0].id}"`), html);
  }
  assert.strictEqual(P.villesParNom(villes, 'L’Alpe d’Huez').length, 1, 'article et élision');
  assert.strictEqual(P.villesParNom(villes, 'Arca').length, 0, 'nom entier seulement');
  const deux = P.villeHtml({ id: 'x', nom: '<X>', accueils: 2, accueils_femmes: 1, etapes: [{ annee: 1950 }, { annee: 1938 }, { annee: 2023, femmes: true }] });
  assert.ok(deux.includes('Ville-étape : 2 accueils, 1938 et 1950 ; Ville-étape du Tour Femmes : 1 accueil, 2023.'), deux);
  assert.ok(!deux.includes('<X>'));
  const page = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'frontend', 'passages.html'), 'utf8');
  assert.match(page, /id="passages-villes"/);
});
