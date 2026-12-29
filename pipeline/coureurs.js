'use strict';
// Coureurs du palmarès et des victoires d'étape (issue #781, story 44.15).
// Périmètre étroit : un index vers les éditions, jamais une biographie —
// ni temps, ni classement complet, ni nationalité, ni date de naissance.
// Identité : l'élément Wikidata du coureur, seule clé de jointure entre
// pipeline/data/vainqueurs_etapes.json (scripts/wikidata-vainqueurs.js) et
// pipeline/data/palmares.json ; jamais le nom. Notre liste d'étapes
// (Wikipédia) ne sert qu'au recoupement, affiché.

const fs = require('fs');
const path = require('path');
const { CLASSEMENTS, QID, NOM, FILE: PALMARES } = require('./palmares');

const FILE = path.join(__dirname, 'data', 'vainqueurs_etapes.json');
const ALIAS_FILE = path.join(__dirname, 'data', 'coureurs_alias.json');
const VILLES = path.join(__dirname, 'data', 'stage_towns.json');
const DATE = /^\d{4}-\d\d-\d\d$/;
// Libellé d'étape : « étape 13 », « étape 17b », « prologue »…
const ETAPE = /^[\p{L}\d .'’-]{1,40}$/u;

const lireJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

/** Nom comparable : sans accents, casse, espaces ni ponctuation. */
const pli = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');

/** « étape 17b » → { numero: 17, cle: '17b' } ; « prologue » → { numero: 0,
 * cle: '0' } (clé d'un prologue transcrit) ; libellé non reconnu → null. */
function numeroEtape(libelle) {
  if (libelle === 'prologue') return { numero: 0, cle: '0' };
  const m = /^étape (\d{1,2})([a-c]?)$/.exec(libelle || '');
  return m ? { numero: Number(m[1]), cle: `${Number(m[1])}${m[2]}` } : null;
}

const rangEtape = (libelle) => { const n = numeroEtape(libelle); return n ? n.numero : 99; };

/**
 * @param {object} opts
 * @param {object} opts.victoires doc de vainqueurs_etapes.json
 * @param {object} [opts.palmares] doc de palmares.json
 * @param {object} [opts.editions] éditions de stage_towns.json (recoupement)
 * @param {(annee:number)=>string[]} [opts.transcrites] clés des étapes transcrites d'une année
 */
// Alias sans aucun mot du nom : surnoms et translittérations relus un à un le
// 27/12/2026. Tout autre alias de ce genre est écarté — la forme ne suffit
// pas : Wikidata portait aussi des insultes et un nom de code de dopage
// (relecture adverse), publiés avec les données même s'ils ne s'affichent pas.
const ALIAS_RELUS = new Set([
  'Le Cannibale', 'L’Ogre de Tervuren', 'Pogi', 'Spartacus', 'Froomey', 'The Eagle of Toledo', 'Éternel second', "L'éternel second", 'Poupou',
  'Lo Squalo', 'AleJet', 'Tommeke', 'Luisle', 'Oscarito', 'El Pistolero', 'El Purito', 'Wiggo', 'El Tarangu', 'El Bisonte de La Pesa',
  'Juanma', 'Samu', 'Il Piccolo Principe',
  'Djamolidin Abdoesjaparov', 'Ferdinand Kuebler', 'Yan Ulrich', 'Aleksandr Vinokurov', 'Alexander Winokurow', 'Dmitri Konychev', 'Odiel Defraeye',
  'Biniyam Ghirmay', 'Jon Insausti', 'Jon Izaguirre Insausti', 'Piotre Ugryumov', 'Pyotr Ugryumov', 'Serguei Gonchar', 'Serhij Hončar',
  'Adolphus Braeckveldt', 'Eric Mächler', 'Ievgueni Berzine', 'Joseph Jacob', 'Jos De Schoenmaecker', 'Jozef De Schoenmaecker', 'Vyacheslav Vladimirovich Yekimov',
].map(pli));
// Contiennent un mot du nom mais désignent une affaire ou une moquerie.
const ALIAS_ECARTES = new Set(['Affaire Rumsas', 'Andy Torticollis'].map(pli));
const mots = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z]+/).filter((m) => m.length > 2);

