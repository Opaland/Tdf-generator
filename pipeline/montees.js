'use strict';
// Montée réelle d'un col (story 49.7) : le relief que la route calculée
// d'une étape (pipeline/traces.js) donne en arrivant au col, du pied au
// sommet, km par km. Une fiche de col disait jusqu'ici combien de fois le
// Tour est passé, jamais comment on y monte.
//
// Module pur : aucun appel réseau. Tout vient des fichiers de tracés du
// dépôt ; un col sans tracé sûr n'a simplement pas de montée.

const fs = require('fs');
const path = require('path');
const T = require('./traces');
const { haversine } = require('./geo');
const { categorize } = require('./climbs');
const { colsIndex, colIds, colKey } = require('./editionPages');

/** Le lieu transcrit est posé à la main : le point haut de la route est
 * cherché à ±1 km de lui. */
const SOMMET_M = 1000;
/** On remonte au plus 40 km avant le sommet. */
const APPROCHE_MAX_M = 40000;
/** Une redescente de plus de 40 m sépare deux montées (Télégraphe, Galibier). */
const REDESCENTE_M = 40;
/** En dessous, ce n'est pas une montée qu'on détaille. */
const LONGUEUR_MIN_M = 1000;
const PENTE_MIN = 3;
/** Écart toléré entre le sommet lu sur le relief et l'altitude imprimée :
 * au-delà, la route calculée ne monte pas au col (ou l'altitude est fausse). */
const ECART_SOMMET_M = 60;
/** Au-delà de 15 % sur un km entier, c'est le relief SRTM qui se trompe (un
 * km à 23 % au col de la Morte), pas la route. */
const PENTE_KM_MAX = 15;
/** Pente de chaque km d'une montée, en % ; le dernier bout, à sa longueur. */
function pentesParKm({ alts, longueur_m: long }) {
  return alts.slice(1).map((a, i) => ((a - alts[i]) / (i === alts.length - 2 ? long - i * 1000 : 1000)) * 100);
}
/** Même versant : le pied de la montée la plus courte est sur la route de
 * la plus longue (à 700 m près : la route est relevée tous les km). Gripp et
 * Sainte-Marie-de-Campan sont sur la même montée du Tourmalet. */
const VERSANT_M = 700;
function memeVersant(a, b) {
  const [court, long] = a.m.longueur_m <= b.m.longueur_m ? [a, b] : [b, a];
  return long.route.some((p) => haversine(p, court.route[0]) <= VERSANT_M);
}

/**
 * Montée qui mène au km `km` d'un tracé, ou null. Le pied est le point de
 * l'approche qui rend D²/L maximal (D : dénivelé, L : longueur) : compter
 * une vallée presque plate fait baisser ce rapport, couper une vraie rampe
 * aussi. Vérifié sur des montées connues (test/montees.test.js).
 * `alt` : altitudes au pas `pasM` ; `trous` : plages sans mesure.
 */
function monteeVers(alt, km, { pasM = T.PAS_ALT_M, trous = [] } = {}) {
  const absent = (k) => trous.some(([a, b]) => k >= a && k <= b);
  const c = Math.round((km * 1000) / pasM);
  const r = Math.round(SOMMET_M / pasM);
  let s = -1;
  for (let k = Math.max(0, c - r); k <= Math.min(alt.length - 1, c + r); k++) {
    if (absent(k)) return null;
    if (s < 0 || alt[k] > alt[s]) s = k;
  }
  if (s < 0) return null;
  // Le point haut est au bord de la fenêtre et la route monte encore plus
  // loin (Glandon vers la Croix-de-Fer, Lautaret vers le Galibier) : ce
  // n'est pas le col. Le lieu transcrit fait alors foi.
  const voisin = s === c + r ? s + 1 : s === c - r ? s - 1 : -1;
  if (voisin >= 0 && voisin < alt.length && alt[voisin] >= alt[s]) s = Math.min(c, alt.length - 1);
  let pied = s;
  let mieux = 0;
  let bas = alt[s];
  for (let k = s - 1; k >= 0 && (s - k) * pasM <= APPROCHE_MAX_M; k--) {
    // Relief inconnu sur l'approche : le pied pourrait être plus loin.
    if (absent(k)) return null;
    if (alt[k] > bas + REDESCENTE_M) break;
    bas = Math.min(bas, alt[k]);
    const d = alt[s] - alt[k];
    const v = d > 0 ? (d * d) / (s - k) : 0;
    if (v > mieux) { mieux = v; pied = k; }
  }
  const long = (s - pied) * pasM;
  const d = alt[s] - alt[pied];
  if (long < LONGUEUR_MIN_M || (d / long) * 100 < PENTE_MIN) return null;
  // Altitudes à chaque km depuis le pied, puis au sommet ; un dernier bout
  // de moins de 500 m se fond dans le km d'avant (pas de pente sur 200 m).
  const parKm = Math.round(1000 / pasM);
  const alts = [];
  for (let k = pied; k < s; k += parKm) alts.push(alt[k]);
  if (alts.length > 1 && (s - pied) % parKm !== 0 && ((s - pied) % parKm) * pasM < 500) alts.pop();
  alts.push(alt[s]);
  return { pied, sommet: s, longueur_m: long, denivele_m: d, alts };
}

