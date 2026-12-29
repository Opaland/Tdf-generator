'use strict';
// Coureurs du palmarès et vainqueurs d'étape (issue #781, story 44.15) :
// jointure par l'élément Wikidata, jamais par le nom ; recoupement avec
// notre liste d'étapes ; rendu échappé. Sans réseau.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const C = require('../pipeline/coureurs');
const { versCoureurs, sansLibelle, ecrireSansRecul } = require('../scripts/wikidata-vainqueurs');
const E = require('../frontend/coureurs.js');

const W = 'http://www.wikidata.org/entity/';
const ligne = (annee, s, sl, w, nom, plus = {}) => ({
  l: { value: `${annee} Tour de France` }, s: { value: W + s }, sl: { value: sl }, w: { value: W + w },
  ...(nom ? { wfr: { value: nom } } : {}), hum: { value: '1' }, rk: { value: 'http://wikiba.se/ontology#NormalRank' }, ...plus,
});

test('versCoureurs : déchue non comptée, équipe exclue, doublon ignoré, libellé de repli', () => {
  const etapes = [
    ligne(1969, 'Q10', '1969 Tour de France, Stage 17', 'Q103756', 'Eddy Merckx'),
    ligne(1969, 'Q10', '1969 Tour de France, Stage 17', 'Q103756', 'Eddy Merckx'),
    ligne(1969, 'Q11', '1969 Tour de France, Stage 6', 'Q103756', 'Eddy Merckx'),
    ligne(1969, 'Q12', 'prologue of the Tour de France 1969', 'Q5', 'Rudi Altig'),
    ligne(2006, 'Q13', '2006 Tour de France, Stage 17', 'Q6', 'Floyd Landis', { cause: { value: `${W}Q1` } }),
    ligne(2010, 'Q14', '2010 Tour de France, Stage 3', 'Q7', 'Un Déchu', { rk: { value: 'http://wikiba.se/ontology#DeprecatedRank' } }),
    { ...ligne(1970, 'Q15', '1970 Tour de France, Stage 3a', 'Q8', 'Faema'), hum: undefined },
    ligne(2012, 'Q16', '2012 Tour de France, Stage 1', 'Q309911', null),
    ligne(2013, 'Q17', '2013 Tour de France, Stage 2', 'Q9', null),
    ligne(2013, 'Q18', '2013 Tour de France, Stage 3', 'pas-un-element', 'Intrus'),
  ];
  assert.deepStrictEqual(sansLibelle(etapes), ['Q309911', 'Q9']);
  const v = versCoureurs(etapes, { Q309911: 'Peter Sagan' });
  assert.deepStrictEqual(v.coureurs, {
    Q5: { nom: 'Rudi Altig', victoires: [[1969, 'prologue']] },
    Q103756: { nom: 'Eddy Merckx', victoires: [[1969, 'étape 6'], [1969, 'étape 17']] },
    Q309911: { nom: 'Peter Sagan', victoires: [[2012, 'étape 1']] },
  });
  assert.deepStrictEqual([v.dechues, v.sans_nom], [2, 1]);
  // Sans le repli, le coureur sans libellé n'apparaît pas sous un Q-id nu.
  assert.ok(!('Q309911' in versCoureurs(etapes).coureurs));
});

test('ecrireSansRecul : une réponse vide ou tronquée n’écrase pas le fichier', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'coureurs-')), 'v.json');
  const doc = (n) => ({ coureurs: { Q1: { nom: 'A', victoires: Array.from({ length: n }, (_, i) => [1950, `étape ${i + 1}`]) } } });
  assert.strictEqual(ecrireSansRecul(f, doc(10)), 10);
  assert.throws(() => ecrireSansRecul(f, { coureurs: {} }), /incomplète/);
  assert.throws(() => ecrireSansRecul(f, doc(8)), /8 victoires contre 10/);
  assert.strictEqual(JSON.parse(fs.readFileSync(f, 'utf8')).coureurs.Q1.victoires.length, 10);
  assert.strictEqual(ecrireSansRecul(f, doc(9)), 9);
});

