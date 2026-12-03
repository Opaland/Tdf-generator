'use strict';
// Issue #680, partie 2 : ce qui change par rapport à l'édition précédente,
// mis en mots par Claude à partir des seules différences calculées (type
// « comparaison »). Aucun appel réseau (double test/helpers/fauxClaude.js).
const os = require('os');
const fs = require('fs');
const path = require('path');
const { test } = require('node:test');
const assert = require('node:assert');
const textes = require('../pipeline/textes');
const recits = require('../pipeline/recits');
const { main } = require('../scripts/generate-recits');
const { fauxClient, reponse } = require('./helpers/fauxClaude');

const F = textes.comparaisonFacts(1979);
const C = textes.comparaison(1979);

test('faits : différences de comparaison(), listes tronquées, totaux gardés', () => {
  assert.strictEqual(F.edition, 1979);
  assert.strictEqual(F.precedente, 1978);
  assert.strictEqual(F.villes_etapes.nouvelles_nombre, C.villes_etapes.nouvelles.length);
  assert.ok(F.villes_etapes.nouvelles.length <= 10);
  assert.deepStrictEqual(F.villes_etapes.nouvelles, C.villes_etapes.nouvelles.slice(0, 10));
  assert.strictEqual(F.cols.absents_nombre, C.cols.absents.length);
  assert.strictEqual(F.transcription_edition.transcription_complete, C.transcriptions[1979].complete);
  assert.strictEqual(textes.comparaisonFacts(1903), null);
});

test('vérification : texte fidèle accepté ; calcul, nom ou formule rejetés', () => {
  const ok = `Par rapport à 1978, le Tour 1979 compte ${F.villes_etapes.nombre} villes-étapes contre ${F.villes_etapes.nombre_precedente}, `
    + `dont ${F.villes_etapes.nouvelles_nombre} nouvelles, comme ${F.villes_etapes.nouvelles[0]}.`;
  assert.deepStrictEqual(textes.verifierComparaison(ok, F), { ok: true, nombres: [], noms: [], formules: [] });
  assert.ok(!textes.verifierComparaison('Soit 4 villes de moins.', F).ok, 'différence calculée');
  assert.ok(!textes.verifierComparaison('Hinault gagne.', F).ok);
  assert.ok(!textes.verifierComparaison('Un parcours inédit.', F).ok);
  assert.match(textes.SYSTEM_COMPARAISON, /transcriptions partielles/);
  assert.match(textes.SYSTEM_COMPARAISON, /100 à 180 mots/);
});

test('script --type comparaison : vérifié puis stocké ; refus d’une cible non année', async () => {
  const file = path.join(os.tmpdir(), `recits-comparaison-${process.pid}.json`);
  try {
    const bon = `Par rapport à 1978, le Tour 1979 compte ${F.villes_etapes.nombre} villes-étapes.`;
    const client = fauxClient([reponse(bon), reponse('Hinault.'), reponse('Hinault.')]);
    await main(['--type', 'comparaison', '1979', '1980'], { file, client, log: () => {} });
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepStrictEqual(Object.keys(doc.narratives), ['1979']);
    assert.strictEqual(doc.narratives['1979'].facts_hash, recits.factsHash(F));
    assert.match(client.calls[0].system, /ce qui change d'une édition/);
    assert.strictEqual(textes.texteCourant('comparaison', '1979', doc).text, bon);
    await assert.rejects(main(['--type', 'comparaison', '1979/2', '--dry-run'], { log: () => {} }), /attend des années/);
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('lecture et affichage : comparaison_texte servi ; texte seul, avertissement', () => {
  const { recitsEtEdition } = require('../backend/routes/recits');
  assert.ok('comparaison_texte' in recitsEtEdition(1979));
  global.EF = require('../frontend/common.js');
  const EFEdition = require('../frontend/edition.js');
  const el = () => ({ textContent: '', className: '', children: [], replaceChildren(...c) { this.children = c; } });
  const n = EFEdition.comparaisonTexteNode({ createElement: el }, { text: '<img src=x onerror=1>\n\nb', model: 'm' });
  assert.deepStrictEqual(n.children.map((c) => c.textContent).slice(0, 2), ['<img src=x onerror=1>', 'b']);
  assert.match(n.children[2].textContent, /Rédigé par Claude \(m\)/);
  assert.strictEqual(EFEdition.comparaisonTexteNode({ createElement: el }, null), null);
});
