'use strict';
// Garde d'hôte et d'origine du mode local (revue globale du 12/12/2026,
// issue #836). Sans compte (ETAPEFORGE_PUBLIC absent), l'API répondait à
// n'importe quelle page web visitée pendant que l'éditeur tourne :
// - CSRF : une page tierce postait un GPX en `text/plain` (requête
//   « simple », sans prévol CORS) et créait une étape ;
// - DNS rebinding : une page dont le nom pointait ensuite vers 127.0.0.1
//   lisait toute la base (`/api/backup/export`) et supprimait des étapes.
//
// Deux contrôles, sur /api seulement :
// 1. l'hôte demandé (`Host`) doit être un nom que seul le réseau de
//    l'utilisateur résout — boucle locale, adresse IP, nom sans point,
//    suffixes réservés aux réseaux privés (dont `.ts.net`, MagicDNS de
//    Tailscale, que docs/SYNOLOGY.md recommande), ou un hôte déclaré dans
//    ETAPEFORGE_HOSTS ; un nom de domaine public est refusé (rebinding) ;
// 2. une écriture (POST, PUT, PATCH, DELETE) envoyée par un navigateur doit
//    venir de la même origine : `Origin` absent (curl, scripts) ou égal à
//    l'hôte, et `Sec-Fetch-Site` absent ou `same-origin`/`none`.
//
// En mode public (ETAPEFORGE_PUBLIC=1), la garde ne s'applique pas : le
// serveur est derrière un proxy HTTPS sous un vrai nom de domaine, les
// sessions exigent un compte et leur cookie est SameSite=Lax
// (backend/auth.js).

const SUFFIXES_PRIVES = ['.localhost', '.local', '.lan', '.home.arpa', '.internal', '.ts.net'];
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const ECRITURES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Nom d'hôte (sans port, en minuscules) d'un en-tête Host ; null si illisible. */
function nomHote(host) {
  if (typeof host !== 'string' || !host || host.length > 255) return null;
  const h = host.trim().toLowerCase();
  if (h.startsWith('[')) {
    const fin = h.indexOf(']');
    return fin > 1 ? h.slice(1, fin) : null;
  }
  const deuxPoints = h.indexOf(':');
  return deuxPoints === -1 ? h : h.slice(0, deuxPoints);
}

/** Hôtes déclarés par l'utilisateur (ETAPEFORGE_HOSTS, séparés par des virgules). */
function hotesDeclares(env = process.env) {
  return new Set(String(env.ETAPEFORGE_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean));
}

/** Vrai si le nom ne peut être résolu que dans le réseau de l'utilisateur. */
function hoteAdmis(host, declares = hotesDeclares()) {
  const nom = nomHote(host);
  if (!nom) return false;
  if (declares.has(nom)) return true;
  if (nom === 'localhost' || SUFFIXES_PRIVES.some((s) => nom.endsWith(s))) return true;
  if (IPV4.test(nom)) return nom.split('.').every((o) => Number(o) <= 255);
  if (nom.includes(':')) return /^[0-9a-f:.]+$/.test(nom); // IPv6 littérale
  return /^[a-z0-9-]{1,63}$/.test(nom); // nom court du réseau local (NAS)
}

/**
 * Vrai si une écriture vient bien de la page servie par cet hôte.
 * Le schéma de `Origin` n'est volontairement pas comparé (#844, F3) :
 * derrière un proxy HTTPS local (Tailscale serve, proxy inversé de DSM), le
 * navigateur envoie `https://…` et le serveur reçoit du http sous le même
 * `Host`. Que ces proxys posent `X-Forwarded-Proto` n'est pas vérifié ici
 * (hypothèse, à confirmer sur un NAS réel) ; même posé, le lire supposerait
 * `trust proxy`, réservé au mode public. Ce qu'on laisse passer : une
 * page de même nom d'hôte servie sous l'autre schéma (et donc, port par
 * défaut, sur l'autre port) — elle vient d'une machine que ce nom désigne,
 * nom déjà admis par `hoteAdmis` comme propre au réseau de l'utilisateur.
 */
function memeOrigine(req) {
  const site = req.get('Sec-Fetch-Site');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const origine = req.get('Origin');
  if (origine === undefined) return true;
  try {
    return new URL(origine).host === String(req.get('Host') || '').toLowerCase();
  } catch {
    return false; // « null » (iframe sandbox, fichier local) ou valeur illisible
  }
}

/** Middleware Express ; `actif` : faux en mode public. */
function gardeHote({ actif = true, env = process.env } = {}) {
  const declares = hotesDeclares(env);
  return function garde(req, res, next) {
    if (!actif) return next();
    if (!hoteAdmis(req.get('Host'), declares)) {
      return res.status(403).json({ error: 'hôte refusé : en usage local, ouvrez l’éditeur par localhost, par l’adresse IP ou le nom de la machine, ou déclarez ce nom dans ETAPEFORGE_HOSTS' });
    }
    if (ECRITURES.has(req.method) && !memeOrigine(req)) {
      return res.status(403).json({ error: 'requête refusée : son origine (en-tête Origin) n’est pas celle de cet éditeur — derrière un proxy local, il doit transmettre l’hôte d’origine (en-tête Host)' });
    }
    return next();
  };
}

module.exports = { gardeHote, hoteAdmis, memeOrigine, nomHote, hotesDeclares };
