'use strict';
// Victoire d'étape retirée, dite sur la fiche comme sur la page d'édition (story 44.29).

const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-retiree-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test, after } = require('node:test');
const assert = require('node:assert');
global.location = { search: '' };
global.EF = require('../frontend/common.js');
global.EFProfile = require('../frontend/profile.js');
const { getDb, closeDb } = require('../backend/db');
const { loadStageFull } = require('../pipeline/generate');
const { vainqueurHtml } = require('../frontend/stage.js');

after(() => { closeDb(); fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true }); });

function fiche({ year, numero, vainqueur, category = 'hommes', custom = 0 }) {
  const db = getDb();
  const ed = db.prepare('INSERT INTO editions (year, name, is_custom, category) VALUES (?, ?, ?, ?)').run(year, 'E', custom, category).lastInsertRowid;
  const id = db.prepare('INSERT INTO stages (edition_id, stage_order, name, source) VALUES (?, ?, ?, ?)').run(ed, numero, 'X', JSON.stringify({ vainqueur })).lastInsertRowid;
  const f = loadStageFull(id);
  return { retiree: f.victoire_retiree, html: vainqueurHtml(f.stage.source, f.edition, null, f.victoire_retiree) };
}

test('étape et prologue gagnés par le coureur déchu : barrés, avec la source', () => {
  for (const numero of [8, 0]) {
    const f = fiche({ year: 1999, numero, vainqueur: 'Lance Armstrong (USA)' });
    assert.strictEqual(f.retiree, 'Lance Armstrong');
    assert.match(f.html, /<s>Lance Armstrong \(USA\)<\/s> <b>victoire retirée depuis<\/b> \(Wikidata, CC0\)/);
  }
});

test('Wikipédia ne nomme personne (1977/18) : le nom vient de Wikidata, échappé', () => {
  for (const vainqueur of ['no winner', null]) {
    const { html } = fiche({ year: 1977, numero: 18, vainqueur });
    assert.match(html, /<s>Joaquim Agostinho<\/s> <b>victoire retirée depuis<\/b> — source : Wikidata/);
    assert.doesNotMatch(html, /wikipedia/i);
  }
  assert.match(vainqueurHtml(null, { year: 1977 }, null, '<i>x'), /<s>&lt;i&gt;x<\/s>/);
});

test('coureur reclassé, autre étape, autre catégorie, tour personnel : rien', () => {
  const cas = [
    { year: 1999, numero: 8, vainqueur: 'Alex Zülle (SUI)' },
    { year: 1999, numero: 1, vainqueur: 'Jaan Kirsipuu (EST)' },
    { year: 1999, numero: 8, vainqueur: 'Lance Armstrong (USA)', category: 'femmes' },
    { year: 1999, numero: 8, vainqueur: 'Lance Armstrong (USA)', custom: 1 },
  ];
  for (const c of cas) {
    const f = fiche(c);
    assert.strictEqual(f.retiree, undefined, JSON.stringify(c));
    assert.doesNotMatch(f.html, /retirée/);
  }
});