const VICTOIRES = { generatedAt: '2026-12-26', dechues: 3, sans_nom: 0, coureurs: {
  Q1: { nom: 'Jean Dupont', victoires: [[1950, 'étape 12a'], [1950, 'prologue'], [1949, 'étape 3'], [1951, 'Stage 10 to Stage 20']] },
  Q2: { nom: 'Jean Dupont', victoires: [[1990, 'étape 4']] },
  Q3: { nom: 'Émile Masson', victoires: [[1950, 'étape 5']] },
  'pas-un-element': { nom: 'Intrus', victoires: [[1950, 'étape 1']] },
  Q4: { nom: '<script>', victoires: [[1950, 'étape 2']] },
  Q5: { nom: 'Mal Formé', victoires: [[1850, 'étape 1'], ['1950', 'étape 1'], [1950, '<b>'], 'x', [1950, 'étape 9']] },
} };
const PALMARES = { editions: {
  1950: { qid: 'Q100', vainqueur: { qid: 'Q1', nom: 'Jean Dupont' }, deuxieme: { vacant: true }, montagne: { qid: 'Q9', nom: 'Sans Victoire' }, points: { qid: 'Q1', nom: 'Jean Dupont' } },
  1949: { qid: 'Q101', vainqueur: { qid: 'Q1', nom: 'Jean Dupont' }, jeune: { qid: 'mauvais', nom: 'Intrus' } },
} };
const EDITIONS = {
  1949: { stages: [{ number: 3, winner: 'Jean DUPONT (FRA)' }] },
  1950: { stages: [{ number: 0, winner: 'Jean Dupont (FRA)' }, { number: 12, winner: 'Autre (BEL)' }, { number: 12, winner: 'Jean Dupont (FRA)' }, { number: 5, winner: 'Emile Masson Jr. (BEL)' }, { number: 9, winner: 'Quelqu’un d’autre (ITA)' }] },
};
const vue = () => C.construire({ victoires: VICTOIRES, palmares: PALMARES, editions: EDITIONS, transcrites: (a) => (a === 1950 ? ['12a', '5', '0'] : a === 1990 ? ['7'] : []) });

test('construire : jointure par élément Wikidata, homonymes séparés, entrées malformées omises', () => {
  const v = vue();
  assert.deepStrictEqual(v.coureurs.map((c) => [c.id, c.nom, c.victoires, c.tours]), [
    ['Q1', 'Jean Dupont', 4, 2], ['Q3', 'Émile Masson', 1, 0], ['Q2', 'Jean Dupont', 1, 0], ['Q5', 'Mal Formé', 1, 0], ['Q9', 'Sans Victoire', 0, 0],
  ]);
  const d = v.coureurs[0];
  assert.deepStrictEqual(d.etapes, [
    { annee: 1949, etape: 'étape 3' }, { annee: 1950, etape: 'prologue', cle: '0' }, { annee: 1950, etape: 'étape 12a', cle: '12a' }, { annee: 1951, etape: 'Stage 10 to Stage 20' },
  ]);
  assert.deepStrictEqual(d.palmares, [
    { cle: 'vainqueur', libelle: 'Vainqueur', annees: [1949, 1950] }, { cle: 'points', libelle: 'Classement par points', annees: [1950] },
  ]);
  assert.deepStrictEqual([d.premiere, d.derniere], [1949, 1951]);
  // Coureur du palmarès sans victoire d'étape : présent, années du palmarès.
  const s = v.coureurs.find((c) => c.id === 'Q9');
  assert.deepStrictEqual([s.etapes, s.premiere, s.derniere, s.palmares[0].cle], [[], 1950, 1950, 'montagne']);
  assert.deepStrictEqual(v.compte, { coureurs: 5, vainqueurs_etape: 4, sans_victoire: 1, victoires: 7, dechues: 3, sans_nom: 0 });
  assert.deepStrictEqual(v.source, { url: 'https://www.wikidata.org/', licence: 'CC0', lu: '2026-12-26' });
  // Années citées dont l'édition a sa page : 1990 n'a que l'étape 7, pas la 4 gagnée.
  assert.deepStrictEqual(v.transcrites, [1950, 1990]);
  assert.strictEqual(v.coureurs.find((c) => c.id === 'Q2').etapes[0].cle, undefined);
  assert.strictEqual(C.construire({ victoires: null }), null);
});

