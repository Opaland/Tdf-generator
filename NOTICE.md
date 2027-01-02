# NOTICE — licences des données

Le **code source** de ce dépôt est sous licence MIT (voir [`LICENSE`](./LICENSE)).

Cette licence MIT couvre le code : elle **ne s'applique pas** aux données
tierces qu'il embarque ou récupère, dont certaines restent sous leur propre
licence, distincte du code qui les traite.

## Données sous CC BY-SA (Wikipédia)

- **`pipeline/data/historic_routes.json`** : contient des points de passage
  (villes, cols, altitudes) reconstitués à partir des articles Wikipédia
  « *année* Tour de France » (CC BY-SA), recoupés avec des sources tierces
  citées dans le champ `notes` de chaque édition.
- **`pipeline/data/stage_towns.json`** : villes de départ et d'arrivée de
  chaque étape de chaque édition, extraites des articles Wikipédia anglais
  « *année* Tour de France » (CC BY-SA), avec des **coordonnées** issues de
  l'IGN/Géoplateforme (index des communes) et de Nominatim / OpenStreetMap
  (© OpenStreetMap contributors, ODbL) — construit par
  `scripts/build-stage-towns.js`, sert la recherche par lieu.
- **`frontend/icons/partage.png`** : image de partage du site, dessinée par
  `scripts/vignette-partage.js` à partir de `stage_towns.json` (CC BY-SA,
  coordonnées © IGN et © OpenStreetMap contributors) et des contours de
  départements de l'IGN (Licence Ouverte 2.0). CC BY-SA 4.0 ; sources
  écrites sur l'image.
- **`pipeline/data/stage_itineraries.json`** : villes et côtes traversées
  par une étape, avec leur kilomètre, **transcrites à la main** depuis les
  profils d'étapes publiés par le Dico du Tour (ledicodutour.com), chaque
  étape citant l'URL de son profil. Seuls des faits (noms de lieux,
  kilomètres) sont repris, jamais les images. Coordonnées : IGN/Géoplateforme
  et Nominatim / OpenStreetMap (ODbL), ajoutées par
  `scripts/geocode-itineraries.js`. **1947, 1948, 1949 et 1950, faute de profils** : lieux et
  kilomètres de l'itinéraire publié par memoireducyclisme.fr (un site tiers,
  page citée par étape, `source_kind: "itineraire"`), rien d'autre recopié.
- **`pipeline/data/traces/<année>.json`** : tracé routé de chaque étape
  transcrite, calculé par BRouter (brouter.de) entre les lieux de
  `stage_itineraries.json` — géométrie des routes **dérivée
  d'OpenStreetMap** (© les contributeurs d'OpenStreetMap, ODbL), altitudes
  du modèle de terrain SRTM servi par BRouter. Écrit par
  `scripts/tracer-itineraires.js` ; publié sur le site
  (`data/trace-<année>.json`) et dans les GPX fabriqués par la page
  d'édition, avec cette attribution.
- **`pipeline/fixtures/*.html`** : extraits capturés de pages Wikipédia,
  utilisés uniquement pour les tests hors-ligne (1903, 2025, 2026).
- **`pipeline/data/toit_wikipedia.json`** : toit (col, altitude, étape,
  premier au sommet) de chaque édition, relevé de la page « List of highest points reached in the
  Tour de France » de la Wikipédia anglaise (CC BY-SA 4.0, contributeurs de
  Wikipédia ; révision citée dans le fichier, sur `toit.html` et, pour chaque
  premier au sommet, sur `col.html` et dans `data/cols-history.json`), par
  `scripts/wikipedia-toit.js`.
- **`pipeline/data/villes_wikipedia.json`** : nombre d'accueils des villes
  qui ont reçu au moins 25 départs et arrivées, relevé de la section « Stage
  towns » de la page « Tour de France records and statistics » de la
  Wikipédia anglaise (CC BY-SA 4.0, contributeurs de Wikipédia ; révision
  citée dans le fichier et sur `villes.html`).
- Toute réutilisation de ces données spécifiques (pas le code qui les lit)
  doit respecter les termes de la licence
  [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/) — attribution
  et partage dans les mêmes conditions.

