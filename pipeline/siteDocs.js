'use strict';
// Données du site public lisibles par les assistants (issue #686) :
// `llms.txt` à la racine et `data/SCHEMA.md`, écrits par scripts/build-site.js
// depuis cette seule description. Aucune donnée nouvelle : ce module décrit
// les fichiers que le site publie déjà. test/staticSiteSocle.test.js vérifie
// que chaque fichier publié dans data/ est décrit ici, et chaque description
// suivie d'au moins un fichier (sauf les fichiers facultatifs).

const SITE = 'https://opaland.github.io/Tdf-generator/';
const DEPOT = 'https://github.com/Opaland/Tdf-generator';

/** Fichiers de data/ : motif (expression régulière du nom), rôle, champs. */
const FICHIERS = [
  {
    nom: 'itineraries.json', motif: /^itineraries\.json$/,
    role: 'Index des éditions transcrites village par village.',
    champs: '`[{ year, stages, points, placed, checked, within }]` : année, étapes transcrites, points de passage, points placés sur la carte, étapes contrôlées par routage, étapes dans la tolérance.',
  },
  {
    nom: 'itinerary-<année>.json', motif: /^itinerary-\d{4}\.json$/,
    role: 'Parcours d’une édition, village par village, transcrit des profils officiels publiés (source citée par étape).',
    champs: '`{ year, stages: [{ key, depart, arrivee, distance_km, source_url, check, points, note, placed }] }`. `distance_km` : distance imprimée sur le profil. `points[]` : `{ label, km, km_printed, kind, altitude_m, altitude_doubtful, placed, lat, lon }` — `km_printed: false` : km mesuré à l’échelle, pas imprimé ; `kind` : ville, lieu-dit, côte, col. `check` : contrôle par routage `{ routed_km, profile_km, delta_pct, tolerance_pct, coverage_pct, within, car_legs }` — écart = (km routés − km du profil) ÷ km du profil, sur la part contrôlée (`coverage_pct`).',
  },
  {
    nom: 'passages.json', motif: /^passages\.json$/,
    role: 'Index des lieux de passage du Tour (recherche « passé chez moi »).',
    champs: '`{ years, stages, stage_names: { "année/étape": "départ → arrivée" }, places: [[nom, lat, lon, type, [[année, étape, km, kmImprimé], …]], …] }` — `kmImprimé` vaut 1 si le km est imprimé sur le profil, 0 s’il est mesuré.',
  },
  {
    nom: 'cols-history.json', motif: /^cols-history\.json$/,
    role: 'Cols et côtes des éditions transcrites, avec chaque passage.',
    champs: '`{ years, first, last, no_tour, cols: [{ id, name, kind, lat, lon, passages: [{ year, stage, km, km_printed, altitude_m, category }] }] }` — `category` : catégorie imprimée sur le profil de cette édition (« HC », « 1 » à « 4 »).',
  },
  {
    nom: 'recits-<année>.json', motif: /^recits-\d{4}\.json$/,
    role: 'Récits d’étape d’une édition rédigés par Claude à partir des seuls faits transcrits, vérifiés automatiquement (chaque nombre et chaque nom propre contre les faits).',
    champs: '`{ recits: { "<étape>": { text, model, generated_at } } }` — seulement les récits dont les faits n’ont pas changé depuis la rédaction.',
  },
  {
    nom: 'recit-<id>.json', motif: /^recit-\d+\.json$/, facultatif: true,
    role: 'Récit d’une étape reconstituée (même origine et même contrôle que recits-<année>.json).',
    champs: '`{ narrative: { text, model, generated_at } }`.',
  },
  {
    nom: 'stages.json', motif: /^stages\.json$/,
    role: 'Étapes reconstituées sur le réseau routier actuel (liste).',
    champs: '`[{ id, name, date, stage_type, state, stage_order, official_distance_km, generated_distance_km, total_ascent_m, edition_id, edition_name, edition_year, … }]` — `official_distance_km` : distance officielle (Wikipédia) ; `generated_distance_km` : longueur de la reconstitution routée, qui n’est pas le parcours d’époque.',
  },
  {
    nom: 'stage-<id>.json', motif: /^stage-\d+\.json$/,
    role: 'Fiche complète d’une étape reconstituée.',
    champs: '`{ stage, edition, waypoints, track, samples, climbs, descents, kmAnalysis, fauxPlats, confidence, pain }` — `samples[]` : `{ idx, dist_m, lat, lon, ele_raw_m, ele_smooth_m }` (altitudes en mètres) ; `climbs[]` : côtes détectées sur le profil reconstitué (`category` calculée par le score longueur × pente, pas la catégorie officielle).',
  },
  {
    nom: 'climbs.json', motif: /^climbs\.json$/,
    role: 'Catalogue des côtes détectées sur les étapes reconstituées.',
    champs: '`{ colonnes, lignes, etapes, editions }` — chaque ligne est un tableau dans l’ordre de `colonnes` ; `etapes` et `editions` donnent les noms par identifiant.',
  },
  {
    nom: 'climbs-stage-<id>.json', motif: /^climbs-stage-\d+\.json$/,
    role: 'Profil kilomètre par kilomètre des côtes d’une étape reconstituée.',
    champs: '`{ "<id de côte>": [{ fromM, toM, ele0, ele1, gradient }] }` — distances en mètres depuis le pied, pente en %.',
  },
  {
    nom: 'editions.json', motif: /^editions\.json$/,
    role: 'Éditions reconstituées (liste).',
    champs: '`[{ id, year, name, category, source, stage_count, done_count, … }]`.',
  },
  {
    nom: 'edition-<id>.json', motif: /^edition-\d+\.json$/,
    role: 'Une édition reconstituée et ses étapes.',
    champs: '`{ id, year, name, source, stages: [ … ] }` — mêmes champs d’étape que stages.json.',
  },
  {
    nom: 'mapdata-<id>.json', motif: /^mapdata-\d+\.json$/,
    role: 'Carte d’une édition reconstituée : tracé, profil et côtes de chaque étape.',
    champs: '`{ edition, stages: [{ stage, waypoints, track, profile, climbs, kmAnalysis }] }`.',
  },
  {
    nom: 'sitelinks.json', motif: /^sitelinks\.json$/,
    role: 'Page HTML autonome de chaque édition reconstituée.',
    champs: '`{ "<id d’édition>": "tour-<année>-<id>.html" }`.',
  },
  {
    nom: 'status.json', motif: /^status\.json$/,
    role: 'État du site (mode statique, attributions).',
    champs: '`{ offline, static, counts, attributions }`.',
  },
];

