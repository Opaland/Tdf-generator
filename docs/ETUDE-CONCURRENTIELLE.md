# Étude concurrentielle (28/12/2026)

Issues #14 (vélo) et #345 (élargissement). Complète `docs/BRIEF.md` ;
`docs/MARKETING.md` en tire le positionnement proposé. À refaire avant toute
communication publique : le terrain a bougé en quelques semaines.

## Comment lire les preuves

Toutes les lectures datent du **28/12/2026**.

- **[L]** : page lue. L'outil de lecture en rend un résumé automatique, pas le
  texte mot à mot.
- **[R]** : résumé d'un moteur de recherche seulement, page non lue. À vérifier
  avant de s'en servir.
- **[X]** : page refusée (403, 402) ; aucun contournement tenté.

Ce que dit une page est la déclaration de son auteur, pas un fait contrôlé ici.

## 1. Ce qui a changé depuis l'étude d'août-octobre

Deux affirmations du projet ne tiennent plus.

**« Personne ne fait la reconstruction automatisée » : faux.**
[glandais/tdf-history](https://github.com/glandais/tdf-history) [L] annonce une
carte de toutes les étapes depuis 1903 : squelette tiré de Wikidata, points de
passage sourcés, routage BRouter sur le réseau OpenStreetMap actuel, contrôle
de la distance routée contre la distance officielle. C'est la même méthode
([README](https://raw.githubusercontent.com/glandais/tdf-history/main/README.md)
[L]). Le [site](https://glandais.github.io/tdf-history/) est en ligne [L] ;
dépôt à 0 étoile et 14 commits le jour de la lecture [L], licence du code non
indiquée dans le README [L].

Ses [données publiées](https://glandais.github.io/tdf-history/data/index.json)
(générées le 02/12/2026, comptées ici) [L] :

| Niveau de précision (leur définition) | Étapes |
|---|---:|
| 0 : départ et arrivée, ligne droite | 1 446 |
| 1 : quelques points attestés (cols) | 531 |
| 2 : itinéraire détaillé, routé quand possible | 343 |
| 3 : tracé officiel ou numérisé | 126 |
| Total (114 éditions, 1903-2027) | 2 446 |

Éditions entièrement aux niveaux 2 ou 3 : 1903, 2005, 2008 et 2021-2026. De
1951 à 2000 : 76 étapes détaillées sur 1 193. Ces chiffres peuvent monter vite.

**« Aucune archive des parcours historiques » : faux aussi.** Le même site sert
ses tracés en JSON/GeoJSON ([exemple](https://glandais.github.io/tdf-history/data/1910.json)
[L]), avec la réserve qu'une étape de niveau 0 n'est qu'un segment droit.

## 2. Parcours historiques du Tour : les voisins directs

| Projet | Ce qu'il montre | Preuve |
|---|---|---|
| tdf-history | voir ci-dessus ; pas de profil altimétrique vu dans le code du site | [L] |
| [Carte de Romain Courvoisier](https://www.ici.fr/bourgogne-franche-comte/doubs-25/labergement-sainte-marie/tour-de-france-un-cartographe-reconstitue-tous-les-parcours-depuis-1903-et-cree-une-carte-unique-commune-par-commune-8850210) | 1903-2025, 2 404 étapes, ≈ 20 700 communes selon l'article (01/07/2026) ; une **image**, version interactive annoncée, non sortie à cette date | [L] |
| [Tristan Hotham, Zenodo](https://zenodo.org/records/24136625) | 2 427 étapes hommes 1903-2026 et Femmes, **lignes droites** entre villes ; CC BY 4.0 | [L] |
| [Thrain, « Every Tour de France route »](https://charts.thrain.ai/viz/tdf/) | animation 1903-2026, villes de départ et d'arrivée seulement | [L] |
| [100 Tours de France, Radio France](http://tdf.wedodata.fr/methodologie.html) | 1903-2014 : tracés, vainqueurs, lieux mythiques | [L] |
| [velowire.com](https://www.velowire.com/article/1121/en/the-tour-de-france-doesn-t-visit-the-whole-of-france--in-fact-it-does--over-time----the-historical-map-with-the-tour-de-france-parcours.html) | carte historique 2008-2023 (article du 24/10/2023) | [L] |
| [Le Dico du Tour](https://ledicodutour.com/) | référence 1947→2026 : étapes, villes, cols, coureurs ; **source de nos itinéraires** | [L] |
| [Ouest-France, passages par commune](https://www.ouest-france.fr/tour-de-france/un-peu-beaucoup-ou-jamais-decouvrez-combien-de-fois-le-tour-de-france-est-passe-devant-chez-vous-fc113d4c-55ad-11f0-acb7-473b370f0632) | moteur « combien de fois le Tour est passé chez vous » | [R] (page [X]) |
| [Wikipédia, villes-étapes](https://fr.wikipedia.org/wiki/Liste_des_villes-%C3%A9tapes_du_Tour_de_France) | villes-étapes et années depuis 1903 (début de page lu) | [L] |

## 3. Cyclisme (#14)

| App | Constat | Preuve |
|---|---|---|
| [La Flamme Rouge](https://www.la-flamme-rouge.eu/) | accès refusé, comme depuis août. Éditeur manuel et forum ; des profils d'éditions y sont publiés ([fil 2016](https://www.la-flamme-rouge.eu/season16/tour-france-2016-official-profiles-t6908.html)). Reconstruction historique automatique : **non vérifiable** | [X], fil [R] |
| [CycloPeaks](https://cyclopeaks.com/en) | atlas : 3 594 cols, 101 courses, 28 pages d'éditions du Tour avec profils et cartes | [L] |
| [climbfinder](https://climbfinder.com/en/regions/world) | ≈ 87 000 montées | [R] (page [X]) |
| [VeloViewer](https://veloviewer.com/) | analyse de données Strava (profil 3D, tuiles) et offre pour équipes pro ; rien d'historique vu | [L] |
| [Komoot](https://www.komoot.com/whats-new) | nouveautés de l'automne 2026 : itinéraires de plusieurs jours, alertes (tunnels, incendies), survol 3D ; généraliste | [L] |
| [Ride with GPS](https://bikepacking.com/news/ride-with-gps-surface-types/) | types de revêtement depuis le 14/09/2021 | [L] |
| [cyclingstage.com](https://www.cyclingstage.com/tour-de-france-2026-gpx/) | GPX gratuits des étapes, éditions 2022 à 2027 (liens), 2026 complète | [L] |
| [ProcyclingStats](https://www.procyclingstats.com/race/tour-de-france/route/climbs) | montées et profils par édition | [R] (page [X]) |
| [La Trace](https://france3-regions.franceinfo.fr/hauts-de-france/somme/une-application-propose-des-itineraires-adaptes-au-velo-on-peut-reprendre-la-trace-du-tour-de-france-et-avoir-le-meme-ressenti-que-les-coureurs-3194499.html) | appli de cyclotourisme ; l'article (30/07/2025) cite une étape de 2025 à refaire | [L] |

### Idées

- **Niveau de précision par étape**, calculé et visible sur la carte (repris de
  tdf-history). Nous affichons déjà l'écart de distance et les lieux non placés ;
  un niveau unique par étape se lirait plus vite. À décider.
- **Fonds IGN historiques** (état-major, carte de 1950, photos 1950-1965), comme
  tdf-history : faits (`EF.historicLayers()`, sélecteur de fonds des cartes,
  en France).
- Surface du tracé : faite depuis (`pipeline/surface.js`, story 11.4), l'item de
  #14 peut être coché.

### À revérifier côté projet

- `BRIEF.md` : « personne ne fait la reconstruction automatiquement », corrigé
  avec cette étude.
- `BRIEF.md` : « roadbook, sprints et météo existent chez La Flamme Rouge » : non
  revérifiable (site refusé).
- Droits des itinéraires : `NOTICE.md` dit déjà « à confirmer avec le Dico du
  Tour avant une ouverture large ». tdf-history déclare utiliser aussi cette
  source pour ses cols.

### Ce qui reste différenciant (constaté, pas garanti)

- **76 éditions, 1951-2026, transcrites village par village avec les km du
  profil** ; tdf-history en détaille peu avant 2001, la carte Courvoisier n'est
  pas consultable.
- **Profils, côtes catégorisées, km par km** calculés ; non vus sur les cartes
  historiques ci-dessus (CycloPeaks a des profils, sur 28 éditions).
- **« Chez moi » : commune → passages, étape et km**, téléchargeable.
- **L'application locale** : une liste de lieux quelconque, hors du Tour compris.

L'écart officiel/reconstitué affiché n'est **plus propre à nous** : tdf-history
publie aussi la distance tracée à côté de la distance officielle.

## 4. Randonnée et ski (#345)

| App | Constat | Preuve |
|---|---|---|
| [Visorando](https://visorando.com/premium.html) | Premium 6 €/mois ou 25 €/an : cartes IGN hors ligne, 3D, carte des pentes, risque d'avalanche | [L] |
| [AllTrails](https://www.alltrails.com/press/alltrails-expands-membership-offering-with-alltrails-peak) | offre Peak (annonce de mai 2025) : itinéraires sur mesure assistés par IA, conditions, fréquentation | [L] |
| [Outdooractive](https://www.outdooractive.com/en/) | cartes, planificateur, navigation, hors ligne, offres Pro et Pro+ | [L] |
| [Cartes IGN](https://www.ffrandonnee.fr/s-informer/actualites/l-appli-cartes-ign-de-precieuses-ressources-meme-en-hiver) | traces hivernales, carte des pentes LiDAR HD, sentiers balisés (article du 11/12/2026) | [L] |
| [Skitourenguru](https://www.bluewin.ch/en/news/skitourenguru-tool-helps-to-choose-safe-ski-touring-routes-li.3069477) | note le risque d'avalanche d'un itinéraire à partir du terrain et du bulletin | [R] |
| [FATMAP](https://techcrunch.com/2024/06/26/strava-to-shutter-3d-mapping-platform-fatmap-18-months-after-acquisition) | fermé par Strava le 01/10/2024 | [R] |
| [Strava, carte d'hiver](https://support.strava.com/en-us/articles/17772591-what-do-the-lines-and-icons-on-the-winter-map-mean) | pistes, remontées, refuges ; segments de ski non traités par la page (lue en partie) | [L] |
| [Camptocamp](https://www.camptocamp.org/articles/106726/fr/licences-des-contenus) | licences des contenus : page lue sans texte exploitable, **non vérifié** | — |

Aucune de ces pages ne propose de reconstituer des itinéraires historiques.
C'est un constat sur les pages lues, pas sur les applications entières.

## 5. Reconstitution d'itinéraires historiques hors du Tour (#345)

- [Itiner-e](https://itiner-e.org/about) [L] : atlas des voies romaines,
  données ouvertes CC BY 4.0, export quotidien, chaque tronçon a une adresse
  citable. Deux idées transposables : **une adresse stable par étape ou par
  tronçon**, et un export complet daté (nous publions déjà CSV et JSON).
- GitHub et GitLab : la recherche par l'API GitHub n'a rien rendu depuis cette
  session, ce qui ne prouve rien ; la recherche publique de GitLab sur
  « tourdefrance » et « tour-de-france » n'a montré aucun projet de parcours
  historiques. Sur GitHub, le web a trouvé tdf-history (§1).

## 6. Données pour recouper la curation (#345)

| Jeu | Contenu | Réserve |
|---|---|---|
| [LeTourDataSet](https://github.com/thomascamminady/LeTourDataSet) [L] | CSV des étapes et coureurs 1903-2026, licence MIT du dépôt | copié de letour.fr : indépendant de Wikipédia, mais la licence du dépôt ne dit rien des droits de la source |
| [Hotham, Zenodo](https://zenodo.org/records/24136625) [L] | villes géocodées, CC BY 4.0 | dérivé du précédent |
| tdf-history | points de passage sourcés par étape | licence non indiquée : **lecture pour recoupement, aucune copie** |

[CycleTrajectory](https://github.com/Ceciliawangwang/CycleTrajectory) [L, MIT]
(recalage GPS avec OSRM et Overpass), relevé en octobre : sans objet depuis que
le revêtement est lu dans la réponse de BRouter.
