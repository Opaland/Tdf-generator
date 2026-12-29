'use strict';
// Fiches de cols et frise (story 41.8, issue #643) : recherche, frise et
// rendu, faits dans le navigateur.
const { test } = require('node:test');
const assert = require('node:assert');
global.EF = require('../frontend/common.js');
const C = require('../frontend/col.js');

const IDX = {
  years: [1962, 1963, 1970], first: 1903, last: 1970, no_tour: [1915, 1916, 1917, 1918, 1940, 1941, 1942, 1943, 1944, 1945, 1946],
  cols: [
    { id: 'cote-de-x', name: 'Côte de X', kind: 'côte', passages: [{ year: 1970, stage: '4', km: 12, km_printed: true, altitude_m: 300, category: null }] },
    { id: 'col-galibier', name: 'Col du Galibier', kind: 'col', lat: 45.06, lon: 6.41, passages: [
      { year: 1962, stage: '19', km: 98.5, km_printed: false, altitude_m: 2556, category: '1' },
      { year: 1963, stage: '17', km: 120, km_printed: true, altitude_m: 2645, category: 'HC' },
      { year: 1963, stage: '18', km: 3, km_printed: true, altitude_m: 2556, category: '1' },
    ] },
  ],
};

test('recherche : accents, casse, mot entier en tête ; tri par nombre de passages', () => {
  assert.deepStrictEqual(C.search(IDX.cols, '').map((c) => c.id), ['col-galibier', 'cote-de-x']);
  assert.deepStrictEqual(C.search(IDX.cols, 'GALIB').map((c) => c.id), ['col-galibier']);
  assert.deepStrictEqual(C.search(IDX.cols, 'cote').map((c) => c.id), ['cote-de-x']);
  assert.deepStrictEqual(C.search(IDX.cols, 'alibier'), []);
});

test('frise : une case par année, franchi / curée sans / non curée / sans Tour', () => {
  const f = C.frise(IDX.cols[1], IDX);
  assert.strictEqual(f.length, 1970 - 1903 + 1);
  const st = (y) => f.find((c) => c.year === y).state;
  assert.strictEqual(st(1962), 'crossed');
  assert.strictEqual(st(1963), 'crossed');
  assert.strictEqual(f.find((c) => c.year === 1963).passages.length, 2);
  assert.strictEqual(st(1970), 'curated');
  assert.strictEqual(st(1964), 'uncurated');
  assert.strictEqual(st(1944), 'no-tour');
});

test('résumé : une édition non curée n’est pas une absence', () => {
  const s = C.summary(IDX.cols[1], IDX);
  assert.match(s, /^Passage lors de 2 éditions sur les 3 éditions transcrites \(1962 à 1970\)/);
  assert.match(s, /54 éditions depuis 1903 pas encore transcrites : le Tour a pu y passer/);
});

test('case de frise : symbole et texte lisible, échappés', () => {
  const html = C.cellHtml({ year: 1962, state: 'crossed', passages: [{ stage: '19', km: 98.5, km_printed: false }] });
  assert.ok(html.includes('class="frise-cell crossed"'));
  assert.ok(html.includes('▲'));
  assert.ok(html.includes('1962 : col franchi (étape 19, km ≈ 98,5)'));
  assert.ok(C.cellHtml({ year: 1944, state: 'no-tour', passages: [] }).includes('1944 : pas de Tour'));
});

test('altitudes imprimées : la plus récente d’abord ; lignes et passages échappés', () => {
  assert.deepStrictEqual(C.altitudes(IDX.cols[1]), [2556, 2645]);
  const row = C.rowHtml({ ...IDX.cols[1], name: '<b>X</b>' });
  assert.ok(row.includes('&lt;b&gt;X&lt;/b&gt;'));
  assert.ok(row.includes('href="/col.html?id=col-galibier"'));
  assert.ok(row.includes('<td>1962</td><td>1963</td>'));
  const p = C.passageHtml(IDX.cols[1].passages[1]);
  assert.ok(p.includes('href="/edition.html?annee=1963&amp;etape=17"'));
  assert.ok(p.includes('<td>HC</td>'));
  assert.ok(C.passageHtml(IDX.cols[1].passages[0]).includes('<td>1re</td>'));
});