/** Alias gardés pour la recherche (issue #970) : en forme de nom — lettres,
 * espaces, apostrophes, tirets, points d'initiale —, 40 caractères et 5 mots
 * au plus, sans point final ; différents du nom et entre eux une fois pliés ;
 * 6 au plus, triés. Un alias Wikidata peut être une phrase ou un vandalisme
 * (lu le 27/12/2026 : « Den bedst medicinere cykelrytter ved Tour de France
 * i 1996. ») : il n'est jamais affiché. Il doit partager un mot du nom, ou
 * figurer dans ALIAS_RELUS. */
function aliasGardes(bruts, nom) {
  const vus = new Set([pli(nom)]);
  const duNom = mots(nom);
  const out = [];
  for (const brut of [...new Set((Array.isArray(bruts) ? bruts : []).filter((a) => typeof a === 'string').map((a) => a.trim().replace(/\s+/g, ' ')))].sort((a, b) => a.localeCompare(b, 'fr'))) {
    if (brut.length < 3 || brut.length > 40 || brut.split(' ').length > 5) continue;
    if (!/^\p{L}[\p{L}\p{M} .'’-]*[\p{L}\p{M}]$/u.test(brut)) continue;
    const p = pli(brut);
    if (vus.has(p) || ALIAS_ECARTES.has(p)) continue;
    if (!ALIAS_RELUS.has(p) && !mots(brut).some((m) => duNom.includes(m))) continue;
    vus.add(p);
    out.push(brut);
  }
  return out.slice(0, 6);
}

function construire({ victoires, palmares = null, editions = null, transcrites = () => [], alias = null }) {
  if (!victoires || !victoires.coureurs) return null;
  const par = new Map();
  const fiche = (qid, nom) => {
    if (!QID.test(qid || '') || !NOM.test(nom || '')) return null;
    if (!par.has(qid)) par.set(qid, { id: qid, nom, etapes: [], palmares: {} });
    return par.get(qid);
  };
  const cles = new Map();
  const transcrite = (annee, cle) => {
    if (!cles.has(annee)) cles.set(annee, new Set(transcrites(annee)));
    return cles.get(annee).has(cle);
  };
  // Années dont au moins une étape est transcrite : la page de l'édition existe.
  const editionTranscrite = (annee) => { transcrite(annee, ''); return cles.get(annee).size > 0; };

  // 1967 et 1968 (#1166) : Wikidata dit « prologue » et « étape 1 » là où
  // notre liste d'étapes a deux demi-étapes numérotées 1 (1a, puis 1b).
  const prologues = new Set(Object.values(victoires.coureurs).flatMap((c) => (Array.isArray(c && c.victoires) ? c.victoires : [])
    .filter((v) => Array.isArray(v) && v[1] === 'prologue').map((v) => v[0])));
  const demi = (annee, etape) => {
    const liste = (editions && editions[String(annee)] && editions[String(annee)].stages) || [];
    const uns = liste.filter((s) => s.number === 1);
    if (uns.length !== 2 || !prologues.has(annee) || liste.some((s) => s.number === 0)) return null;
    if (etape === 'prologue') return { numero: 1, cle: '1a', stage: uns[0] };
    return etape === 'étape 1' ? { numero: 1, cle: '1b', stage: uns[1] } : null;
  };

  let concordantes = 0;
  const ecarts = [];
  for (const [qid, c] of Object.entries(victoires.coureurs)) {
    const f = fiche(qid, c && c.nom);
    if (!f) continue;
    for (const v of Array.isArray(c.victoires) ? c.victoires : []) {
      const [annee, etape] = Array.isArray(v) ? v : [];
      if (!Number.isInteger(annee) || annee < 1903 || annee > 2100 || !ETAPE.test(etape || '')) continue;
      const d = demi(annee, etape);
      const n = d || numeroEtape(etape);
      const e = { annee, etape };
      if (n && transcrite(annee, n.cle)) e.cle = n.cle;
      f.etapes.push(e);
      // Recoupement : le vainqueur que notre liste d'étapes (Wikipédia)
      // donne à l'étape du même numéro — plusieurs pour des demi-étapes.
      const ed = editions && editions[String(annee)];
      if (!ed || !n) { ecarts.push({ annee, etape, id: qid, wikidata: c.nom, nous: null }); continue; }
      const noms = (d ? [d.stage] : ed.stages.filter((s) => s.number === n.numero)).map((s) => String(s.winner || ''));
      if (noms.some((x) => pli(x).includes(pli(c.nom)))) concordantes++;
      else ecarts.push({ annee, etape, id: qid, wikidata: c.nom, nous: noms.length ? noms.join(' ; ') : null });
    }
  }

  const libelles = Object.fromEntries(CLASSEMENTS.map(([cle, , libelle]) => [cle, libelle]));
  for (const [y, e] of Object.entries((palmares && palmares.editions) || {})) {
    const annee = Number(y);
    if (!Number.isInteger(annee)) continue;
    for (const cle of Object.keys(libelles)) {
      const x = e && e[cle];
      if (!x || x.vacant === true) continue;
      const f = fiche(x.qid, x.nom);
      if (f) (f.palmares[cle] || (f.palmares[cle] = [])).push(annee);
    }
  }

  // Filtre repassé à la lecture : le fichier versionné n'est pas cru sur parole.
  const tousAlias = (alias && alias.alias && typeof alias.alias === 'object') ? alias.alias : {};
  const autres = (qid, nom) => (Object.prototype.hasOwnProperty.call(tousAlias, qid) ? aliasGardes(tousAlias[qid], nom) : []);
  const coureurs = [...par.values()].filter((f) => f.etapes.length || Object.keys(f.palmares).length).map((f) => {
    const lignes = CLASSEMENTS.filter(([cle]) => f.palmares[cle]).map(([cle, , libelle]) => ({ cle, libelle, annees: f.palmares[cle].sort((a, b) => a - b) }));
    const annees = [...f.etapes.map((e) => e.annee), ...lignes.flatMap((l) => l.annees)];
    return {
      id: f.id, nom: f.nom,
      // Autres noms, pour la recherche seulement (issue #970).
      ...(autres(f.id, f.nom).length ? { autres: autres(f.id, f.nom) } : {}),
      victoires: f.etapes.length,
      tours: (f.palmares.vainqueur || []).length,
      premiere: Math.min(...annees), derniere: Math.max(...annees),
      palmares: lignes,
      // Prologue avant l'étape 1 de son année (issue #966) ; libellé non
      // reconnu : après les étapes numérotées.
      etapes: f.etapes.sort((a, b) => a.annee - b.annee || rangEtape(a.etape) - rangEtape(b.etape) || a.etape.localeCompare(b.etape, 'fr', { numeric: true })),
    };
  }).sort((a, b) => b.victoires - a.victoires || b.tours - a.tours || a.nom.localeCompare(b.nom, 'fr'));

  const total = coureurs.reduce((n, c) => n + c.victoires, 0);
  const annees = new Set(coureurs.flatMap((c) => [...c.etapes.map((e) => e.annee), ...c.palmares.flatMap((l) => l.annees)]));
  return {
    source: { url: 'https://www.wikidata.org/', licence: 'CC0', lu: DATE.test(victoires.generatedAt || '') ? victoires.generatedAt : null },
    compte: {
      coureurs: coureurs.length,
      vainqueurs_etape: coureurs.filter((c) => c.victoires).length,
      sans_victoire: coureurs.filter((c) => !c.victoires).length,
      victoires: total,
      dechues: Number(victoires.dechues) || 0,
      sans_nom: Number(victoires.sans_nom) || 0,
    },
    // Éditions qui ont leur page (edition.html) : une année s'y lie.
    transcrites: [...annees].filter(editionTranscrite).sort((a, b) => a - b),
    recoupement: { concordantes, ecarts: ecarts.sort((a, b) => a.annee - b.annee || a.etape.localeCompare(b.etape, 'fr', { numeric: true })) },
    coureurs,
  };
}

let cache = null;
/** Vue complète, calculée une fois ; null sans fichier de victoires. */
function coureurs() {
  if (cache) return cache.vue;
  const victoires = lireJson(FILE);
  const villes = lireJson(VILLES);
  let transcrites = () => [];
  try { transcrites = require('./recits').curatedKeys; } catch { /* pas d'itinéraires */ }
  const vue = construire({ victoires, palmares: lireJson(PALMARES), editions: villes && villes.editions, transcrites, alias: lireJson(ALIAS_FILE) });
  cache = { vue };
  return vue;
}

module.exports = { FILE, ALIAS_FILE, coureurs, construire, aliasGardes, numeroEtape, pli, _resetCache: () => { cache = null; } };
