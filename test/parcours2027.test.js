'use strict';
// Tour 2027 : parcours présenté le 22/10/2026, course à venir (#1119, #1120).

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const racine = path.join(__dirname, '..');
const lire = (f) => fs.readFileSync(path.join(racine, f), 'utf8');

// Les textes qui parlent du Tour 2027 au lecteur ou au mainteneur.
const TEXTES = ['frontend/archives.html', 'README.md', 'docs/PRESENTATION.md', 'scripts/demo-2027.js'];
const PERIME = /2027[^.]{0,120}(pas (encore )?(été )?annoncé|aucun[^.]{0,40}annoncé)|(aucun|pas)[^.]{0,60}(Tour )?2027[^.]{0,60}annoncé|2027\*{0,2}[^.]{0,200}attend l'annonce/i;

test('aucun texte ne dit que le Tour 2027 n\'est pas annoncé (#1119)', () => {
  for (const f of TEXTES) {
    const texte = lire(f).replace(/^\/\/ ?/gm, '').replace(/\s+/g, ' ');
    assert.doesNotMatch(texte, PERIME, f);
  }
});

test('la page Archives date l\'annonce et cite la source officielle (#1119)', () => {
  const page = lire('frontend/archives.html');
  assert.match(page, /22\/10\/2026/);
  assert.match(page, /href="https:\/\/www\.letour\.fr\/fr\/parcours-general"/);
});
