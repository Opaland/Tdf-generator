'use strict';
// Éditeur, carte globale, comparateur et sauvegarde (issues #1105, #1107,
// #1108) : les pages tournent sur un faux DOM, avec les gestes de l'utilisateur.
const { test, beforeEach } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

/** Élément minimal : enfants, écouteurs, sous-éléments créés à la demande. */
class El {
  constructor(id = '') {
    Object.assign(this, { id, value: '', textContent: '', title: '', style: {}, dataset: {}, children: [], ecoute: {}, subs: {}, attrs: {}, validity: {}, files: [], options: [] });
    this.classList = { toggle() {}, add() {}, remove() {} };
  }

  set innerHTML(h) { this.html = h; this.children = []; this.options = [...h.matchAll(/<option value="([^"]*)"/g)].map((m) => ({ value: m[1] })); if (this.options.length) this.value = this.options[0].value; }
  get innerHTML() { return this.html || ''; }
  addEventListener(t, f) { (this.ecoute[t] ||= []).push(f); }
  async emettre(t, e = {}) { for (const f of this.ecoute[t] || []) await f({ target: this, preventDefault() {}, ...e }); }
  appendChild(e) { this.children.push(e); }
  insertBefore(e) { this.children.push(e); }
  querySelector(s) { return (this.subs[s] ||= new El(s)); }
  querySelectorAll() { return []; }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; }
  focus() { global.document.activeElement = this; }
  scrollIntoView() {}
}

let els;
let appels; // [méthode, adresse, corps]
let carte; // écouteurs de la carte
let reponses;
const el = (id) => (els[id] ||= new El(id));
const EFReel = require('../frontend/common.js');

/** Charge une page à neuf et joue son démarrage. */
async function ouvrir(script, adresse = 'http://localhost/') {
  els = {};
  global.location = { href: adresse, get search() { return new URL(this.href).search; } };
  delete require.cache[require.resolve(`../frontend/${script}`)];
  let demarrer;
  global.document.addEventListener = (t, f) => { demarrer = f; };
  const page = require(`../frontend/${script}`);
  await demarrer();
  return page;
}

beforeEach(() => {
  appels = [];
  carte = {};
  reponses = {};
  global.document = {
    getElementById: el, querySelector: el, querySelectorAll: () => [], createElement: () => new El(), activeElement: null,
  };
  global.window = {};
  global.getComputedStyle = () => ({});
  global.history = { replaceState: (a, b, u) => { global.location.href = String(u); } };
  const couche = new Proxy({}, { get: (t, k) => (k === 'then' ? undefined : () => couche) });
  global.L = new Proxy({}, { get: (t, k) => (k === 'map' ? () => ({ setView() { return this; }, on: (e, f) => { carte[e] = f; }, fitBounds() {}, removeLayer() {}, distance: () => 0 }) : () => couche) });
  global.EFProfile = require('../frontend/profile.js');
  global.EF = Object.assign(Object.create(EFReel), {
    initChrome: async () => {}, addBaseLayers() {}, osmLayer: () => couche, sortableHeaders() {}, labelCells() {},
    api: async (a, o = {}) => {
      appels.push([o.method || 'GET', a, o.body]);
      const cle = `${o.method || 'GET'} ${a.split('?')[0]}`;
      if (cle in reponses) return reponses[cle];
      if (cle === 'GET /api/stages' || cle === 'GET /api/editions') return [];
      throw new Error(`sans réponse : ${cle}`);
    },
  });
});

const lignes = () => el('wp-list').children;
const types = () => lignes().map((l) => [/value="([^"]*)" placeholder/.exec(l.innerHTML)[1], /value="(\w+)" selected/.exec(l.innerHTML)[1]].join(':'));
const W = (label, kind) => ({ label, kind, lat: 45, lon: 5 });
/** Éditeur ouvert sur l'étape 7. `track` null : brouillon. */
async function editer({ points = [W('A', 'start'), W('B', 'via'), W('C', 'finish')], track = null, stage = {} } = {}) {
  reponses['GET /api/stages/7'] = { stage: { id: 7, name: 'A → C', date: '2026-07-04', stage_type: 'plaine', status: 'projet', edition_id: 3, state: 'done', ...stage }, waypoints: points, track };
  reponses['PUT /api/stages/7'] = { ok: true };
  reponses['POST /api/stages/7/generate'] = { ok: true };
  await ouvrir('editor.js', 'http://localhost/?id=7');
}
const corpsPut = () => appels.find(([m]) => m === 'PUT')?.[2];

