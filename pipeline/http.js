'use strict';
// Enveloppe fetch : rate-limit par hôte + retries avec backoff + bascule hors-ligne.

const { rateLimited, sleep } = require('./rateLimiter');
const { recordRequest } = require('./apiUsage');

const USER_AGENT = 'EtapeForge/1.0 (application locale de cartographie cycliste; +https://github.com/opaland/tdf-generator)';

/**
 * Mode hors-ligne : aucun appel réseau, les fournisseurs basculent sur le
 * simulateur déterministe (données synthétiques, clairement étiquetées).
 * Activé par ETAPEFORGE_OFFLINE=1 ou automatiquement après un échec réseau
 * si ETAPEFORGE_AUTO_OFFLINE=1.
 */
let forcedOffline = process.env.ETAPEFORGE_OFFLINE === '1';
const autoOffline = process.env.ETAPEFORGE_AUTO_OFFLINE === '1';

function isOffline() {
  return forcedOffline;
}
function setOffline(v) {
  forcedOffline = !!v;
}

// Délai par défaut avant abandon d'UNE tentative (hors backoff entre
// tentatives, hors attente de la file de rate-limit par hôte) — sans lui,
// une requête qui pend indéfiniment (service externe qui accepte la
// connexion sans jamais répondre) bloquait tout, pas seulement l'appelant :
// rateLimiter.js sérialise les appels par hôte (jamais deux requêtes
// simultanées), donc un seul appel pendant gèle la file entière vers cet
// hôte. Même principe que EF.api() (frontend/common.js) et les sondes de
// GET /api/diagnostic (pipeline/diagnostic.js, 8 s puis 15 s), qui avaient
// déjà ce garde-fou côté client/diagnostic mais pas ici, côté pipeline — la couche
// réellement utilisée par géocodage/altimétrie/routage/Wikipédia.
const DEFAULT_TIMEOUT_MS = 15000;

// Plafond du délai imposé par un en-tête Retry-After sur un 429 — sans lui,
// un service qui répond "Retry-After: 3600" ferait attendre une tentative
// pendant une heure au lieu d'échouer proprement.
//
// Valeur choisie par rapport à MIN_EXTENDED_TIMEOUT_MS (60000 ms,
// test/apiTimeoutOverrides.test.js) : le budget que le client (EF.api(),
// frontend/common.js) accorde avant d'abandonner par AbortController sur
// les routes qui font un aller-retour Wikipédia synchrone dans la requête
// HTTP elle-même (POST /api/editions/import → pipeline/wikipedia.js,
// retries par défaut = 3 → jusqu'à 3 pauses). Un plafond de 65000 ms
// (première version de ce correctif, relecture adverse du 26/08/2026)
// pouvait à lui seul dépasser les 60000 ms côté client sur une seule
// pause — le client affichait "le serveur ne répond pas" pendant que le
// serveur dormait encore, régression du motif déjà documenté et corrigé
// dans test/apiTimeoutOverrides.test.js. 15000 ms laisse de la marge même
// au pire cas (3 pauses à 15000 ms = 45000 ms, sous les 60000 ms côté
// client) tout en restant largement au-dessus de l'ancien backoff expo
// (1 s/2 s/4 s) qui causait le problème initial.
const RETRY_AFTER_CAP_MS = 15000;

/**
 * Délai avant la prochaine tentative. Si la réponse est un 429 et porte un
 * en-tête Retry-After exploitable, on l'utilise (borné à RETRY_AFTER_CAP_MS)
 * plutôt que le backoff expo — trouvaille en testant l'import en masse avec
 * un vrai accès réseau (25/08/2026) : l'API REST Wikipédia répond
 * `429` + `Retry-After: 30` sous charge, mais le backoff expo précédent
 * (1 s, 2 s, 4 s sur 3 tentatives) réessayait bien avant l'expiration
 * annoncée par le serveur — chaque retry retombait sur le même 429.
 */
