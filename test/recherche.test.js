'use strict';
// Recherche unique du site (story 44.13, issue #778) : index compact tiré
// des index publiés, recherche dans le navigateur.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const R = require('../frontend/recherche.js');
const { rechercheIndex, TYPES_COL } = require('../pipeline/recherche');
const { editionIndex, passagesIndex, colsIndex } = require('../pipeline/editionPages');
const { villesEtapes } = require('../pipeline/villesEtapes');

test('index : mêmes comptes que les index du site', () => {
  const i = rechercheIndex();
  const p = passagesIndex();
  assert.strictEqual(i.editions.length, editionIndex().length);
  assert.strictEqual(i.etapes.length, Object.keys(p.stage_names).length);
  assert.strictEqual(i.villes.length, villesEtapes().villes.length);
  assert.strictEqual(i.cols.length, colsIndex().cols.length);
  // Lieux : tout nom de passages.json qu'aucune fiche de col ne porte.
  const deCol = new Set(i.cols.flatMap((c) => [c[1], ...c[4]]));
  const garde = p.places.filter((x) => !(TYPES_COL.has(x[3]) && deCol.has(x[0])));
  assert.strictEqual(i.lieux.length, new Set(garde.map((x) => x[0])).size);
  assert.deepStrictEqual(i.compte, { editions: i.editions.length, etapes: i.etapes.length, villes: i.villes.length, cols: i.cols.length, coureurs: i.coureurs.length, femmes: i.femmes.length, coureuses: i.coureuses.length, lieux: i.lieux.length });
  // Coureurs (issue #781) : ceux de coureurs.json, identifiés par leur élément Wikidata.
  assert.strictEqual(i.coureurs.length, require('../pipeline/coureurs').coureurs().coureurs.length);
  assert.ok(i.coureurs.every((c) => /^Q\d+$/.test(c[0]) && typeof c[1] === 'string' && Number.isInteger(c[2]) && Number.isInteger(c[3])));
  assert.ok(i.editions.length > 50 && i.cols.length > 1000 && i.lieux.length > 5000, 'index non vide');
  assert.deepStrictEqual(i.editions, [...i.editions].sort((a, b) => a - b), 'éditions dans l’ordre');
  // Passages des homonymes additionnés.
  assert.strictEqual(i.lieux.reduce((t, l) => t + l[1], 0), garde.reduce((t, x) => t + x[4].length, 0));
  // Aucun nom de lieu de passages.json n'est introuvable : fiche de col ou lieu.
  const e = R.entrees(i);
  // `chercher` retient chaque entrée sans regarder les autres : la soumettre
  // aux seules entrées qui portent ce nom suffit, et évite de relire tout
  // l'index pour chaque lieu (38 s le 27/12/2026).
  const porteurs = new Map();
  for (const x of e) {
    if (x.groupe !== 'lieux' && x.groupe !== 'cols') continue;
    for (const n of new Set([x.n, ...(x.autres || [])])) porteurs.set(n, [...(porteurs.get(n) || []), x]);
  }
  const perdus = [...new Set(p.places.map((x) => x[0]))].filter((nom) => !R.chercher(porteurs.get(R.norme(nom)) || [], nom, 1e9).length);
  assert.deepStrictEqual(perdus.slice(0, 5), [], `${perdus.length} noms introuvables`);
  // Autres noms des fiches : ceux que col.html et villes.html cherchent déjà.
  const col = colsIndex().cols.find((c) => (c.autres_noms || []).length);
  assert.ok(R.chercher(e, col.autres_noms[0]).some((g) => g.groupe === 'cols' && g.items.some((x) => x.href.endsWith(`id=${encodeURIComponent(col.id)}`))), col.autres_noms[0]);
  const ville = villesEtapes().villes.find((x) => x.noms.length > 1);
  const autre = ville.noms.find((n) => n !== ville.nom);
  assert.ok(R.chercher(e, autre).some((g) => g.groupe === 'villes' && g.items.some((x) => x.href.endsWith(`id=${encodeURIComponent(ville.id)}`))), autre);
  // Chaque identifiant mène à une fiche existante.
  const ids = new Set(colsIndex().cols.map((c) => c.id));
  assert.ok(i.cols.every((c) => ids.has(c[0])));
  assert.strictEqual(rechercheIndex(), i, 'calculé une fois');
});

