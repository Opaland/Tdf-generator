'use strict';
// Géocodage : France → Géoplateforme (data.geopf.fr), hors France → Nominatim
// (User-Agent dédié, max 1 req/s). Tout passe par le cache SQLite geocode_cache.
// En mode hors-ligne : simulateur déterministe (fournisseur 'simulateur').

const fs = require('fs');
const path = require('path');
const { httpJson, isOffline } = require('./http');
const { cached, cachePut } = require('./cache');
const { simGeocode, simReverseGeocode, simElevation } = require('./simulator');
const { haversine } = require('./geo');

// Copie indépendante de pipeline/data/french_departments.json (même fichier
// que celui chargé par pipeline/wikipedia.js pour extractDepartment(), mais
// requis séparément ici — même philosophie que COUNTRY_TO_ISO ci-dessous,
// jamais un require croisé entre les deux modules : reconstructionWaypoints()
// (wikipedia.js) require('./geocode') à la demande précisément pour éviter
// un cycle, un require au niveau module dans l'autre sens le rouvrirait).
const FRENCH_DEPARTMENT_CODES = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'data', 'french_departments.json'), 'utf8')
);

const FRANCE_BBOX = { latMin: 41.0, latMax: 51.5, lonMin: -5.5, lonMax: 10.0 };

function looksLikeFrance(lat, lon) {
  return (
    lat >= FRANCE_BBOX.latMin && lat <= FRANCE_BBOX.latMax &&
    lon >= FRANCE_BBOX.lonMin && lon <= FRANCE_BBOX.lonMax
  );
}