function retryDelayMs(res, attempt) {
  if (res && res.status === 429) {
    const retryAfter = res.headers.get('retry-after');
    // .trim() : un Retry-After présent mais vide/blanc (syntaxiquement
    // valide en HTTP) donnerait Number('') === 0 — une pause nulle contre
    // un hôte qui vient justement de signaler être rate-limité, au lieu du
    // repli sur le backoff expo prévu pour toute valeur inexploitable
    // (relecture adverse du 26/08/2026).
    const trimmed = typeof retryAfter === 'string' ? retryAfter.trim() : '';
    if (trimmed) {
      const asSeconds = Number(trimmed);
      if (Number.isFinite(asSeconds) && asSeconds >= 0) return Math.min(asSeconds * 1000, RETRY_AFTER_CAP_MS);
      const asDate = Date.parse(trimmed);
      if (!Number.isNaN(asDate)) return Math.min(Math.max(asDate - Date.now(), 0), RETRY_AFTER_CAP_MS);
    }
  }
  return 1000 * 2 ** attempt;
}

/**
 * fetch() borné par `timeoutMs`. `read(res)` (facultatif) lit le corps SOUS
 * le même délai et son résultat est renvoyé : sans lui, le timer était
 * annulé dès l'arrivée des en-têtes, et un corps qui ne finit jamais
 * bloquait res.json()/res.text() indéfiniment — avec rateLimited(), toutes
 * les requêtes suivantes vers le même hôte restaient figées jusqu'au
 * redémarrage (revue globale du 19/10/2026). Un abandon pendant la lecture
 * rejette en AbortError, comme pendant la connexion.
 */
async function fetchWithTimeout(url, opts, timeoutMs, read) {
  if (!timeoutMs) {
    const res = await fetch(url, opts);
    return read ? read(res) : res;
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: ctl.signal });
    return read ? await read(res) : res;
  } finally {
    clearTimeout(timer);
  }
}

/** Échec sans réponse, dit en français : le « fetch failed » de Node ne nomme
 * ni le service ni la cause, et finissait tel quel sur la fiche (#1097). */
function erreurReseau(err, host, timeoutMs) {
  if (err.name === 'AbortError') return new Error(`Délai dépassé (${timeoutMs} ms) sur ${host}`);
  if (!(err instanceof TypeError) || err.message !== 'fetch failed') return err;
  const code = err.cause && err.cause.code;
  return new Error(`Connexion impossible à ${host}${code ? ` (${code})` : ''}`, { cause: err });
}

/** Lecture sous délai pour httpJson/httpText : corps lu seulement si 2xx. */
const readIfOk = (kind) => async (res) => {
  if (res.ok) return { res, body: await res[kind]() };
  // Corps d'une redirection ou d'une erreur non lu : libéré tout de suite,
  // sinon la connexion reste tenue jusqu'au ramasse-miettes (relecture #844).
  await res.body?.cancel?.().catch(() => {});
  return { res, body: null };
};

/** httpJson : le corps d'un refus est lu aussi, pour décider s'il se retente. */
const readJsonOrRefusal = async (res) => (res.ok
  ? { res, body: await res.json() }
  : { res, refusal: (await res.text().catch(rethrowAbort(''))).trim().slice(0, 120) });

/**
 * Lecture texte plafonnée à `maxBytes` (import par lien, #844) : le flux est
 * lu morceau par morceau et abandonné dès que le plafond est dépassé, sans
 * charger tout le corps — une réponse amont sans fin ou de plusieurs Go ne
 * remplit plus la mémoire. Dépassement : erreur 502 (réponse amont
 * inexploitable ; 413 désignerait la requête du client), jamais retentée.
 */
const tooLarge = (maxBytes) => Object.assign(new Error(`Réponse trop volumineuse (plus de ${Math.round(maxBytes / 1048576)} Mo)`), { nonRetryable: true, status: 502 });
const readTextCapped = (maxBytes) => async (res) => {
  if (!res.ok) return readIfOk('text')(res);
  const declared = Number(res.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await res.body?.cancel?.().catch(() => {});
    throw tooLarge(maxBytes);
  }
  if (!res.body || typeof res.body.getReader !== 'function') {
    const text = await res.text();
    if (Buffer.byteLength(text) > maxBytes) throw tooLarge(maxBytes);
    return { res, body: text };
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw tooLarge(maxBytes);
    }
    chunks.push(value);
  }
  return { res, body: Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength))).toString('utf8') };
};

