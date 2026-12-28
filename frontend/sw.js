'use strict';
// Service worker sans cache. ÉtapeForge sert des pages et des données
// dynamiques (SQLite, régénérées à la demande) : un cache applicatif
// risquerait d'afficher comme à jour des données périmées, contraire à la
// discipline du dépôt (CLAUDE.md, règle 12). Il fait deux choses (story
// 52.2) : revalider auprès du serveur ce qu'il relaie (GitHub Pages sert avec
// max-age=600, un rechargement mêlait anciens et nouveaux fichiers), et dire
// « hors ligne » quand une page ne peut pas être lue.

const HORS_LIGNE = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hors ligne — ÉtapeForge</title>
<style>body{font-family:system-ui,sans-serif;background:#f6f1e7;color:#16243a;margin:0;padding:15vh 24px;text-align:center}
a{display:inline-block;margin-top:12px;padding:12px 20px;border-radius:8px;background:#16243a;color:#fff;text-decoration:none}</style>
</head>
<body>
<main>
<h1>Vous êtes hors ligne</h1>
<p>ÉtapeForge a besoin du réseau : aucune page n'est gardée sur l'appareil, pour ne rien afficher de périmé.</p>
<a href="">Réessayer</a>
</main>
</body>
</html>`;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Seules les lectures de l'origine passent par le worker : une requête
// relayée par fetch() ici tombe sous la CSP du worker (connect-src 'self',
// story 42.2) — les tuiles IGN et OSM n'y sont permises qu'en img-src, côté
// page. Laissées au navigateur, elles se chargent normalement.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request, { cache: 'no-cache' }).catch(() => (request.mode === 'navigate'
    ? new Response(HORS_LIGNE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    : Response.error())));
});
