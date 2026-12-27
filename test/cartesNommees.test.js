'use strict';
// Chaque conteneur passé à L.map() dit ce que la carte montre (story 50.13,
// issue #990) : sans nom, un lecteur d'écran entre dans ses boutons et ses
// marqueurs sans l'annoncer.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const FRONT = path.join(__dirname, '..', 'frontend');
const lire = (f) => fs.readFileSync(f, 'utf8');
const ids = (src) => [...src.matchAll(/\bL\.map\((['"])([^'"]+)\1/g)].map((m) => m[2]);
const balises = (src, id) => [...src.matchAll(/<div\b[^>]*>/g)].map((m) => m[0]).filter((b) => b.includes(` id="${id}"`));
const nommee = (b) => /\srole="region"/.test(b) && /\saria-label="[^"]{5,}"/.test(b);

test('cartes des pages : rôle et nom sur chaque conteneur de L.map()', () => {
  let vues = 0;
  for (const f of fs.readdirSync(FRONT).filter((x) => x.endsWith('.html'))) {
    const html = lire(path.join(FRONT, f));
    const scripts = [...html.matchAll(/<script src="\/?([\w-]+\.js)/g)].map((m) => path.join(FRONT, m[1])).filter((p) => fs.existsSync(p));
    for (const id of new Set(scripts.flatMap((p) => ids(lire(p))))) {
      for (const b of balises(html, id)) {
        vues += 1;
        assert.ok(nommee(b), `${f} : ${b}`);
      }
    }
  }
  assert.ok(vues >= 7, `cartes trouvées : ${vues}`);
});

test('aucun L.map() ne vise un conteneur que ce contrôle ne lit pas', () => {
  const tous = fs.readdirSync(FRONT).filter((x) => x.endsWith('.js')).map((x) => lire(path.join(FRONT, x)));
  for (const src of tous) assert.strictEqual((src.match(/\bL\.map\(/g) || []).length, ids(src).length, 'L.map() sans identifiant littéral');
});

test('cartes des mini-sites exportés : rôle et nom', () => {
  const src = lire(path.join(__dirname, '..', 'backend', 'exports.js'));
  const b = balises(src, 'map');
  assert.strictEqual(b.length, ids(src).length);
  for (const x of b) assert.ok(nommee(x), x);
});
