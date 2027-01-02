# Document de présentation — ÉtapeForge

Préparé pour la présentation du projet (Sprint 10). Ne remplace aucun des
autres documents — condense l'architecture, les choix assumés et anticipe
les questions d'un public qui découvre le projet en une séance, avec
renvoi vers le document source pour chaque affirmation plutôt que de la
recopier sans référence (CLAUDE.md règle 9).

## En une phrase

**Générateur d'étapes du Tour de France** — 100 % local (Node.js + SQLite),
qui reconstruit automatiquement une étape (historique, ou imaginée) sur le
réseau routier actuel : donner une liste de lieux, obtenir un tracé routé,
une altimétrie échantillonnée et des côtes catégorisées HC (hors catégorie,
la plus dure) à 4 (la plus facile) — sans repasser chaque étape à la main.
Détail du positionnement et des concurrents étudiés : [`BRIEF.md`](./BRIEF.md).

## Architecture, en une image mentale

```
Utilisateur·rice (navigateur)
        │  JS vanilla + Leaflet, aucun framework (frontend/)
        ▼
Express (backend/server.js) ── mur d'accès optionnel (backend/auth.js)
        │
        ▼
Pipeline (pipeline/generate.js, orchestrateur)
  1. géocodage    (pipeline/geocode.js)    → IGN/Géoplateforme, repli Nominatim
  2. routage      (pipeline/routing.js)    → BRouter (profil vélo), repli OSRM
  3. altimétrie   (pipeline/elevation.js)  → Géoplateforme en France,
                                             opentopodata ailleurs
  4. côtes/descentes (pipeline/climbs.js, pipeline/descents.js) → géocodage
     inverse pour le nom (mêmes fournisseurs qu'à l'étape 1), catégorisation
     par calcul local
  5. analyse km/km   (pipeline/kmanalysis.js)                   → calcul local
  6. audits qualité  (pipeline/checks.js)                       → calcul local
        │
        ▼
SQLite (backend/db.js, better-sqlite3) — une seule base fichier, sauvegarde
automatique optionnelle (backend/backup.js)
```

Import historique : `pipeline/wikipedia.js` (parseur DOM réel,
`node-html-parser`) lit la liste d'étapes d'une année sur Wikipédia,
`pipeline/importer.js` crée les étapes + waypoints, puis le même pipeline
ci-dessus les génère une par une. L'import lit villes de départ et d'arrivée
pour **n'importe quelle année depuis 1903**. La fidélité du tracé vient
ensuite de deux sources versionnées :