/** Un AbortError (délai dépassé pendant la lecture) n'est jamais avalé. */
const rethrowAbort = (fallback) => (err) => {
  if (err && err.name === 'AbortError') throw err;
  return fallback;
};
/** Connecteurs (Strava, Suunto) : JSON même en erreur, {} si illisible. */
const readJsonLenient = async (res) => ({ res, json: await res.json().catch(rethrowAbort({})) });
/** 2xx → json ; sinon texte d'erreur (300 premiers caractères affichés). */
const readBodyOrError = async (res) => (res.ok ? { res, json: await res.json() } : { res, text: await res.text().catch(rethrowAbort('')) });
const readBinaryOrError = async (res) => (res.ok ? { res, buffer: Buffer.from(await res.arrayBuffer()) } : { res, text: await res.text().catch(rethrowAbort('')) });

/**
 * GET JSON avec rate-limit par hôte et retries (3 tentatives, backoff expo —
 * sauf sur un 429 avec Retry-After, voir retryDelayMs()).
 * `minDelayMs` = délai minimal entre deux requêtes vers cet hôte.
 * `timeoutMs` = délai avant abandon d'une tentative (retryable, comme un 5xx).
 * `retryIf(status, corps)` = autres refus passagers à retenter (issue #895).
 * `attentesRefus` (ms) : sur 403 ou 429, attendre chaque délai puis réessayer ;
 * épuisés, l'erreur porte `refusPersistant` (#1197), sans bascule hors ligne :
 * l'appelant décide (arrêt ou repli). Retry-After allonge l'attente, au plus jusqu'au
 * dernier délai.
 * `echeance` (ms, horloge Date.now) : aucune de ces attentes ne la dépasse, et
 * un essai en panne (sans réponse, 5xx, surcharge) n'est plus repris une fois
 * qu'elle serait passée (#1211) ; l'erreur porte alors `horsDelai`, et `refus`
 * si c'est un 403 ou un 429 attendu (`attentesRefus`, #1204). Un essai servi va à son terme.
 */
async function httpJson(url, { minDelayMs = 0, headers = {}, retries = 3, timeoutMs = DEFAULT_TIMEOUT_MS, retryIf = null, attentesRefus = null, echeance = null } = {}) {
  const host = new URL(url).host;
  return rateLimited(host, minDelayMs, async () => {
    let lastErr;
    let lastRes;
    let refus = 0;
    for (let attempt = 0; attempt <= retries; attempt++) {
      lastRes = undefined;
      try {
        recordRequest(host);
        const { res, body, refusal } = await fetchWithTimeout(url, {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...headers },
        }, timeoutMs, retryIf ? readJsonOrRefusal : readIfOk('json'));
        if (attentesRefus && (res.status === 403 || res.status === 429)) {
          if (refus >= attentesRefus.length) {
            throw Object.assign(new Error(`${host} refuse toujours (HTTP ${res.status}) après ${refus} attente(s)`),
              { nonRetryable: true, refusPersistant: true });
          }
          const demande = res.status === 429 && res.headers.get('retry-after') ? retryDelayMs(res, 0) : 0;
          const pause = Math.max(attentesRefus[refus], Math.min(demande, attentesRefus[attentesRefus.length - 1]));
          if (echeance && Date.now() + pause > echeance) {
            throw Object.assign(new Error(`${host} refuse encore (HTTP ${res.status}) et le délai accordé est atteint`),
              { nonRetryable: true, horsDelai: true, refus: true });
          }
          await sleep(pause);
          refus++;
          attempt--; // ces attentes ne consomment pas les reprises d'une panne
          continue;
        }
        const busy = !res.ok && retryIf?.(res.status, refusal);
        if (res.status === 429 || res.status >= 500 || busy) {
          lastErr = new Error(`HTTP ${res.status} sur ${host}${refusal ? ` — ${refusal}` : ''}`);
          // Refus passager propre à ce service : le réseau n'est pas en cause,
          // jamais de bascule hors ligne (l'appelant a son propre repli).
          if (busy) lastErr.serviceBusy = true;
          lastRes = res;
        } else if (!res.ok) {
          throw Object.assign(new Error(`HTTP ${res.status} sur ${url}${refusal ? ` — ${refusal}` : ''}`), { nonRetryable: true });
        } else {
          return body;
        }
      } catch (err) {
        if (err.nonRetryable) throw err;
        lastErr = erreurReseau(err, host, timeoutMs);
      }
      const pause = attempt < retries ? retryDelayMs(lastRes, attempt) : 0;
      if (echeance && Date.now() + pause > echeance) {
        throw Object.assign(new Error(`${lastErr.message} — le délai accordé est atteint`), { horsDelai: true });
      }
      if (pause) await sleep(pause);
    }
    if (autoOffline && !lastErr.serviceBusy) {
      forcedOffline = true;
      const e = new Error(`Réseau indisponible (${lastErr.message}) — bascule en mode hors-ligne`);
      e.becameOffline = true;
      throw e;
    }
    throw lastErr;
  });
}

