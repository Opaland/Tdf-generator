'use strict';
// Démarrage du serveur local pour les scripts e2e (parcours et WebKit).

const { spawn } = require('child_process');
const net = require('net');
const path = require('path');

/** Port libre attribué par l'OS : jamais de collision avec un serveur déjà lancé. */
function portLibre() {
  return new Promise((ok, ko) => {
    const srv = net.createServer();
    srv.once('error', ko);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => ok(port));
    });
  });
}

/** Serveur hors ligne sur ses propres données ; `arreter()` à appeler. */
async function demarrerServeur(env) {
  const port = await portLibre();
  const base = `http://127.0.0.1:${port}`;
  const complet = { ...process.env, ...env, PORT: String(port), ETAPEFORGE_OFFLINE: '1' };
  delete complet.ETAPEFORGE_DB;
  const proc = spawn(process.execPath, [path.join(__dirname, '..', 'backend', 'server.js')],
    { env: complet, stdio: ['ignore', 'ignore', 'inherit'] });
  const arreter = () => new Promise((ok) => {
    if (proc.exitCode !== null || proc.signalCode !== null) return ok();
    proc.once('exit', ok);
    proc.kill();
  });
  for (let i = 0; i < 120; i++) {
    if (proc.exitCode !== null) throw new Error(`le serveur s'est arrêté (code ${proc.exitCode}) avant d'être prêt`);
    try {
      const r = await fetch(`${base}/api/status`);
      if (r.ok && (await r.json()).offline === true) return { base, arreter };
    } catch { /* pas encore prêt */ }
    await new Promise((ok) => setTimeout(ok, 250));
  }
  await arreter();
  throw new Error(`serveur injoignable sur ${base}`);
}

module.exports = { demarrerServeur };