// Sommets dont le nom courant s'écrit avec un trait d'union, comme une
// commune : seule cette liste fermée les distingue de Mont-de-Marsan ou
// Le Mont-Dore (relevés dans stage_towns.json, Wikipédia).
const HYPHENATED_SUMMITS = new Set(['mont-ventoux', 'plateau-de-beille', 'puy-de-dome', 'mont-aigoual', 'mont-cenis', 'mont-faron', 'mont-blanc', 'puy-mary']);
// « Col », « Montée », « Alpe » et « Pic » suivis d'un trait d'union restent
// des reliefs (« Col-de-la-Madeleine », « Alpe-d'Huez ») ; « Côte » seulement
// devant de/du/des/d' (« Côte-de-Laffrey »), « La Côte-Saint-André » étant une
// commune.
const HYPHEN_RELIEF = /^(?:col|montee|montée|alpe|pic)-|^(?:cote|côte)-(?:de|du|des|d['’])/i;
const COL_HEAD = /^(?:(?:le|la|les)\s+|l['’]\s*)?((col|cote|côte|montee|montée|pic|puy|mont|alpe|plateau|station)(\s|-|$).*)$/i;
// Séparateurs de segments : « / », tirets longs, parenthèses, virgule,
// flèche, et le tiret court entouré d'espaces (« Pau - Col du Soulor ») — le
// trait d'union collé, lui, fait partie d'un nom composé.
const SEGMENT_SEP = /[/–—(),→]|\s-\s/;

/** Le libellé désigne-t-il un col, une côte ou un sommet ? Le mot-clé doit
 * ouvrir le libellé, ou l'un de ses segments séparés par « / », « – » ou une
 * parenthèse (« Gourette–Col d'Aubisque », « Tulle (Puy Pinçon) »). Avant,
 * `\bmont\b` n'importe où classait en col Mont-de-Marsan, Le Mont-Dore,
 * Mont-Saint-Père, Pagny-la-Blanche-Côte, Saint-Gervais Mont-Blanc, et même
 * Montélimar (`\b` coupe avant « é ») — revue globale du 19/10/2026. Un mot-clé
 * suivi d'un trait d'union n'est un col que pour HYPHENATED_SUMMITS. */
function isColQuery(q) {
  return String(q || '').split(SEGMENT_SEP).some((seg) => {
    const m = seg.trim().match(COL_HEAD);
    if (!m) return false;
    if (m[3] !== '-') return true;
    // Nom composé : sans l'article (« Le Mont-Ventoux »), premier mot seul
    // (« Mont-Ventoux sommet »).
    const word = m[1].split(/\s/)[0];
    if (HYPHEN_RELIEF.test(word)) return true;
    return HYPHENATED_SUMMITS.has(word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  });
}

function isCommuneFeat(f) {
  return f.type === 'municipality' || f.type === 'city';
}

function normLabel(s) {
  return String(s || '').trim().toLowerCase();
}

/** Comparaison de noms de reliefs : casse, accents et apostrophe typographique ignorés. */
function normName(s) {
  return normLabel(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’ʼ`]/g, "'").replace(/\s+/g, ' ');
}

// Index POI de la Géoplateforme (sommets, communes atteintes sans numéro de
// voie) : pas de `properties.label` (un tableau `name` à la place) —
// schéma différent de l'index adresse. Partagé entre geopfSearch() (via
// geocode()) et geocodeSuggest() — même endpoint, même `index=address,poi`,
// même risque de label resté un tableau JS brut plutôt qu'une chaîne
// (trouvaille de relecture adverse, 28/08/2026 : le correctif POI initial
// de ce fichier n'avait normalisé que l'appelant geocode(), pas
// geocodeSuggest(), qui interroge pourtant le même endpoint).
function geopfLabel(props, fallback) {
  const name = Array.isArray(props.name) ? props.name[0] : props.name;
  return props.label || name || fallback;
}

/**
 * Nom de département depuis `properties.context` (schéma adresse
 * Géoplateforme, format « DEPCODE, DEPNOM, RÉGION » — ex. « 57, Moselle,
 * Grand Est », vérifié en direct sur plusieurs points réels avant d'écrire
 * ce parseur). Même convention de qualificatif « Ville, Département » que
 * les libellés curatés du dépôt (ex. « Buhl-Lorraine », « Bonneval,
 * Eure-et-Loir » — extractDepartment(), pipeline/wikipedia.js), appliquée
 * ici en sens inverse : désambiguïser un toponyme trouvé par géocodage
 * plutôt qu'orienter une recherche.
 */
function departmentFromContext(context) {
  if (typeof context !== 'string') return null;
  // .trim() AVANT le test de troncature, pas après (une version précédente
  // testait `dept ? dept.trim() : null`) : un composant présent mais
  // vide/blanc ("57, , Grand Est") donne sinon une chaîne non vide avant
  // trim (" "), donc truthy — la fonction renvoyait "" plutôt que null.
  // Trouvaille de relecture adverse (16/09/2026), sans impact réel constaté
  // (tout appelant teste `r.department ? ... : ...`, où "" et null sont
  // également falsy) mais un contrat `string | null` qui, sans ce
  // correctif, ne l'était pas vraiment.
  const dept = (context.split(',')[1] || '').trim();
  return dept || null;
}

/**
 * Choisit le meilleur résultat de géocodage : pour une ville/lieu de passage,
 * une commune bat une rue ou un département homonyme (« Vienne » ne doit pas
 * résoudre sur le département de la Vienne quand on trace Lyon → Marseille).
 *
 * Deux communes homonymes peuvent partager un score Géoplateforme strictement
 * identique (ex. « Moûtiers », Savoie, vs son homonyme sans accent de
 * Meurthe-et-Moselle) — l'ordre de l'API sur une égalité de score n'est pas
 * garanti stable. Parmi les communes candidates, on préfère celle dont le
 * libellé correspond EXACTEMENT (accent compris) à la requête, plutôt que de
 * s'en remettre à cet ordre — trouvaille en vérifiant ce correctif contre les
 * vraies données après régénération complète (28/08/2026) : la commune
 * savoyarde, portée par l'étape réelle (Tour 1994, étape 18), perdait contre
 * son homonyme lorrain sur cette seule ambiguïté d'ordre.
 *
 * `near`, quand fourni, décide par distance réelle plutôt que par le
 * classement de l'API — trouvaille en générant en masse avec un vrai accès
 * réseau (26/08/2026) : géocoder « Butte Montmartre » biaisé près de
 * Mantes-la-Ville (lat/lon envoyés à l'API) renvoyait la vraie colline
 * parisienne en DERNIÈRE position (score texte le plus faible), classée
 * derrière trois rues homonymes sans rapport — dont une à Marseille,
 * à 700 km — parce que le paramètre lat/lon de la Géoplateforme n'est
 * qu'une préférence pour son propre classement, jamais un filtre garanti.
 * Résultat concret avant ce correctif : une étape à 1580 km reconstituée
 * pour un aller-retour Paris-Marseille inexistant sur le vrai parcours.
 *
 * Restriction ajoutée au même correctif (28/08/2026) : la distance réelle ne
 * départage plus TOUS les candidats sans distinction dès qu'une commune
 * candidate existe — sinon une rue homonyme plus proche du waypoint précédent
 * bat la vraie ville (ex. « Impasse Strasbourg », 40 km, bat la vraie
 * Strasbourg, 180 km, pourtant la bonne réponse pour un enchaînement Tour
 * 1992 Luxembourg City → Strasbourg). Sans commune candidate (ex. « Butte
 * Montmartre », un POI, jamais une commune), comportement inchangé : la plus
 * proche parmi TOUS les candidats l'emporte toujours, ce qui préserve le
 * correctif Montmartre ci-dessus.
 *
 * Choix délibéré (relecture adverse, 26/08/2026) : `near`, quand fourni,
 * prime aussi sur la règle « pour un col, on garde le classement POI »
 * ci-dessous — les mêmes homonymies lointaines existent pour les cols
 * (« Col du Télégraphe », « Col de Toses » résolus à des centaines de km
 * du bon massif dans des étapes réelles générées cette session) et le
 * proche du waypoint précédent reste le signal le plus fiable, même pour
 * un sommet. Testé explicitement (contrairement à avant ce correctif, où
 * cette interaction n'était exercée par aucun test alors que
 * pipeline/generate.js l'exerce systématiquement en production).
 *
 * Limite connue, non corrigeable par ce même mécanisme : le tout premier
 * waypoint d'une étape (kind: 'start') n'a jamais de `near` — aucun
 * waypoint précédent pour l'ancrer — donc reste exposé à une homonymie
 * lointaine sur le point de départ si aucune des communes candidates ne
 * correspond EXACTEMENT à la requête (accent inclus).
 *
 * La préférence « correspondance exacte » retient TOUS les candidats à
 * égalité, jamais un seul via `.find()` — trouvaille de relecture adverse
 * (28/08/2026) sur une version antérieure de ce correctif : la France a de
 * vrais homonymes de communes strictement distinctes qui matchent TOUTES LES
 * DEUX exactement la requête (ex. « Neuville », Dordogne et Puy-de-Dôme,
 * vérifié en direct sur data.geopf.fr) — s'arrêter au premier via `.find()`
 * empêchait `near` de départager ensuite ces deux candidats par distance
 * réelle, rouvrant une couche plus loin exactement le bug que ce correctif
 * ferme pour Moûtiers.
 *
 * `regionHint` (nom de département français, ex. « Eure-et-Loir ») réduit
 * `communes` à celles dont le `depcode` Géoplateforme correspond, AVANT
 * `exactMatches` — narrow-down pur, jamais un filtre qui viderait la liste :
 * si aucune commune candidate ne porte ce département, `communes` reste
 * inchangée (dégradation sûre). Comble précisément la limite documentée
 * ci-dessus (le premier waypoint n'a jamais de `near`) : « Bonneval »
 * (Eure-et-Loir ET Haute-Loire, deux communes réelles homonymes) et surtout
 * « Les Angles » (Gard, Hautes-Pyrénées ET Pyrénées-Orientales — vérifié en
 * direct sur data.geopf.fr, 30/08/2026 : les deux derniers partagent un
 * score strictement identique, 0.9727..., la même classe de non-déterminisme
 * qu'ailleurs dans ce fichier) — sans `regionHint`, `near` absent sur le
 * premier waypoint laissait le choix à un ordre d'API non garanti sur ces
 * égalités. Le nom de département provient de extractDepartment()
 * (pipeline/wikipedia.js) sur le qualificatif « Ville, Département » que
 * porte le titre Wikipédia anglais d'une commune française homonyme — la
 * requête envoyée au géocodeur, elle, ne porte JAMAIS ce qualificatif
 * (dégrade le classement au lieu de l'affiner, vérifié en direct : voir
 * extractDepartment()).
 */
function pickFeature(feats, query, near, { summit = false, regionHint = null } = {}) {
  if (!feats.length) return null;
  let communes = !isColQuery(query) ? feats.filter(isCommuneFeat) : [];
  if (regionHint) {
    const code = FRENCH_DEPARTMENT_CODES[regionHint];
    if (code) {
      const regionMatches = communes.filter((f) => f.depcode === code);
      if (regionMatches.length) communes = regionMatches;
    }
  }
  const exactMatches = communes.filter((f) => normLabel(f.label) === normLabel(query));
  let preferred = exactMatches.length ? exactMatches : communes;
  // Recherche de sommet (geocodeCol(), index POI) sans commune candidate :
  // un candidat de catégorie « sommet » doit battre tout candidat d'une
  // autre catégorie, même plus proche du waypoint précédent — la proximité
  // ne doit jamais l'emporter sur « être effectivement le sommet demandé ».
  // Trouvaille en régénérant en ligne (30/08/2026, mission tracés
  // historiques) : « Hautacam » (Tour, démo Pau→Hautacam) renvoyait un
  // camping homonyme (« le Hautacam »), plus proche du waypoint précédent
  // (Argelès-Gazost) que le vrai sommet (« Hautacam ou Soum de Dabant
  // Aygue », catégorie POI « sommet ») — vérifié en direct sur
  // data.geopf.fr (5 candidats réels, mécanisme near déjà en place
  // choisissait le camping, à 442 m d'altitude, quasi identique à
  // Argelès-Gazost, 440 m). Le tracé jusqu'à ce point n'avait presque
  // aucun dénivelé (routé + RGE ALTI réels : ~2,5 m sur 3,3 km), donc
  // aucune côte détectée du tout — pas seulement mal nommée.
  if (summit && !preferred.length) {
    const summits = feats.filter((f) => f.type === 'summit');
    // Parmi les reliefs, ceux qui portent EXACTEMENT le nom demandé passent
    // avant les autres (issue #280) — même principe que exactMatches pour les
    // communes ci-dessus. Sans ça, `near` départageait tous les reliefs à la
    // seule distance, nom ignoré : « Col d'Ornon » (vrai col, Chantepérier,
    // score 0,882) perdait contre « Col du Grand Van » (score 0,330) depuis La
    // Mure et contre « Pic du Col d'Ornon » (2866 m) depuis Bourg-d'Oisans —
    // vérifié en direct le 17/10/2026. Sans aucun nom exact (« Hautacam » vs
    // « Hautacam ou Soum de Dabant Aygue »), comportement inchangé.
    const exactSummits = summits.filter((f) => normName(f.label) === normName(query));
    if (summits.length) preferred = exactSummits.length ? exactSummits : summits;
  }
  if (near) {
    // Ignore les candidats sans coordonnées exploitables : une comparaison
    // haversine impliquant NaN est toujours fausse, donc feats.reduce()
    // sans ce filtre garderait le tout premier candidat malformé quels que
    // soient les suivants, même valides et proches (relecture adverse,
    // 26/08/2026) — jamais rencontré en pratique sur l'API Géoplateforme
    // (coordinates toujours deux nombres finis dans les réponses observées),
    // mais un garde-fou peu coûteux contre une réponse dégradée.
    const withCoords = feats.filter((f) => Number.isFinite(f.lat) && Number.isFinite(f.lon));
    if (withCoords.length) {
      const preferredWithCoords = preferred.filter((f) => Number.isFinite(f.lat) && Number.isFinite(f.lon));
      const pool = preferredWithCoords.length ? preferredWithCoords : withCoords;
      return pool.reduce((best, f) => (haversine(near, f) < haversine(near, best) ? f : best));
    }
  }
  if (preferred.length) return preferred[0];
  // Aucune commune candidate ET le meilleur résultat brut est une rue (jamais
  // une commune, jamais même un lieu-dit) : signal fort que le lieu cherché
  // n'est pas un lieu français répertorié, plutôt qu'une vraie ville qui
  // manquerait juste de numéro de voie. Vérifié en direct sur data.geopf.fr
  // (29/08/2026) pour « Cambridge » (Royaume-Uni) et « Granollers »
  // (Espagne) — chacun ne renvoie QUE des rues homonymes françaises
  // (« Rue de Cambridge », Montpellier ; « Rue de Granollers », Perpignan),
  // menant à un aller-retour France↔pays réel de plusieurs centaines/milliers
  // de km sur l'étape reconstituée. `null` fait retomber geocode() sur
  // Nominatim (repli déjà en place, testé), au lieu d'ancrer le waypoint sur
  // une rue homonyme sans rapport. Restreint à `type === 'street'` seul (pas
  // `locality`, un hameau français réel étant une réponse légitime — test
  // « sans commune candidate, le premier résultat est conservé ») et à
  // `!near` (avec near, le mécanisme de distance réelle ci-dessus reste seul
  // juge, comme pour Montmartre) et pas un col (jamais de country_hint pour
  // un col, l'index POI reste la seule source).
  if (!near && !isColQuery(query) && feats[0].type === 'street') return null;
  return feats[0];
}

// Types d'adresse Nominatim correspondant à un vrai lieu administratif
// (commune, région, pays…) — jamais une ambassade, une rue ou un
// restaurant homonyme, qui peuvent pourtant arriver en tête du classement
// textuel brut de l'API (trouvaille en vérifiant ce correctif contre les
// vraies données après régénération complète, 28/08/2026 : « Luxembourg
// City » renvoyait l'ambassade du Luxembourg à Londres, premier résultat
// du classement textuel, jamais un lieu administratif).
const NOMINATIM_PLACE_TYPES = new Set([
  'country', 'state', 'region', 'county', 'city', 'town', 'village',
  'municipality', 'suburb', 'city_district', 'borough',
]);

/**
 * Choisit, parmi les résultats Nominatim, le premier candidat de type
 * administratif reconnu, DANS L'ORDRE DÉJÀ FOURNI PAR L'API — jamais une
 * ambassade, une rue ou un restaurant homonyme. `null` si aucun candidat
 * n'est de type administratif (l'appelant retombe alors sur le premier
 * résultat brut, comportement historique).
 *
 * Ne réordonne JAMAIS les candidats entre eux — seule opération : un
 * filtre, jamais un tri. Deux tentatives précédentes de « mieux classer »
 * les candidats administratifs entre eux (préférer le plus spécifique ;
 * puis, après une première relecture adverse, préférer le plus spécifique
 * seulement s'il est géographiquement imbriqué dans le premier) ont chacune
 * été cassées par une relecture adverse suivante avec des données réelles :
 * la préférence de spécificité brute plaçait « San Marino, Californie »
 * devant la République de Saint-Marin ; la version « imbriquée » plaçait
 * ensuite « Orange, Comté d'Orange, Californie » devant la vraie Orange
 * (Vaucluse, France) dès que ce comté californien — lui-même un faux
 * homonyme — arrivait en PREMIER dans le classement Nominatim : l'ancrage
 * sur le premier candidat ne se corrige jamais s'il est déjà le mauvais
 * homonyme, un résultat dépendant de l'ordre de l'API plutôt que du lieu
 * réel. Se contenter de FILTRER les types non pertinents, sans jamais
 * réordonner les candidats retenus, ferme la seule classe de bug vérifiée
 * (une ambassade/rue/restaurant en tête de liste) sans en rouvrir une
 * autre : on fait confiance au classement de pertinence de Nominatim
 * lui-même dès qu'il s'agit de départager deux lieux administratifs.
 */
function pickNominatimFeature(results) {
  return (results || []).find((r) => r && NOMINATIM_PLACE_TYPES.has(r.addresstype)) || null;
}

// La Géoplateforme rejette carrément certaines requêtes en HTTP 400 (ex. un
// nom de ville néerlandaise commençant par une apostrophe, "'s-Hertogen-
// bosch" — leur validation exige « must ... start with a number or a
// letter », vérifié en interrogeant l'API réelle, pas une supposition
// d'encodage) plutôt que de répondre 0 résultat comme pour toute requête
// simplement hors de son référentiel français. httpJson() marque un tel 4xx
// `nonRetryable` et le laisse remonter tel quel — sans ce filet, l'exception
// plantait toute la génération de l'étape (via geocode()) ou renvoyait un
// 500 générique sur les routes interactives (via reverseGeocode()/
// geocodeSuggest(), backend/server.js) au lieu de retomber sur le même
// repli « aucun résultat » déjà prévu partout ailleurs dans ce fichier
// (trouvaille en générant en masse avec un vrai accès réseau, 27/08/2026 —
// puis grep exhaustif sur `data.geopf.fr` via relecture adverse : les trois
// autres appels Géoplateforme du fichier avaient le même trou, pas
// seulement celui de `geocode()`, CLAUDE.md règle 1).
//
// Seule une erreur 4xx de la Géoplateforme elle-même est avalée ici — une
// vraie panne réseau/5xx (déjà épuisé ses retries dans httpJson) continue
// de remonter normalement. `cachePut` explicite sur le catch : `cached()`
// ne mémorise que le retour RÉUSSI de `fn()`, donc sans cette écriture
// manuelle un rejet 4xx permanent (ex. un nom de lieu que la Géoplateforme
// refusera toujours) redéclencherait un vrai appel réseau à chaque
// régénération future de la même étape, contrairement au cas « 0 résultat »
// qui reste en cache indéfiniment (trouvaille de relecture adverse). Le
// `console.warn` est le seul signal restant si un futur bug de construction
// de requête dans notre propre code (jamais rencontré à ce jour, vérifié
// par relecture adverse) se dégradait aussi silencieusement vers Nominatim.
// Nom de pays annoté par Wikipédia (extractCountry(), pipeline/wikipedia.js,
// KNOWN_COUNTRIES) → code ISO 3166-1 alpha-2, pour restreindre la recherche
// Nominatim au bon pays. Sans cette restriction, Nominatim classe par pure
// pertinence textuelle mondiale : un nom de lieu court peut matcher un mot
// isolé dans un POI sans rapport à l'autre bout du monde — trouvaille en
// régénérant tout le catalogue en ligne (29/08/2026) : « El Pas de la Casa »
// (country_hint « Andorra ») renvoyait en tête un centre culturel de La Paz,
// Bolivie (aucun des 5 premiers résultats d'un type administratif reconnu
// par pickNominatimFeature(), donc repli sur le tout premier — un homonyme
// partiel de « Casa » à 10 000 km ; l'étape 2021/16 se reconstituait à
// 9953 km au lieu de 169). Couvre exactement les entrées de KNOWN_COUNTRIES
// — jamais 'fr' (valeur par défaut de countryHint, jamais un nom de pays
// annoté par Wikipédia), donc aucun risque de restreindre par erreur le
// repli Nominatim déjà utilisé pour une requête France sans résultat
// Géoplateforme (comportement inchangé pour ce chemin).
const COUNTRY_TO_ISO = {
  france: 'fr', belgium: 'be', netherlands: 'nl', luxembourg: 'lu',
  germany: 'de', switzerland: 'ch', italy: 'it', spain: 'es', monaco: 'mc',
  andorra: 'ad', 'united kingdom': 'gb', england: 'gb', scotland: 'gb',
  wales: 'gb', ireland: 'ie', 'northern ireland': 'gb', denmark: 'dk',
  'san marino': 'sm', portugal: 'pt', austria: 'at', liechtenstein: 'li',
  slovenia: 'si', 'czech republic': 'cz', poland: 'pl',
  'west germany': 'de', 'east germany': 'de',
};

async function geopfOrNull(kind, request, fn) {
  try {
    const { value } = await cached('geocode', kind, request, fn);
    return value;
  } catch (err) {
    if (err.nonRetryable) {
      console.warn(`[geocode] Géoplateforme a rejeté la requête (${kind}) : ${err.message}`);
      cachePut('geocode', kind, request, null);
      return null;
    }
    throw err;
  }
}

/**
 * Géocode un libellé. `countryHint` ('fr' par défaut) choisit le fournisseur.
 * `near` ({lat, lon}) biaise vers la proximité — indispensable pour lever les
 * homonymies quand on géocode les waypoints d'une étape de proche en proche.
 * `regionHint` (nom de département français) départage des communes
 * homonymes de départements différents — voir pickFeature(). `regionHint`
 * fait partie de la clé de cache SQLite (comme `isoCode` pour le chemin
 * Nominatim ci-dessous) : sans ça, deux appels au même libellé avec un
 * regionHint différent (ou absent) partageraient un cache-hit et l'un des
 * deux servirait silencieusement le résultat de l'autre — même classe de
 * bug que documentée ailleurs dans ce fichier (cache par clé, jamais par
 * ricochet).
 * Retourne { label, lat, lon, ele?, provider, raw? }.
 */
async function geocode(query, { countryHint = 'fr', near = null, summit = false, regionHint = null } = {}) {
  if (isOffline()) {
    const { value } = await cached('geocode', 'simulateur', { q: query }, async () => simGeocode(query));
    return value;
  }
  const nearKey = near ? [Math.round(near.lat * 10) / 10, Math.round(near.lon * 10) / 10] : null;
  if (countryHint === 'fr') {
    const geopfSearch = async (index) => {
      let url = `https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(query)}&limit=5&index=${index}`;
      if (near) url += `&lat=${near.lat.toFixed(4)}&lon=${near.lon.toFixed(4)}`;
      const json = await httpJson(url, { minDelayMs: 120 });
      const feats = (json.features || []).map((f) => {
        const props = f.properties || {};
        // Index POI (sommets, communes atteintes sans numéro de voie) : pas
        // de `properties.label` (un tableau `name` à la place) ni de
        // `properties.type` (un tableau `category`, ex. ["administratif",
        // "commune"]) — schéma différent de l'index adresse. Sans cette
        // lecture, une commune trouvée seulement via l'index POI n'était
        // jamais reconnue comme telle par pickFeature() (ni `label` en
        // chaîne exploitable, ni `type` reconnu), qui retombait alors sur
        // l'ordre brut de l'API — non garanti en cas d'égalité de score
        // entre deux communes homonymes (trouvaille en vérifiant ce
        // correctif contre les vraies données après régénération complète,
        // 28/08/2026 : « Moûtiers », Savoie, battue par un homonyme de
        // Meurthe-et-Moselle, les deux exclusivement trouvés via l'index POI).
        const category = Array.isArray(props.category) ? props.category : [];
        // « sommet » seul manquait les pics non classés comme tel par l'IGN
        // sous leur propre libellé de catégorie (ex. « Puy de Dôme »,
        // catégorie ['volcan', 'élément topographique ou forestier', 'détail
        // orographique'] — jamais 'sommet'). pickFeature() (summit:true) ne
        // le protégeait donc jamais contre un homonyme purement plus proche
        // du waypoint précédent, même sans rapport (trouvaille en
        // reconstituant 2023 étape 9 : géocodeCol('Puy de Dôme') retombait
        // sur « Domaine du Bas », hameau proche du waypoint précédent mais
        // à ~65 km du vrai sommet). « détail orographique » est la
        // catégorie-parent IGN partagée par sommet/pic/volcan/col — vérifié
        // en direct sur data.geopf.fr pour Mont Ventoux, Grand Ballon, Puy
        // Mary, Pic du Midi (tous 'sommet' + 'détail orographique') et Puy
        // de Dôme (seul 'volcan' + 'détail orographique', jamais 'sommet').
        // Elle couvre aussi vallée/gorge/plaine (vérifié en direct) — plus
        // large que les seuls reliefs type col/sommet, mais sans régression
        // trouvée sur les 97 cols réels de historic_routes.json (revue
        // adverse, 03/10/2026) : le near-bias déjà en place favorise
        // largement le bon candidat dans tous les cas testés.
        const type = props.type
          || (category.includes('commune') ? 'municipality'
            : category.includes('sommet') || category.includes('détail orographique') ? 'summit'
              : undefined);
        // depcode : chaîne côté index adresse, tableau côté index POI — même
        // repli que city/name ci-dessus. Alimente uniquement le départage par
        // regionHint (pickFeature()), jamais utilisé pour construire l'URL.
        const depcode = Array.isArray(props.depcode) ? props.depcode[0] : props.depcode;
        return {
          label: geopfLabel(props, query),
          lat: f.geometry.coordinates[1],
          lon: f.geometry.coordinates[0],
          type,
          depcode,
          score: props.score,
          provider: 'geopf',
        };
      });
      return pickFeature(feats, query, near, { summit, regionHint });
    };
    // Un sommet déclaré (waypoint « col ») se cherche d'abord dans l'index POI
    // seul : « Hautacam » n'a aucun mot-clé de col et sinon une adresse
    // homonyme lointaine peut l'emporter. geopfOrNull() (voir plus haut) avale
    // un rejet 4xx de la Géoplateforme comme un « 0 résultat ».
    if (summit) {
      const value = await geopfOrNull('geopf-poi', { q: query, near: nearKey, region: regionHint }, () => geopfSearch('poi'));
      if (value) return value;
    }
    const value = await geopfOrNull('geopf', { q: query, near: nearKey, region: regionHint }, () => geopfSearch('address,poi'));
    if (value) return value;
    // Repli : Nominatim si la Géoplateforme ne trouve rien (ou rejette la requête).
  }
  const isoCode = COUNTRY_TO_ISO[String(countryHint).toLowerCase()];
  const { value } = await cached('geocode', 'nominatim', { q: query, isoCode: isoCode || null }, async () => {
    const search = async (q) => {
      let url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=5&accept-language=fr`;
      if (isoCode) url += `&countrycodes=${isoCode}`;
      return httpJson(url, { minDelayMs: 1100 }); // max 1 req/s
    };
    const first = await search(query);
    let r = pickNominatimFeature(first);
    if (!r) {
      // Repli : le titre Wikipédia d'une ville peut porter un qualificatif
      // absent du nom réel dans OpenStreetMap — trouvaille en vérifiant ce
      // correctif contre les vraies données après régénération complète
      // (28/08/2026) : « Luxembourg City » (nom de l'article Wikipédia
      // anglais) ne renvoie AUCUN résultat administratif chez Nominatim,
      // seulement des homonymes sans rapport (une ambassade du Luxembourg à
      // Londres, en tête, des rues « Luxembourg » sur plusieurs continents)
      // — le vrai nom OSM de la ville est juste « Luxembourg », partagé
      // avec le pays. Sans ce repli, la ville de départ d'une étape se
      // retrouvait à Londres.
      const stripped = String(query).replace(/\s+city$/i, '').trim();
      if (stripped && stripped.toLowerCase() !== String(query).trim().toLowerCase()) {
        const retry = await search(stripped);
        r = pickNominatimFeature(retry) || retry[0];
      }
    }
    if (!r) r = first[0];
    if (!r) return null;
    return {
      label: r.display_name.split(',').slice(0, 2).join(','),
      lat: parseFloat(r.lat),
      lon: parseFloat(r.lon),
      type: r.type,
      provider: 'nominatim',
    };
  });
  if (!value) throw new Error(`Géocodage sans résultat : « ${query} »`);
  return value;
}

/**
 * Géocode un col : localise le sommet (avec biais de proximité éventuel) puis
 * vérifie/complète l'altitude (échantillon d'altimétrie au point trouvé).
 */
async function geocodeCol(query, opts = {}) {
  const res = await geocode(query, { ...opts, summit: true });
  const { sampleElevations } = require('./elevation'); // import tardif (cycle)
  try {
    const eles = await sampleElevations([{ lat: res.lat, lon: res.lon }]);
    res.eleChecked = eles[0];
    if (res.ele == null) res.ele = eles[0];
  } catch {
    if (res.ele == null && isOffline()) res.ele = Math.round(simElevation(res.lat, res.lon));
  }
  return res;
}

/** Géocodage inverse (nommage des sommets, clic sur la carte). */
async function reverseGeocode(lat, lon) {
  lat = Math.round(lat * 1e5) / 1e5;
  lon = Math.round(lon * 1e5) / 1e5;
  if (isOffline()) {
    const { value } = await cached('geocode', 'simulateur-reverse', { lat, lon }, async () =>
      simReverseGeocode(lat, lon)
    );
    return value;
  }
  if (looksLikeFrance(lat, lon)) {
    const value = await geopfOrNull('geopf-reverse', { lat, lon }, async () => {
      const url = `https://data.geopf.fr/geocodage/reverse?lat=${lat}&lon=${lon}&limit=1`;
      const json = await httpJson(url, { minDelayMs: 120 });
      const f = (json.features || [])[0];
      if (!f) return null;
      // Commune de préférence : pour nommer une côte, « Aucun » vaut mieux
      // que « 16 Rue des Pyrénées 65400 Aucun ».
      //
      // Cette requête n'envoie aujourd'hui aucun paramètre `index` (contrairement
      // à geopfSearch()/geocodeSuggest() ci-dessus), donc l'API ne renvoie en
      // pratique que le schéma adresse (`city`/`label` en chaînes) — vérifié en
      // direct sur plusieurs points réels (sommets pyrénéens, zones rurales
      // isolées), jamais le schéma POI (`city`/`name` en tableaux). geopfLabel()
      // et la normalisation de `city` ci-dessous restent un garde-fou déjà en
      // place plutôt qu'à ajouter le jour où cette route demanderait aussi
      // l'index POI (ex. nommer un sommet cliqué sur la carte) — trouvaille de
      // relecture adverse (28/08/2026) : les trois autres appels Géoplateforme
      // de ce fichier avaient le même trou avant d'être corrigés.
      const city = Array.isArray(f.properties.city) ? f.properties.city[0] : f.properties.city;
      const label = city || geopfLabel(f.properties, undefined);
      // department (issue #182, « Côte de Saint-Louis » — hameau de
      // Sarrebourg-Château-Salins, Moselle, confondu avec le vrai Saint-Louis
      // du Haut-Rhin) : renvoyé à PART de `label`, jamais concaténé dedans.
      // `label`, lui, doit rester le toponyme nu — trouvaille de relecture
      // adverse (16/09/2026) sur une première version de ce correctif qui
      // suffixait directement `label` : un waypoint placé par clic carte
      // (frontend/editor.js) récupère ce label via GET /api/reverse, puis
      // toute édition manuelle du champ efface lat/lon (editor.js:100-104) —
      // au clic « Générer », pipeline/generate.js regéocode le texte du
      // label via geocode()/pickFeature(), qui ne reconnaît un homonyme
      // exact que sur le toponyme NU (`normLabel(f.label) === normLabel(query)`,
      // aucune réponse Géoplateforme ne porte jamais "Ville, Département"
      // comme label littéral) — un label suffixé y perdait tout net
      // (vérifié en direct : "Bonneval, Eure-et-Loir" résolvait sur
      // Bonneval-sur-Arc, Savoie, à ~480 km, alors que "Bonneval" nu résout
      // correctement sur pickFeature() avec near). Seuls nameClimbs()/
      // nameDescents() (pipeline/climbs.js, pipeline/descents.js), qui
      // construisent un nom d'AFFICHAGE jamais regéocodé, consomment ce
      // champ pour désambiguïser "Côte de X"/"Descente de X".
      // country (bilan personnel, backlog #228, « Exploration ») : la
      // Géoplateforme est un géocodeur exclusivement français — tout résultat
      // qu'elle renvoie via looksLikeFrance() est en France, jamais besoin de
      // le déduire d'un champ de la réponse (contrairement à department,
      // qui vient bien de properties.context ci-dessous).
      return { label, department: departmentFromContext(f.properties.context), country: 'France', provider: 'geopf' };
    });
    if (value) return value;
  }
  const { value } = await cached('geocode', 'nominatim-reverse', { lat, lon }, async () => {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=jsonv2&accept-language=fr&zoom=14`;
    const json = await httpJson(url, { minDelayMs: 1100 });
    if (!json || !json.display_name) return null;
    return { label: json.display_name.split(',').slice(0, 2).join(','), country: countryFromNominatim(json), provider: 'nominatim' };
  });
  return value || { label: `(${lat.toFixed(3)}, ${lon.toFixed(3)})`, provider: 'aucun' };
}

/**
 * Nom de pays depuis une réponse Nominatim (bilan personnel, backlog #228,
 * « Exploration » — compter les pays visités sur les traces importées).
 * `address.country` d'abord (structuré, vérifié en direct sur deux points
 * réels hors France — Édimbourg/Royaume-Uni, Florence/Italie — présent sans
 * même demander `addressdetails=1` en format=jsonv2) ; à défaut, dernier
 * segment de `display_name`.
 *
 * Risque identifié par relecture adverse (18/09/2026), jamais reproduit :
 * un `display_name` à un seul segment (sans virgule) rendrait ce repli
 * indiscernable d'un vrai nom de mer/zone maritime non administrative. Trois
 * points réels vérifiés en direct pour couvrir ce cas (18/09/2026) : un
 * point administratif terrestre (`display_name: "France"`, un seul
 * segment — address.country le confirme, cas géré par la branche
 * prioritaire ci-dessus), un point maritime proche des eaux territoriales
 * françaises (43.0, 6.0 — même résultat qu'au-dessus, jamais de nom de mer),
 * et un point en pleine mer (0.0, -30.0 — `{"error":"Unable to geocode"}`,
 * aucun `display_name`, jamais atteint cette fonction). Aucun des trois n'a
 * produit de nom de mer/golfe comme repli — mais seulement trois points
 * vérifiés, pas une garantie exhaustive : si un futur signalement montre un
 * nom de zone maritime dans un `country_hint`, il faudra soit une liste
 * d'exclusion, soit se limiter à `address.country` sans repli display_name.
 */
function countryFromNominatim(json) {
  const fromAddress = json.address && typeof json.address.country === 'string' ? json.address.country.trim() : '';
  if (fromAddress) return fromAddress;
  const parts = String(json.display_name || '').split(',');
  const last = (parts[parts.length - 1] || '').trim();
  return last || null;
}

/** Suggestions pour l'autocomplétion de l'éditeur (jusqu'à 5 résultats). */
/**
 * Communes françaises portant ce nom (index « municipality » de la
 * Géoplateforme), avec leur département : [{ name, context, citycode, lat,
 * lon }]. Sert la recherche par lieu (Epic 32), qui doit faire choisir entre
 * homonymes plutôt que d'en prendre un au hasard (relecture adverse :
 * « Saint-Martin » donnait deux communes différentes d'un appel à l'autre).
 * Hors ligne : [] (le simulateur ne connaît pas les communes).
 */
async function communeCandidates(query) {
  if (isOffline() || !query || query.trim().length < 2) return [];
  const value = await geopfOrNull('geopf-communes', { q: query }, async () => {
    const url = `https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(query)}&index=address&type=municipality&limit=10`;
    const json = await httpJson(url, { minDelayMs: 120 });
    return (json.features || []).map((f) => ({
      name: String(f.properties?.name || ''),
      context: String(f.properties?.context || ''),
      citycode: String(f.properties?.citycode || ''),
      depcode: String(f.properties?.depcode || ''),
      population: Number.isFinite(f.properties?.population) ? f.properties.population : null,
      lat: f.geometry.coordinates[1],
      lon: f.geometry.coordinates[0],
    })).filter((c) => c.name && Number.isFinite(c.lat) && Number.isFinite(c.lon));
  });
  return value || [];
}

/**
 * Suggestions distinguables (issue #711) : la Géoplateforme renvoyait
 * « Laruns » ×3 sans département ni type — la POI « commune » est le centre
 * du territoire communal (vers Gabas, ce qui a placé une arrivée à 1200 m),
 * le point « municipality » de la BAN aussi ; le bourg est la POI « lieu-dit
 * habité » du même nom dans la commune. Une commune n'est donc proposée
 * qu'une fois, à son bourg quand il est connu ; chaque suggestion porte sa
 * commune, son département et son type ; deux libellés ne sont jamais
 * identiques. Même repli de nom que geopfSearch() (geopfLabel) : un
 * résultat POI a `properties.name` en tableau (relecture du 28/08/2026).
 */
function suggestionsGeopf(features, max = 6) {
  const { departementTexte } = require('./departements');
  const first = (v) => (Array.isArray(v) ? v[0] : v);
  const items = [];
  for (const f of features) {
    const p = f.properties || {};
    const c = f.geometry && f.geometry.coordinates;
    if (!Array.isArray(c) || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) continue;
    const label = String(geopfLabel(p, '') || '').trim();
    if (!label) continue;
    const name = String(first(p.name) || label);
    const cats = Array.isArray(p.category) ? p.category.map(String) : [];
    const citycode = String(first(p.citycode) || '');
    const estCommune = p.type === 'municipality' || cats.includes('commune');
    const commune = String(first(p.city) || (estCommune ? name : '') || '');
    const habite = cats.includes('lieu-dit habité');
    // La catégorie IGN d'une POI prime sur le nom : « Alpe d'Huez
    // Tourisme » est un office de tourisme, pas un col (relecture adverse).
    const utiles = cats.filter((k) => k !== 'administratif');
    let type;
    if (estCommune) type = 'commune';
    else if (habite && commune && normName(name) === normName(commune)) type = 'bourg';
    else if (cats.includes('col')) type = 'col';
    else if (cats.includes('sommet')) type = 'sommet';
    else if (habite) type = 'lieu-dit';
    else if (utiles.length) type = utiles[0];
    else if (isColQuery(label)) type = 'col';
    else if (p.type === 'locality') type = 'lieu-dit';
    else if (p.type === 'street') type = 'rue';
    else if (p.type === 'housenumber') type = 'adresse';
    else type = 'lieu';
    // label : libellé enregistré sur le point, inchangé (« Rue du Tourmalet
    // 31500 Toulouse ») ; nom : affiché, la commune venant à côté.
    items.push({ f, label, nom: String(p.name ? first(p.name) : label), name, commune, citycode, type, lat: c[1], lon: c[0] });
  }
  // Une commune une fois : son bourg s'il est connu, sinon le point BAN,
  // sinon la POI ; à la place de sa première apparition.
  const rang = { bourg: 0, commune: 1 };
  const groupes = new Map();
  const out = [];
  for (const it of items) {
    if (!(it.type in rang) || !it.citycode) { out.push(it); continue; }
    const k = `${normName(it.name)}|${it.citycode}`;
    const g = groupes.get(k);
    if (!g) { groupes.set(k, it); out.push(it); continue; }
    const pref = it.type === 'bourg' || (g.type !== 'bourg' && it.f.properties._type === 'address');
    if (pref) Object.assign(g, { lat: it.lat, lon: it.lon, type: it.type === 'bourg' ? 'bourg' : g.type });
  }
  const TYPES = { commune: 'commune', bourg: 'commune (bourg)' };
  const vus = new Set();
  const res = [];
  for (const it of out) {
    const dep = departementTexte(it.citycode);
    const lieu = it.commune && normName(it.commune) !== normName(it.nom) ? it.commune : '';
    const detail = [lieu, dep].filter(Boolean).join(', ');
    const typeTexte = TYPES[it.type] || it.type;
    let texte = `${it.nom}${detail ? ` — ${detail}` : ''} · ${typeTexte}`;
    if (vus.has(texte)) texte += ` (${it.lat.toFixed(3)}, ${it.lon.toFixed(3)})`;
    if (vus.has(texte)) continue;
    vus.add(texte);
    res.push({
      label: it.label, nom: it.nom, detail, type: typeTexte, texte, lat: it.lat, lon: it.lon,
      kind: it.type === 'col' || it.type === 'sommet' ? 'col' : 'via',
      provider: 'geopf',
    });
    if (res.length >= max) break;
  }
  return res;
}

async function geocodeSuggest(query) {
  if (!query || query.trim().length < 2) return [];
  if (isOffline()) {
    const { GAZETTEER } = require('./simulator');
    const norm = (s) =>
      String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const q = norm(query);
    const hits = GAZETTEER.filter((g) => norm(g.name).includes(q)).slice(0, 5).map((g) => ({
      label: g.name,
      lat: g.lat,
      lon: g.lon,
      ele: g.ele,
      kind: g.kind === 'peak' ? 'col' : 'via',
      provider: 'simulateur',
    }));
    if (hits.length) return hits;
    const s = simGeocode(query);
    return [{ label: s.label, lat: s.lat, lon: s.lon, ele: s.ele, kind: 'via', provider: 'simulateur' }];
  }
  // v: 2 — format et nombre de résultats changés (issue #711) : sans nouvelle
  // clé, le cache (180 jours) resservait les anciennes suggestions.
  const value = await geopfOrNull('geopf-suggest', { q: query, v: 2 }, async () => {
    // 10 résultats lus, au plus 6 rendus après regroupement (issue #711).
    const url = `https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(query)}&limit=10&index=address,poi`;
    const json = await httpJson(url, { minDelayMs: 120 });
    return suggestionsGeopf(json.features || []);
  });
  // value peut être `null` (requête rejetée par geopfOrNull) autant que [],
  // jamais laissé remonter tel quel : le contrat de geocodeSuggest() est un
  // tableau, jamais null (autocomplétion — un null ferait planter le .map()
  // ou le rendu côté frontend, contrairement à geocode()/reverseGeocode()
  // qui ont chacun un repli explicite sur `null`).
  return value || [];
}

module.exports = { geocode, geocodeCol, reverseGeocode, geocodeSuggest, suggestionsGeopf, communeCandidates, looksLikeFrance, isColQuery, pickFeature, pickNominatimFeature, normName };
