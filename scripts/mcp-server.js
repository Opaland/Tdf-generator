#!/usr/bin/env node
'use strict';
// Serveur MCP local d'ÉtapeForge (issue #687) : un assistant compatible MCP
// (Claude Desktop, Claude Code…) interroge l'histoire du Tour transcrite
// dans le dépôt. Lecture seule des itinéraires curés
// (pipeline/data/stage_itineraries.json) : ni écriture, ni réseau, ni clé.
//
// Usage : npm run mcp (transport stdio : un message JSON-RPC 2.0 par ligne).
//
// Protocole implémenté sans dépendance (le SDK MCP n'apporterait que le
// transport, docs/BRIEF.md : pas de dépendance sans nécessité) :
// initialize, notifications/initialized, ping, tools/list, tools/call.
// Chaque réponse d'outil cite la source de ses faits ; une entrée invalide
// rend une erreur d'outil (isError), jamais une exception (règle 8).

const { OUTILS, SOURCE, ErreurEntree } = require('../pipeline/outilsTour');

const NOM = 'etapeforge';
const VERSION = require('../package.json').version;
const PROTOCOLES = ['2025-06-18', '2025-03-26', '2024-11-05'];

const erreur = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
const resultat = (id, result) => ({ jsonrpc: '2.0', id, result });

/** Traite un message JSON-RPC déjà décodé ; null pour une notification. */
function traiter(msg) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return erreur(msg && (typeof msg.id === 'string' || typeof msg.id === 'number') ? msg.id : null, -32600, 'requête invalide');
  }
  const notification = !('id' in msg);
  const { id, method } = msg;
  const params = msg.params && typeof msg.params === 'object' ? msg.params : {};
  if (notification) return null;
  // Identifiant de requête : chaîne ou entier (ni null ni objet).
  if (typeof id !== 'string' && !Number.isInteger(id)) return erreur(null, -32600, 'identifiant de requête invalide');
  switch (method) {
    case 'initialize': {
      const demande = params.protocolVersion;
      return resultat(id, {
        protocolVersion: PROTOCOLES.includes(demande) ? demande : PROTOCOLES[0],
        capabilities: { tools: {} },
        serverInfo: { name: NOM, version: VERSION },
        instructions: `Histoire du Tour de France transcrite village par village. ${SOURCE} Citer la source ; ne pas conclure qu'un lieu n'a jamais vu le Tour.`,
      });
    }
    case 'ping':
      return resultat(id, {});
    case 'tools/list':
      return resultat(id, { tools: OUTILS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    case 'tools/call': {
      const outil = typeof params.name === 'string' && OUTILS.find((o) => o.name === params.name);
      if (!outil) return erreur(id, -32602, `outil inconnu : ${typeof params.name === 'string' ? params.name.slice(0, 50) : typeof params.name}`);
      const args = params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments) ? params.arguments : {};
      try {
        const out = { ...outil.run(args), source: SOURCE };
        // JSON compact : le texte double le contenu structuré (compatibilité
        // des clients qui ne lisent que le texte).
        return resultat(id, { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out, isError: false });
      } catch (e) {
        if (!(e instanceof ErreurEntree)) throw e;
        return resultat(id, { content: [{ type: 'text', text: e.message }], isError: true });
      }
    }
    default:
      return erreur(id, -32601, `méthode inconnue : ${method.slice(0, 50)}`);
  }
}

/** Une ligne reçue → la ligne de réponse (ou null). Une erreur interne
 * rend une erreur JSON-RPC, sans chemin ni pile. */
function ligne(l) {
  if (!l.trim()) return null;
  let msg;
  try {
    msg = JSON.parse(l);
  } catch {
    return JSON.stringify(erreur(null, -32700, 'JSON illisible'));
  }
  try {
    const r = traiter(msg);
    return r ? JSON.stringify(r) : null;
  } catch {
    return JSON.stringify(erreur(msg && msg.id != null ? msg.id : null, -32603, 'erreur interne'));
  }
}

if (require.main === module) {
  const rl = require('readline').createInterface({ input: process.stdin });
  rl.on('line', (l) => {
    const r = ligne(l);
    if (r) process.stdout.write(`${r}\n`);
  });
}

module.exports = { traiter, ligne, OUTILS, PROTOCOLES };
