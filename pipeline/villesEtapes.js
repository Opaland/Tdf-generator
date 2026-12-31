'use strict';
// Villes-étapes du Tour, 1903 → dernière édition (story 44.6, issue #768) :
// une ville par lieu de départ ou d'arrivée de pipeline/data/stage_towns.json,
// avec ses départs, arrivées et accueils, recoupée avec la liste « Stage
// towns » de la Wikipédia anglaise (pipeline/data/villes_wikipedia.json,
// CC BY-SA, attribuée). Construction sans réseau, lecture seule.

const fs = require('fs');
const path = require('path');
const { distKm, foldName, readEditions } = require('./editionPages');
const { nomLieu } = require('./affichage');
const { departementDe } = require('./departementDe');

const TOWNS = path.join(__dirname, 'data', 'stage_towns.json');
const WIKI = path.join(__dirname, 'data', 'villes_wikipedia.json');
const ITINERAIRES = path.join(__dirname, 'data', 'stage_itineraries.json');
/** Identifiants publiés que les données ne produisent plus → fiche actuelle
 * (#1197). « pal-andorra » : l'arrivée 1993/15 est dans la fiche d'Andorre. */
const ANCIENNES_ADRESSES = { 'pal-andorra': 'andorra' };

/** Deux points de même nom au-delà de cette distance sont deux villes (homonymes). */
const HOMONYME_KM = 25;
/** Deux noms dont l'un contient tous les mots de l'autre (« Cherbourg » et
 * « Cherbourg-en-Cotentin ») sont un même lieu en deçà de cette distance. */
const VARIANTE_KM = 5;
/** Exonymes anglais du relevé source → nom français (un même lieu). */
const EXONYMES = { dunkirk: 'dunkerque', geneva: 'geneve', brussels: 'bruxelles', antwerp: 'anvers',
  ghent: 'gand', basel: 'bale' };
/** Mots trop courants pour suffire à rapprocher deux noms. */
const MOTS_VIDES = new Set(['saint', 'sainte', 'sur', 'en', 'les', 'de', 'du', 'des', 'la', 'le', 'et', 'aux', 'au', 'sous', 'lac', 'plage', 'ville']);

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
  let k = foldName(nomAffiche(label)).replace(/^(l|le|la|les) /, '')
    .replace(/\bst\b/g, 'saint').replace(/\bste\b/g, 'sainte');
  const [tete, ...reste] = k.split(' ');
  if (EXONYMES[tete]) k = [EXONYMES[tete], ...reste].join(' ');
  return k;
}

/** Mots de liaison : « Bourg-lès-Valence » n'est pas Valence, c'est à côté. */
const LIAISONS = new Set(['les', 'lez', 'sur', 'sous', 'de', 'du', 'des', 'd', 'en', 'pres']);

/** a est une suite de mots de b, dont un mot qui compte, et n'y suit pas un
 * mot de liaison (« Cherbourg » dans « Cherbourg en Cotentin », pas
 * « Valence » dans « Bourg les Valence »). */
function inclus(a, b) {
  const ma = a.split(' ');
  const mb = b.split(' ');
  if (!ma.some((m) => m.length > 2 && !MOTS_VIDES.has(m))) return false;
  for (let i = 0; i + ma.length <= mb.length; i++) {
    if (ma.every((m, j) => mb[i + j] === m) && !(i > 0 && LIAISONS.has(mb[i - 1]))) return true;
  }
  return false;
}
const variantes = (a, b) => a !== b && (inclus(a, b) || inclus(b, a));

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
function villesEtapes(opts) {
  if (opts) return construire(opts);
  // Appel par défaut (route, construction du site) : résultat gardé tant que
  // les trois fichiers sources n'ont pas changé (date et taille).
  const empreinte = [TOWNS, WIKI, ITINERAIRES].map((f) => {
    try { const st = fs.statSync(f); return `${st.mtimeMs}:${st.size}`; } catch { return '-'; }
  }).join('|');
  if (cache && cache.empreinte === empreinte) return cache.resultat;
  let transcrites = new Set();
  try { transcrites = new Set(Object.keys(readEditions(ITINERAIRES)).map(Number)); } catch { /* pas d'itinéraires */ }
  const doc = lireJson(TOWNS);
  const resultat = construire({ editions: doc && doc.editions, wiki: lireJson(WIKI), transcrites });
  cache = { empreinte, resultat };
  return resultat;
}
let cache = null;

