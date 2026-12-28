'use strict';
// Version affichée et mini changelog (release du 28/12/2026).
const test = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');
const notes = require('../frontend/release-notes.json');
const { version } = require('../package.json');

test('la version du paquet a son entrée de changelog, avec 3 points de résumé', () => {
  const n = notes.find((x) => x.version === version);
  assert.ok(n, `release-notes.json : rien pour ${version}`);
  assert.strictEqual(n.resume.length, 3);
  assert.ok(n.resume.every((p) => typeof p === 'string' && p));
  assert.strictEqual(require('../package-lock.json').version, version);
});

test('le pied de page porte le numéro de version, sur les deux sites', () => {
  for (const statique of [true, false]) {
    const h = EF.footerHtml({ attributions: 'x', version: '2.0.0' }, statique);
    assert.match(h, /<button type="button" class="version-btn" aria-expanded="false">version 2\.0\.0<\/button>/);
  }
  assert.doesNotMatch(EF.footerHtml({ attributions: 'x' }, true), /version-btn/);
});

test('résumé d\'une version : 3 points échappés ; rien si la version est inconnue', () => {
  const l = [{ version: '2.0.0', date: '2026-12-28', resume: ['A <b>', 'B', 'C'] }];
  const h = EF.resumeVersionHtml(l, '2.0.0');
  assert.strictEqual((h.match(/<li>/g) || []).length, 3);
  assert.ok(h.includes('A &lt;b&gt;'));
  assert.strictEqual(EF.resumeVersionHtml(l, '9.9.9'), '');
});