test('recoupement : même nom à l’étape du même numéro, demi-étapes et graphies comprises ; le reste est listé', () => {
  const r = vue().recoupement;
  // 1949/3 (casse), 1950/12a (demi-étape), prologue, Masson (accent) concordent.
  assert.strictEqual(r.concordantes, 4);
  assert.deepStrictEqual(r.ecarts, [
    { annee: 1950, etape: 'étape 9', id: 'Q5', wikidata: 'Mal Formé', nous: 'Quelqu’un d’autre (ITA)' },
    { annee: 1951, etape: 'Stage 10 to Stage 20', id: 'Q1', wikidata: 'Jean Dupont', nous: null },
    { annee: 1990, etape: 'étape 4', id: 'Q2', wikidata: 'Jean Dupont', nous: null },
  ]);
  assert.deepStrictEqual(C.numeroEtape('étape 17b'), { numero: 17, cle: '17b' });
  assert.deepStrictEqual(C.numeroEtape('prologue'), { numero: 0, cle: '0' });
  assert.strictEqual(C.numeroEtape('Stage 10 to Stage 20'), null);
});

test('fichier réel : comptes cohérents, aucun homonyme fusionné, lien d’étape seulement si transcrite', () => {
  C._resetCache();
  const v = C.coureurs();
  const doc = JSON.parse(fs.readFileSync(C.FILE, 'utf8'));
  assert.ok(v.compte.coureurs > 850 && v.compte.victoires > 2300, JSON.stringify(v.compte));
  assert.strictEqual(v.compte.victoires, Object.values(doc.coureurs).reduce((n, c) => n + c.victoires.length, 0));
  assert.strictEqual(v.compte.coureurs, v.compte.vainqueurs_etape + v.compte.sans_victoire);
  assert.strictEqual(v.recoupement.concordantes + v.recoupement.ecarts.length, v.compte.victoires);
  assert.ok(v.recoupement.concordantes / v.compte.victoires > 0.95, 'recoupement');
  assert.strictEqual(new Set(v.coureurs.map((c) => c.id)).size, v.coureurs.length);
  const merckx = v.coureurs.find((c) => c.id === 'Q103756');
  assert.deepStrictEqual([merckx.nom, merckx.victoires, merckx.tours, merckx.premiere, merckx.derniere], ['Eddy Merckx', 34, 5, 1969, 1975]);
  const { curatedKeys } = require('../pipeline/recits');
  // Prologues transcrits liés (relecture adverse : Hinault 1982).
  assert.strictEqual(v.coureurs.find((c) => c.nom === 'Bernard Hinault').etapes.find((e) => e.annee === 1982 && e.etape === 'prologue').cle, '0');
  assert.ok(v.transcrites.includes(1956) === curatedKeys(1956).length > 0 && v.transcrites.every((a) => curatedKeys(a).length > 0));
  for (const c of v.coureurs) {
    for (const e of c.etapes) if (e.cle) assert.ok(curatedKeys(e.annee).includes(e.cle), `${c.nom} ${e.annee} ${e.cle}`);
  }
  // Walkowiak : vainqueur 1956 sans victoire d'étape, présent par le palmarès.
  const w = v.coureurs.find((c) => c.nom === 'Roger Walkowiak');
  assert.deepStrictEqual([w.victoires, w.tours, w.premiere], [0, 1, 1956]);
  // Aucune donnée personnelle hors périmètre dans la vue publiée.
  assert.deepStrictEqual(Object.keys(merckx).sort(), ['autres', 'derniere', 'etapes', 'id', 'nom', 'palmares', 'premiere', 'tours', 'victoires']);
});

