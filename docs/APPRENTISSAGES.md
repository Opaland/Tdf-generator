# Apprentissages de l'agent — à lire en premier

Ce fichier recense les **erreurs de méthode** de l'agent (Claude, Copilot,
Gemini) sur ÉtapeForge, pour ne pas les refaire. Il se lit **avant toute
autre chose** au début de chaque session et de chaque routine quotidienne,
avant `AGENTS.md` et avant `docs/CURATION-REGLES.md`.

Ce n'est pas un doublon :
- `AGENTS.md` porte les règles de développement (numérotées, citées dans le
  code) ;
- `docs/CURATION-REGLES.md` porte les règles de **données** (comment placer
  un point, lire un profil) ;
- ici : **comment l'agent travaille** — les faux pas de procédure, d'outil
  ou d'enchaînement.

**Entretien.** Chaque erreur nouvelle de méthode s'ajoute ici, dans la PR
qui la corrige, avec sa date, ce qui s'est passé et la conduite à tenir.
Une entrée qui devient une règle de données migre vers
`CURATION-REGLES.md` (on laisse ici un renvoi). On ne supprime pas une
entrée : on la marque « absorbée par … ».

---

## Git, commits, CI

1. **Ne jamais contourner le hook de commit** (09/11/2026). Un commit
   d'étape fait avec `--no-verify` a sauté `npm test`. Même pour un commit
   intermédiaire : laisser le hook tourner, ou ne pas committer.
2. **Committer avant de fusionner `main`** (08/11/2026). Une fusion de
   `main` a avorté sur des modifications non committées. Ordre :
   `git add` + commit, puis `git merge origin/main`.
   **Récidive le 26/11/2026** (édition 1966) : `git merge origin/main`
   lancé dans la même commande que la mise à jour de SPRINT-STATUS, sur
   un arbre modifié ; la fusion a échoué et la suite de la commande a
   continué. La fusion se lance seule, après un `git status --short`
   vide.
3. **Le dépôt principal peut être en retard** (08/11/2026). Les worktrees
   de travail sont à jour, `/home/user/Tdf-generator` non : lire les
   données depuis le worktree de la tâche, ou `git fetch` d'abord.
4. **Créer l'issue avant de citer son numéro** (09/11/2026). Un numéro
   d'issue deviné dans SPRINT-STATUS peut tomber à côté : créer l'issue,
   lire son numéro, puis l'écrire.
5. **Un job CI rouge sur un fichier qu'on n'a pas touché se diagnostique**
   (09/11/2026). Le job `docker` a échoué sur `better-sqlite3` (« No
   prebuilt binaries found », pas de Python pour compiler) dans une PR de
   données. Lire le log, relancer **une** fois ; si l'échec revient, c'est
   une vraie panne de l'image (version de Node, binaires précompilés) à
   corriger dans sa propre PR — jamais « flaky » sans preuve. (Ici, la
   relance a suffi : le binaire précompilé n'avait pas été téléchargé.)
   Même conduite pour le déploiement GitHub Pages (10/11/2026) : build
   vert, déploiement expiré côté service (« syncing_files » puis timeout) ;
   une relance l'a fait passer.

22. **Après une reconstruction du conteneur, `npm ci` dans le worktree
    avant le premier commit** (16/11/2026). Le dépôt principal et le
    worktree n'avaient plus de `node_modules` : `npm test` a donné 379
    échecs (modules introuvables) et le commit de déclaration de la story
    1975 est passé quand même — le hook n'a pas arrêté le commit fait dans
    le worktree. Lire la sortie de `npm test` (pas seulement le code de
    retour du commit), et installer les dépendances avant toute chose.

24. **Un script qui ouvre le fichier de données le garde en entier**
    (23/11/2026). Pour réécrire les notes d'étape de 1969, 1970 et 1971,
    j'ai créé trois objets `Ed` (un par édition) avant de les enregistrer :
    chacun avait chargé tout `stage_itineraries.json`, et le dernier
    enregistré a effacé les corrections des deux autres, sans erreur.
    L'audit Mireille a trouvé les notes périmées. Un seul chargement à la
    fois : ouvrir, corriger, enregistrer, puis passer à l'édition suivante ;
    relire une note de chaque édition après coup.

25. **Un script de construction applique une règle à des cas qu'elle
    exclut** (27/11/2026). `build.py` de 1965 posait la mention « aucun km
    imprimé (graduation N) ; non placé : km approché (règle 4) » sur tout
    nom dont la colonne tombait près d'une graduation, y compris les 26
    noms de l'étape 20 dont le km est imprimé mais illisible : la mention
    « km de la graduation / km approché » ne leur revient pas (règle 4,
    dernier alinéa). Conduite : après construction, chercher les notes qui
    portent à la fois « illisible » et « km approché » (`grep`), et faire
    tester par le script la mention « illisible » avant d'appliquer la
    règle 4. **Rectifié le 28/11 (voir 27)** : ces points restent pour
    autant non placés — je les avais géocodés à tort.
27. **Une consigne d'audit se relit contre la règle avant d'être
    appliquée** (28/11/2026). L'audit de 1965 demandait de ne garder que
    « km imprimé illisible » dans 18 notes de 1965/20 ; j'en ai conclu
    qu'il fallait aussi géocoder ces points, et 21 ont été placés et
    fusionnés, alors que la règle 4 dit qu'un km illisible « reste non
    placé ». L'audit de 1964 l'a trouvé sur 1964/21 (issue #638).
    Conduite : avant d'appliquer une correction d'audit qui change le
    statut d'un point, relire la règle qu'elle cite, et ne faire que ce
    que la règle demande.

28. **Un fichier de consignes dérivé par `sed` garde les faits de son
    édition source** (29/11/2026). `p1963/FORMAT.md`, tiré de celui de
    1964 par remplacement de l'année, annonçait encore aux trois agents de
    transcription la liste des fichiers d'une autre édition (« 1b »,
    « 5b Châteaulin », « 18 Mont Revard ») ; les agents l'ont signalé et
    s'en sont tenus aux noms de fichiers, mais une consigne fausse donnée à
    un agent peut aussi être suivie. Après une dérivation par `sed`,
    relire les lignes propres à l'édition (correspondance fichiers →
    étapes, cas particuliers) avant de lancer les agents.