/** Points de la ligne à chaque km, du km `de` au km `a` du tracé. La ligne
 * est simplifiée : ses segments peuvent être longs, on interpole. */
function pointsParKm(ligne, de, a, total) {
  const c = T.cumuls(ligne);
  const f = total > 0 ? c[c.length - 1] / total : 0;
  const out = [];
  let i = 1;
  for (let km = de; km <= a; km++) {
    const but = km * f;
    while (i < c.length - 1 && c[i] < but) i++;
    const seg = c[i] - c[i - 1];
    const u = seg > 0 ? Math.max(0, Math.min(1, (but - c[i - 1]) / seg)) : 0;
    out.push({ lat: ligne[i - 1].lat + (ligne[i].lat - ligne[i - 1].lat) * u, lon: ligne[i - 1].lon + (ligne[i].lon - ligne[i - 1].lon) * u });
  }
  return out;
}

/** Nom d'un versant, d'après les lieux transcrits de tous ses passages
 * (`lieux`), placés contre la route retenue (un point par km) : « depuis » le
 * village au pied, sinon « par » le premier village de la montée, sinon
 * « après » le col franchi juste avant. Arvieux est à mi-pente de l'Izoard :
 * on y passe, on n'en part pas. */
const PIED_M = 1500;
const ROUTE_M = 1000;
function nommerVersant(route, lieux, apres) {
  // Un carrefour routier ne parle à personne : ce n'est pas un départ.
  const places = lieux.filter((w) => !/^carrefour\b/i.test(w.label) && Number.isFinite(w.lat) && Number.isFinite(w.lon));
  let pied = null;
  let sur = null;
  for (const w of places) {
    const d = haversine(w, route[0]);
    if (!estSommet(w) && d <= PIED_M && (!pied || d < pied.d)) pied = { d, nom: w.label };
    // Les 1,5 derniers km : un village au col ne dit rien du versant.
    if (haversine(w, route[route.length - 1]) <= PIED_M) continue;
    const k = route.findIndex((p) => haversine(w, p) <= ROUTE_M);
    // Un col sur la route (Glandon vers la Croix-de-Fer), à défaut de village.
    const rang = k + (estSommet(w) ? 1000 : 0);
    if (k > 0 && (!sur || rang < sur.rang)) sur = { rang, nom: w.label };
  }
  if (pied) return { depuis: pied.nom, par: null, apres: null };
  if (sur) return { depuis: null, par: sur.nom, apres: null };
  return { depuis: null, par: null, apres };
}

const estSommet = (t) => (t.kind === 'col' || t.kind === 'côte');

/**
 * Montées de chaque fiche de col : { <id de fiche>: [versant] }, le versant
 * le plus emprunté d'abord. Un versant : { depuis, par, apres, longueur_km, denivele_m,
 * pente_moyenne, pente_max_km, categorie, pied_m, sommet_m, alts,
 * passages: [{ year, stage }], tracee: { year, stage } }.
 *
 * Écartés : un lieu que la route n'atteint pas, un tronçon routé en voiture
 * sans relief ou contraire au km imprimé entre le pied et le sommet, un
 * sommet à plus de 60 m de l'altitude imprimée sur les profils du col.
 */
