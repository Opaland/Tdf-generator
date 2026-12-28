'use strict';
// Communes de France traversées par les étapes tracées (story 49.8). « Le
// Tour est-il passé chez moi ? » ne trouvait qu'un lieu imprimé sur un
// profil ; la route calculée, elle, traverse des milliers de villages que
// personne n'a imprimés.
//
// Module pur : la route de chaque étape (pipeline/traces.js) contre les
// contours officiels des communes, fournis par l'appelant
// (scripts/communes-traversees.js, seul à aller sur le réseau). Le résultat
// est un fichier du dépôt ; ni le serveur ni le build ne calculent rien.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const T = require('./traces');
const EFTrace = require('../frontend/trace.js');

const FICHIER = path.join(__dirname, 'data', 'communes_traversees.json');
/** Un point de route tous les 50 m. */
const PAS_M = 50;
/** Moins de 200 m de route dans une commune : une limite frôlée (la route
 * est simplifiée à 12 m près, les contours le sont aussi), pas une traversée. */
const TRAVERSEE_MIN_M = 200;
/** Taille des cases de l'index des contours, en degrés. */
const CASE = 0.05;

/** Point dans un anneau (règle pair-impair), coordonnées [lon, lat]. */
function dansAnneau(lon, lat, anneau) {
  let dedans = false;
  for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
    const [xi, yi] = anneau[i];
    const [xj, yj] = anneau[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

/** Point dans un Polygon ou MultiPolygon GeoJSON (les trous comptent). */
function dansContour(lon, lat, g) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return polys.some((p) => p.length > 0 && dansAnneau(lon, lat, p[0]) && !p.slice(1).some((t) => dansAnneau(lon, lat, t)));
}

/** Index des communes par case ; `communes` : [{ code, nom, contour }]. */
function indexer(communes) {
  const cases = new Map();
  communes.forEach((c, n) => {
    const polys = c.contour.type === 'Polygon' ? [c.contour.coordinates] : c.contour.coordinates;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of polys) for (const [x, y] of p[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let i = Math.floor(x0 / CASE); i <= Math.floor(x1 / CASE); i++) {
      for (let j = Math.floor(y0 / CASE); j <= Math.floor(y1 / CASE); j++) {
        const k = `${i}:${j}`;
        if (!cases.has(k)) cases.set(k, []);
        cases.get(k).push(n);
      }
    }
  });
  let derniere = -1; // deux points voisins sont presque toujours dans la même
  return (lon, lat) => {
    if (derniere >= 0 && dansContour(lon, lat, communes[derniere].contour)) return derniere;
    const c = (cases.get(`${Math.floor(lon / CASE)}:${Math.floor(lat / CASE)}`) || []).find((n) => dansContour(lon, lat, communes[n].contour));
    derniere = c == null ? -1 : c;
    return derniere;
  };
}

/** Par tronçon : la route y est-elle trop incertaine pour affirmer une
 * traversée ? Douteux, routé par OSRM, ou départ incohérent (#1024). */
function douteux(t, points) {
  return [...t.etats].map((x, i) => Boolean(parseInt(x, 16) & (T.DOUTEUX | T.VOITURE))
    || (i === 0 && EFTrace.departDouteux(t, 1, points)));
}

/** Mètres de route par commune (rang dans l'index) pour un tracé servi :
 * tronçons sûrs, ou (`incertains`) tronçons douteux ou routés par OSRM, où la
 * route est trop incertaine pour affirmer une traversée. */
function metresParCommune(t, ou, { incertains = false, points = null } = {}) {
  const incertain = douteux(t, points);
  const ligne = T.decoderLigne(t.ligne);
  const c = T.cumuls(ligne);
  const total = c[c.length - 1];
  const f = t.km > 0 ? total / t.km : 0;
  const surs = [...t.etats].map((x, i) => ({ de: t.lieux_km[i] * f, a: t.lieux_km[i + 1] * f, i }))
    .filter((s) => incertain[s.i] === incertains);
  const out = new Map();
  let i = 1;
  for (const s of surs) {
    for (let d = s.de + PAS_M / 2; d < s.a; d += PAS_M) {
      while (i < c.length - 1 && c[i] < d) i++;
      const seg = c[i] - c[i - 1];
      const u = seg > 0 ? Math.max(0, Math.min(1, (d - c[i - 1]) / seg)) : 0;
      const n = ou(ligne[i - 1].lon + (ligne[i].lon - ligne[i - 1].lon) * u, ligne[i - 1].lat + (ligne[i].lat - ligne[i - 1].lat) * u);
      if (n >= 0) out.set(n, (out.get(n) || 0) + PAS_M);
    }
  }
  return out;
}

/** Lieux du profil d'une étape, dans l'ordre que `t.lieux` indexe. */
const points = (editions, y, k) => ((editions[y].stages || {})[k] || {}).towns || null;

/** Empreinte de tous les tracés servis : le fichier des communes est à
 * refaire dès qu'elle change (un test le vérifie). */
function empreinteTraces({ editions = T.editionsTranscrites(), dir = T.DIR } = {}) {
  const h = crypto.createHash('sha256');
  for (const y of Object.keys(editions).sort()) {
    const tr = (T.tracesEdition(y, { editions, dir }) || { etapes: {} }).etapes;
    for (const k of Object.keys(tr).sort()) h.update(`${y}/${k}:${tr[k].km}:${tr[k].lieux_km.join()}:${tr[k].etats}:${douteux(tr[k], points(editions, y, k)).map(Number).join('')}:${tr[k].ligne}\n`);
  }
  return h.digest('hex').slice(0, 16);
}

/**
 * { etapes: ['1951/1', …], communes: [[code, nom, lat, lon, [rang d'étape…]], …] }
 * Un sixième élément, s'il existe : étapes qui n'y passent que par un
 * tronçon incertain. Toutes les communes y sont, même jamais traversées : « connue et jamais
 * traversée » n'est pas « inconnue ». Étapes par année puis numéro.
 */
function communesTraversees(communes, { editions = T.editionsTranscrites(), dir = T.DIR } = {}) {
  const ou = indexer(communes);
  const etapes = [];
  const passages = communes.map(() => []);
  const peutEtre = communes.map(() => []);
  for (const y of Object.keys(editions).sort()) {
    const tr = (T.tracesEdition(y, { editions, dir }) || { etapes: {} }).etapes;
    for (const k of Object.keys(tr).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }))) {
      const r = etapes.push(`${y}/${k}`) - 1;
      for (const [n, m] of metresParCommune(tr[k], ou, { points: points(editions, y, k) })) if (m >= TRAVERSEE_MIN_M) passages[n].push(r);
      for (const [n, m] of metresParCommune(tr[k], ou, { incertains: true, points: points(editions, y, k) })) {
        if (m >= TRAVERSEE_MIN_M && passages[n][passages[n].length - 1] !== r) peutEtre[n].push(r);
      }
    }
  }
  const rond = (v) => Math.round(v * 1000) / 1000;
  return {
    traces: empreinteTraces({ editions, dir }),
    etapes,
    communes: communes.map((c, n) => [c.code, c.nom, rond(c.lat), rond(c.lon), passages[n], ...(peutEtre[n].length ? [peutEtre[n]] : [])]),
  };
}

let cache = null;
/** Fichier du dépôt, relu s'il change ; vide s'il n'existe pas. */
function lire(file = FICHIER) {
  let mtime;
  try { mtime = fs.statSync(file).mtimeMs; } catch { return { etapes: [], communes: [] }; }
  if (!cache || cache.file !== file || cache.mtime !== mtime) cache = { file, mtime, d: JSON.parse(fs.readFileSync(file, 'utf8')) };
  return cache.d;
}

module.exports = { douteux, communesTraversees, metresParCommune, indexer, dansContour, empreinteTraces, lire, FICHIER, PAS_M, TRAVERSEE_MIN_M };
