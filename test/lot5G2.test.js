'use strict';
// Lot 5, groupe 2 : retours de l'audit applicatif du 28/12 (#344) —
// #1044 (année absente), #1049 (Échap), #1050 (ville inconnue), #1053 (404).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.ETAPEFORGE_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ef-lot5g2-'));
process.env.ETAPEFORGE_OFFLINE = '1';

const EF = require('../frontend/common.js');
global.EF = EF;
const E = require('../frontend/edition.js');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('#1044 : la note d’une année absente nomme l’édition montrée, avant le titre', () => {
  const idx = [1951, 1952, 2026].map((year) => ({ year }));
  assert.match(E.anneeAbsenteHtml('1925', idx, '2026'), /La page montre l'édition 2026\./);
  assert.match(E.anneeAbsenteHtml('1915', idx, '2026'), /La page montre l'édition 2026\./);
  const html = lire('frontend/edition.html');
  assert.ok(html.indexOf('id="annee-absente"') < html.indexOf('id="edition-titre"'));
});

/** Double minimal d'un document : ne retient que les écouteurs posés. */
function fauxDocument() {
  const ecouteurs = {};
  return {
    ecouteurs,
    addEventListener: (type, f) => { (ecouteurs[type] = ecouteurs[type] || []).push(f); },
    envoyer(type, ev) { for (const f of ecouteurs[type] || []) f(ev); },
    querySelector: () => null,
    createElement: () => ({ setAttribute() {}, remove() {}, innerHTML: '' }),
  };
}

function fauxBouton() {
  const attrs = {};
  const clics = [];
  return {
    attrs,
    focus: () => { attrs.focus = true; },
    setAttribute: (k, v) => { attrs[k] = v; },
    removeAttribute: (k) => { delete attrs[k]; },
    addEventListener: (t, f) => clics.push(f),
    clic: () => Promise.all(clics.map((f) => f())),
  };
}

test('#1049 : Échap ferme le menu ☰ et rend le focus au bouton', () => {
  const doc = fauxDocument();
  const classes = new Set(['nav-open']);
  const header = { classList: { contains: (c) => classes.has(c), remove: (c) => classes.delete(c) } };
  const toggle = fauxBouton();
  EF.echapMenu(doc, header, toggle);
  doc.envoyer('keydown', { key: 'a' });
  assert.ok(classes.has('nav-open'));
  doc.envoyer('keydown', { key: 'Escape' });
  assert.ok(!classes.has('nav-open'));
  assert.strictEqual(toggle.attrs['aria-expanded'], 'false');
  assert.strictEqual(toggle.attrs.focus, true);
  // Menu déjà fermé : le focus n'est pas volé.
  delete toggle.attrs.focus;
  doc.envoyer('keydown', { key: 'Escape' });
  assert.strictEqual(toggle.attrs.focus, undefined);
});

test('#1049 : Échap ferme la bulle de version', async () => {
  const doc = fauxDocument();
  global.document = doc;
  const fetchReel = global.fetch;
  global.fetch = async (url, o) => (url === 'release-notes.json' ? { json: async () => [] } : fetchReel(url, o));
  try {
    const bouton = fauxBouton();
    EF.brancherVersion({ querySelector: () => bouton, appendChild() {}, ownerDocument: doc }, '2.0.0');
    await bouton.clic();
    assert.strictEqual(bouton.attrs['aria-expanded'], 'true');
    doc.envoyer('keydown', { key: 'Escape' });
    assert.strictEqual(bouton.attrs['aria-expanded'], 'false');
    assert.strictEqual(bouton.attrs.focus, true);
    // #1166 : refermée, la boîte n'existe plus, aria-controls non plus.
    assert.strictEqual(bouton.attrs['aria-controls'], undefined);
    await bouton.clic();
    assert.strictEqual(bouton.attrs['aria-controls'], 'version-notes');
    await bouton.clic();
    assert.strictEqual(bouton.attrs['aria-controls'], undefined);
  } finally {
    global.fetch = fetchReel;
    delete global.document;
  }
});

test('#1050 : une ville inconnue est annoncée, dans la page et dans l’onglet', async () => {
  const els = {};
  const el = (id) => (els[id] = els[id] || { id, textContent: '', innerHTML: '', hidden: true, value: '', addEventListener() {}, setAttribute(k, v) { this[k] = v; } });
  const doc = fauxDocument();
  doc.getElementById = el;
  doc.querySelector = el;
  doc.title = 'ÉtapeForge — Les villes-étapes du Tour';
  const stubs = { api: EF.api, qs: EF.qs, sortableHeaders: EF.sortableHeaders, initChrome: EF.initChrome };
  global.document = doc;
  Object.assign(EF, { api: async () => ({ villes: [] }), qs: () => 'zzz', sortableHeaders() {}, initChrome: async () => {} });
  try {
    delete require.cache[require.resolve('../frontend/villes.js')];
    require('../frontend/villes.js');
    await doc.ecouteurs.DOMContentLoaded[0]();
    assert.strictEqual(el('ville-fiche').hidden, false);
    assert.strictEqual(el('ville-titre').textContent, 'Ville inconnue');
    assert.match(el('ville-resume').textContent, /identifiant « zzz »/);
    assert.strictEqual(doc.title, 'ÉtapeForge — Ville inconnue');
    // Annoncée aux lecteurs d'écran : la fiche arrive après le chargement.
    assert.match(lire('frontend/villes.html'), /id="ville-resume"[^>]*role="status"/);
  } finally {
    Object.assign(EF, stubs);
    delete global.document;
  }
});

test('#1053 : adresse inconnue en local → page 404 en français avec la navigation', async () => {
  const { app } = require('../backend/server');
  const serveur = app.listen(0, '127.0.0.1');
  await new Promise((ok) => serveur.once('listening', ok));
  const base = `http://127.0.0.1:${serveur.address().port}`;
  try {
    for (const chemin of ['/zzz', '/a/b/c.html']) {
      const res = await fetch(base + chemin);
      const html = await res.text();
      assert.strictEqual(res.status, 404);
      assert.match(res.headers.get('content-type'), /text\/html/);
      assert.match(html, /<html lang="fr">/);
      assert.match(html, /Page introuvable/);
      assert.match(html, /href="\/edition\.html"/);
      assert.match(html, /href="\/traces\.html"/);
      assert.match(html, /href="\/style\.css"/);
      assert.doesNotMatch(html, /<script/);
    }
    const api = await fetch(`${base}/api/zzz`);
    assert.strictEqual(api.status, 404);
    assert.deepStrictEqual(await api.json(), { error: 'Route inconnue' });
  } finally {
    await new Promise((ok) => serveur.close(ok));
  }
});
