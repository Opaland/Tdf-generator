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
  const ok = `Par rapport à 1978, dont la transcription est complète, la transcription partielle du Tour 1979 compte ${F.villes_etapes.nombre} villes-étapes contre ${F.villes_etapes.nombre_precedente}, `
    + `dont ${F.villes_etapes.nouvelles_nombre} nouvelles, comme ${F.villes_etapes.nouvelles[0]}.`;
  assert.deepStrictEqual(textes.verifierComparaison(ok, F), { ok: true, nombres: [], noms: [], formules: [] });
  assert.ok(!textes.verifierComparaison('Soit 4 villes de moins.', F).ok, 'différence calculée');
  assert.ok(!textes.verifierComparaison('Hinault gagne.', F).ok);
  assert.ok(!textes.verifierComparaison('Un parcours inédit, transcription partielle.', F).ok);
  // Relecture adverse : différence calculée égale à un autre nombre des
  // faits, transcription partielle tue.
  const d = Math.abs(F.villes_etapes.nombre - F.villes_etapes.nombre_precedente);
  for (const t of [`La transcription partielle compte ${d} villes-étapes de moins.`, `Transcription partielle : un écart de ${d} villes.`, `Transcription partielle, soit ${d} de plus.`]) {
    const v = textes.verifierComparaison(t, { ...F, extra: d });
    assert.ok(!v.ok && v.formules.some((f) => /calcul/.test(f)), t);
  }
  assert.ok(F.transcription_edition.transcription_complete === false, '1979 : partielle');
  const tu = textes.verifierComparaison(`Le Tour 1979 compte ${F.villes_etapes.nombre} villes-étapes.`, F);
  assert.deepStrictEqual(tu.formules, ['transcription partielle non signalée']);
  const complet = textes.comparaisonFacts(1978);
  if (complet.transcription_edition.transcription_complete && complet.transcription_precedente.transcription_complete) {
    assert.ok(textes.verifierComparaison(`Le Tour 1978 compte ${complet.villes_etapes.nombre} villes-étapes.`, complet).ok);
  }
  for (const w of ['Comparé', 'Désormais', 'Contrairement', 'Hormis']) assert.ok(textes.verifierComparaison(`${w} 1978, transcription partielle.`, F).ok, w);
  assert.ok(textes.verifierComparaison('La transcription historique partielle.', F).ok, '« historique » accepté');
  // Échantillon réel : « les deux éditions » accepté, « deux villes » non.
  assert.ok(textes.verifierComparaison('Transcription partielle : les deux éditions et des deux parcours.', F).ok);
  assert.ok(!textes.verifierComparaison('Transcription partielle : deux villes nouvelles.', F).ok);
  assert.match(textes.SYSTEM_COMPARAISON, /transcriptions partielles/);
  assert.match(textes.SYSTEM_COMPARAISON, /100 à 180 mots/);
});

test('script --type comparaison : vérifié puis stocké ; refus d’une cible non année', async () => {
  const file = path.join(os.tmpdir(), `recits-comparaison-${process.pid}.json`);
  try {
    const bon = `Par rapport à 1978, la transcription partielle du Tour 1979 compte ${F.villes_etapes.nombre} villes-étapes.`;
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
  assert.strictEqual(n.children[2].textContent, 'Rédigé avec de l\'IA');
  assert.strictEqual(EFEdition.comparaisonTexteNode({ createElement: el }, null), null);
});
