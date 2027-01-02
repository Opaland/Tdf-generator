'use strict';
// Données ouvertes téléchargeables (story 44.11, issue #775) : CSV et
// GeoJSON tirés des mêmes sources que le site, chacun avec sa licence, sa
// source et sa date (manifeste telecharger.json, section « Télécharger » de
// la page Méthode).
//
// Décision du 26/12/2026 : rien de ce qui est transcrit du Dico du Tour
// n'est redistribué en masse (NOTICE.md) — ni passages, ni cols, ni tracés
// d'édition, ni les colonnes cols et côtes des chiffres. ORIGINES_EXCLUES
// nomme ces sources ; un test refuse qu'un fichier en dépende.

const fs = require('fs');
const path = require('path');
const { nomLieu } = require('./affichage');
const { villesEtapes } = require('./villesEtapes');
const { victoiresPays } = require('./victoiresPays');
const { vainqueurEtape } = require('./editionPages');
// `etape_cle`, commune aux deux fichiers d'étapes (issue #1125).
const { clesEtapes, cleSite } = require('./vainqueursFiches');

const DATA = path.join(__dirname, 'data');
const lire = (nom) => JSON.parse(fs.readFileSync(path.join(DATA, nom), 'utf8'));

/** Fichiers de pipeline/data jamais redistribués ici. */
const ORIGINES_EXCLUES = ['stage_itineraries.json', 'cols_alias.json', 'communes_traversees.json'];