const LICENCE = 'Code : licence MIT. Données : chacune sous sa propre licence, détaillée dans NOTICE.md '
  + `(${DEPOT}/blob/main/NOTICE.md) — parcours et distances issus de Wikipédia (CC BY-SA), coordonnées `
  + 'IGN/Géoplateforme et © OpenStreetMap contributors (ODbL), villages et km transcrits des profils publiés '
  + 'par le Dico du Tour (faits seuls, source citée par étape). Site indépendant, non affilié à ASO ni au Tour de France.';

/** llms.txt (format llmstxt.org : titre, résumé, sections de liens). */
function llmsTxt(attributions) {
  const l = [];
  l.push('# ÉtapeForge — le Tour de France, étape par étape');
  l.push('');
  l.push('> Les parcours du Tour de France depuis 1903, transcrits village par village à partir des profils officiels publiés, et des étapes reconstituées sur le réseau routier actuel. Les km imprimés sur les profils et les km reconstitués sont toujours distingués ; l’écart entre les deux est affiché, jamais masqué.');
  l.push('');
  l.push(`Site : ${SITE}`);
  l.push(`Code source : ${DEPOT}`);
  l.push('');
  l.push('## Licence et attributions');
  l.push('');
  l.push(LICENCE);
  if (attributions) { l.push(''); l.push(`Attributions : ${attributions}`); }
  l.push('');
  l.push('## Données (JSON, lecture seule)');
  l.push('');
  l.push('Description des champs et des unités : [data/SCHEMA.md](data/SCHEMA.md)');
  l.push('');
  // Un nom à motif (itinerary-<année>.json) n'est pas un lien : un fichier
  // par année ou par identifiant, listé dans l'index correspondant.
  for (const f of FICHIERS) l.push(`- ${f.nom.includes('<') ? `data/${f.nom}` : `[data/${f.nom}](data/${f.nom})`} : ${f.role}`);
  l.push('');
  l.push('## Méthode');
  l.push('');
  l.push('- [Méthode et glossaire](methode.html) : sources, reconstitution, écart et tolérance, couverture, catégories, récits rédigés par Claude.');
  l.push('');
  return l.join('\n');
}

/** data/SCHEMA.md : un paragraphe par fichier. */
function schemaMd() {
  const l = ['# Schéma des données publiées', '',
    'Fichiers JSON servis dans `data/`, en lecture seule. Distances en km sauf mention (`_m` : mètres), altitudes en mètres, pentes en %. '
    + '« Profil » : km et altitudes imprimés sur le profil officiel publié ; « reconstitution » : tracé recalculé sur le réseau routier actuel, '
    + 'qui n’est pas le chemin d’époque. Licences : NOTICE.md du dépôt.', ''];
  for (const f of FICHIERS) {
    l.push(`## ${f.nom}${f.facultatif ? ' (facultatif)' : ''}`, '', f.role, '', f.champs, '');
  }
  return l.join('\n');
}

module.exports = { FICHIERS, llmsTxt, schemaMd };
