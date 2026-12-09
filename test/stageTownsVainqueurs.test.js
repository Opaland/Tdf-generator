'use strict';
// Vainqueurs d'étape dans stage_towns.json (issue #688) : la relecture des
// pages n'ajoute que `winner`, et seulement si les étapes correspondent.
const os = require('os');
const path = require('path');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-vainqueurs-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test } = require('node:test');
const assert = require('node:assert');
const { mergeWinners, winnerCell } = require('../scripts/build-stage-towns');

const etape = (number, extra = {}) => ({ number, start: { label: 'A', lat: 1, lon: 2 }, finish: { label: 'B', lat: 3, lon: 4 }, ...extra });

test('mergeWinners : n\'ajoute que le vainqueur, positions intactes', () => {
  const stages = [etape(1), etape(2, { winner: 'ancien' })];
  const avant = JSON.stringify(stages.map(({ start, finish }) => ({ start, finish })));
  assert.strictEqual(mergeWinners(stages, [{ number: 1, winner: ' Jan  Raas (NED) ' }, { number: 2, winner: null }]), true);
  assert.strictEqual(stages[0].winner, 'Jan Raas (NED)');
  assert.ok(!('winner' in stages[1]), 'une cellule vide retire un ancien vainqueur');
  assert.strictEqual(JSON.stringify(stages.map(({ start, finish }) => ({ start, finish }))), avant);
});

test('mergeWinners : étapes différentes (nombre ou numéros) → rien n\'est modifié', () => {
  const stages = [etape(1), etape(2)];
  assert.strictEqual(mergeWinners(stages, [{ number: 1, winner: 'X (FRA)' }]), false);
  assert.strictEqual(mergeWinners(stages, [{ number: 1, winner: 'X (FRA)' }, { number: 3, winner: 'Y (FRA)' }]), false);
  assert.ok(stages.every((s) => !('winner' in s)));
});

test('winnerCell : espaces, accolade de balisage, longueur', () => {
  assert.strictEqual(winnerCell('Emile Masson (BEL)}'), 'Emile Masson (BEL)');
  assert.strictEqual(winnerCell('   '), null);
  assert.strictEqual(winnerCell(42), null);
  assert.strictEqual(winnerCell('x'.repeat(121)), null);
});

test('stage_towns.json : vainqueurs lus pour 1978, équipe et étape annulée gardées telles quelles', () => {
  const st = require('../pipeline/data/stage_towns.json').editions['1978'].stages;
  assert.strictEqual(st.find((s) => s.number === 14).winner, 'Joop Zoetemelk (NED)');
  assert.strictEqual(st.find((s) => s.number === 4).winner, 'TI–Raleigh–McGregor');
});