test('norme : accents, casse, tirets, apostrophes, St et Ste', () => {
  assert.strictEqual(R.norme('Saint-Étienne'), 'saint etienne');
  assert.strictEqual(R.norme('ST  flour'), 'saint flour');
  assert.strictEqual(R.norme('Ste-Marie-de-Campan'), 'sainte marie de campan');
  assert.strictEqual(R.norme("L'Alpe d’Huez"), 'l alpe d huez');
  assert.strictEqual(R.norme('Œuf, Bœuf'), 'oeuf boeuf');
  assert.strictEqual(R.norme('Stains'), 'stains', '« st » seulement en mot entier');
  assert.strictEqual(R.norme('Sønderborg, Łódź, Ærø, Straße'), 'sonderborg lodz aero strasse');
  assert.strictEqual(R.norme(null), '');
});

const INDEX = {
  editions: [1975, 1976],
  etapes: [['1975/12', 'Albi → Saint-Flour'], ['1976/3', 'Pau → <b>Luchon</b>']],
  villes: [['saint-flour-15', 'Saint-Flour', '15', 9], ['pau-64', 'Pau', '64', 75, ['Pau-la-Vieille']], ['paris-75', 'Paris', '75', 150], ['a b/c', 'Ambert', '63', 0], ['z', 'Zed', '', 1]],
  cols: [['galibier', 'Col du Galibier', 'col', 60], ['petit-galibier', 'Petit-Galibier', 'col', 1], ['a', 'Côte de Pau', 'côte', 2], ['mur', 'Mur-de-Grammont', '<i>côte', 14, ['Muur van Geraardsbergen']], ['x1', 'Zeta', 'col', 3], ['x2', 'Alpha Zeta', 'col', 3], ['x3', 'Zeta Grande', 'col', 90], ['x4', 'Beta Zeta', 'col', 3]],
  lieux: [['Saint-Flour', 7], ['Pau', 80], ['Pauillac', 3], ['Paulhac', 1], ['Paulx', 1], ['Pavie', 2], ['Payolle', 9], ['Passy', 2], ['Paray', 1]],
};

test('chercher : chaque mot tapé commence un mot du nom, groupes ordonnés', () => {
  const e = R.entrees(INDEX);
  assert.strictEqual(e.length, 2 + 2 + 5 + 8 + 9);
  const g = R.chercher(e, 'st flour');
  assert.deepStrictEqual(g.map((x) => [x.groupe, x.total]), [['villes', 1], ['lieux', 1], ['etapes', 1]]);
  assert.strictEqual(g[0].items[0].href, '/villes.html?id=saint-flour-15');
  assert.strictEqual(g[2].items[0].href, '/edition.html?annee=1975&etape=12');
  assert.strictEqual(g[1].items[0].href, '/passages.html?q=Saint-Flour');
  // Début de mot, pas milieu : « lour » ne trouve pas Saint-Flour.
  assert.deepStrictEqual(R.chercher(e, 'lour'), []);
  assert.strictEqual(R.chercher(e, 'FLOUR').length, 3, 'un mot du nom suffit, sans casse');
  assert.deepStrictEqual(R.chercher(e, 'flour albi').map((x) => x.groupe), ['etapes'], 'tous les mots sont exigés');
  // Année : l'édition, puis ses étapes.
  assert.deepStrictEqual(R.chercher(e, '1975').map((x) => [x.groupe, x.items[0].label]), [['editions', 'Tour de France 1975'], ['etapes', 'Albi → Saint-Flour']]);
  assert.strictEqual(R.chercher(e, '1975')[0].items[0].href, '/edition.html?annee=1975');
  // Moins de deux caractères : rien.
  assert.deepStrictEqual(R.chercher(e, 'p'), []);
  assert.deepStrictEqual(R.chercher(e, '  '), []);
});

