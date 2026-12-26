'use strict';
// Issue #687 : serveur MCP local (JSON-RPC 2.0 sur stdio, sans
// dépendance) — protocole, chaque outil, entrées invalides (règle 8), et
// aucun appel réseau : le serveur tourne dans un processus dont le réseau
// est interdit (CLAUDE.md règle 4 : un processus par essai).
const os = require('os');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { test } = require('node:test');
const assert = require('node:assert');
const { traiter, ligne, OUTILS } = require('../scripts/mcp-server');

const appel = (name, args, id = 1) => traiter({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });
const json = (r) => JSON.parse(r.result.content[0].text);

test('initialize : version du client si connue, sinon la plus récente ; outils annoncés', () => {
  const r = traiter({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
  assert.strictEqual(r.result.protocolVersion, '2025-03-26');
  assert.deepStrictEqual(r.result.capabilities, { tools: {} });
  assert.strictEqual(r.result.serverInfo.name, 'etapeforge');
  assert.strictEqual(traiter({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '1999-01-01' } }).result.protocolVersion, '2025-06-18');
  assert.strictEqual(traiter({ jsonrpc: '2.0', method: 'notifications/initialized' }), null, 'notification : pas de réponse');
  assert.deepStrictEqual(traiter({ jsonrpc: '2.0', id: 3, method: 'ping' }).result, {});
  const outils = traiter({ jsonrpc: '2.0', id: 4, method: 'tools/list' }).result.tools;
  assert.deepStrictEqual(outils.map((o) => o.name), ['chercher_commune', 'etapes_edition', 'passages_col', 'fiche_etape']);
  for (const o of outils) assert.strictEqual(o.inputSchema.type, 'object');
});

test('chercher_commune : passages avec étape et source', () => {
  const r = appel('chercher_commune', { nom: 'Pau' });
  assert.strictEqual(r.result.isError, false);
  const o = json(r);
  assert.strictEqual(o.lieux[0].nom, 'Pau', 'nom identique en tête');
  assert.ok(o.lieux[0].passages.length > 10);
  assert.match(o.lieux[0].passages[0].etape_de, /→/);
  assert.match(o.source, /stage_itineraries\.json/);
  assert.deepStrictEqual(r.result.structuredContent, o);
  assert.strictEqual(json(appel('chercher_commune', { nom: 'Zzzzqqq' })).lieux_trouves, 0);
  // Relecture adverse : mots entiers, passages plafonnés, troncature dite.
  assert.ok(!o.lieux.some((l) => /^Paul/.test(l.nom)), 'Pau ne trouve pas Paulhac');
  assert.ok(o.lieux[0].passages.length <= 60 && o.lieux[0].passages_total >= o.lieux[0].passages.length);
  assert.strictEqual(o.lieux[0].passages_tronques, o.lieux[0].passages_total > 60);
  const large = json(appel('chercher_commune', { nom: 'Saint' }));
  assert.strictEqual(large.tronque, large.lieux_trouves > 20);
  assert.ok(appel('chercher_commune', { nom: 'Saint' }).result.content[0].text.length < 150000);
});

test('etapes_edition et fiche_etape : 1978, et une édition non transcrite', () => {
  const e = json(appel('etapes_edition', { annee: 1978 }));
  assert.strictEqual(e.transcrite, true);
  const dix = e.etapes.find((s) => s.etape === '10');
  assert.deepStrictEqual([dix.depart, dix.arrivee], ['Biarritz', 'Pau']);
  assert.strictEqual(json(appel('etapes_edition', { annee: 1903 })).transcrite, false);
  const f = json(appel('fiche_etape', { annee: 1978, etape: '10' }));
  assert.strictEqual(f.points[0].lieu, 'Biarritz');
  assert.ok(f.points.every((p) => typeof p.km === 'number' || p.km == null));
  assert.strictEqual(json(appel('fiche_etape', { annee: 1978, etape: '30' })).transcrite, false);
});

test('passages_col : filtre par années', () => {
  const o = json(appel('passages_col', { nom: 'Galibier', de: 1960, a: 1969 }));
  const g = o.cols.find((c) => c.id === 'col-galibier');
  assert.ok(g.passages.length > 0);
  for (const p of g.passages) assert.ok(p.edition >= 1960 && p.edition <= 1969);
});

test('passages_col : une fiche réunie se trouve par un autre de ses libellés (issue #921)', () => {
  const o = json(appel('passages_col', { nom: 'Puy Mary' }));
  const c = o.cols.find((x) => x.id === 'pas-peyrol');
  assert.ok(c, 'fiche du Pas de Peyrol absente');
  assert.ok(c.autres_noms.includes('Puy Mary'));
  assert.deepStrictEqual(json(appel('passages_col', { nom: 'Galibier' })).cols.find((x) => x.id === 'col-galibier').autres_noms, []);
});

test('entrées invalides : erreur d’outil, jamais d’exception', () => {
  for (const [n, a] of [
    ['chercher_commune', {}], ['chercher_commune', { nom: 42 }], ['chercher_commune', { nom: 'x' }], ['chercher_commune', { nom: 'a'.repeat(101) }],
    ['chercher_commune', { nom: ['Pau'] }], ['chercher_commune', { nom: 'Pau\n' }],
    ['etapes_edition', { annee: '1978' }], ['etapes_edition', { annee: 1978.5 }], ['etapes_edition', { annee: 1800 }],
    ['passages_col', { nom: 'Galibier', de: 'x' }], ['passages_col', { nom: 'Galibier', de: 1970, a: 1960 }], ['chercher_commune', { nom: 'Pau', extra: 1 }], ['fiche_etape', { annee: 1978, etape: 10 }], ['fiche_etape', { annee: 1978, etape: '../x' }],
  ]) {
    const r = appel(n, a);
    assert.strictEqual(r.result.isError, true, `${n} ${JSON.stringify(a)}`);
  }
  assert.strictEqual(traiter({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'ecrire' } }).error.code, -32602);
  assert.strictEqual(traiter({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'fiche_etape', arguments: [1] } }).result.isError, true);
  assert.strictEqual(traiter({ jsonrpc: '2.0', id: 1, method: 'resources/list' }).error.code, -32601);
  assert.strictEqual(traiter({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: { toString: 1 } } }).error.code, -32602);
  assert.strictEqual(traiter({ jsonrpc: '2.0', id: null, method: 'ping' }).error.code, -32600);
  assert.strictEqual(traiter({ jsonrpc: '2.0', id: { a: 1 }, method: 'ping' }).error.code, -32600);
  assert.strictEqual(traiter({ id: 1, method: 'ping' }).error.code, -32600);
  assert.strictEqual(traiter(null).error.code, -32600);
  assert.strictEqual(JSON.parse(ligne('{pas du json')).error.code, -32700);
  assert.strictEqual(ligne('   '), null);
});

