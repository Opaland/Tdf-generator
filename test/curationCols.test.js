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

test('cols en double : une fiche par lieu (#1146)', () => {
  const { cols } = ep.colsIndex();
  const ids = new Set(cols.map((c) => c.id));
  for (const [tete, autre] of [['ballon-alsace', 'col-ballon-alsace'], ['cote-meracq', 'meracq'], ['cote-laffrey', 'laffrey']]) {
    assert.ok(cols.find((c) => c.id === tete).alias.includes(autre), `${autre} non réunie à ${tete}`);
    assert.ok(!ids.has(autre));
  }
});

test('altitudes qui jurent avec les autres éditions : réserve écrite (#1146)', () => {
  for (const [etape, re, m] of [['2018/15', /^Col de Sié$/, '928 m'], ['2022/10', /^Côte de Châtillon/, '661 m'], ['2010/10', /^Côte de Laffrey$/, '886 m']]) {
    const [t] = points(re).filter((p) => p.etape === etape);
    assert.match(t.note, new RegExp(`altitude à relire : ${m}`), etape);
  }
});

test('départ de 1903 : Montgeron dans les trois sources (#1146)', () => {
  const lire = (f) => require(`../pipeline/data/${f}.json`);
  const depart = lire('stage_towns').editions['1903'].stages[0].start;
  assert.strictEqual(depart.label, 'Montgeron');
  assert.match(depart.note, /wikipedia\.org/);
  assert.strictEqual(lire('historic_routes')['1903'].stages['1'].start, 'Montgeron');
  assert.match(lire('premieres').entrees.find((e) => e.id === 'premier-tour').texte, /Montgeron/);
});
