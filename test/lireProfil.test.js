'use strict';
// Double lecture des profils (issue #759) : scripts/lire-profil.js avec le
// double test/helpers/fauxClaude.js — aucun appel réel, aucun réseau.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { fauxClient, reponse } = require('./helpers/fauxClaude');
const { main, verifierLecture, comparer, confronter, sources, extraire, fold } = require('../scripts/lire-profil');

const P = (label, km, alt = null, kind = 'ville') => ({ label, km, alt, kind });
const lecture = (points, total = null) => JSON.stringify({ total_km: total, points, doutes: [] });

test('verifierLecture : forme, natures, km croissants ; JSON entouré de texte accepté', () => {
  assert.deepStrictEqual(verifierLecture(`Voici :\n\`\`\`json\n${lecture([P('A', 0), P('B', null), P('C', 12.5)])}\n\`\`\``), { ok: true, ecarts: [] });
  assert.strictEqual(verifierLecture('pas de JSON').ok, false);
  assert.strictEqual(verifierLecture(lecture([])).ok, false);
  const r = verifierLecture(lecture([P('A', 10), P('B', 5), { label: '', km: 'x', alt: 'y', kind: 'gare' }]));
  assert.strictEqual(r.ok, false);
  assert.ok(r.ecarts.some((e) => /non croissant/.test(e)), r.ecarts.join(' | '));
  assert.ok(r.ecarts.some((e) => /label manquant/.test(e)));
  assert.ok(r.ecarts.some((e) => /km nombre/.test(e)));
  assert.ok(r.ecarts.some((e) => /alt nombre/.test(e)));
  assert.ok(r.ecarts.some((e) => /kind parmi/.test(e)));
});

test('comparer : noms appariés dans l\'ordre malgré la casse et les accents, désaccords de km, d\'altitude, d\'absence et de total', () => {
  const A = { total_km: 180, points: [P('Brest', 0, 30), P('LANDERNEAU', 21, 10), P('Col de la Croix', 40, 300, 'col'), P('Morlaix', 60, 60)] };
  const B = { total_km: 181, points: [P('Brest', 0, 30), P('Landerneau', 21.4, 10), P('Croix', 41, 340, 'col'), P('Saint-Thégonnec', 50, 150), P('Morlaix', 60, 60)] };
  const { accords, desaccords } = comparer(A, B);
  assert.strictEqual(accords, 4);
  assert.deepStrictEqual(desaccords.map((d) => `${d.type}:${d.label || ''}`).sort(), [
    'absent de A:Saint-Thégonnec', 'altitude:Col de la Croix', 'km:Col de la Croix', 'total:',
  ]);
});

test('comparer : km lu dans une lecture et absent de l\'autre est un désaccord', () => {
  const { desaccords } = comparer({ points: [P('A', null)] }, { points: [P('A', 3)] });
  assert.deepStrictEqual(desaccords, [{ type: 'km', label: 'A', a: null, b: 3 }]);
});

test('confronter : trouvés, manqués, en trop ; km de graduation (règle 4) ignorés', () => {
  const towns = [
    { label: 'Brest', km: 0, note: '30 m imprimés' },
    { label: 'Guipavas', km: 10, note: '100 m imprimés ; km de la graduation : …' },
    { label: 'Landerneau', km: 21, note: '10 m imprimés' },
    { label: 'Sizun', km: 35 },
  ];
  const lu = { points: [P('Brest', 0, 30), P('Guipavas', null, 100), P('Landerneau', 23, 40), P('Commana', 45)] };
  const c = confronter(lu, towns);
  assert.strictEqual(c.trouves, 3);
  assert.deepStrictEqual(c.manques, ['Sizun']);
  assert.deepStrictEqual(c.enTrop, ['Commana']);
  assert.deepStrictEqual(c.kmDiff, [{ label: 'Landerneau', cure: 21, lu: 23 }]);
  assert.deepStrictEqual(c.altDiff, [{ label: 'Landerneau', cure: 10, lu: 40 }]);
});

test('sources : source_url curée ou modèle d\'URL, hôte des profils seulement', () => {
  const D = { editions: { 1958: { stages: { 1: { source_url: 'https://www.ledicodutour.com/images/58_1.jpg' }, 2: { source_url: 'https://www.ledicodutour.com/images/58_2.jpg' } } } } };
  assert.deepStrictEqual(sources(D, '1958', []).map((x) => x.cle), ['1', '2']);
  assert.strictEqual(sources(D, '1957', ['3'], 'https://www.ledicodutour.com/x/57_{n}.jpg')[0].url, 'https://www.ledicodutour.com/x/57_3.jpg');
  assert.throws(() => sources(D, '1957', ['3']), /aucune source/);
  assert.throws(() => sources(D, '1957', ['3'], 'https://exemple.org/57_{n}.jpg'), /seule une image https/);
  assert.throws(() => sources(D, '1957', ['3'], 'http://www.ledicodutour.com/57_{n}.jpg'), /seule une image https/);
  assert.throws(() => sources(D, '1957', ['3'], 'https://www.ledicodutour.com/57_{n}.html'), /seule une image https/);
});

