'use strict';
// Le Tour de France Femmes (issue #976, story 44.20) : éditions et étapes de
// pipeline/data/stage_towns.json (Wikipédia en anglais, CC BY-SA), palmarès
// de pipeline/data/palmares_femmes.json (Wikidata, CC0, construit par
// scripts/wikidata-palmares.js --femmes). Les courses féminines d'avant 2022
// n'y sont pas : la page le dit.

const fs = require('fs');
const path = require('path');
const { palmaresEdition } = require('./palmares');
const { foldName } = require('./editionPages');

const FILE = path.join(__dirname, 'data', 'palmares_femmes.json');
const TOWNS = path.join(__dirname, 'data', 'stage_towns.json');

/** Lieux que la source écrit en anglais, ou avec une précision de désambiguïsation. */
const LIEUX_FR = {
  'Paris: Eiffel Tower': 'Paris (tour Eiffel)', 'Champs-Élysées': 'Paris (Champs-Élysées)',
  'The Hague': 'La Haye', 'Brest, France': 'Brest', Geneva: 'Genève',
};

/** Une même coureuse écrite de deux façons dans la source : nom relevé → nom
 * de sa fiche. Le nom de chaque étape reste celui du relevé. */
const MEME_COUREUSE = {
  'Kimberley Le Court-Pienaar': 'Kimberley Le Court',
  'Katarzyna Niewiadoma-Phinney': 'Katarzyna Niewiadoma',
};

/** Wikidata donne le nom actuel ; ici, celui sous lequel la coureuse a couru
 * (Q462104 : étapes 8 et 9 de 2025 dans notre relevé). */
const NOM_DE_COURSE = { Q462104: 'Pauline Ferrand-Prévot' };

const LIBELLES = {
  vainqueur: 'Vainqueure', deuxieme: '2e du classement général', troisieme: '3e du classement général',
  montagne: 'Meilleure grimpeuse', points: 'Classement par points', jeune: 'Meilleure jeune',
};

const nomFiche = (nom) => MEME_COUREUSE[nom] || nom;
const idDe = (nom) => foldName(nomFiche(nom)).replace(/ /g, '-');

/** « Marianne Vos (NED) » → { nom, pays, id } ; null sans nom. */
function coureuse(brut) {
  const m = /^(.*?)(?:\s*\(([A-Z]{3})\))?$/.exec(String(brut || '').trim());
  return m && m[1] ? { nom: m[1], pays: m[2] || null, id: idDe(m[1]) } : null;
}

const lire = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

/**
 * { editions: [{ annee, debut, fin, distance_km, source, wikidata, palmares:
 * [{ cle, libelle, nom, id }], etapes: [{ numero, date, depart, arrivee,
 * distance_km, vainqueure }] }], coureuses: [{ id, nom, autres?, victoires,
 * tours, etapes: [[annee, numero]], palmares: [[annee, cle]] }] }, ou null
 * sans édition.
 */
function construire(towns, doc) {
  const editions = [];
  const par = new Map();
  const fiche = (nom) => {
    const id = idDe(nom);
    if (!par.has(id)) par.set(id, { id, nom: nomFiche(nom), autres: new Set(), etapes: [], palmares: [] });
    if (nom !== nomFiche(nom)) par.get(id).autres.add(nom);
    return par.get(id);
  };
  for (const cle of Object.keys((towns && towns.editions) || {}).sort()) {
    const e = towns.editions[cle];
    if (e.category !== 'femmes') continue;
    const annee = Number(cle.slice(0, 4));
    const etapes = (e.stages || []).map((s) => {
      const v = coureuse(s.winner);
      if (v) fiche(v.nom).etapes.push([annee, s.number]);
      const lieu = (p) => (p && p.label ? LIEUX_FR[p.label] || p.label : null);
      return { numero: s.number, date: s.date || null, depart: lieu(s.start), arrivee: lieu(s.finish), distance_km: s.distanceKm ?? null, vainqueure: v };
    });
    const p = palmaresEdition(annee, doc || {});
    const palmares = (p ? p.lignes : []).filter((l) => l.coureur).map((l) => {
      const connu = NOM_DE_COURSE[l.coureur.qid] || l.coureur.nom;
      // La graphie des étapes de la même édition d'abord : un seul nom par
      // édition (relecture adverse, 2026).
      const memeAnnee = etapes.find((s) => s.vainqueure && s.vainqueure.id === idDe(connu));
      const nom = memeAnnee ? memeAnnee.vainqueure.nom : connu;
      fiche(nom).palmares.push([annee, l.cle]);
      return { cle: l.cle, libelle: LIBELLES[l.cle], nom, id: idDe(nom) };
    });
    const dates = etapes.map((s) => s.date).filter(Boolean).sort();
    const kms = etapes.map((s) => s.distance_km);
    editions.push({
      annee, debut: dates[0] || null, fin: dates[dates.length - 1] || null,
      distance_km: kms.length && kms.every((k) => typeof k === 'number') ? Math.round(kms.reduce((a, b) => a + b, 0) * 10) / 10 : null,
      source: `https://en.wikipedia.org/wiki/${annee}_Tour_de_France_Femmes`, wikidata: p ? p.source : null, palmares, etapes,
    });
  }
  if (!editions.length) return null;
  const coureuses = [...par.values()].map((c) => ({
    id: c.id, nom: c.nom, ...(c.autres.size ? { autres: [...c.autres] } : {}),
    victoires: c.etapes.length, tours: c.palmares.filter(([, k]) => k === 'vainqueur').length, etapes: c.etapes, palmares: c.palmares,
  })).sort((a, b) => b.tours - a.tours || b.victoires - a.victoires || a.nom.localeCompare(b.nom, 'fr'));
  return { libelles: LIBELLES, editions: editions.sort((a, b) => b.annee - a.annee), coureuses };
}

let cache;
function femmes() {
  if (cache === undefined) cache = construire(lire(TOWNS), lire(FILE));
  return cache;
}

module.exports = { FILE, MEME_COUREUSE, NOM_DE_COURSE, coureuse, construire, femmes, _resetCache: () => { cache = undefined; } };