test('chercher : nom exact d’abord, puis début, puis poids ; borne par groupe', () => {
  const e = R.entrees(INDEX);
  const cols = R.chercher(e, 'galibier').find((x) => x.groupe === 'cols');
  assert.deepStrictEqual(cols.items.map((x) => x.label), ['Col du Galibier', 'Petit-Galibier'], 'à rang égal, le plus de passages');
  const lieux = R.chercher(e, 'pa').find((x) => x.groupe === 'lieux');
  assert.strictEqual(lieux.total, 8);
  assert.strictEqual(lieux.items.length, R.MAX);
  assert.strictEqual(lieux.items[0].label, 'Pau', 'le plus de passages parmi les débuts');
  const exact = R.chercher(e, 'pau').find((x) => x.groupe === 'lieux');
  assert.deepStrictEqual(exact.items.map((x) => x.label), ['Pau', 'Pauillac', 'Paulhac', 'Paulx'], 'le nom exact passe devant');
  assert.strictEqual(R.chercher(e, 'pa', 2).find((x) => x.groupe === 'lieux').items.length, 2);
  // Rang avant poids : le nom exact (3 passages) devant celui qui commence
  // par la saisie (90 passages) ; puis, à poids égal, l'ordre alphabétique.
  assert.deepStrictEqual(R.chercher(e, 'zeta').find((x) => x.groupe === 'cols').items.map((x) => x.label), ['Zeta', 'Zeta Grande', 'Alpha Zeta', 'Beta Zeta']);
  // Autre nom : la fiche sort sous son nom, au rang du nom exact.
  const mur = R.chercher(e, 'muur van geraardsbergen');
  assert.deepStrictEqual(mur.map((x) => [x.groupe, x.items[0].label, x.rang]), [['cols', 'Mur-de-Grammont', 0]]);
  assert.strictEqual(R.chercher(e, 'vieille')[0].items[0].label, 'Pau (64)');
  // Détails : Tour Femmes seulement, singulier, identifiant encodé.
  const ambert = R.chercher(e, 'ambert')[0].items[0];
  assert.deepStrictEqual([ambert.detail, ambert.href], ['au Tour Femmes seulement', '/villes.html?id=a%20b%2Fc']);
  assert.strictEqual(R.chercher(e, 'zed')[0].items[0].detail, '1 accueil');
  assert.strictEqual(R.entrees({ lieux: [['A&B d’en haut', 1]] })[0].href, '/passages.html?q=A%26B%20d%E2%80%99en%20haut');
  // Le groupe du nom exact passe devant ; à égalité, l'ordre fixe (cols avant villes).
  assert.deepStrictEqual(R.chercher(e, 'pau').map((x) => x.groupe), ['villes', 'lieux', 'cols', 'etapes']);
  assert.strictEqual(R.chercher(e, 'pau').find((x) => x.groupe === 'villes').total, 1);
  assert.deepStrictEqual(R.chercher(e, 'galibier').map((x) => x.groupe), ['cols']);
  const egal = R.entrees({ villes: [['v', 'Col du Galibier', '', 2]], cols: [['c', 'Col du Galibier', 'col', 60]] });
  assert.deepStrictEqual(R.chercher(egal, 'galibier').map((x) => x.groupe), ['cols', 'villes']);
});