test('page : recherche sans accents, tri, rendu échappé', () => {
  const l = [
    { id: 'Q1', nom: 'Tadej Pogačar', victoires: 26, tours: 5, premiere: 2020, derniere: 2026, palmares: [], etapes: [] },
    { id: 'Q2', nom: 'André Darrigade', victoires: 22, tours: 0, premiere: 1953, derniere: 1964, palmares: [], etapes: [] },
    { id: 'Q3', nom: 'Jean-Paul van Poppel', victoires: 9, tours: 0, premiere: 1987, derniere: 1994, palmares: [], etapes: [] },
  ];
  assert.deepStrictEqual(E.filtrer(l, 'pogacar').map((c) => c.id), ['Q1']);
  assert.deepStrictEqual(E.filtrer(l, 'POPPEL jean').map((c) => c.id), ['Q3']);
  assert.strictEqual(E.filtrer(l, '  ').length, 3);
  assert.deepStrictEqual(E.trier(l, { k: 'nom', asc: true }).map((c) => c.id), ['Q2', 'Q3', 'Q1']);
  assert.deepStrictEqual(E.trier(l, { k: 'tours', asc: false }).map((c) => c.id), ['Q1', 'Q2', 'Q3'], 'à égalité : le plus de victoires');
  assert.deepStrictEqual(E.prochainTri({ k: 'victoires', asc: false }, 'nom'), { k: 'nom', asc: true });
  assert.deepStrictEqual(E.prochainTri({ k: 'nom', asc: true }, 'nom'), { k: 'nom', asc: false });

  global.EF = require('../frontend/common.js');
  const h = E.ligneHtml({ id: 'Q9', nom: '<img src=x>', victoires: 0, tours: 0, premiere: 1950, derniere: 1950 });
  assert.match(h, /<a href="coureurs\.html\?id=Q9">&lt;img src=x&gt;<\/a>/);
  assert.match(h, /<td class="num">—<\/td><td class="num">—<\/td>/, 'zéro : un tiret, pas « 0 »');
  // Identifiant qui n'est pas un élément Wikidata : nom sans lien.
  assert.strictEqual(E.lienFiche('"><script>', 'x'), 'x');
  assert.strictEqual(E.etapeHtml({ annee: 1950, etape: 'étape 12a', cle: '12a' }), '<li><a href="edition.html?annee=1950&amp;etape=12a">1950, étape 12a</a></li>');
  assert.strictEqual(E.etapeHtml({ annee: 1950, etape: '<b>' }), '<li>1950, &lt;b&gt;</li>');
  // Étape non transcrite d'une édition qui a sa page : l'année y mène.
  assert.strictEqual(E.etapeHtml({ annee: 1950, etape: 'étape 4' }, new Set([1950])), '<li><a href="edition.html?annee=1950">1950</a>, étape 4</li>');
  assert.match(E.palmaresHtml({ palmares: [{ cle: 'v', libelle: 'V', annees: [1949, 1950] }] }, new Set([1950])), /<td>1949, <a href="edition\.html\?annee=1950">1950<\/a><\/td>/);
  // ø, ł, ß : cherchés sans leur signe (relecture adverse).
  const nordiques = [{ id: 'Q7', nom: 'Jørgen Vagn Pedersen' }, { id: 'Q8', nom: 'Michał Kwiatkowski' }, { id: 'Q9', nom: 'Hans Weiß' }];
  assert.deepStrictEqual(['jorgen', 'michal', 'weiss', 'JØRGEN'].map((q) => E.filtrer(nordiques, q).map((c) => c.id).join()), ['Q7', 'Q8', 'Q9', 'Q7']);
  assert.match(E.palmaresHtml({ palmares: [{ cle: 'v', libelle: '<i>V', annees: [1949, 1950] }] }), /<th scope="row">&lt;i&gt;V<\/th><td>1949, 1950<\/td>/);
  assert.strictEqual(E.palmaresHtml({ palmares: [] }), '');
  assert.doesNotMatch(E.ecartsHtml([{ annee: 1950, etape: '<b>', id: 'Q1', wikidata: '<i>', nous: '<u>' }]), /<b>|<i>|<u>/);
  assert.match(E.ecartsHtml([{ annee: 1950, etape: 'étape 1', id: 'Q1', wikidata: 'A', nous: null }]), /<em>étape non retrouvée<\/em>/);
  delete global.EF;
});

