'use strict';
// Les quatre outils en lecture seule sur l'histoire du Tour transcrite
// (issue #687), partagés par le serveur MCP (scripts/mcp-server.js) et par
// l'agent « Interroger le Tour » (pipeline/demanderTour.js, story 52.1) :
// ni écriture, ni réseau, ni clé.

const ep = require('./editionPages');

const SOURCE = 'ÉtapeForge, itinéraires transcrits village par village depuis les profils officiels publiés '
  + '(pipeline/data/stage_itineraries.json, https://github.com/Opaland/Tdf-generator) ; seules les éditions '
  + 'transcrites sont couvertes.';
const MAX_RESULTATS = 20;
/** Passages rendus au plus par lieu ou par col (relecture adverse : « Pau »
 * pesait 47 ko) ; au-delà, `passages_tronques`. */
const MAX_PASSAGES = 60;

/** Entrée refusée : son message peut être rendu à l'appelant. */
class ErreurEntree extends Error {
  get entree() { return true; }
}

/** Chaîne non vide de 2 à 100 caractères, sans caractère de contrôle. */
function texte(args, cle) {
  const v = args[cle];
  // eslint-disable-next-line no-control-regex
  if (typeof v !== 'string' || v.trim().length < 2 || v.length > 100 || /[\u0000-\u001f]/.test(v)) {
    throw new ErreurEntree(`« ${cle} » : texte de 2 à 100 caractères attendu`);
  }
  return v.trim();
}

function annee(args, cle, facultatif = false) {
  const v = args[cle];
  if (v == null && facultatif) return null;
  if (!Number.isInteger(v) || v < 1903 || v > 2100) throw new ErreurEntree(`« ${cle} » : année entière de 1903 à 2100 attendue`);
  return v;
}

/** Passages plafonnés, le total toujours donné. */
function plafond(passages) {
  return { passages_total: passages.length, passages: passages.slice(0, MAX_PASSAGES), passages_tronques: passages.length > MAX_PASSAGES };
}

/** Arguments limités aux propriétés déclarées (additionalProperties). */
function controlerArguments(outil, args) {
  for (const k of Object.keys(args)) {
    if (!Object.prototype.hasOwnProperty.call(outil.inputSchema.properties, k)) throw new ErreurEntree(`argument inconnu : « ${k.slice(0, 30)} »`);
  }
}

const fold = (s) => ep.foldName(s).replace(/(^| )st(?= |$)/g, '$1saint').replace(/(^| )ste(?= |$)/g, '$1sainte');

/** Correspondance de nom : mots entiers (« galibier » trouve « Col du
 * Galibier », « pau » ne trouve pas « Paulhac »), nom identique d'abord. */
function rang(nom, q) {
  const n = fold(nom);
  const f = fold(q);
  const i = ` ${n} `.indexOf(` ${f} `);
  if (!f || i < 0) return null;
  return n === f ? 0 : i === 0 ? 1 : 2;
}