- les **points de passage sourcés** (`pipeline/data/historic_routes.json` :
  cols, villes d'époque). Au 29/12/2026 : 1903, 1905, 1910, 1911, 1913, 1919,
  1922, 1926, 1934, 1947, 1951, 1952, 1975, 1989, 1992, 2002, 2015,
  2017→2026, et le Tour Femmes 2022 ;
- les **itinéraires transcrits village par village** depuis les profils
  (`pipeline/data/stage_itineraries.json`, éditions 1947→2026, hommes ; 1947, 1948, 1949 et 1950, faute de profils, d'un itinéraire publié par un site tiers), tracés
  d'avance sur les routes d'aujourd'hui. En ligne, une étape importée sans
  point curé ni point ajouté à la main suit ce tracé quand il est complet
  (`pipeline/parcoursTranscrit.js`) ; hors ligne, le simulateur garde la main.

Sans l'un ni l'autre, le tracé va simplement du départ à l'arrivée. L'écran
Archives compte les étapes qui ont un point sourcé et affiche « reconstruction
partielle » quand il en manque (`frontend/archives.js`). Si le public demande
une année précise en direct, vérifier d'abord ce qu'elle a avant de promettre
un tracé détaillé.

**Offline-first, pas une option cachée** : `pipeline/http.js` bascule tout
appel réseau vers un simulateur déterministe (`ETAPEFORGE_OFFLINE=1`) —
c'est le mode utilisé par `npm run demo`, pas un mode dégradé secondaire.
La suite de tests (`npm test`) reste elle aussi sans dépendance réseau
réelle, par plusieurs mécanismes selon le fichier (voir la question « Ça
marche sans connexion Internet ? » ci-dessous pour le détail — pas un
mécanisme unique). `pipeline/rateLimiter.js` et `pipeline/cache.js`
protègent les APIs publiques gratuites en usage réel. Aucune clé payante n'est
nécessaire (voir `docs/CONTINUITE-APIS.md`) ; les aides rédigées par Claude
sont une option, avec la clé de la personne qui les lance.

## Choix assumés (pas des manques)

Détail et justification complète : [`BRIEF.md`](./BRIEF.md#ce-quon-ne-fera-pas).

| Choix | Pourquoi |
|---|---|
| Pas de compte par défaut | Usage local/LAN visé en premier — le mur d'accès (`ETAPEFORGE_PUBLIC=1`) est une option pour qui veut exposer publiquement, jamais activé automatiquement (y compris en Docker, où `NODE_ENV=production` ne suffit pas — bug corrigé avant même d'être poussé) |
| Pas de dépendance cloud propriétaire | IGN/Géoplateforme, BRouter/OSRM (OSM), opentopodata, Wikipédia — sources ouvertes uniquement, mises en cache localement |
| Pas de framework frontend | JS vanilla + Leaflet, 5 dépendances directes en tout, chacune évaluée avant adoption |
| Pas de base de cols généraliste | `/cols.html` reste un sous-produit des étapes déjà générées localement, jamais un référentiel mondial type climbfinder |
| Pas de navigation temps réel | ÉtapeForge reconstruit et documente une étape, il n'accompagne pas une sortie en cours (rôle d'un GPS vélo) |
| Authentification = mur d'accès, pas de cloisonnement | Les données restent partagées entre tous les comptes même en mode public — mise en garde explicite avant d'inviter qui que ce soit ([`DEPLOY-PUBLIC.md`](./DEPLOY-PUBLIC.md)) |

## FAQ anticipée

**Ça marche sans connexion Internet ?**
Le mode démo (`npm run demo`) tourne en mode hors-ligne (simulateur
déterministe, `ETAPEFORGE_OFFLINE=1`) — reproductible partout, y compris
pour la présentation elle-même. La suite de tests (`npm test`) ne dépend du
réseau non plus, par plusieurs mécanismes selon le fichier (simulateur
hors-ligne, `fetch` mocké, ou serveur HTTP local monté pour le test) — jamais
un vrai appel vers une API externe. La génération réelle (vrais tracés,
vraie altimétrie) a besoin d'un accès aux APIs publiques citées ci-dessus.

**Mes données partent quelque part ?**
Tout est stocké dans un seul fichier SQLite local. En usage par défaut, les
seuls appels sortants sont vers les fournisseurs de géocodage/routage/
altimétrie ci-dessus (coordonnées/requêtes de lieux, pas de donnée
personnelle) ; `GET /api/diagnostic` dit lesquels répondent
([`docs/CONTINUITE-APIS.md`](./CONTINUITE-APIS.md)). D'autres sorties sont
**opt-in**, désactivées tant qu'elles ne sont pas configurées : les
connexions Suunto et Strava (OAuth2, pour importer ses propres activités),
un webhook de notification vers une URL au choix (`backend/notify.js`,
Slack/Discord/ntfy) et les aides Claude de l'éditeur, avec sa propre clé
(voir le README).

**Combien de temps prend la génération d'une étape ?**
Mesuré, pas supposé (CLAUDE.md règle 9) : le pipeline lui-même (calcul +
écriture SQLite) reste de l'ordre de 100 ms même sur l'étape la plus longue
testée, en mode hors-ligne. En usage réel, le temps perçu dépend surtout de
la latence des APIs externes, pas du pipeline — détail, chiffres exacts et
méthodologie dans [`docs/PERF-PIPELINE.md`](./PERF-PIPELINE.md).

**Les données historiques sont-elles fiables ?**
Chaque affirmation historique (distance officielle, année d'apparition d'un
col) cite sa source dans `pipeline/data/historic_routes.json` — l'écart entre
distance officielle et reconstitution s'affiche toujours sur la fiche
d'étape, jamais masqué pour paraître plus précis que la donnée ne l'est
(CLAUDE.md règle 12).

**C'est testé comment ?**
Voir `npm test` pour le nombre à jour (chiffre volontairement non figé ici,
il dérive à chaque ajout de test — bloquant avant chaque commit) — pipeline,
sécurité (pas de dialogue navigateur natif, secrets Suunto jamais renvoyés
par l'API et chiffrés en base quand `ETAPEFORGE_SECRET_KEY` est définie,
contraste WCAG AA vérifié par calcul réel, pas recopié), parseur historique. En
complément, volontairement hors CI : monkey testing (`npm run monkey`,
persona qui clique vite et teste des entrées hostiles) et tests de mutation
(`npm run mutation`, vérifie que les tests détectent vraiment un bug plutôt
que de juste exécuter la ligne).

**Si j'ouvre ça sur Internet, c'est sécurisé ?**
Mur d'accès optionnel (email/mot de passe, hachage scrypt, sessions
`httpOnly`) — mais **pas d'isolation par utilisateur** : toutes les données
restent partagées entre tous les comptes, à ne partager qu'avec des
personnes de confiance. Détail complet : [`DEPLOY-PUBLIC.md`](./DEPLOY-PUBLIC.md).