test('chaque outil déclare un schéma qui interdit les champs en trop', () => {
  for (const o of OUTILS) assert.strictEqual(o.inputSchema.additionalProperties, false, o.name);
});

test('stdio, réseau interdit : une session complète', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ef-mcp-'));
  try {
    const garde = path.join(dir, 'garde.js');
    fs.writeFileSync(garde, `
      const deny = (n) => () => { throw new Error('réseau interdit : ' + n); };
      for (const m of ['http', 'https']) { const mod = require(m); mod.request = deny(m); mod.get = deny(m); }
      const net = require('net'); net.connect = deny('net'); net.createConnection = deny('net'); net.Socket.prototype.connect = deny('net');
      require('tls').connect = deny('tls'); globalThis.fetch = deny('fetch');
    `);
    const entree = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/list' },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'chercher_commune', arguments: { nom: 'Bressuire' } } },
    ].map((m) => JSON.stringify(m)).join('\n') + '\n';
    const out = execFileSync(process.execPath, ['--require', garde, path.join(__dirname, '..', 'scripts', 'mcp-server.js')], { input: entree, encoding: 'utf8', timeout: 60000 });
    const rep = out.trim().split('\n').map((l) => JSON.parse(l));
    assert.deepStrictEqual(rep.map((r) => r.id), [1, 2, 3], 'une réponse par requête, aucune pour la notification');
    assert.strictEqual(rep[2].result.isError, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