test('#1105 : date, statut et tour vidés puis régénérés : le serveur reçoit ce qu’il faut effacer', async () => {
  for (const track of [{ router: 'brouter' }, null]) {
    appels = [];
    await editer({ track });
    for (const id of ['f-date', 'f-status', 'f-edition']) el(id).value = '';
    await el('btn-generate').emettre('click');
    const b = corpsPut();
    assert.deepStrictEqual([b.effacer, b.status], [['date', 'edition_id'], ''], track ? 'étape générée' : 'brouillon');
    assert.strictEqual(b.waypoints.length, 3);
  }
});

test('#1105 : une date enregistrée illisible n’est pas « vidée » par la régénération', async () => {
  await editer({ stage: { date: 'juillet 1903' } });
  await el('btn-generate').emettre('click');
  assert.deepStrictEqual(corpsPut().effacer, []);
});

test('#1105 : tour en cours de création ou date incomplète : la génération ne part pas', async () => {
  await editer();
  el('f-edition').value = '__new__';
  await el('btn-generate').emettre('click');
  assert.match(el('gen-msg').textContent, /Terminez la création du tour/);
  el('f-edition').value = '3';
  el('f-date').validity = { badInput: true };
  await el('btn-generate').emettre('click');
  assert.match(el('gen-msg').textContent, /date est incomplète/);
  assert.ok(appels.every(([m]) => m === 'GET'));
});

test('#1105 : un clic sur la carte ajoute avant l’arrivée', async () => {
  await editer();
  reponses['GET /api/reverse'] = { label: 'Clic' };
  await carte.click({ latlng: { lat: 45, lng: 5 } });
  assert.deepStrictEqual(types(), ['A:start', 'B:via', 'Clic:via', 'C:finish']);
});

test('#1105 : déplacer ou supprimer recalcule départ, passage et arrivée, et garde les cols', async () => {
  await editer({ points: [W('A', 'start'), W('Col', 'col'), W('C', 'finish')] });
  const clic = (i, s) => lignes()[i].querySelector(s).emettre('click');
  await clic(1, '.up');
  assert.deepStrictEqual(types(), ['Col:start', 'A:via', 'C:finish']);
  await clic(0, '.down');
  assert.deepStrictEqual(types(), ['A:start', 'Col:col', 'C:finish'], 'le col redescendu reste un col');
  await clic(2, '.up');
  assert.deepStrictEqual(types(), ['A:start', 'C:via', 'Col:col'], 'arrivée au sommet, comme à la génération');
  await clic(0, '.del');
  assert.deepStrictEqual(types(), ['C:start', 'Col:col']);
  // Glisser la dernière ligne sur la première.
  await lignes()[0].emettre('drop', { dataTransfer: { getData: () => '1' } });
  assert.deepStrictEqual(types(), ['Col:start', 'C:finish']);
});

test('#1105 : « + Ajouter » sur une liste réduite à un point ne prend pas la place du départ', () => {
  const { insererPoint } = require('../frontend/editor.js');
  const P = [];
  for (const l of ['A', 'B', 'C']) insererPoint(P, W(l, 'via'));
  assert.deepStrictEqual(P.map((w) => `${w.label}:${w.kind}`), ['A:start', 'C:via', 'B:finish']);
});

test('#1105 : le focus reste sur le bouton du point déplacé, ou passe au voisin', async () => {
  await editer();
  const clic = async (i, s) => { const b = lignes()[i].querySelector(s); b.focus(); await b.emettre('click'); };
  const focus = (i, s) => assert.strictEqual(global.document.activeElement, lignes()[i].querySelector(s));
  await clic(0, '.down');
  focus(1, '.down');
  await clic(1, '.up');
  focus(0, '.up');
  await clic(0, '.up');
  focus(0, '.up'); // en butée : rien ne bouge
  await clic(2, '.del');
  focus(1, '.del');
  await clic(0, '.del');
  focus(0, '.del');
  await clic(0, '.del');
  assert.strictEqual(global.document.activeElement, el('wp-add'));
});

const etape = (id, extra = {}) => ({ id, name: `Étape ${id}`, state: 'done', edition_id: 3, edition_year: 1903, stage_order: id, ...extra });