test('main : deux lectures par la passerelle, image jointe, sortie écrite hors de pipeline/data, confrontation à la curation', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lire-profil-'));
  try {
    const img = path.join(dir, 'p.png');
    fs.writeFileSync(img, Buffer.from('89504e470d0a1a0a', 'hex'));
    const client = fauxClient([
      reponse(lecture([P('Brest', 0, 30), P('Morlaix', 60, 60)], 60)),
      reponse('illisible'), // B refusée une fois, puis relue
      reponse(lecture([P('Brest', 0, 30), P('Morlaix', 61, 60)], 60)),
    ]);
    const donnees = { editions: { 1958: { stages: { 9: { towns: [{ label: 'Brest', km: 0 }, { label: 'Morlaix', km: 60 }] } } } } };
    const sortie = path.join(dir, 'out');
    const res = await main(['--year', '1958', '--stage', '9', '--image', img, '--sortie', sortie, '--plafond', '1'], { client, donnees });
    assert.strictEqual(client.calls.length, 3);
    assert.strictEqual(client.calls[0].messages[0].content[0].type, 'image');
    assert.strictEqual(client.calls[0].messages[0].content[0].source.media_type, 'image/png');
    assert.deepStrictEqual(res.comparaison.desaccords, [{ type: 'km', label: 'Morlaix', a: 60, b: 61 }]);
    assert.strictEqual(res.confrontation[1].kmDiff.length, 1);
    assert.ok(fs.existsSync(path.join(sortie, '1958-9.json')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('main : essai à blanc sans aucun appel ; plafond et usage validés', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lire-profil-'));
  try {
    const img = path.join(dir, 'p.jpg');
    fs.writeFileSync(img, 'x');
    const client = fauxClient([]);
    assert.strictEqual(await main(['--year', '1958', '--stage', '9', '--image', img, '--dry-run'], { client }), null);
    assert.strictEqual(client.calls.length, 0);
    await assert.rejects(main(['--year', '1958', '--stage', '9', '--image', img, '--plafond', '25'], { client }), /--plafond/);
    await assert.rejects(main(['--year', '58', '--stage', '9', '--image', img], { client }), /Usage/);
    await assert.rejects(main(['--year', '1958', '--stage', '9', '--image', path.join(dir, 'p.gif')], { client }), /PNG, JPEG ou WebP|ENOENT/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('extraire : null sur JSON invalide', () => {
  assert.strictEqual(extraire('{ pas du json }'), null);
});

test('fold : préfixe de col retiré en entier, jamais au milieu d\'un nom', () => {
  assert.strictEqual(fold('Col de Larche'), 'larche');
  assert.strictEqual(fold('Côte de Laruns'), 'laruns');
  assert.strictEqual(fold('Col de la Croix'), 'croix');
  assert.strictEqual(fold("Col de l'Iseran"), 'iseran');
  assert.strictEqual(fold('Col du Lautaret'), 'lautaret');
  assert.strictEqual(fold('Lautaret'), 'lautaret');
});

test('verifierLecture : un caractère de contrôle dans un libellé est refusé', () => {
  const r = verifierLecture(lecture([P('A\n::error::x', 0)]));
  assert.strictEqual(r.ok, false);
  assert.ok(r.ecarts.some((e) => /caractère de contrôle/.test(e)));
});

test('main : B refusée deux fois, la lecture A payée est écrite avec la cause', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lire-profil-'));
  try {
    const img = path.join(dir, 'p.png');
    fs.writeFileSync(img, 'x');
    const client = fauxClient([reponse(lecture([P('Brest', 0)])), reponse('non'), reponse('toujours non')]);
    const sortie = path.join(dir, 'out');
    await assert.rejects(main(['--year', '1958', '--stage', '9', '--image', img, '--sortie', sortie], { client, donnees: { editions: {} } }), (e) => e.code === 'UNVERIFIED');
    const res = JSON.parse(fs.readFileSync(path.join(sortie, '1958-9.json'), 'utf8'));
    assert.strictEqual(res.lectures[0].points[0].label, 'Brest');
    assert.strictEqual(res.lectures[1], null);
    assert.strictEqual(res.erreur_b.code, 'UNVERIFIED');
    assert.ok(res.cost_usd > 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('sources et --lister : clé hors motif refusée, édition sans étape refusée', async () => {
  assert.throws(() => sources({ editions: { 1958: { stages: { '1/../x': { source_url: 'https://www.ledicodutour.com/a.jpg' } } } } }, '1958', []), /clé d'étape invalide/);
  await assert.rejects(main(['--lister', '1958'], { donnees: { editions: {} } }), /aucune étape/);
});

test('fold : abréviations des profils dépliées, numéros de route collés', () => {
  assert.strictEqual(fold('ST-MAURICE'), fold('Saint-Maurice'));
  assert.strictEqual(fold('Ste-Colombe'), fold('Sainte-Colombe'));
  assert.strictEqual(fold('N.-D.-DE-COURSON'), fold('Notre-Dame-de-Courson'));
  assert.strictEqual(fold('Car. N117/D120'), fold('Carrefour N 117-D 120'));
  assert.strictEqual(fold('Stavelot'), 'stavelot');
  assert.strictEqual(fold('Pont-St-Esprit'), 'pont saint esprit');
});