test('rendu : texte des données échappé, reste compté, états vides', () => {
  const EF = require('../frontend/common.js');
  const e = R.entrees(INDEX);
  const html = R.resultatsHtml(R.chercher(e, 'luchon'), 'luchon', EF.esc);
  assert.ok(!html.includes('<b>Luchon</b>') && html.includes('&lt;b&gt;Luchon&lt;/b&gt;'));
  assert.match(html, /<a href="\/edition\.html\?annee=1976&amp;etape=3">/);
  const pa = R.chercher(e, 'pa');
  assert.match(R.resultatsHtml(pa, 'pa', EF.esc), /et 2 autres : précisez la recherche/);
  assert.match(R.resultatsHtml([], '<i>zz', EF.esc), /Rien pour « &lt;i&gt;zz »/);
  assert.match(R.resultatsHtml([], 'z', EF.esc), /deux lettres au moins/);
  const mur = R.resultatsHtml(R.chercher(e, 'grammont'), 'grammont', EF.esc);
  assert.ok(!mur.includes('<i>') && mur.includes('&lt;i&gt;côte'), 'détail échappé');
  assert.match(R.resultatsHtml([], ' 1930 ', EF.esc), /Rien pour « 1930 »\. Cette année n’est pas transcrite ville par ville : voir les <a href="\/archives\.html">Archives/);
  assert.ok(!R.resultatsHtml([], 'zzz', EF.esc).includes('archives'));
  assert.strictEqual(R.annonce(R.chercher(e, 'zed'), 'zed'), '1 résultat');
  assert.strictEqual(R.annonce(pa, 'pa'), `${pa.reduce((s, g) => s + g.total, 0)} résultats`);
  assert.strictEqual(R.annonce([], 'zz'), 'Aucun résultat');
  assert.strictEqual(R.annonce([], 'z'), '');
});

test('en-tête : un bouton hors de la navigation ; script et index chargés à la demande seulement', () => {
  const dir = path.join(__dirname, '../frontend');
  const common = fs.readFileSync(path.join(dir, 'common.js'), 'utf8');
  const nav = common.match(/<nav id="site-nav"[\s\S]*?<\/nav>/)[0];
  assert.ok(!nav.includes('nav-recherche'), 'le bouton n’est pas une sixième entrée');
  assert.match(common, /<\/nav>\s+<button class="nav-recherche" id="nav-recherche" type="button"/);
  assert.strictEqual(require('../frontend/common.js').navLinks(true).length, 5);
  // Aucune page ne charge recherche.js ; common.js ne lit l'index nulle part.
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.html'))) {
    assert.ok(!fs.readFileSync(path.join(dir, f), 'utf8').includes('recherche.js'), f);
  }
  assert.strictEqual(common.split("'recherche.js'").length - 1, 1, 'un seul point de chargement, dans ouvrirRecherche');
  assert.ok(!/EF\.api\([^)]*recherche/.test(common), 'l’index n’est lu que par recherche.js');
  assert.match(common, /p === 'api\/recherche'\) file = 'data\/recherche\.json'/);
});

test('coureurs : trouvés par leur nom, détail en clair, fiche par élément Wikidata', () => {
  const e = R.entrees({ coureurs: [['Q103756', 'Eddy Merckx', 34, 5], ['Q1', 'Roger <b>Walkowiak</b>', 0, 1], ['Q2', 'André Darrigade', 22, 0], ['Q3', 'Jean Dupont', 1, 0]] });
  const g = R.chercher(e, 'merckx');
  assert.deepStrictEqual(g.map((x) => x.groupe), ['coureurs']);
  assert.deepStrictEqual([g[0].items[0].label, g[0].items[0].detail, g[0].items[0].href], ['Eddy Merckx', "34 victoires d'étape, 5 Tours gagnés", '/coureurs.html?id=Q103756']);
  assert.strictEqual(R.chercher(e, 'walkowiak')[0].items[0].detail, "au palmarès, sans victoire d'étape, 1 Tour gagné");
  assert.strictEqual(R.chercher(e, 'dupont')[0].items[0].detail, "1 victoire d'étape");
  // Le groupe a son titre, et l'index réel trouve un coureur connu.
  assert.ok(R.GROUPES.some(([k, t]) => k === 'coureurs' && t === 'Coureurs et coureuses'));
  const reel = R.chercher(R.entrees(rechercheIndex()), 'darrigade').find((x) => x.groupe === 'coureurs');
  assert.ok(reel && reel.items[0].label === 'André Darrigade', JSON.stringify(reel));
});

