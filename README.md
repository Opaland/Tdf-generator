# ÉtapeForge

![CI](https://github.com/Opaland/Tdf-generator/actions/workflows/ci.yml/badge.svg)

**L'histoire du Tour de France, village par village**, et un générateur d'étapes. Deux usages :

- **Consulter le site** : <https://opaland.github.io/Tdf-generator/>, sans installation ni compte.
  Les parcours des éditions transcrites depuis les profils officiels (1947, 1948, 1949 et 1950 : depuis un itinéraire publié par un site tiers),
  les cols, les communes traversées, les coureurs. L'écart entre distance officielle et reconstitution y est toujours
  affiché. Le site est statique : il n'appelle aucun service d'IA.
- **Créer ses étapes chez soi** : application web 100 % locale (Node.js + SQLite + Leaflet/SVG),
  aucun compte par défaut, aucune dépendance cloud propriétaire au fonctionnement. En option :
  des aides rédigées par Claude avec votre propre clé, et un mur d'accès email/mot de passe pour
  qui expose son instance (voir [docs/DEPLOY-PUBLIC.md](docs/DEPLOY-PUBLIC.md)).

La suite de ce fichier décrit l'application locale et le développement.

Positionnement : là où [la-flamme-rouge.eu](https://la-flamme-rouge.eu) est un éditeur de
parcours qu'on trace à la souris, ÉtapeForge part d'une simple liste de lieux et laisse le
pipeline géocoder, router, échantillonner l'altimétrie puis détecter et catégoriser les côtes
tout seul — ce qui rend possible la **reconstruction historique automatisée 1903→2027**, étape
par étape, sans repasser chacune à la main. **Fiches côte-par-côte automatiques**,
**analyse km par km**, **exports JSON/GPX/PNG/HTML**, **audits de qualité** par étape.

## Prérequis : Node.js installé

Les 3 commandes ci-dessous supposent que [Node.js](https://nodejs.org/) (version
22 ou plus récente) est déjà installé. Pas développeur et jamais installé Node ?

1. Téléchargez la version « LTS » sur [nodejs.org](https://nodejs.org/) (bouton
   principal de la page d'accueil) et lancez l'installeur — Windows, macOS et Linux.
2. Vérifiez l'installation dans un terminal (invite de commandes) :
   ```bash
   node --version   # doit afficher v22 ou plus
   npm --version
   ```
3. Erreur `npm: command not found` (ou `'npm' n'est pas reconnu…` sous Windows) :
   l'installation n'a pas abouti ou le terminal a été ouvert avant l'install —
   fermez et rouvrez le terminal, ou redémarrez la machine.

## Démarrage en 3 commandes

```bash
npm install
npm run demo     # génère et vérifie la démo (Pau→Hautacam + Tour 1903 complet)
npm start        # http://localhost:4567
```

> `npm run demo` tourne par défaut en **mode hors-ligne** (simulateur déterministe,
> reproductible partout, données synthétiques clairement étiquetées). Avec accès
> internet, `node scripts/demo.js --online` utilise les vraies APIs (Géoplateforme,
> OSRM, opentopodata, Wikipédia). Le serveur, lui, utilise les vraies APIs par
> défaut ; lancez `ETAPEFORGE_OFFLINE=1 npm start` pour rester sur le simulateur.

## Les 4 écrans principaux

(Navigation, depuis le 26/12/2026 : cinq entrées publiques — Éditions, Cols,
Chez moi, Explorer, Méthode — précédées en local de l'éditeur et de « Mes
traces ». La carte globale, le catalogue des côtes, le comparateur et les
archives s'ouvrent depuis « Explorer ».)

| | |
|---|---|
| **1. Éditeur d'étape** — formulaire (nom, date, type, statut libre), waypoints ordonnés avec autocomplétion géocodage, carte de prévisualisation (ajout d'un waypoint par clic → géocodage inverse), bouton « Générer » → pipeline → fiche. ![Éditeur](docs/captures/1-editeur.png) | **2. Fiche d'étape** — profil SVG style ASO (silhouette sable lissée, annotations obliques des villes/cols à leur km réel, pastilles de catégorie HC/1/2/3/4, bande jaune kilométrique, D+, distance), section **côte par côte** (profil zoomé en blocs de 1 km colorés par pente, % affiché), section **km par km** (tableau triable + export CSV), mini-carte IGN PLANIGNV2/OSM avec bornes 20/10/5 km, flamme rouge, damier, sommets. ![Fiche](docs/captures/2-fiche-etape.png) |
| **3. Carte globale interactive** — tous les tracés d'un tour, couleur par type d'étape, transferts en pointillés, popup par étape avec profil miniature, filtre par édition, animation étape par étape. ![Carte](docs/captures/3-carte-globale.png) | **4. Mode archives 1903→aujourd'hui** — import de la liste des étapes d'une année depuis Wikipédia (CC BY-SA), reconstruction par le pipeline standard, affichage « tracé reconstitué sur le réseau routier actuel — distance officielle X km / reconstitution Y km (écart %) ». 1903 livré complet en démo. ![Archives](docs/captures/4-archives.png) |

## Visualisations inspirées de VeloViewer

En plus du profil 2D style ASO, la fiche d'étape propose des visualisations
inspirées de [VeloViewer](https://veloviewer.com) (le site de référence pour
la visualisation de cols, utilisé jusque dans les retransmissions TV) :

- **Profil 3D interactif** (onglet « Profil 3D » de la fiche) : le tracé est
  projeté en perspective et extrudé selon l'altitude, chaque tranche colorée
  par la pente locale (jaune < 5 %, orange 5–8 %, rouge 8–10 %, noir > 10 %).
  **Glissez pour pivoter** la vue, ajustez l'**étirement du relief** au curseur.
  ![Profil 3D](docs/captures/5-profil-3d.png)
- **Tracé coloré par pente sur la carte** : chaque segment du parcours est teinté
  selon sa pente (survol → km, altitude, %).
- **Tableau de statistiques dense et triable** sur la carte globale : km
  officiels/reconstitués, écart, D+, nombre de côtes, catégorie max, pente max,
  toit de l'étape — avec tuiles de totaux (distance, D+, côtes par catégorie,
  toit du tour).
- **Recherche par lieu** (page Archives) : un Tour est-il passé près de ce
  village, et en quelle année ? La réponse s'appuie sur la source la plus
  fiable pour chaque étape (tracé reconstitué, points de passage, itinéraire
  détaillé, villes-étapes), dit ce qu'elle couvre et signale les estimations :
  « aucun résultat » ne veut pas dire « aucun Tour n'est passé ici ».
  Itinéraires détaillés : profils du [Dico du Tour](https://www.ledicodutour.com)
  transcrits à la main, noms de lieux et kilomètres seulement, sans les images ;
  pour 1947, 1948, 1949 et 1950, faute de profils, l'itinéraire publié par memoireducyclisme.fr
  (transcription en cours, voir la story 33.2 de `docs/SPRINT-STATUS.md`).
- **Catalogue des cols** (`/cols.html`) : toutes les côtes détectées, toutes
  étapes confondues — liste triable et filtrable (catégorie, édition,
  recherche), profil de la montée déroulable par ligne, records (plus haut,
  plus long, plus pentu). ![Catalogue des cols](docs/captures/6-cols.png)
- **Comparateur d'étapes** (`/compare.html`) : superposition des profils de
  deux étapes (axe en km absolus ou en % de l'étape) + tableau de métriques
  côte à côte (D+/km, catégorie max, pente max, altitude moyenne…).
  ![Comparateur](docs/captures/7-comparateur.png)

## Architecture

```
backend/    Express + better-sqlite3 — API REST + frontend statique
            tables : editions, stages, waypoints, tracks (GeoJSON),
            elevation_samples, climbs, km_analysis,
            geocode_cache, elevation_cache, api_cache
pipeline/   modules réutilisables (géocodage, routage, altimétrie, détection
            de côtes, analyse km/km, checks, importeur Wikipédia) + CLI
frontend/   vanilla JS + Leaflet (servi localement) + SVG maison (profile.js,
            partagé avec l'export HTML autonome). Aucun framework lourd.
scripts/    demo.js — démo de validation auto-vérifiée
test/       node:test — détecteur de côtes (profils synthétiques) + parseur
            Wikipédia (fixtures 1903, 2025, 2026)
```

**Tout appel externe passe par un cache SQLite** (clé = sha256 de la requête
normalisée) : on ne géocode et n'échantillonne jamais deux fois la même chose.
Chaque hôte a sa file d'attente avec délai minimal (rate limiting).

## Tracé routé des étapes transcrites

Chaque étape transcrite village par village
(`pipeline/data/stage_itineraries.json`) peut être **tracée sur les routes
d'aujourd'hui** : `node scripts/tracer-itineraires.js 1975` (réseau requis,
relançable) relie ses lieux placés par BRouter — une requête par étape,
altitudes comprises — et écrit `pipeline/data/traces/1975.json`. La page
d'édition dessine alors la route à la place des lignes droites, le relief
le long du tracé avec les altitudes imprimées en repère, et propose le GPX.

- Un tronçon que la carte de BRouter refuse est routé en voiture (OSRM) et
  marqué ; un tronçon dont la longueur contredit le km imprimé l'est aussi (dans
  le script de tracé, un 403 ou un 429 s'attend puis arrête la passe) : pointillé
  sur la carte.
- Un tracé porte l'empreinte de la transcription dont il vient. Dès que
  celle-ci change, il n'est plus servi (retour aux lignes droites) jusqu'à
  la prochaine passe du script — jamais un tracé périmé.
- La construction du site publie ces fichiers (`data/trace-<année>.json`) et
  en tire, hors ligne, la montée réelle des cols
  (`pipeline/montees.js`), le dénivelé des étapes et des éditions.
- Après tout changement de tracé, `node scripts/communes-traversees.js`
  (réseau requis) refait `pipeline/data/communes_traversees.json`, les
  communes traversées par chaque étape ; un test le réclame.
- Ce n'est pas le tracé officiel de l'époque : c'est la route d'aujourd'hui
  entre les lieux que le profil imprime.

## Pipeline de génération (identique pour étape créée ou historique)

1. **Géocodage** — France : `data.geopf.fr/geocodage/search` ; hors France :
   Nominatim (User-Agent dédié, max 1 req/s). Les cols sont géocodés au sommet
   et leur altitude vérifiée par altimétrie.
2. **Routage** — BRouter public (`brouter.de`, profil vélo `fastbike`), leg
   par leg (cache par paire de waypoints). Repli sur OSRM public
   (`router.project-osrm.org`, profil voiture) si BRouter échoue sur un leg,
   signalé sur la fiche ; sur un 403 ou un 429, on attend d'abord (5, 15 puis
   30 s, puis plus d'attente pendant 5 min si le refus persiste). Ce qui écrit
   dans `pipeline/data` (contrôle, tracé) s'arrête au lieu de replier —
   migration du 31/08/2026 (issue #169) : OSRM ignore le profil demandé et
   sert toujours un itinéraire voiture, moins fidèle à un tracé cycliste réel.
   Si un col est contourné (tracé > 500 m du sommet), routage jusqu'au pied
   puis interpolation pied→sommet, segment marqué « approximé ».
3. **Altimétrie** — échantillonnage tous les 100 m (étapes < 60 km) ou 250 m
   (au-delà). France : `data.geopf.fr/altimetrie` (ressource `ign_rge_alti_wld`,
   paquets de 150 points). Ailleurs : `api.opentopodata.org/v1/eudem25m`
   (100 pts/req, 1 req/s). Stockage **brut + lissé** (moyenne glissante 1 500 m).
4. **Détection des côtes** — segment continu ≥ 1,5 km à ≥ 3 % de moyenne, fusion
   si replat < 500 m. Catégorisation approx ASO : `score = longueur_km × pente_moy_%`
   → > 80 HC, > 32 cat. 1, > 16 cat. 2, > 6 cat. 3, sinon cat. 4. Nom = waypoint
   « col » le plus proche du sommet, sinon toponyme géocodé inverse.
5. **Analyse km par km** — pour chaque km : altitude début/fin, pente moyenne,
   pente max sur 100 m (à la résolution d'échantillonnage), D+ cumulé. Stockée
   en base, exportée en JSON/CSV.

## CLI

```bash
npm run generate -- --stage 12          # (re)génère l'étape n° 12
npm run generate -- --edition 1903      # importe puis génère toute l'édition
npm run generate -- --import 1903       # import seul
# options : --offline (simulateur), --force (regénère les étapes déjà faites)
node scripts/reprendre-mal-placees.js --lister   # étapes dont le tracé part ou arrive au mauvais endroit ; sans --lister : les regénère (réseau) ; --minutes 240 : s'arrête après 4 h, relancer continue
```

## Mode archives

- **Importeur** : liste des étapes (villes départ/arrivée, distance officielle,
  date, type) depuis l'API REST de Wikipédia (`en.wikipedia.org/api/rest_v1`,
  pages « *année* Tour de France », tableaux structurés, CC BY-SA). Source de
  recoupement autorisée : bikeraceinfo.com. **On ne scrape ni letour.fr ni
  lequipe.fr.** La provenance de chaque champ est stockée (`stages.source`,
  `editions.source`).
- **Points de passage curés** (`pipeline/data/historic_routes.json`) : villes
  d'époque et cols connus, avec leur source — fournis pour 1903 (départ réel à
  Montgeron, col du Pin-Bouchain à l'étape 1 — tout premier col de l'histoire
  du Tour, col de la République à l'étape 2 — premier col > 1000 m), 1905
  (Ballon d'Alsace), 1910 (le « Cercle de la mort » : Peyresourde, Aspin,
  Tourmalet, Aubisque), 1911 (premier Galibier), 1913 (la fourche cassée
  d'Eugène Christophe, réparée seul à la forge de Sainte-Marie-de-Campan),
  1919 (premier maillot jaune, porté par Eugène Christophe),
  1922 (première apparition du col d'Izoard),
  1926 (l'édition la plus longue de l'histoire, 5 745 km, dont l'étape
  Metz → Dunkerque, 433 km),
  1934 (premier contre-la-montre individuel),
  1947 (retour du Tour d'après-guerre, Jean Robic vainqueur sans jamais
  avoir porté le jaune avant la dernière étape),
  1951 (première ascension du mont Ventoux, montée par Malaucène),
  1952 (première arrivée à
  l'Alpe d'Huez), 1975 (première arrivée aux Champs-Élysées),
  1989 (LeMond bat Fignon de 8 secondes, la plus petite
  marge de victoire de l'histoire du Tour), puis toutes les éditions **2020 à 2026** (étapes reines :
  Loze, doublé du Ventoux, Granon, Spandelles, Markstein, Superbagnères,
  Peyragudes, Toses, Gavarnie, doublé de l'Alpe d'Huez…). Ce fichier ne
  contient que des données réelles/officielles sourcées — voir la démo
  spéculative ci-dessous pour un contre-exemple volontairement hors de ce
  périmètre. Les altitudes des cols qui reviennent d'une édition à l'autre
  (Tourmalet, Galibier…) sont centralisées dans `pipeline/data/known_cols.json`
  plutôt que retapées à chaque occurrence ; un via peut toujours fournir son
  propre `ele` pour prévaloir sur ce référentiel dans un cas particulier. Une
  réserve sur une affirmation précise (ex. « altitude à confirmer ») est
  portée comme métadonnée structurée (`confidence: [{claim, status: OK/FIX/
  UNSURE, level: haute/moyenne/basse, detail?}]` par étape) plutôt que noyée
  dans le texte libre `note` — exposée par `stageConfidence(year, stageNumber)`
  (`pipeline/wikipedia.js`).
- **Vainqueurs, palmarès et liens (Wikipédia, Wikidata)** : le vainqueur de
  chaque étape est lu dans la même page Wikipédia (`stage_towns.json`,
  `node scripts/build-stage-towns.js --vainqueurs`, issue #688) ; le
  palmarès de chaque édition (`pipeline/data/palmares.json`,
  `node scripts/wikidata-palmares.js`, issue #767 ; Tour Femmes :
  `palmares_femmes.json`, option `--femmes`, issue #976, page `femmes.html`),
  les victoires d'étape de
  chaque coureur (`pipeline/data/vainqueurs_etapes.json`,
  `node scripts/wikidata-vainqueurs.js`, issue #781, page `coureurs.html` ;
  autres noms pour la recherche : `pipeline/data/coureurs_alias.json`,
  option `--alias`, issue #970 ; lien de la page d'édition vers la fiche du
  vainqueur : `pipeline/data/vainqueurs_liens.json`,
  `node scripts/wikidata-liens-vainqueurs.js`, issue #1131)
  et ses liens externes
  (`pipeline/data/edition_links.json`, `node scripts/build-edition-links.js`,
  issue #774) viennent de Wikidata (CC0). Ces scripts passent par
  `scripts/lib/wikidata.js`, qui refuse d'écraser le fichier versionné sur
  une réponse vide ou tronquée. ProCyclingStats et FirstCycling : liens
  seulement, aucune donnée reprise. Le site se construit sans réseau, depuis
  ces fichiers.
- **Reconstruction** : pipeline standard sur le réseau routier actuel — la fiche
  affiche « tracé reconstitué sur le réseau routier actuel — distance officielle
  *année* : X km / reconstitution : Y km (écart %) ».
- **Fixtures hors-ligne** : 1903 (complète), 2025 (complète), 2026 (partielle —
  snapshot du parcours annoncé, capturé avant la course ; l'édition 2026 est
  en réalité terminée depuis le 26 juillet 2026, voir les étapes reines
  curées avec résultats dans `historic_routes.json`). Toute autre année
  s'importe en ligne.

## Récits d'étapes rédigés par Claude (optionnel)

Une étape historique curée peut porter un court récit, rédigé par Claude à
partir des seuls **faits** de son profil (villes, km, cols et côtes avec
altitude et catégorie imprimées, date, vainqueur d'après Wikipédia) :
`pipeline/recits.js`. Les km mesurés
à l'échelle, mal lus, et les altitudes peu lisibles n'entrent pas dans les
faits. Contrôle automatique du texte : chaque nombre en chiffres doit être un
fait de même nature (km, altitude, catégorie, ou année / jour / numéro
d'étape), tout nombre en lettres est refusé, et chaque mot à majuscule doit
venir des faits ou d'une courte liste de mots courants. Limites connues : un
nombre juste peut être rattaché au mauvais lieu, et un nom écrit sans
majuscule n'est pas détecté. Un texte qui échoue est redemandé une fois, puis
écarté. Les récits vérifiés sont stockés
dans `pipeline/data/stage_narratives.json` avec le modèle, les jetons, le
coût et l'empreinte des faits, et la fiche d'étape les affiche (marqués
« Rédigé avec de l'IA »). Un récit dont les faits ont changé n'est plus
affiché ; un récit écrit avant l'ajout du vainqueur (#688) le reste, et il
est réécrit quand son année ou son étape est relancée.

Pour les récits du site, le serveur n'appelle jamais l'API : la génération est un script, payant,
lancé à la main avec la clé du propriétaire (le SDK `@anthropic-ai/sdk` est
une dépendance de développement, absente de l'image Docker). Le récit ne
s'affiche que sur l'étape historique importée dont la date correspond aux
faits :

```bash
node scripts/generate-recits.js 1978 --dry-run      # faits et coût estimé (fourchette calibrée sur 1978), aucun appel
node scripts/generate-recits.js --perimes --dry-run   # bilan : périmés, absents, à jour ; seulement les périmés
node scripts/generate-recits.js 1978 --batch --dry-run  # estimation au tarif des lots (API Message Batches, moitié prix)
ETAPEFORGE_CLAUDE_REEL=1 ANTHROPIC_API_KEY=… node scripts/generate-recits.js 1978/14 --limit 10 --plafond 2
```

Sans clé sur sa machine, le workflow manuel **Récits Claude**
(`.github/workflows/recits.yml`, onglet Actions › Run workflow) lance le
même script avec le secret de dépôt `ANTHROPIC_API_KEY` : essai à blanc
par défaut, cibles validées, limite de 1 à 50. La rédaction tourne en
lecture seule ; un second job pousse `stage_narratives.json` sur une branche
`recits/lancement-<run>-<essai>`, jamais sur `main` : les récits se relisent
dans une PR avant d'entrer.

| Variable | Rôle |
|---|---|
| `ANTHROPIC_API_KEY` | clé de l'API Claude (console.anthropic.com, service payant ; fixer une limite de dépense dans la console). Lue par le script seulement. |
| `ETAPEFORGE_RECITS_MODEL` | modèle, `claude-opus-5-5` par défaut. |
| `ETAPEFORGE_CLAUDE_REEL` | `1` : accord explicite d'appel payant, exigé en plus de la clé (jamais posé par les tests). |
| `ETAPEFORGE_CLAUDE_COUPE` | `1` coupe tout appel à Claude, scripts et routes serveur (interrupteur d'urgence). |

Tout appel à Claude passe par `pipeline/claude.js` (règle 17 d'`AGENTS.md`,
vérifiée par `test/harnaisClaude.test.js`).

**Dans l'éditeur local (`npm start`), avec votre clé** : la page « Comparer »
propose « Expliquer les écarts » entre votre trace (étape A) et un parcours
(étape B). ÉtapeForge calcule les écarts (distances, dénivelés, sorties du
parcours à plus de 300 m) ; Claude les met en mots, et son texte est vérifié
contre ces chiffres. La fiche d'étape propose de même « Récit de mon étape »
(votre sortie racontée à partir de ses chiffres) et « Points de passage
proposés » (issues #681 à #683, `backend/claudeLocal.js`, routes
`ecarts`, `recit-perso` et `vias-proposees`) : ce sont les seuls appels à
Claude que fait le serveur, dans le même cadre que ci-dessous. Le bouton n'apparaît que si le serveur est lancé avec
`ANTHROPIC_API_KEY` et `ETAPEFORGE_CLAUDE_REEL=1`. Coût : quelques centimes
par explication, 0,50 $ au plus, 5 $ par jour au plus. La clé reste dans le
serveur : elle n'est jamais envoyée au navigateur, ni journalisée, ni
écrite. Sans clé, l'éditeur est inchangé. La route ne répond qu'à la
machine où tourne l'éditeur (adresse et nom d'hôte de boucle locale) et à
sa propre page : un poste du réseau local ou une page d'un autre site ne
peut pas dépenser votre clé, **sauf si vous placez l'éditeur derrière un
proxy local** qui relaie le réseau vers 127.0.0.1 (ne le faites pas avec
une clé). Dans le kit Docker/Synology, les requêtes arrivent par le pont du
conteneur : le bouton n'y apparaît jamais. La route n'existe pas sur un
serveur public à comptes (`ETAPEFORGE_PUBLIC=1`) ni sur le site statique.

En plus de la limite de dépense de la console Anthropic, le code impose
d'autres protections :
- un plafond par lancement (`--plafond`, 2 $ par défaut) ;
- pour une route serveur, un plafond par jour conservé sur disque et une
  limite d'appels par IP et par utilisateur, avec un blocage qui double à
  chaque récidive ;
- un disjoncteur global, si une rafale arrive de plusieurs adresses.

## Interroger le Tour (agent, avec votre clé)

Une question en français, et un agent cherche la réponse dans les itinéraires
transcrits avec les quatre outils du serveur MCP ci-dessous. La réponse n'est
rendue que si au moins un outil a été lu et si ses nombres (années, km,
altitudes) viennent de ces lectures ou de la question (une année, des lectures
seulement) ; les comptes jusqu'à 20 sont admis. C'est un contrôle de présence :
les noms de lieux, l'association d'un nombre à une étape et les nombres écrits
en lettres ne sont pas contrôlés.

```bash
npm run demander -- "Quand le Tour est-il passé par Bressuire ?" --dry-run
ETAPEFORGE_CLAUDE_REEL=1 ANTHROPIC_API_KEY=… npm run demander -- "Quand le Tour est-il passé par Bressuire ?"
```

Huit demandes au plus par question, 0,50 $ au plus (`--plafond`). La même
question se pose dans l'éditeur local (zone « Interroger le Tour »), sous les
mêmes protections que les autres appels, et dans le workflow manuel
« Agent de curation » (champ « question »). Le site public n'appelle jamais
Claude.

## Interroger l'histoire du Tour avec son assistant (serveur MCP local)

`npm run mcp` lance un serveur [MCP](https://modelcontextprotocol.io) en
stdio (`scripts/mcp-server.js`, sans dépendance). Il permet à votre propre
assistant d'interroger les itinéraires transcrits du dépôt, par exemple
« quelles étapes sont passées par Bressuire ? » ou « les passages du Galibier
dans les années 60 ».

Quatre outils, en lecture seule :

- `chercher_commune` : les passages dans un lieu ;
- `etapes_edition` : les étapes d'une édition ;
- `passages_col` : les passages d'un col, filtrables par années ;
- `fiche_etape` : les points de passage d'une étape.

Chaque réponse cite sa source. Le serveur n'écrit rien, ne fait aucun appel
réseau et ne demande aucune clé : c'est l'assistant du visiteur qui
travaille. Seules les éditions transcrites sont couvertes.

- **Claude Code** : `claude mcp add etapeforge -- node /chemin/vers/Tdf-generator/scripts/mcp-server.js`
- **Claude Desktop** : dans `claude_desktop_config.json`, ajouter
  `"mcpServers": { "etapeforge": { "command": "node", "args": ["/chemin/vers/Tdf-generator/scripts/mcp-server.js"] } }`.

Le serveur n'est publié sur aucun registre.

## Garde-fous et qualité

- Rate limits respectés (files d'attente par hôte) ; progression affichée pour
  les longues générations (une étape de 467 km ≈ 1 900 points d'altimétrie).
- Bloc **checks** par étape : distance reconstituée vs cible (±5 %), cols
  atteints (< 500 m), altitudes de sommets vs valeurs connues, segments
  approximés listés, échantillons manquants.
- **Attributions affichées** dans l'application et les exports :
  IGN/Géoplateforme, © OpenStreetMap contributors, OSRM, opentopodata,
  Wikipédia (CC BY-SA) pour les données historiques.
- **Mode hors-ligne** : simulateur déterministe (gazetier de lieux réels +
  modèle de terrain calibré sur les altitudes connues des sommets) — le reste
  du pipeline est strictement identique ; les fiches portent l'avertissement
  « données simulées ».

## Mes traces : import GPX et connexions Suunto / Strava

L'écran **« Mes traces »** (`/traces.html`) transforme vos sorties réelles en
étapes ÉtapeForge complètes (profil, côtes détectées/catégorisées, km par km,
exports) — la trace remplace le routage, le reste du pipeline est identique :

- **Import GPX universel** : glissez un fichier `.gpx` (export de l'appli
  Suunto, Strava, Garmin Connect, Komoot…). Les altitudes du fichier sont
  utilisées si présentes, sinon échantillonnées par les fournisseurs
  d'altimétrie. ![Mes traces](docs/captures/8-traces.png)
- **Ranger ses traces dans un tour** : ouvrez la trace dans l'éditeur,
  donnez-lui un nom, une date, un type et un tour, puis « Enregistrer sans
  régénérer ». Le tracé du fichier est gardé.
- **Connexion Suunto Cloud API** (optionnelle — le GPX suffit dans la plupart
  des cas) : OAuth2 vers votre compte Suunto, liste de vos sorties, import en
  un clic (export FIT décodé côté serveur). Nécessite une application
  (gratuite) enregistrée sur [apizone.suunto.com](https://apizone.suunto.com) ;
  **guide pas-à-pas : [docs/SUUNTO.md](docs/SUUNTO.md)**. Les identifiants
  restent dans votre base locale.
- **Connexion Strava** (optionnelle, même principe) : OAuth2 vers votre
  compte Strava, liste de vos sorties, import en un clic (reconstruction du
  tracé depuis les flux GPS de l'API, avec horodatage par point). Nécessite
  une application (gratuite) enregistrée sur
  [strava.com/settings/api](https://www.strava.com/settings/api) ;
  **guide pas-à-pas : [docs/STRAVA.md](docs/STRAVA.md)**. Les identifiants
  restent dans votre base locale.
- **Statistiques de la sortie**, façon VeloViewer, quand la trace importée
  porte un horodatage par point (`<time>` GPX, `timestamp` FIT, ou flux
  `time` Strava) : durée totale, vitesse moyenne, vitesse maximale (lissée
  sur 30 s pour absorber le bruit GPS). Absente pour un parcours planifié
  sans horodatage, un export GPX Strava (qui n'en porte pas) ou une étape
  reconstruite par routage — rien n'est deviné à la place d'une mesure qui
  n'existe pas.

## Éditer une étape existante

Chaque fiche a un bouton **« ✎ Modifier l'étape »** (ou `/?id=<n>`) : le
formulaire et les waypoints sont préchargés, « Mettre à jour et régénérer »
relance le pipeline. L'éditeur permet aussi de créer un **tour personnalisé**
à la volée (« + nouveau tour… ») pour grouper des étapes sur la carte globale.

## Démo interactive GitHub Pages

Le workflow `pages.yml` publie automatiquement (à chaque push sur `main`) la
**démo interactive** sur https://opaland.github.io/Tdf-generator/ : l'application
frontend complète (fiches avec profil 3D, carte globale, cols, comparateur…)
branchée sur des données pré-générées **avec les vraies APIs** (routage BRouter
sur le réseau routier réel, repli OSRM si BRouter échoue, altimétrie IGN) —
repli automatique sur le simulateur
hors-ligne si une API est indisponible, avec étiquetage du mode utilisé. Lancé
à la main avec `reprise`, il regénère seulement les étapes mal placées du
catalogue ; ce run long publie le code de `main` au moment de construire le
site, jamais celui de son départ. Des données calculées avant celles
en ligne (cache lu avant la fin d'un long calcul) ne sont pas publiées : le run
le signale. La
création d'étapes reste réservée à la version locale (`npm start`).

## NAS Synology / Docker

`Dockerfile` + `docker-compose.yml` durcis (conteneur non-root, lecture seule,
un seul volume monté pour la base — aucun accès aux autres fichiers du NAS) ;
accès distant recommandé via Tailscale, **sans exposer de port sur Internet**.
**Guide pas-à-pas : [docs/SYNOLOGY.md](docs/SYNOLOGY.md)**. L'image est
construite et smoke-testée en CI à chaque push.

### Protection de l'éditeur local (sans compte)

Sans compte, l'API ne répond qu'aux noms que seul votre réseau résout :
`localhost`, une adresse IP, un nom court de machine (`diskstation`), un nom
en `.local`, `.lan`, `.home.arpa`, `.internal` ou `.ts.net` (Tailscale).
Un nom de domaine public est refusé (protection contre le *DNS rebinding*),
et une écriture envoyée par une autre page web que l'éditeur aussi (CSRF).
Si vous ouvrez l'éditeur par un autre nom, déclarez-le :
`ETAPEFORGE_HOSTS=etapeforge.maison.fr` (plusieurs noms séparés par des
virgules). En mode public, ce contrôle ne s'applique pas : les comptes et
le cookie de session prennent le relais.

## Mode public (comptes email/mot de passe)

Par défaut, ÉtapeForge n'a **aucun compte** — c'est l'usage prévu en local ou
sur un NAS en réseau privé. Pour une exposition publique sur Internet (VPS),
un mur d'accès optionnel existe : `ETAPEFORGE_PUBLIC=1` active des comptes
email/mot de passe (hachage `crypto.scrypt`, sessions par cookie `httpOnly`).
**Important : les données restent partagées entre tous les comptes** (ce
n'est pas un cloisonnement multi-utilisateur) — voir les détails et la mise
en garde dans **[docs/DEPLOY-PUBLIC.md](docs/DEPLOY-PUBLIC.md)** avant
d'activer ce mode. En mode public, les actions destructrices ou de
configuration partagée (suppression d'étape, réimport, restauration,
connecteurs Suunto/Strava) sont réservées aux comptes de
`ETAPEFORGE_ADMIN_EMAILS` (inscription protégée par `ETAPEFORGE_ADMIN_TOKEN`),
et `ETAPEFORGE_SECRET_KEY` chiffre au repos les secrets des connecteurs — voir
[docs/DEPLOY-PUBLIC.md](docs/DEPLOY-PUBLIC.md) et [docs/SYNOLOGY.md](docs/SYNOLOGY.md).
Pas de VPS sous la main ? **[docs/RASPBERRY-PI.md](docs/RASPBERRY-PI.md)**
documente la même exposition publique depuis un Raspberry Pi chez soi
(Cloudflare Tunnel, contourne le CGNAT des box grand public sans redirection
de port).

## Diagnostic du mode réel

La page **/diag.html** (lien en pied de page) teste la connectivité vers chaque
API externe (Géoplateforme géocodage + altimétrie, BRouter, OSRM, Nominatim,
opentopodata, Wikipédia, geo.api.gouv.fr) avec latence et détail d'erreur — pratique avant une
grosse génération, ou pour comprendre pourquoi le mode réel échoue derrière un
proxy. En cas de réseau indisponible, tout fonctionne en mode hors-ligne :
`ETAPEFORGE_OFFLINE=1 npm start`. Ces APIs publiques n'ont aucun SLA — voir
**[docs/CONTINUITE-APIS.md](docs/CONTINUITE-APIS.md)** pour l'auto-hébergement
d'OSRM et une stratégie d'alerting sur un kit pensé pour tourner en continu.

## Exports

- **JSON** complet par étape (`/api/stages/:id/export.json`)
- **GPX** du tracé (`/api/stages/:id/export.gpx`) — les sommets des côtes
  détectées y figurent comme waypoints nommés (catégorie, pente)
- **KML** du tracé (`/api/stages/:id/export.kml`) et parcours **TCX** pour
  compteur GPS (`/api/stages/:id/export.tcx`)
- **Roadbook** imprimable (`/api/stages/:id/roadbook.html`) — villes, côtes,
  sprints, distances et temps de passage
- **PNG** du profil (rendu SVG → canvas, bouton sur la fiche)
- **CSV** du km par km (bouton sur la fiche)
- **Page HTML autonome par tour** (`/api/editions/:id/export.html`) — mini-site
  avec carte et profils embarqués

## Tests

```bash
npm test              # node:test — pipeline, sécurité, parseur historique
npm run lint           # ESLint (eslint:recommended) — erreurs réelles, pas de style
npm audit --audit-level=high
```

- détecteur de côtes sur profils synthétiques connus (détection, fusion < 500 m,
  seuils, catégorisation, blocs de 1 km) ;
- parseur Wikipédia sur les fixtures 1903 (6 étapes, 2 428 km), 2025 (21 étapes,
  types CLM/montagne, entités accentuées) et 2026 (partielle) ;
- géocodage réseau (repli Géoplateforme → Nominatim, aucun résultat nulle part) —
  mock HTTP local, aucun vrai appel externe.

Les trois commandes tournent en CI (`.github/workflows/ci.yml`, jobs `test` et
`lint`) à chaque pull request et à chaque push sur `main` (une branche sans PR
n'est testée que par le hook avant commit).

## Démo de validation finale (`npm run demo`)

1. **Étape créée** : Pau → Hautacam via Lourdes, col du Soulor, Argelès-Gazost —
   Soulor et Hautacam détectés et catégorisés.
2. **Étape historique** : Paris (Montgeron) → Lyon, édition 1903 — distance
   officielle 467 km, écart de reconstitution affiché, col du Pin-Bouchain
   détecté (étape 1, tout premier col de l'histoire du Tour) ; col de la
   République détecté (étape 2 Lyon → Marseille, premier col > 1000 m).
3. **Carte globale** du Tour 1903 complet (6 étapes).

Chaque point est vérifié automatiquement ; le script sort en erreur si une
vérification échoue.

`npm run demo:online` lance la même démo avec les vraies APIs (Géoplateforme,
OSRM, opentopodata, Wikipédia) au lieu du simulateur hors-ligne. `pages.yml`
l'exécute déjà à chaque push sur main, mais avec un repli silencieux sur le
simulateur en cas d'échec — volontaire là-bas, pour ne jamais bloquer le
déploiement du site sur un aléa réseau. Un job GitHub Actions nocturne séparé
(`.github/workflows/demo-online.yml`), sans repli, la relance chaque nuit pour
qu'une vraie régression d'intégration API fasse effectivement échouer un
build.

## Tour 2027 : parcours annoncé

Le parcours 2027 a été présenté le 22/10/2026
([hommes](https://www.letour.fr/fr/parcours-general),
[femmes](https://www.letourfemmes.fr/fr/parcours-general)). Il s'importe depuis
les Archives (année 2027, hommes ou femmes), sans réseau : villes, dates,
distances et types de `pipeline/data/parcours_annonces.json`, chaque étape
avec sa page officielle. La course est à venir : aucun vainqueur, et cette
édition n'entre ni dans les chiffres historiques, ni dans « Chez moi », ni dans
le catalogue des côtes. Seuls les départs et les arrivées sont connus : un
tracé généré entre les deux n'est pas le parcours du Tour (l'écart de distance
s'affiche).

## Sonde des services étrangers (`npm run sonde:etranger`)

`scripts/sonde-etranger.js` génère deux étapes d'un **parcours imaginé, sans
lien avec le vrai Tour 2027**, dans une édition à part (`is_custom`) :

1. Édimbourg → Carlisle : géocodage hors France (repli Nominatim automatique,
   aucune couverture IGN sur ce tronçon).
2. Val-d'Isère → Sestriere : franchissement France → Italie via le col de
   l'Iseran (2 764 m), le col du Mont-Cenis (2 081 m) et la Colle delle
   Finestre (2 178 m, ascension partiellement non goudronnée) — exerce le
   garde-fou « col difficilement routable → interpolation pied-sommet
   marquée approximée ».

Nécessite un accès réseau (aucune couverture Royaume-Uni/Italie dans le
simulateur hors-ligne) ; n'est pas un test de non-régression — `npm test` et
`npm run demo` restent les garde-fous requis avant tout commit. Un job GitHub
Actions mensuel (`.github/workflows/sonde-etranger.yml`) la surveille.

## Monkey testing (`npm run monkey`)

```bash
npm run monkey                              # graine aléatoire (affichée pour rejeu)
MONKEY_SEEDS=42 npm run monkey              # rejoue exactement la même séance
MONKEY_SEEDS=1,2,3 MONKEY_ACTIONS=40 npm run monkey   # plusieurs graines, plus d'actions/page
```

`scripts/monkey.js` déchaîne « Fatiha » (cyclosportive amatrice pressée, pas
développeuse) sur toutes les pages de `frontend/` : clics et remplissages aléatoires (payloads
XSS/injection SQL/unicode/chaînes géantes…), redimensionnements, retours
arrière, rechargements en plein chargement. Chaque séance est **reproductible
par graine** (PRNG déterministe, pas `Math.random()`) : une graine qui trouve
un problème peut être rejouée telle quelle une fois le correctif écrit, pour
vérifier qu'il tient. Échoue (code de sortie non nul) à la moindre erreur JS,
5xx, ou XSS effectivement déclenché.

Exploratoire, **volontairement hors CI** : une trouvaille doit être lue par un
humain puis, si elle est réelle, verrouillée dans un test permanent — c'est
ainsi que les deux bugs de `test/serverFuzz.test.js` ont été trouvés et
corrigés. Dans un environnement au réseau restreint, des erreurs de chargement
de tuiles de carte (CDN, fonds IGN/OSM) sont normales et ne signalent aucune
régression de l'application elle-même.

## Tests de mutation (`npm run mutation`)

```bash
npm run mutation                # lance Stryker sur le périmètre configuré (stryker.config.json)
npx stryker run --mutate pipeline/climbs.js   # un seul fichier, pour itérer plus vite
```

[StrykerJS](https://stryker-mutator.io/) modifie mécaniquement le code source
(inverse une condition, change un `<` en `<=`, supprime un appel…) et relance
`npm test` sur chaque mutant : un mutant **tué** (un test échoue) prouve
qu'un test couvre réellement ce comportement ; un mutant **survivant** (tous
les tests passent quand même) signale un angle mort — une ligne exécutée par
la couverture classique (`c8`/`nyc`) mais dont aucun test ne vérifie
l'effet. C'est la différence entre « ce code est exécuté par un test » et
« ce code est *vérifié* par un test ».

Périmètre volontairement restreint (`pipeline/climbs.js`, `pipeline/geocode.js`,
`pipeline/wikipedia.js`, `backend/exports.js`) : la logique la plus dense
(détection/catégorisation de côtes, désambiguïsation de géocodage,
reconstruction historique, échappement HTML/XML des exports) plutôt que tout
le dépôt — un mutant relance toute la suite `npm test` (pas de sélection
intelligente des tests concernés, le lanceur `command` de Stryker ne le
permet pas avec `node:test`), donc le temps total croît vite avec le nombre
de fichiers mutés.

Comme le monkey testing, **volontairement hors CI** : une exécution complète
prend plusieurs dizaines de minutes dans cet environnement (≈1200 mutants sur
le périmètre actuel), incompatible avec la porte bloquante avant PR. Un
rapport HTML est produit dans `reports/mutation/index.html` (ignoré par git).
Un mutant survivant n'est pas automatiquement un bug : certains sont
équivalents (le mutant change le code sans changer le comportement
observable) — à lire par un humain avant d'ajouter un test, pas à corriger
aveuglément pour faire monter un score.

## Benchmark du pipeline (`npm run benchmark`)

```bash
npm run benchmark                # 5 runs/scénario, mode hors-ligne
npm run benchmark -- --runs 20   # plus de runs pour lisser le bruit de mesure
```

Chronomètre `pipeline/generate.js` phase par phase (géocodage, routage,
altimétrie, côtes, analyse km par km, persistance) sur plusieurs scénarios,
dont une vraie étape historique (1903, Paris → Lyon). Résultats interprétés
et mise en garde sur ce que ça mesure (calcul + SQLite, pas la latence des
APIs réelles) dans **[`docs/PERF-PIPELINE.md`](./docs/PERF-PIPELINE.md)**.
Comme le monkey testing et les tests de mutation, exploratoire et hors CI.

## Parité réel vs simulateur (`npm run parity`)

```bash
npm run parity   # nécessite un accès réseau réel
```

Génère la **même** étape (Pau → Lourdes → Col du Soulor → Argelès-Gazost →
Hautacam) une fois avec le simulateur hors-ligne, une fois avec les vraies
APIs (Géoplateforme, BRouter/OSRM, opentopodata), et diffuse les écarts — distance,
D+, côtes détectées. Pas un test pass/fail : le simulateur est un profil
synthétique documenté comme tel, aucune égalité exacte n'est attendue —
l'objectif est de mesurer l'ampleur réelle de l'écart plutôt que de la
supposer. Comme le monkey testing et les tests de mutation, exploratoire et
hors CI (sa moitié « en ligne » n'a pas de repli hors-ligne).

## Roadmap / contribuer

Ce README décrit ce qui existe. Pour ce qui est envisagé mais pas encore fait,
voir le **[backlog du projet](https://github.com/Opaland/Tdf-generator/issues/10)**
(idées groupées par thème : rigueur des données, couverture historique,
algorithmes, UX, infra, tests — sans engagement de calendrier).

## Les documents du projet

Ils se lisent dans cet ordre — chacun répond à une question différente, et
aucun ne recopie les autres (même principe que chez
[Rando-generator](https://github.com/Opaland/Rando-generator), le dépôt
cousin dont plusieurs idées de ce README/backlog sont directement reprises).

| Document | La question à laquelle il répond |
|---|---|
| [`docs/BRIEF.md`](./docs/BRIEF.md) | Quel problème, pour qui, contre qui — et **ce qu'on ne fera pas** |
| [`docs/PRD.md`](./docs/PRD.md) | Dans quel ordre avancer, et à quoi voit-on qu'un sujet est fini |
| [`docs/PERSONAS.md`](./docs/PERSONAS.md) | Onze personnes suivies pas à pas, et l'endroit exact où elles s'arrêtent |
| [`docs/DESIGN_SYSTEM.md`](./docs/DESIGN_SYSTEM.md) | Couleurs, espacement, boutons — et **pourquoi certaines duplications ne doivent pas être « corrigées »** |
| [`AGENTS.md`](./AGENTS.md) | Les règles de travail qu'aucune machine ne vérifie — chacune vient d'un raté réel, daté ; communes à Claude Code (via [`CLAUDE.md`](./CLAUDE.md)), GitHub Copilot et Gemini CLI |
| [`docs/DATA-BACKEND.md`](./docs/DATA-BACKEND.md) | Faut-il un backend de gestion des données de référence curées — état des lieux, pistes, pas de décision prise |
| [`docs/PERF-PIPELINE.md`](./docs/PERF-PIPELINE.md) | La génération d'une étape est-elle lente — mesuré, pas supposé |
| [`docs/VARIABLES.md`](./docs/VARIABLES.md) | Quelles variables d'environnement existent, et ce que vaut chacune par défaut |
| [`docs/PRESENTATION.md`](./docs/PRESENTATION.md) | Présenter le projet en une séance — architecture, choix assumés, FAQ anticipée |
| [`docs/TESTING.md`](./docs/TESTING.md) | Ce que chaque type de test attrape, quand le lancer, s'il bloque |
| [`docs/SPRINT-STATUS.md`](./docs/SPRINT-STATUS.md) | Les epics et stories, livrées et en attente |
| [`docs/APPRENTISSAGES.md`](./docs/APPRENTISSAGES.md) | Les erreurs de méthode de l'agent et la conduite à tenir |
| [`docs/CURATION-REGLES.md`](./docs/CURATION-REGLES.md) | Comment placer un point et lire un profil |
| [`docs/AGENT.md`](./docs/AGENT.md) | L'agent de curation, outil de développement |
| [`docs/WIKIDATA-RECOUPEMENT.md`](./docs/WIKIDATA-RECOUPEMENT.md) · [`WIKIDATA-EXAMEN.md`](./docs/WIKIDATA-EXAMEN.md) | Les villes-étapes recoupées avec Wikidata, et l'examen des écarts |
| [`docs/DEPLOY-PUBLIC.md`](./docs/DEPLOY-PUBLIC.md) · [`RASPBERRY-PI.md`](./docs/RASPBERRY-PI.md) · [`SYNOLOGY.md`](./docs/SYNOLOGY.md) | Héberger l'application : Internet, Raspberry Pi, NAS |
| [`docs/SUUNTO.md`](./docs/SUUNTO.md) · [`STRAVA.md`](./docs/STRAVA.md) | Importer ses sorties |
| [`docs/CONTINUITE-APIS.md`](./docs/CONTINUITE-APIS.md) | Que faire si une API publique tombe |
| [`docs/ETUDE-CONCURRENTIELLE.md`](./docs/ETUDE-CONCURRENTIELLE.md) · [`MARKETING.md`](./docs/MARKETING.md) | Contre qui, et le positionnement proposé |
| [`docs/ETUDE-NETATMO-SITE-TOUR.md`](./docs/ETUDE-NETATMO-SITE-TOUR.md) · [`PROPOSITION-VILLAGES-TRAVERSES.md`](./docs/PROPOSITION-VILLAGES-TRAVERSES.md) | Études et propositions datées |
| [`docs/ARCHITECTURE-REVIEW.md`](./docs/ARCHITECTURE-REVIEW.md) · [`UI-UX-REVIEW.md`](./docs/UI-UX-REVIEW.md) · [`AUDIT_APPLICATIF_28_12.md`](./docs/AUDIT_APPLICATIF_28_12.md) · [`AUDIT_AGENTIQUE_PWA_28_12.md`](./docs/AUDIT_AGENTIQUE_PWA_28_12.md) | Revues et audits datés |
| [`NOTICE.md`](./NOTICE.md) | Sources et licences des données |
| [issue #10](https://github.com/Opaland/Tdf-generator/issues/10) | Le backlog détaillé, par thème |

## Application installable et mises à jour

Le site public et l'application locale s'installent comme une application
(bouton « Installer l'application » en pied de page ; sur iPhone et iPad,
Partager puis « Sur l'écran d'accueil »). Rien n'est gardé en cache : sans
réseau, une page « hors ligne » le dit. Quand le contenu publié change
(`version.json`), une page restée ouverte propose de recharger, sans jamais le
faire seule.

## Outils Claude Code du dépôt (`.claude/`)

Pour qui développe ici avec Claude Code : quatre skills (`/porte` avant PR,
`/revue-sprint` après chaque tâche, `/revue-globale` en fin de session,
`/release` pour sortir une version) et
trois agents de relecture (`relecteur-adverse` : technique, cherche ce qu'un diff a cassé ;
`revue-personas` : 47 personas réparties en 5 familles (produit, domaine
cyclisme/TDF, développement, QA, utilisateurs finaux) ;
`verificateur-de-tests` : vérifie qu'un test ajouté échoue bien sans
son correctif), et deux personas métier sans outil d'écriture de fichier (`henri`,
historien, source le parcours d'une étape avant sa transcription ;
`mireille`, auditrice, vérifie une étape transcrite contre
[`docs/CURATION-REGLES.md`](./docs/CURATION-REGLES.md)) — détaillés dans
`AGENTS.md` et `.claude/`, et générés pour GitHub Copilot
(`.github/agents/`) et Gemini CLI (`.gemini/`) par
`node scripts/generer-integrations.js`. Un hook `PreToolUse` lance `npm test` et
eslint avant chaque `git commit` ; un hook
`SessionStart` rapporte l'état de la CI sur `main` au démarrage.

## Licences

Code sous licence [MIT](./LICENSE). Certaines données embarquées (import
Wikipédia dans `pipeline/data/historic_routes.json`) restent sous leur
licence d'origine (CC BY-SA), distincte du code — détails dans
**[`NOTICE.md`](./NOTICE.md)**.