**Qu'est-ce qui manque encore, volontairement ou pas ?**
Détail, item par item : [issue #10](https://github.com/Opaland/Tdf-generator/issues/10)
et les issues ouvertes du dépôt (pas un engagement de calendrier).
- **Tour de France Femmes** — la page `femmes.html` montre les éditions
  2022 à 2026 (départ, arrivée, distance, vainqueure). Leurs itinéraires ne
  sont pas transcrits
  ([issue #1141](https://github.com/Opaland/Tdf-generator/issues/1141)). Dans
  l'application locale, l'édition 2022 s'importe aussi hors ligne (fixture
  Wikipédia) et ses étapes 2 à 8 ont des points de passage curés.
- Le **vrai parcours 2027**, présenté par ASO le 22/10/2026
  ([parcours officiel](https://www.letour.fr/fr/parcours-general)), s'importe
  comme « parcours annoncé, course à venir » : départs, arrivées et distances
  seulement, donc le tracé calculé n'est pas le parcours.
- **Tranché depuis** — les communes traversées sont calculées à la demande et
  reprises dans le roadbook ; les ravitaillements restent absents, faute de
  source. Les secrets des connecteurs sont chiffrés en base si
  `ETAPEFORGE_SECRET_KEY` est définie, en clair sinon
  ([`VARIABLES.md`](./VARIABLES.md)). Pas de candidature au programme
  partenaire Suunto (décision du 18/10/2026).

**Pourquoi pas React/Vue/un framework moderne ?**
Choix assumé, pas un oubli : cohérent avec « aucune dépendance inutile »
(5 dépendances directes en tout). Le détail de ce que ça implique pour le
design (duplication volontaire de certaines valeurs CSS plutôt qu'une
abstraction prématurée) est dans [`docs/DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md).

**Le code est disponible, sous quelle licence ?**
Oui — [github.com/Opaland/Tdf-generator](https://github.com/Opaland/Tdf-generator),
licence [MIT](../LICENSE). Les données historiques importées de Wikipédia
(`pipeline/data/historic_routes.json`, `pipeline/fixtures/`) restent sous
leur licence d'origine CC BY-SA, distincte du code — détail dans
[`NOTICE.md`](../NOTICE.md).