const WIKIPEDIA = 'CC BY-SA 4.0 (Wikipédia) ; coordonnées : IGN, Licence Ouverte 2.0, et © OpenStreetMap contributors, ODbL';
const WIKIDATA = 'CC0 (Wikidata)';
// Textes des licences et pages des sources, en liens dans « Télécharger »
// (issue #965 : une licence nommée sans lien vers son texte).
const LIENS_WIKIPEDIA = [
  { texte: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/deed.fr' },
  { texte: 'Licence Ouverte 2.0', url: 'https://www.data.gouv.fr/pages/legal/licences/etalab-2-0' },
  { texte: 'ODbL', url: 'https://opendatacommons.org/licenses/odbl/' },
  { texte: '© OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' },
  { texte: 'Wikipédia en anglais', url: 'https://en.wikipedia.org/wiki/Tour_de_France' },
];
const LIENS_WIKIDATA = [
  { texte: 'CC0', url: 'https://creativecommons.org/publicdomain/zero/1.0/deed.fr' },
  { texte: 'Wikidata', url: 'https://www.wikidata.org/' },
];
const SOURCE_ETAPES = 'Articles « année Tour de France » de la Wikipédia anglaise ; coordonnées : IGN/Géoplateforme et Nominatim (OpenStreetMap)';

/** Un champ CSV. Un texte qui commencerait une formule dans un tableur
 * (`=`, `+`, `-`, `@`, tabulation) est précédé d'une apostrophe ; un nombre
 * reste un nombre. */
function champ(v) {
  if (v == null) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csv(colonnes, lignes) {
  return [colonnes.join(','), ...lignes.map((l) => l.map(champ).join(','))].join('\n') + '\n';
}

/** Une position corrigée à la main d'après un profil (sa `note` le dit) :
 * ses coordonnées ne sortent pas (relecture adverse : Auphelle pour « Lac de
 * Vassivière », 1990 et 1995 ; terminal de Coquelles, 1994). Andorre (1964,
 * 1993) reste publiée : sa note fonde la position sur Wikipédia et Wikidata,
 * et ne fait que constater qu'un itinéraire donne le même point. De même
 * les arrivées 1947, 1948, 1949 et 1950 au Parc des Princes : l'itinéraire nomme le stade, le point
 * est celui d'OpenStreetMap, déjà publié pour les éditions suivantes. Même
 * cas pour l'arrivée 1948 au Stadium de Toulouse : la page de l'itinéraire le
 * cite, le point est celui d'OpenStreetMap. Même cas pour les arrivées 1947
 * au Croisé-Laroche et au parc de Lescure, et l’arrivée 1949 au stade Lescure. */
const NOTE_PROFIL = /dico|profil/i;
const retenue = (p) => !!(p && p.note && NOTE_PROFIL.test(p.note));

/** Les éditions, positions retenues sans coordonnées. */
function sansProfils(editions) {
  const lieu = (p) => (retenue(p) ? { ...p, lat: null, lon: null, confidence: 'non publiee' } : p);
  return Object.fromEntries(Object.entries(editions).map(([cle, e]) =>
    [cle, { ...e, stages: e.stages.map((s) => ({ ...s, start: lieu(s.start), finish: lieu(s.finish) })) }]));
}

/** Position que sa note dit hypothèse (champ `hypothese` de
 * stage_towns_overrides.json, jamais une lecture du texte de la note) :
 * confiance « hypothese » (#1204). Occurrence avant libellé, comme
 * applyOverrides ; une position « douteux » le reste. */
function marquerHypotheses(editions, { towns = {}, occurrences = {} }) {
  const lieu = (p, cle) => (p && p.confidence !== 'douteux' && (occurrences[cle] || towns[p.label])?.hypothese ? { ...p, confidence: 'hypothese' } : p);
  return Object.fromEntries(Object.entries(editions).map(([cle, e]) => [cle, { ...e, stages: e.stages.map((s) => ({
    ...s, start: lieu(s.start, `${cle}/${s.number}/start`), finish: lieu(s.finish, `${cle}/${s.number}/finish`),
  })) }]));
}

/** Coordonnées d'un lieu ; une position « douteux » n'est jamais publiée. */
function position(p) {
  const ok = p && p.confidence !== 'douteux' && typeof p.lat === 'number' && typeof p.lon === 'number';
  return [p ? nomLieu(p.label) : null, ok ? p.lat : null, ok ? p.lon : null, p ? p.confidence || null : null];
}

/** « année/numéro d'étape » → nom du coureur dont Wikidata déclare la
 * victoire retirée (éditions masculines ; aucune demi-étape n'est concernée,
 * un test le vérifie). */
function victoiresRetirees(vp) {
  return new Map(((vp && vp.exclues) || [])
    .filter((x) => x && x.motif === 'dechue' && x.coureur && typeof x.coureur.nom === 'string' && x.coureur.nom)
    .map((x) => [`${x.annee}/${String(x.etape) === 'prologue' ? '0' : String(x.etape).replace(/^étape\s+/, '')}`, x.coureur.nom]));
}

/** Clés du Tour masculin, « année/clé », d'après stage_towns.json. */
function clesHommes(editions) {
  return new Set(Object.entries(editions).filter(([, e]) => e.category === 'hommes')
    .flatMap(([cle, e]) => clesEtapes(e.stages).map((k) => `${cle.slice(0, 4)}/${k}`)));
}

function etapes(towns, retirees = new Map()) {
  // `ordre` : rang de l'étape dans l'édition ; (edition, ordre) désigne une
  // seule ligne, deux demi-étapes portant le même numéro.
  // `victoire_retiree` (issue #965) : 1 quand Wikidata déclare une victoire
  // retirée sur l'étape et que la cellule nomme le coureur déchu ou aucun
  // vainqueur — la règle de la page d'édition (vainqueurEtape) ; la cellule
  // de Wikipédia reste telle quelle.
  const colonnes = ['edition', 'ordre', 'annee', 'categorie', 'etape', 'prologue', 'date', 'distance_km',
    'depart', 'depart_lat', 'depart_lon', 'depart_confiance', 'arrivee', 'arrivee_lat', 'arrivee_lon', 'arrivee_confiance', 'vainqueur', 'victoire_retiree', 'etape_cle'];
  const lignes = [];
  for (const cle of Object.keys(towns.editions).sort()) {
    const e = towns.editions[cle];
    const cles = clesEtapes(e.stages);
    for (const [i, s] of e.stages.entries()) {
      const dechu = e.category === 'hommes' ? retirees.get(`${cle.slice(0, 4)}/${s.number}`) || null : null;
      const v = vainqueurEtape(s.winner, dechu);
      lignes.push([cle, i + 1, Number(cle.slice(0, 4)), e.category, s.number, s.prologue ? 1 : 0, s.date, s.distanceKm,
        ...position(s.start), ...position(s.finish), s.winner, v && v.retiree ? 1 : 0, cles[i]]);
    }
  }
  return { colonnes, lignes };
}

function villes(v) {
  const colonnes = ['id', 'nom', 'departement', 'lat', 'lon', 'homonyme_ambigu', 'departs', 'arrivees', 'accueils', 'accueils_femmes', 'premiere', 'derniere'];
  return { colonnes, lignes: v.villes.map((x) => [x.id, x.nom, x.dep, x.lat, x.lon, x.ambigu ? 1 : 0, x.departs, x.arrivees, x.accueils, x.accueils_femmes, x.premiere, x.derniere]) };
}

function chiffres(c) {
  const colonnes = ['annee', 'wikidata', 'distance_km', 'partants', 'arrivants', 'grand_depart', 'grand_depart_pays'];
  const lignes = Object.keys(c.editions).sort().map((y) => {
    const e = c.editions[y];
    const g = e.grand_depart || {};
    return [Number(y), e.qid, e.distance_km, e.partants, e.arrivants, g.nom, g.pays_nom];
  });
  return { colonnes, lignes };
}

const PLACES = ['vainqueur', 'deuxieme', 'troisieme', 'montagne', 'points', 'jeune'];
function palmares(p) {
  const colonnes = ['annee', 'wikidata', ...PLACES.flatMap((k) => [k, `${k}_wikidata`])];
  const lignes = Object.keys(p.editions).sort().map((y) => {
    const e = p.editions[y];
    // Place vacante (déclassement) : « vacant », jamais le suivant.
    return [Number(y), e.qid, ...PLACES.flatMap((k) => (e[k] && e[k].vacant ? ['vacant', null] : [e[k] ? e[k].nom : null, e[k] ? e[k].qid : null]))];
  });
  return { colonnes, lignes };
}

function victoires(v) {
  const colonnes = ['pays', 'wikidata', 'total', ...v.decennies.map((d) => `annees_${d}`)];
  return { colonnes, lignes: v.pays.map((p) => [p.nom, p.qid, p.total, ...v.decennies.map((d) => p.decennies[d] || 0)]) };
}

/** Une ligne par victoire d'étape (issue #969), triée par année, puis par
 * étape (prologue d'abord), puis par nom. `etape` : le numéro et sa lettre
 * de demi-étape (« 8b »), 0 pour un prologue, vide pour un libellé que
 * Wikidata écrit autrement. */
function vainqueursEtapes(doc, cles = new Set()) {
  const colonnes = ['annee', 'etape', 'prologue', 'coureur', 'wikidata', 'etape_cle'];
  const lignes = [];
  for (const [qid, c] of Object.entries((doc && doc.coureurs) || {})) {
    if (!c || typeof c.nom !== 'string' || !Array.isArray(c.victoires)) continue;
    for (const v of c.victoires) {
      if (!Array.isArray(v) || !Number.isInteger(v[0]) || typeof v[1] !== 'string') continue;
      const m = /^étape (\d{1,2})([a-c]?)$/.exec(v[1]);
      const prologue = v[1] === 'prologue';
      lignes.push({ rang: prologue ? 0 : m ? Number(m[1]) : 99, l: [v[0], prologue ? '0' : m ? `${Number(m[1])}${m[2]}` : null, prologue ? 1 : 0, c.nom, qid] });
    }
  }
  lignes.sort((a, b) => a.l[0] - b.l[0] || a.rang - b.rang || String(a.l[1]).localeCompare(String(b.l[1])) || a.l[3].localeCompare(b.l[3], 'fr') || a.l[4].localeCompare(b.l[4]));
  // `etape_cle` : la clé de etapes.csv. En 1967 et 1968, le prologue et
  // l'étape 1 de Wikidata sont les étapes 1a et 1b de Wikipédia.
  const prologues = new Set(lignes.filter((x) => x.l[2]).map((x) => x.l[0]));
  const cleDe = ([annee, etape]) => (etape == null ? null : cleSite(etape, prologues.has(annee), (c) => cles.has(`${annee}/${c}`)));
  return { colonnes, lignes: lignes.map((x) => [...x.l, cleDe(x.l)]) };
}

/**
 * Les fichiers à publier : { nom, type, contenu, lignes, colonnes, licence,
 * source, date, origines }. `origines` : fichiers de pipeline/data dont le
 * contenu est tiré.
 */
function fichiers() {
  const brut = lire('stage_towns.json');
  const towns = { ...brut, editions: sansProfils(marquerHypotheses(brut.editions, lire('stage_towns_overrides.json'))) };
  // Appel avec ses sources : sans cela villesEtapes() lit aussi la liste des
  // années transcrites (stage_itineraries.json), inutile ici.
  const v = villesEtapes({ editions: towns.editions, wiki: lire('villes_wikipedia.json') });
  const out = [];
  const pousser = (nom, t, meta) => out.push({ nom, type: 'text/csv; charset=utf-8', contenu: csv(t.colonnes, t.lignes), lignes: t.lignes.length, colonnes: t.colonnes, ...meta });

  const retirees = victoiresRetirees(lire('victoires_pays.json'));
  pousser('etapes.csv', etapes(towns, retirees), {
    titre: 'Étapes du Tour de France et du Tour Femmes depuis 1903 : date, distance, départ, arrivée, vainqueur',
    note: 'Une ligne par étape ou demi-étape ; (edition, ordre) désigne une seule ligne. La date est celle du relevé des étapes et des positions ; les vainqueurs viennent d’une relecture ultérieure des mêmes articles. Coordonnées laissées vides quand la position est jugée douteuse, ou corrigée d’après un profil non redistribué (confiance « non publiee »). Confiance « hypothese » : la position est un choix qu’aucune source ne confirme (lieu exact d’arrivée ou de départ) ; les coordonnées sont publiées. etape_cle : clé de jointure avec vainqueurs-etapes.csv (avec annee, categorie « hommes ») : 0 pour un prologue, 12a et 12b pour des demi-étapes. vainqueur : la cellule de l’article, telle quelle ; victoire_retiree vaut 1 quand Wikidata déclare une victoire retirée sur cette étape (déclassement) et que la cellule nomme le coureur déchu ou aucun vainqueur ; 0 quand elle nomme déjà le coureur reclassé.',
    licence: `${WIKIPEDIA} ; victoire_retiree : ${WIKIDATA}`, source: `${SOURCE_ETAPES} ; victoire_retiree : Wikidata`, date: towns.generatedAt,
    liens: [...LIENS_WIKIPEDIA, ...LIENS_WIKIDATA],
    origines: ['stage_towns.json', 'stage_towns_overrides.json', 'victoires_pays.json'],
  });
  if (v) {
    const tv = villes(v);
    const meta = {
      licence: WIKIPEDIA, source: `${SOURCE_ETAPES} ; étapes regroupées par ville par ÉtapeForge ; département absent du relevé : contours IGN ADMIN EXPRESS (Licence Ouverte 2.0)`, date: towns.generatedAt, liens: LIENS_WIKIPEDIA,
      note: `departs, arrivees et accueils : Tour de France masculin ; accueils : départs et arrivées, une arrivée suivie du départ de l’étape suivante au même lieu, ou le départ et l’arrivée d’un circuit, comptant une fois ; accueils_femmes : même compte pour le Tour Femmes ; premiere et derniere : les deux courses. Les ${v.exclus ? v.exclus.length : 0} lieux à la position douteuse ne sont pas comptés. homonyme_ambigu = 1 : plusieurs communes de ce nom, la plus peuplée retenue.`,
      origines: ['stage_towns.json', 'villes_wikipedia.json', 'departements_contours.json'],
    };
    pousser('villes-etapes.csv', tv, { titre: 'Villes-étapes : départs, arrivées et accueils par ville', ...meta });
    const geo = {
      type: 'FeatureCollection', licence: meta.licence, source: meta.source, date: meta.date, note: meta.note,
      features: v.villes.filter((x) => typeof x.lat === 'number' && typeof x.lon === 'number').map((x) => ({
        type: 'Feature', geometry: { type: 'Point', coordinates: [x.lon, x.lat] },
        properties: { id: x.id, nom: x.nom, departement: x.dep || null, homonyme_ambigu: !!x.ambigu, departs: x.departs, arrivees: x.arrivees, accueils: x.accueils, accueils_femmes: x.accueils_femmes, premiere: x.premiere, derniere: x.derniere },
      })),
    };
    geo.note = `${meta.note} ${v.villes.length - geo.features.length} villes sans coordonnées n’y figurent pas.`;
    out.push({ nom: 'villes-etapes.geojson', type: 'application/geo+json; charset=utf-8', contenu: JSON.stringify(geo), lignes: geo.features.length, colonnes: Object.keys(geo.features[0].properties), titre: 'Villes-étapes, en points sur une carte', ...meta, note: geo.note });
  }
  const c = lire('chiffres_wikidata.json');
  pousser('chiffres.csv', chiffres(c), { titre: 'Chaque édition masculine en chiffres : distance, partants, arrivants, Grand Départ', licence: WIKIDATA, source: 'Wikidata, query.wikidata.org', liens: LIENS_WIKIDATA, date: c.generatedAt, origines: ['chiffres_wikidata.json'] });
  const p = lire('palmares.json');
  pousser('palmares.csv', palmares(p), { titre: 'Palmarès de chaque édition masculine : podium, grimpeur, points, jeune', note: '« vacant » : place déclarée vacante dans Wikidata (déclassement).', licence: WIKIDATA, source: 'Wikidata, query.wikidata.org', liens: LIENS_WIKIDATA, date: p.generatedAt, origines: ['palmares.json'] });
  const vp = victoiresPays();
  if (vp) pousser('victoires-pays.csv', victoires(vp), { titre: 'Victoires d’étape du Tour masculin par pays et par décennie', licence: WIKIDATA, source: 'Wikidata, query.wikidata.org', liens: LIENS_WIKIDATA, date: vp.lu, origines: ['victoires_pays.json'] });
  const ve = lire('vainqueurs_etapes.json');
  pousser('vainqueurs-etapes.csv', vainqueursEtapes(ve, clesHommes(towns.editions)), {
    titre: 'Victoires d’étape du Tour masculin, coureur par coureur',
    note: `Une ligne par victoire ; une arrivée partagée donne une ligne par coureur. etape : numéro de l’étape et lettre de demi-étape, 0 pour un prologue, vide quand Wikidata la nomme autrement. etape_cle : la colonne de même nom de etapes.csv (lignes « hommes ») ; en 1967 et 1968, le prologue et l’étape 1 y sont 1a et 1b. Les ${Number(ve.dechues) || 0} victoires que Wikidata déclare retirées n’y figurent pas, ni les contre-la-montre par équipes.`,
    licence: WIKIDATA, source: 'Wikidata, query.wikidata.org', liens: LIENS_WIKIDATA, date: ve.generatedAt, origines: ['vainqueurs_etapes.json'],
  });
  return out;
}

let cache = null;
function fichiersCache() {
  if (!cache) cache = fichiers();
  return cache;
}

/** Manifeste publié (telecharger.json) : tout sauf le contenu. */
function manifeste() {
  return {
    exclus: 'Ces fichiers ne reprennent rien des itinéraires transcrits du Dico du Tour ni, pour 1947, 1948, 1949 et 1950, de memoireducyclisme.fr (lieux traversés, cols, kilomètres) ni des tracés qui en dépendent : le statut de cette compilation reste à confirmer avec sa source.',
    fichiers: fichiersCache().map((f) => ({ nom: f.nom, titre: f.titre, note: f.note || null, lignes: f.lignes, octets: Buffer.byteLength(f.contenu), colonnes: f.colonnes, liens: f.liens || [], licence: f.licence, source: f.source, date: f.date })),
  };
}

module.exports = { fichiers: fichiersCache, manifeste, champ, csv, retenue, marquerHypotheses, etapes, victoiresRetirees, vainqueursEtapes, ORIGINES_EXCLUES };
