'use strict';
// Un tracé enregistré dont l'empreinte ne correspond plus à la transcription
// est écarté en silence (tracesEdition) : l'étape perd son tracé sur le site.
// Constaté le 30/12/2026 : 60 tracés de 1957 à 1959, points modifiés sans
// relancer scripts/tracer-itineraires.js.
const test = require('node:test');
const assert = require('node:assert');
const T = require('../pipeline/traces');

test('chaque tracé enregistré est servi avec la transcription du moment', () => {
  const editions = T.editionsTranscrites();
  const ecartes = [];
  let lus = 0;
  for (const y of Object.keys(editions)) {
    const doc = T.lireFichier(y, T.DIR);
    if (!doc) continue;
    const servis = T.tracesEdition(y, { editions })?.etapes || {};
    for (const k of Object.keys(doc.etapes)) {
      lus++;
      if (!servis[k]) ecartes.push(`${y}/${k}`);
    }
  }
  assert.ok(lus > 1000);
  assert.deepStrictEqual(ecartes, [], 'relancer node scripts/tracer-itineraires.js sur ces étapes');
});
