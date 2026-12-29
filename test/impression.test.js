'use strict';
// Impression (issue #1121) : la règle d'impression qui masque les boutons
// épargne les .row-toggle, qui portent le numéro d'étape et le nom de la côte.
// Le rendu réel en média « print » est vérifié par scripts/e2e-smoke.js.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const css = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'style.css'), 'utf8');

test('impression : aucun sélecteur ne masque les .row-toggle', () => {
  const regles = css.match(/@media print \{\s*(?:\/\*[\s\S]*?\*\/\s*)?header\.topbar[^{]*\{/);
  assert.ok(regles, 'bloc d’impression introuvable');
  const selecteurs = regles[0].slice(regles[0].indexOf('header.topbar'), -1).split(',').map((s) => s.trim());
  assert.ok(selecteurs.includes('button:not(.row-toggle)'), selecteurs.join(' | '));
  assert.ok(!selecteurs.includes('button'));
});
