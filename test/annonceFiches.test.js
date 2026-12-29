'use strict';
// Parcours annoncé (#1166) : la fiche stage.html, son export HTML et le
// mini-site disent « course à venir » et « distance annoncée ».
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-annonce-fiches-${process.pid}`);
const { test, after } = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');
const EFProfile = require('../frontend/profile.js');
const { stageToStandaloneHtml, tourToStandaloneHtml } = require('../backend/exports');

after(() => {
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

const MENTION = /Parcours annoncé, course à venir/;

function etape(annonce) {
  const db = require('../backend/db').getDb();
  const ed = db.prepare('INSERT INTO editions (year, name, is_custom, source) VALUES (2027, ?, 0, ?)')
    .run('Tour de France 2027', JSON.stringify(annonce ? { annonce: '2026-10-22' } : {})).lastInsertRowid;
  const id = db.prepare(`INSERT INTO stages (edition_id, stage_order, name, state, source, official_distance_km, generated_distance_km)
    VALUES (?, 1, 'Étape 1 : A → B', 'done', '{"villes":"letour.fr"}', 180, 140)`).run(ed).lastInsertRowid;
  return { ed, id };
}

/** Exécute le script final de la page dans un faux DOM ; renvoie le HTML écrit. */
function rendu(html) {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const ecrits = [];
  const element = () => {
    const e = { appendChild: (c) => ecrits.push(c), className: '' };
    Object.defineProperty(e, 'innerHTML', { set(v) { e.html = v; }, get: () => e.html });
    return e;
  };
  const els = {};
  const document = {
    addEventListener: (_, f) => f(), createElement: element,
    getElementById: (i) => (els[i] ||= element()),
  };
  vm.runInNewContext(scripts.join('\n;\n'), { document, console: { warn() {} } });
  return [...ecrits, ...Object.values(els)].map((e) => e.html || '').join('\n');
}

test('export HTML d’une étape et mini-site : course à venir, distance annoncée', () => {
  const a = etape(true);
  for (const [nom, html] of [['export', stageToStandaloneHtml(a.id)], ['mini-site', tourToStandaloneHtml(a.ed)]]) {
    const texte = rendu(html);
    assert.match(texte, MENTION, nom);
    assert.match(texte, /distance annoncée : 180/, nom);
    assert.doesNotMatch(texte, /distance officielle/, nom);
  }
  const c = etape(false);
  for (const html of [stageToStandaloneHtml(c.id), tourToStandaloneHtml(c.ed)]) {
    const texte = rendu(html);
    assert.doesNotMatch(texte, MENTION);
    assert.match(texte, /distance officielle : 180/);
  }
});

/** Élément minimal : tout sous-élément est créé à la demande. */
function element() {
  const sous = {};
  return {
    style: {}, dataset: {}, value: '1', innerHTML: '', textContent: '', clientWidth: 800,
    classList: { toggle() {}, add() {}, remove() {} },
    addEventListener() {}, appendChild() {}, setAttribute() {}, after() {}, remove() {}, hasAttribute: () => false, getAttribute: () => null, removeAttribute() {},
    querySelector: (s) => (sous[s] ||= element()), querySelectorAll: () => [],
  };
}

test('fiche stage.html : course à venir, distance annoncée, aucune étape « courue »', async () => {
  const els = {};
  const el = (id) => (els[id] ||= element());
  const full = {
    stage: { id: 1, name: 'A → B', state: 'done', official_distance_km: 180, generated_distance_km: 140, total_ascent_m: 0, source: '{"villes":"letour.fr"}', checks: { items: [] } },
    edition: { year: 2027, source: '{"annonce":"2026-10-22"}' }, waypoints: [], samples: [], climbs: [], descents: [], kmAnalysis: [], fauxPlats: [], confidence: [], extremites: [],
    track: { router: 'trace', distance_m: 140000, approx_segments: [], geojson: { geometry: { coordinates: [] } } },
    privacyMasked: true,
  };
  global.window = { EF_STATIC: true, addEventListener() {} };
  global.location = { search: '?id=1' };
  global.document = { getElementById: el, querySelector: el, querySelectorAll: () => [], createElement: element, addEventListener() {} };
  global.EFProfile = EFProfile;
  global.EF = Object.assign(Object.create(EF), {
    api: async (a) => { if (a === '/api/stages/1') return full; throw new Error('non servi'); },
    aide: () => '', brancherAides() {}, labelCells() {}, sortableHeaders() {},
  });
  await require('../frontend/stage.js').poll();
  const bandeau = el('st-reconstruction').innerHTML;
  assert.match(bandeau, MENTION);
  assert.match(bandeau, /distance annoncée 2027/);
  assert.doesNotMatch(bandeau, /distance officielle|courue/);
});
