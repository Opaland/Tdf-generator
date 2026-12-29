# Personas — ÉtapeForge

Onze personnes suivies pas à pas dans l'application et sur le site public, et
l'endroit exact où chacune s'arrête aujourd'hui. Inspiré du même exercice chez
[Rando-generator](https://github.com/Opaland/Rando-generator)
(`docs/PERSONAS.md`), dont l'usage a directement fait remonter des bugs
qu'une relecture de code n'aurait pas trouvés.

État reflété : version 2.4.1 (29/12/2026), revérifié contre le code et les
données. Ce document n'a pas vocation à rester vrai éternellement : à
revérifier après tout gros chantier d'interface.

Deux autres listes, à ne pas confondre avec celle-ci :

- `.claude/agents/revue-personas.md` : 47 lecteurs qui relisent un changement,
  chacun sous un angle (produit, cyclisme, technique, tests, utilisateurs) ;
- `.claude/agents/henri.md` et `mireille.md` : les deux personas métier de la
  curation (sources, puis audit d'une étape transcrite).

## Dans l'application locale

### Fatiha — cyclosportive amatrice pressée, sur mobile

Prépare sa sortie du week-end sur son téléphone, entre deux tâches. Ouvre
l'éditeur, tape « Pau → Hautacam », ajoute le col du Soulor en route, clique
Générer.

**Ça marche** : la nav mobile ne déborde pas, le formulaire est utilisable sur
375 px, le résultat s'affiche avec profil et côtes catégorisées. Import direct
depuis un lien Suunto/Sports-Tracker si elle a un lien plutôt qu'un fichier
GPX (section « Mes traces »).

**Ça bloque encore** : sur un écran de 375 px, le champ « Importer une année »
d'Archives est à environ 2 700 px du haut, sous la recherche par lieu et les
vignettes.

### Marc — organise une cyclosportive privée entre amis

Veut un parcours réaliste, avec un vrai profil et des cols vérifiés, à
partager.

**Ça marche** : crée un tour personnalisé, ajoute ses étapes, exporte la fiche
en GPX ou TCX pour son compteur, le roadbook imprimable
(`/api/stages/:id/roadbook.html` : villes, km, temps écoulé indicatif, côtes)
et le mini-site HTML (`/api/editions/:id/site`).

**Ça bloque encore** : les communes n'entrent au roadbook qu'après « Calculer
les communes traversées » sur la fiche (réseau requis, France seulement).
Aucun ravitaillement, faute de source. Le mini-site est servi par sa machine :
pour ses amis, il envoie le fichier HTML, qui charge Leaflet depuis unpkg.com
et demande donc Internet.

### Ange — a déjà les GPX d'un tour existant

Cas réel : les 12 étapes du GT20
([#587](https://github.com/Opaland/Tdf-generator/issues/587)). Veut les ranger
dans un tour, les nommer et les dater, sans toucher aux tracés.

**Ça marche** : import par lot, « Enregistrer sans régénérer », communes de
départ et d'arrivée proposées, export du tour en mini-site.

**Ça bloque encore** : le rangement se fait trace par trace, dans l'éditeur, et
les étapes suivent l'ordre d'import, pas leur date
([#1122](https://github.com/Opaland/Tdf-generator/issues/1122)).

### Théo — a une trace mais pas de fichier

Sa montre Suunto lui donne un lien `api.sports-tracker.com/...` plutôt qu'un
fichier à télécharger quand il choisit l'export GPX.

**Ça marche** : champ « Import par lien » sur l'écran Mes traces. Il colle le
lien, le serveur va chercher le contenu à sa place (le navigateur ne le
pourrait vraisemblablement pas : règles cross-origin du site, non vérifiées).
Liste blanche stricte sur le domaine avant tout appel réseau sortant, pour
qu'un lien collé par erreur ne serve jamais de point d'entrée SSRF.

**Ça bloque encore** : seul sports-tracker.com est accepté. Un lien Strava ou
Komoot est refusé, avec un message qui donne le domaine admis.

### Yannick — auto-héberge sur un Synology NAS, usage familial

Suit `docs/SYNOLOGY.md`, veut que ça tourne en LAN, sans compte, sans rien qui
sorte de chez lui au-delà des appels de géocodage/routage déjà documentés.

**Ça marche** : le mode local par défaut n'a jamais besoin de compte, même avec
`NODE_ENV=production` dans le conteneur Docker : le mur d'accès ne s'active que
sur `ETAPEFORGE_PUBLIC=1` explicite. `ETAPEFORGE_OFFLINE=1` s'il veut couper
tout appel réseau externe.

**Ça bloque encore** : la sauvegarde automatique existe, mais elle est
désactivée par défaut. Il doit décommenter le volume `/backup` et
`ETAPEFORGE_BACKUP_DIR` dans `docker-compose.yml`, de préférence sur un autre
disque.

### Sophie — administre un déploiement public sur VPS

A suivi `docs/DEPLOY-PUBLIC.md`, activé `ETAPEFORGE_PUBLIC=1` avec un reverse
proxy Caddy, ouvert l'inscription libre à son cercle de coureurs.

**Ça marche** : hachage `scrypt`, sessions en cookie `httpOnly`, limite de
tentatives, en-têtes de sécurité ; suppression, réimport, restauration et
connecteurs réservés à `ETAPEFORGE_ADMIN_EMAILS`.

**Ça bloque encore** : les données sont **partagées entre tous les comptes
connectés**. C'est un choix assumé et documenté, mais une personne qui saute
la doc peut être surprise. Aucun écran ni route pour changer ou retrouver un
mot de passe, ni pour supprimer un compte
([#1139](https://github.com/Opaland/Tdf-generator/issues/1139)).

## Sur le site public

### Camille — passionnée d'histoire du Tour

Veut voir le Cercle de la mort de 1910 sur une vraie carte, puis remonter les
années.

**Ça marche** : de 1951 à 2026, chaque édition a sa page village par village
(76 éditions). Avant 1951, des points de passage sourcés existent pour 1903,
1905, 1910, 1911, 1913, 1919, 1922, 1926, 1934 et 1947. L'écart avec la
distance officielle est affiché, jamais présenté comme la vérité absolue.

**Ça bloque encore** : avant 1951, hors 1903, une ou deux étapes seulement par
édition citée ont ces points. Les autres années n'ont que les villes-étapes :
les profils manquent
([#904](https://github.com/Opaland/Tdf-generator/issues/904)).

### Monique — habite Bressuire

Arrive d'un moteur de recherche sur la page de sa commune et veut savoir quand
le Tour est passé chez elle.

**Ça marche** : trois étapes (1966, 1978, 1986), le km, et la mention que la
liste n'est pas complète.

**Ça bloque encore** : si elle repère une erreur, rien sur la page ne dit où
l'écrire ([#1133](https://github.com/Opaland/Tdf-generator/issues/1133)). Et si
sa commune n'a été que ville-étape avant 1951, comme Arcachon, la réponse est
« Aucun passage trouvé »
([#1126](https://github.com/Opaland/Tdf-generator/issues/1126)).

### Lucas — veut rouler une étape de 1977 avec son GPS

Ouvre la page de l'édition, choisit l'étape, télécharge le GPX.

**Ça marche** : GPX, relief et carnet de route sur la page d'édition.

**Ça bloque encore** : la carte met les tronçons incertains en pointillé ; le
GPX les fond dans une seule trace et dit seulement « certains tronçons sont
incertains » ([#1123](https://github.com/Opaland/Tdf-generator/issues/1123)).

### Hélène — enseignante, projette et imprime une édition

Prépare une séance sur le Tour de 1978 : la carte au tableau, la liste des
étapes sur papier.

**Ça marche** : tout s'ouvre sans compte, et la version à lire
(`partage/edition-1978.html`) s'imprime correctement.

**Ça bloque encore** : imprimée depuis `edition.html`, la liste perd ses
numéros d'étape, et `cols.html` perd le nom des côtes
([#1121](https://github.com/Opaland/Tdf-generator/issues/1121)). La projection
sur grand écran n'a pas été essayée.

### Nadia — interroge le Tour avec son assistant (MCP)

A branché `npm run mcp` sur son assistant et lui demande quand le Tour est
passé à Bressuire.

**Ça marche** : quatre outils en lecture seule, source citée, absence jamais
présentée comme une preuve.

**Ça bloque encore** : le premier lieu rendu a deux passages et le troisième
est dans un autre lieu, alors que la page du site dit trois étapes ; une étape
en deux secteurs est dite « non transcrite »
([#1124](https://github.com/Opaland/Tdf-generator/issues/1124)).