test('#1107 : la carte globale montre l’alerte ⚠ des contrôles en échec', async () => {
  reponses['GET /api/editions'] = [{ id: 3, name: 'T1903' }];
  reponses['GET /api/editions/3/mapdata'] = { edition: {}, stages: [{ stage: etape(1, { checks: { ok: false } }) }, { stage: etape(2, { checks: { ok: true } }) }] };
  await ouvrir('tourmap.js');
  await new Promise((ok) => setImmediate(ok)); // la page n'attend pas la carte
  const [un, deux] = el('#tour-stages tbody').innerHTML.split('</tr>');
  assert.match(un, /done-checkfail/);
  assert.doesNotMatch(deux, /done-checkfail/);
});

test('#1107 : carte globale, l’adresse suit l’édition choisie et la rouvre', async () => {
  reponses['GET /api/editions'] = [{ id: 3, name: 'T1903' }, { id: 4, name: 'T1904' }];
  for (const id of [3, 4]) reponses[`GET /api/editions/${id}/mapdata`] = { edition: {}, stages: [] };
  await ouvrir('tourmap.js', 'http://localhost/Tdf-generator/tour.html?edition=3');
  el('sel-edition').value = '4';
  await el('sel-edition').emettre('change');
  assert.strictEqual(global.location.href, 'http://localhost/Tdf-generator/tour.html?edition=4');
  await ouvrir('tourmap.js', global.location.href);
  assert.strictEqual(el('sel-edition').value, '4');
});

test('#1107 : comparateur, l’adresse suit les deux étapes choisies et les rouvre', async () => {
  reponses['GET /api/stages'] = [1, 2, 3, 4].map((n) => etape(n));
  await ouvrir('compare.js', 'http://localhost/Tdf-generator/compare.html?a=1&b=2');
  el('sel-b').value = '4';
  await el('sel-b').emettre('change');
  assert.strictEqual(global.location.href, 'http://localhost/Tdf-generator/compare.html?a=1&b=4');
  // Une recherche qui écarte l'étape choisie change aussi la paire.
  el('q-a').value = 'Étape 3';
  await el('q-a').emettre('input');
  assert.strictEqual(global.location.href, 'http://localhost/Tdf-generator/compare.html?a=3&b=4');
  await ouvrir('compare.js', global.location.href);
  assert.deepStrictEqual([el('sel-a').value, el('sel-b').value], ['3', '4']);
});

test('adresse avec un identifiant inconnu : remplacée par la sélection montrée', async () => {
  reponses['GET /api/editions'] = [{ id: 3, name: 'T1903' }];
  reponses['GET /api/editions/3/mapdata'] = { edition: {}, stages: [] };
  await ouvrir('tourmap.js', 'http://localhost/Tdf-generator/tour.html?edition=999');
  assert.strictEqual(global.location.href, 'http://localhost/Tdf-generator/tour.html?edition=3');
  reponses['GET /api/stages'] = [1, 2, 3].map((n) => etape(n));
  for (const q of ['?a=999&b=2', '?a=1&b=999', '?a=1&b=1']) {
    await ouvrir('compare.js', `http://localhost/Tdf-generator/compare.html${q}`);
    assert.strictEqual(global.location.href, `http://localhost/Tdf-generator/compare.html?a=${el('sel-a').value}&b=${el('sel-b').value}`, q);
  }
  // Sans identifiant dans l'adresse, ou avec un bon : elle n'est pas touchée.
  for (const q of ['', '?a=2']) {
    await ouvrir('compare.js', `http://localhost/Tdf-generator/compare.html${q}`);
    assert.strictEqual(global.location.href, `http://localhost/Tdf-generator/compare.html${q}`);
  }
  reponses['GET /api/stages'] = [];
  await ouvrir('compare.js', 'http://localhost/Tdf-generator/compare.html?a=999');
  assert.strictEqual(global.location.href, 'http://localhost/Tdf-generator/compare.html');
});