test('page : phrases de résumé et de recoupement', () => {
  assert.strictEqual(E.resume({ victoires: 34, tours: 5, premiere: 1969, derniere: 1975 }), "34 victoires d'étape, 5 Tours gagnés, de 1969 à 1975.");
  assert.strictEqual(E.resume({ victoires: 1, tours: 0, premiere: 1950, derniere: 1950 }), "1 victoire d'étape, en 1950.");
  assert.strictEqual(E.resume({ victoires: 0, tours: 1, premiere: 1956, derniere: 1956 }), "aucune victoire d'étape, 1 Tour gagné, en 1956.");
  const t = E.recoupementTexte({ concordantes: 2245, ecarts: new Array(103) }, 2348);
  assert.match(t, /^Pour 2\s245 des 2\s348 victoires/);
  assert.match(t, /Les 103 autres/);
  assert.doesNotMatch(E.recoupementTexte({ concordantes: 3, ecarts: [] }, 3), /autres/);
  assert.match(E.introTexte({ coureurs: 914, vainqueurs_etape: 867, sans_victoire: 47, victoires: 2348, dechues: 31 }), /914 coureurs : les 867 vainqueurs.*47 coureurs du palmarès.*31 victoires déchues/);
});

test('fiche : prologue avant l’étape 1 de son année, étapes dans l’ordre (issue #966)', () => {
  const v = C.construire({
    victoires: { coureurs: { Q1: { nom: 'A', victoires: [[1970, 'étape 23'], [1970, 'prologue'], [1970, 'étape 3'], [1970, 'étape 10'], [1969, 'étape 8b'], [1969, 'étape 8a'], [1970, 'Stage 10 to Stage 20']] } } },
    palmares: { editions: {} }, editions: {}, transcrites: () => [],
  });
  assert.deepStrictEqual(v.coureurs[0].etapes.map((e) => `${e.annee} ${e.etape}`),
    ['1969 étape 8a', '1969 étape 8b', '1970 prologue', '1970 étape 3', '1970 étape 10', '1970 étape 23', '1970 Stage 10 to Stage 20']);
  C._resetCache();
  const merckx = C.coureurs().coureurs.find((c) => c.id === 'Q103756');
  const de1970 = merckx.etapes.filter((e) => e.annee === 1970).map((e) => e.etape);
  assert.strictEqual(de1970[0], 'prologue');
  // Page : la fiche précède l'introduction, et dit où signaler une erreur.
  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'coureurs.html'), 'utf8');
  assert.ok(html.indexOf('id="coureur-fiche"') < html.indexOf('id="coureurs-intro"'));
  assert.match(html, /href="https:\/\/github\.com\/Opaland\/Tdf-generator\/issues\/new"[^>]*>La signaler/);
});