test('frise par décennie : année de début affichée, cases dans l’ordre', () => {
  const html = C.friseHtml(C.frise(IDX.cols[1], IDX));
  assert.strictEqual((html.match(/class="frise-decade"/g) || []).length, 8); // 1900 → 1970
  assert.ok(html.indexOf('>1900</span>') < html.indexOf('>1910</span>'));
  assert.strictEqual((html.match(/class="frise-cell /g) || []).length, 68);
});

// Vérification des tests (mutations survivantes).
test('cases : libellé et symbole de chaque état ; titre échappé', () => {
  const cur = C.cellHtml({ year: 1970, state: 'curated', passages: [] });
  assert.ok(cur.includes('1970 : édition curée, col non franchi'));
  assert.ok(C.cellHtml({ year: 1944, state: 'no-tour', passages: [] }).includes('>×<'));
  assert.ok(C.cellHtml({ year: 1950, state: 'uncurated', passages: [] }).includes('>?<'));
  const x = C.cellHtml({ year: 1962, state: 'crossed', passages: [{ stage: '<b>', km: 1, km_printed: true }] });
  assert.ok(!x.includes('<b>'));
  // une année sans Tour reste « pas de Tour » même avec un passage
  const f = C.frise({ passages: [{ year: 1944, stage: '1', km: 1, km_printed: true }] }, { ...IDX, last: 1950 });
  assert.strictEqual(f.find((c) => c.year === 1944).state, 'no-tour');
});

test('tri : le plus franchi d’abord même s’il vient après dans l’alphabet ; altitude la plus récente, puis la plus fréquente', () => {
  const cols = [{ id: 'a', name: 'A', passages: [{}] }, { id: 'z', name: 'Z', passages: [{}, {}] }];
  assert.deepStrictEqual(C.search(cols, '').map((c) => c.id), ['z', 'a']);
  // Galibier : 2556 m quatre fois, 2645 deux fois, 2642 en dernier (#1109).
  const p = (year, altitude_m) => ({ year, altitude_m });
  const col = { passages: [p(1952, 2645), p(1953, 2556), p(1954, 2556), p(1998, 2645), p(1999, 2556), p(2026, null)], arrivees: [p(2024, 2642)] };
  assert.deepStrictEqual(C.altitudes(col), [2642, 2556, 2645], 'aucune altitude masquée');
  assert.deepStrictEqual(C.altitudes({ passages: [p(1950, null)] }), []);
});

// Story 46.4 (issue #919) : les arrivées d'étape au nom d'une fiche sont
// comptées à part des passages — L'Alpe d'Huez annonçait 4 passages.
test('#919 index : arrivées d’étape rangées à part, sans doublon ni homonyme éloigné', () => {
  const E = require('../pipeline/editionPages');
  const T = (label, kind, lat, lon, note = '') => ({ label, kind, km: 1, lat, lon, note });
  const editions = {
    1990: { stages: {
      1: { towns: [T('Bourg', 'ville', 45, 6), T("L'Alpe d'Huez", 'col', 45.09, 6.07)] }, // relevé comme col : pas une arrivée
      2: { towns: [T('Bourg', 'ville', 45, 6), T('Col Homonyme', 'col', 45.5, 6.5), T('Ailleurs', 'ville', 45.2, 6.2)] },
      3: { towns: [T('Bourg', 'ville', 45, 6), T('Sestrières', 'col', 44.958, 6.879), T('Plus loin', 'ville', 44.5, 6.5)] },
      4: { towns: [T('Bourg', 'ville', 45, 6), T('Nogent', 'côte', 48.837, 2.483), T('Paris', 'ville', 48.86, 2.35)] },
    } },
    1991: { stages: {
      1: { towns: [T('Bourg', 'ville', 45, 6), T("Alpe d'Huez", 'lieu-dit', 45.092, 6.071)] }, // arrivée, même lieu
      2: { towns: [T("L'Alpe d'Huez", 'ville', 45.09, 6.07), T('Bourg', 'ville', 45, 6)] }, // départ : pas une arrivée
      3: { towns: [T('Bourg', 'ville', 45, 6), T('Col Homonyme', 'ville', 48, 2)] }, // même nom à 400 km : rien
      4: { towns: [T('Bourg', 'ville', 45, 6), T("L'Alpe d'Huez", 'ville')] }, // sans position, nom à fiche unique
      5: { towns: [T('Bourg', 'ville', 45, 6), T('Sestriere', 'ville', 44.9581, 6.8791, '2033 m imprimés ; arrivée ; 1re catégorie')] }, // autre libellé, même point
      6: { towns: [T('Bourg', 'ville', 45, 6), T('Nogent', 'ville', 48.837, 2.483)] }, // arrivée en ville homonyme d'une côte : rien
      7: { towns: [T('Bourg', 'ville', 45, 6), T('Sestrières-Village', 'ville', 44.97, 6.88)] }, // à 1,3 km sous un autre nom : rien
    } },
  };
  const cols = E.colsIndex(editions).cols;
  const huez = cols.find((c) => c.id === 'alpe-huez');
  assert.deepStrictEqual(huez.passages.map((p) => `${p.year}/${p.stage}`), ['1990/1']);
  assert.deepStrictEqual(huez.arrivees.map((a) => `${a.year}/${a.stage}`), ['1991/1', '1991/4']);
  // Relecture adverse : même point sous un autre libellé, avec l'altitude
  // et la catégorie que le profil imprime ; jamais sur une fiche de côte.
  const ses = cols.find((c) => c.name === 'Sestrières');
  assert.strictEqual(ses.arrivees.length, 1);
  assert.strictEqual(ses.arrivees[0].stage, '5');
  assert.strictEqual(ses.arrivees[0].altitude_m, 2033);
  assert.deepStrictEqual(cols.find((c) => c.name === 'Nogent').arrivees, []);
  assert.deepStrictEqual(cols.find((c) => c.name === 'Col Homonyme').arrivees, []);
});

test('#919 données réelles : L’Alpe d’Huez et Luz-Ardiden retrouvent leurs arrivées, passages inchangés', () => {
  const idx = require('../pipeline/editionPages').colsIndex();
  const huez = idx.cols.find((c) => c.id === 'alpe-huez');
  assert.strictEqual(huez.passages.length, 4, 'les passages relevés comme col ne bougent pas');
  assert.ok(huez.arrivees.length >= 29);
  assert.ok(huez.arrivees.some((a) => a.year === 1952 && a.stage === '10'), 'première arrivée, 1952');
  // Aucune arrivée ne double un passage de la même étape.
  for (const c of idx.cols) for (const a of c.arrivees) assert.ok(!c.passages.some((p) => p.year === a.year && p.stage === a.stage), `${c.id} ${a.year}/${a.stage}`);
  assert.ok(idx.cols.find((c) => c.id === 'luz-ardiden').arrivees.length >= 8);
  assert.deepStrictEqual(idx.cols.filter((c) => c.kind === 'côte' && c.arrivees.length), [], 'aucune arrivée sur une fiche de côte');
  assert.ok(idx.cols.find((c) => c.id === 'sestrieres').arrivees.some((a) => a.year === 1952), '« Sestriere » 1952 rejoint la fiche');
  assert.ok(huez.arrivees.some((a) => a.altitude_m != null), 'altitude imprimée d’une arrivée gardée');
});

test('#919 fiche : deux nombres dits à part, frise et tableau avec les arrivées', () => {
  const col = { id: 'x', name: 'X', kind: 'col', passages: [{ year: 1982, stage: '16', km: 120, km_printed: true, altitude_m: 1860, category: '1' }],
    arrivees: [{ year: 1952, stage: '10', altitude_m: 1850, category: 'HC' }, { year: 1982, stage: '3', altitude_m: null, category: null }] };
  assert.strictEqual(C.comptesText(col), '1 passage relevé comme col et 2 arrivées d\'étape');
  assert.strictEqual(C.comptesText({ ...col, kind: 'côte', arrivees: [] }), '1 passage relevé comme côte');
  assert.strictEqual(C.comptesText({ kind: 'col', passages: col.passages }), '1 passage relevé comme col', 'fichier d’avant #919');
  assert.strictEqual(C.venues(col), 3);
  const cells = C.frise(col, { years: [1952, 1953, 1982], first: 1952, last: 1982, no_tour: [] });
  assert.strictEqual(cells.find((c) => c.year === 1952).state, 'crossed');
  assert.match(C.cellHtml(cells.find((c) => c.year === 1952)), /1952 : arrivée d&#39;étape \(étape 10, arrivée\)|1952 : arrivée d'étape \(étape 10, arrivée\)/);
  assert.match(C.cellHtml(cells.find((c) => c.year === 1982)), /1982 : col franchi/);
  assert.match(C.summary(col, { years: [1952, 1953, 1982], first: 1952, last: 1982, no_tour: [] }), /^Passage ou arrivée d'étape lors de 2 éditions/);
  const lignes = C.lignesHtml(col);
  assert.ok(lignes.indexOf('1952') < lignes.indexOf('Étape 3') && lignes.indexOf('Étape 3') < lignes.indexOf('Étape 16'), 'ordre des éditions puis des étapes');
  // Premier au sommet : juste après l'étape, sur chaque ligne (issue #1010).
  const avec = C.lignesHtml({ ...col, passages: [{ ...col.passages[0], premier_au_sommet: { nom: 'Coppi', pays: 'ITA', source: 'https://en.wikipedia.org/x' } }] }, true).split('</tr>').filter(Boolean);
  assert.deepStrictEqual(avec.map((l) => [...l.matchAll(/<td>(.*?)<\/td>/g)].map((m) => m[1].replace(/<[^>]*>/g, ''))[2]), ['—', '—', 'Coppi (ITA)']);
  assert.ok(avec.every((l) => l.split('<td>').length === 7), 'six colonnes');
  assert.match(lignes, /arrivée de l'étape<\/td><td>1850 m<\/td><td>HC<\/td>/);
  assert.deepStrictEqual(C.altitudes(col).sort(), [1850, 1860], 'altitudes des arrivées comptées');
  assert.match(C.rowHtml(col), /3 <span class="meta-line">dont 2 arrivées<\/span>/);
  const { descriptionCol } = require('../pipeline/partage');
  assert.match(descriptionCol(col), /1 passage et 2 arrivées d’étape du Tour de France de 1952 à 1982/);
});

test('col au dernier point de l\'étape : une arrivée, partout où elle se compte (#1094)', () => {
  const E = require('../pipeline/editionPages');
  const T = (label, km, kind, lat, lon) => ({ label, km, kind, lat, lon });
  const st = (plus = {}) => ({ towns: [T('Bourg', 0, 'ville', 45, 6), T('Puy X', 50, 'col', 45.3, 6.1)], ...plus });
  const cols = E.colsIndex({
    1990: { stages: { 1: st(), 2: st({ partial: true, length_km: 80 }), 3: st({ partial: true, length_km: 50 }) } },
    1991: { stages: { 1: { towns: [...st().towns, T('Vallée', 70, 'ville', 45.5, 6.2)] } } },
  }).cols;
  assert.deepStrictEqual(cols[0].passages.map((p) => [`${p.year}/${p.stage}`, !!p.arrivee]),
    [['1990/1', true], ['1990/2', false], ['1990/3', true], ['1991/1', false]], 'une transcription coupée avant la fin ne dit pas l\'arrivée');
  assert.strictEqual(C.comptesText(cols[0]), '2 passages relevés comme col et 2 arrivées d\'étape');
  assert.match(C.rowHtml(cols[0]), /<td>4 <span class="meta-line">dont 2 arrivées/);
  assert.match(C.passageHtml(cols[0].passages[0]), /<td>arrivée de l'étape<\/td>/);
  const puy = E.colsIndex().cols.find((c) => c.name === 'Puy de Dôme');
  assert.strictEqual(C.nbArrivees(puy), C.venues(puy), 'une route sans issue : on n\'y passe pas, on y arrive');
  assert.strictEqual(C.comptesText(puy), `${C.venues(puy)} arrivées d'étape`);
  assert.match(require('../pipeline/partage').descriptionCol(puy), /^Puy de Dôme : \d+ arrivées d’étape du Tour/);
});

test('#1109 versant : article devant un nom commun, aucun devant un nom de lieu', () => {
  const t = (v) => C.versantTitre(v, 2);
  assert.strictEqual(t({ par: 'Col du Lautaret' }), 'Par le col du Lautaret');
  assert.strictEqual(t({ depuis: 'Lac d\'Alfeld' }), 'Depuis le lac d\'Alfeld');
  assert.strictEqual(t({ par: 'Côte de Mauvezin' }), 'Par la côte de Mauvezin');
  for (const n of ['Laruns', 'Le Pont', 'Pont-de-Frappe', 'La Grave', 'constructor x']) assert.strictEqual(t({ depuis: n }), `Depuis ${n}`);
});

test('#1110 recherche d\'un col : article initial facultatif, sans élargir une recherche qui trouve', () => {
  assert.deepStrictEqual(C.search(IDX.cols, 'le Galibier').map((c) => c.id), ['col-galibier']);
  const cols = [{ name: 'La Plagne', passages: [] }, { name: 'Plagne', passages: [] }];
  assert.deepStrictEqual(C.search(cols, 'la plagne').map((c) => c.name), ['La Plagne']);
});

test('altitude principale : référentiel puis dernière imprimée ; « Le Mans » n\'appelle pas Manse (#1109, #1110)', () => {
  const idx = require('../pipeline/toitDuTour').colsAvecPremiers();
  const de = (nom) => idx.cols.find((c) => c.name === nom);
  const ventoux = de('Mont Ventoux');
  assert.strictEqual(C.altitude(ventoux), ventoux.altitude_ref_m);
  assert.match(C.rowHtml(ventoux), new RegExp(`<td>${ventoux.altitude_ref_m} m</td>`));
  assert.strictEqual(C.altitude({ passages: [{ year: 1950, altitude_m: 900 }], arrivees: [] }), 900);
  assert.strictEqual(C.altitude({ passages: [{ year: 1950, altitude_m: null }], arrivees: [] }), null);
  assert.deepStrictEqual(C.search(idx.cols, 'Le Mans'), []);
  assert.ok(C.search(idx.cols, 'le Tourmalet').length);
});