function montees({ editions = T.editionsTranscrites(), dir = T.DIR } = {}) {
  const idx = colsIndex(editions);
  const ids = colIds(editions);
  const fiches = new Map(idx.cols.map((c) => [c.id, c]));
  // Arrivée d'étape au sommet : transcrite comme arrivée, pas comme col.
  const arrivees = new Map();
  for (const c of idx.cols) for (const a of c.arrivees || []) arrivees.set(`${a.year}/${a.stage}`, c.id);
  const parCol = new Map();
  for (const y of Object.keys(editions).filter((k) => T.YEAR_RE.test(k)).sort()) {
    const doc = T.tracesEdition(y, { editions, dir });
    if (!doc) continue;
    for (const [k, t] of Object.entries(doc.etapes)) {
      const towns = editions[y].stages[k].towns;
      const alt = T.decoderEntiers(t.alt);
      let ligne = null;
      t.lieux.forEach((rang, j) => {
        if (j === 0 || (t.ecarts && t.ecarts[j] != null)) return;
        const id = ids.get(`${y}/${k}/${rang}`) || (j === t.lieux.length - 1 && !t.circuit ? arrivees.get(`${y}/${k}`) : undefined);
        const col = id && fiches.get(id);
        // Une côte posée à son village n'est pas sur sa route.
        if (!col || towns[rang].geocodeAs) return;
        const m = monteeVers(alt, t.lieux_km[j], { pasM: doc.pas_alt_m || T.PAS_ALT_M, trous: t.alt_trous || [] });
        if (!m || Math.max(...pentesParKm(m)) > PENTE_KM_MAX) return;
        const imprimees = col.passages.map((p) => p.altitude_m).filter(Number.isFinite).sort((a, b) => a - b);
        const ref = imprimees.length ? imprimees[imprimees.length >> 1] : null;
        const sommet = alt[m.sommet];
        if (ref != null && Math.abs(sommet - ref) > ECART_SOMMET_M) return;
        const piedKm = (m.pied * (doc.pas_alt_m || T.PAS_ALT_M)) / 1000;
        for (let q = 1; q < t.lieux.length; q++) {
          if (t.lieux_km[q] <= piedKm || t.lieux_km[q - 1] >= t.lieux_km[j]) continue;
          if (parseInt(t.etats[q - 1], 16) & (T.VOITURE | T.DOUTEUX)) return;
        }
        if (!ligne) ligne = T.decoderLigne(t.ligne);
        const route = pointsParKm(ligne, piedKm, piedKm + m.longueur_m / 1000, t.km);
        // Col franchi à moins de 6 km avant le pied : la montée l'enchaîne.
        let avant = null;
        t.lieux.forEach((rang, q) => {
          const w = towns[rang];
          if (q < j && estSommet(w) && colKey(w.label) !== colKey(col.name) && t.lieux_km[q] <= piedKm && piedKm - t.lieux_km[q] <= 6) avant = w.label;
        });
        if (!parCol.has(id)) parCol.set(id, []);
        parCol.get(id).push({ y: Number(y), k, m, route, avant, lieux: t.lieux.slice(0, j).map((r) => towns[r]), pied_m: alt[m.pied], sommet_m: sommet });
      });
    }
  }
  const out = {};
  for (const [id, l] of parCol) {
    const versants = [];
    // La plus longue d'abord : les plus courtes partent de sa route.
    for (const e of l.sort((a, b) => b.m.longueur_m - a.m.longueur_m || b.y - a.y)) {
      const v = versants.find((x) => memeVersant(x.tete, e));
      if (v) v.tous.push(e); else versants.push({ tete: e, tous: [e] });
    }
    out[id] = versants.map(({ tous }) => {
      // Le versant est montré par sa montée de longueur médiane : ni la plus
      // courte (pied pris à mi-pente), ni la plus longue (bout de vallée).
      const tete = tous[Math.floor((tous.length - 1) / 2)];
      const { longueur_m: long, denivele_m: d, alts } = tete.m;
      const km = long / 1000;
      const pente = (d / long) * 100;
      const pentes = pentesParKm(tete.m);
      const r1 = (v) => Math.round(v * 10) / 10;
      return {
        ...nommerVersant(tete.route, tous.flatMap((e) => e.lieux), tete.avant),
        longueur_km: r1(km), denivele_m: d, pente_moyenne: r1(pente), pente_max_km: r1(Math.max(...pentes)),
        categorie: categorize(km * pente), pied_m: tete.pied_m, sommet_m: tete.sommet_m, alts,
        passages: tous.map((e) => ({ year: e.y, stage: e.k })).sort((a, b) => a.year - b.year || String(a.stage).localeCompare(String(b.stage), 'fr', { numeric: true })),
        tracee: { year: tete.y, stage: tete.k },
      };
    }).sort((a, b) => b.passages.length - a.passages.length || b.tracee.year - a.tracee.year);
  }
  return out;
}

/** Montées des données du dépôt, recalculées quand la transcription ou un
 * fichier de tracés change. */
let cache = null;
function monteesDuDepot() {
  const editions = T.editionsTranscrites();
  let fichiers = [];
  try { fichiers = fs.readdirSync(T.DIR).sort(); } catch { /* aucun tracé */ }
  const cle = fichiers.map((f) => { const { mtimeMs, size } = fs.statSync(path.join(T.DIR, f)); return `${f}:${mtimeMs}:${size}`; }).join('|');
  if (!cache || cache.editions !== editions || cache.cle !== cle) cache = { editions, cle, m: montees({ editions }) };
  return cache.m;
}

/** Dureté : dénivelé au carré sur la longueur, comme pour choisir le pied. */
const durete = (v) => (v.denivele_m * v.denivele_m) / (v.longueur_km * 1000);

/** L'index des cols, avec `montees` sur chaque fiche qui en a : un triplet
 * [longueur_km, pente_moyenne, dureté] par versant, le plus dur d'abord. La
 * liste s'y classe ; la fiche ne demande son fichier que s'il existe. */
function avecMontees(idx, m = monteesDuDepot()) {
  return {
    ...idx,
    cols: idx.cols.map((c) => (m[c.id]
      ? { ...c, montees: m[c.id].map((v) => [v.longueur_km, v.pente_moyenne, Math.round(durete(v))]).sort((a, b) => b[2] - a[2]) }
      : c)),
  };
}

module.exports = { monteeVers, pentesParKm, montees, monteesDuDepot, avecMontees, SOMMET_M, APPROCHE_MAX_M, REDESCENTE_M, LONGUEUR_MIN_M, PENTE_MIN, ECART_SOMMET_M, VERSANT_M };