test('alias : seuls les alias en forme de nom sont gardés, cherchés et jamais affichés (issue #970)', () => {
  const garde = C.aliasGardes([
    'Le Cannibale', 'L’Ogre de Tervuren', ' Eddy  Merckx ', 'EDDY MERCKX', 'eddy mérckx', 'Merckx, Eddy', 'Eddy Merckx (cyclist)', 'Edouard "Eddy" Merckx',
    'Den bedst medicinere cykelrytter ved Tour de France i 1996.', 'Un deux trois quatre cinq six', 'X'.repeat(41), 'E. Merckx', 'Merckx Jr.', 'ab', 'Merckx 1969',
    'LE  CANNIBALE', '<b>Eddy</b>', null, 42,
  ], 'Eddy Merckx');
  assert.deepStrictEqual(garde, ['E. Merckx', 'L’Ogre de Tervuren', 'Le Cannibale']);
  // Relecture adverse : bien formé ne suffit pas (Wikidata porte aussi des
  // insultes) — sans mot du nom ni place dans la liste relue, écarté.
  assert.deepStrictEqual(C.aliasGardes(['Le Tricheur', 'Luigi', 'Jean Pierre Dupont'], 'Jean Dupont'), ['Jean Pierre Dupont']);
  assert.deepStrictEqual(C.aliasGardes(['Luigi', 'Spartacus'], 'Fabian Cancellara'), ['Spartacus'], 'prénom seul écarté, surnom relu gardé');
  // Un mot du nom, mais écarté nommément.
  assert.deepStrictEqual(C.aliasGardes(['Affaire Rumsas'], 'Raimondas Rumšas'), []);
  assert.deepStrictEqual(C.aliasGardes(undefined, 'A'), []);
  assert.strictEqual(C.aliasGardes(['Aa', 'Ab', 'Ac', 'Ad', 'Ae', 'Af', 'Ag', 'Ah'].map((x) => `${x} Zorro`), 'Zorro').length, 6, 'six au plus');
  // Jointure par élément ; le fichier n'est pas cru sur parole (filtre repassé).
  const v = C.construire({
    victoires: { coureurs: { Q1: { nom: 'Eddy Merckx', victoires: [[1969, 'étape 1']] }, Q2: { nom: 'Sans Alias', victoires: [[1969, 'étape 2']] } } },
    alias: { alias: { Q1: ['Le Cannibale', 'phrase, avec virgule'], Q9: ['Inconnu'], Q2: 'pas une liste' } },
  });
  assert.deepStrictEqual(v.coureurs.find((c) => c.id === 'Q1').autres, ['Le Cannibale']);
  assert.ok(!('autres' in v.coureurs.find((c) => c.id === 'Q2')));
  // Filtre de la page et recherche de l'en-tête.
  assert.deepStrictEqual(E.filtrer(v.coureurs, 'cannibale').map((c) => c.id), ['Q1']);
  assert.deepStrictEqual(E.filtrer(v.coureurs, 'merckx cannibale').map((c) => c.id), ['Q1']);
  const R = require('../frontend/recherche.js');
  const g = R.chercher(R.entrees({ coureurs: [['Q1', 'Eddy Merckx', 34, 5, ['Le Cannibale']], ['Q2', 'Sans Alias', 1, 0]] }), 'cannibale');
  assert.deepStrictEqual(g.map((x) => [x.groupe, x.items.map((i) => i.label)]), [['coureurs', ['Eddy Merckx']]]);
  // Jamais affichés : ni la ligne, ni la fiche, ni un résultat de recherche.
  const src = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'coureurs.js'), 'utf8');
  assert.strictEqual(src.split('.autres').length - 1, 1, 'une seule lecture de `autres`, dans le filtre');
  assert.ok(!/Cannibale/.test(R.resultatsHtml(g, 'cannibale', (x) => String(x))));
  // Fichier réel : chaque alias passe le filtre, aucun n'égale le nom.
  C._resetCache();
  const reel = C.coureurs();
  const doc = JSON.parse(fs.readFileSync(C.ALIAS_FILE, 'utf8'));
  const noms = new Map(reel.coureurs.map((c) => [c.id, c.nom]));
  assert.ok(Object.keys(doc.alias).length > 200);
  for (const [q, liste] of Object.entries(doc.alias)) {
    assert.ok(noms.has(q), `${q} n'est pas un coureur`);
    assert.deepStrictEqual(C.aliasGardes(liste, noms.get(q)), liste, q);
  }
  assert.deepStrictEqual(reel.coureurs.find((c) => c.id === 'Q103756').autres, ['L’Ogre de Tervuren', 'Le Cannibale']);
  // Jusqu'à l'index servi à la recherche de l'en-tête.
  const index = require('../pipeline/recherche').rechercheIndex();
  assert.deepStrictEqual(index.coureurs.find((c) => c[0] === 'Q103756')[4], ['L’Ogre de Tervuren', 'Le Cannibale']);
  assert.ok(R.chercher(R.entrees(index), 'cannibale').some((x) => x.groupe === 'coureurs' && x.items.some((i) => i.label === 'Eddy Merckx')));
});