test('#1108 : le fichier choisi est nommé, un JSON illisible s’explique en français', async () => {
  global.EF.confirmClick = (b, o) => o.onConfirm;
  await ouvrir('diag.js');
  const champ = el('backup-file');
  el('backup-msg').textContent = 'message du fichier précédent';
  champ.files = [{ name: 'photo.json', text: async () => '{"tables": ' }];
  await champ.emettre('change');
  assert.strictEqual(el('backup-nom').textContent, 'Fichier choisi : photo.json');
  assert.deepStrictEqual([el('btn-restore').disabled, el('backup-msg').textContent], [false, '']);
  await el('btn-restore').emettre('click');
  assert.match(el('backup-msg').textContent, /n'est pas du JSON valide/);
  assert.doesNotMatch(el('backup-msg').textContent, /Unexpected|position/);
  champ.files = [{ name: 'x.json', text: async () => { throw new Error('NotReadable'); } }];
  await el('btn-restore').emettre('click');
  assert.match(el('backup-msg').textContent, /n'a pas pu être lu/);
  champ.files = [];
  await champ.emettre('change');
  assert.deepStrictEqual([el('btn-restore').disabled, el('backup-nom').textContent], [true, '']);
});

test('#1108 : le champ fichier est atteignable au clavier, son focus se voit sur le libellé', () => {
  const lire = (f) => fs.readFileSync(path.join(__dirname, '..', 'frontend', f), 'utf8');
  assert.match(lire('diag.html'), /<input type="file" id="backup-file" class="sr-only"[^>]*>\s*<label [^>]*for="backup-file"/);
  assert.doesNotMatch(lire('diag.html'), /<input type="file"[^>]*display:\s*none/);
  assert.match(lire('style.css'), /input\.sr-only:focus-visible \+ label \{\s*outline: 2px/);
});

test('#1130 : un identifiant inconnu dans le lien est signalé', async () => {
  reponses['GET /api/editions'] = [{ id: 3, name: 'T1903' }];
  reponses['GET /api/editions/3/mapdata'] = { edition: {}, stages: [] };
  reponses['GET /api/stages'] = [1, 2, 3].map((n) => etape(n));
  const message = () => (el('lien-inconnu').hidden === false ? el('lien-inconnu').textContent : '');
  await ouvrir('tourmap.js', 'http://localhost/tour.html?edition=999');
  assert.match(message(), /tour introuvable/);
  await ouvrir('compare.js', 'http://localhost/compare.html?a=999&b=2');
  assert.match(message(), /étape introuvable/);
  for (const [page, url] of [['tourmap.js', 'tour.html?edition=3'], ['compare.js', 'compare.html?a=1&b=2']]) {
    await ouvrir(page, `http://localhost/${url}`);
    assert.strictEqual(message(), '', url);
  }
});

test('#1130 : animation — aucune attente sans tracé, un message si aucune étape n\'en a', async () => {
  const trace = (n) => ({ stage: etape(n), track: { coords: [[6, 45], [6.1, 45.1]] } });
  const sans = (n) => ({ stage: etape(n), track: null });
  const vraie = global.setTimeout;
  const attentes = [];
  const animer = async (stages) => {
    reponses['GET /api/editions'] = [{ id: 3, name: 'T1903' }];
    reponses['GET /api/editions/3/mapdata'] = { edition: {}, stages };
    await ouvrir('tourmap.js', 'http://localhost/tour.html');
    await new Promise((ok) => setImmediate(ok));
    attentes.length = 0;
    global.setTimeout = (f, ms) => { if (ms === 900) { attentes.push(ms); return vraie(f, 0); } return vraie(f, ms); };
    try { await el('btn-anim').emettre('click'); for (let i = 0; i < 20; i++) await new Promise((ok) => vraie(ok, 1)); } finally { global.setTimeout = vraie; }
    return el('anim-msg').textContent;
  };
  assert.match(await animer([sans(1), sans(2)]), /Aucune étape/);
  assert.strictEqual(attentes.length, 0);
  assert.strictEqual(await animer([sans(1), trace(2), sans(3), trace(4)]), '');
  assert.strictEqual(attentes.length, 2);
});

test('#1128 : carte d’un tour de traces — ni colonne ni total « reconstitués »', async () => {
  for (const [router, colonne, total] of [['trace', 'Km', /distance totale/], ['brouter', 'Km reconst.', /distance reconstituée/]]) {
    reponses['GET /api/editions'] = [{ id: 3, name: 'T', is_custom: 1 }];
    reponses['GET /api/editions/3/mapdata'] = { edition: {}, stages: [{ stage: etape(1), track: { router, coords: [[6, 45], [6.1, 45]] } }] };
    await ouvrir('tourmap.js', 'http://localhost/tour.html');
    await new Promise((ok) => setImmediate(ok));
    assert.strictEqual(el('#tour-stages th[data-k="gen"]').textContent, colonne);
    assert.match(el('tour-stats').innerHTML, total);
  }
});
