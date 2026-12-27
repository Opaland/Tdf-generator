'use strict';
// Le contrôle des liens voit bien chaque sorte de lien mort (story 50.17) ;
// il est appliqué au site construit dans test/staticSiteSocle.test.js.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { test } = require('node:test');
const assert = require('node:assert');
const { liensInternes } = require('./helpers/liensInternes');

const SITE = 'https://exemple.test/Appli/';

test('liens internes : absent, ancre, hors du site ; redirection, sitemap ; ni externe, ni script', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-liens-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'sous'));
  fs.writeFileSync(path.join(dir, 'index.html'), `<p id="l'ancre"></p><a href="sous/a.html?x=1&amp;y=2#ici">ok</a><a href="#l&#39;ancre">ok</a>
    <a href="${SITE}sous/a.html">ok</a><a href="https://ailleurs.test/rien.html">externe</a><a href="mailto:x@y.z">courriel</a>
    <script src="absent.js">document.write('<a href="fantome.html">');</script>`);
  fs.writeFileSync(path.join(dir, 'sous/a.html'), `<h2 id="ici"></h2><a href="../">ok</a><a href="../index.html#rien">ancre</a>
    <a href="b.html">absent</a><a href="/index.html">racine</a><img src="${SITE}photo.jpg">`);
  fs.writeFileSync(path.join(dir, 'sous/c&d é.html'), '<base href="/Appli/"><a href="sous/a.html">ok</a><a href="/Appli/">ok</a><a href="sous/c&amp;d%20%C3%A9.html">ok</a><a href="http://[">illisible</a>');
  fs.writeFileSync(path.join(dir, 'vieux.html'), '<meta http-equiv="refresh" content="0; url=sous/a.html#ici"><meta http-equiv="refresh" content="0; url=parti.html">');
  fs.writeFileSync(path.join(dir, 'sitemap.xml'), `<loc>${SITE}</loc><loc>${SITE}perdu.html</loc>`);
  const { liens, morts } = liensInternes(dir, SITE);
  assert.deepStrictEqual(morts.sort(), [
    'index.html -> absent.js (fichier absent)',
    `sitemap.xml -> ${SITE}perdu.html (fichier absent)`,
    'sous/a.html -> ../index.html#rien (ancre absente)',
    'sous/a.html -> /index.html (hors du site)',
    'sous/a.html -> b.html (fichier absent)',
    `sous/a.html -> ${SITE}photo.jpg (fichier absent)`,
    'sous/c&d é.html -> http://[ (illisible)',
    'vieux.html -> parti.html (fichier absent)',
  ]);
  assert.strictEqual(liens, 17);
});