26. **Une requête qui renvoie un homonyme ne prouve pas l'absence**
    (28/11/2026). Pour Gourdon-Murat (1976/20), « Mairie, Gourdon-Murat »
    a renvoyé la place de la Mairie de Labastide-Murat (Lot), et j'ai
    écrit « Nominatim ne connaît pas de mairie » ; la mairie existait
    (amenity=townhall, trouvée par l'audit Mireille), et l'aller-retour
    laissé « tel quel » disparaissait. Avant d'écrire « pas de mairie »
    ou « introuvable » : vérifier que le résultat est dans la bonne
    commune, relancer avec le département ou la forme « Mairie de X »,
    et ne conclure qu'après une réponse dans la commune cherchée.
44. **Lire le gabarit de PR avant d'écrire le corps** (26/12/2026). La PR
    #916 a d'abord été ouverte avec un corps libre ; le dépôt a un gabarit
    (`.github/pull_request_template.md` : `Closes`, Contenu, Relecture
    adverse, Vérifications) et il a fallu réécrire le corps. Avant la
    première PR d'une session : ouvrir le gabarit, et le remplir tel quel.
45. **Après un squash, la story suivante déclarée dans le même fichier
    entre en conflit** (26/12/2026). Trois fusions de suite, trois conflits
    dans `docs/SPRINT-STATUS.md` : la story suivante était déjà écrite
    sous celle que le squash venait de modifier. Ce n'est pas une panne :
    committer, fusionner `main`, garder le côté de la branche, cocher la
    story fusionnée, relancer `npm test` avant le commit de fusion.

50. **Le scratchpad d'un sous-agent est celui de la session** (02/01/2027).
    Story 33.53 : extraire HEAD dans `<scratchpad>/avant` a écrit dans un
    dossier du même nom laissé par un travail antérieur. Avant d'écrire :
    créer un sous-dossier neuf (`mkdir` sans `-p`, qui échoue s'il existe).

## Commandes et processus

6. **Lancer en arrière-plan avec l'outil, pas avec `&`** (08/11/2026). Un
   `&` en fin de commande perd la notification de fin.
7. **Un refus de permission ne se contourne pas** (07/11/2026). `pkill` et
   `rm -rf` sur un glob relatif ont été refusés : chercher une autre façon
   légitime (fichier précis, attente de fin), jamais une variante de la
   même commande.
8. **Ne pas écrire un fichier qu'un script d'arrière-plan lit ou écrit**
   (règle de la routine). `stage_itineraries.json` ne se modifie pas pendant
   un `--write`, un géocodage ou une recherche bornée en cours : préparer
   les corrections dans un fichier à part, les appliquer à la fin.
9. **Une requête Nominatim à la fois — y compris les requêtes « rapides »**
   (09/11/2026). Trois requêtes manuelles ont tourné pendant qu'un lot de
   recherches bornées interrogeait déjà Nominatim. Avant toute requête
   manuelle : vérifier qu'aucun lot réseau ne tourne.

29. **Une porte se lit à son code de sortie, pas à sa dernière ligne**
    (30/11/2026). Pour la story 41.8, `npm run lint 2>&1 | tail -1` a
    affiché une ligne vide, que j'ai prise pour un lint propre ; la CI de
    la PR #644 a échoué sur une variable inutilisée, signalée deux lignes
    plus haut. Pour une porte (lint, tests), lire le code de sortie
    (`npx eslint . ; echo $?`) ou le bilan complet, jamais un `tail` qui
    peut tomber sur une ligne vide.

30. **Le hook de commit teste la copie principale, pas le worktree**
    (30/11/2026). `porte-avant-commit.sh` se place dans le dépôt de la
    session, pas dans le dossier où `git commit` s'exécute : les commits
    de `claude/edition-1962`, faits dans un worktree, sont passés alors
    que `geocodeItineraries.test.js` y échouait (clé « 1962/2 » ambiguë,
    l'étape 2 étant scindée dans `stage_towns.json`). Corrigé par la story
    42.5 (issue #646) : le hook lit le dossier du commit dans la commande
    (`cd`, `git -C`, variables affectées plus tôt) et refuse le commit
    quand il ne peut pas le savoir sans exécuter de code (`$(…)`, variable
    inconnue). Conduite : écrire le chemin du worktree en clair ou par une
    variable affectée dans la même commande ; le message du hook nomme
    l'arbre testé, le relire.

31. **Retirer un sélecteur d'une liste CSS, c'est aussi refermer la liste**
   (03/12/2026, #696). La dernière ligne d'une liste de sélecteurs a été
   supprimée avec sa règle ; la virgule restée sur la ligne d'avant a soudé
   la liste à la règle suivante (`.passage-lieu`) : six tableaux publics ont
   perdu leur alignement et pris le style d'une carte, sans qu'aucun test ni
   l'e2e ne le voie (trouvé en relecture adverse). Après toute suppression
   dans une liste de sélecteurs, relire la ligne précédente, et tester la
   règle fermée (`test/passagesPage.test.js`).
32. **Un contexte de navigateur ajouté à l'e2e coupe le réseau comme les
   autres** (09/12/2026). Deux contextes de `scripts/e2e-smoke.js`
   (rotation de la fiche d'étape, bouton « ? ») chargeaient les tuiles
   externes : le jour où l'hôte a ralenti, `networkidle` a dépassé 30 s et
   l'e2e de toutes les PR est passé au rouge, docs comprises. Tout
   `newContext` de l'e2e pose le même `page.route` hors réseau que la
   boucle principale.
33. **Un test qui lit le texte d'un garde ne prouve pas quand il s'exécute**
   (14/12/2026). La zone « décris ton étape » (#853) devait se cacher en
   mode édition. Le garde testait `editingId`, mais cette variable n'est
   posée qu'après un `await` plus loin dans le démarrage, si bien que la
   zone s'affichait sur `/?id=`. Le test cherchait le garde dans la source
   et passait. La revue de fin de routine l'a trouvé, et Playwright l'a
   reproduit. Un garde qui dépend d'un état du démarrage se vérifie dans le
   navigateur, sur l'URL réelle, ou lit la source de cet état (ici
   l'URL), jamais une variable posée plus tard.
46. **La porte se lance dans un worktree, pas dans l'arbre où l'on
    écrit** (26/12/2026). `npm run e2e` lancé dans l'arbre principal a
    bloqué l'édition pendant de longues minutes et laissé un dossier
    `data/` vide, d'où un « base vide : lancer npm run demo » au lancement
    suivant. Conduite : `git worktree add` sur le commit à vérifier, lien
    vers `node_modules`, `E2E_CHROMIUM=/opt/pw-browsers/chromium npm run
    porte` en arrière-plan, et le travail continue dans l'arbre principal.

## Données et curation (renvois)

10. **Un remplacement mécanique de texte casse les notes** (08/11/2026).
    Un `sed` sur « limite de commune » a produit des phrases fausses et une
    cause erronée. Réécrire chaque note à la main, à partir de la version
    de `main`.
11. **Un script de construction se vérifie sur sa sortie** (08/11/2026).
    `build.py` de 1981 décalait les `source_url` d'une image à partir de
    l'étape 13. Après construction, comparer chaque `source_url` à la
    planche des titres (→ `CURATION-REGLES.md`, règle 1).
12. **La passe automatique ne prouve pas le lieu** (09/11/2026). Le
    géocodeur a posé Gripp sur une rivière, Sylvéréal sur un canal, Anéran
    sur un centroïde de commune nouvelle. Lire la classe OSM de chaque
    candidat dans le cache (→ règle 21).
    **La classe ne suffit pas, le nom non plus ne se suppose pas**
    (10/11/2026) : en 1979, trois points de classe « place » portaient un
    autre nom que celui cherché (« La Côte Renault » pour la côte
    d'Yffiniac, « Côte Chevalier » pour la côte de la Boisse, « Près du
    Petit Moulin » pour Beaufort-en-Vallée), et j'avais écrit dans une note
    « côte placée au bourg » sans le vérifier. Comparer, pour chaque point
    placé automatiquement, les mots du nom renvoyé à ceux du libellé.
13. **Un point repris d'une autre édition se revérifie pour l'époque**
    (09/11/2026). L'hôtel de ville de Montpellier de 2011 a été repris pour
    une arrivée de 1980 (→ règle 22).
14. **Une correction de lieu se propage à toutes les éditions**
    (09/11/2026). Les Lucs-sur-Boulogne corrigé ailleurs était resté faux en
    1981/8 : chercher le libellé dans tout le fichier (→ règle 6).
15. **« Aucun lieu compatible » ne s'écrit qu'après la recherche bornée**
    (09/11/2026). L'audit a trouvé 5 faux négatifs sur 6 sondés : la note
    « non placé » nomme ce qui a été essayé (→ règle 21).

33. **Un km se départage par des voisins sûrs, pas par le premier voisin
    placé** (11/12/2026). Pour trancher les désaccords de la double lecture
    de 1956, j'ai testé chaque km contre les voisins placés : la géographie
    donnait raison à l'agent pour Saint-Amans (98 contre 94). Mais le
    voisin, Caraman, était lui-même un nom mal lu (Cambon, au-delà de la
    limite du Tarn imprimée au km 30) : avec le bon voisin, c'est 94 qui
    tient. L'audit Mireille l'a trouvé. Avant de faire trancher un km par
    ses voisins, vérifier que ces voisins ne sont pas eux-mêmes contestés
    (double lecture, note « peu lisible », tronçon suspect) ; et confronter
    la double lecture **par km** aussi, pas seulement par nom : un même km
    peut porter deux noms différents (Préserville / Vallesvilles).

34. **Un script de placement ne supprime pas un motif de non-placement
    qu'il n'a pas vérifié** (14/12/2026). Pour placer neuf points de 1955
    après la reprise de Nominatim, mon script effaçait toute mention
    « non placé : … » de la note avant d'écrire « placé ». Gripp (1955/18)
    portait « non placé : km approché (règle 4) » : aucun km n'était imprimé
    sous sa colonne, et il a été placé quand même ; la relecture nom par nom
    du lendemain l'a trouvé. Avant de placer un point non placé, lire son
    motif et ne retirer que celui qu'on vient de lever (requête échouée,
    lieu introuvable), jamais un motif de la règle 4 ; après coup, chercher
    les points placés dont la note dit encore « aucun km imprimé » sans
    « km de la graduation ».
35. **Un « n'existe plus » écrit d'après un filtre de script hérite de ses
    trous** (15/12/2026). Mon script de carrefours (BD TOPO) n'acceptait
    pour une nationale de 1955 que le même numéro ou « 9 » + numéro. Il a
    fait écrire « le carrefour n'existe plus » pour 8/133, 19/20 et 22/152,
    dont les routes portent aujourd'hui D 1006, D 834, D 944 ou D 106.4,
    et placer 17/109 au mauvais croisement (D 17 au lieu de D 817).
    L'audit Mireille l'a trouvé en listant toutes les routes numérotées au
    point attendu. Avant d'écrire qu'un lieu n'existe plus, interroger
    sans filtre de numéro autour de la position attendue et lire ce qui
    s'y croise.

36. **Un workflow à file unique ne garde qu'un lancement en attente**
    (17/12/2026). Pour la double lecture de 1953, j'ai lancé trois fois
    `lecture-profil.yml` coup sur coup : son groupe de concurrence n'admet
    qu'un lancement en cours et un en attente, et le troisième a annulé le
    deuxième (étapes 8 à 14, `cancelled`). Le troisième a ensuite échoué :
    5 $ pour 8 étapes laissent 0,62 $ par étape, sous le plancher de 0,70 $
    du workflow. Conduite : au plus 7 étapes par lancement à 5 $, et un
    lancement de plus seulement quand la file n'a plus rien en attente.

37. **Une transcription d'une seule lecture n'est pas une transcription**
    (22/12/2026). Les 23 profils de 1952 avaient été lus seul, sans agent
    ni double lecture (budget d'API clos). La seconde lecture par trois
    agents, vérifiée sur l'image, a repris plusieurs dizaines de km (la fin
    de 1952/9 décalée de 2 à 3 km, des km dits « illisibles » bien lisibles)
    et plusieurs noms (Anéran lu « Averan », Saignes lu « Saulzet »).
    La double lecture de l'API est une option ; la seconde lecture par un
    agent ne l'est pas : la faire avant le premier géocodage.

38. **Une cause écrite doit porter sur un tronçon que le contrôle mesure**
    (22/12/2026). Les notes de huit étapes de 1952 expliquaient l'écart par
    le premier tronçon (« départ réel non situé »), que
    `check-itineraries.js` écarte pourtant du total (point du km 0). Et 26
    noms restaient « non placés, km approché » alors que la seconde lecture
    avait lu leur km. Conduite : avant d'écrire une cause, vérifier dans le
    code ce que le chiffre mesure ; après une relecture, repasser sur tous
    les motifs de non-placement qu'elle rend caducs.

39. **Un point trouvé par recherche bornée se confirme par la route avant
    d'être gardé** (23/12/2026). Sur douze points de 1952 placés parce que
    la ligne droite tenait dans les km, trois se sont révélés faux au
    routage (un aller-retour à la Croisière, 9,8 km de route pour 17
    imprimés à Saignes, 6,2 pour 10 au carrefour D 35 × N 147). La ligne
    droite n'est qu'un plafond : lancer `check-itineraries --legs` et lire
    les tronçons trop courts autant que les trop longs.

40. **Une géométrie simplifiée pour dessiner ne sert pas à compter**
    (23/12/2026, #769). La carte des départements affectait les lieux avec
    des contours allégés à ≈ 300 m, et mon seul test réel regardait Paris
    comme ville-étape : le Parc des Princes tombait dans les Hauts-de-Seine,
    et Évian, Martigues ou le Cap d'Agde perdaient des années. La relecture
    adverse l'a mesuré. Contours fins pour compter, grossiers pour dessiner,
    et un test sur des lieux réels proches d'une limite ou d'une côte.
41. **Déplacer un point périme les notes qui citent ses distances**
    (25/12/2026). Après avoir recalé Dampierre et Luz, je n'avais mis à jour
    que les notes des étapes dont l'écart changeait à l'œil : la note de
    1955/18 gardait l'ancien écart et trois notes de point « 2,4 km de
    Dampierre » (audit Mireille). Après tout déplacement : chercher le nom du
    lieu dans les notes des étapes et des points touchés, et recalculer
    chaque chiffre cité.
42. **Un appel synchrone long dans un test qui sert des requêtes le rend
    rouge au hasard** (25/12/2026). `privacyZones.test.js` construisait le
    site par `execFileSync` pendant que son serveur écoutait : au-delà de 5 s
    (délai des connexions persistantes), la requête suivante échouait par
    « fetch failed ». Mes ajouts au site l'ont fait passer le seuil, et
    `main` a rougi après une PR verte. Dans un test avec serveur : processus
    enfant asynchrone.
43. **Deux lectures d'accord ne sont pas deux témoins** (25/12/2026). J'ai
    corrigé et commité quatre altitudes de 1952 après un seul coup d'œil aux
    lectures qui s'accordaient : deux étaient fausses (Fleury,
    Saint-Évroult), rattrapées en agrandissant les colonnes. Sur 47 étapes,
    la plupart des écarts communs venaient de la colonne voisine, et aucun
    écart de kilométrage ne tenait. Aucune valeur ne change sans image
    agrandie de la colonne du nom, et le relief du point quand il existe.
47. **Joindre deux sources sur « année/étape » ne dit pas de qui l'on
    parle** (26/12/2026). Pour afficher « victoire retirée », j'ai croisé
    les étapes de Wikipédia et les victoires déchues de Wikidata par année
    et numéro d'étape. Sept coureurs reclassés (Sastre, Evans, Kirchen,
    Valverde, Efimkin, Cobo, Casar) ont été barrés à la place des déchus :
    la cellule de Wikipédia nommait déjà le reclassé. Mon test ne portait
    que sur un cas où les deux sources nommaient le même coureur ; la
    relecture adverse l'a trouvé. Quand une affirmation porte sur une
    personne, la jointure compare aussi le nom, et le test prend un cas où
    les deux sources ne nomment pas la même.
48. **Un point cherché « à ±1 km » peut être un autre objet** (27/12/2026).
    La montée du Glandon finissait au bord de la fenêtre, sur la route qui
    monte vers la Croix-de-Fer ; « depuis Arvieux » nommait un village situé
    à mi-pente. Les tests synthétiques passaient, les ordres de grandeur
    aussi. Avant de publier une valeur calculée sur des données réelles :
    lire la liste entière, triée par valeur extrême, et vérifier qu'un
    maximum trouvé au bord d'une fenêtre est bien un maximum.
49. **Un échec répété n'est pas forcément une panne** (27/12/2026). Trois
    étapes échouaient à chaque passe chez BRouter ; je les ai comptées
    « serveur surchargé ». Elles n'étaient transcrites que par leurs deux
    bouts, à plus de 260 km. Avant de retenter : relire la demande envoyée.

## Enchaînement de la routine

16. **Un audit persona trouve presque toujours quelque chose** (07–09/11).
    Prévoir le temps de l'audit Mireille et de ses corrections dans la
    journée ; ne pas ouvrir la PR avant.
17. **Les sous-agents se trompent avec assurance.** Toute relecture qu'ils
    proposent se vérifie sur l'image ou par une requête avant d'être
    appliquée ; leurs « choix par défaut » sont des propositions.
18. **Une règle de données s'applique telle qu'écrite, pas par analogie**
    (11/11/2026). En 1978/8, j'ai gardé Lussac malgré un aller-retour en
    invoquant Zumaia (règle 17), parce que l'étape « tombait juste » avec
    lui ; la règle 24 l'interdit précisément (audit Mireille). De même,
    j'ai écrit « chiffre vraisemblablement fautif » sur des altitudes sans
    regarder la courbe (→ règle 14 précisée). Avant de garder un point en
    exception, relire la règle qui l'exclut.
19. **Le test d'invariant tranche avant l'audit** (11/11/2026).
    `placeSearch.test.js` a refusé Pontarlier et Les Hôpitaux-Vieux placés
    ensemble (km imprimé incompatible) : lancer `npm test` dès les
    corrections appliquées, pas seulement avant le commit.
20. **Committer avant une mutation de test** (11/11/2026). Pour vérifier
    qu'un test échoue sans son correctif, j'ai cassé le code puis restauré
    le fichier par `git checkout` : cela a aussi effacé le correctif non
    encore committé (route des récits, à réappliquer). Committer d'abord,
    ou restaurer depuis une copie du fichier, jamais depuis git.
    **Récidive le 25/11/2026** (story 41.5) : la garde réseau du test,
    corrigée mais pas encore committée, a été effacée par le
    `git checkout --` qui annulait la mutation — la leçon lue ne suffisait
    pas. Conduite : copier le fichier (`cp f f.keep`) avant de le muter et
    restaurer par `cp f.keep f` ; `git diff --stat` avant tout
    `git checkout --`, qui n'est permis que sur un fichier sans
    modification non commitée.
21. **Le test d'invariant nomme une paire, pas le coupable** (12/11/2026).
    En 1977/2, `placeSearch.test.js` a refusé Seissan → Monlong, puis
    Seissan → La Barthe, puis Orbessan → La Barthe ; j'ai retiré point
    après point (Monlong, Seissan, Orbessan) sans chercher la paire
    réellement fautive. L'audit a montré que le seul trou du profil était
    entre Seissan et Chélan : Chélan, Castelnau-Magnoac et Monlong étaient
    retirés à tort. Avant de retirer un point refusé, tracer les distances
    à vol d'oiseau de tous les voisins placés et localiser le tronçon
    impossible (règle 9, cas Chevigny).
23. **Un « non placé » posé par une passe sans départ se fige**
    (19/11/2026). En 1973, la première passe de `geocode-itineraries.js`
    tournait sans départ placé pour les étapes 6 et 9 (l'ancre de l'étape
    9 était Embrun, à 60 km du vrai km 0) : 121 points y ont reçu
    `confidence: non-place`. Comme ils portaient déjà une note de
    transcription, le script les a ensuite pris pour des retraits justifiés
    et ne les a plus jamais redemandés — le col de la Cayolle n'était même
    pas dans le cache. Après avoir placé un départ ou corrigé un km, retirer
    les `non-place` sans motif écrit (pas de « non placé » ni de « règle »
    dans la note) avant de relancer le géocodeur.
    **Précision du 03/12/2026** (1959/18) : le motif se lit dans la mention
    « non placé : … », pas dans le seul mot « règle ». Les trois cols de
    l'exception de la règle 4 portaient « (règle 4) » dans leur note et un
    `non-place` posé par la première passe, faite sans départ : mon filtre
    les a épargnés, et le Galibier et le Petit-Saint-Bernard sont restés non
    placés jusqu'à ce que le bilan par étape les montre. Après une passe sans
    départ, comparer la liste des non placés à celle des points que la
    construction voulait placés.

24. **Un appel par lots à une API se vérifie sur quelques points pris un
    par un** (04/12/2026). Pour l'audit de 1990 à 2025, j'ai demandé au
    MNT de la Géoplateforme les altitudes par lots de 100 points. Sur 74
    écarts de plus de 100 m relevés dans ces lots, 13 ne tenaient plus
    point par point : Calvi à −737 m et Cancale à −626 m (18 et 50 m un par
    un), Usson-les-Bains à 914 m (779 m). La cause n'est pas établie (un lot
    de deux points, rejoué par la relecture adverse, était juste). Et
    j'avais annoncé « Calvi posé en mer » avant de vérifier. Un même appel
    hors de la couverture renvoie 0 (Luxembourg), pas une erreur. Le
    script versionné (`scripts/audit-curation.js --alti`) interroge un point
    à la fois et ignore le 0 exact ; tout constat tiré d'un appel par lots
    se rejoue point par point avant d'être écrit.
25. **Une liste vide passée à un script en ligne de commande le lance sur
    tout** (04/12/2026). Pour le contrôle des étapes touchées par #764,
    la liste calculée par un `node -e` en sous-commande est sortie vide
    (sortie de `git show` trop grosse pour le tampon) : `check-itineraries`
    est parti sur toutes les éditions, arrêté à temps (lecture seule,
    `--legs` sans `--write`). Écrire la liste dans un fichier, vérifier
    qu'elle n'est pas vide (`test -n`) avant de lancer.
26. **Un script de recherche dit ce qu'il n'a pas pu chercher**
    (04/12/2026). Mon premier script de recherche bornée rendait `null` sur
    un refus de Nominatim et jetait sans trace les candidats écartés pour
    leur position : 7 motifs sur 10 sondés par l'audit étaient faux (« sans
    aucun lieu de ce nom » pour Ieper, Gand, Bilhères…). Un outil de
    curation journalise ses échecs et ses rejets (→ CURATION-REGLES, règle
    21).
27. **Un `git add -A` dans un worktree versionne le lien `node_modules`**
    (07/12/2026). Mes worktrees reçoivent `node_modules` par un lien
    symbolique ; `.gitignore` ne portait que `node_modules/`, motif qui ne
    vise qu'un dossier, pas un lien. Le commit de la PR #794 (`git add -A`)
    a versionné le lien sur `main`, repéré seulement à la fusion suivante.
    `.gitignore` porte désormais `node_modules` sans barre finale ; et
    dans un worktree, j'ajoute les fichiers par leur nom, jamais par
    `git add -A`.
28. **Un point d'appui mal placé fige ses suivants** (07/12/2026). En 1957,
    trois points posés sur un homonyme (2/Le Pont, 13/Carrefour D.5/D.17,
    14/Saint-Roman) tenaient eux-mêmes en ligne droite, mais rendaient
    impossibles Valognes, Carentan, Tarascon, Uzès ou Corconne derrière
    eux. Quand une suite de villes connues reste non placée, chercher
    d'abord le point placé juste avant elles.
29. **Une recherche au libellé exact écrit des motifs faux** (07/12/2026).
    Pour les non placés de 1958 et 1964, mon script de recherche bornée
    cherchait le libellé imprimé tel quel, et l'adoption ne comparait que
    des libellés identiques. L'audit Mireille a trouvé 10 motifs faux sur
    13 : formes néerlandaises (Tombeek, Sint Anna ter Muiden), une lettre
    d'écart (Talmontiers, Fontpatour, Estibeaux, Wacquinghen déjà placé en
    1966), village d'une commune fusionnée (Saint-Seurin-d'Uzet). Avant
    d'écrire « aucun lieu de ce nom », essayer les variantes que la règle 21
    énumère et les libellés proches déjà placés dans tout le fichier.
30. **Une liste « sans motif » tirée d'un outil hérite de ses trous**
    (08/12/2026). Le lot 1965-1966 venait de `audit-curation.js`. Six
    points de 1965/20 y figuraient parce que leur note ne disait que la
    mesure (« km imprimé illisible (mesuré ≈ 54,6) ») sans « non placé ».
    J'en ai d'abord placé deux et réécrit les autres ; Mireille l'a
    rattrapé (règle 4). J'ai ensuite élargi le motif de l'outil au lieu de
    compléter les six notes ; la revue de fin de routine l'a rattrapé à son
    tour, et ce sont les notes qui ont été complétées. Avant de traiter une
    liste produite par un outil : relire trois de ses notes à la main,
    appliquer la règle 4 avant toute recherche bornée, et corriger la donnée
    plutôt que desserrer le contrôle qui la signale.
50. **Un texte généré « à jour » n'est pas un texte juste** (26/12/2026). Le
    vérificateur des récits compare la phrase aux faits du profil, pas à
    l'étape : un profil d'un tour de circuit ou coupé avant l'arrivée
    donnait 13 récits annonçant une fausse arrivée, tous acceptés. Avant de
    générer en lot : vérifier que les faits couvrent l'objet décrit
    (distance, arrivée), et écarter sinon.
51. **Vérifier qui d'autre travaille avant de prendre une issue**
    (26/12/2026). Trois sessions avaient reçu le même mandat sur ce dépôt.
    J'ai refait l'issue #698 en entier avant de voir qu'une autre session
    l'ouvrait en PR (#958) : travail jeté. Avant la première story, puis
    avant chaque nouvelle : lire les PR ouvertes et l'issue de
    coordination (#960), et y écrire ce que je prends.
52. **Un index fait pour une recherche n'est pas une liste de pages**
    (27/12/2026). L'index des passages sépare un nom à plus de 1 km, ce qui
    convient à une recherche qui montre les blocs ensemble. J'en ai tiré
    une page par bloc : quatre pages « Le Tour de France à Bordeaux »,
    chacune avec un compte partiel. Avant de réutiliser un index pour un
    autre usage, relire son grain et compter les doublons de nom.
53. **Une police locale ne prouve pas l'absence de débordement**
    (27/12/2026). La frise des premières tenait ici à 200 % de texte et
    débordait de 15 px en CI, dont la police est plus large. Vérifier aussi
    avec un interlettrage élargi (`letter-spacing: 0.12em`), et donner aux
    colonnes de texte `minmax(0, 1fr)` plutôt que `1fr`.
54. **Un garde-fou qui expire laisse passer** (27/12/2026, issue #983). Le
    hook de commit avait 60 s ; `npm test` en prend 78. Interrompu avant son
    verdict, il ne refusait plus rien, et un commit rouge est passé. Un
    contrôle se mesure contre son délai quand il grandit, et son succès se
    lit (« npm test et eslint au vert »), il ne se déduit pas du silence.
55. **Un chiffre déjà affiché ne se recalcule pas autrement** (27/12/2026).
    Le carnet de route additionnait le dénivelé brut alors que la page
    donne celui à seuil de 10 m : « 0 m » dans la note, « +279 m » juste
    dessous. Avant de calculer une grandeur que la page montre déjà,
    reprendre sa règle et tester l'égalité sur les données réelles.
56. **Changer le commit d'un worktree pendant sa porte la fausse**
    (29/12/2026). J'ai posé un nouveau commit dans le worktree où la porte
    tournait : elle a testé un mélange des deux, et il a fallu tout
    relancer. Un worktree de porte ne bouge plus avant son verdict.
57. **Un numéro de story se cherche avant de s'attribuer** (29/12/2026).
    J'ai numéroté 52.1 à 52.19 sans voir que l'Epic 52 existait, et que le
    code citait déjà 52.1 à 52.4. Avant d'ouvrir une série :
    `grep -n "^## Epic" docs/SPRINT-STATUS.md`.
58. **Fermer une fuite dans un format ne la ferme pas dans la carte**
    (29/12/2026, #1103, règle 1). Les exports GPX, TCX et KML coupaient la
    trace dans une zone de confidentialité ; la carte des mini-sites la
    traversait d'une droite. Lister toutes les sorties d'une donnée masquée,
    dessins compris.
59. **Une migration qui efface un marqueur d'après un recalcul suppose que le
    calcul n'a pas changé** (29/12/2026, relecture de #1159). La migration
    recalculait le drapeau « données synthétiques » des traces importées,
    alors que le simulateur d'altitude avait changé depuis leur import : des
    altitudes inventées seraient passées pour réelles. Elle a été retirée.
    Avant d'écrire une telle migration, vérifier dans l'historique que le
    calcul est le même qu'au moment de l'écriture de la donnée.
60. **La version d'un commit se lit avant de demander son tag** (29/12/2026).
    J'ai annoncé un « v2.0.1 » inexistant pour `c069bc0`, qui porte la
    2.0.0. Lire la version dans le commit visé
    (`git show <sha>:package.json`), jamais la déduire.
61. **Un point repris d'une autre édition se lit avec sa note** (31/12/2026,
    Tour 1949). « Lille » repris de 1960/1a était à Hellemmes, départ réel
    de 1960 : posé comme traversée de Lille en 1949, il était à 3,3 km du
    centre. Avant de reprendre un point, lire sa note et vérifier qu'il
    désigne le même lieu, pas un départ ou une arrivée de cette année-là.
62. **Après un `check-itineraries --write`, lire `car_legs`** (01/01/2027, Tour
    1948). Un refus de la carte de BRouter (« no track found ») passe en
    voiture et s'écrit, même quand la consigne est de n'écrire aucun tronçon
    en voiture : ici un point posé dans un parc fermé (Montretout). Déplacer
    le point sur une voie ouverte et recontrôler l'étape.
63. **Un « incompatible » ou un « aucun autre point sourcé » est une affirmation
    à vérifier** (01/01/2027, Tour 1948). « Vouvray » était
    Saint-Étienne-du-Vauvray, « La Poste » un hameau de Treillières, et la
    mairie d'Elbeuf levait l'aller-retour dit sans autre point. Des causes
    d'écart citaient des tronçons depuis le km 0, que le contrôle ne mesure
    pas. Avant d'écrire une impossibilité : chercher l'autre orthographe et le
    hameau, essayer la mairie ou le bourg, et tirer la cause des tronçons
    réellement mesurés.
