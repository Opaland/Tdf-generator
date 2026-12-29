'use strict';
// Issue #678 : histoire de chaque col d'au moins 3 passages (type « col » du
// socle des textes Claude). Faits assemblés par le code depuis l'index des
// cols, vérification générique, stockage avec empreinte, lancement par le
// même script et le même harnais ; aucun appel réseau
// (double test/helpers/fauxClaude.js).
const os = require('os');
const fs = require('fs');
const path = require('path');
const { test } = require('node:test');
const assert = require('node:assert');
const textes = require('../pipeline/textes');
const recits = require('../pipeline/recits');
const editionPages = require('../pipeline/editionPages');
const { main } = require('../scripts/generate-recits');
const { fauxClient, reponse } = require('./helpers/fauxClaude');

const IDX = editionPages.colsIndex();
const GAL = IDX.cols.find((c) => c.id === 'col-galibier');
const F = textes.colFacts('col-galibier');

test('faits du Galibier : tirés de l’index des cols, sans l’étendue des éditions transcrites', () => {
  assert.strictEqual(F.nom, 'Col du Galibier');
  assert.strictEqual(F.nature, 'col');
  assert.strictEqual(F.passages_transcrits, GAL.passages.length);
  assert.strictEqual(F.passages.length, GAL.passages.length);
  // Relecture adverse : l'étendue périmerait tous les textes à chaque
  // édition transcrite.
  assert.ok(!('editions_transcrites' in F));
  const ys = GAL.passages.map((p) => p.year);
  assert.strictEqual(F.premier_passage_transcrit.edition, Math.min(...ys));
  assert.strictEqual(F.dernier_passage_transcrit.edition, Math.max(...ys));
  assert.strictEqual(F.passages_par_decennie.reduce((s, d) => s + d.passages, 0), F.passages_transcrits);
  assert.strictEqual(F.altitudes_imprimees.reduce((s, a) => s + a.passages, 0) + F.passages_sans_altitude_imprimee, F.passages_transcrits);
  assert.strictEqual(F.categories_imprimees.reduce((s, a) => s + a.passages, 0) + F.passages_sans_categorie_imprimee, F.passages_transcrits);
  // Catégories en toutes lettres (« 1 » → « 1re catégorie », « HC »).
  for (const c of F.categories_imprimees) assert.match(c.categorie, /^(hors catégorie|[1-4](re|e) catégorie)$/);
  assert.ok(F.categories_imprimees.some((c) => c.categorie === 'hors catégorie'));
  // Ni coordonnées ni km : ni l'un ni l'autre n'est raconté.
  assert.doesNotMatch(JSON.stringify(F), /"(lat|lon|km|km_printed)"/);
});

test('moins de 3 passages ou col inconnu : aucun fait, aucun texte', () => {
  const petit = IDX.cols.find((c) => c.passages.length < textes.PASSAGES_MIN_COL);
  assert.ok(petit);
  assert.strictEqual(textes.colFacts(petit.id), null);
  assert.strictEqual(textes.colFacts('col-inexistant'), null);
  assert.strictEqual(textes.colFacts('__proto__'), null);
});

test('cols éligibles : 3 passages ou plus, du plus franchi au moins franchi ; même seuil sur la page', () => {
  const e = textes.colsEligibles();
  const n = (id) => IDX.cols.find((c) => c.id === id).passages.length;
  assert.ok(e.length > 10);
  assert.strictEqual(e.length, IDX.cols.filter((c) => c.passages.length >= 3).length);
  for (let i = 1; i < e.length; i++) assert.ok(n(e[i - 1]) >= n(e[i]), e[i]);
  assert.strictEqual(require('../frontend/col.js').PASSAGES_MIN_HISTOIRE, textes.PASSAGES_MIN_COL);
});

test('vérification : texte fidèle accepté ; nombre, nom, calcul ou massif inventés rejetés', () => {
  const ok = 'Dans les éditions transcrites, de 1959 à 2026, le Col du Galibier compte 34 passages, répartis sur 32 éditions. '
    + 'Le premier passage transcrit date de 1959, lors de la 18e étape ; le dernier, de 2026, à la 20e étape.\n\n'
    + 'Son altitude imprimée varie : 2556 m jusqu’en 2011, 2644 m en 1976, puis 2645 m et enfin 2642 m depuis 2017. '
    + 'Classé en 1re catégorie de 1964 à 1976, il passe hors catégorie de 1979 à 2011.';
  // Les faits viennent des données curées : le test suit leurs valeurs.
  const attendu = ok.replace('compte 34 passages', `compte ${F.passages_transcrits} passages`)
    .replace('sur 32 éditions', `sur ${F.editions_avec_passage} éditions`);
  assert.deepStrictEqual(textes.verifier(attendu, F), { ok: true, nombres: [], noms: [] });
  const v = textes.verifier('Le Galibier, 2600 m, dans les Alpes, gravi par Pantani.', F);
  assert.ok(v.nombres.includes('2600 (alt)'));
  assert.ok(v.noms.includes('Alpes') && v.noms.includes('Pantani'));
  // Un nombre absent des faits : « 2 » y entre dès qu'une décennie compte
  // deux passages (1957 et 1959 pour le Galibier), le test ne doit pas
  // dépendre des éditions transcrites.
  const presents = new Set(JSON.stringify(F).match(/\d+/g));
  let k = 2;
  while (presents.has(String(k))) k++;
  assert.ok(!textes.verifier(`Un passage tous les ${k} ans.`, F).ok, 'calcul');
  assert.ok(!textes.verifier('Il est franchi trente fois.', F).ok, 'nombre en lettres');
  assert.ok(!textes.verifier('Lors de la 5e étape.', F).ok, 'étape sans fait');
  // Ouvreurs de phrase courants acceptés (relecture adverse).
  for (const w of ['Culmine', 'Figure', 'Apparaît', 'Revient', 'Souvent', 'Imprimée', 'Écart', 'Évolution', 'Chacun']) {
    assert.ok(textes.verifier(`${w} en 1959.`, F).ok, w);
  }
  assert.ok(!textes.verifier('Culmine avec Merckx.', F).ok);
});