test('relevé des alias : lignes SPARQL filtrées, fichier jamais écrasé par une réponse courte', () => {
  const S = require('../scripts/wikidata-vainqueurs');
  const l = (w, a) => ({ w: { value: `http://www.wikidata.org/entity/${w}` }, a: { value: a } });
  assert.deepStrictEqual(S.versAlias([l('Q20', 'Poupou'), l('Q3', 'Le Cannibale'), l('Q3', 'Merckx, Eddy'), l('Q99', 'Hors liste'), l('Q20', 'Raymond Poulidor'), { w: { value: 'x' } }], { Q3: 'Eddy Merckx', Q20: 'Raymond Poulidor', Q5: 'Sans' }),
    { Q3: ['Le Cannibale'], Q20: ['Poupou'] });
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'alias-'));
  const f = path.join(dir, 'a.json');
  const doc = (n) => ({ alias: Object.fromEntries(Array.from({ length: n }, (_, i) => [`Q${i + 1}`, ['Alias']])) });
  assert.strictEqual(S.ecrireAliasSansRecul(f, doc(10)), 10);
  assert.throws(() => S.ecrireAliasSansRecul(f, doc(8)), /incomplète/);
  assert.throws(() => S.ecrireAliasSansRecul(f, doc(0)), /incomplète/);
  assert.strictEqual(Object.keys(JSON.parse(fs.readFileSync(f, 'utf8')).alias).length, 10);
  assert.strictEqual(S.ecrireAliasSansRecul(f, doc(9)), 9);
  assert.deepStrictEqual(S.aliasNouveaux(f, { alias: { Q1: ['Alias', 'Neuf'], Q50: ['Autre'] } }), [['Q1', 'Neuf'], ['Q50', 'Autre']]);
  fs.rmSync(dir, { recursive: true });
});

test('1967 et 1968 : prologue et étape 1 mènent aux demi-étapes 1a et 1b (#1166)', () => {
  const victoires = { coureurs: { Q1: { nom: 'Jean Dupont', victoires: [[1968, 'prologue']] }, Q2: { nom: 'Paul Martin', victoires: [[1968, 'étape 1'], [1969, 'étape 1']] } } };
  const editions = {
    1968: { stages: [{ number: 1, winner: 'Jean Dupont (FRA)' }, { number: 1, winner: 'Paul Martin (FRA)' }, { number: 2, winner: 'X' }] },
    1969: { stages: [{ number: 1, winner: 'Paul Martin (FRA)' }, { number: 1, winner: 'Équipe' }] },
  };
  const v = C.construire({ victoires, editions, transcrites: () => ['1a', '1b'] });
  const cles = (id) => v.coureurs.find((c) => c.id === id).etapes.map((e) => `${e.annee}:${e.cle || '-'}`);
  assert.deepStrictEqual(cles('Q1'), ['1968:1a']);
  // 1969 : pas de « prologue » chez Wikidata, « étape 1 » reste telle quelle.
  assert.deepStrictEqual(cles('Q2'), ['1968:1b', '1969:-']);
  assert.deepStrictEqual([v.recoupement.concordantes, v.recoupement.ecarts.length], [3, 0]);
});