const OUTILS = [
  {
    name: 'chercher_commune',
    description: 'Passages du Tour de France dans un lieu (commune, lieu-dit, col) des éditions transcrites : édition, étape (départ → arrivée), km de passage. Une absence ne prouve pas que le Tour n\'y est jamais passé.',
    inputSchema: { type: 'object', properties: { nom: { type: 'string', description: 'Nom du lieu, ex. « Bressuire »' } }, required: ['nom'], additionalProperties: false },
    run(args) {
      const q = texte(args, 'nom');
      const idx = ep.passagesIndex();
      const trouves = idx.places.map((p) => ({ p, r: rang(p[0], q) })).filter((x) => x.r != null)
        .sort((a, b) => a.r - b.r || b.p[4].length - a.p[4].length);
      return {
        recherche: q,
        lieux_trouves: trouves.length,
        lieux: trouves.slice(0, MAX_RESULTATS).map(({ p }) => ({
          nom: p[0], nature: p[3], lat: p[1], lon: p[2],
          ...plafond([...p[4]].sort((a, b) => a[0] - b[0]).map(([y, k, km, imprime]) => ({
            edition: y, etape: k, etape_de: idx.stage_names[`${y}/${k}`] || null, km, km_imprime_sur_le_profil: !!imprime,
          }))),
        })),
        tronque: trouves.length > MAX_RESULTATS,
        editions_transcrites: idx.years,
      };
    },
  },
  {
    name: 'etapes_edition',
    description: 'Étapes transcrites d\'une édition du Tour : départ, arrivée, distance du profil, contrôle de la reconstitution. null si l\'édition n\'est pas transcrite.',
    inputSchema: { type: 'object', properties: { annee: { type: 'integer', description: 'Année de l\'édition, ex. 1978' } }, required: ['annee'], additionalProperties: false },
    run(args) {
      const y = annee(args, 'annee');
      const page = ep.editionPage(y);
      if (!page) return { annee: y, transcrite: false, editions_transcrites: ep.editionIndex().map((e) => e.year) };
      return {
        annee: y, transcrite: true,
        etapes: page.stages.map((s) => ({
          etape: s.key, depart: s.depart, arrivee: s.arrivee, distance_km: s.distance_km,
          points_transcrits: s.points.length, source_du_profil: s.source_url || null,
          ecart_reconstitution_pct: s.check ? s.check.delta_pct : null,
        })),
      };
    },
  },
  {
    name: 'passages_col',
    description: 'Passages d\'un col ou d\'une côte dans les éditions transcrites : édition, étape, km, altitude et catégorie imprimées sur le profil ; `arrivees_d_etape` : étapes qui s\'achèvent en ce lieu, comptées à part ; `arrivee_d_etape` sur un passage : l\'étape s\'achève aussi à ce col. Filtre facultatif par années.',
    inputSchema: {
      type: 'object',
      properties: {
        nom: { type: 'string', description: 'Nom du col, ex. « Galibier »' },
        de: { type: 'integer', description: 'Première année (facultatif)' },
        a: { type: 'integer', description: 'Dernière année (facultatif)' },
      },
      required: ['nom'], additionalProperties: false,
    },
    run(args) {
      const q = texte(args, 'nom');
      const de = annee(args, 'de', true);
      const a = annee(args, 'a', true);
      if (de != null && a != null && de > a) throw new ErreurEntree('« de » doit précéder « a »');
      const idx = ep.colsIndex();
      // Une fiche réunie se trouve aussi par ses autres libellés (issue #921).
      const rangs = (c) => [c.name, ...(c.autres_noms || [])].map((n) => rang(n, q)).filter((r) => r != null);
      const trouves = idx.cols.map((c) => ({ c, r: rangs(c).length ? Math.min(...rangs(c)) : null })).filter((x) => x.r != null)
        .sort((x, y) => x.r - y.r || y.c.passages.length - x.c.passages.length);
      return {
        recherche: q, de, a,
        cols_trouves: trouves.length,
        cols: trouves.slice(0, MAX_RESULTATS).map(({ c }) => ({
          id: c.id, nom: c.name, autres_noms: c.autres_noms || [], nature: c.kind, lat: c.lat ?? null, lon: c.lon ?? null,
          ...plafond(c.passages.filter((p) => (de == null || p.year >= de) && (a == null || p.year <= a)).map((p) => ({
            edition: p.year, etape: p.stage, km: p.km, km_imprime_sur_le_profil: p.km_printed,
            altitude_imprimee_m: p.altitude_m, categorie_imprimee: p.category,
            ...(p.arrivee ? { arrivee_d_etape: true } : {}),
          }))),
          // Arrivées d'étape en ce lieu, à part des passages (issue #919).
          arrivees_d_etape: (c.arrivees || []).filter((p) => (de == null || p.year >= de) && (a == null || p.year <= a))
            .map((p) => ({ edition: p.year, etape: p.stage, altitude_imprimee_m: p.altitude_m, categorie_imprimee: p.category })),
        })),
        tronque: trouves.length > MAX_RESULTATS,
        editions_transcrites: idx.years,
      };
    },
  },
  {
    name: 'fiche_etape',
    description: 'Fiche d\'une étape transcrite : chaque point de passage dans l\'ordre (lieu, km, nature, altitude imprimée), source du profil et contrôle de la reconstitution.',
    inputSchema: {
      type: 'object',
      properties: {
        annee: { type: 'integer', description: 'Année, ex. 1978' },
        etape: { type: 'string', description: 'Étape telle qu\'au programme : « 0 » (prologue), « 10 », « 1a »…' },
      },
      required: ['annee', 'etape'], additionalProperties: false,
    },
    run(args) {
      const y = annee(args, 'annee');
      const k = args.etape;
      if (typeof k !== 'string' || !/^\d{1,2}[a-d]?$/.test(k)) throw new ErreurEntree('« etape » : numéro d\'étape attendu (« 10 », « 1a »)');
      const page = ep.editionPage(y);
      const s = page && page.stages.find((x) => x.key === k);
      if (!s) return { annee: y, etape: k, transcrite: false };
      return {
        annee: y, etape: k, transcrite: true, depart: s.depart, arrivee: s.arrivee, distance_km: s.distance_km,
        source_du_profil: s.source_url || null, controle_reconstitution: s.check || null,
        points: s.points.map((p) => ({
          lieu: p.label, km: p.km, km_imprime_sur_le_profil: p.km_printed, nature: p.kind,
          altitude_m: p.altitude_m ?? null, altitude_douteuse: !!p.altitude_doubtful,
          ...(p.placed ? { lat: p.lat, lon: p.lon } : { place: false }),
        })),
      };
    },
  },
];

for (const outil of OUTILS) {
  const lire = outil.run;
  outil.run = (args) => {
    controlerArguments(outil, args);
    return lire(args);
  };
}

module.exports = { OUTILS, SOURCE, ErreurEntree };