test('vérification de col : « première apparition » et formules d’exhaustivité rejetées', () => {
  for (const t of ['Première apparition en 1959.', 'Il fait son apparition en 1959.', 'Franchi sans interruption de 1959 à 2026.']) {
    const v = textes.verifierCol(t, F);
    assert.ok(!v.ok && v.formules.length, t);
  }
  assert.ok(textes.verifierCol('Premier passage transcrit en 1959.', F).ok);
  const d = textes.requeteCol(F);
  assert.ok(!d.verifier('Première apparition en 1959.').ok);
});

test('consigne : étendue transcrite, aucun calcul, ni coureur ni massif', () => {
  assert.match(textes.SYSTEM_COL, /éditions transcrites/);
  assert.match(textes.SYSTEM_COL, /ne calcule rien/);
  assert.match(textes.SYSTEM_COL, /Ne cite ni vainqueur, ni coureur/);
  assert.match(textes.SYSTEM_COL, /aucun nom de massif/);
  assert.match(textes.SYSTEM_COL, /100 à 200 mots/);
});

test('script --type col : vérifié puis stocké ; écarté sinon ; essai à blanc sans appel', async () => {
  const file = path.join(os.tmpdir(), `recits-col-${process.pid}.json`);
  try {
    const logs = [];
    const r0 = await main(['--type', 'col', 'cols', '--dry-run', '--limit', '3'], { file, log: (l) => logs.push(l) });
    assert.strictEqual(r0.done, 3);
    assert.match(logs.join('\n'), new RegExp(`^${textes.colsEligibles()[0]} : \\d+ passages`, 'm'));
    assert.ok(!fs.existsSync(file), 'essai à blanc : rien écrit');
    const bon = 'Le Col du Galibier : premier passage transcrit en 1959, à la 18e étape.';
    const client = fauxClient([reponse(bon), reponse('Gravi par Pantani.'), reponse('Gravi par Pantani.')]);
    await main(['--type', 'col', 'col-galibier', 'col-tourmalet'], { file, client, log: () => {} });
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepStrictEqual(Object.keys(doc.narratives), ['col-galibier'], 'Tourmalet écarté, jamais stocké');
    assert.strictEqual(doc.narratives['col-galibier'].facts_hash, recits.factsHash(F));
    assert.match(client.calls[0].system, /histoire d'un col/);
    assert.strictEqual(textes.texteCourant('col', 'col-galibier', doc).text, bon);
    doc.narratives['col-galibier'].facts_hash = 'autre';
    assert.strictEqual(textes.texteCourant('col', 'col-galibier', doc), null, 'texte périmé affiché');
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('script : une année avec le type col, un col avec le type etape refusés', async () => {
  await assert.rejects(main(['--type', 'col', '1978', '--dry-run'], { log: () => {} }), /identifiants de col/);
  await assert.rejects(main(['--type', 'etape', 'col-galibier', '--dry-run'], { log: () => {} }), /--type etape attend/);
  await assert.rejects(main(['--type', 'col', 'Col;id', '--dry-run'], { log: () => {} }), /argument inconnu/);
});

test('lecture : identifiant validé ; route, fichier statique et docs alignés', () => {
  const { recitCol } = require('../backend/routes/recits');
  assert.deepStrictEqual(recitCol('../etc'), { recit: null });
  assert.deepStrictEqual(recitCol('col-inexistant'), { recit: null });
  assert.ok('recit' in recitCol('col-galibier'));
  const EF = require('../frontend/common.js');
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'build-site.js'), 'utf8'), /recit-col-\$\{id\}\.json`, recitCol\(id\)/);
  assert.ok(EF);
});

test('mode statique : l’histoire d’un col lit data/recit-col-<id>.json', async () => {
  const EF = require('../frontend/common.js');
  const asked = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { asked.push(String(url)); return { ok: true, json: async () => ({}) }; };
  try {
    await EF.staticApi('/api/cols-history/col-galibier/recit');
    await EF.staticApi('/api/cols-history/17-tournants/recit');
    await assert.rejects(EF.staticApi('/api/cols-history/..%2Fx/recit'));
  } finally { globalThis.fetch = realFetch; }
  assert.deepStrictEqual(asked, ['data/recit-col-col-galibier.json', 'data/recit-col-17-tournants.json']);
});

test('affichage : texte seul, avertissement, masqué sans texte', () => {
  global.EF = require('../frontend/common.js');
  const EFCol = require('../frontend/col.js');
  const els = {};
  const el = (id) => (els[id] ||= { id, hidden: true, textContent: '', children: [], replaceChildren(...c) { this.children = c; } });
  const doc = { getElementById: el, createElement: () => ({ textContent: '' }) };
  EFCol.remplirHistoire(doc, { text: '<img src=x onerror=1>\n\nb', model: 'm' });
  assert.deepStrictEqual(el('col-histoire-texte').children.map((c) => c.textContent), ['<img src=x onerror=1>', 'b']);
  assert.strictEqual(el('col-histoire-meta').textContent, 'Rédigé avec de l\'IA');
  assert.strictEqual(el('col-histoire').hidden, false);
  EFCol.remplirHistoire(doc, null);
  assert.strictEqual(el('col-histoire').hidden, true);
  EFCol.remplirHistoire(doc, { text: '   ', model: 'm' });
  assert.strictEqual(el('col-histoire').hidden, true, 'texte vide');
});
