'use strict';
// Issue #677 : récit de chaque édition (type « edition » du socle des
// textes Claude). Faits assemblés par le code, vérification générique,
// stockage avec empreinte, lancement par le même script et le même harnais ;
// aucun appel réseau (double test/helpers/fauxClaude.js).
const os = require('os');
const fs = require('fs');
const path = require('path');
const { test } = require('node:test');
const assert = require('node:assert');
const textes = require('../pipeline/textes');
const recits = require('../pipeline/recits');
const { main } = require('../scripts/generate-recits');
const { fauxClient, reponse } = require('./helpers/fauxClaude');

const F78 = textes.editionFacts(1978);

test('faits de 1978 : tirés des données curées, sans notes de curation', () => {
  assert.strictEqual(F78.edition, 1978);
  assert.strictEqual(F78.etapes_numerotees_au_programme, 22, 'demi-étapes comptées une fois, prologue à part');
  assert.strictEqual(F78.prologue_au_programme, true);
  assert.strictEqual(F78.etapes_numerotees_transcrites, 22);
  assert.strictEqual(F78.date_debut_texte, '29 juin 1978');
  assert.strictEqual(F78.depart_premiere_etape, 'Leiden');
  assert.strictEqual(F78.arrivee_derniere_etape, 'Paris Champs-Élysées');
  assert.ok(F78.villes_etapes.includes('Saint-Étienne'));
  // « Bruxelles (Heysel) » et « Bruxelles » : une seule ville.
  assert.strictEqual(F78.villes_etapes.filter((v) => /^Bruxelles/.test(v)).length, 1);
  assert.strictEqual(F78.cols_marquants[0].nom, 'Col du Tourmalet');
  assert.strictEqual(new Set(F78.cols_marquants.map((c) => c.nom)).size, F78.cols_marquants.length);
  assert.deepStrictEqual([F78.par_rapport_a.edition, F78.par_rapport_a.etapes_numerotees_transcrites], [1977, 21]);
  // Ni distance totale ni contre-la-montre : pas des faits vérifiés.
  assert.ok(!('distance_totale_wikipedia_km' in F78) && !Object.keys(F78).some((k) => /montre/.test(k)));
  assert.strictEqual(textes.editionFacts(1903), null, 'édition non curée');
});

test('aucune édition curée ne fuit de note de curation dans ses faits', () => {
  for (const y of Object.keys(recits.sources().itineraries)) {
    const f = JSON.stringify(textes.editionFacts(y));
    assert.doesNotMatch(f, /imprim|hypoth|règle|vol d.oiseau|non repris|graduation|mesur/i, y);
  }
});

test('1975 : dernière étape non transcrite → aucune arrivée finale donnée', () => {
  const f = textes.editionFacts(1975);
  assert.ok(!('arrivee_derniere_etape' in f), `arrivée ${f.arrivee_derniere_etape}`);
  assert.strictEqual(f.date_fin_texte, '20 juillet 1975');
});

test('vérification : nombres de même nature, noms des faits, aucun nombre en lettres', () => {
  const ok = 'Le Tour 1978 part de Leiden le 29 juin 1978 et rejoint Paris Champs-Élysées le 23 juillet 1978. '
    + 'Le Col du Tourmalet culmine à 2113 m, en 1re catégorie, lors de la 11e étape.';
  assert.deepStrictEqual(textes.verifier(ok, F78), { ok: true, nombres: [], noms: [] });
  assert.ok(textes.verifier('Une étape de 2113 km.', F78).nombres.includes('2113 (km)'));
  assert.ok(textes.verifier('Bernard Hinault gagne.', F78).noms.includes('Bernard'));
  assert.ok(textes.verifier('Vingt-deux étapes.', F78).nombres.length);
  // Relecture adverse : une date fabriquée avec un numéro d'étape.
  assert.ok(!textes.verifier('Le 14 juillet 1978, le peloton roule.', F78).ok);
  assert.ok(textes.verifier('La 14e étape mène au Puy de Dôme.', F78).ok);
  assert.ok(!textes.verifier('La 5e étape est plate.', F78).ok, 'étape sans fait');
  // Catégories énumérées.
  assert.ok(textes.verifier('Des cols de 1re et de 2e catégories.', F78).ok);
  // Pas de massif ni de pays (absents des faits).
  assert.ok(textes.verifier('Les Pyrénées puis les Alpes.', F78).noms.length);
});

