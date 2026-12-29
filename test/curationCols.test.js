'use strict';
// Curation : la côte de Saint-Rémy (#1144), le village de Huez (#1145), les
// fiches de col en double, les altitudes à relire et le départ de 1903 (#1146).
const { test } = require('node:test');
const assert = require('node:assert');
const ep = require('../pipeline/editionPages');

const ed = ep.readEditions();
const points = (re) => Object.entries(ed).flatMap(([y, e]) => Object.entries(e.stages || {}).flatMap(([s, st]) => (st.towns || []).filter((t) => re.test(t.label)).map((t) => ({ ...t, etape: `${y}/${s}` }))));

test('côte de Saint-Rémy : la même position dans toutes les éditions (#1144)', () => {
  const cotes = points(/^Côte de Saint-Rémy/).filter((t) => t.kind === 'côte');
  assert.strictEqual(cotes.length, 20);
  assert.deepStrictEqual(cotes.filter((t) => t.lat !== 48.71948 || t.lon !== 2.08413 || t.geocodeAs).map((t) => t.etape), []);
});

test('Huez : mairie ou église, jamais le centre de la commune (#1145, #591)', () => {
  const huez = points(/^Huez/).filter((t) => Number.isFinite(t.lat));
  assert.ok(huez.length > 20);
  const permis = new Set(['45.08126,6.0576', '45.0774,6.05328']);
  assert.deepStrictEqual(huez.filter((t) => !permis.has(`${t.lat},${t.lon}`)).map((t) => t.etape), []);
});
