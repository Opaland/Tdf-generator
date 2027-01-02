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
    cles: { element: ['year', 'stages', 'points', 'placed', 'checked', 'within'] },
  },
  {
    nom: 'itinerary-<année>.json', motif: /^itinerary-\d{4}\.json$/,
    role: 'Parcours d’une édition, village par village, transcrit des profils officiels publiés (1947, 1948, 1949 et 1950 : d’un itinéraire publié par un site tiers, étapes marquées `source_kind: "itineraire"`, sans altitude ; source citée par étape), avec son palmarès et ses liens externes (Wikidata).',
    champs: '`{ year, liens, palmares, precedente, suivante, source_etapes?, traces?, stages: [{ key, depart, arrivee, distance_km, source_url, check, points, note, placed, date?, vainqueur?, type?, circuit_km?, partial?, source_kind? }] }`. `precedente`, `suivante` : années des éditions transcrites voisines, ou null. `traces: true` : l’édition a un fichier `trace-<année>.json`. `distance_km` d’une étape : null quand un seul lieu est transcrit. `note` : mesures et réserves de la transcription, sans les renvois internes du dépôt. `type` d’une étape : plaine, accidentée, montagne, clm, clm par équipes, demi-étape ou le libellé de la source, lu dans la même page à l’import ; absent sans donnée. `date` (AAAA-MM-JJ) et `vainqueur` d’une étape : lus dans la page Wikipédia (en) de l’édition, citée par `source_etapes` (CC BY-SA), absents sans correspondance sûre ; `vainqueur` : `{ coureurs: [{ nom, pays, id? }], retiree? }` (`id` : élément Wikidata de la fiche du coureur, absent quand les sources ne s’accordent pas ; plusieurs coureurs : arrivée partagée ; `retiree: true` : victoire retirée depuis, d’après Wikidata, CC0) ou `{ equipe }` pour un contre-la-montre par équipes. `distance_km` : longueur imprimée sur le profil quand la transcription la donne, sinon le km du dernier point (arrivée), lui-même parfois non lu avec certitude. `circuit_km` : km d’entrée sur un circuit final. `points[]` : `{ label, km, km_printed, kind, altitude_m, altitude_doubtful, placed, lat, lon, category?, col_id?, at_village? }` — `km_printed: false` : km non lu avec certitude sur le profil (mesuré à l’échelle, posé sur une graduation, illisible ou approché) ; `kind` : ville, lieu-dit, côte, col ; `category` : catégorie imprimée (null si non imprimée ou illisible) ; `placed: false` : point sans position propre sur la carte. `check` : écart du tracé routé (`trace-<année>.json`) quand l’étape en a un, sinon contrôle par routage de la transcription ; null si l’étape n’est pas contrôlée ou si le tracé en couvre moins de la moitié ; `depart_exclu: true` : le premier tronçon depuis le km 0 n’est pas compté ; `{ routed_km, profile_km, delta_pct, tolerance_pct, coverage_pct, within, car_legs }` — `profile_km` : km du profil entre le premier et le dernier point routables (circuit final exclu), écart = (km routés − profile_km) ÷ profile_km, tolérance par défaut ±5 %, `coverage_pct` : part de l’étape contrôlée. `liens` : `{ qid, liens: [{ libelle, url, note? }] }`, pages de l’édition ailleurs (Wikipédia, Commons, Wikidata, ProCyclingStats et FirstCycling en liens seulement), identifiants lus dans Wikidata (CC0) ; `qid: null` et `liens: []` sans correspondance Wikidata. `palmares` : `{ qid, source, lignes: [{ cle, libelle, coureur?: { qid, nom, url }, vacant? }] }` ou null sans donnée — vainqueur, 2e, 3e, meilleur grimpeur, classement par points, meilleur jeune, lus dans Wikidata (CC0) ; `vacant: true` : place déclarée vacante, jamais comblée par le suivant.',
    cles: { racine: ['year', 'liens', 'palmares', 'stages', 'precedente', 'suivante'], facultatives: ['source_etapes', 'traces'], element: ['key', 'depart', 'arrivee', 'distance_km', 'source_url', 'check', 'points', 'placed'] },
  },
  {
    nom: 'trace-<année>.json', motif: /^trace-\d{4}\.json$/,
    role: 'Tracé routé de chaque étape transcrite d’une édition : la route d’aujourd’hui entre les lieux placés du profil, calculée par BRouter (données © les contributeurs d’OpenStreetMap, ODbL ; relief SRTM). Ce n’est pas le tracé officiel de l’époque. Absent tant que l’édition n’est pas tracée.',
    champs: '`{ annee, profil, tolerance_m, pas_alt_m, etapes: { "<clé d’étape>": { e, km, ligne, lieux, rangs, lieux_km, etats, alt, alt_trous?, d_plus, ecarts?, circuit?, le } } }`. `profil` : profil de routage BRouter. `ligne` : polyligne encodée (algorithme des polylignes de Google, précision 1e-5 degré, latitude puis longitude), simplifiée sans s’écarter de plus de `tolerance_m` mètres de la route calculée. `km` : longueur du tracé. `lieux` : rang, dans `points` de `itinerary-<année>.json`, de chaque lieu relié ; `rangs` : rang du même lieu dans la ligne décodée ; `lieux_km` : son km le long du tracé. `etats` : un chiffre hexadécimal par tronçon entre deux lieux reliés voisins, somme de 1 (un lieu non placé est sauté), 2 (routé en voiture par OSRM, BRouter refusant la route ; sans altitude), 4 (longueur routée loin du km imprimé ; jamais posé sur le tronçon parti du km 0, le départ réel étant souvent hors de la ville : le site le montre pourtant incertain quand la route fait au moins 40 % de plus ou 30 % de moins que le km imprimé, avec au moins 15 km d’écart) et 8 (route du profil voiture de BRouter, `car-vario`, sans autoroute ni voie express, retenue parce que plus proche du km imprimé que celle du profil vélo) ; 0 : rien à signaler. `alt` : altitudes en mètres tous les `pas_alt_m` mètres depuis le départ, la dernière à l’arrivée, en écarts successifs encodés comme la polyligne (précision 1) ; `alt_trous` : plages `[premier rang, dernier rang]` de `alt` sans mesure, dont la valeur n’est pas à lire. `d_plus` : dénivelé positif en mètres, par seuil de 10 m, hors plages sans mesure (partiel dès que `alt_trous` existe ; null sans aucune altitude). `ecarts` : `{ "<rang du lieu dans lieux>": mètres }` pour les lieux que la route calculée n’atteint pas (plus de 150 m). `circuit: true` : le circuit final de l’étape n’est pas tracé. `e` : empreinte de la transcription tracée (positions, rangs, km, lieux sautés, circuit) ; `le` : date du calcul. Une étape dont la transcription a changé depuis son tracé n’est pas publiée, ni une étape dont le tracé fait moins de 70 % ou plus de 140 % des km imprimés entre son premier et son dernier lieu reliés, ni une étape qui laisse plus de 100 km à vol d’oiseau sans lieu placé.',
    cles: { racine: ['annee', 'profil', 'tolerance_m', 'pas_alt_m', 'etapes'] },
  },
  {
    nom: 'vue-ensemble.json', motif: /^vue-ensemble\.json$/,
    role: 'Tous les tracés routés à jour, simplifiés pour la carte d’ensemble, et la couverture de chaque année depuis 1903 (données © les contributeurs d’OpenStreetMap, ODbL). Routes d’aujourd’hui, pas le tracé officiel.',
    champs: '`{ tolerance_m, precision, annees: [{ annee, total, tracees, manquantes: [clé d’étape], etapes: [[clé d’étape, latitudes, longitudes]], sans_tour? }] }` — `total` : étapes au programme (prologue et demi-étapes comptés chacun) ; `tracees` : étapes tracées, seules dessinées ; `manquantes` : étapes transcrites sans tracé à jour ; latitudes et longitudes : entiers (degrés × `precision`) en écarts successifs, encodés comme `alt` de `trace-<année>.json` ; ligne à moins de `tolerance_m` mètres du tracé, à l’arrondi près.',
    cles: { racine: ['tolerance_m', 'precision', 'annees'], element: ['annee', 'total', 'tracees', 'manquantes', 'etapes'] },
  },
  {
    nom: 'victoires-pays.json', motif: /^victoires-pays\.json$/,
    role: 'Victoires d’étape par pays et par décennie, éditions masculines depuis 1903, lues dans Wikidata (CC0) et recoupées avec la Wikipédia anglaise (CC BY-SA).',
    champs: '`{ source, lu, decennies, pays: [{ qid, nom, total, decennies: { "1900": n } }], total, equipes: { total, decennies }, ambigues: [{ annee, etape, coureur: { qid, nom }, pays: [{ qid, nom }] }], exclues: [{ annee, etape, motif, coureur }], recoupement: { source, lu, pays: [{ code, qid, nom, wikipedia, wikidata, annees: [{ annee, wikipedia, wikidata, cause }] }] } }` — nationalité : « pays pour le sport » (P1532), sinon nationalité (P27), à la date de la victoire, telle que Wikidata la donne le jour `lu` ; `ambigues` : plusieurs pays possibles, victoire non attribuée ; `equipes` : contre-la-montre par équipes gagnés par une équipe, comptés à part ; `exclues` : `motif` « dechue » (déclassement inscrit dans Wikidata) ou « sans-vainqueur » (étape annulée ou neutralisée) ; ex aequo : chaque vainqueur compte ; `cause` d’un écart de recoupement : « ambigue », « clm-equipes », « ex-aequo », ou null si aucune ne l’explique.',
    cles: { racine: ['source', 'lu', 'decennies', 'pays', 'total', 'equipes', 'ambigues', 'exclues', 'recoupement'] },
  },
  {
    nom: 'departements.json', motif: /^departements\.json$/,
    role: 'Carte des départements : années où chacun a accueilli un départ ou une arrivée, et années où un itinéraire transcrit le traverse. Contours IGN ADMIN EXPRESS (Licence Ouverte 2.0), villes Wikipédia (CC BY-SA).',
    champs: '`{ source: { titre, couche, url, licence, lu, traitement }, dessin: { largeur, hauteur }, editions: [année], detaillees: [année], partielles: [année], villes_hors_departement, villes_sans_position, lieux_douteux, departements: [{ code, nom, chemin, villes: [année], traverse: [année] }] }` — `editions` : éditions masculines disputées ; `detaillees` : celles dont l’itinéraire est transcrit, seules comptées dans `traverse` (`partielles` : moins d’étapes numérotées transcrites qu’au programme, ou une étape marquée partielle — prologue et demi-étape manquants non détectés ; une édition absente, partielle ou un lieu non imprimé n’est pas une absence de passage) ; `lieux_douteux` et `villes_sans_position` : venues non comptées faute de point sûr ; `chemin` : tracé SVG de la métropole, null outre-mer ; les deux comptes ne s’additionnent pas.',
    cles: { racine: ['source', 'dessin', 'editions', 'detaillees', 'partielles', 'villes_hors_departement', 'villes_sans_position', 'lieux_douteux', 'departements'] },
  },
  {
    nom: 'departements-lieux.json', motif: /^departements-lieux\.json$/,
    role: 'Lieux de passage cumulés des éditions détaillées (hommes), regroupés par case d’environ 6 km sur le dessin de la métropole de departements.json.',
    champs: '`{ dessin: { largeur, hauteur, case }, detaillees: [année], cases: [[x, y, nom, [année]]] }` — `x`, `y` : centre de la case dans le dessin ; `nom` : lieu le plus fréquent de la case ; seuls les lieux imprimés sur les profils et situés dans la métropole comptent : une case vide n’est pas une absence de passage.',
    cles: { racine: ['dessin', 'detaillees', 'cases'] },
  },
  {
    nom: 'premieres.json', motif: /^premieres\.json$/,
    role: 'Frise des « premières fois » du Tour, chacune avec la source lue qui l’affirme (texte rédigé par ÉtapeForge).',
    champs: '`{ entrees: [{ id, annee, etape, titre, texte, source, lu, liens: [{ libelle, href }] }] }` — `source` : URL https de la source lue (Wikipédia surtout), `lu` : date de lecture ; `etape` : clé d’étape ou null ; `liens` : pages du site qui existent (édition curée, étape transcrite, fiche de col).',
    cles: { racine: ['entrees'], element: ['id', 'annee', 'etape', 'titre', 'texte', 'source', 'lu', 'liens'] },
  },
  {
    nom: 'toit.json', motif: /^toit\.json$/,
    role: 'Toit de chaque édition depuis 1903 : le plus haut col des itinéraires transcrits, recoupé avec la liste de la Wikipédia anglaise (CC BY-SA, attribuée).',
    champs: '`{ source: { url, revision, licence, lu }, ecart_m, compte, annees: [{ annee, statut, notre: { col, col_id, altitude_m, source, etape } | null, wikipedia: { col, altitude_m, etape } | null }] }` — `statut` : « accord », « altitude différente » (plus de `ecart_m` mètres), « col différent », « sans altitude », « absent de Wikipédia » ou « non transcrite » ; `notre.source` : « profil » (altitude imprimée) ou « référentiel » (known_cols.json) ; `source` : page et révision de Wikipédia lues.',
    cles: { racine: ['source', 'ecart_m', 'compte', 'annees'], element: ['annee', 'statut', 'notre', 'wikipedia'] },
  },
  {
    nom: 'femmes.json', motif: /^femmes\.json$/,
    role: 'Tour de France Femmes depuis 2022 : étapes et vainqueures (Wikipédia en anglais, CC BY-SA, attribuée), podium et maillots (Wikidata, CC0). Les courses féminines antérieures n’y sont pas.',
    champs: '`{ libelles: { classement: libellé }, editions: [{ annee, debut, fin, distance_km, source, wikidata, palmares: [{ cle, libelle, nom, id }], etapes: [{ numero, date, depart, arrivee, distance_km, vainqueure: { nom, pays, id } | null }] }], coureuses: [{ id, nom, autres?, victoires, tours, etapes: [[année, étape]], palmares: [[année, classement]] }] }`',
    cles: { racine: ['libelles', 'editions', 'coureuses'] },
  },
  {
    nom: 'coureurs.json', motif: /^coureurs\.json$/,
    role: 'Coureurs du palmarès ou vainqueurs d’étape du Tour masculin : victoires d’étape et places au palmarès de chacun, lues dans Wikidata (CC0), jointes par l’élément Wikidata du coureur. Ni temps, ni classement complet, ni nationalité.',
    champs: '`{ source: { url, licence, lu }, compte: { coureurs, vainqueurs_etape, sans_victoire, victoires, dechues, sans_nom }, transcrites: [année], recoupement: { concordantes, ecarts: [{ annee, etape, id, wikidata, nous }] }, coureurs: [{ id, nom, autres?, victoires, tours, premiere, derniere, palmares: [{ cle, libelle, annees }], etapes: [{ annee, etape, cle? }] }] }` — `id` : élément Wikidata ; `autres` : alias français ou anglais de Wikidata, non vérifiés, pour la recherche seulement ; `tours` : victoires au classement général ; `cle` : présente quand l’étape est transcrite (lien vers `edition.html`) ; `transcrites` : années citées dont l’édition a sa page ; `recoupement` : victoires dont notre liste d’étapes (Wikipédia) donne le même vainqueur à l’étape du même numéro, et les autres (`nous` : le ou les noms de notre liste, `null` si l’étape n’y est pas retrouvée) ; victoire déchue non comptée (`dechues`).',
    cles: { racine: ['source', 'compte', 'transcrites', 'recoupement', 'coureurs'] },
  },
  {
    nom: 'villes-etapes.json', motif: /^villes-etapes\.json$/,
    role: 'Villes-étapes du Tour depuis 1903 : départs, arrivées et accueils de chaque ville, tirés de la liste des étapes, recoupés avec la Wikipédia anglaise (CC BY-SA, attribuée).',
    champs: '`{ source: { titre, url, revision, lu, licence }, compte: { villes, exclus_douteux, exclus_lieux, ambigues }, exclus: [{ nom, points: [{ annee, etape, role }] }], recoupement: [{ nom, wikipedia, id, nous, ecart }], villes: [{ id, nom, noms, alias?, dep, lat, lon, ambigu, departs, arrivees, accueils, accueils_femmes, premiere, derniere, etapes: [{ annee, etape, role, prologue?, femmes?, transcrite? }] }] }` — booléens présents seulement quand vrais ; `accueils` : départs et arrivées du Tour masculin, une arrivée suivie du départ de l’étape suivante au même lieu, ou le départ et l’arrivée d’un circuit, comptant une fois (méthode de Wikipédia) ; `premiere`/`derniere` : années de toutes les venues, Tour Femmes compris ; `accueils_femmes` : même compte pour le Tour Femmes ; `alias` : anciens identifiants qui mènent à cette fiche ; points géocodés « douteux » exclus (`compte.exclus_douteux`), et nommés dans `exclus` avec leurs venues (`compte.exclus_lieux` lieux).',
    cles: { racine: ['source', 'compte', 'exclus', 'recoupement', 'villes'] },
  },
  {
    nom: 'chiffres.json', motif: /^chiffres\.json$/,
    role: 'Le Tour en chiffres, année par année depuis 1903 : distance, étapes, partants, arrivants, Grand Départ, cols et relief des éditions transcrites ; chaque série nomme sa source (Wikidata, CC0 ; liste des étapes ; itinéraires transcrits ; tracés calculés, © OpenStreetMap, ODbL).',
    champs: '`{ sources: { wikidata, etapes, itineraires, traces }, seuil_ecart_pct, compte: { editions, sans_tour, ecarts, grands_departs_etranger, grand_depart_inconnu }, annees: [{ annee, tour } | { annee, tour, qid, distance_wikidata, distance_etapes, ecart_pct, etapes, partants, arrivants, grand_depart: { nom, pays, france } | null, transcrite, cols?, cotes?, etapes_transcrites?, etapes_partielles?, denivele_km?, km_traces?, etapes_tracees? }], montagneuses: [{ annee, etape, nom, km, d_plus, partiel, incertain }] }` — `tour: false` pour une année sans Tour (1915-1918, 1940-1946) ; `distance_etapes` : somme des distances des étapes, null si l’une manque ; `ecart_pct` : écart à la distance Wikidata, présent seulement au-delà de `seuil_ecart_pct` (sinon null) ; `cols`/`cotes`/`etapes_transcrites`/`etapes_partielles` : seulement pour une édition transcrite (étapes comptées par numéro, demi-étapes une fois) ; `denivele_km` (mètres de dénivelé positif par km mesuré), `km_traces` (km dont l’altitude est connue), `etapes_tracees` : seulement si 80 % au moins de la distance est mesurée ; `montagneuses` : les vingt étapes tracées au plus fort dénivelé, hors celles dont la route s’éloigne de plus de 10 % des km imprimés (`partiel: true` : dénivelé minimal ; `incertain: true` : un col ou une côte du profil n’est pas placé, ou un tronçon contredit le km imprimé) ; `compte.grand_depart_inconnu` : années dont Wikidata ne situe pas le Grand Départ.',
    cles: { racine: ['sources', 'seuil_ecart_pct', 'compte', 'annees', 'montagneuses'] },
  },
  {
    nom: 'passages.json', motif: /^passages\.json$/,
    role: 'Index des lieux de passage du Tour (recherche « passé chez moi »).',
    champs: '`{ years, stages, stage_names: { "année/étape": "départ → arrivée" }, places: [[nom, lat, lon, type, [[année, étape, km, kmImprimé], …], page], …] }` — `years` : éditions indexées ; `stages` : nombre d’étapes indexées ; `kmImprimé` vaut 1 si le km est lu avec certitude sur le profil, 0 sinon ; `page` (absente pour un lieu sans page) : identifiant de sa page à lire, `partage/lieu-<page>.html`.',
    cles: { racine: ['years', 'stages', 'stage_names', 'places'] },
  },
  {
    nom: 'reconstitutions.json', motif: /^reconstitutions\.json$/,
    role: 'Pour chaque étape d’une édition transcrite, l’identifiant de sa fiche de reconstitution routée (`stage-<id>.json`). L’itinéraire transcrit du profil fait référence ; la reconstitution est un tracé indicatif, calculé à part.',
    champs: '`{ "<année>": { "<étape>": id } }` — `<étape>` : clé de l’étape dans `itinerary-<année>.json` (« 16 », « 12a ») ; une étape sans fiche est absente.',
  },
  {
    nom: 'telecharger.json', motif: /^telecharger\.json$/,
    role: 'Manifeste des données ouvertes à télécharger (CSV, GeoJSON), servies dans le même dossier : licence, source et date de chaque fichier.',
    champs: '`{ exclus, fichiers: [{ nom, titre, note, lignes, octets, colonnes, liens: [{ texte, url }], licence, source, date }] }` — `liens` : textes des licences et pages des sources ; `nom` : fichier de `data/` (`etapes.csv`, `villes-etapes.csv`, `villes-etapes.geojson`, `chiffres.csv`, `palmares.csv`, `victoires-pays.csv`, `vainqueurs-etapes.csv`) ; `colonnes` : en-têtes du CSV, ou propriétés de chaque point du GeoJSON ; `exclus` : ce qui n’est pas proposé au téléchargement, et pourquoi. CSV en UTF-8, séparateur virgule ; une position jugée douteuse est laissée vide.',
    cles: { racine: ['exclus', 'fichiers'] },
  },
  {
    nom: 'recherche.json', motif: /^recherche\.json$/,
    role: 'Index de la recherche unique de l’en-tête : éditions transcrites, étapes, villes-étapes, cols et côtes, coureurs, lieux traversés, tirés des autres fichiers.',
    champs: '`{ compte: { editions, etapes, villes, cols, coureurs, femmes, coureuses, lieux }, editions: [année, …], etapes: [["année/étape", "départ → arrivée"], …], villes: [[id, nom, département, accueils, [autres noms]], …], cols: [[id, nom, type, passages, [autres noms], "année/étape …", arrivées?], …], coureurs: [[id, nom, victoires d’étape, Tours gagnés, [autres noms]?], …], lieux: [[nom, passages], …] }` — `villes` : identifiants de `villes-etapes.json` ; `coureurs` : identifiants de `coureurs.json` ; `cols` : identifiants de `cols-history.json` ; `accueils` : venues du Tour masculin (0 : Tour Femmes seulement) ; autres noms d’un col : `autres_noms` et libellés imprimés de ses passages ; `arrivées` : venues du col où l’étape s’est terminée (0 ou absent : aucune) ; `lieux` : noms des lieux de `passages.json` qu’aucune fiche de col ne porte, un par nom, passages des homonymes additionnés.',
    cles: { racine: ['compte', 'editions', 'etapes', 'villes', 'cols', 'coureurs', 'femmes', 'coureuses', 'lieux'] },
  },
  {
    nom: 'cols-history.json', motif: /^cols-history\.json$/,
    role: 'Cols et côtes des éditions transcrites, avec chaque passage.',
    champs: '`{ years, first, last, no_tour, cols: [{ id, name, kind, lat?, lon?, at_village?, alias?, autres_noms?, altitude_ref_m?, montees?: [[longueur_km, pente_moyenne, dureté], …], passages: [{ year, stage, km, km_printed, altitude_m, category, label?, arrivee?, premier_au_sommet?: { nom, pays, source } }], arrivees: [{ year, stage, altitude_m, category }] }] }` — `arrivees` (fiches de col seulement, toujours vide pour une côte) : étapes dont le point d’arrivée, transcrit ni comme col ni comme côte, porte le nom de la fiche (même position à 5 km près quand les deux en ont une) ou, à défaut, se trouve à moins de 100 m de cette seule fiche, et où le col n’est pas déjà relevé ; comptées à part des `passages` ; `arrivee: true` sur un passage : le col est le dernier point de l’étape, c’est aussi une arrivée ; `altitude_ref_m` : altitude du référentiel des cols, quand un profil en imprime une à moins de 30 m ; `alias` : anciens identifiants de fiches réunies à celle-ci parce qu’elles désignent le même lieu sous un autre libellé (table `pipeline/data/cols_alias.json`, un motif par réunion), `autres_noms` : ces libellés, et `label` sur un passage : le libellé de son profil quand il n’est pas le nom de la fiche ; `years` : éditions transcrites, de `first` à `last` ; `no_tour` : années sans Tour ; `lat`/`lon` absents pour un col non placé ; `at_village: true` : côte placée au village éponyme, la position n’est pas celle du sommet ; `category` : catégorie imprimée sur le profil de cette édition (« HC », « 1 » à « 4 »), null si non imprimée ou illisible ; `premier_au_sommet` : présent seulement pour le passage qui fut le toit de son édition, d’après la Wikipédia anglaise (CC BY-SA 4.0, `source`) : son absence ne dit rien.',
    cles: { racine: ['years', 'first', 'last', 'no_tour', 'cols'] },
  },
  {
    nom: 'recits-<année>.json', motif: /^recits-\d{4}\.json$/,
    role: 'Récits d’étape et présentation d’une édition rédigés par Claude, un modèle d’IA, à partir des seuls faits transcrits, avec un contrôle automatique aux limites documentées (chaque nombre doit être un fait de même nature, chaque nom propre doit figurer dans les faits ; un nombre peut toutefois être rattaché au mauvais lieu).',
    champs: '`{ recits: { "<étape>": { text, model, generated_at } }, edition: { text, model, generated_at } | null }` — `edition` : présentation de l’édition (issue #677), même origine et même contrôle ; seulement les textes dont les faits n’ont pas changé depuis la rédaction ; `{}` et null sans texte ; `comparaison` : différences calculées (sans rédaction) avec l’édition précédente si elle est transcrite (issue #680) — `{ edition, precedente, transcriptions: { "<année>": { etapes_numerotees_transcrites, etapes_numerotees_au_programme, complete } }, villes_etapes: { nombre, nombre_precedente, nouvelles, absentes, communes }, cols: { nombre, nombre_precedente, nouveaux, absents, communs } } | null` ; `comparaison_texte` : ces différences mises en mots par Claude (issue #680), même origine et même contrôle, `{ text, model, generated_at } | null`.',
    cles: { racine: ['recits', 'edition', 'comparaison', 'comparaison_texte'] },
  },
  {
    nom: 'communes-traversees.json', motif: /^communes-traversees\.json$/,
    role: 'Communes de France métropolitaine traversées par les étapes tracées (trace-<année>.json), y compris celles qu’aucun profil n’imprime.',
    champs: '`{ source, date, traces, etapes: ["année/étape", …], communes: [[code INSEE, nom, lat, lon, [rang dans etapes, …], [rang, …]?], …] }` — toutes les communes y figurent : liste vide, aucune étape tracée n’y passe. Traversée : au moins 200 m de la route calculée dans les limites actuelles de la commune ; les étapes qui n’y passent que par un tronçon incertain (km imprimé contredit, ou repli OSRM) sont dans le sixième élément, présent seulement s’il y en a. La route est celle d’aujourd’hui entre les lieux transcrits, pas la route d’époque : une commune voisine a pu être traversée à la place. `date` : lecture des contours ; `traces` : empreinte des tracés croisés.',
    cles: { racine: ['source', 'date', 'traces', 'etapes', 'communes'] },
  },
  {
    nom: 'montees-<id>.json', motif: /^montees-[a-z0-9][a-z0-9-]*\.json$/,
    role: 'Montées d’un col (`<id>` : identifiant de cols-history.json, dont `montees` résume chaque versant, le plus dur d’abord ; dureté : dénivelé² ÷ longueur), lues sur le relief des étapes tracées (trace-<année>.json). Seulement les cols dont une montée est sûre.',
    champs: '`{ id, versants: [{ depuis, par, apres, longueur_km, denivele_m, pente_moyenne, pente_max_km, categorie, pied_m, sommet_m, alts, passages: [{ year, stage }], tracee: { year, stage } }] }` — un versant réunit les passages dont la montée la plus courte part de la route de la plus longue ; le plus emprunté d’abord. `alts` : altitudes en mètres au pied, puis à chaque km, puis au sommet (le dernier intervalle fait de 500 à 1 400 m). `pente_max_km` : pente du km le plus raide. `categorie` : calculée (longueur × pente), pas imprimée. `depuis` : village transcrit à moins de 1,5 km du pied, ou null ; `par` : à défaut, premier village (sinon col) transcrit à moins de 1 km de la montée, ou null ; `apres` : à défaut, col franchi à moins de 6 km avant le pied, ou null. `tracee` : étape dont la route donne le profil (la montée de longueur médiane du versant). Pied : point de l’approche qui rend maximal le dénivelé au carré divisé par la longueur. Relief SRTM le long des routes d’aujourd’hui ; un sommet à plus de 60 m de l’altitude imprimée est écarté, comme une montée dont un km dépasse 15 % (erreur du relief).',
    cles: { racine: ['id', 'versants'] },
  },
  {
    nom: 'recit-col-<id>.json', motif: /^recit-col-[a-z0-9][a-z0-9-]*\.json$/,
    role: 'Histoire d’un col d’au moins 3 passages transcrits (`<id>` : identifiant de cols-history.json), même origine et même contrôle que recits-<année>.json.',
    champs: '`{ recit: { text, model, generated_at } | null }` — null sans texte, ou si les passages du col ont changé depuis la rédaction (issue #678).',
    cles: { racine: ['recit'] },
  },
  {
    nom: 'recits-communes.json', motif: /^recits-communes\.json$/,
    role: 'Communes qui ont un texte « le Tour chez moi » à jour (issue #679), pour les retrouver dans passages.json.',
    champs: '`{ "<id>": [nom, lat, lon] }` — nom et position du lieu, identiques à ceux de `passages.json` ; `{}` sans texte.',
  },
  {
    nom: 'recit-commune-<id>.json', motif: /^recit-commune-[a-z0-9][a-z0-9-]*\.json$/, facultatif: true,
    role: 'Texte « le Tour chez moi » d’une commune traversée par au moins 3 éditions transcrites, même origine et même contrôle que recits-<année>.json.',
    champs: '`{ recit: { text, model, generated_at } }`.',
    cles: { racine: ['recit'] },
  },
  {
    nom: 'recit-<id>.json', motif: /^recit-\d+\.json$/, facultatif: true,
    role: 'Récit d’une étape reconstituée (même origine et même contrôle que recits-<année>.json).',
    champs: '`{ narrative: { text, model, generated_at } }`.',
  },
  {
    nom: 'stages.json', motif: /^stages\.json$/,
    role: 'Étapes reconstituées sur le réseau routier actuel (liste).',
    champs: '`[{ id, name, date, stage_type, state, stage_order, official_distance_km, generated_distance_km, total_ascent_m, edition_id, edition_name, edition_year, … }]` — étapes générées seulement ; `official_distance_km` : distance donnée par Wikipédia (en), corrigée quand une source est citée, vide ou null pour une étape créée à la main ; `generated_distance_km` : longueur de la reconstitution routée, qui n’est pas le parcours d’époque.',
    cles: { element: ['id', 'name', 'date', 'stage_type', 'state', 'official_distance_km', 'generated_distance_km', 'total_ascent_m', 'edition_id'] },
  },
  {
    nom: 'stage-<id>.json', motif: /^stage-\d+\.json$/,
    role: 'Fiche complète d’une étape reconstituée.',
    champs: '`{ stage, edition, waypoints, track, samples, climbs, descents, kmAnalysis, fauxPlats, confidence, extremites, pain, itineraire?, cle_etape?, recit?, victoire_retiree? }` — `recit` : `true` quand `recit-<id>.json` existe — `victoire_retiree` : nom du coureur dont Wikidata (CC0) déclare la victoire retirée sur cette étape — `extremites` : départ ou arrivée du tracé à plus de 10 km de sa position vérifiée, `[{ role, lieu, km }]` — `samples` : `{ colonnes, lignes }`, chaque ligne étant un échantillon dans l’ordre de `colonnes` (`dist_m`, `lat`, `lon`, `ele_raw_m`, `ele_smooth_m` ; distance en mètres depuis le départ, altitudes en mètres) ; coordonnées à 5 décimales, soit un mètre ; `climbs[]` : côtes détectées sur le profil reconstitué (`category` calculée par le score longueur × pente, pas la catégorie imprimée) ; `itineraire` : `{ year, key }` de l’itinéraire transcrit de la même étape, s’il existe ; `cle_etape` : numéro de l’étape dans son édition, demi-étapes distinguées (« 12a »), absent hors d’une édition du Tour.',
    cles: { racine: ['stage', 'edition', 'waypoints', 'track', 'samples', 'climbs', 'descents', 'kmAnalysis', 'fauxPlats', 'confidence', 'extremites', 'pain'], facultatives: ['itineraire', 'cle_etape', 'recit', 'victoire_retiree'] },
  },
  {
    // Pas un JSON : hors du contrôle « chaque .json publié est décrit ».
    nom: 'etape-<id>.gpx', motif: /^etape-\d+\.gpx$/, facultatif: true,
    role: 'Tracé GPX téléchargeable d’une étape reconstituée (issue #684).',
    champs: 'GPX 1.1 : points de passage (`wpt`), tracé simplifié (écart d’environ 10 m au plus à l’horizontale et 5 m en altitude, au plus 4000 points ; tolérance réellement appliquée écrite dans `metadata/desc`), un segment par portion continue ; métadonnées : édition, nature du tracé (reconstitution ou trace enregistrée), écart à la distance officielle, source de la liste des étapes.',
  },
  {
    nom: 'climbs.json', motif: /^climbs\.json$/,
    role: 'Catalogue des côtes détectées sur les étapes reconstituées.',
    champs: '`{ colonnes, lignes, etapes, editions }` — chaque ligne est un tableau dans l’ordre de `colonnes` ; `etapes` et `editions` donnent les noms par identifiant.',
    cles: { racine: ['colonnes', 'lignes', 'etapes', 'editions'] },
  },
  {
    nom: 'climbs-stage-<id>.json', motif: /^climbs-stage-\d+\.json$/,
    role: 'Profil kilomètre par kilomètre des côtes d’une étape reconstituée.',
    champs: '`{ "<id de côte>": [{ fromM, toM, ele0, ele1, gradient }] }` — blocs de 1 km : `fromM`, `toM` en mètres depuis le départ de l’étape, altitudes en mètres, pente en %.',
  },
  {
    nom: 'editions.json', motif: /^editions\.json$/,
    role: 'Éditions reconstituées (liste).',
    champs: '`[{ id, year, name, category, source, stage_count, done_count, curated_stage_count, far_stage_count, … }]` — `curated_stage_count` : étapes dont au moins un point de passage vient d’un parcours sourcé ; `far_stage_count` : étapes reconstituées à plus de 20 % de la distance officielle (tracé peu fiable).',
    cles: { element: ['id', 'year', 'name', 'stage_count', 'done_count', 'curated_stage_count', 'far_stage_count'] },
  },
  {
    nom: 'edition-<id>.json', motif: /^edition-\d+\.json$/,
    role: 'Une édition reconstituée et ses étapes.',
    champs: '`{ id, year, name, category, source, is_custom, created_at, stage_count, done_count, curated_stage_count, far_stage_count, stages: [ … ] }` — `category` : « hommes » ou « femmes » ; `is_custom` : 1 pour une édition créée dans l’éditeur, 0 pour une édition historique ; `stage_count`/`done_count` : étapes de l’édition et étapes générées ; toutes les étapes de l’édition, générées ou non (`state`), avec plus de champs que stages.json (contrôles, source, indices de lieu…).',
    cles: { racine: ['id', 'year', 'name', 'category', 'source', 'is_custom', 'created_at', 'stage_count', 'done_count', 'curated_stage_count', 'far_stage_count', 'stages'] },
  },
  {
    nom: 'mapdata-<id>.json', motif: /^mapdata-\d+\.json$/,
    role: 'Carte d’une édition reconstituée : tracé, profil et côtes de chaque étape.',
    champs: '`{ edition, stages: [{ stage, waypoints, track, profile, climbs, kmAnalysis }] }` — tracé simplifié à 500 points et profil à 200 échantillons par étape, pour la carte.',
    cles: { racine: ['edition', 'stages'] },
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

// Résumé fidèle à NOTICE.md, réserves comprises (relecture adverse : un
// résumé pour des machines qui réutilisent ne doit pas affirmer plus).
const LICENCE = 'Code : licence MIT. Données : chacune sous sa propre licence, détaillée dans NOTICE.md '
  + `(${DEPOT}/blob/main/NOTICE.md). Listes d’étapes, villes et distances issues de Wikipédia : CC BY-SA `
  + '(attribution et partage dans les mêmes conditions) ; premiers au sommet (cols-history.json) de la Wikipédia anglaise, CC BY-SA 4.0. Coordonnées : IGN/Géoplateforme et © OpenStreetMap '
  + 'contributors (ODbL ; portée exacte des obligations à confirmer). Villages et km transcrits des profils publiés '
  + 'par le Dico du Tour (faits seuls, profil cité par lien ; statut de cette compilation à confirmer avec la source) ; 1947, 1948, 1949 et 1950 : d’un itinéraire publié par memoireducyclisme.fr (lieux et km seuls, cité par lien). '
  + 'Palmarès et liens externes des éditions : Wikidata (CC0). Victoires d’étape par pays : Wikidata (CC0), recoupées avec la Wikipédia anglaise (CC BY-SA). '
  + 'Récits : textes générés par Claude à partir de ces faits. Site indépendant, non affilié à ASO ni au Tour de France.';

/** llms.txt (format llmstxt.org : titre, résumé, sections de liens). */
function llmsTxt(attributions, { premiere, derniere, site = SITE } = {}) {
  const l = [];
  const url = (chemin) => `${site}${chemin}`;
  const annees = premiere && derniere ? ` de ${premiere} à ${derniere}` : '';
  l.push('# ÉtapeForge — le Tour de France, étape par étape');
  l.push('');
  l.push(`> Les parcours du Tour de France transcrits village par village${annees} à partir des profils publiés (1947, 1948, 1949 et 1950 : d’un itinéraire publié par un site tiers), et des étapes reconstituées sur le réseau routier actuel depuis 1903. Les km imprimés sur les profils et les km reconstitués sont toujours distingués ; l’écart entre les deux est affiché, jamais masqué.`);
  l.push('');
  l.push(`Site : ${site}`);
  l.push(`Code source : ${DEPOT}`);
  l.push('');
  l.push('## Licence et attributions');
  l.push('');
  l.push(LICENCE);
  if (attributions) { l.push(''); l.push(`Attributions : ${attributions}`); }
  l.push('');
  // Pages complètes, lisibles sans JavaScript (story 50.1, issue #961).
  l.push('## Pages à lire (HTML, sans JavaScript)');
  l.push('');
  l.push(`- [partage/index.html](${url('partage/index.html')}): sommaire de toutes les éditions transcrites et de tous les cols et côtes, en liens`);
  l.push('- partage/edition-<année>.html: une édition entière — étapes, dates, vainqueurs, écart du contrôle, puis chaque étape village par village (km, altitudes imprimés)');
  l.push(`- [partage/lieux.html](${url('partage/lieux.html')}): sommaire des villes et lieux-dits traversés au moins deux fois, par ordre alphabétique`);
  l.push('- partage/lieu-<id>.html: « Le Tour de France à <commune> » — chaque passage relevé sur un profil officiel (1947, 1948, 1949 et 1950 : un itinéraire publié par un site tiers), avec l’étape et le kilomètre');
  l.push('- partage/col-<id>.html: un col ou une côte — passages et arrivées d’étape, édition par édition, liés à l’étape concernée');
  l.push('');
  l.push('## Données (JSON, CSV et GeoJSON, lecture seule)');
  l.push('');
  l.push(`- [data/SCHEMA.md](${url('data/SCHEMA.md')}): champs et unités de chaque fichier`);
  l.push('');
  // Un nom à motif (itinerary-<année>.json) n'est pas un lien : un fichier
  // par année ou par identifiant, listé dans l'index correspondant.
  for (const f of FICHIERS) l.push(`- ${f.nom.includes('<') ? `data/${f.nom}` : `[data/${f.nom}](${url(`data/${f.nom}`)})`}: ${f.role}`);
  l.push('');
  l.push('## Méthode');
  l.push('');
  l.push(`- [Méthode et glossaire](${url('methode.html')}): sources, reconstitution, écart et tolérance, couverture, catégories, récits rédigés par Claude.`);
  l.push('');
  return l.join('\n');
}

/** data/SCHEMA.md : un paragraphe par fichier. */
function schemaMd() {
  const l = ['# Schéma des données publiées', '',
    'Fichiers JSON servis dans `data/`, en lecture seule (les CSV et le GeoJSON à télécharger sont décrits par `telecharger.json`). Distances en km sauf mention (`_m` : mètres), altitudes en mètres, pentes en %. '
    + '« Profil » : km et altitudes imprimés sur le profil officiel publié (1947, 1948, 1949 et 1950 : km d’un itinéraire publié par un site tiers, sans altitude) ; « reconstitution » : tracé recalculé sur le réseau routier actuel, '
    + 'qui n’est pas le chemin d’époque. Licences : NOTICE.md du dépôt.', ''];
  for (const f of FICHIERS) {
    l.push(`## ${f.nom}${f.facultatif ? ' (facultatif)' : ''}`, '', f.role, '', f.champs, '');
  }
  return l.join('\n');
}

module.exports = { FICHIERS, SITE, llmsTxt, schemaMd };