test('textes plausibles : acceptés (mots courants en tête de phrase)', () => {
  const textesOk = [
    'Parmi les cols, le Col du Tourmalet domine avec 2113 m.',
    'Chaque étape transcrite part d’une ville du programme.',
    'Seules 22 étapes numérotées sont transcrites sur 22.',
    'Plusieurs cols de 1re catégorie jalonnent le parcours, dont le Puy de Dôme à 1415 m.',
    'Voici le Tour 1978, du 29 juin 1978 au 23 juillet 1978.',
    'Par rapport à 1977, Leiden et Saint-Étienne ne figuraient pas dans sa transcription.',
  ];
  for (const t of textesOk) assert.deepStrictEqual(textes.verifier(t, F78), { ok: true, nombres: [], noms: [] }, t);
});

test('état et texte courant : absent, à jour, périmé', () => {
  const doc = { narratives: {} };
  assert.strictEqual(textes.etat('edition', '1978', doc), 'absent');
  doc.narratives['1978'] = { text: 'x', model: 'm', generated_at: 't', facts_hash: recits.factsHash(F78) };
  assert.strictEqual(textes.etat('edition', '1978', doc), 'a_jour');
  assert.deepStrictEqual(textes.texteCourant('edition', '1978', doc), { text: 'x', model: 'm', generated_at: 't' });
  doc.narratives['1978'].facts_hash = 'autre';
  assert.strictEqual(textes.etat('edition', '1978', doc), 'perime');
  assert.strictEqual(textes.texteCourant('edition', '1978', doc), null, 'texte périmé affiché');
  assert.strictEqual(textes.etat('edition', '1903', doc), 'sans_faits');
});

test('script --type edition : vérifié puis stocké ; écarté sinon ; essai à blanc sans appel', async () => {
  const file = path.join(os.tmpdir(), `recits-edition-${process.pid}.json`);
  try {
    const logs = [];
    const r0 = await main(['--type', 'edition', '1978', '--dry-run'], { file, log: (l) => logs.push(l) });
    assert.strictEqual(r0.done, 1);
    assert.match(logs.join('\n'), /1978 : \d+ étapes transcrites/);
    assert.ok(!fs.existsSync(file), 'essai à blanc : rien écrit');
    const bon = 'Le Tour 1978 part de Leiden le 29 juin 1978.\n\nLe Col du Tourmalet culmine à 2113 m.';
    const client = fauxClient([reponse(bon), reponse('Bernard Hinault.'), reponse('Bernard Hinault.')]);
    await main(['--type', 'edition', '1978', '1977'], { file, client, log: () => {} });
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepStrictEqual(Object.keys(doc.narratives), ['1978'], '1977 écartée, jamais stockée');
    assert.strictEqual(doc.narratives['1978'].facts_hash, recits.factsHash(F78));
    assert.match(client.calls[0].system, /présentation d'une édition/);
    assert.strictEqual(textes.texteCourant('edition', '1978', doc).text, bon);
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('script : --type inconnu ou étape avec le type edition refusés', async () => {
  await assert.rejects(main(['--type', 'inconnu', '1978', '--dry-run'], { log: () => {} }), /--type attend/);
  await assert.rejects(main(['--type', 'edition', '1978/14', '--dry-run'], { log: () => {} }), /attend des années/);
});

test('lecture : /api/recits/:année et data/recits-<année>.json portent le récit de l’édition', () => {
  const { recitsEtEdition } = require('../backend/routes/recits');
  const r = recitsEtEdition(1978);
  assert.ok('recits' in r && 'edition' in r);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'build-site.js'), 'utf8'), /recitsEtEdition\(e\.year\)/);
});

test('affichage : texte seul, avertissement, masqué sans récit', () => {
  global.EF = require('../frontend/common.js');
  const EFEdition = require('../frontend/edition.js');
  const els = {};
  const el = (id) => (els[id] ||= { id, style: {}, textContent: '', children: [], replaceChildren(...c) { this.children = c; } });
  const doc = { getElementById: el, createElement: () => ({ textContent: '' }) };
  EFEdition.remplirPresentation(doc, { text: '<b>a</b>\n\nb', model: 'm' });
  assert.deepStrictEqual(el('edition-presentation-texte').children.map((c) => c.textContent), ['<b>a</b>', 'b']);
  assert.strictEqual(el('edition-presentation-meta').textContent, 'Rédigé avec de l\'IA');
  assert.strictEqual(el('edition-presentation').style.display, '');
  EFEdition.remplirPresentation(doc, null);
  assert.strictEqual(el('edition-presentation').style.display, 'none');
});
