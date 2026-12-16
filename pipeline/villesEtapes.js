'use strict';
// Villes-étapes du Tour, 1903 → dernière édition (story 44.6, issue #768) :
// une ville par lieu de départ ou d'arrivée de pipeline/data/stage_towns.json,
// avec ses départs, arrivées et accueils, recoupée avec la liste « Stage
// towns » de la Wikipédia anglaise (pipeline/data/villes_wikipedia.json,
// CC BY-SA, attribuée). Construction sans réseau, lecture seule.

const fs = require('fs');
const path = require('path');
const { distKm, foldName } = require('./editionPages');

const TOWNS = path.join(__dirname, 'data', 'stage_towns.json');
const WIKI = path.join(__dirname, 'data', 'villes_wikipedia.json');
const ITINERAIRES = path.join(__dirname, 'data', 'stage_itineraries.json');
/** Deux points de même nom au-delà de cette distance sont deux villes (homonymes). */
const HOMONYME_KM = 25;

function lireJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

/** Libellé affiché : sans la précision « , France » ajoutée par le géocodage. */
function nomAffiche(label) {
  return String(label || '').replace(/,\s*France$/i, '').trim();
}

/** Clé de nom : sans accents, casse, ponctuation ni article élidé initial
 * (« L'Alpe d'Huez » = « Alpe d'Huez »). */
function cleNom(label) {
  return foldName(nomAffiche(label)).replace(/^(l|le|la|les) /, '');
}

const situe = (p) => Number.isFinite(p.lat) && Number.isFinite(p.lon);
/** Même point géocodé (à ~10 m) : deux libellés d'un même lieu. */
const memePoint = (a, b) => situe(a) && situe(b) && Math.abs(a.lat - b.lat) < 1e-4 && Math.abs(a.lon - b.lon) < 1e-4;

function slug(nom) {
  return foldName(nom).replace(/ /g, '-') || 'ville';
}

/** Année d'une clé d'édition (« 1903 », « 2022-femmes »). */
const anneeDe = (cle) => Number(String(cle).slice(0, 4));

/**
 * Index des villes-étapes.
 * @param {object} opts
 * @param {object} [opts.editions] éditions de stage_towns.json
 * @param {object} [opts.wiki] relevé de Wikipédia
 * @param {Set<number>} [opts.transcrites] années dont l'itinéraire est transcrit
 */
function villesEtapes({ editions, wiki, transcrites } = {}) {
  if (!editions) {
    const doc = lireJson(TOWNS);
    editions = doc && doc.editions;
  }
  if (!editions) return null;
  if (wiki === undefined) wiki = lireJson(WIKI);
  if (!transcrites) {
    const it = lireJson(ITINERAIRES);
    transcrites = new Set(Object.keys((it && it.editions) || {}).map(Number));
  }

  const villes = [];
  let exclusDouteux = 0;
  /** Ville d'un point : même point géocodé, ou même nom à moins de HOMONYME_KM. */
  function villeDe(p) {
    const cle = cleNom(p.label);
    let v = villes.find((x) => x.points.some((q) => memePoint(p, q)));
    if (!v) {
      v = villes.find((x) => x.cle === cle && (!situe(p) || !situe(x)
        || distKm(p.lat, p.lon, x.lat, x.lon) <= HOMONYME_KM));
    }
    if (!v) {
      v = { cle, lat: situe(p) ? p.lat : null, lon: situe(p) ? p.lon : null, dep: p.dep || null,
        points: [], noms: new Map(), ambigu: false, etapes: [] };
      villes.push(v);
    }
    if (v.lat === null && situe(p)) { v.lat = p.lat; v.lon = p.lon; }
    if (!v.dep && p.dep) v.dep = p.dep;
    v.points.push(p);
    const n = nomAffiche(p.label);
    v.noms.set(n, (v.noms.get(n) || 0) + 1);
    if (p.confidence === 'ambigu') v.ambigu = true;
    return v;
  }

  const cles = Object.keys(editions).sort((a, b) => anneeDe(a) - anneeDe(b) || a.localeCompare(b));
  for (const cle of cles) {
    const e = editions[cle];
    const femmes = e.category === 'femmes';
    let arriveePrecedente = null;
    for (const s of e.stages || []) {
      for (const role of ['start', 'finish']) {
        const p = s[role];
        if (!p || !p.label) continue;
        if (p.confidence === 'douteux') { exclusDouteux++; if (role === 'finish') arriveePrecedente = null; continue; }
        const v = villeDe(p);
        // Un accueil : l'arrivée d'une étape suivie du départ de la suivante
        // au même lieu ne compte qu'une fois (méthode de la liste de Wikipédia).
        const accueil = !(role === 'start' && arriveePrecedente === v);
        v.etapes.push({ annee: anneeDe(cle), etape: s.number, prologue: !!s.prologue,
          role: role === 'start' ? 'départ' : 'arrivée', femmes, accueil });
        if (role === 'finish') arriveePrecedente = v;
      }
    }
  }

  const ids = new Map();
  const sortie = villes.map((v) => {
    const nom = [...v.noms.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
    let id = slug(nom) + (v.dep ? `-${String(v.dep).toLowerCase()}` : '');
    const deja = ids.get(id) || 0;
    ids.set(id, deja + 1);
    if (deja) id += `-${deja + 1}`;
    const tdf = v.etapes.filter((x) => !x.femmes);
    const fem = v.etapes.filter((x) => x.femmes);
    const annees = tdf.map((x) => x.annee);
    return {
      id, nom, noms: [...v.noms.keys()].sort(), dep: v.dep, lat: v.lat, lon: v.lon, ambigu: v.ambigu,
      departs: tdf.filter((x) => x.role === 'départ').length,
      arrivees: tdf.filter((x) => x.role === 'arrivée').length,
      accueils: tdf.filter((x) => x.accueil).length,
      accueils_femmes: fem.filter((x) => x.accueil).length,
      premiere: annees.length ? Math.min(...annees) : null,
      derniere: annees.length ? Math.max(...annees) : null,
      // Compact (≈ 5 000 étapes) : les booléens faux sont omis.
      etapes: v.etapes.map((x) => {
        const e = { annee: x.annee, etape: x.etape, role: x.role };
        if (x.prologue) e.prologue = true;
        if (x.femmes) e.femmes = true;
        else if (transcrites.has(x.annee)) e.transcrite = true;
        return e;
      }),
    };
  }).sort((a, b) => b.accueils - a.accueils || b.accueils_femmes - a.accueils_femmes || a.nom.localeCompare(b.nom));

  return {
    villes: sortie,
    compte: { villes: sortie.length, exclus_douteux: exclusDouteux, ambigues: sortie.filter((v) => v.ambigu).length },
    recoupement: recoupement(sortie, wiki),
    source: wiki && wiki.source ? wiki.source : null,
  };
}

/** Écart entre nos accueils et ceux de Wikipédia, ville par ville. */
function recoupement(villes, wiki) {
  if (!wiki || !Array.isArray(wiki.villes)) return [];
  return wiki.villes.map((w) => {
    const k = cleNom(w.nom);
    const v = villes.find((x) => x.noms.some((n) => cleNom(n) === k));
    return { nom: w.nom, wikipedia: w.accueils, id: v ? v.id : null, nous: v ? v.accueils : null,
      ecart: v ? v.accueils - w.accueils : null };
  });
}

module.exports = { villesEtapes, recoupement, cleNom, nomAffiche, HOMONYME_KM };
