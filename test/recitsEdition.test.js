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
  assert.strictEqual(F78.etapes_transcrites, recits.curatedKeys(1978).length);
  assert.strictEqual(F78.date_debut_texte, '29 juin 1978');
  assert.ok(F78.villes_etapes.includes('Saint-Étienne') && F78.villes_etapes.includes('Paris Champs-Élysées'));
  assert.strictEqual(F78.cols_marquants[0].nom, 'Col du Tourmalet');
  assert.ok(F78.cols_marquants.length <= 8);
  // Cols triés par catégorie puis altitude, une fois chacun.
  assert.strictEqual(new Set(F78.cols_marquants.map((c) => c.nom)).size, F78.cols_marquants.length);
  assert.strictEqual(F78.par_rapport_a.edition, 1977);
  assert.doesNotMatch(JSON.stringify(F78), /imprimés|hypoth|note/i, 'note de curation dans les faits');
  assert.strictEqual(textes.editionFacts(1903), null, 'édition non curée');
});

test('vérification : nombres de même nature, noms des faits, aucun nombre en lettres', () => {
  const ok = 'Le Tour 1978 part de Leiden le 29 juin 1978 et rejoint Paris Champs-Élysées le 23 juillet 1978. '
    + 'Le Col du Tourmalet culmine à 2113 m, en 1re catégorie, et Wikipédia donne 4078 km au total.';
  assert.deepStrictEqual(textes.verifier(ok, F78), { ok: true, nombres: [], noms: [] });
  // 2113 est une altitude, pas une distance.
  assert.ok(textes.verifier('Une étape de 2113 km.', F78).nombres.includes('2113 (km)'));
  assert.ok(textes.verifier('Bernard Hinault gagne.', F78).noms.includes('Bernard'));
  assert.ok(textes.verifier('Vingt-deux étapes.', F78).nombres.length);
  assert.ok(!textes.verifier('Le Tour compte 25 étapes au programme.', F78).nombres.length, 'nombre d’étapes, fait simple');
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
  await assert.rejects(main(['--type', 'col', '1978', '--dry-run'], { log: () => {} }), /--type attend/);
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
  assert.match(el('edition-presentation-meta').textContent, /Rédigé par Claude \(m\)/);
  assert.strictEqual(el('edition-presentation').style.display, '');
  EFEdition.remplirPresentation(doc, null);
  assert.strictEqual(el('edition-presentation').style.display, 'none');
});
