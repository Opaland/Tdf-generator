'use strict';
// Fiches d'étape allégées pour le site publié (issue #998, story 49.15). Le
// site approchait la limite de 1 Go de GitHub Pages ; les fiches en font la
// moitié, et chaque échantillon y répétait ses clés et quinze décimales.
// Rien n'est perdu à l'échelle de la donnée : 5 décimales de degré font un
// mètre, et le relief vient d'un modèle au pas de plusieurs mètres.
// frontend/common.js (EF.deplierFiche) refait les échantillons d'origine.

/** Nombre arrondi à `d` décimales ; tout le reste tel quel (null compris). */
function arrondi(v, d = 5) {
  if (typeof v !== 'number' || !Number.isFinite(v) || Number.isInteger(v)) return v;
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

/** Copie d'un objet JSON, nombres arrondis à `d` décimales. */
function arrondir(o, d = 5) {
  if (Array.isArray(o)) return o.map((x) => arrondir(x, d));
  if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, arrondir(v, d)]));
  return arrondi(o, d);
}

/** Échantillons en lignes : les clés une fois, distance au décimètre. `idx`
 * (rang dans la liste) n'est pas écrit : il se relit de la position. */
function enLignes(samples) {
  const colonnes = [...new Set(samples.flatMap((s) => Object.keys(s)))].filter((k) => k !== 'idx');
  return { colonnes, lignes: samples.map((s) => colonnes.map((k) => (k === 'dist_m' ? arrondi(s[k], 1) : s[k]) ?? null)) };
}

/** Fiche publiée : mêmes champs, `samples` en { colonnes, lignes }. */
function compacterFiche(fiche) {
  if (!fiche) return fiche;
  const f = arrondir(fiche);
  if (Array.isArray(f.samples)) f.samples = enLignes(f.samples);
  return f;
}

/** Limite documentée par GitHub Pages pour un site publié, en octets. */
const LIMITE_PAGES = 1e9;
/** Part de la limite au-delà de laquelle la construction avertit. */
const PART_ALERTE = 0.75;

/** Avertissement de construction si le site dépasse le seuil, sinon null. */
function alertePoids(octets) {
  if (octets <= LIMITE_PAGES * PART_ALERTE) return null;
  return `site de ${Math.round(octets / 1e6)} Mo, au-delà de ${PART_ALERTE * 100} % de la limite de GitHub Pages (${LIMITE_PAGES / 1e6} Mo)`;
}

module.exports = { arrondi, arrondir, compacterFiche, alertePoids, LIMITE_PAGES };