## Parcours annoncés (pages d'ASO)

- **`pipeline/data/parcours_annonces.json`** : villes, dates, distances et
  types d'étape des éditions annoncées et pas encore courues, relevés sur les
  pages officielles letour.fr et letourfemmes.fr (chaque étape cite la
  sienne), recoupés avec Wikipédia. Des faits, sans texte ni image d'ASO.
  Trois positions d'arrivée viennent d'OpenStreetMap (ODbL) et de l'IGN
  (citées dans le fichier).
  *Hypothèse de travail : les conditions d'ASO n'ont pas été lues.*

## Données sous CC0 (Wikidata)

- **`pipeline/data/edition_links.json`** : pour chaque édition, son
  identifiant Wikidata et les identifiants de ses pages ailleurs (articles
  Wikipédia, catégorie et carte Wikimedia Commons, ProCyclingStats,
  FirstCycling), lus dans Wikidata (CC0) par `scripts/build-edition-links.js`
  (issue #774). Ce ne sont que des liens : aucune donnée de ProCyclingStats
  ni de FirstCycling n'est reprise, et la carte n'est pas copiée (sa page
  Commons porte sa licence et ses auteurs).

- **`pipeline/data/palmares.json`** : palmarès de chaque édition
  (vainqueur, 2e, 3e, meilleur grimpeur, classement par points, meilleur
  jeune), avec le Q-id de chaque coureur, lu dans Wikidata (CC0) par
  `scripts/wikidata-palmares.js` (issue #767).
- **`pipeline/data/palmares_femmes.json`** : même relevé pour le Tour de
  France Femmes (Wikidata, CC0, option `--femmes`, issue #976). Les étapes
  de `femmes.html` viennent de `stage_towns.json` (Wikipédia, CC BY-SA).
- **`pipeline/data/chiffres_wikidata.json`** : distance, partants, arrivants
  et Grand Départ de chaque édition, lus dans Wikidata (CC0) par
  `scripts/wikidata-chiffres.js` (issue #770).
- **`pipeline/data/departements_contours.json`** : contours des 101
  départements, © IGN, ADMIN EXPRESS COG CARTO (dernière édition), Licence
  Ouverte 2.0, simplifiés par `scripts/contours-departements.js` (source et
  date de lecture dans le fichier et sur la page `departements.html`).
- **`pipeline/data/victoires_pays.json`** : victoires d'étape par pays et par
  année, lues dans Wikidata (CC0) par `scripts/wikidata-victoires-pays.js`
  (issue #777). Son champ `recoupement` reprend, pour quatre pays, le nombre
  de victoires par année du tableau « Stage wins per country » de l'article
  « Tour de France records and statistics » de la Wikipédia anglaise
  (CC BY-SA 4.0, contributeurs de Wikipédia ; révision citée par lien dans
  le fichier et sur la page `victoires.html`).
- **`pipeline/data/vainqueurs_etapes.json`** : victoires d'étape de chaque
  coureur, lues dans Wikidata (CC0) par `scripts/wikidata-vainqueurs.js`
  (issue #781). Rien d'autre sur un coureur que son nom et l'identifiant de
  son élément Wikidata : ni nationalité, ni date de naissance, ni temps.
- **`pipeline/data/coureurs_alias.json`** : autres noms des coureurs (alias
  français et anglais de Wikidata, CC0), lus par
  `scripts/wikidata-vainqueurs.js --alias` (issue #970). Ils servent à la
  recherche et ne sont pas affichés : un alias Wikidata n'est pas vérifié.
- **`pipeline/data/vainqueurs_liens.json`** : pour chaque nom de vainqueur
  d'étape écrit par Wikipédia, l'élément Wikidata du coureur (CC0), lu par
  `scripts/wikidata-liens-vainqueurs.js` (issue #1131).

- **`pipeline/data/premieres.json`** : frise des « premières fois » du Tour
  (issue #776). Titres et phrases rédigés par ÉtapeForge ; chaque entrée cite
  par lien la source lue qui affirme la première (Wikipédia, CC BY-SA, pour
  la plupart), sans en reprendre le texte.

## Autres données tierces (appelées à l'exécution)

Géocodage/routage/altimétrie ne sont pas versionnés dans ce dépôt — ils sont
interrogés à l'exécution et mis en cache localement chez l'utilisateur
(`data/etapeforge.sqlite`). Attribution affichée dans l'application et les
exports (voir `ATTRIBUTIONS` dans `backend/exports.js`) :

- © IGN/Géoplateforme (géocodage, altimétrie RGE ALTI, fonds PLANIGNV2)
- © OpenStreetMap contributors
- Routage : BRouter (brouter.de, routeur principal depuis le 31/08/2026), repli OSRM (router.project-osrm.org)
- Altimétrie hors France : opentopodata.org (EU-DEM)
- Géocodage hors France : Nominatim (OpenStreetMap)

**Exception — démo GitHub Pages** : `.github/workflows/pages.yml` →
`scripts/build-site.js` publie les étapes pré-générées (`data/stage-N.json` :
tracé, waypoints géocodés, profil altimétrique). Quand les APIs réelles sont
joignables à la publication, ce sont des données dérivées d'OpenStreetMap
(ODbL) et de l'IGN, redistribuées sous les attributions ci-dessus ; sinon
`pages.yml` retombe sur le simulateur hors-ligne et les tracés publiés sont
synthétiques (bandeau de la démo, `st.offline`). Le routeur effectif est
enregistré par étape (`tracks.router`) : les étapes restaurées depuis le
cache CI peuvent précéder la migration BRouter. Portée exacte des
obligations ODbL pour ces fichiers : à confirmer.

## Site public (GitHub Pages)

Points juridiques du § 5 de `docs/ETUDE-NETATMO-SITE-TOUR.md` (story 41.10,
issue #653).

- **Marque « Tour de France »** : elle appartient à Amaury Sport
  Organisation (ASO). Le site garde son propre nom (ÉtapeForge). Il
  n'utilise ni logo, ni charte graphique, ni maillot. Chaque page porte en
  pied « Site indépendant, non affilié à ASO ni au Tour de France ».
  *Hypothèse de travail : les conditions d'ASO n'ont pas été lues.*
- **Profils du Dico du Tour** (ledicodutour.com) : les itinéraires village
  par village en sont transcrits (noms de lieux, km, altitudes imprimées).
  Le site cite le profil de chaque étape par un lien. Il ne republie
  aucune image : le profil s'ouvre sur le site source. Le pied de chaque
  page nomme cette source. *Statut d'une compilation de faits tirée d'un
  site tiers : à confirmer avec le Dico du Tour avant une ouverture large.*
- **Itinéraires de 1947, 1948, 1949 et 1950** (memoireducyclisme.fr) : seuls les noms de lieux et
  les kilomètres sont repris, avec un lien vers la page de chaque étape ;
  aucune licence ni mention de droits n'a été vue sur les pages lues. *Même
  réserve que ci-dessus, à confirmer avec le site.*
- **Serveurs publics de routage**, appelés par le pipeline (jamais par le
  navigateur du visiteur). Pages lues le 01/12/2026 :
  - *OSRM, serveur de démonstration* (`router.project-osrm.org`, repli).
    Sa [politique d'usage](https://github.com/Project-OSRM/osrm-backend/wiki/Api-usage-policy)
    renvoie, pour le serveur actuel, à
    [routing.openstreetmap.de](https://routing.openstreetmap.de/about.html)
    et aux [conditions de la FOSSGIS](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/)
    (non lues) : *les conditions qui s'appliquent au serveur actuel
    restent donc à lire.* Elle garde les règles de l'ancien serveur comme
    bonne pratique :
    - pas d'usage excessif ;
    - un User-Agent qui identifie l'application (le pipeline envoie le
      sien) et, s'il est connu, un Referer valide ;
    - afficher l'attribution des données (ODbL) et la source des routes
      (OSRM) ;
    - pas d'accès revendu ni derrière un paywall ;
    - aucune garantie de service.
  - *BRouter* (`brouter.de`, routeur principal). Le logiciel est sous
    licence MIT ([README](https://github.com/abrensch/brouter)). La
    [page du projet](https://brouter.de/brouter/) n'écrit aucune condition
    d'usage du serveur public : ni limite, ni attribution du service. Elle
    demande seulement de créditer OpenStreetMap pour les données. Sa
    politique de confidentialité n'a pas été lue. Par courtoisie, le
    pipeline espace ses appels (`minDelayMs`, `pipeline/routing.js`).
  - Les attributions du pied de page citent « © OpenStreetMap
    contributors » et le routage (BRouter, repli OSRM).
- **Une seule liste d'attributions** (`ATTRIBUTIONS`, `backend/exports.js`)
  pour toutes les pages, mini-sites et roadbooks. Elle nomme toutes les
  sources que l'application peut utiliser, même quand une page n'en
  utilise qu'une partie : par exemple, le Dico du Tour figure aussi au
  pied d'une étape importée d'une trace GPS.

## Données ouvertes à télécharger

La page Méthode du site propose six fichiers (story 44.11, issue #775),
écrits par `pipeline/donneesOuvertes.js`. Leur manifeste
(`data/telecharger.json`) donne la licence, la source et la date de chacun.

- **CC BY-SA 4.0** (Wikipédia), coordonnées IGN (Licence Ouverte 2.0) et
  © OpenStreetMap contributors (ODbL) : `etapes.csv`, `villes-etapes.csv`,
  `villes-etapes.geojson`, tirés de `stage_towns.json`.
- **CC0** (Wikidata) : `chiffres.csv`, `palmares.csv`,
  `victoires-pays.csv`, `vainqueurs-etapes.csv`.
- **Non proposé** (décision du 26/12/2026) : tout ce qui est transcrit des
  profils du Dico du Tour — lieux traversés, cols et côtes, kilomètres — et
  les tracés d'édition routés sur ces points, ni les coordonnées de cinq
  départs ou arrivées corrigées d'après un profil (Lac de Vassivière 1990
  et 1995, Eurotunnel 1994). Les
  fichiers JSON que les pages du site lisent (`data/itinerary-<année>.json`,
  `data/passages.json`, `data/cols-history.json`) contiennent, eux, ces
  transcriptions : ils existaient avant cette section et restent publiés
  tant que le statut de cette compilation n'est pas confirmé avec sa source
  (voir « Site public » ci-dessus).

## En résumé

| | Licence | Redistribué par ce dépôt ? |
|---|---|---|
| Code (`backend/`, `pipeline/`, `frontend/`, `scripts/`, `test/`), sauf `frontend/icons/partage.png` | MIT | Oui |
| `frontend/icons/partage.png` | CC BY-SA 4.0 (villes : Wikipédia) ; © IGN, © OpenStreetMap contributors | Oui, avec les sources écrites sur l'image |
| `pipeline/data/historic_routes.json`, `pipeline/data/toit_wikipedia.json`, `pipeline/data/villes_wikipedia.json`, `pipeline/fixtures/*.html` | CC BY-SA (Wikipédia) | Oui — respecter CC BY-SA pour ce contenu précis |
| `pipeline/data/stage_towns.json` | CC BY-SA (Wikipédia) pour les villes et étapes ; coordonnées © IGN/Géoplateforme et © OpenStreetMap contributors (ODbL) | Oui — respecter CC BY-SA et l'attribution ODbL ; portée exacte des obligations ODbL pour ces coordonnées : à confirmer |
| `pipeline/data/stage_itineraries.json` | Faits (lieux, km) transcrits des profils du Dico du Tour, source citée par étape ; coordonnées © IGN/Géoplateforme et © OpenStreetMap contributors (ODbL) | Oui pour les faits cités ; statut d'une compilation de faits tirée d'un site tiers : à confirmer — attribution ODbL pour les coordonnées |
| `lectures/` | Lectures brutes, non vérifiées, des profils du Dico du Tour (archive, non publiée sur le site) | Même réserve que `stage_itineraries.json` : à confirmer |
| Réponses géocodage/routage/altimétrie (mises en cache) | Propriété de chaque fournisseur, voir leurs CGU | Non dans le dépôt (cache local chez l'utilisateur) ; **oui** dans la démo GitHub Pages quand elle est générée en ligne (voir ci-dessus) |