test('col et année : les étapes de l\'année qui l\'ont passé, rien d\'inventé (story 50.11)', () => {
  const e = R.entrees({ cols: [['galibier', 'Col du Galibier', 'col', 3, ['Le Galibier'], '1952/11 1979/17 1979/18'], ['x', 'Col X', 'col', 1, []]], etapes: [['1952/11', 'Briançon → Sestrières']] });
  const r = R.chercher(e, 'Galibier 1952');
  assert.deepStrictEqual(r.map((g) => [g.groupe, g.items.map((i) => [i.label, i.detail, i.href])]),
    [['cols', [['Col du Galibier', '1952, étape 11', '/edition.html?annee=1952&etape=11']]]]);
  assert.deepStrictEqual(R.chercher(e, '1979 galib')[0].items.map((i) => i.detail).sort(), ['1979, étape 17', '1979, étape 18'], 'ordre libre, début de mot');
  assert.deepStrictEqual(R.chercher(e, 'Galibier 1953')[0].items.map((i) => [i.detail, i.href]), [['col, 3 passages, toutes années', '/col.html?id=galibier']], 'pas passé cette année-là : la fiche, sans rien affirmer de 1953');
  assert.deepStrictEqual(R.chercher(e, 'Inconnu 1952'), []);
  assert.deepStrictEqual(R.chercher(e, 'Galibier 1952 1979'), [], 'deux années');
  assert.deepStrictEqual(R.chercher(e, 'Galibier')[0].items.map((i) => i.href), ['/col.html?id=galibier'], 'sans année : la fiche');
  assert.deepStrictEqual(R.chercher(e, '1952').map((g) => g.groupe), ['etapes'], 'année seule : inchangé');
  // Données réelles : chaque étape citée existe.
  const i = rechercheIndex();
  const etapes = new Set(i.etapes.map(([cle]) => cle));
  assert.ok(i.cols.every((c) => c[5].split(' ').every((cle) => etapes.has(cle))));
  const lien = (q) => R.chercher(R.entrees(i), q).flatMap((g) => g.items.map((x) => x.href));
  assert.ok(lien('Sestrières 1952').includes('/edition.html?annee=1952&etape=11'), 'arrivée au col');
  assert.ok(lien('Gap 1998').includes('/villes.html?id=gap-05'), 'la ville au nom exact, à côté du col de Wicklow Gap');
  assert.ok(lien('Gap 1998').includes('/edition.html?annee=1998&etape=1'));
  assert.ok(lien('Anquetil 2025').some((h) => h.startsWith('/coureurs.html')), 'le coureur, à côté de la côte');
  assert.ok(!lien('Pau 1952').some((h) => h.startsWith('/coureurs.html')), 'pas Paul Duboc');
  assert.ok(!lien('Galibier 1952').some((h) => /col\.html|villes\.html/.test(h)), 'nom exact daté : aucune fiche ajoutée');
  assert.ok(lien('Briançon 1952').some((h) => h.startsWith('/passages.html?q=')), 'un lieu, toutes années');
  assert.ok(R.chercher(R.entrees(i), 'Galibier 1952').some((g) => g.groupe === 'cols' && /annee=1952&etape=/.test(g.items[0].href)));
});