/** GET texte (pages Wikipédia HTML). Mêmes garanties que httpJson. */
/**
 * `maxBytes` (facultatif) : corps plafonné, lu en flux (voir readTextCapped).
 * `allowRedirect(url)` (facultatif) : les redirections sont alors suivies à
 * la main (5 au plus), et chaque destination doit être acceptée — sans cela
 * fetch() les suit seul, et un lien d'un hôte autorisé qui redirige vers une
 * adresse interne contournait la liste blanche de l'import par lien (SSRF,
 * revue globale du 19/10/2026).
 */
async function httpText(url, { minDelayMs = 0, headers = {}, retries = 3, timeoutMs = DEFAULT_TIMEOUT_MS, allowRedirect = null, maxBytes = null } = {}) {
  const host = new URL(url).host;
  const fetchFollowing = async () => {
    let current = url;
    for (let hop = 0; hop <= 5; hop++) {
      const out = await fetchWithTimeout(current, {
        headers: { 'User-Agent': USER_AGENT, ...headers },
        ...(allowRedirect ? { redirect: 'manual' } : {}),
      }, timeoutMs, maxBytes ? readTextCapped(maxBytes) : readIfOk('text'));
      if (!allowRedirect || out.res.status < 300 || out.res.status >= 400) return out;
      const location = out.res.headers.get('location');
      if (!location) return out;
      const next = new URL(location, current);
      if (!allowRedirect(next)) {
        throw Object.assign(new Error(`Redirection refusée vers ${next.protocol}//${next.host}`), { nonRetryable: true, status: 400 });
      }
      current = next.href;
    }
    throw Object.assign(new Error(`Trop de redirections depuis ${host}`), { nonRetryable: true, status: 400 });
  };
  return rateLimited(host, minDelayMs, async () => {
    let lastErr;
    let lastRes;
    for (let attempt = 0; attempt <= retries; attempt++) {
      lastRes = undefined;
      try {
        recordRequest(host);
        const { res, body } = await fetchFollowing();
        if (res.status === 429 || res.status >= 500) {
          lastErr = new Error(`HTTP ${res.status} sur ${host}`);
          lastRes = res;
        } else if (!res.ok) {
          throw Object.assign(new Error(`HTTP ${res.status} sur ${url}`), { nonRetryable: true });
        } else {
          return body;
        }
      } catch (err) {
        if (err.nonRetryable) throw err;
        lastErr = erreurReseau(err, host, timeoutMs);
      }
      if (attempt < retries) await sleep(retryDelayMs(lastRes, attempt));
    }
    throw lastErr;
  });
}

// Exportée à part de httpJson/httpText (qui ajoutent rate-limit par hôte,
// retries et bascule hors-ligne — hors sujet pour un webhook ou un flux
// OAuth) : réutilisée telle quelle par backend/notify.js et backend/suunto.js,
// mêmes appelants qui n'avaient elles non plus aucun timeout sur leur fetch().
module.exports = { httpJson, httpText, isOffline, setOffline, fetchWithTimeout, readJsonLenient, readBodyOrError, readBinaryOrError, USER_AGENT, retryDelayMs };
