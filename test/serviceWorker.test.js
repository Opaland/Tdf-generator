'use strict';
// Story 42.2 : le service worker ne relaie que les requêtes de son origine.
// Relayées par fetch() dans le worker, les tuiles IGN et OSM tombaient sous
// la CSP du worker (connect-src 'self') : 0 tuile sur 15 avec le worker
// actif, 15 sur 15 sans — mesuré le 25/11/2026 avec Playwright. Story 52.2 :
// il revalide ce qu'il relaie (GitHub Pages sert avec max-age=600) et, sans
// réseau, dit « hors ligne » sans rien servir d'un cache. Ce test ne rejoue
// pas le navigateur : il exécute sw.js dans un faux contexte de worker.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { test } = require('node:test');
const assert = require('node:assert');

function loadWorker(reseau = async () => 'réponse') {
  const listeners = {};
  const appels = [];
  const ctx = {
    self: { location: { origin: 'https://app.example' }, skipWaiting() {}, clients: { claim: async () => {} } },
    fetch: (req, init) => { appels.push([req, init]); return reseau(); },
    URL,
    Response,
  };
  ctx.self.addEventListener = (type, fn) => { listeners[type] = fn; };
  ctx.addEventListener = ctx.self.addEventListener;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'frontend', 'sw.js'), 'utf8'), ctx);
  return { listeners, appels };
}

function fire({ listeners }, url, extra = {}) {
  let reponse = null;
  listeners.fetch({ request: { url, method: 'GET', mode: 'cors', ...extra }, respondWith(p) { reponse = p; } });
  return reponse;
}

test('sw.js relaie les requêtes de son origine en les revalidant', () => {
  const w = loadWorker();
  assert.ok(fire(w, 'https://app.example/api/status'));
  assert.strictEqual(w.appels[0][1].cache, 'no-cache');
});

test('sw.js laisse au navigateur les tuiles, les autres origines et les écritures', () => {
  const w = loadWorker();
  for (const url of ['https://tile.openstreetmap.org/5/16/11.png', 'https://data.geopf.fr/wmts?SERVICE=WMTS']) {
    assert.strictEqual(fire(w, url), null, url);
  }
  assert.strictEqual(fire(w, 'https://app.example/api/stages', { method: 'POST' }), null);
});

test('sans réseau : une page le dit, et une donnée reste en échec', async () => {
  const w = loadWorker(async () => { throw new TypeError('réseau'); });
  const page = await fire(w, 'https://app.example/edition.html', { mode: 'navigate' });
  assert.strictEqual(page.status, 503);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.match(await page.text(), /hors ligne[\s\S]*Réessayer/i);
  const donnee = await fire(w, 'https://app.example/data/stages.json');
  assert.strictEqual(donnee.type, 'error');
});

test('sw.js ne met rien en cache', () => {
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'frontend', 'sw.js'), 'utf8'), /caches\.|indexedDB/);
});