test('étapes d’une année : dans l’ordre de la course, pas par nom (issue #966)', () => {
  const i = rechercheIndex();
  const e = R.entrees(i);
  const g = R.chercher(e, '1975', 1e9).find((x) => x.groupe === 'etapes');
  const attendu = i.etapes.filter(([cle]) => cle.startsWith('1975/')).map(([cle]) => cle.split('/')[1]);
  assert.ok(attendu.length > 15);
  assert.deepStrictEqual(g.items.map((x) => x.detail.replace(/^1975, étape /, '')), attendu);
  // Synthétique : 10 après 2, demi-étapes dans l'ordre de l'index.
  const s = R.chercher(R.entrees({ etapes: [['1950/1', 'Zoug → Albi'], ['1950/2', 'Albi → Pau'], ['1950/10a', 'Pau → Dax'], ['1950/10b', 'Dax → Agen'], ['1951/1', 'Metz → Reims']] }), '195', 1e9)[0];
  assert.deepStrictEqual(s.items.map((x) => x.detail), ['1951, étape 1', '1950, étape 1', '1950, étape 2', '1950, étape 10a', '1950, étape 10b']);
  // Le libellé du champ et l'aide nomment ce qu'on peut chercher.
  const src = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'recherche.js'), 'utf8');
  assert.match(src, /<label for="recherche-q">Édition, étape, ville, col, coureur ou lieu traversé<\/label>/);
  assert.match(R.resultatsHtml([], 'z', (x) => String(x)), /une étape, .*un coureur/);
});

test('article initial facultatif, groupe par groupe (issue #1110)', () => {
  const e = R.entrees({ villes: [['h', 'Alpe d\'Huez', '38', 32], ['m', 'Le Mans', '72', 8]], cols: [['c', 'L\'Alpe d\'Huez', 'col', 33], ['g', 'Col du Galibier', 'col', 38, [], '1952/11'], ['s', 'Col de Manse', 'col', 5]] });
  const r = (q) => R.chercher(e, q).map((g) => [g.groupe, g.items.map((x) => x.label), g.rang]);
  assert.deepStrictEqual(r('L\'Alpe d\'Huez'), [['cols', ['L\'Alpe d\'Huez'], 0], ['villes', ['Alpe d\'Huez (38)'], 0]]);
  assert.deepStrictEqual(r('l\'alpe d\'hu').map((g) => g[0]), ['cols', 'villes'], 'pendant la frappe');
  assert.deepStrictEqual(r('Le Mans'), [['villes', ['Le Mans (72)'], 0]], 'pas le col de Manse');
  assert.deepStrictEqual(r('le galib').map((g) => g[1]), [['Col du Galibier']]);
  assert.strictEqual(R.chercher(e, 'le Galibier 1952')[0].items[0].detail, '1952, étape 11');
  // Données réelles.
  const reel = R.chercher(R.entrees(rechercheIndex()), 'L\'Alpe d\'Huez').find((g) => g.groupe === 'villes');
  assert.ok(reel && reel.items[0].label.startsWith('Alpe d\'Huez'));
});

test('prologue : trouvé par son nom comme par « étape 0 » (issue #1110)', () => {
  const e = R.entrees({ etapes: [['1983/0', 'Fontenay-sous-Bois → Fontenay-sous-Bois'], ['1983/1', 'Nogent → Créteil'], ['1984/0', 'Montreuil → Noisy']] });
  for (const q of ['prologue 1983', '1983 prologue', 'étape 0 1983']) assert.deepStrictEqual(R.chercher(e, q).flatMap((g) => g.items.map((x) => x.detail)), ['1983, prologue'], q);
});

test('année sans Tour : dite, jamais « pas transcrite » (issue #1110)', () => {
  const EF = require('../frontend/common.js');
  for (const y of ['1915', ' 1942 ']) {
    const h = R.resultatsHtml([], y, EF.esc);
    assert.ok(h.includes(`Il n’y a pas eu de Tour de France en ${y.trim()}.`), h);
    assert.ok(!h.includes('transcrite'), h);
  }
  // Mêmes années que l'index du site.
  const { NO_TOUR } = require('../pipeline/editionPages');
  const sans = new Set(NO_TOUR);
  for (let y = 1903; y <= 2027; y++) assert.strictEqual(R.sansTour(y), sans.has(y), String(y));
});