function construire({ editions, wiki, transcrites = new Set() }) {
  if (!editions) return null;

  const villes = [];
  let exclusDouteux = 0;
  // Lieux écartés, nommés : un lecteur doit savoir quelle ville manque
  // (Evian, 11 départs de 1926 à 1935 ; revue de fin de routine du 16/12).
  const exclus = new Map();
  /** Ville d'un point : même point géocodé, ou même nom à moins de HOMONYME_KM. */
  function villeDe(p) {
    const cle = cleNom(p.label);
    let v = villes.find((x) => x.points.some((q) => memePoint(p, q)));
    let ambigu = false;
    if (!v) {
      // Même nom qu'un des libellés de la ville (pas seulement le premier).
      const memeNom = villes.filter((x) => x.cles.some((k, i) => {
        if (k !== cle) return false;
        const q = situe(x.points[i]) ? x.points[i] : x;
        return !situe(p) || !situe(q) || distKm(p.lat, p.lon, q.lat, q.lon) <= HOMONYME_KM;
      }));
      // Sans coordonnées, deux homonymes conviennent : aucun n'est choisi,
      // le point fait une ville signalée ambiguë.
      if (memeNom.length === 1 || (memeNom.length > 1 && situe(p))) v = memeNom[0];
      else if (memeNom.length > 1) ambigu = true;
    }
    if (!v && !ambigu && !situe(p)) {
      // Sans coordonnées, variante de nom d'une seule ville (« Circuit de la
      // Prairie, Caen », « Brest Region ») : rattaché à cette ville.
      const proches = villes.filter((x) => x.cles.some((k) => variantes(cle, k)));
      if (proches.length === 1) v = proches[0];
      else if (proches.length > 1) ambigu = true;
    }
    if (!v && situe(p)) {
      // Variante de nom à moins de VARIANTE_KM : la ville du point le plus
      // proche (« Morzine-Avoriaz » à la station va à Avoriaz, pas à Morzine).
      let best = Infinity;
      for (const x of villes) {
        x.points.forEach((q, i) => {
          if (!situe(q) || Math.abs(q.lat - p.lat) > 0.05 || !variantes(cle, x.cles[i])) return;
          const d = distKm(p.lat, p.lon, q.lat, q.lon);
          if (d <= VARIANTE_KM && d < best) { best = d; v = x; }
        });
      }
    }
    if (!v) {
      v = { cle, lat: situe(p) ? p.lat : null, lon: situe(p) ? p.lon : null, dep: p.dep || null,
        points: [], cles: [], noms: new Map(), ambigu, etapes: [] };
      villes.push(v);
    }
    if (v.lat === null && situe(p)) { v.lat = p.lat; v.lon = p.lon; }
    if (!v.dep && p.dep) v.dep = p.dep;
    v.points.push(p);
    v.cles.push(cle);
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
      let depart = null;
      for (const role of ['start', 'finish']) {
        const p = s[role];
        if (!p || !p.label) { if (role === 'finish') arriveePrecedente = null; continue; }
        if (p.confidence === 'douteux') {
          exclusDouteux++;
          if (!exclus.has(p.label)) exclus.set(p.label, []);
          exclus.get(p.label).push({ annee: anneeDe(cle), etape: s.number, role: role === 'start' ? 'départ' : 'arrivée' });
          if (role === 'finish') arriveePrecedente = null;
          continue;
        }
        const v = villeDe(p);
        // Un accueil : l'arrivée d'une étape suivie du départ de la suivante
        // au même lieu ne compte qu'une fois (méthode de la liste de Wikipédia),
        // de même que le départ et l'arrivée d'un circuit.
        const accueil = role === 'start' ? arriveePrecedente !== v : depart !== v;
        v.etapes.push({ annee: anneeDe(cle), etape: s.number, prologue: !!s.prologue,
          role: role === 'start' ? 'départ' : 'arrivée', femmes, accueil });
        if (role === 'start') depart = v;
        else arriveePrecedente = v;
      }
    }
  }

  const ids = new Map();
  const anciens = Object.entries(ANCIENNES_ADRESSES);
  const sortie = villes.map((v) => {
    const releve = [...v.noms.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
    // Affiché en français (#1046) ; l'identifiant et `noms` gardent le relevé.
    const nom = nomLieu(releve);
    let id = slug(releve) + (v.dep ? `-${String(v.dep).toLowerCase()}` : '');
    const deja = ids.get(id) || 0;
    ids.set(id, deja + 1);
    if (deja) id += `-${deja + 1}`;
    const tdf = v.etapes.filter((x) => !x.femmes);
    const fem = v.etapes.filter((x) => x.femmes);
    // Années de toutes les venues, Tour Femmes compris (une ville du seul
    // Tour Femmes a aussi une première et une dernière année).
    const annees = v.etapes.map((x) => x.annee);
    const alias = anciens.filter(([, actuel]) => actuel === id).map(([ancien]) => ancien);
    return {
      id, nom, noms: [...v.noms.keys()].sort(), ...(alias.length ? { alias } : {}),
      // Sans département au relevé (Brest, L'Alpe d'Huez) : celui du point.
      // L'identifiant, lui, ne change pas : il est dans des liens publiés.
      dep: v.dep || departementDe(v.lat, v.lon, nom), lat: v.lat, lon: v.lon, ambigu: v.ambigu,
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
    exclus: [...exclus].map(([nom, points]) => ({ nom, points }))
      .sort((a, b) => b.points.length - a.points.length || a.nom.localeCompare(b.nom, 'fr')),
    compte: { villes: sortie.length, exclus_douteux: exclusDouteux, exclus_lieux: exclus.size, ambigues: sortie.filter((v) => v.ambigu).length },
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

module.exports = { ANCIENNES_ADRESSES, villesEtapes, recoupement, cleNom, nomAffiche, HOMONYME_KM, VARIANTE_KM };
