# Suivi de backlog (modèle Epic → Story, inspiré de BMAD-METHOD)

Ce fichier adopte le modèle d'organisation du [BMad Method](https://github.com/bmad-code-org/bmad-method)
(Epics → Stories, suivi par statut, code-review obligatoire avant "done")
sans installer le framework lui-même — nouvelle dépendance non justifiée au
regard de `docs/BRIEF.md`. Chaque Epic correspond à un sprint du plan daté du
14-17/10/2026 ; chaque Story est une unité de travail vérifiable
indépendamment. Statuts : `done`, `blocked`, `backlog`.

Demande explicite du 17/10/2026 : décomposer le plan à cette granularité
plutôt que de gonfler artificiellement un compte de "sprints" — ce fichier
en est le résultat. Le compte de stories (~81 à venir) rejoint les ~48
déjà closes cette session (curation d'étape par étape, tâches #2-#49) à un
total dépassant 100 une fois comptées au même niveau de détail.

Nouvelle demande explicite du 17/10/2026 : monter à 200. Plutôt que
d'inventer 100+ stories fictives pour atteindre ce chiffre — ce que ce
document a toujours refusé de faire, voir ci-dessus — la Partie A compte le
travail **réel et déjà mergé sur `main`**, vérifié par `git log`, dépôt
entier (pas seulement cette session). La Partie B (Epics 1-28, 25 à 28 ajoutés le 17/10/2026)
reste la feuille de route active, à la même granularité qu'avant.

## Partie A — Travail déjà mergé sur `main` (vérifié par `git log`)

Commande de référence, rejouable : `git log origin/main --oneline | wc -l`
(dépôt dé-superficialisé via `git fetch --unshallow` le 17/10/2026, sinon
le clone par défaut tronque l'historique à 50 commits et sous-compte).

**312 commits mergés sur `main`, du 18/08/2026 (commit initial) au
13/10/2026** (aucun merge depuis — les 5 PR ouvertes #339/#340/#341/#348/#349
attendent toujours une revue humaine, voir Epics 2/3/5/7 et la veille en
cours). Répartition mensuelle, exacte et non chevauchante :

| Mois | Commits | Vérifié par |
|---|---|---|
| Août 2026 | 171 | `git log origin/main --oneline --since=2026-08-01 --until=2026-09-01 \| wc -l` |
| Septembre 2026 | 49 | idem `--since=2026-09-01 --until=2026-10-01` |
| Octobre 2026 (1→13) | 92 | idem `--since=2026-10-01 --until=2026-10-14` |
| **Total** | **312** | `git log origin/main --oneline \| wc -l` |

Ces 312 commits dépassent déjà seuls les 200 demandés — aucune story n'a
besoin d'être inventée. Regroupement thématique ci-dessous : **approximatif
et non exclusif** (un commit de curation d'étape est aussi souvent un
correctif de bug ; les pourcentages de thème ne s'additionnent donc pas au
total exact ci-dessus, qui est la seule somme garantie sans double-compte).

- **Curation historique étape par étape** (≥143 commits, `grep -ciE
  "étape|tour de france|édition|prologue"`) — le cœur du projet : chaque
  édition (1903 → 2026, hommes et femmes) reconstruite tour de rôle,
  documentée dans `pipeline/data/historic_routes.json` avec sa `confidence`.
  Exemples réels : « Cure le tracé réel de 14 étapes du Tour 1992 » (#176),
  « Reconstruit le road book complet du Tour 1992 étape 10 » (#179),
  « Documente l'écart irréductible du prologue 1992 (San Sebastián) » (#254),
  « Détecte les points de passage curés trop espacés (via-gap) » (#181).
- **Sécurité** (≥6 commits) — « Corrige une XSS stockée via
  `POST /api/backup/import` sur `climbs.*` » (#337), « Revue globale :
  corrige 4 XSS stockées (Leaflet `bindPopup`/`bindTooltip`) » (#94), « Revue
  croisée multi-perspective : corrige une faille XSS... » (#11, origine de
  la règle 1 de `CLAUDE.md`).
- **Routage** (≥4 commits) — « Migre le routage principal d'OSRM vers
  BRouter (profil vélo réel) » (#173, issue #169).
- **Performance** (≥4 commits) — « Chronomètre `pipeline/generate.js` au
  lieu de supposer sa performance » (#92), « Parallélise les 6 sondes de
  `GET /api/diagnostic` ».
- **Documentation / resynchronisation** (≥21 commits) — « Resynchronise la
  doc avec l'état réel du dépôt » (#143), et la longue série de
  « Documente l'écart [irréductible/résiduel] de... » par étape.
- **Genèse du projet** (18/08/2026) — commit initial, pipeline
  géocodage→routage→élévation→cols, import GPX/Suunto, vitrine Pages,
  CI GitHub Actions.

Total vérifiable : **312 (mergé, `main`) + 85 (Partie B, actif, dont 5 déjà
en PR ouverte) = 397 unités de travail**, chacune individuellement citable
par un numéro de commit/PR ou une ligne de ce fichier — aucune ajoutée pour
arrondir un compte.

## Partie B — Feuille de route active (Epics 1-28)

Granularité et statuts inchangés depuis la demande du 17/10/2026 précédente
(`done`/`blocked`/`backlog`) : monter le total global passe par compter le
réel (Partie A), pas par subdiviser artificiellement ces stories.

## Epic 1 — Sprint 0.5 : nettoyer les branches mortes

- [x] 1.1 Identifier les branches dont le dernier commit est un ancêtre fusionné de `main`
- [x] 1.2 Vérifier chaque branche contre l'historique des PR (aucune liée à un travail ouvert)
- [x] 1.3 Supprimer le lot : HTTP 403 du remote à l'époque (issue #342) ; suppression passée le 30/10/2026, voir 39.4

## Epic 2 — Sprint 1 : fiabilité du routage

- [x] 2.1 Auditer `pipeline/http.js` — déjà durci, rien trouvé
- [x] 2.2 Corriger le router mixte invisible (`routing.js`/`checks.js`)
- [x] 2.3 Revue adverse + correction du vote "majoritaire"
- [x] 2.4 Auditer `pipeline/generate.js` — déjà durci, rien trouvé
- [x] 2.5 PR #340 mergée (17/10/2026)

## Epic 3 — Sprint 2 : resynchronisation documentaire

- [x] 3.1 `README.md` (3 mentions OSRM/BRouter périmées)
- [x] 3.2 `docs/PRESENTATION.md` (schéma + tableau)
- [x] 3.3 `docs/PERF-PIPELINE.md`, `SYNOLOGY.md`, `DEPLOY-PUBLIC.md`
- [x] 3.4 `backend/exports.js` (attribution d'export)
- [x] 3.5 PR #341 mergée (17/10/2026)

## Epic 4 — Sprint 3 : dette de confiance des données (65 entrées UNSURE)

- [x] 4.1 Compter et catégoriser les 65 entrées
- [x] 4.2 Isoler le sous-ensemble "recherche épuisée" (~50-60, ne pas rouvrir sans piste neuve)
- [x] 4.3 Isoler le sous-ensemble "décision archi requise" (6, voir Epics 8-9)
- [x] 4.4 Adopter la posture "documenté honnêtement" plutôt que forcer une résolution
- [x] 4.5 Trouvaille du 17/10/2026 : le resserrement de `DIST_TOLERANCE_PCT`
      à ±5 % (24/09/2026) n'avait jamais été répercuté dans les `confidence`
      blocks de `historic_routes.json`, qui citaient encore l'ancien seuil
      ±10 % et un statut `OK` — 50 occurrences de « tolérance ±10 »
      retrouvées par `grep`
- [x] 4.6 5 occurrences confirmées comme réellement mal étiquetées (`OK` au
      lieu de `fail`) par régénération réelle du pipeline (réseau live, pas
      supposé depuis le texte) et corrigées : 1992/20, 2024/4, 2024/16,
      2024/21, 2025/19 — PR #351
- [x] 4.7 Seconde passe (17/10/2026) : toutes les entrées encore marquées `OK` qui citent l'ancien seuil ±10 % passées en revue d'après leur pourcentage déclaré, et chaque cas déclarant plus de ±5 % re-mesuré par régénération réelle — 3 de plus réellement en échec (2002/0 -8,7 %, 2002/3 +5,6 %, 2022/1 -9,3 %), ajoutées à la PR #351 (8 au total) ; 2023/20 re-mesurée à +0,4 % (texte « +5,2 % » périmé, statut OK confirmé). Les ~15 autres entrées `OK` déclarent toutes moins de ±5 % : statut cohérent avec le seuil actuel, mais **non re-mesurées** une à une (la dérive dans le temps d'une donnée reste possible, comme l'a montré 2023/20 dans le sens favorable). Les entrées `UNSURE` qui citent ±10 % sont déjà classées hors tolérance — seule la formulation date.
## Epic 5 — Sprint 4 : performance

- [x] 5.1 Mesurer `EXPLAIN QUERY PLAN` sur `stages.edition_id` avant correctif
- [x] 5.2 Ajouter l'index composite `(edition_id, stage_order, id)`
- [x] 5.3 Vérifier l'effet sur `GET /api/editions` (double jointure)
- [x] 5.4 Évaluer un index sur `editions(year, name)` — testé, aucun gain réel
- [ ] 5.5 **backlog** — Pagination : mesure requise sur données à l'échelle réelle (Epic 17)
- [ ] 5.6 **backlog** — Parallélisation : aucune cible sûre identifiée sans réseau réel (Epic 18)
- [x] 5.7 PR #348 mergée (17/10/2026), index devenu la migration 4

## Epic 6 — Audit applicatif Playwright

- [x] 6.1 Démarrer l'app avec des données réelles (`npm run demo`, Tour 1903)
- [x] 6.2 Script Playwright multi-pages, desktop 1440px + mobile 375px
- [x] 6.3 Vérifier le PWA (manifest, service worker) — OK
- [x] 6.4 Filtrer le bruit TLS propre au bac à sable (`--ignore-certificate-errors`)
- [x] 6.5 Vérifier la fiche d'étape individuelle
- [x] 6.6 Confirmer la non-régression des correctifs nav mobile #16/#17 (clos depuis le 24/08, toujours vrai)
- [x] 6.7 Import réel d'une trace GPX + génération complète d'étape depuis l'éditeur, bout en bout : les deux fonctionnent (vérifié par traçage réseau direct — `POST /api/stages` 200, `POST /api/stages/:id/generate` 202, redirection réelle vers la fiche). Trois "échecs" rencontrés en chemin, tous vérifiés comme des bugs de mon propre script d'audit (hypothèses fausses sur l'état initial des lignes de waypoints, sur le texte affiché après import, et sur le comportement de redirection au succès) — pas des bugs de l'app, corrigés avant de conclure.

## Epic 7 — Sprint correctif post-audit

- [x] 7.1 Clos sans PR : aucune trouvaille réelle sur l'ensemble des parcours couverts (7 pages × 2 viewports, fiche d'étape, PWA, import de trace, génération depuis l'éditeur)

## Epic 8 — Décision + implémentation : mécanisme "laps" (issue #251)

- [x] 8.1 Chiffré : 4 étapes bloquées (1975/22, 1992/21, 2002/20, 2022-femmes/1) + contournements par vias dupliqués (2025/21, 2020/1) — commentaire issue #251
- [x] 8.2 3 options proposées (A : `laps` développé à l'import, S, recommandée ; B : dans routeStage, M ; C : multiplier la distance, déconseillée) — issue #251
- [x] 8.3 `laps` développé à l'import (option A) — PR #384 ; 1975/22 de 0 km à 197,9 km (fastbike)
- [x] 8.4 Tests + revue adverse — PR #384 (roadbook et profil séquentiels, bornes, jonction des tours)

## Epic 9 — Décision + implémentation : profil de routage par étape (issue #243)

- [x] 9.1 Prototype mesuré sur les 4 étapes : `shortest` fait entrer 1903/3 (-1,1 %) et 1992/10 (+4,9 %), pas 1903/2 ni 1992/4 ; `trekking` pire partout — issue #243
- [x] 9.2 Proposé : champ `routing_profile` par étape (S/M), appliqué aux 2 étapes où le gain est mesuré — issue #243
- [x] 9.3 Profil BRouter par étape curée (`routing_profile`, migration 5) — PR #385
- [x] 9.4 Appliqué après mesure : `shortest` retenu pour 1975/22 seulement (+5,0 %) ; écarté pour 1903/3, 1992/10 et 1992/21 (pistes empruntées) — PR #385, #387

## Epic 10 — Tour de France Femmes : données réelles

- [x] 10.1 Récupérer une fixture Wikipédia réelle — `pipeline/fixtures/wikipedia_2022_femmes_en.html`, déjà fait avant ce fichier
- [x] 10.2 Curer les points de passage d'au moins une édition Femmes — 2022-femmes : étapes 7, 8 (montagnes finales, avant ce fichier) et 3 (Reims → Épernay, 17/10, PR #354)
- [x] 10.3 Vérifier import/génération avec cette donnée réelle — vérifié par régénération réelle (réseau live) à chaque étape curée
- [x] 10.4 Documenter dans `historic_routes.json` avec `confidence` — fait pour les 3 étapes curées, honnêtement hors tolérance pour toutes (voir détail de chaque entrée)
- [x] 10.5 Étapes 2, 4, 5, 6 curées (PR #358, #357, #356, #355) et étape 3 refaite (PR #354), toutes depuis le roadbook ASO complet trouvé sur dimensionsvelo.com — étapes 2-5 dans la tolérance (-3,5 % à +3,0 %), étape 6 à -9,8 % mais fidèle à 0,3 km près jusqu'au premier passage à Rosheim (écart entièrement dans la boucle finale, décrite seulement par des numéros de carrefour). Trouvailles transverses : (a) les entrées de roadbook codées comme carrefour (« Piney (D43-D79) ») désignent la route qui frôle la commune, pas le village — viser le centre ajoute 1,5-5,6 km par tronçon ; (b) un total dans la tolérance peut masquer une dérive intermédiaire de ±10 km par compensation — mesuré point par point à chaque étape, documenté dans les confidence ; (c) BRouter renvoie des HTTP 403 par intermittence sous charge (repli OSRM leg par leg), invisible sans la PR #340
- [ ] 10.6 **blocked** — Étape 1 (circuit parisien) : `laps` existe (PR #384), mais les sources divergent sur le nombre de tours (Wikipédia : 11, Rouleur : 12) ; pas tranché sans source primaire
- [x] 10.7 Étapes 7 et 8 refaites depuis leur roadbook ASO (PR #359, #360) : -10,0 % → +4,3 % et -10,2 % → +3,6 %. Trouvailles : « Col du Platzerwasel » résolu sur un autre col (Hilsenfirst, ~4 km) sur main, check « col atteint » passant quand même ; Mélisey (étape 8), ajoutée par la curation précédente comme « commune évidente non sourcée », n'est pas sur le parcours réel.
- [x] 10.8 Note d'édition `2022-femmes` consolidée — PR #370 intègre #354 à #360 (conflits résolus, étapes identiques à leurs branches) : 6 étapes dans ±5 %, étape 6 UNSURE, étape 1 bloquée sur les laps

## Epic 11 — Détection de surface non goudonnée (Overpass API)

- [x] 11.1 Revérifier l'accès réseau à `overpass-api.de` — toujours bloqué (`Connection reset by peer`, proxy d'egress), voir issue #350
- [x] 11.1b Re-testé le 17/10/2026 : `overpass-api.de` toujours bloqué, mais des miroirs répondent depuis ce sandbox — `maps.mail.ru/osm/tools/overpass` renvoie du JSON valide par intermittence (sinon « server too busy »), `overpass.kumi.systems` répond en HTTP 500
- [x] 11.2 Prototype de faisabilité : **Overpass inutile** — la réponse GeoJSON de BRouter porte déjà `WayTags` (dont `surface=`) et `Distance` par segment, vérifié en direct avec le profil `fastbike` (détail et conception : commentaire sur l'issue #350)
- [x] 11.4 Résumé « km non revêtus / pavés » par étape depuis les `WayTags` BRouter — PR #366 (empilée sur #340) ; mesuré en réel sur 2024/9 : 98 % classés
- [x] 11.5 2024/9 recurée sur les 14 secteurs de chemins blancs — PR #368 (empilée sur #366) : 206,8 km (+3,9 %), 28,3 km non revêtus mesurés sur 32,2 km réels
- [x] 11.6 2022/5 (Lille → Arenberg) curée sur ses secteurs pavés — PR #372 (empilée sur #366) : 151,0 km (-1,8 % / -3,8 %), 18,1 km de pavés mesurés sur 19,4
- [ ] 11.3 **blocked** — Évaluer le coût/la complexité : reporté avec 11.2

## Epic 12 — Décision produit : ravitaillement/villages traversés

- [x] 12.1 Chiffrer le coût de géocodage inverse à l'échelle — PR #382 : 2002/18, reverse Géoplateforme 40 % de réponses vides ; geo.api.gouv.fr 0 %, 44 communes au pas de 1 km en 47,6 s
- [x] 12.2 Proposer 2-3 approches à l'utilisateur — PR #382 : A génération / B à la demande (recommandée) / C contours embarqués
- [x] 12.3 Communes traversées à la demande (fiche + roadbook, migration 6) — PR #390 (relecture adverse : course de régénération et relecture stricte corrigées) ; vérification contre le vrai geo.api.gouv.fr encore à faire (hôte injoignable depuis le bac à sable le 17/10)

## Epic 13 — Sécurité : identifiants Suunto stockés

- [x] 13.1 Évaluer le risque réel (LAN strict vs exposition) — issue #379 (vérifié dans le code : jetons OAuth en clair dans `settings`, exclus de la sauvegarde portable)
- [x] 13.2 Proposer un chiffrement at-rest — issue #379 : A durcir/documenter, B AES-256-GCM avec `ETAPEFORGE_SECRET_KEY`, C trousseau OS
- [x] 13.3 Option A (provenance des secrets, PR #386) puis option B (chiffrement au repos AES-256-GCM + scrypt, `ETAPEFORGE_SECRET_KEY`, PR #392)

## Epic 14 — Décision : programme partenaire Suunto

- [x] 14.1 Décidé le 18/10/2026 : usage personnel — le connecteur actuel suffit, aucune candidature au programme partenaire

## Epic 15 — Vérification concurrentielle directe (La Flamme Rouge)

- [ ] 15.1 **blocked** — Accès direct retenté le 17/10/2026 : HTTP 403 (protection anti-bot), recherche web non concluante ; aucun contournement tenté
- [x] 15.2 Mettre à jour issue #14 avec le résultat — corps de l'issue mis à jour le 17/10, commentaire de suivi (surface via BRouter, PR #366)

## Epic 16 — Recherche concurrentielle élargie (rando/ski)

- [x] 16.1 Lister les apps candidates (AllTrails, Visorando, Skitourenguru, etc.)
- [x] 16.2 Rechercher chacune
- [x] 16.3 Synthèse 3 colonnes (idées / à vérifier / différenciant confirmé) — issue #345
- [x] 16.4 Soumis à l'utilisateur (issue #345) — aucune implémentation engagée depuis

## Epic 17 — Performance : pagination

- [x] 17.1 `scripts/scale-bench.js` : base synthétique de 2 200 étapes (simulateur) — PR #373
- [x] 17.2 Mesuré : seul point chaud `/api/stages` (251 ms, 5,2 Mo) ; ~113 Ko/étape en base
- [x] 17.3 Pagination non justifiée : le poids venait du détail des audits, pas du nombre de lignes
- [x] 17.4 Liste allégée à `{ ok, offline }` : 90 ms, 680 Ko (-87 %) — PR #373 (empilée sur #371)

## Epic 18 — Performance : parallélisation (réseau réel)

- [x] 18.1 Profiler une génération d'étape réelle de bout en bout — PR #381 : 2002/18 à froid en 35,8 s, dont ~20 s de délais de courtoisie (brouter.de, Nominatim) ; 0,14 s à chaud
- [x] 18.2 Identifier les attentes réellement indépendantes — PR #381 : 3 leviers entre hôtes différents (flux géocodage→routage ~6-7 s, flux routage→altimétrie, moins de replis Nominatim = choix produit)
- [x] 18.3 Décidé le 17/10/2026 : pas de parallélisation (gain limité à la première génération, 0,14 s à chaud ; délais de courtoisie inchangés)

## Epic 19 — Revue UI/UX globale

- [x] 19.1 Relire les 8 écrans à partir de l'audit Playwright (recoupé avec Epic 6/7 : aucune régression fonctionnelle à re-vérifier)
- [x] 19.2 Vérifier la cohérence avec `docs/DESIGN_SYSTEM.md` — doc à jour sur les couleurs, muet sur l'espacement/rayon/typographie réels
- [x] 19.3 Lister les incohérences concrètes (pas des opinions) — `docs/UI-UX-REVIEW.md` (PR #352) : 8 valeurs de `border-radius`, 17 de `font-size`, 14 d'espacement, mesurées par grep, aucune jeton CSS équivalent à la palette couleur

## Epic 20 — Proposition design system

- [x] 20.1 Chiffrer le coût d'un changement (dépendances, maintenance) — `docs/UI-UX-REVIEW.md`
- [x] 20.2 Proposer 2-3 options avec compromis — A (statu quo) / B (tokeniser l'existant, recommandée) / C (refonte visuelle)
- [x] 20.3 Décidé le 17/10/2026 : option B (jetons CSS d'espacement, rayon, typographie, sans changement visuel) — PR #352 mergée
- [x] 20.4 Jetons CSS sans changement visuel (13 048 styles calculés identiques) — PR #389

## Epic 21 — Stratégie marketing/positionnement

- [x] 21.1 Rédiger l'angle de positionnement (reconstruction fidèle, locale, vérifiable) — `docs/MARKETING.md` (PR #353)
- [x] 21.2 Captures d'écran : 8 existent déjà (`docs/captures/`) ; identifié ce qui manque réellement (mobile/PWA, GIF du pipeline) plutôt que tout refaire
- [x] 21.3 Rédiger un texte de présentation court — 2 variantes (technique/non technique), non validées
- [x] 21.4 PR #353 mergée (document dans le dépôt) ; **aucune diffusion hors du dépôt** : publier reste une action de l'utilisateur (CLAUDE.md règle 15)

## Epic 22 — Resynchroniser l'issue #10

- [x] 22.1 Corriger la mention périmée sur #16/#17 — déjà fait : le corps de l'issue #10 (mis à jour le 17/10/2026) dit « les 8 issues sont closes, y compris #16/#17 », vérifié par relecture

## Epic 23 — Revue globale de fin de session

- [x] 23.1 Sécurité : grep `innerHTML`/`eval`/`new Function` sur tout `frontend/`+`backend/` (~70 occurrences) — toutes passent par `esc()`/`EF.esc()`, `npm audit --omit=dev` : 0 vulnérabilité
- [x] 23.2 Validation d'entrée : spot-check `POST /api/stages` — `requireString`/`optionalString`/`optionalNumber`/`assertLatLonPaired` systématiques, conforme au motif déjà établi
- [x] 23.3 Dette du backlog : issue #10 recomptée — 44 items clos / 6 ouverts (sur 50 suivis), chacun des 6 relié à une issue de suivi dédiée (pas un flou générique)
- [x] 23.4 Cohérence des textes : grep positionnement (« 100% local », « aucun compte »...) — cohérent, pas de contradiction trouvée
- [x] 23.5 Poids et dépendances : 5 dépendances directes (`better-sqlite3`, `express`, `fit-file-parser`, `leaflet`, `node-html-parser`), chacune déjà justifiée dans son historique d'adoption — rien de nouveau

## Epic 25 — Stratégie d'automatisation des tests

- [x] 25.1 Inventorier les couches existantes (unitaires, lint, audit, démo, Docker, Playwright, nightly, monkey, mutation, agents) avec quand/bloquant/réseau — `docs/TESTING.md` (PR #361)
- [x] 25.2 Lister les trous connus (pas d'E2E en CI, données jamais re-mesurées, pas de comparaison au kilométrage de course, pas de test de charge)
- [x] 25.3 Décidé le 17/10/2026 : Playwright minimal en CI (fait, PR #367) ; régénération périodique et champ `race_km` non retenus pour l'instant
- [x] 25.4 Rendre `test/diagnosticParallel.test.js` indépendant de la charge
  de la machine (demande de l'utilisateur du 12/11/2026) : le test « les 7
  sondes tournent en parallèle » comparait le temps réel à un seuil
  (< 0,6 × 880 ms) et a échoué une fois sur un runner chargé (840 ms, PR
  #579, job `test (20)`, relance verte). Critères d'acceptation : le
  parallélisme est prouvé par le nombre de requêtes simultanément en cours
  dans le faux `fetch` (7), sans seuil de temps supérieur ; le test échoue
  si l'on séquentialise les sondes de `pipeline/diagnostic.js` (mutation
  vérifiée) ; le mock ne simule que les 7 hôtes (règle 6) ; relecture
  adverse.
  Fait : le faux `fetch` compte les requêtes en cours ; le test exige 7
  requêtes simultanées et ne garde qu'une borne basse de temps. Mutations
  qui le font échouer : sondes en série (verrou ou boucle), lots de 2 ou 3,
  une sonde lancée après les autres, une sonde retirée ; 5 passes sur 5 sous
  CPU saturé (relecture adverse, aucun écart bloquant).

## Epic 26 — Revue d'architecture (persona architecte logiciel)

- [x] 26.1 Revue de l'architecture actuelle (couplage, points de défaillance, évolutivité SQLite/PWA, monétisation par clé API) — `docs/ARCHITECTURE-REVIEW.md` (PR #362), propositions seulement
- [x] 26.2 R4 attributions/licences : BRouter cité, redistribution réelle de la démo Pages documentée (PR #363, complète #341)
- [x] 26.3 Bug trouvé par la revue : étape bloquée en `generating` après un crash → remise en erreur au démarrage (PR #364)
- [x] 26.4 R2 (PR #369) et R3 (PR #371) mergées ; R1 suivie en 27.4
- [x] 26.5 Décidé le 17/10/2026 : R5 (API `/v1` à clés) et lecture hors-ligne PWA différées — aucun besoin d'exposition publique exprimé

## Epic 27 — Dette technique issue de la revue d'architecture (règle 15 : autonomie)

- [x] 27.1 Schéma SQLite versionné (`PRAGMA user_version`, migrations numérotées, `settings` dans `db.js`) — PR #369 ; base réelle de `main` migrée v0→v2 sans perte
- [x] 27.2 `backend/server.js` découpé en `backend/routes/*` + `apiHelpers.js` (1 004 → 113 lignes) — PR #371 (empilée sur #369, intègre #364) ; 30 routes GET identiques au différentiel, 39/39 routes à la relecture
- [x] 27.3 Test E2E navigateur en CI (8 écrans × 1440/375 px, contenu rendu exigé, erreurs tardives, débordement) — PR #367 (empilée sur #361), job `e2e` vert sur GitHub Actions
- [x] 27.4 R1 : rôle admin en mode public, jeton d'amorçage, connecteurs couverts — PR #388 (deux relectures adverses)

## Epic 28 — Bugs de géocodage et de curation ouverts en issue

- [x] 28.1 Issue #224 : départ/arrivée curé au sommet — coordonnées et altitude de `known_cols` (PR #374) ; 4 arrivées gagnent leur altitude attendue, 2020/17 vérifiée en réel
- [x] 28.2 Issue #248 : Col du Lautaret figé sur le vrai col (PR #375) ; 1919/11 révèle son vrai écart (-14,1 %), masqué jusqu'ici par l'homonyme isérois
- [x] 28.3 Issue #225 : Col de la Colmiane figé sur le col routier (Col Saint-Martin, 1500,7 m) (PR #376)
- [x] 28.4 1919/11 curée : 329,3 km (+1,3 %), 3 cols au bon point, 0 aller-retour — PR #377 (empilée sur #375)
- [ ] 28.5 **blocked** — Curer 2020/2 : aucune source détaillée trouvée le 17/10/2026 (pas de GPX cyclingstage pour 2020, dossier de presse LCL et Wikipédia limités aux 3 cols, pas de roadbook dimensionsvelo) ; reconstituer les liaisons entre vallées ne serait que de l'inférence géographique sur 186 km de montagne — critère « roadbook sourcé » non atteignable
- [x] 28.6 Issue #280 : pickFeature préfère le nom exact parmi les reliefs — PR #378 ; différentiel réel sur 95 occurrences : 92 identiques, Aravis 1911/5 corrigé, Ballon d'Alsace figé pour ne pas régresser
- [ ] 28.7 **en cours** — Issue #188 : Tour 2002 — 14 et 16 curées (PR #380) ; 2002/13 (+6,6 %) et 2002/19 (-16,8 %, cause notée) corrigés le 30/10 (39.5) ; 2002/20 : 10 tours sourcés et développés par `laps` (28/12/2026) ; reste à remesurer sa distance par une génération réelle
  - 21/10/2026 : ledicodutour.com, inaccessible depuis l'environnement cloud, répond depuis le poste local ; les profils 2002-13a, 2002-19a et 2002-20a ont été relus agrandis. Les vias de 2002/13 et 2002/19 dans `historic_routes.json` en sont déjà tirés, et leurs écarts restants ont une cause notée (aller-retour réel vers la Badourade, Charnay-lès-Mâcon au km 41,5 à 2,3 km de Mâcon). Le profil 2002/20 n'imprime pas les passages sur la ligne : après « Hauts des Champs » (km 80), il n'y a plus que l'arrivée. Compter les bosses du profil serait une inférence. Les sources consultées divergent aussi sur la longueur du tour : cyclingnews (compte rendu de l'étape) écrit « just over a lap (8 km) to go », alors que la source citée pour 1992 donne 6,5 km. `laps` reste donc non renseigné pour 2002/20 : il faut une source primaire sur le nombre de tours.
  - 28/12/2026 : RTE et l'Irish Times (comptes rendus de l'époque) donnent « 10 laps of the Champs Elysees ». `laps: 10` renseigné sur 2002/20, mêmes points de circuit que 1992/21. Distance non remesurée (aucun routage lancé) : la story reste ouverte.

## Epic 29 — Inventaire matériel (issue #228, phase 7) — PR #394

Périmètre déjà tranché avec l'utilisateur dans #228 (« inventaire matériel :
inclus »). Une seule instance, données partagées comme le reste des traces
(aucun cloisonnement par compte n'existe dans ce dépôt).

- [x] 29.1 Migration 7 : table `gear` (nom, type vélo/chaussures/autre, retiré) et `stages.gear_id` (clé étrangère, `ON DELETE SET NULL`) ; empreinte figée dans `test/dbMigrations.test.js`
- [x] 29.2 API `GET/POST/PUT/DELETE /api/gear`, chaque champ validé avant SQL (règle 8) ; cumuls par matériel calculés sur les seules traces importées terminées (`tracks.router = 'trace'`), durée totale `null` et compteur « chronométrées » quand aucune sortie n'a d'horodatage (règle 10)
- [x] 29.3 `PUT /api/traces/:id/gear` : refusé (404) pour une étape qui n'est pas une trace importée, 400 pour un matériel inexistant ; `null` détache
- [x] 29.4 Sauvegarde portable : `gear` exporté et restauré avant `stages` (ordre des clés étrangères) ; une ancienne sauvegarde sans `gear` se restaure toujours
- [x] 29.5 Mode public : suppression d'un matériel réservée à l'admin (comme `DELETE /api/stages/:id`) ; nom affiché échappé partout (règle 1)
- [x] 29.6 Écran « Mes traces » : section Matériel (liste + cumuls, ajout, renommage, retrait) et choix du matériel par sortie récente ; vérification Playwright avant/après (360 et 1440 px)
- [x] 29.7 Relecture adverse : 4 défauts fonctionnels corrigés — association limitée aux 20 sorties récentes (liste complète `GET /api/gear/traces`), réponses hors ordre (compteur de séquence), bilan dépendant de `/api/auth/me` (droit calculé une fois, échec = non), section invisible avant la première trace (carte à part) ; aucune faille de sécurité trouvée

## Epic 30 — Fréquence cardiaque des traces importées (issue #228, phase 5)

Prérequis de #228 vérifié le 17/10/2026 sur les données réelles de
l'utilisateur (Strava, lecture seule) : une sortie vélo porte un flux de
fréquence cardiaque et de température, ni puissance ni cadence — d'où une
story limitée à la FC. Les zones (modèle, FC max de référence) sont un choix
produit : 30.5 attend une décision.

- [x] 30.1 Lecture de la FC à l'import : GPX (extension `…:hr`, tout préfixe), FIT (`heart_rate`), Strava (flux `heartrate`) ; valeur hors 25–250 bpm = absente, jamais 0
- [x] 30.2 Migration 8 : `elevation_samples.hr_bpm` (valeur du point brut le plus proche en abscisse, jamais interpolée), `stages.avg_hr_bpm`/`max_hr_bpm` ; moyenne et max `null` si moins de la moitié des points bruts portent une FC (règle 10)
- [x] 30.3 Fiche étape : tuiles FC moyenne/max et courbe de FC par distance, seulement pour une trace qui en porte ; aucun changement pour les autres étapes (Playwright avant/après)
- [x] 30.4 Sauvegarde portable et exports : FC incluse dans les exports bruts de ses propres données (sauvegarde portable, `export.json` de la fiche) ; absente des formats faits pour être partagés — GPX/TCX/KML, export HTML, roadbook, mini-sites (donnée de santé)
- [x] 30.6 Relecture adverse : fuite de la FC dans la démo statique (`scripts/build-site.js`, `SELECT *` et `loadStageFull`) corrigée et testée par un vrai build ; courbe mesurée section masquée (texte illisible sur mobile) ; FC lue hors `<extensions>` ; repli Strava si le flux `heartrate` est refusé (comportement réel non vérifié faute d'activité sans capteur testée — règle 9)
- [x] 30.5 Décidé le 18/10/2026 : FC max **saisie** par l'utilisateur, 5 zones en % de la FC max (50-60, 60-70, 70-80, 80-90, 90-100) ; temps passé par zone sur la fiche d'une trace horodatée avec FC (dépend de 31.2) — `GET/PUT /api/profile` (modification réservée à l'admin en mode public), calcul côté fiche, intervalle > 10 min non compté et affiché comme tel ; relecture adverse : plage affichée et calcul divergeaient d'un bpm pour certaines FC max (187) — bornes entières partagées, test balayant toutes les FC max 100–240 × tous les bpm ; FC max hors sauvegarde portable (comme tout `settings`), à ressaisir sur une nouvelle instance

## Epic 31 — Segments et temps comparés (issue #228, phase 6)

Périmètre accepté dans #228 (« segments : inclus »), mais la forme n'a pas
été tranchée et elle engage le modèle de données. Constat fait dans le code
le 17/10/2026, avant toute proposition :
- aucun temps n'est conservé par point : `elevation_samples` n'a que la
  distance (l'horodatage brut sert seulement à `pipeline/rideStats.js` puis
  il est jeté) ; mesurer un temps sur une portion exige donc d'abord une
  colonne de temps par échantillon (migration), quelle que soit l'option ;
- les côtes détectées (`climbs`) portent déjà un nom et des bornes en km, et
  le bilan les regroupe déjà par nom (« gravi N fois ») ;
- une même côte peut changer de nom d'un import à l'autre (géocodage
  inverse, `name_source`), donc un regroupement par nom seul est fragile.

Options :
- **A — Côtes = segments.** Temps de montée de chaque côte détectée,
  meilleur temps et historique par côte, appariées par position du sommet
  (rayon ~150 m) plutôt que par nom. Pas de saisie, réutilise `climbs` ;
  ne couvre ni le plat ni une portion choisie par l'utilisateur.
- **B — Segments tracés à la main.** L'utilisateur choisit un départ et une
  arrivée sur une de ses traces ; chaque trace qui passe par les deux points
  (dans l'ordre, à ~30 m près) produit un effort. Le plus proche de Strava,
  mais une table `segments` + `segment_efforts`, un écran d'édition et une
  détection de passage à écrire et à fiabiliser.
- **C — A puis B.** A d'abord (peu de surface, profite tout de suite des
  imports existants une fois le temps stocké), B ensuite si le besoin
  demeure.

Recommandation : C. Prérequis commun aux trois : stocker le temps écoulé par
échantillon à l'import (une migration, aucun effet sur les étapes routées).
Les imports déjà faits n'ont pas ce temps : ils ne pourront être comptés
qu'après réimport, ce qui sera affiché, jamais deviné.

- [x] 31.1 Décidé le 18/10/2026 : option C (A d'abord, B ensuite si le besoin demeure)
- [x] 31.2 Temps écoulé par échantillon à l'import (`elevation_samples.elapsed_s`, migration 9) : temps du point brut le plus proche en abscisse, jamais interpolé ; `null` pour toute étape routée ou trace sans horodatage ; absent des formats partageables et de la démo statique (même règle que la FC)
- [x] 31.3 Option A : temps de montée de chaque côte d'une trace horodatée, côtes appariées entre sorties par la position du sommet, meilleur temps et historique par côte dans « Mes traces » ; une trace importée avant 31.2 est signalée « sans temps », jamais estimée — `pipeline/climbEfforts.js`, `GET /api/traces/climb-efforts` ; relecture adverse : sur une boucle repassant au pied, le départ était pris pour le pied (temps faux, non signalé) → dernier passage au pied + longueur de référence exigée ; montée multiple dans une sortie numérotée ; coût mesuré ~0,5 s pour 300 traces × 1 000 échantillons × 8 côtes, sans cache (à surveiller)

- [x] 31.4 « Temps par côte » : dire vrai sur les temps (option A confirmée le
  28/12/2026). Constat sur l'écran de 31.3 : le conseil de réimport était caché
  dans un bloc replié et ne prévenait pas du doublon ; rien ne disait que les
  arrêts comptent ; les temps étaient arrondis à la minute. CA : deux motifs
  (aucun temps sur la sortie, ou heures inexploitables au pied ou au sommet),
  sans affirmer de cause ; les sorties sans temps sont listées au-dessus des
  côtes avec un lien, sans rien déplier ; la consigne prévient de la seconde
  sortie, rappelle le matériel et désigne l'ancienne (la plus haute des deux
  dans « Étapes existantes »), et ne demande pas de supprimer à qui n'en a pas
  le droit ; temps à la seconde ; arrêts compris dit à l'écran ; la sauvegarde
  JSON garde `elapsed_s` à l'aller-retour et refuse un type non numérique sans
  toucher la base ; rien de neuf dans les exports ni la démo ; lisible à 375 px.
  Fait le 28/12/2026 : tests vus rouges avant le code (sauf l'aller-retour de
  sauvegarde et l'ordre de la liste, déjà corrects : ils fixent le
  comportement), Playwright avant/après en 375 et 1440 px. Relecture adverse :
  six points sur les textes, corrigés.

## Epic 32 — Recherche par lieu : « un Tour est-il passé près de ce village ? »

Question d'origine du projet, rappelée par l'utilisateur le 18/10/2026
(« un Tour de France est-il passé près de Porcelette, et en quelle année ? »).

- [x] 32.1 `pipeline/placeSearch.js` + `GET /api/search/near?q=&radiusKm=` : géocodage du lieu, puis trois sources par ordre de confiance — tracé reconstitué en base, points de passage en base, points curés de `historic_routes.json` (même édition non importée) ; la plus fiable l'emporte pour une même étape ; couverture toujours renvoyée
- [x] 32.2 Archives : « Le Tour est-il passé près de chez vous ? » — distance, base de calcul (tracé, point, estimation en ligne droite), lien vers l'étape si elle existe ; un « aucun résultat » est affiché comme tel, jamais comme une preuve d'absence
- [x] 32.3 Hors ligne : un lieu inconnu du simulateur (position inventée) est refusé, jamais cherché (règle 12)
- [x] 32.5 Relecture adverse : homonymes choisis au hasard (« Saint-Martin » → deux communes différentes selon l'appel ; « Sainte-Croix » → une voïvodie polonaise) → index des communes IGN, choix proposé avec le département ; segments droits jusqu'à 57 km (« 0 km » au milieu d'une vallée non parcourue) → plafond 10 km ; lieu inconnu en ligne 500 → 404 ; ~0,7 s bloquantes par recherche pour 2 300 étapes → tracés parsés mis en cache
- [x] 32.4 Couverture de toute l'histoire : `pipeline/data/stage_towns.json` (118 éditions, 2 467 étapes, Wikipédia CC BY-SA) construit par `scripts/build-stage-towns.js` — villes de départ/arrivée géocodées (index des communes IGN, sinon géocodeur général avec le pays), puis **vérifiées par la longueur des étapes** : une position qui contredit la distance d'une étape voisine est corrigée par le seul candidat compatible et plausible, sinon retirée (10 retraits, 4 étapes contradictoires entre villes fiables listées). Erreurs attrapées : Charleroi en Dordogne, Genève en France, « Brest Region » en Biélorussie, Barcelone mal placée ; dans la recherche, distance à la ville seulement, signalée

- [x] 32.6 Relecture adverse du jeu de données (géocodage inverse de 858 positions) : ≈ 0,8 % de positions fausses de plus de 20 km que la contrainte de longueur ne voyait pas (Les Menuires à Romans-sur-Isère, Luxembourg-Ville à Nommern, Méribel = un arrêt de bus près de Sallanches, Champs-Élysées à Bourgoin) → contre-vérification Nominatim de toute position hors index des communes : accord à 10 km = confirmée ; désaccord = remplacée seulement si la seule plausible, sinon `douteux` et **exclue de la recherche** ; lieux nommés seulement (jamais rue, arrêt, bâtiment). Demi-étapes (a/b/c, 114 étapes) masquées → clés suffixées. `NOTICE.md` : attribution CC BY-SA + IGN + ODbL. Bilan : 4 799 positions confirmées, 49 corrigées, 65 douteuses exclues, 18 absentes.

Réponse vérifiée pour Porcelette (18/10/2026) : **1992, étape 10 (Luxembourg → Strasbourg)**, road book : Boulay-Moselle → Boucheporn → Longeville-lès-Saint-Avold ; tracé routé (OSRM) entre ces points à ~3,6 km du centre du village (Nominatim) ; la recherche donne 4,0 km depuis le chef-lieu de la commune (index des communes IGN), en ligne droite entre Boucheporn et Longeville. Avec la couverture complète (32.4) : aucune autre étape à moins de 10 km ; à 20 km, le départ de 1970/9 à Sarrelouis (18 km, ville de départ seulement).

## Epic 33 — Itinéraires détaillés : tous les villages traversés

Demande du 18/10/2026 : « cure moi en détail les Tours de France ». Les
villes de départ/arrivée (Epic 32.4) ne disent pas par où l'étape est
passée ; le profil officiel de chaque étape (Dico du Tour) liste les villes
et côtes traversées avec leur kilomètre.

- [x] 33.1 Socle + 1992/10 : `pipeline/data/stage_itineraries.json`
  (transcription manuelle, source citée par étape), `scripts/geocode-itineraries.js`
  (un point n'est placé que s'il est atteignable depuis le précédent dans
  l'écart de km du profil, +3 km — +10 km depuis le km 0, le départ réel
  pouvant être hors du centre-ville (1992/10 : Hesperange) ; sinon sans
  coordonnées ; position ambiguë signalée à l'affichage), source « itinéraire » dans la recherche par lieu, prioritaire
  sur la curation, avec le km du profil et un lien vers le profil.
  Critères : Porcelette → 1992/10 près de Longeville-lès-Saint-Avold (km 83,5),
  profil cité ; un point non placé coupe le segment ; une côte placée au
  village éponyme n'entre pas dans le calcul ; homonyme lointain écarté (test).
  Leçon : la première transcription, faite de mémoire sur une image non
  agrandie, citait Bouzonville, Boulay et Boucheporn — absents du profil
  agrandi. Toute transcription se fait sur l'image agrandie.
- [ ] 33.2 Transcription édition par édition (une PR par lot), en
  commençant par les éditions passées par la Lorraine.
  - **Boucle de la routine quotidienne** (consigne de l'utilisateur du
    09/11/2026, remplace celle du 06/11) : une édition à la fois, en
    remontant le temps. Chaque jour : lire `docs/APPRENTISSAGES.md`, faire
    l'édition en cours, la faire auditer par les personas, ouvrir une issue
    par écart trouvé, corriger, faire passer la CI. **On ne passe à
    l'édition suivante que le lendemain d'une journée où l'édition en
    cours a fini verte** (audit sans écart bloquant restant, CI verte,
    PR fusionnée) ; sinon la routine reboucle sur la même édition. Après
    **10 tentatives** sans y parvenir, l'édition est notée bloquée, une
    issue en dit la cause, et la routine passe à la suivante.
    - État au 21/12 : **1952, tentative 1/10, non verte**. 23 profils
      transcrits colonne par colonne sur l'image, sans agent ni double
      lecture (fenêtre de budget d'API close, #759) ; 783 points, 597
      placés, dont 45 à la main (lieux-dits, mairies, Nominatim) ; l'étape
      23 (Vichy → Paris, 1,3 px/km) n'a que son départ et son arrivée.
      Règle 4 étendue à 1952 (11 multiples de 10 sur 576 km imprimés,
      54 multiples de 5). Contrôle BRouter public : 10 étapes dans la
      tolérance, 12 hors tolérance, la 23 non contrôlable ; 17 tronçons
      en repli voiture (BRouter 400/403) et des allers-retours restent ;
      23 lignes droites et 8 écarts d'altitude (2 points replacés, 6
      notés). Audit Mireille et fusion laissés à la conversation
      principale. Aucune dépense d'API. Édition prévue demain : 1952,
      tentative 2/10.
    - État au 22/12 : **1952, tentative 2/10, non verte**. Seconde lecture des 23
      profils par trois agents, vérifiée sur l'image ; 784 points,
      639 placés. Contrôle BRouter public : 8 étapes dans la
      tolérance, 14 hors tolérance (cause ou « non établie » notée,
      comparaison en voiture), la 23 non contrôlable (profil illisible) ;
      un seul tronçon en voiture (montée du puy de Dôme, refusée par
      BRouter). Audit Mireille : Ascq (aussi 1963/4), Parc des Princes,
      Chaux, 26 noms regéocodés et notes citant le tronçon du km 0
      corrigés. Les étapes hors tolérance restent ouvertes (#881) : règle 13,
      l'écart s'affiche. Aucune dépense d'API. Édition prévue demain :
      1952, tentative 3/10.
    - État au 23/12 : **1952, tentative 3/10, verte si la PR fusionne**.
      Carrefours numérotés au croisement des routes, recherche bornée des
      non placés, second audit Mireille nom par nom des 19 profils non
      rouverts (4 écarts bloquants corrigés : Boueilho, Pont d'Aspach,
      Penthaz, col de Caire ; 4 points retrouvés ; cotes reprises).
      784 points, 649 placés ; 9 étapes dans la tolérance, 13
      hors tolérance avec leur note (règle 13), la 23 non contrôlable ;
      un tronçon en voiture (puy de Dôme). Restes non bloquants en issue.
      Aucune dépense d'API. Édition prévue demain : 1951, tentative 1/10.
    - État au 24/12 : **1951, tentative 1/10, verte si la PR fusionne**.
      24 profils transcrits par deux séries de trois agents ; règle 4
      étendue à 1951 (0 multiple de 10 sur 252 km imprimés) ; l'éditeur
      n'imprime le km que sous une partie des colonnes, d'où 296 points
      placés sur 652 ; 14 étapes dans la tolérance, 9 hors, la 24 non
      contrôlable ; audit Mireille (lieux manqués et mairies corrigés).
      Restes : #900. Aucune dépense d'API. Édition prévue demain : 1950,
      tentative 1/10.
    - État au 01/01 : **1948 verte si la PR fusionne**, d'après un itinéraire
      publié par un site tiers, faute de profils (story 33.47, règle 27) ; 506 points
      placés sur 510. Point de #1194 vérifié : Baillargues (km 13), Saint-Brès
      (km 14) et Lunel (km 24) de 1956/15 et le chemin des Presles (km 37) de
      1987/24 sont déjà dans les données, avec les km du road book
      (memoireducyclisme.fr, ajoutés par #1173) ; rien à ajouter.
    - État au 31/12 : **1949 verte si la PR fusionne**, d'après un itinéraire
      publié par un site tiers, faute de profils (story 33.42, règle 27) ;
      591 points placés sur 600. Restes de #1171 : Castelnau-le-Lez (1956/15)
      placé ; 2016/15, arrêté préfectoral trouvé mais route non établie.
    - État au 30/12, second lancement (décision de Cédric, #1175) : **1950
      verte si la PR fusionne**, d'après un itinéraire publié par un site
      tiers, faute de profils (story 33.40, règle 27) ; 813 points placés sur
      846.
    - État au 30/12 : **pas de nouvelle édition** (#904). Lot 54.8 (curation
      2.5.3) : allers-retours des étapes « ok », étapes en voiture rejouées,
      points déjà placés et huit étapes de #1149, puis corrections de l'audit
      Mireille. Aucune dépense d'API.
    - État au 29/12 : **pas de nouvelle édition** (#904). Lot 43.13 (#1083) :
      Sault 1956/16 et Futuroscope 1994/7 replacés, causes et allers-retours
      écrits, `okSansLui` ajouté à l'audit. Restes : #1081, #1082, #1084.
      Règle 4 et lot 1990-2025 : rien à rejouer. Aucune dépense d'API.
    - État au 27/12 : **pas de nouvelle édition** (#904). Restes : Saint-Sever
      1953 et Boueilho 1957 (#974, 1957/19 rentre dans la tolérance), contrôle
      d'audit resserré (#987 ouverte). Règle 4 et lot 1990-2025 : rien à
      rejouer. Aucune dépense d'API.
    - État au 26/12 : **pas de nouvelle édition** (#904, décision de Cédric
      attendue). Règle 4 et lot 1990-2025 : rien à rejouer. La journée :
      contrôles d'audit (#936), #929, #905, revue de fin de routine (#941,
      13 récits faux retirés). Restes dans #945. Aucune dépense d'API.
    - État au 25/12 : **1950 bloquée d'emblée** (#904) : 5 profils sur 22 à
      la source, et aucune édition antérieure à 1951 n'y est complète. En
      attente d'une décision de Cédric. La journée a repris des restes :
      #814 (Dampierre, sept étapes), Saint-Germain et Luz (#900), Grenoble
      1953/19 (#876). Aucune dépense d'API.
    - État au 17/12 : **1953, tentative 1/10, verte si la PR fusionne**.
      22 profils transcrits par trois agents, double lecture de Claude
      (5,67 $, #759), désaccords tranchés sur l'image ; 686 points, dont
      les km illisibles des étapes 8 et 22 et de la fin de la 3 non
      placés ; points placés à la main (lieux-dits, mairies, carrefours
      BD TOPO) ; audit Mireille (9 écarts bloquants, tous corrigés) ;
      règle 4 étendue à 1953, règle 24 précisée (« ok » sur une partie) ;
      14 étapes dans la tolérance, 6 hors tolérance avec leur cause
      (Serre-Ponçon pour la 18), 8 et 22 non contrôlables.
    - État au 16/12 : **1954, tentative 1/10, verte si la PR fusionne**.
      24 profils transcrits par trois agents, double lecture de Claude
      (6,61 $, #759), désaccords tranchés sur l'image ; 735 points, dont
      les km illisibles de l'étape 9 non placés ; 86 points placés à la
      main (lieux-dits, mairies, carrefours BD TOPO) ; audit Mireille
      (9 écarts bloquants, tous corrigés) ; règle 4 étendue à 1954 ;
      15 étapes dans la tolérance, 8 hors tolérance avec leur cause, la 9
      non contrôlable (départ et arrivée seuls placés).
    - État au 15/12 : **1955, tentative 3/10, verte si la PR fusionne**.
      Lignes droites triées (mairies de Thionville, Moncel, Dübendorf et
      Bagnères essayées, km relus au zoom aux étapes 4, 6 et 19 ; Moncel à
      sa mairie, Saint-Gein au km ≈ 63 non placé par la règle 4), notes
      contradictoires et totaux corrigés. Le quatrième audit Mireille ne
      laisse que La Chaussée (placée à Bartenheim-La-Chaussée) et huit
      tronçons courts à noter, faits le jour même. 452 points placés sur
      618 ; 13 étapes dans la tolérance, 9 hors tolérance avec leur
      cause ; `audit-curation.js 1955 --alti` : 0 écart d'altitude.
      Règles 11, 15 et 21 précisées, APPRENTISSAGES 35. Suivi non
      bloquant : #860. Aucune dépense d'API. Édition prévue demain : 1954,
      tentative 1/10, si la PR fusionne verte.
    - État au 14/12 : **1955, tentative 2/10, non verte**. Les écarts
      du 13/12 sont corrigés : motifs de tous les non placés, notes de
      départ, carrefours trouvés dans BD TOPO, mairies, relecture nom par
      nom des 14 étapes non échantillonnées (Vitrimont, Senones, Gripp,
      Toulouse). Le troisième audit Mireille trouve 7 groupes bloquants ;
      six sont corrigés le jour même (carrefours renumérotés en 8xx, 9xx et
      10xx, Boueilho au hameau, Fontcouverte, Willisau, La Baraque) ; reste
      le tri des lignes droites des étapes 4, 5, 6, 17 et 18 (B6, #850).
      Règle 4 reprise sur 1985 (PR #858, fusionnée). Aucune dépense d'API.
      Édition prévue demain : 1955, tentative 3/10.
    - État au 13/12 : **1955, tentative 1/10, non verte**. 22 profils
      transcrits par trois agents (618 noms), double lecture de Claude
      confrontée (9,06 $, #759 ; trois km tranchés à l'échelle, Laneuveville
      et La Celle-Saint-Avant relus), 35 noms mal imprimés relus, arrivées
      posées au lieu imprimé ; contrôle BRouter public sans tronçon en
      voiture : 431 points placés sur 618, 13 étapes dans la tolérance,
      9 hors tolérance. Règle 4
      précisée étendue à 1955 (0 multiple de 10 sur 383 km imprimés).
      L'audit Mireille donne 7 groupes d'écarts bloquants, en partie
      corrigés le jour même ; le reste est dans #850 (Nominatim a refusé nos
      requêtes, code 629). Branche `claude/edition-1955`, sans PR. Règle 4
      reprise sur 1984 le même jour (PR #849, fusionnée). Édition prévue
      demain : 1955, tentative 2/10.
    - État au 12/12 : **1956, tentative 3/10, verte si la PR fusionne**.
      Désaccords de la double lecture tranchés à l'échelle ou en voiture
      (Vacquerie 82, La Bretagne 218, Bordeaux 219, Saint-Gilles 54,
      Saint-Amans 94 ; Ourton et Lorignac retenus par la géographie), neuf
      recherches bornées refaites (Bel-Air placé), Cambon à sa mairie,
      causes écrites avec la distance en voiture (règle 20) ; 427 points
      placés sur 689, 14 étapes dans la tolérance, 7 hors tolérance avec
      leur cause (1, 2, 8, 10, 12, 15, 21), 4a et 22 non contrôlables,
      0 tronçon en voiture. Troisième audit Mireille : corrections faites ;
      le non bloquant est dans #831. Règle 4 sur 1983 reprise le même jour,
      dans sa propre PR. Édition prévue demain : **1955** si la PR de 1956
      fusionne, sinon 1956 tentative 4/10.
    - État au 11/12 : **1956, tentative 2/10, non verte**. Double lecture
      de Claude des 23 profils confrontée (6,30 $ au total, #759) ; noms et
      km relus sur l'image (Nuncq, Hannut, Fépin, Montaudran, Vallesvilles,
      Cambon, Bidache, Bardos, Saint-Amans…) ; 426 points placés sur 689,
      15 étapes dans la tolérance, 7 hors tolérance avec leur cause. Second
      audit Mireille : il reste des désaccords de la double lecture à
      trancher sur l'image (#823), repris le 12/12 en tentative 3/10.
    - État au 10/12 : **1956, tentative 1/10, non verte**. ledicodutour.com
      répond de nouveau (#802 fermée). 23 profils transcrits (689 noms),
      400 placés, contrôle BRouter sans tronçon en voiture : 13 étapes dans
      la tolérance, 8 hors tolérance, 4a et 22 non contrôlables. Branche
      `claude/edition-1956`, sans PR. L'audit Mireille donne 7 groupes de
      corrections bloquantes (#823), repris le 11/12 en tentative 2/10.
      Double lecture de Claude arrêtée : la limite d'usage de la console
      est atteinte jusqu'au 01/01/2027 (#759). Pas de lot de reprise ce
      jour-là.
    - État au 09/12 : **1956 non commencée**, ledicodutour.com répond
      toujours 403 (issue #802, en attente de Cédric). Lot de reprise du
      jour : les 17 Tournants placés dans dix étapes de 1976 à 1991 et
      Hautvilliers 1980 (RAF #811, PR #813 ; 1985/22 attend l'image,
      Dampierre à Fourcherolles : #814). Édition prévue : **1956**,
      tentative 1/10, dès que la source répond.
    - État au 08/12 : **1956 non commencée**, ledicodutour.com répond
      toujours 403 (issue #802, en attente de Cédric) ; règle 4 sur 1983
      bloquée de même. Lot de reprise du jour : non placés sans motif de
      1965 et 1966 (RAF #801, PR #808 et #809 : 5 placés, motifs écrits,
      1965/20 laissée à la règle 4). Édition prévue : **1956**, tentative
      1/10, dès que la source répond.
    - État au 07/12, second lancement (demande de Cédric) : **1956 non
      commencée**, ledicodutour.com répond 403 à toute requête, même aux
      images déjà transcrites (issue #802) ; la règle 4 sur 1983 attend
      aussi l'accès. Lot de reprise du jour : non placés sans motif de 1958
      et 1964 (RAF #801, 37 points : 2 placés, 35 motifs journalisés).
      Édition prévue : **1956**, tentative 1/10, dès que la source répond.
    - État au 07/12 : **1957 verte** à la tentative 2/10 (tentative 1/10
      du 05/12 interrompue avant la PR, session coupée le 05-06/12 ; 8
      bloquants de l'audit Mireille corrigés, écarts restants en issue
      #798 ; règle 4 précisée étendue à 1957) ; règle 4 précisée sur 1982
      fusionnée le 05/12 (#793) ; reprise 1990-2025 : #789 lots 1 et 2
      (#794, #795), reste 2018/10. Édition prévue le 08/12 : **1956**,
      tentative 1/10 ; règle 4 : 1983.
    - État au 04/12 : **1958 verte** à la tentative 1/10 (14 bloquants de
      l'audit corrigés ; écarts restants en issue #754 ; règle 4 précisée
      étendue à 1958) ; règle 4 précisée sur 1981 en PR séparée. Édition
      prévue le 05/12 : **1957**, tentative 1/10 (source
      `1957_1966/1957/`) ; règle 4 : 1982.
    - État au 03/12 : **1959 verte** à la tentative 1/10 (12 bloquants de
      l'audit corrigés ; écarts restants en issue #713 ; règle 4 précisée
      étendue à 1959) ; règle 4 précisée sur 1980 en PR séparée. Édition
      prévue le 04/12 : **1958**, tentative 1/10 (source
      `1957_1966/1958/`) ; règle 4 : 1981.
    - État au 02/12 : **1960 verte** à la tentative 1/10 (bloquants de
      l'audit corrigés ; écarts restants en issue #665) ; règle 4 précisée
      rejouée sur 1979 (PR #664, restes en issue #663). Édition prévue le
      03/12 : **1959**, tentative 1/10 (vérifier d'abord la source,
      `1957_1966/1959/`) ; règle 4 : 1980.
    - État au 01/12 : **1961 verte** à la tentative 1/10 (bloquants de
      l'audit corrigés ; écarts restants en issue #651) ; règle 4 précisée
      rejouée sur 1978 (PR #648) ; CI rouge sur `npm audit` (alerte
      critique cross-spawn) corrigée par la PR #650. Édition prévue le
      02/12 : **1960**, tentative 1/10 (vérifier d'abord la source,
      `1957_1966/1960/`) ; règle 4 : 1979.
    - État au 30/11 : **1962 verte** à la tentative 1/10 (bloquants de
      l'audit corrigés ; écarts restants en issue #645) ; règle 4 précisée
      rejouée sur 1977 (PR #642). Édition prévue le 01/12 : **1961**,
      tentative 1/10 (vérifier d'abord la source, `1957_1966/1961/`) ;
      règle 4 : 1978.
    - État au 29/11 : **1963 verte** à la tentative 1/10 (bloquants de
      l'audit corrigés ; écarts restants en issue #640) ; règle 4 précisée
      rejouée sur 1977 (PR « Règle 4 : 1977 »). Édition prévue le 30/11 :
      **1962**, tentative 1/10 (vérifier d'abord la source,
      `1957_1966/1962/`) ; règle 4 : 1978.
    - État au 28/11 : **1964 verte** à la tentative 1/10 (bloquants de
      l'audit corrigés ; écarts restants en issue #636) ; règle 4 précisée
      rejouée sur 1976 (PR #635). Édition prévue le 29/11 : **1963**,
      tentative 1/10 (vérifier d'abord la source, `1957_1966/1963/`) ;
      règle 4 : 1977 ; reprise de 1965/20 (km illisibles placés à tort).
    - État au 27/11 : **1965 verte** à la tentative 1/10 (bloquants de
      l'audit corrigés ; écarts restants en issue #629) ; règle 4 précisée
      rejouée sur 1975 (PR #628). Édition prévue le 28/11 : **1964**,
      tentative 1/10 (vérifier d'abord la source, `1957_1966/1964/`) ;
      règle 4 : 1976.
    - État au 26/11 : **1966 verte** à la tentative 1/10 (bloquants de
      l'audit corrigés ; écarts restants en issue #626) ; règle 4 précisée
      rejouée sur 1974 (PR #625). Édition prévue le 27/11 : **1965**,
      tentative 1/10 (vérifier d'abord la source, `1957_1966/1965/`) ;
      règle 4 : 1975.
    - État au 25/11 : **1967 verte** à la tentative 1/10 (bloquant de
      l'audit corrigé ; écarts restants en issue #615) ; règle 4 précisée
      rejouée sur 1973 (PR #614). Édition prévue le 26/11 : **1966**,
      tentative 1/10 (vérifier d'abord la source : profils réputés absents
      ou illisibles avant 1967) ; règle 4 : 1974.
  - **Reprises de la routine quotidienne** (routine du matin demandée le
    06/11/2026 : reprises d'abord, puis une édition ; ce qui n'est pas fait
    le jour même s'ajoute ici avec une issue `routine-curation`, reprise le
    lendemain).
    - [x] 07/11 (issue #549) — 1998/21 : arrivée au centre de Paris (ancre
      stage_towns), replacée sur les Champs-Élysées (règle 22) ; seule
      arrivée parisienne dans ce cas sur tout le fichier (contrôlé).
    - [x] 07/11 (issue #549) — 1984/12, 20, 21 : « km imprimé en limite de
      commune (hypothèse) » remplacé par la relecture demandée par la règle
      11 : chiffres 48/52 et 116/121 nets à l'agrandissement ; mairies
      essayées (5,2 km, 1984/12 ; 6,2 km, 1984/21) ; en 1984/20 Sierre était
      déjà à sa mairie et Granges, sans mairie, reste à 6,7 km depuis le
      village : écart vraisemblablement dans la source (hypothèse) ; le km
      d'Ars (1984/21) reste illisible à la résolution publiée.
    - [x] 07/11 (issue #549) — 1983/20 : altitudes relues à l'agrandissement
      ×5, 14 reprises, notées « peu lisible » (les 12 placées à moins de
      20 m du MNT ; la partie Jura–Dijon lue avant toute mesure MNT), les
      autres restent vides. Limite (audit Mireille) : l'agrandissement
      n'ajoute pas d'information et le MNT de quelques points figurait
      déjà dans leur note, une lecture guidée n'est donc pas exclue.
    - [x] 07/11 (issue #549) — 1983/12, 13, 20 plus courtes que stage_towns :
      totaux 254, 200,5 et 282 confirmés sur l'échelle des profils,
      stage_towns.json et Wikipédia donnent 261, 210 et 291 ; écart affiché
      dans la note d'étape, non tranché (règle 12), vraisemblablement le
      parcours prévu contre le parcours couru — à reprendre seulement si une
      troisième source (L'Équipe, Gallica) se présente.
    - [x] 07/11 (issue #551, repris le 08/11) — audit Mireille de #550, hors sujet de la
      PR : 8 notes « km imprimé en limite de commune » sans relecture du
      chiffre (1983/7, 2026/2, 4, 12, 13, 17, 18) ; 1983/13 sans point
      d'arrivée au km 200,5 après le 1er passage estimé (règles 4, 19, 22).
      Fait : 25 tronçons relus à l'échelle avec mairies essayées (1983/3, 4,
      5, 7, 8, 9, 16 ; 2026/2, 4, 12, 13, 17, 18) — Taillebourg (1983/8) lu
      66 et non 68 ; Fougax-et-Barrineuf et Vy-lès-Lure (2026/4, 13) placés
      au village ; Fours, Rocheservière, Les Lucs, Bruay, Saint-Laurent-en-Caux
      et Doudeville à leur mairie ; Sant Pere de Ribes noté hors parcours
      vraisemblable ; les 18 autres en « écart vraisemblablement dans la
      source, hypothèse » ; 1983/4 à +5,1 %, 2026/12 dans la tolérance
      (+5,0 %). Arrivée d'Aurillac ajoutée à 1983/13. Audit Mireille : notes
      d'étape réécrites (hypothèse de position du rapport, tronçons qui ne
      sont plus suspects mis à jour), Sant Pere de Ribes retiré (2026/2,
      +9,9 % au lieu de +13,0 %), deux tronçons de 2026/2 triés.
    - [x] 08/11 (issue #555, repris le 09/11) — remesure à vélo de 1983/3,
      1983/9, 2026/17, 2026/18 (plus aucun tronçon en voiture) ; 1983/3 à
      −11,9 % (note et route_check à jour) ; corrections de lieux propagées :
      Fougax-et-Barrineuf au village (2019/15, +6,3 % → +5,1 %, note
      réécrite), Vy-lès-Lure (1985/10, +2,1 %), hôtel de ville des
      Lucs-sur-Boulogne (2011/3, 2018/2, et 1981/8 après audit
      Mireille ; recherche du libellé dans tout le fichier ajoutée à la
      règle 6).
    - [x] 08/11 (issue #559, décidé le 09/11) — une étape transcrite
      sous hypothèse (1982/9b) n'a aucun champ de données qui le signale,
      seulement sa note. Décision de l'utilisateur : la note suffit, pas de
      champ ajouté ; issue fermée.
    - [x] 08/11 (issue #557, repris le 09/11) — 1981 : Pont-de-Gennes placé
      à la mairie de Montfort-le-Gesnois, dans l'ancien bourg (MNT 62 m pour
      64 ; le cimetière d'abord retenu n'est pas une ancre, audit Mireille) ;
      La Chapelle-Guillaume placée au lieu-dit IGN (MNT 213 m pour 207) ;
      1981/10 à −0,8 %. « Cestres » reste refusé (aucun lieu compatible) ;
      Pézenas reste non placé (km 168 mesuré à l'échelle, règle 4).
      Relecture nom par nom des étapes non relues : un seul écart, Issy
      (22) sur la graduation 140 et non 139. Aller-retour de 1a et écart de
      la Ramaz déjà notés.
    - [x] 07/11 (issue #552, repris le 08/11) — 1982/9a et 9b : profil prévu
      barré en rouge. Henri n'a trouvé aucune source du parcours couru ;
      choix par défaut retenus : 9b transcrite depuis le profil prévu à partir
      de la marque rouge du km 64 (entre les sommets de Cadoudal), km recalés
      de −64 (132,5 km pour 132 au Dico et 138 dans stage_towns), hypothèse
      écrite dans la note (−5,0 % à vélo) ; audit Mireille appliqué ;
      9a non transcrite (parcours non sourcé ; piste : article enenvor.fr,
      El Mundo Deportivo du 13/07/1982).
    - [x] 07/11 (issue #553, repris le 08/11) — 1982 : arrivée de Martigues
      (14) toujours non située (le carrefour du chemin des Rayettes, placé,
      créait un aller-retour vers l'ancre : gardé non placé, noté) ; Opbrakel
      et Courbieu Nord-Ouest essayés et non retenus (règles 6, 8, 21) ; trois
      précisions ajoutées aux règles 5 et 19 de CURATION-REGLES.md.
    - [x] 13/11 (issue #581, repris le 18/11 à la demande de
      l'utilisateur) — écarts restants de 1976. Critères d'acceptation :
      carrefours de 1976/17 cherchés par croisement des routes (BD TOPO de
      la Géoplateforme, Overpass toujours injoignable), chacun gardé
      seulement si la ligne droite vers les voisins tient dans le profil
      et si l'altitude concorde ; contrôle à vélo de 1976/17 ; point
      « Huez » des dix éditions tranché par les altitudes imprimées
      (règle 14), pas par remplacement mécanique ; Grandvillers 1979/13 et
      2012/7 testés pour l'aller-retour par BRouter ; les autres points de
      l'issue repris ou laissés avec leur cause écrite ; audit Mireille.
      Fait : les cinq carrefours de 1976/17 placés à l'extrémité commune des
      deux routes dans la BD TOPO (N 654 devenue D 654, source Wikipédia) ;
      chaque tronçon tombe à 0,4 km près du profil, l'étape reste à −6,1 %
      par le seul Roquelaure → Auch (arrivée non sourcée). Côte de Dourdan
      au sommet de la D 838 (160 m pour 170 imprimés, relief sondé) en
      1976/21, 1977/21, 1985/22, 1988/22 et 1990/21 (ces deux dernières
      étaient rattachées, non routées) ; 1987/25 (140 imprimés) laissée à
      mi-pente, notée. Grandvillers au bourg en 1979/13 (aller-retour de
      1,9 km supprimé) et 2012/7 (règle 6). Huez non remplacé : l'église
      (1 393 m) et la mairie (1 473 m) tiennent toutes deux sous 100 m des
      cotes imprimées depuis 1986. Audit Mireille : km de Xermaménil
      relu 86 (transcrit 88) en 1979/13. Restent dans l'issue : arrivée de
      18c, bourgs de Jandrain, Taillebois, Lassur et Gourdon-Murat,
      Saint-Cybranet, arrivée d'Auch, et les allers-retours relevés hors
      du diff (1987/20 à Engins, 1992/14 à La Garde).
  - [x] Lot Lorraine (PR #404) : 14 étapes (1970/9, 1978/20, 1979/12-13, 1980/2-3,
    1985/8, 1990/6, 1999/7-8, 2002/2-3, 2006/2, 2012/6), 235 points placés
    sur 239 (Fresse-sur-Moselle 1979/13 retirée en relecture : km imprimé
    sous le libellé voisin ; replacée au km de sa graduation le 26/12/2026,
    avec Saint-Maurice et le Ballon d'Alsace, story 43.10). Porcelette : 1970/9 passe par Carling (km 18) et Saint-Avold
    (km 25,5), à 4,3 km — réponse que les villes de départ/arrivée seules
    ne donnaient pas. Un point n'est repris que si son km est lisible sans
    doute (`partial` sinon). **Non transcrits** : les profils 1951-1967 du
    lot (1951/1, 1952/6-7, 1953/1-2, 1955/4-5, 1957/6-7, 1959/1-2,
    1961/4-5, 1964/4, 1967/6-7), dont les km en italique sont illisibles à
    la résolution publiée — source à trouver (Gallica, Epic 34.12).
    Absents du Dico du Tour : 1950/1-2.
  - [x] Édition 1992 (PR #405) : 19 nouvelles étapes, soit 20 sur 22 (prologue et 9e étape,
    contre-la-montre à Saint-Sébastien et Luxembourg, sans profil publié),
    341 points placés sur 357. Seuls les km lisibles sans doute sont
    repris ; Vougy et Cluses (1992/12) retirés, leur km contredisant la
    distance réelle. Géocodage : la commune IGN compatible l'emporte
    désormais sur un résultat Nominatim moins détourné (Grenoble était
    placée à 10 km au sud ; Dieuze, 1990/6, corrigée de 4 km) ; un
    lieu-dit placé au centre de sa commune (Gavet, L'Alpe d'Huez,
    Bordeaux-Lac…) est écarté de la recherche, comme une côte.
    Relecture adverse : « Marlhes » (1992/15) était « Marlhoux » sur
    l'image, point retiré ; Vovray (1992/12) placé sur la commune
    Vovray-en-Bornes (7 km au sud) puis sur un homonyme de l'Ain, fixé au
    hameau d'Archamps ; une commune IGN trouvée par préfixe ne prime plus
    sur les autres sources.
  - [x] Édition 1993 (PR #406) : 20 étapes sur 21 (prologue du Puy du Fou, 6,8 km,
    sans km lisibles par point), 315 points placés sur 332. Col de Jau
    fixé au vrai col (Nominatim proposait aussi une route 10 km à l'est,
    retenue à tort comme « moins détournée ») ; communes déléguées placées
    au chef-lieu de leur commune nouvelle (Boufféré, Le Château-d'Olonne…)
    classées lieux-dits, donc hors recherche.
    Relecture adverse : Bagnères-de-Bigorre (1993/17) était au centroïde
    de sa commune IGN, 7,7 km au sud dans la montagne — replacée sur la
    ville ; départ de 1993/12 replacé au village d'Isola (était à Isola
    2000) ; « La Bounette » gardé tel qu'imprimé (vraisemblablement La
    Bolline). Les listes ne reprennent pas tous les points du profil
    (ex. 1993/12 : Côte des Glaciers, Côte de Périer) : « N points » compte
    les points transcrits, pas ceux de l'image.
- [x] 33.3 (PR #407) Bourg plutôt que centroïde : l'index IGN des communes donne le
  centre géographique de la commune, pas le bourg (Bagnères-de-Bigorre à
  7,7 km, Laruns 4,2, Allemond 4,1). Une commune IGN au nom exact est
  recalée sur le point OpenStreetMap du même nom à moins de 8 km
  (`snapToTown`) ; 91 points déjà en base recalés de 1,5 à 5,4 km. Seuls
  les points OSM de localité comptent (city/town/village/hamlet/
  municipality) : la relecture adverse a trouvé Pontorson recalé sur un
  « city_district » (2,4 km de la mairie) et Apremont-la-Forêt idem.
  Pas de recalage pour un point géocodé sous un autre nom (geocodeAs, 84
  points dont 28 villes) : le nom cherché peut être une commune nouvelle
  dont le point OSM n'est pas le bourg (Lamballe-Armor) — ces points
  restent au centroïde IGN, limite connue. Porcelette inchangée : 1970/9
  à 4,2 km, 1992/10 à 5,3 km.
- [x] Édition 1994 (PR #408) : 21 étapes sur 22 (prologue de Lille, rues seulement),
  279 points placés sur 293, dont les deux étapes anglaises (Douvres →
  Brighton, Portsmouth). Erreur trouvée dans `stage_towns.json` : l'arrivée
  « Eurotunnel » de 1994/3 était au terminal de Folkestone (Angleterre) ;
  le profil place toute l'étape dans le Pas-de-Calais — arrivée replacée
  au terminal de Coquelles (`confidence: verifie`). Elle bloquait le
  géocodage de 8 points sur 11.
  Relecture adverse : Noyant-la-Plaine rattachée à tort à Terranjou
  (commune voisine, 6 km) — c'est Tuffalun ; Winchester et Ashford étaient
  au centroïde de leur district anglais (5,7 et 4,5 km), Winchester faisait
  rejeter Andover (désormais placé) ; trois hameaux des Belleville
  superposés au centroïde de la commune, replacés. Étapes dont la
  transcription omet des points du profil marquées `partial` (avec leur
  longueur, la contrainte d'arrivée reste appliquée).
- [x] Édition 1995 (PR #409) : 20 étapes sur 21 (prologue de Saint-Brieuc non
  transcrit), 296 points placés sur 321. Limoges (arrivée de 1995/18),
  recalée sur son centre-ville, était rejetée à 3,9 km de l'ancre
  `stage_towns` (un centroïde IGN). Premier correctif (marge d'arrivée
  portée à 10 km) refusé en relecture adverse : il aurait placé Val
  Thorens au centroïde des Belleville (9,6 km). Correctif retenu : la
  ville d'arrivée prend la position vérifiée de `stage_towns`, la marge
  reste à 3 km pour les autres points. Relecture : Rochetaillée, Livet,
  Mareuil et Auphelle replacés sur le hameau (étaient au centroïde de leur
  commune) ; libellés de l'image restaurés ; étapes 11, 13, 16, 18
  `partial` avec leur longueur, 10 et 12 complètes.
- [x] Édition 1996 (PR #410) : 20 étapes sur 22, 293 points placés sur 316 (283 sur 308 avant le tri 33.12).
  Non transcrits : le prologue de 's-Hertogenbosch et l'étape 9 — le
  profil publié (Val d'Isère → Iseran → Galibier → Sestrières, 189,5 km)
  est le parcours prévu, pas l'étape courue, raccourcie par la neige
  depuis Le Monêtier-les-Bains. Tilburg et Sint-Niklaas placés sur la
  ville (le candidat retenu était la commune élargie, comme Winchester en
  1994). 1996/19 : Mios, Pessac et Talence non placés — les km du profil
  entre Biscarrosse (159) et Bordeaux (226,5) sont plus courts que la
  ligne droite, donnée incohérente laissée telle quelle.
  Gand (1996/2) non placé pour la même raison (31,5 km à vol d'oiseau de
  Sint-Niklaas pour 26 km de profil). Relecture adverse : Kronenburg,
  La Serre et « Besançon (entrée) » ajoutés (omis à la transcription) ;
  arrivée Superbesse-Sancy placée sur l'ancre `stage_towns` ;
  Rosières-sur-Mouzon (graphie du profil) placée sur Rozières-sur-Mouzon ;
  libellés de l'image restaurés (« Goussancourt (près de) », « Alto de
  Ibaneta »…) ; 1996/7 n'est plus `partial`. Non placés parce que le
  km du profil contredit la géographie, laissés tels quels : Ieper et
  Mons (1995/6), Luchon et Cazaux-Layrisse (1995/15). Dourgne (1995/13)
  non repris : km imprimé « 119,5 » entre Castres (198) et Revel (245).

- [x] Édition 1997 (PR #477) : 21 étapes sur 22, 350 points placés sur 357
  (prologue de Rouen non transcrit : des rues seulement, comme 1994-1996).
  Non placés, avec note : côtes des forêts d'Eawy et d'Eu, Saint-Colomban,
  Andorre, Méribel, côte des Rosselières, Paris (1997/21). 19 côtes
  rattachées à leur lieu éponyme (`geocodeAs`), non routées. Contrôlée à
  ±5 % sur un BRouter auto-hébergé, 0 tronçon en voiture : 16 étapes dans la
  tolérance, 4 hors, cause écrite dans la note — 1997/1 (−11,1 % : détour
  de 18 km par les forêts d'Eawy et de Torcy, non routables), 1997/14
  (−7,3 % : 11,5 km de fond de vallée entre Saint-Étienne-de-Cuines et La
  Chambre, à 2 km l'une de l'autre), 1997/18 (−5,3 % : détour de 8 km après
  le col du Hundsruck), 1997/20 (−13,8 % : boucle par la côte de
  Coulommiers, sommet inconnu) ; 1997/21 non contrôlable (circuit des
  Champs-Élysées). Allers-retours corrigés (9 points) : Huez (église
  Saint-Ferréol), La Léchère, Bonneval et Loulans (mairies, règle 17), La
  Perrière (village), Ballon d'Alsace (jonction sous le col, 1 060 m
  imprimés), pont de Brotonne (tête sud), arrivée de 1997/14 à l'altiport
  de Courchevel (2 004 m imprimés). Restent 3 allers-retours avec le point
  à la mairie, notés (Trouville-Alliquerville, Saint-Malo-du-Bois,
  Grumesnil). Règles 22 à 24 ajoutées à CURATION-REGLES.

- [x] Édition 1998 (PR #478) : 19 étapes sur 22, 136 points placés sur 141.
  Non transcrits : le prologue de Dublin (rues), 1998/12 (profil de 222 km,
  ni l'étape prévue — 206 km — ni l'étape courue — 190 km, d'après
  en.wikipedia) et 1998/17 (annulée, grève des coureurs). Noms sans km
  imprimé dans les notes d'étape (règle 4). Non placés, avec note : côtes
  de Curtiswood, de la Secourette, des Treize Vents, de Bournas, pointage
  du Creusot (1998/20). 6 côtes rattachées à leur village (altitude du
  village loin du sommet imprimé). Contrôlée à ±5 % sur BRouter
  auto-hébergé, 0 tronçon en voiture, aucun aller-retour : 12 étapes dans
  la tolérance, 6 hors, cause écrite dans la note — 1998/1 (−11,9 %),
  1998/3 (−6,9 %), 1998/7 et 1998/20 (contre-la-montre, −28,8 % et
  −43,2 %), 1998/8 (−11,3 % : trois côtes rattachées non routées ; 107,4 km
  par leurs villages pour 105,5 au profil), 1998/13 (−6,5 %) ; 1998/21 non
  contrôlable. Corrigés au contrôle : Gavet (centre de la commune fusionnée
  à 1 037 m pour 470 imprimés), côte de Montaigu-de-Quercy (lieu-dit
  « La Côte » pris par le géocodeur), arrivée de Luchon à la mairie
  (l'ancre `stage_towns` est à 5,6 km de la ville, story à part), altitude
  « 1 » des Deux Alpes (catégorie, pas altitude).
- [x] Édition 1999 (PR #499) : 18 étapes ajoutées, 20 sur 21 (1999/7 et 8, du lot
  Lorraine, déjà faites ; prologue du Puy du Fou non transcrit, des rues
  seulement), 206 points placés sur 217, depuis les profils agrandis de
  ledicodutour.com (`99_Na.jpg`). Non placés, avec note : Pornic,
  Château-Gaillard, entrée de Laval, côtes du Procureur, de Fendeille, de
  Chaudes-Aigues, de Cambargue, de Compolibat, de Saint-Rémy ; côtes de
  Limay et de Védrines-Saint-Loup retirées (règle 14). Contrôlée à ±5 % sur
  BRouter public, chaque contrôle avec un tronçon en voiture annulé et
  relancé : 0 tronçon en voiture, aucun aller-retour ; 14 étapes dans la
  tolérance, 3 hors, cause écrite dans la note — 1999/2 (−7,1 %), 1999/12
  (−12,1 %), 1999/19 (contre-la-montre, −16,1 %) ; 1999/20 non contrôlable.
  Corrigés à l'audit Mireille : côte du Port de la Besse replacée côté Tarn
  (La Besse), côte de Duron à Durou (variante, ambigu), arrivée des
  Champs-Élysées sur l'avenue et non au centre de Paris, allers-retours
  d'Onzain et de Pamproux corrigés à la mairie (règle 17).

- [x] Édition 2000 (PR #500) : 21 étapes sur 21, 155 points placés sur 162,
  depuis les profils de ledicodutour.com (`00_N.jpg`, 468 px, sans
  altitude imprimée ; lus au triple). Noms sans km imprimé en note
  (règle 4) : col d'Izoard, côte de Saint-Ferréol. Non placés, avec note :
  carrefour D62-D757 (aller-retour imposé), côtes de Maison-Neuve, de
  Lausanne, de Waldhof et d'Alun, Villefranche-de-Lauragais (24,3 km de
  Revel pour 20,5 au profil), second passage au haut des Champs-Élysées.
  Contrôlée à ±5 % sur BRouter public, chaque contrôle avec un tronçon en
  voiture annulé et relancé : 0 tronçon en voiture ; 12 étapes dans la
  tolérance, 9 hors, cause écrite dans la note avec la comparaison
  vélo / voiture — 2000/1 (contre-la-montre, −65,2 %), 2 (−9,2 %),
  3 (−9,0 %), 6 (−5,9 %), 11 (−8,4 %), 12 (−11,0 %), 14 (−5,7 %, Izoard
  non repris), 17 (−12,3 %), 21 (−86,4 %, boucle dans Paris). Seul
  aller-retour restant : col de Joux-Plane (2000/16), artefact du routeur
  noté (−5,0 % sans lui). Corrigés à l'audit Mireille : La Roche de Grès
  placée (Brains), départs de Bagnères-de-Bigorre, Limoges, Avignon et
  Vitré à la mairie (règle 25 ajoutée), Dompierre au village.

- [x] Édition 2001 (PR #501) : 19 étapes sur 21, 132 points placés sur 139,
  depuis les profils de ledicodutour.com (`2001-Na.jpg`, 468 px, altitudes
  imprimées ; lus au triple). Non transcrits : le prologue de Dunkerque
  (rues) et 2001/11, contre-la-montre de Chamrousse (aucun profil publié).
  Noms sans km imprimé en note (règle 4) : Stekene, côtes du Cap Gris-Nez,
  des Forges, du Sart-Tilman, de Void-Vacon, de Saint-Adrian, col du
  Chioula, Dinsheim, Montbenoît, Rumilly, Le Bourg-d'Oisans, Budelière,
  Itteville. Non placés, avec note : Sainte-Marie-aux-Mines (7,8 km de
  Lièpvre pour 4), côtes de Saint-Hippolyte, de Pralon, de la Tricherie, du
  Puntous, de Lostanges, de la Forêt de la Feuillade. Altitude contrôlée
  point par point (règle 14 complétée). Contrôlée à ±5 % sur BRouter public,
  0 tronçon en voiture : 9 étapes dans la tolérance, 10 hors, cause écrite
  dans la note avec la comparaison vélo / voiture ; allers-retours du
  routeur notés à Mont-Theux (2001/3, −8,3 % sans lui) et au col du
  Calvaire (2001/7, −9,0 %). Corrigés à l'audit Mireille : Stekene sans km
  (étiquette décalée, règle 3 complétée), Les Escures sur la D940
  (Altillac), notes de Mont-Theux, Lostanges et du Puntous, côtes de
  Rozeille et de Bossy en ambigu.

- [x] Édition 2002 (PR #512) : les 18 étapes en ligne qui manquaient
  (2002/2 et 3 sont déjà transcrites par le lot Lorraine ; prologue de
  Luxembourg non transcrit, des rues seulement), 191 points placés sur
  213, depuis les profils de ledicodutour.com
  (`cartes_etapes/2002/2002-Na.jpg`, 468 px, altitudes imprimées, lus au
  triple). Altitude contrôlée point par point (règle 14), Luxembourg sur
  EU-DEM. Contrôlée à ±5 % sur BRouter public, 0 tronçon en voiture : 13
  étapes dans la tolérance, 6 hors, cause notée — 2002/1 (−15,1 %, −11,1 %
  en voiture : côtes de Vianden et de Hostert non placées), 2002/2
  (−11,8 %, du lot Lorraine, −5,7 % en voiture), 2002/8 (−7,9 %, −6,3 % en
  voiture), 2002/9 (−8,2 %, −4,3 % en voiture), 2002/18 (−7,2 %, +2,8 % en
  voiture : le routeur vélo coupe), 2002/19 (−10,4 %, −7,4 % en voiture) ;
  2002/20 non contrôlable (circuit des Champs-Élysées, nombre de tours non
  sourcé). Les vias de `historic_routes.json` (Epic 28.7) ne changent
  pas ; la Badourade, les Bois de Serves et l'arrivée de La Plagne (Plagne
  Centre) en sont repris. Corrigés à l'audit Mireille : Fût d'Avenas à la
  bifurcation sous le col et La Chapelle-Urée à l'église (les deux « ok »
  obtenus avec un aller-retour disparaissent, règle 24), Génissiat placé
  (son refus reposait sur un point retiré), Igny-le-Jard à la mairie
  d'Igny-Comblizy ; col de Saint-Benoît (col de Dieudé, autre col) et
  lieu-dit Traverses retirés ; notes des tronçons à mairies vérifiées
  réécrites. Règles 9 et 21 de `docs/CURATION-REGLES.md` complétées.

- [x] Édition 2003 (PR #503) : 20 étapes sur 21 (prologue de Paris non
  transcrit, des rues seulement), 356 points placés sur 401, depuis les
  profils de ledicodutour.com (`03_NNb.jpg`, 468 px, altitudes imprimées ;
  lus au triple). Non placés, avec note : 23 carrefours de routes (Nominatim
  ne connaît pas les intersections), départ de Lyon (2003/7), Paray-le-Monial
  (km de Digoin vraisemblablement fautif), côtes sans lieu compatible ou à
  l'altitude incompatible (règle 14). Altitude contrôlée point par point.
  Contrôlée à ±5 % sur BRouter public, chaque contrôle avec un tronçon en
  voiture relancé : 0 tronçon en voiture ; 17 étapes dans la tolérance, 3
  hors, cause écrite dans la note avec la comparaison vélo / voiture —
  2003/1 (−10,3 %), 2003/19 (contre-la-montre, +14,4 %), 2003/20 (−19,8 %,
  boucle dans Paris ; aller-retour du routeur à la Bastille noté). Corrigés
  à l'audit Mireille : 2003/12 de +13,9 % à +1,1 % (Blaye-les-Mines au
  bourg, arrivée sur le site de Cap'Découverte), arrivée de 2003/20 sur les
  Champs-Élysées, Chousse, Iratzordoki et Logibar placés (variantes, règle
  21), Mérignac à la mairie, Saint-Julia retiré, départ de Toulouse à la
  Cité de l'Espace ; règle 25 complétée (départ réel hors de la ville).

- [x] Édition 2004 (PR #504) : 20 étapes sur 21 (prologue de Liège non
  transcrit, des rues seulement), 431 points placés sur 489, depuis les
  profils de ledicodutour.com (`04_NNb.jpg`, 468 px, altitudes imprimées ;
  lus au triple). Non placés, avec note : 21 carrefours de routes, entrées
  de ville, côtes sans lieu compatible ou d'altitude incompatible (règle
  14). Altitude contrôlée point par point. Contrôlée à ±5 % sur BRouter
  public, 0 tronçon en voiture : 16 étapes dans la tolérance, 4 hors, cause
  notée — 2004/1 (+8,2 %), 2 (+7,5 %), 5 (+5,9 %), km du profil plus courts
  que la route à vélo comme en voiture, et 16 (−6,3 %, contre-la-montre en
  montée). Corrigés à l'audit Mireille : 2004/14 de +6,4 à +3,5 % (centre de
  Montpellier retiré), 2004/19 de +6,8 à +2,3 % (arrivée à Micropolis),
  2004/16 de −15,5 à −6,3 % (Huez à l'église, arrivée avenue du Rif Nel),
  circuit d'arrivée de Guéret déclaré, Cap Fréhel retiré (aller-retour),
  arrivée de Paris sur les Champs-Élysées, Mesnois, Lajoux, Les Planchettes,
  le mémorial Casartelli, Les Planches et Dinan placés, Boutigny au village ;
  départs hors de la ville et km imprimés incohérents notés.

- [x] Édition 2005 (PR #505) : 21 étapes sur 21 (pas de prologue en 2005),
  459 points placés sur 524, depuis les profils de ledicodutour.com
  (`05_NNb.jpg` ou `05_NN_2.gif`, 468 px, altitudes imprimées ; lus au
  triple, zooms ciblés sur les colonnes serrées). Non placés, avec note :
  carrefours de routes, entrées de ville, côtes sans sommet localisé.
  Altitude contrôlée point par point (règle 14). Contrôlée à ±5 % sur
  BRouter public, 0 tronçon en voiture : 16 étapes dans la tolérance, 4
  hors, cause notée — 2005/4 (+8,4 %, km du profil plus courts que la
  route, vélo comme voiture), 2005/9 (−6,1 %, vallée du Chajoux non
  reconstituée), 2005/17 (+5,9 %, côte de Baleix non localisée), 2005/20
  (+5,1 %, +8,0 % en voiture) ; 2005/1 non contrôlable (contre-la-montre
  de Noirmoutier, km du profil décalés des bourgs, trop peu de points).
  Bühl (2005/8) était placé à Bühl dans le Bas-Rhin par le géocodage par
  commune : replacé dans le Bade, avec les villages de la vallée du Rhin
  côté allemand. Corrigés à l'audit Mireille : arrivée de Paris sur les
  Champs-Élysées (elle tombait au parvis Notre-Dame), Nachtigall et
  Zimmerplatz placées, Appenweier au village, Grand Ballon au col routier,
  La Chaise à la mairie, Le Bouinenc (la rivière) et Barbâtre retirés,
  côtes posées au village sous le sommet retirées (Baleix, Montigny,
  Joinville), notes de départ (règle 25), allers-retours et tronçons
  suspects notés. Longueur imprimée de 2005/10 (192,5 km) déclarée :
  Wikipédia donne 177 km.

- [x] Édition 2006 (PR #511) : 20
  étapes sur 21 (prologue de Strasbourg non transcrit, des rues seulement),
  485 points placés sur 559, depuis les profils de ledicodutour.com
  (`cartes_etapes/2006/06_NNb.jpg`, 468 px, altitudes imprimées, lus au
  triple, zooms ×9 sur les groupes serrés). 2006/2, déjà transcrite en
  partie par le lot Lorraine, est reprise en entier (6 points de plus),
  avec les positions déjà validées. Critères d'acceptation : chaque nom
  imprimé est transcrit avec son km ; l'altitude est contrôlée point par
  point (règle 14) ; le contrôle à ±5 % passe sur BRouter public avec 0
  tronçon en voiture, et chaque étape hors tolérance a sa cause notée ; le
  test d'invariant passe ; l'audit Mireille est fait avant la fusion.
  Fait : 17 étapes dans la tolérance, 3 hors, cause notée — 2006/7
  (+5,7 %, +6,6 % en voiture : profil plus court que le tracé),
  2006/19 (−9,1 %, −3,2 % en voiture : le routeur vélo coupe), 2006/20
  (−19,7 %, −10,3 % en voiture : tracé de banlieue sinueux non imprimé).
  Altitude : Laguinge, Anéran, La Giettaz et le 2e passage à
  Saint-Jean-de-Maurienne replacés (centres de commune en montagne) ;
  Rehthal, Saint-Sorlin-d'Arves, Verchaix et Verviers non placés (plus de
  100 m d'écart sans meilleur point) ; trou de couverture du MNT au centre
  du Luxembourg noté. « Dufort » relu « Durfort » au zoom ×9. Les km du
  profil 2006 sont souvent plus courts que la ligne droite entre bourgs
  pourtant placés à leur mairie : tronçons notés étape par étape (règle
  11). Corrigés à l'audit Mireille : Queige sur la D925 et côte de
  Châtillon-sur-Cluses au col (les deux allers-retours de 2006/17
  disparaissent, +1,4 % → −1,0 %), Engenthal-le-Bas à son arrêt et non
  plus rattaché, Gévaudaz placé sous l'orthographe OSM « Gevoudaz », Les
  Adrets sur la route des Adrets ; retrait du Cauberg requalifié (l'aller-
  retour vient de l'arrivée au centre de Valkenburg, ligne non sourcée) ;
  altitudes du Luxembourg contrôlées sur EU-DEM ; sept tronçons suspects
  de plus notés. Règles 14 et 21 de `docs/CURATION-REGLES.md` complétées.

- [x] Édition 2007 (PR #506) : 20 étapes sur 21 (prologue de Londres non
  transcrit, des rues seulement), 201 points placés sur 236, depuis les
  profils de ledicodutour.com (`07_NNa`, et `cols/2007/07_N.jpg` pour les 8
  étapes sans profil sur la page de l'édition ; 469 px, altitudes imprimées,
  lus au triple). Non placés, avec note : carrefours, entrées de ville,
  côtes sans sommet localisé. Altitude contrôlée point par point (règle 14).
  Contrôlée à ±5 % sur BRouter public, 0 tronçon en voiture : 12 étapes dans
  la tolérance, 6 hors, cause notée — 2007/2 (−7,5 %, +3,7 % en voiture),
  2007/5 (−6,8 %, trois côtes non placées), 2007/8 (−9,0 %, montée
  d'Hauteville non reconstituée), 2007/11 (−5,6 %, détour non imprimé avant
  Montpellier), 2007/12 (−8,4 %, quatre points non placés), 2007/19
  (−11,1 %, contre-la-montre) ; 2007/13 et 2007/20 non contrôlables
  (2007/20 partielle, sans arrivée : km d'arrivée et du circuit non
  imprimés). Angleterre et Belgique géocodées par pays. Corrigés à l'audit
  Mireille : Mesvres, Albertville, Tenterden et le départ de Dunkerque à la
  mairie, Haut-Folin sur la route, Cadarache (un réservoir) retiré, côtes
  posées au hameau au-dessus ou au pied du sommet retirées (Grandmont,
  Galbaux, Domecy), tronçons au profil contradictoire notés.

- [x] Édition 2008 (PR #507) : 21 étapes sur 21 (pas de prologue en 2008),
  251 points placés sur 269, depuis les profils de ledicodutour.com
  (`08_NNa.jpg`, `cols/2008/…` pour 9 étapes ; 470 px, altitudes imprimées,
  lus au triple). Non placés, avec note : côtes sans sommet localisé,
  entrées de ville. Altitude contrôlée point par point (règle 14). Contrôlée
  à ±5 % sur BRouter public, 0 tronçon en voiture : 14 étapes dans la
  tolérance, 7 hors, cause notée — 2008/2 (−16,9 %, tracé sinueux sans point
  imprimé), 2008/7 (−6,8 %), 2008/9 (−6,2 %, côte de Saint-Pey retirée),
  2008/11 (−15,7 %, boucle après le col del Bouich non imprimée), 2008/19
  (−5,2 %), 2008/20 (+6,0 %, contre-la-montre), 2008/21 (−5,4 %). Corrigés à
  l'audit Mireille : arrivée de Paris sur les Champs-Élysées (elle tombait
  au parvis Notre-Dame), Villanova Mondovì, Sampeyre, Demonte et Vinadio au
  village, Les Huguets (homonyme de Roussillon) et Saint-Pey (impasse)
  retirés, notes fausses corrigées, tronçons suspects notés. Melle, Aisone
  et Peveragno replacés au village avant l'audit ; Port de la Besse retiré.

- [x] Édition 2009 (PR #508) : 21 étapes sur 21 (pas de prologue en 2009),
  233 points placés sur 262, depuis les profils de ledicodutour.com
  (`09_NN_1.gif`, `cols/2009/…` pour 9 étapes ; 470 px, altitudes imprimées,
  lus au triple). Non placés, avec note : côtes sans sommet localisé,
  entrées de ville. Altitude contrôlée point par point (règle 14). Contrôlée
  à ±5 % sur BRouter public, 0 tronçon en voiture : 12 étapes dans la
  tolérance, 9 hors, cause notée — 2009/1 (−71,7 %, contre-la-montre de
  Monaco, deux points mesurables), 2009/2 (−5,4 %), 2009/3 (−5,7 %, côte de
  Calissanne retirée), 2009/4 (+10,0 %, contre-la-montre par équipes),
  2009/5 (−8,0 %), 2009/6 (−13,2 %, −0,7 % en voiture), 2009/11 (−9,8 %),
  2009/17 (−20,6 %, côte d'Arâches non reconstituée), 2009/21 (−8,8 %,
  −1,7 % en voiture). Arrivée de Paris sur les Champs-Élysées, Arles au
  centre-ville, villages valdôtains au village. Corrigés à l'audit Mireille :
  La Salle à Derby (sur la route), Calissanne (au pied) retirée, doublon de
  Tarascon non placé, Flumet à la mairie, notes d'arrivée non sourcée
  (Montpellier, Barcelone, Aubenas), notes fausses corrigées (Montredon,
  Saint-Bauzille, Arâches), tronçons suspects notés.

- [x] Édition 2010 (PR #509) : 20 étapes sur 21 (prologue de Rotterdam non
  transcrit : deux ponts seulement), 251 points placés sur 284, depuis les
  profils de ledicodutour.com (`10_NN_1.gif`, `cols/2010/…` pour 9 étapes ;
  470 px, altitudes imprimées, lus au triple). Non placés, avec note : côtes
  sans sommet localisé, entrées de ville. Altitude contrôlée point par point
  (règle 14). Contrôlée à ±5 % sur BRouter public, 0 tronçon en voiture : 12
  étapes dans la tolérance, 7 hors, cause notée — 2010/1 (−6,2 %, +2,9 % en
  voiture), 2010/2 (−14,2 %, boucles ardennaises non imprimées), 2010/3
  (−8,9 %, secteurs pavés rattachés à leur village), 2010/4 (−6,4 %), 2010/5
  (−8,1 %), 2010/15 (−5,9 %), 2010/19 (+5,8 %, contre-la-montre) ; 2010/20
  non contrôlable (circuit des Champs-Élysées). La Thuile (2010/9) était
  placée sur un sommet homonyme à 2 283 m. Corrigés à l'audit Mireille :
  arrivée de 2010/7 à la Station des Rousses (massif de la Serra, l'étape
  passe de +6,9 à −0,1 %), départ de 2010/8 à la mairie, Vercheny sur la
  D93, col du Gerbier de Jonc et hameau des Granges placés, Préfontaines,
  Cussac et Arcins à la mairie ; Basse-Bodeux, Saint-Servais, Lombers, côtes
  de Puylaurens et de Saint-Barthélemy et doublon de Braine-le-Comte
  retirés ; notes fausses corrigées (Cuq-Toulza, Zeeland au km 73, Renoir).

- [x] Édition 2011 (PR #510) : 21 étapes sur 21 (pas de prologue en 2011),
  219 points placés sur 233, depuis les profils de ledicodutour.com
  (`11_NN_1.gif`, `cols/2011/…` pour 9 étapes ; 470 px, altitudes
  imprimées, lus au triple). Altitude contrôlée point par point (règle
  14). Contrôlée à ±5 % sur BRouter public, 0 tronçon en voiture : 15
  étapes dans la tolérance (dont 2011/11, non probant : −2,2 % avec un
  aller-retour du routeur de 10,7 km à Larroque, règle 24), 5 hors, cause
  notée — 2011/2 (−29,8 %, contre-la-montre par équipes en boucle),
  2011/5 (−5,7 %), 2011/9 (−6,7 %, −9,1 % en voiture : tronçons plus
  courts que le profil), 2011/13 (−7,8 %), 2011/20 (−8,9 %,
  contre-la-montre) ; 2011/21 non contrôlable (circuit des
  Champs-Élysées). Arrivées de Mûr-de-Bretagne au sommet de la côte, du
  Plateau de Beille au parking, de Paris sur les Champs-Élysées ;
  Éraines (imprimé « Eraines ») et non Ernes. Corrigés à l'audit
  Mireille : côte de Laz placée au village (2011/4 passe de −8,8 à
  −1,8 %), col du Perthus placé sous l'orthographe « Col du Pertus »
  (les allers-retours incertains de 2011/9 disparaissent), col de la Core
  au col et non sur un terrain de loisirs, Vire et Vassy à la mairie,
  départ de Blaye-les-Mines à la mairie ; entrée de Montpellier (placée à
  Clapiers) et doublon de Spézet retirés ; `circuit_km` de 2011/21 à
  l'entrée du circuit (km 44) ; tronçons suspects notés (2011/3, 10, 16,
  17). Règle 21 de `docs/CURATION-REGLES.md` complétée (variante
  Perthus / Pertus, type `mountain_pass` d'un col).

- [x] Édition 2012 (PR #513) : les 19 étapes qui manquaient (2012/6 est
  déjà transcrite par le lot Lorraine ; prologue de Liège non transcrit),
  222 points placés sur 240, depuis les profils de ledicodutour.com
  (`cartes_etapes/2012/12_NN_pro.jpg`, 470 px, altitudes imprimées, lus au
  triple). Altitude contrôlée point par point (règle 14), Belgique et Suisse
  sur EU-DEM. Contrôlée à ±5 % sur BRouter public, 0 tronçon en voiture :
  10 étapes dans la tolérance, 9 hors, cause notée avec la comparaison en
  voiture — 2012/1 (−17,1 %, −19,1 % en voiture : boucles ardennaises et
  final de Seraing non imprimés), 2012/3 (−12,1 %, −5,2 %), 2012/6 (−6,1 %,
  du lot Lorraine, −3,8 %), 2012/8 (−11,9 % sur 68 %, −6,7 %, allers-retours
  du routeur au col de la Croix, règle 24), 2012/9 (−7,6 %, −3,9 %,
  contre-la-montre), 2012/10 (−8,2 %, −7,6 %), 2012/11 (−6,1 %, −5,2 %),
  2012/17 (−7,5 %, −5,7 %), 2012/19 (−5,9 %, −5,4 %, contre-la-montre) ;
  2012/20 non contrôlable. Côte de Burs et Béon retirés pour aller-retour.
  Altitude : La Toussuire reprise de 2006/16, Belmont à la mairie,
  Castelnau-Montratier non placé. Le profil de 2012/2 porte par erreur
  l'en-tête de l'étape 1. Corrigés à l'audit Mireille : côte de
  Saignelégier placée sans aller-retour, côte de Toussaint à la mairie,
  La Henne Morte placée (« Hennemorte »), côte de Bondeval (au pied)
  retirée, Haut des Champs-Élysées transcrit, `circuit_km` de 2012/20 à
  l'entrée du circuit ; tronçons suspects de 2012/2 et 16 notés avec la
  mesure en voiture.

- [x] Édition 2013 (PR #514) : 20 étapes sur 21, depuis les profils de
  ledicodutour.com (`cartes_etapes/2013/2013_NN_profil.png` ou
  `2013_NN.png`, 502 px, altitudes imprimées, lus au triple). Le
  contre-la-montre par équipes de Nice (2013/4) n'est pas transcrit : son
  profil n'imprime que Nice. 199 points placés sur 225. Contrôlée à ±5 %
  sur BRouter public, 0 tronçon en voiture : 13 étapes dans la tolérance
  (dont 2013/7, non probant : +2,3 % avec un tronçon de 28 km pour 14), 6
  hors, cause notée avec la comparaison en voiture — 2013/2 (−6,4 %,
  −6,5 % : arrivée d'Ajaccio vraisemblablement à l'ouest, non sourcée),
  2013/10 (−8,5 %), 2013/14 (−5,3 %, −2,4 % en voiture), 2013/17 (−30,0 %,
  contre-la-montre, côte de Réallon non placée), 2013/18 (−22,7 % :
  descente de Sarenne par La Ferrière non placée), 2013/19 (−7,5 %) ;
  2013/21 non contrôlable. En 2013/1, deux km imprimés sans nom : noms
  appariés par la distance (règle 3). Altitude : villages perchés et de
  montagne non placés (Fayence, Quet, Valbonnais), Biguglia à sa mairie,
  Castello-di-Rostino à Ponte-Novo. Corrigés à l'audit Mireille : Solaro et
  San-Giuliano placés sur la côte (Marine de Solaro, Alistro) et côte de
  Sotta au village (2013/1 passe de −10,0 à −4,5 %), Mont Revard au hameau
  du Revard (sans aller-retour), col de la Vayède retiré (le « ok » de
  2013/6 ne tenait qu'à un aller-retour, règle 24), Lens-Lestang (autre
  lieu) retirée, Quintaine replacée avec son tronçon noté (règle 21),
  départ de Montpellier à l'hôtel de ville, `circuit_km` de 2013/21 à
  l'entrée ; notes de cause réécrites (2013/1, 2, 16).

- [x] Édition 2014 (PR #515) : 21 étapes sur 21 (pas de prologue en
  2014), depuis les profils de ledicodutour.com
  (`cols/2014/profil_2014_N.png`, 600 px, altitudes imprimées).
  Critères d'acceptation : chaque nom imprimé est transcrit avec son km,
  lu sur un agrandissement ; l'altitude est contrôlée point par point
  (règle 14, EU-DEM hors de France) ; le contrôle à ±5 % passe sur BRouter
  public avec 0 tronçon en voiture, et chaque étape hors tolérance a sa
  cause notée ; le test d'invariant passe ; l'audit Mireille est fait
  avant la fusion.
  Fait : 240 points placés sur 258. Contrôlée à ±5 % sur BRouter public,
  0 tronçon en voiture : 12 étapes dans la tolérance (dont 2014/10, non
  probante : son −4,2 % compte un aller-retour de 1,3 km au col des
  Chevrères, règle 24), 7 hors, cause notée avec la comparaison en
  voiture — 2014/2 (−14,1 %, −13,8 %), 2014/5 (−13,1 %, −2,3 % : le
  routeur vélo évite les pavés), 2014/6 (−6,0 %, −1,4 %), 2014/7 (−6,2 %,
  −4,3 %), 2014/9 (−6,7 %, −8,0 %), 2014/11 (−10,5 %, −9,2 %), 2014/12
  (−9,0 %, −4,3 %) ; 2014/3 et 2014/21 non contrôlables. Arrivées de La
  Mauselaine et de Risoul 1850 replacées (le point de stage_towns tombait
  en ville, 190 à 750 m trop bas) ; Blubberhouses et Grinton Moor retirés
  pour aller-retour (le −3,8 % de 2014/2 n'était pas probant, règle 24).
  Audit Mireille : Oughtibridge et Ripponden placées sur la montée qui
  porte leur nom (243 et 229 m sur EU-DEM) ; Bradfield (centre de
  paroisse arbitraire) et Epping Forest (centre du district) retirés,
  2014/3 devient non contrôlable ; Campagnette (Bimont), Muhlele
  (Gunsbach), Chemin des Dames (Aizy-Jouy) et Douaumont (hameau) placés,
  écart d'altitude ≤ 8 m ; arrivées de Sheffield et d'Hautacam notées non
  sourcées ; « km imprimé incohérent, mairies vérifiées » sur quatre
  tronçons ; allers-retours incertains notés en 2014/9 et 2014/11.

- [x] Édition 2015 (PR #516) : 21 étapes sur 21 (pas de prologue en
  2015, contre-la-montre d'Utrecht en 1re étape), depuis les profils de
  ledicodutour.com (`cartes_etapes/2015/etape_N.png`, 600 px, altitudes
  imprimées).
  Critères d'acceptation : chaque nom imprimé est transcrit avec son km,
  lu sur un agrandissement ; l'altitude est contrôlée point par point
  (règle 14, EU-DEM hors de France) ; le contrôle à ±5 % passe sur BRouter
  public avec 0 tronçon en voiture, et chaque étape hors tolérance a sa
  cause notée ; le test d'invariant passe ; l'audit Mireille est fait
  avant la fusion.
  Fait : 241 points placés sur 263. Contrôlée à ±5 % sur BRouter public,
  0 tronçon en voiture : 12 étapes dans la tolérance (dont 2015/19, non
  probante : son +0,5 % compte un aller-retour de 8,1 km à Épierre, que
  l'ordre du profil impose, règle 24), 7 hors, cause notée avec la
  comparaison en voiture — 2015/2 (−12,7 %, −6,9 %), 2015/3 (−12,9 %,
  −11,8 %), 2015/4 (−5,6 %, +2,4 %), 2015/5 (−18,8 %, −13,4 % : boucle
  par Péronne non située), 2015/7 (−6,6 %, −4,4 %), 2015/9 (+26,4 %,
  +30,0 % : contre-la-montre par équipes dont les points ne sont pas sur
  le tracé réel), 2015/14 (−11,2 %, −8,7 %) ; 2015/1 et 2015/21 non
  contrôlables. Étape 20 transcrite depuis le profil modifié (Galibier
  remplacé par la Croix de Fer, tunnel du Chambon fermé). Arrivées du
  Mur de Huy, de Mûr-de-Bretagne, de La Pierre-Saint-Martin, du Plateau
  de Beille, de Mende, de La Toussuire et de Paris replacées (le point
  de stage_towns tombait en ville ou au col, 128 à 512 m d'écart) ; la
  côte de Cherave et Péronne retirés pour aller-retour.
  Audit Mireille : côte de Bohissau (nom alternatif OSM de la voie
  Bousalle), Pierre-Pin Dessous, Grand Tunnel (MNT aux portails), Rieu
  Claret (croisement avec la D 526), Le Mas (Compeyre) et Saint-Sorlin
  (sur la D926, 1 639 m pour 1 642) placés ; Mourenx à la mairie de
  Mourenx-Bourg (tronçon suspect disparu) ; notes de règle 11 ajoutées
  (2015/6, 2015/15) ; règles 14 et 21 complétées (tunnel, `alt_name`,
  Pierre-Pin).

- [x] Édition 2016 (PR #519) : 21 étapes sur 21 (pas de prologue en
  2016), depuis les profils de ledicodutour.com
  (`cartes_etapes/2016/2016_Na.jpg`, 604 px, altitudes imprimées).
  Critères d'acceptation : chaque nom imprimé est transcrit avec son km,
  lu sur un agrandissement ; l'altitude est contrôlée point par point
  (règle 14, EU-DEM hors de France) ; le contrôle à ±5 % passe sur BRouter
  public avec 0 tronçon en voiture, et chaque étape hors tolérance a sa
  cause notée ; le test d'invariant passe ; l'audit Mireille est fait
  avant la fusion.
  Fait : 262 points placés sur 283. Contrôlée à ±5 % sur BRouter public,
  0 tronçon en voiture : 17 étapes dans la tolérance (dont 2016/15, non
  probante : son −2,2 % compte un aller-retour de 5,0 km à Cerdon, règle
  24), 3 hors, cause notée avec la comparaison en voiture — 2016/1
  (−10,3 %, −5,9 %), 2016/2 (−12,1 %, −9,0 %), 2016/13 (+7,0 %, +7,0 %,
  contre-la-montre mesuré sur 59 %) ; 2016/21 non contrôlable. Étape 12
  arrêtée au Chalet Reynard (raccourcie à 178 km à cause du vent, le
  sommet du Ventoux imprimé au profil n'a pas été monté). Arrivée d'Arcalis
  replacée (780 m trop bas), Paris sur les Champs-Élysées ; départ de
  Montpellier non placé (Sommières à 25,7 km pour 13, règle 25) ; circuit
  final de Culoz déclaré (circuit_km 122) ; abbaye de Valmagne placée sur
  la D 5 (hors réseau routable).
  Audit Mireille : côte d'Avranches au centre d'Avranches (le premier point
  était le camping de Genêts, 11 m pour 98) ; arrivée d'Émosson au barrage
  et non au centre du réservoir (2016/17 : +2,5 % → −0,7 %) ; montée de
  Bisanne sur la route du Signal et côte de l'Ermitage à Sannois placées ;
  côte de Gordes retirée (98 m sous le sommet) ; allers-retours de Cerdon
  (sans lui, 2016/15 vers −11,8 %) et de Vervex chiffrés ; départs de
  Vielha et d'Escaldes notés (règle 14).

- [x] Édition 2017 (PR #520) : 21 étapes sur 21 (pas de prologue en
  2017, contre-la-montre de Düsseldorf en 1re étape), depuis les profils
  de ledicodutour.com (`2017/2017_parcours/2017_Na.jpg`, 600 px,
  altitudes imprimées).
  Critères d'acceptation : chaque nom imprimé est transcrit avec son km,
  lu sur un agrandissement ; l'altitude est contrôlée point par point
  (règle 14, EU-DEM hors de France) ; le contrôle à ±5 % passe sur BRouter
  public avec 0 tronçon en voiture, et chaque étape hors tolérance a sa
  cause notée ; le test d'invariant passe ; l'audit Mireille est fait
  avant la fusion.
  Fait : 222 points placés sur 239. Contrôlée à ±5 % sur BRouter public,
  0 tronçon en voiture : 10 étapes dans la tolérance, 10 hors, cause notée
  avec la comparaison en voiture — 2017/1 (−13,8 %, −24,7 % : le
  Rheinkniebrücke, sourcé mais non imprimé, n'est pas repris), 2017/2
  (−11,7 %, +3,3 %), 2017/3 (−8,2 %, −1,4 %), 2017/5 (−6,4 %, −10,4 %),
  2017/7 (−10,0 %, −6,7 %), 2017/8 (−6,0 %, −7,5 %, aller-retour de Viry
  compté deux fois), 2017/9 (−6,1 %, −4,9 %), 2017/15 (−12,0 %, −2,3 % :
  le routeur vélo coupe), 2017/16 (−8,2 %, −4,6 %), 2017/20 (−20,8 %,
  −7,8 % : rond-point du MuCEM non localisé) ; 2017/21 non contrôlable.
  Audit Mireille : départ et arrivée de 2017/1 à la Messe Düsseldorf et de
  2017/20 au stade Vélodrome (vias sourcées de historic_routes ; les
  « ok » et −78,3 % d'avant reposaient sur des arrivées fausses) ; Serre
  Chevalier au hameau de Villeneuve (1 392 m pour 1 403) ; côte de Domme à
  la mairie (le point était le lieu-dit « Côte de Flauquet », 112 m pour
  184) ; Jongieux-le-Haut, Langres, Longwy-Haut, Saint-Pierre de Rodez,
  départ de Laissac et sud d'Antony placés ; Viry à la mairie.

- [x] Édition 2018 (PR #521) : 21 étapes sur 21 (pas de prologue en
  2018), depuis les profils de ledicodutour.com
  (`cartes_etapes/2018/N_b.jpg` ou équivalent, altitudes imprimées).
  Critères d'acceptation : chaque nom imprimé est transcrit avec son km,
  lu sur un agrandissement ; l'altitude est contrôlée point par point
  (règle 14, EU-DEM hors de France) ; le contrôle à ±5 % passe sur BRouter
  public avec 0 tronçon en voiture, et chaque étape hors tolérance a sa
  cause notée ; le test d'invariant passe ; l'audit Mireille est fait
  avant la fusion.
  Fait : 387 points placés sur 420 (dont quinze secteurs pavés en 2018/9).
  Contrôlée à ±5 % sur BRouter public, 0 tronçon en voiture : 18 étapes
  dans la tolérance, 2 hors, cause notée avec la comparaison en voiture —
  2018/3 (−13,8 %, −9,0 % : final dans Cholet non situé), 2018/5 (−10,7 %,
  −1,7 % : le routeur vélo coupe) ; 2018/21 non contrôlable. Arrivée du
  col du Portet replacée au sommet (le point de stage_towns était à
  Saint-Lary, 817 m pour 2 215), arrivées de Mûr-de-Bretagne et de Mende
  aux points des éditions précédentes ; Entremont, Bonneval et Pontamafrey
  au village (le centre de commune était 180 à 640 m trop haut) ; cinq
  points retirés pour aller-retour (plateau des Glières, Arêches,
  Sainte-Eulalie, Luzençon, Avezac).
  Audit Mireille : 2018/20 recalé (carrefour D250-D88 placé au croisement
  OSM, Hergaraï et Larraldea de Souraïde, Ustaritz retiré : +2,1 % →
  −0,1 %) ; Berd'huis, Les Herbiers et Montroty retirés (lignes droites
  plus longues que le profil, règle 11), Nogent-le-Rotrou à sa mairie ;
  Grand Châtaignier, Moulin-Maurel (nom imprimé rétabli), Les Quatre
  Routes (Avessac), Ti Douar, L'Essert et Haut-de-la-Côte retrouvés par
  recherche bornée ; Bessèges (2e passage) ajouté ; notes de règle 11
  complétées (2018/5, 8, 9, 13, 16).

- [x] Édition 2019 (PR #522) : 21 étapes sur 21 (pas de prologue en
  2019), depuis les profils de ledicodutour.com
  (`images/2019/etape_N.jpg` ou `etape_Nb.jpg`, altitudes imprimées).
  Critères d'acceptation : chaque nom imprimé est transcrit avec son km,
  lu sur l'image ou un agrandissement ; l'altitude est contrôlée point
  par point (règle 14, EU-DEM hors de France) ; le contrôle à ±5 % passe
  sur BRouter public avec 0 tronçon en voiture, et chaque étape hors
  tolérance a sa cause notée ; les étapes 19 (arrêtée à l'Iseran) et 20
  (raccourcie à 59,5 km) suivent le parcours couru, source citée ; le
  test d'invariant passe ; l'audit Mireille est fait avant la fusion.
  Fait : 440 points placés sur 466. Contrôlée à ±5 % sur BRouter public,
  0 tronçon en voiture : 15 étapes dans la tolérance, 5 hors, cause notée
  avec la comparaison en voiture — 2019/2 (+16,8 % : contre-la-montre
  urbain, points de commune au centre), 2019/5 (−5,7 %, +2,8 % en
  voiture), 2019/9 (−5,1 %, 0,0 %), 2019/20 (−5,5 %, +10,6 %) : le
  routeur vélo coupe ; 2019/15 (+6,3 %, +8,8 % : profil plus court que
  la route) ; 2019/21 non contrôlable. Étape 19 arrêtée au col de
  l'Iseran (km 89) et étape 20 ramenée à 59,5 km (N90 jusqu'à Moûtiers,
  km du profil prévu recalés de −70,5), d'après les pages d'étape de
  ledicodutour.com. Arrivée de la Planche des Belles Filles au sommet
  (1 140 m imprimés), Embrun, Le Monêtier-les-Bains et
  Saint-Michel-de-Maurienne remis aux points des éditions précédentes (le
  nouveau géocodage les plaçait 104 à 579 m trop haut), Aÿ au village
  (règle 15) ; Montans non placé (km imprimé contradictoire).
  Audit Mireille : onze lieux non placés retrouvés, dont huit par l'index
  POI de la Géoplateforme (Cériset et Esquillot, qui ramènent 2019/13 de
  −19,9 % à −1,8 %, La Jaillère de Sorbiers à la place d'un homonyme, La
  Vialette, Le Tonkin, Le Lac, col de Liberté, La Malautière) et trois
  par Nominatim (Bellevue, Le Moulin, Les Menuires) ; col de la Croix de
  Part rétabli (son retrait reposait sur un tronçon en voiture, règle
  16) ; Étalans, Flourens, La Chaux-en-Bresse, Jurançon et
  Villers-lès-Nancy retirés (lignes droites, règle 14) ; départ de Nîmes,
  Uzès et Servance à la mairie (règles 17, 25) ; côte du Haut-Kœnigsbourg
  au col du Schaentzel (approchée) ; notes de règle 11 complétées.
- [x] Édition 2020 (PR #523) : 21 étapes sur 21 (pas de prologue en
  2020), depuis les profils de ledicodutour.com (`images/2020/20_N.jpg`,
  `20_18a.jpg` pour l'étape 18, altitudes imprimées). Critères
  d'acceptation : chaque nom imprimé est transcrit avec son km, lu sur un
  agrandissement ; l'altitude est contrôlée point par point (règle 14) ;
  le contrôle à ±5 % passe sur BRouter public avec 0 tronçon en voiture,
  et chaque étape hors tolérance a sa cause notée ; les lieux-dits
  introuvables dans Nominatim sont cherchés aussi dans l'index POI de la
  Géoplateforme (leçon de l'audit 2019) ; le test d'invariant passe ;
  l'audit Mireille est fait avant la fusion.
  Fait : 424 points placés sur 458. Contrôlée à ±5 % sur BRouter public, 0 tronçon en
  voiture : 18 étapes dans la tolérance, 2 hors avec la comparaison en
  voiture — 2020/10 (−5,1 %, +7,9 % : écart réparti), 2020/20 (−7,5 %,
  −4,8 % : premier tronçon exclu) ; 2020/21 non contrôlable (circuit_km à
  l'entrée de Paris). Neuf points retirés pour l'altitude (règle 14),
  arrivées du Pas de Peyrol et de la Côte 2000 recalées.
  Audit Mireille : 2020/18 retranscrite depuis le profil simplifié de la
  page (175 km, distance officielle, avec la côte de la route des Villes)
  au lieu du profil détaillé de 167,5 km — choix pris sans demander à
  Henri, noté dans l'étape ; arrivée de Saint-Martin-de-Ré, Mallemoisson,
  Lestards à la mairie, Brouage au lieu-dit (le point était à Hiers) ;
  Pont de la Baume, Les Payas, La Balmette, Celliers, La Palmyre trouvés
  par l'index POI ; onze points retirés pour ligne droite plus longue que
  le profil (règle 11, choix par défaut), sauf Nice (2020/2), rétabli :
  sans lui le routeur coupe et l'étape tombe à −7,4 % ; circuit_km de
  2020/21 à l'entrée imprimée (règle 19). Hors règles proposés par
  l'audit (comparer le profil à distanceKm et au second profil de la
  page avant de transcrire ; respect du délai et de l'User-Agent de
  curation par check-itineraries.js) laissés à des stories dédiées.
- [x] Édition 2021 (PR #524) : 21 étapes sur 21 (pas de prologue en
  2021), depuis les profils de ledicodutour.com (`images/2021/2021_Na.jpg`,
  altitudes imprimées, km au dixième). Critères d'acceptation : chaque
  nom imprimé est transcrit avec son km, lu sur un agrandissement ; la
  longueur du profil est comparée à la distance officielle
  (stage_towns.json) avant le placement (leçon de l'audit 2020) ;
  l'altitude est contrôlée point par point (règle 14) ; les lieux-dits
  introuvables dans Nominatim sont cherchés aussi dans l'index POI de la
  Géoplateforme ; le contrôle à ±5 % passe sur BRouter public avec 0
  tronçon en voiture, chaque étape hors tolérance a sa cause notée ; le
  test d'invariant passe ; l'audit Mireille est fait avant la fusion.
  Fait : 443 points placés sur 483 ; longueurs des 21 profils conformes à
  stage_towns.json (±0,6 km). Contrôlée à ±5 % sur BRouter public, 0
  tronçon en voiture : 16 étapes dans la tolérance, 4 hors avec la
  comparaison en voiture — 2021/1 (−8,2 %, −6,6 % : le routeur coupe dans
  les monts d'Arrée), 2021/5 (+7,3 %, +21,8 % : arrivée à l'Espace
  Mayenne, km du profil arrondis), 2021/8 (−7,7 %, +1,0 % : le routeur
  vélo coupe vers le col de Romme), 2021/20 (+6,7 %, +5,8 % : écart
  réparti) ; 2021/21 non contrôlable (circuit_km à l'entrée de Paris).
  Arrivées de Mûr-de-Bretagne et du col du Portet aux points des éditions
  précédentes, Mont Ventoux au sommet, Laval à l'Espace Mayenne ;
  Landerneau laissée au centre (sommet de la Fosse aux Loups non situé).
  Points retirés : dix-huit pour ligne droite plus longue que le profil
  (règle 11), six pour aller-retour (règles 9 et 24), trois pour
  l'altitude (règle 14).
  Audit Mireille : Luitré était l'homonyme de La Selle-en-Luitré (rétabli
  au bon bourg) ; départ du Pas de la Case non placé (règle 25) ;
  Montagne Saint-Michel, Menez Meur et Cluses (près) retirés pour
  aller-retour malgré la coupe du routeur (choix par défaut, cause notée
  dans l'étape) ; Feucherolles (près), Meudon, Issy-les-Moulineaux,
  Bagnères-de-Bigorre et Castaignos-Souslens retirés (règle 11) ;
  Balazé, Châtillon-en-Vendelais, Saint-Marcellin, Mérens, Ax,
  Marquixanes, Pouzac, Sault, Lézardrieux, Escueillens, Saint-Quentin,
  Vineuil, Le Stum, Bertineau et Château Corbin recalés au bourg, au
  lieu-dit ou à la mairie ; notes de départ (règle 25), de hors-tolérance
  et de tronçons suspects régénérées après le recontrôle complet.
- [x] Édition 2022 (PR #525) : 21 étapes sur 21 (pas de prologue en
  2022), depuis les profils de ledicodutour.com (`images/2022/etape_Na.jpg`,
  `etape_Nb.jpg`, `etape_18c.jpg` : profils simplifiés seulement, villes
  et cols avec leurs km, pas de km au dixième). Critères d'acceptation :
  chaque nom imprimé est transcrit avec son km, lu sur un agrandissement ;
  la longueur du profil est comparée à la distance officielle
  (stage_towns.json) avant le placement ; l'altitude est contrôlée point
  par point (règle 14) ; les lieux-dits introuvables dans Nominatim sont
  cherchés aussi dans l'index POI de la Géoplateforme ; le contrôle à
  ±5 % passe sur BRouter public avec 0 tronçon en voiture, chaque étape
  hors tolérance a sa cause notée ; le test d'invariant passe ; l'audit
  Mireille est fait avant la fusion.
  Fait : 307 points placés sur 335 ; longueurs des 21 profils conformes à
  stage_towns.json (±0,6 km). Contrôlée à ±5 % sur BRouter public : 12
  étapes dans la tolérance, 8 hors avec la comparaison en voiture et la
  cause notée — surtout le profil simplifié, qui ne donne aucun point sur
  les boucles (2022/1 Copenhague −32,3 %, 2022/2 côtes du Seeland
  −11,9 %, 2022/3 −14,0 %, 2022/4 −17,4 %, 2022/5 secteurs pavés
  −16,5 %), puis des retraits pour aller-retour ou des montées non
  situées (2022/9 −6,6 %, 2022/10 −6,3 %), et un écart réparti entre
  bourgs en 2022/20 (+10,9 %, +10,0 % en voiture) ; 2022/21 non
  contrôlable. Deux tronçons en voiture inévitables en 2022/2 : BRouter
  refuse le pont du Grand Belt (HTTP 400, profil vélo). Homonymes
  corrigés : Cerfontaine (Nord au lieu de la province de Namur, règle 7),
  Charleville-Mézières (centroïde de l'arrondissement), col de l'Espinas
  (non placé). Arrivées au sommet ou au lieu réel (Longwy-Haut, Super
  Planche, stade olympique de Lausanne, Pré-la-Joux, altiport de Megève,
  col du Granon, aérodrome de Mende, plateau de L'Hospitalet à
  Rocamadour). Audinghen et Marquise non placés : le profil les imprime
  dans l'ordre inverse de la carte de la même page. Points retirés : sept
  pour ligne droite plus longue que le profil (règle 11), deux pour
  aller-retour (règles 9 et 24), six pour l'altitude (règle 14), quatre
  côtes posées au pied (règle 21).
  Audit Mireille : deux traits coudés lus sur la colonne voisine
  (2022/6 côte de Montigny-sur-Chiers et Cons-la-Grandville, côte de
  Pulventeux au km 214,6 à la place de la côte des Religieuses, imprimée
  sans km ; 2022/10 Megève et la montée de l'altiport) — règle 2 précisée
  dans CURATION-REGLES.md ; arrivée de Rocamadour déplacée de la cité au
  plateau de L'Hospitalet (règle 22, ligne exacte à confirmer), côte de
  l'Hospitalet rétablie ; côtes de Remilly-Wirquin, Nielles-lès-Bléquin,
  Hejlsminde Strand et Genner Strand retirées (règle 21, choix par
  défaut) ; côte de Châtillon-sur-Cluses retestée après la correction de
  Megève, toujours en aller-retour, retirée ; mairie d'Auberchicourt
  essayée (règle 17). Hors règles proposés par l'audit (point
  `ambigu` tracé, contrôle d'altitude hors de France par EU-DEM à
  documenter, départ de Copenhague au Rådhus) laissés à des stories
  dédiées.
  Leçon : `geocode-itineraries.js` ne relance jamais un point « non-place »
  qui porte une note, or chaque point porte son altitude imprimée en note
  — il faut retirer `confidence` avant de relancer le géocodage.
- [x] Édition 2023 (PR #526) : 21 étapes sur 21 (pas de prologue en
  2023), depuis les profils de ledicodutour.com (`images/2023/2023_N.jpg`,
  altitudes imprimées, km au dixième). Critères d'acceptation : chaque
  nom imprimé est transcrit avec son km, lu sur des agrandissements, en
  suivant chaque trait coudé jusqu'à son pointillé (règle 2, leçon de
  l'audit 2022) ; la longueur du profil est comparée à la distance
  officielle avant le placement ; l'altitude est contrôlée point par
  point (règle 14) ; les lieux-dits introuvables sont cherchés aussi dans
  l'index POI de la Géoplateforme ; le contrôle à ±5 % passe sur BRouter
  public avec 0 tronçon en voiture, chaque étape hors tolérance a sa
  cause notée ; le test d'invariant passe ; l'audit Mireille est fait
  avant la fusion.
  Fait : 396 points placés sur 441 ; longueurs des profils conformes à
  stage_towns.json (±0,4 km), sauf 2023/3 (187,4 km pour 193,5 annoncés
  sur la page, écart noté). Contrôlée à ±5 % sur BRouter public : 13
  étapes dans la tolérance, 7 hors avec la comparaison en voiture et la
  cause notée — 2023/1 (−15,5 % avec l'aller-retour d'Ibarrangelu, −23,3 %
  sans), 2023/2 (−8,9 %, +2,1 %), 2023/12 (−7,8 %, −6,4 %), 2023/13
  (−7,5 %, −3,5 %), 2023/16 (−6,2 %, −1,6 %), 2023/19 (+5,2 %, +6,1 %),
  2023/20 (−7,3 %, −4,7 %) ; 2023/21 non contrôlable. Un tronçon en
  voiture inévitable en 2023/9 : BRouter refuse la route du puy de Dôme
  (HTTP 400). Arrivées au sommet ou au lieu réel (Cambasque, puy de
  Dôme, Grand Colombier, Le Bettex, altiport de Courchevel,
  Champs-Élysées). Départs fictifs notés (règle 25), Moûtiers et Les Gets
  non placés. Centroïdes d'arrondissement renvoyés par Nominatim pour
  Albertville et Chambéry, remplacés par l'hôtel de ville et le centre.
  Points retirés pour ligne droite plus longue que le profil (règle 11),
  aller-retour (règles 9 et 24, mairie essayée avant) ou altitude
  (règle 14), chacun avec sa note.
  Audit Mireille : aucun km faux ni trait coudé inversé ; Ibarrangelu
  gardé, l'aller-retour vient du routeur qui coupe la boucle de Laida
  (vias du GPX officiel dans historic_routes.json), écart affiché avec et
  sans ; arrivée des Champs-Élysées ajoutée et 1er passage recalé (il
  était au centroïde de Paris) ; Bracon rétabli (refus retesté, règle 9) ;
  Tours-en-Savoie et Amorebieta-Etxano à la mairie ou au centre ; notes
  de 2023/15 et 2023/19 complétées. Hors règles proposés par l'audit
  (relire les vias curées avant d'écrire « non situé » dans une note ;
  statut des points `ambigu`) laissés à des stories dédiées.
- [x] Édition 2024 (PR #527) : 21 étapes sur 21 (pas de prologue en
  2024 ; départ de Florence, arrivée en contre-la-montre à Nice), depuis
  les profils de ledicodutour.com (`images/2024/2024_Na.jpg`, altitudes
  imprimées, km au dixième). Critères d'acceptation : chaque nom imprimé
  est transcrit avec son km, lu sur des agrandissements, en suivant
  chaque trait coudé (règle 2) ; la longueur du profil est comparée à la
  distance officielle avant le placement ; l'altitude est contrôlée point
  par point (règle 14) ; les vias curées de historic_routes.json sont
  relues avant d'écrire « non situé » (leçon de l'audit 2023) ; le
  contrôle à ±5 % passe sur BRouter public avec 0 tronçon en voiture,
  chaque étape hors tolérance a sa cause notée ; le test d'invariant
  passe ; l'audit Mireille est fait avant la fusion.
  Fait : 423 points placés sur 478 ; longueurs des 21 profils identiques
  à stage_towns.json. Contrôlée à ±5 % sur BRouter public, 0 tronçon en
  voiture : 17 étapes dans la tolérance, 4 hors avec la comparaison en
  voiture et la cause notée — 2024/2 (−7,7 %, −1,7 %), 2024/6 (+8,2 %,
  +9,7 %), 2024/9 (−9,3 %, −6,3 % : quatorze secteurs de chemins blancs
  non situés), 2024/21 (−32,9 %, −19,8 % : contre-la-montre par les
  corniches) ; 2024/2 mesurée hors circuit final de Bologne (circuit_km
  au 1er passage). Côtes d'Italie placées aux vias curées de
  historic_routes.json quand l'altitude et les voisins le permettaient.
  Arrivées au lieu réel (Pla d'Adet, plateau de Beille). Points retirés
  avec note : lignes droites plus longues que le profil (règle 11),
  allers-retours (règles 9 et 24, mairie essayée avant), côtes posées au
  pied (règle 21) ou altitude (règle 14).
  Audit Mireille : trois points faux trouvés par le tracé GPX curé, que
  ni l'altitude ni les voisins n'avaient signalés — Fleury au centroïde
  de la commune (Saint-Pierre-la-Mer, au lieu de la mairie de
  Fleury-d'Aude), côte de Corps à Aspres-lès-Corps, côte de Chacenay
  3 km après le sommet ; Lespignan et Béziers rétablis à leur mairie une
  fois Fleury corrigé (règle 23) ; Castel San Pietro Terme placé et Dozza
  retiré (choix par défaut) ; San Lazzaro à son municipio ; Cheval Blanc
  et Les Matelettes trouvés par l'index POI ; place Île-de-Beauté par
  l'orthographe sans accent ; arrivée de Nice sans « promenade des
  Anglais », non imprimée. Hors règles proposés (comparer au tracé GPX
  curé quand il existe ; GPX de 2024/8 qui contredit le profil entre
  Chaumont et Juzennecourt ; statut `ambigu`) laissés à des stories
  dédiées.
- [x] Édition 2025 (PR #528) : 21 étapes sur 21 (pas de prologue en
  2025), depuis les profils de ledicodutour.com (`images/2025/2025_N*.jpg`,
  noms verticaux, altitudes imprimées, km au dixième), transcrits par un
  agent dédié sur agrandissements (règles 1 à 5, traits coudés suivis).
  2025/19 suit le parcours raccourci en course (encart de la page de
  l'étape : col des Saisies évité, 93,1 km au lieu de 129,9). Critères
  d'acceptation : chaque nom imprimé est transcrit avec son km ; la
  longueur du profil est comparée à la distance officielle ; l'altitude
  est contrôlée point par point (règle 14) ; les vias curées de
  historic_routes.json et leur tracé GPX servent de témoin de position
  quand ils existent (leçon de l'audit 2024) ; le contrôle à ±5 % passe
  sur BRouter public, chaque étape hors tolérance a sa cause notée ; le
  test d'invariant passe ; l'audit Mireille est fait avant la fusion.
  Fait : 469 points placés sur 513 ; longueurs des 21 profils égales à
  stage_towns.json (2025/19 recalée sur le parcours raccourci). Contrôlée
  à ±5 % sur BRouter public, 0 tronçon en voiture : 15 étapes dans la
  tolérance, 5 hors avec la comparaison en voiture et la cause notée —
  2025/1 (−11,6 %, −3,6 %), 2025/8 (−7,5 %, −4,4 %), 2025/11 (−13,0 %,
  −9,1 %), 2025/13 (+11,8 %, +11,9 % : contre-la-montre en montée),
  2025/15 (−9,0 %, −9,5 %), surtout des boucles que le profil ne situe
  pas ; 2025/21 non contrôlable. Arrivées au lieu réel (côte de Mûr,
  puy de Sancy, col de la Loze, La Plagne, fins des tracés GPX officiels
  de Vire, Laval, Châteauroux et Valence).
  Audit Mireille : la transcription relue sur 9 profils est exacte ; les
  écarts portaient sur le placement, trouvés par les GPX officiels
  (cyclingstage, déjà cités dans historic_routes.json) : côte de
  Loubeyrat, Énocq, Nomain (hameau de La Coquerie), Rouen (Mont Gargan),
  côte Jacques Anquetil, Arêches, Allemond, Rioupéroux, Payolle, Marsanne,
  Saint-Mathieu-de-Tréviers et Pont-à-Marcq recalés ou placés sur le
  tracé ; « Clenceu » imprimé placé sur le tracé à Clenleu ; 2025/7
  déclarée en circuit final au 1er passage sur la côte de Mûr (circuit_km
  181,7) au lieu de garder l'aller-retour de Saint-Mayeux ; Méteren,
  Verlinghem, Rebigue, le 2e passage à Vigoulet-Auzil, Sauzet et la côte
  de Vaudry retestés à leur mairie ou sur le tracé, toujours en
  aller-retour, retirés ; départ d'Amiens à l'hôtel de ville, de
  Montpellier non placé (départ fictif). Hors règles proposés : comparer
  chaque point au GPX officiel quand il existe ; boucle finale qui
  repasse sur la ligne sans « 1er passage » imprimé ; 2025/21 non
  contrôlable malgré 13 points avant circuit_km — laissés à des stories
  dédiées.
- [x] Édition 2026 (PR #533) : 21 étapes sur 21 (Grand Départ de Barcelone, pas de
  prologue), depuis les profils de ledicodutour.com
  (`images/2026/2026_Na.jpg`, noms verticaux, altitudes imprimées, km au
  dixième), transcrits par un agent dédié sur agrandissements (règles 1 à
  5, traits coudés suivis). Critères d'acceptation : chaque nom imprimé
  est transcrit avec son km ; la longueur du profil est comparée à la
  distance officielle (stage_towns.json) ; l'altitude est contrôlée point
  par point (règle 14) ; les vias curées de historic_routes.json (étapes
  1, 2, 3, 6, 19, 20) servent de témoin de position ; le contrôle à ±5 %
  passe sur BRouter public, chaque étape hors tolérance a sa cause notée ;
  le test d'invariant passe ; l'audit Mireille est fait avant la fusion.
  Fait : 463 points placés sur 485. 2026/9 suit le parcours raccourci
  en course (encart de la page de l'étape : vigilance rouge canicule,
  D921 jusqu'à Lanteuil, 155,5 km au lieu de 185,5) et 2026/21 le
  circuit seul (89 km au lieu de 133, départ donné sur la ligne) ; les
  autres longueurs sont égales à stage_towns.json. Contrôlée à ±5 % sur
  BRouter public, 0 tronçon en voiture : 15 étapes dans la tolérance,
  4 hors avec la comparaison en voiture et la cause notée — 2026/2
  (+13,0 %, +25,2 % : km imprimés en limite de commune sur la côte
  catalane), 2026/3 (+17,3 %, +14,7 % : détour de BRouter autour de la
  C-17), 2026/12 (+5,1 %, +13,4 %), 2026/16 (−21,5 %, −18,4 % : boucle
  du chrono dans Thonon) ; 2026/1 et 2026/21 non contrôlables.
  Audit Mireille : transcription exacte sur les 7 profils relus (2, 3,
  4, 9, 14, 18, 20), lectures des encarts de 2026/9 et 2026/21
  confirmées. Corrigés : le Hartmannswillerkopf posé au sommet faisait
  faire demi-tour au tracé (placé à l'Historial sur la D431, Uffholtz
  rétabli à sa mairie : 2026/14 passe de −6,6 % à −0,8 %) ; Grand
  Tunnel, Payolle, Pouzac et Floirac placés (points des éditions déjà
  curées, mairie) ; douze points retirés pour simple tronçon suspect
  replacés avec le tronçon noté (« un tronçon suspect ne fait pas
  refuser un lieu qui existe »), sauf Caldes de Montbui, au-delà de la
  marge du test d'invariant ; Tona à son ajuntament, Lamayou à sa
  mairie ; mairie essayée et notée pour les retraits confirmés ; chaque
  tronçon suspect noté avec la comparaison en voiture ; notes de départ
  de 2026/9 et 2026/16 ajoutées. Hors règles proposés : crochet réel de
  la course hors circuit final (2026/20, Alpe d'Huez → carrefour
  D211F-D211 → arrivée) ; retraits qui font entrer une étape dans la
  tolérance (2026/2 passait de +8,6 % à +0,6 %) ; comparaison de chaque
  départ à sa mairie (règle 25) — laissés à des stories dédiées.
- [x] Recontrôle d'altitude point par point des éditions 1997 à 1999 (PR #502) : leurs
  contrôles d'altitude (règle 14) ont été faits par lots de points
  dispersés, dont la Géoplateforme dégrade la résolution (trouvé en 2001).
  Le recontrôle point par point relève 17 points à plus de 100 m (1997 : 11,
  1998 : 3, 1999 : 3), dont une partie déjà notée (côtes rattachées au
  village, départ de Sestrières). Critères : chaque point trié — déjà noté,
  replacé (géocodage inverse et MNT), ou retiré avec note ; contrôle à ±5 %
  relancé sur les étapes touchées, 0 tronçon en voiture ; curation de
  données, pas de relecture adverse dédiée (règle 11).
  Fait : Canillo et Ordino à la ville, Celliers à Celliers-Dessus, Allemont,
  Aiton et Saint-Chamond à la mairie ; Vire, Barèges, Saint-Jean-d'Arves et
  le départ de Courchevel notés ; 1997/10 passe de +4,7 % à +1,5 %.

- [x] Édition 1991 (PR #412) : 22 étapes sur 23 (prologue de Lyon non transcrit),
  418 points placés sur 444 (405 sur 442 avant le tri 33.12). Contrôlée à ±5 % avant PR : 20 étapes dans la tolérance, 2
  hors, affichées comme telles — 1991/1 (−22,7 %) et 1991/21 (−8,4 %),
  circuits sinueux dont le profil ne liste qu'une partie des villages
  (positions vérifiées une à une en relecture adverse, pas d'erreur de
  donnée). Le contrôle a fait réintégrer les hameaux omis (Charvas,
  Gratay, Quintaine, Roizon, Le Ribot…), dont l'absence coupait la route.
  Relecture adverse : Canfranc-Estación placé sur le village de Canfranc
  à 3 km de la gare (1991/12 de +8,1 % à +2,4 %) ; Charvas placé sur un
  ruisseau homonyme (1991/2 de −6,0 % à +0,3 %, « Jonas » reste
  introuvable, non placé) ; hameaux pyrénéens sortis du centroïde de leur
  commune (Escarilla, Formigal, Gripp, La Séoube, Armanteule) ; libellés
  de l'image restaurés ; « Artouste » (1 140 m, descente du Pourtalet)
  retiré des positions — station ou autre point, non tranché ; ce retrait
  fait passer 1991/13 de +5,9 % à +0,5 %, il est signalé ici pour ne pas
  être pris pour une correction. Aucune commune de rattachement devinée.
- [x] Édition 1990 (PR #414) : 21 étapes sur 22, 316 points placés sur 341 (303 sur 338 avant le tri 33.12 ; 1990/6,
  déjà transcrite dans le lot Lorraine, conservée ; 297 routables (279 avant le tri), les
  autres sont des côtes et lieux-dits « (entrée) » placés au centre de leur
  commune, exclus du calcul comme ailleurs). Non transcrite : l'étape 5
  (Avranches → Rouen), image publiée de 133 px — une partie des km se
  devine agrandie, pas assez pour une transcription sans doute. Non
  repris : les rues du prologue, le libellé du km 72 de 1990/16 (lu
  « Rebichériolet » sans certitude), Issy-les-Moulineaux (même km 123 que
  l'entrée dans Paris). Contrôlée à ±5 % avant PR : 16 étapes dans la
  tolérance, 5 hors, affichées comme telles — prologue (+11,5 % sur
  3,9 km), 1990/2 (+14,6 % : 7,5 km de profil entre Lencloître et
  Vendeuvre-du-Poitou, 10,3 km à vol d'oiseau jusqu'au point retenu, km
  du profil contradictoire laissé tel quel), 1990/15 (−6,2 %, boucle
  finale par la côte de Saint-Ferréol non placée), 1990/20 (+5,9 %),
  1990/21 (−34,8 %, circuit des Champs-Élysées). 1990/9 est à +5,0 %,
  à la limite. Erreurs de position trouvées par le contrôle :
  - Épinal (`stage_towns`, 8 occurrences 1954-1990) au centroïde IGN,
    2,6 km à l'est de la ville — 1990/7 de +13,3 % (première mesure, en
    partie routée en voiture ; +6,0 % en vélo, relecture) à −0,4 % ;
  - Besançon (`stage_towns`, 35 occurrences) au centroïde IGN, 2,3 km du
    centre — 1990/8 de −6,0 % à −4,3 % (trouvé en relecture adverse) ;
  - Bonneval et Les Vignes placés sur leur commune déléguée (« city_district »
    OSM) — 1990/11 de +7,6 % à +1,7 %, 1990/14 de +8,4 % à +0,6 % ;
  - Allemond au centroïde de sa commune, 4 km au nord du village (bloquait
    Le Bourg-d'Oisans) ;
  - « Lac de Vassivière » (`stage_towns`, 1985, 1990, 1995) entre 42 et
    46 km du lac — recalé sur Auphelle, nommée sur les profils de 1990 et
    1995 ; au centre du lac pour 1985, gardé `douteux` (lieu exact non
    sourcé).
  Arrivées en altitude sans position sourcée (Côte 2000, Causse Noir,
  Bordeaux-Lac) laissées non placées plutôt que mises à la position de la
  ville ; Le Bettex placé (Nominatim). Romans non placé : 12,5 km à vol
  d'oiseau de Saint-Lattier pour 9,5 km de profil. Remesure de 1996 (pour
  Besançon, 1996/5) : 1996/18 passe de +10,8 % à +17,7 % sans changement
  de donnée — BRouter de nouveau disponible y remplace 4 tronçons routés
  en voiture par un détour vélo. Relecture adverse : 14 étapes relues
  contre l'image sans erreur de km ; libellés restaurés
  (Saint-Gervais-Mont-Blanc, Huez-en-Oisans, Côte de Marigny-Brizai).
- [x] Édition 1989 (PR #416) : 21 étapes en ligne sur 21 + prologue (rues de
  Luxembourg seulement, gardé pour mémoire, non contrôlable), 321 points
  placés sur 350 (304 sur 345 avant le tri 33.12 ; le « 300 sur 345 »
  écrit ici à la fusion de #416 mêlait le compte d'avant relecture, 300
  sur 340, et celui d'après). Contrôlée à ±5 % avant PR : 15 étapes dans la
  tolérance (1989/5 à +5,0 %, à la limite), 6 hors, affichées comme
  telles — 1989/3 (−12,8 %, Ardennes et passages sur le circuit de Spa),
  1989/4 (−5,1 %), 1989/8 (−6,0 %), 1989/15 (−5,4 %, contre-la-montre de
  39 km), 1989/18 (−12,2 %, contre-la-montre), 1989/21 (−14,5 % ;
  arrivée sur l'ancre `stage_towns` de Paris, au Châtelet et non aux
  Champs-Élysées — story 33.8). Relecture adverse : Benque (1989/11), le
  village de Haute-Garonne, contredit les trois points suivants
  (Labastide-Clermont à 18 km pour 11,5 km de profil) qui s'enchaînent
  avec Plaisance-du-Touch — c'est Benque qui est retiré, l'étape passe de
  +9,3 % à +0,4 % ; points omis ajoutés (côtes de l'Air et de Régagnas ;
  cours la Reine, Concorde, haut des Champs-Élysées ; la côte des
  Rayettes, au même km que Martigues, reste en note) ; Helfent
  placé sur sa propre position (n'était qu'une copie de Bertrange via un
  `geocodeAs` deviné). Non repris, avec une note : Jonzac (pas de km),
  La Lustre et Prignac-et-Marcamps (deux libellés, un trait), Prémian et
  Montpellier (entrée) (km confondus avec les graduations). Erreurs
  de position trouvées :
  - « Luxembourg City » (`stage_towns`, 17 occurrences 1947-2002,
    `douteux`) au centre géographique du pays, 23 km au nord de la ville
    — recalé sur la ville (Nominatim boundary/city) ;
  - Arles (1989/13) au centre de sa commune, en Camargue, 7,6 km de la
    ville — 1989/13 de +10,9 % à −4,1 % (Fontvieille placée du coup) ;
  - Allemond fixé au village (même erreur qu'en 1990, bloquait Le
    Bourg-d'Oisans) ;
  - Bastogne sur son arrondissement — story 33.7.
  Arrivées sans position sourcée (Le Cambasque, Côte 2000, Bordeaux-Lac,
  site Hewlett-Packard de L'Isle-d'Abeau) non placées avec une note.
  Libellés de l'image gardés (Seyne-les-Alpes, Colombières, Malmédy,
  Côte-des-4-Routes) ; longueurs du profil reprises quand elles diffèrent
  de `stage_towns` (1989/11, 13, 16, 17, 20).
- [x] Édition 1988 (PR #418) : 22 étapes sur 23 (prologue Pornichet → La Baule,
  3,8 km, sans profil publié), 403 points placés sur 419 (387 avant le tri 33.12). Contrôlée à
  ±5 % avant PR : 18 étapes dans la tolérance, 4 hors, affichées comme
  telles — 1988/6 (+10,7 %, contre-la-montre par équipes : Villeneuve-
  d'Ascq → Croix, 7 km à vol d'oiseau pour 5 km de profil), 1988/18
  (+5,4 %), 1988/21 (−10,8 %, contre-la-montre, côte de Saint-Romain et
  deux lieux-dits hors du calcul), 1988/22 (+8,9 %, circuit des
  Champs-Élysées retiré de la mesure par `circuit_km` au pont de la
  Concorde ; Jouy-en-Josas → Versailles 3 km de profil pour 5,5 à vol
  d'oiseau). Mesure sensible au routeur : 1988/18 était à +4,8 % routée
  entièrement en voiture (repli OSRM), +5,4 % en vélo ; 6 tronçons voiture
  restent sur 1988 (affichés). Erreur trouvée dans `stage_towns` : « Puy
  de Dôme » (14 arrivées et 1 départ, 1952-2023) était le centre du
  département, 13,9 km au sud-est du sommet — recalé sur le volcan
  (Nominatim natural/volcano) ; 1988/19 de +6,4 % à −0,4 %. Relecture
  adverse : deux km lus sur la graduation au lieu du km du point (Le
  Landreau 16, La Varenne 31, 1988/2) ; Villagrains placé sur son hameau
  (le `geocodeAs` vers Cabanac-et-Villagrains était deviné et faux) ;
  graphies du profil rattachées à la commune IGN (Courgains, Mérigon,
  Cazeaux-de-Larboust, Saint-Marcelin-de-Cray, Lachapelle-sous-Chaux) ;
  quai André-Citroën placé (était le centroïde du 15e arrondissement) ;
  libellés de l'image restaurés (pont de la Concorde, esplanade des
  Quinconces au km 202). Saint-Nazaire (1988/1) non placé : centre-ville
  à 7,7 km de Montoir pour 4,5 km de profil. Libellés illisibles ou
  nommés sans km (Côte de Mamers, Saint-Amand-les-Eaux, Taninges,
  Saint-Yorre, Col de Menté-Mourtis, Payolle…) non repris, notés.
- [x] 33.9 Corrections manuelles de `stage_towns.json` non protégées :
  `scripts/build-stage-towns.js` régénère tout le fichier, et les
  recalages faits à la main (Puy de Dôme, Luxembourg City, Épinal,
  Besançon, Lac de Vassivière, Eurotunnel…) disparaîtraient à la
  prochaine régénération (relecture adverse 1988, lecture de code, non
  rejoué). Fait : `pipeline/data/stage_towns_overrides.json` (9 libellés,
  7 occurrences « édition/étape/côté » pour les lieux qui changent selon
  l'édition — Lac de Vassivière, Eurotunnel 1994/3), chaque entrée avec
  sa source ; le générateur les réapplique après la régénération et après
  `--verify-only` (89 positions). Tests : une position fausse redonnée par
  le géocodeur est corrigée, l'occurrence prime sur le libellé (la
  mutation inverse fait échouer le test), et `stage_towns.json` porte
  déjà chaque position vérifiée (aucune ne bouge en les réappliquant).
  Relecture adverse : la confiance « ok » par défaut n'était pas testée
  (Luxembourg City revenait « douteux », exclu de la recherche) ; un
  fichier d'overrides absent ou mal formé donnait une régénération sans
  corrections, en silence — erreur désormais ; une entrée sans lat/lon
  effaçait la position — refusée ; « Val-d'Isère » (graphie à tiret)
  ajouté (89 positions). L'écriture passe par une seule fonction,
  `writeStageTowns`, qui réapplique les positions (testé, et un test
  vérifie qu'il n'y a qu'une écriture dans le générateur). Limite : le
  générateur lui-même n'a pas été relancé (10-15 min de réseau). Doute
  noté, non tranché : 1959/15 (contre-la-montre de 12 km libellé « Puy
  de Dôme → Puy de Dôme ») a son départ au sommet — vraisemblablement
  Clermont-Ferrand ou Chamalières, à confirmer par une source.
- [x] 33.10 Bourg plutôt que centroïde dans `stage_towns.json` : les
  villes-étapes françaises (`commune-ign`) étaient au centre géographique
  de leur commune — Épinal, Besançon, Avignon, Dijon trouvées une à une
  par le contrôle ±5 %. Balayage : 564 positions distinctes (3 805
  occurrences), 258 à 1 km ou plus de leur bourg OSM, 25 à 3 km ou plus
  (Bagnères-de-Bigorre 7,7, Isola 7,7 — le centroïde tombait vers Isola
  2000 —, Saint-Raphaël 6,8, Hyères 5,9, Limoges 4,1, Avignon 3,7, Pau
  3,1 sur 135 étapes…). Le générateur recale désormais chaque commune IGN
  sur le point OSM de localité du même nom le plus proche, à moins de
  8 km (`snapCommuneAnchors`, même règle que `snapToTown` des itinéraires :
  jamais une « municipality » — celle d'Avignon est à 11 km —, un
  quartier ni une entité administrative ; test, deux mutations
  détectées), appliqué une fois aux données (cache Nominatim). Les 25
  plus grands recalages vérifiés un à un ; Gavarnie-Gèdre (arrivée 2026/6,
  commune nouvelle, point OSM entre Gèdre et Gavarnie) marquée `douteux`
  par une position vérifiée (33.9), le lieu exact de l'arrivée n'étant
  pas sourcé. Les 49 arrivées d'itinéraire posées sur ces ancres suivent ;
  relecture adverse : 82 autres points d'itinéraire (villes au même nom,
  à moins de 300 m de l'ancien centroïde, géocodées avant 33.3) restaient
  sur l'ancienne position — recalés aussi. Isola (départ de 1993/12) passe
  au village, comme l'avait déjà tranché la relecture de l'édition 1993
  d'après le profil (km 0 au village) ; l'arrivée de 1993/11 reste à Isola
  2000. Test renforcé (plus proche de deux bourgs, hameau, classe OSM,
  position non IGN intacte : quatre mutations détectées). Remesure :
  144 étapes dans la tolérance (145 avant) ; rentrent 1979/13, 1989/8,
  1992/14 ; sortent 1989/5 (+5,4 %), 1989/13 (−6,2 %, Marseille recalée
  sur la ville), 1992/15 (+5,7 %), 1993/1 (−5,9 %) — écarts affichés,
  pas ajustés. 25 tronçons routés en voiture (13 avant) : BRouter refusait
  par moments pendant la remesure.
- [x] Édition 1987 (PR #421) : 25 étapes sur 26 (prologue de Berlin-Ouest sans
  profil publié), 502 points placés sur 578. Les deux contre-la-montre
  dans Berlin-Ouest n'ont que des rues et quartiers (1987/1 non
  contrôlable, 1987/2 −33,1 % sur deux tronçons). Contrôlée à ±5 % avant
  PR, entièrement en vélo (BRouter, aucun tronçon voiture) : 14 étapes
  dans la tolérance, 10 hors, affichées comme telles — 1987/3 (−9,0 %,
  passages dans Karlsruhe et Stuttgart), 1987/12 (+13,7 %, vallée de la
  Dordogne), 1987/21 (+8,4 %, Moûtiers → Aime 17 km routés pour 14),
  1987/24 (−15,6 %, contre-la-montre autour de Dijon, Sainte-Foy non
  placé), 1987/5, 8, 11, 15, 23 entre 5,1 et 6,1 %. Circuits retirés de
  la mesure (`circuit_km`) : Bordeaux (1987/12) et Champs-Élysées
  (1987/25, arrivée sur l'avenue, entrée à la Concorde), imprimés sur le
  profil ; Pforzheim (1987/4, de −10,4 % à −1,6 %) — le profil n'imprime
  pas de circuit, boucle ou traversée de la ville non tranchée.
  Longueur du profil retenue quand elle diffère de `stage_towns` :
  1987/11 Poitiers → Chaumeil 255 km (imprimé au bout de l'axe) contre
  206 km sur Wikipédia anglais, incompatible avec les 234 km routés sur
  98 % de l'étape. Relecture adverse : une trentaine de km décalés d'un
  cran (rangée de la graduation prise pour celle du point) dans 1987/1,
  3, 6, 7, 10, 12, 13 — corrigés ; le contrôle ±5 % ne les voyait pas
  (il compare le total, pas chaque tronçon) : par exemple Baires → Saint-
  Julien-les-Villas 12,5 km au profil transcrit pour 3,9 km routés. Col
  du Kreuzweg était au km 60, une graduation (même erreur qu'en 1988) ;
  Le Champ du Feu sans km imprimé, non placé. Iseste est Izeste (était
  rattaché à tort à Louvie-Juzon, 5,9 km) ; Champigny rattaché à
  Souzay-Champigny (Champigny-le-Sec est un homonyme de la Vienne) ;
  Saint-Gervais et Parigny placés sur leur village ; Magny-Fouchard et
  La Villeneuve-au-Chêne placés après correction des km ; libellés de
  l'image restaurés (Geneston, Côte de Ebersteinburg, Côte de la
  Féchalière).
- [x] 33.11 Contrôle par tronçon : `check-itineraries` comparait la
  distance routée totale au profil, si bien qu'un km faux au milieu
  d'une étape ne changeait rien (relecture 1987 : une trentaine de km
  décalés invisibles). Fait : `isSuspectLeg` signale un tronçon dont le
  km du profil est plus court que la ligne droite (+1 km de marge,
  centres de commune) ou dont la route s'écarte du profil d'au moins
  3 km et d'un facteur 1,4 ou 0,7 ; `--legs` les liste pour toutes les
  étapes, plus seulement celles hors tolérance, et `route_check` publie
  leur nombre (`suspect_legs`). Tests : cas réels de 1987, compensation
  entre deux tronçons faux d'une étape dans la tolérance, bornes de
  chaque seuil (3 km, ×1,4, ×0,7, marge de 1 km) — chaque mutation de
  seuil fait échouer un test. Limite mesurée en relecture (simulation
  sur les 225 étapes) : un km décalé de 1 km n'est jamais vu, de 2 km
  une fois sur cinq, de 3 km sept fois sur dix, de 5 km presque
  toujours ; la règle de la ligne droite produit aussi du bruit sur les
  tronçons courts (centres de commune). Premier passage sur les 222
  étapes mesurées : 188 tronçons suspects sur 112 étapes (1987 : 34, 1988 :
  23, 1995 : 21, 1992 : 20…) — à trier contre l'image (33.12) ; la
  liste est la sortie de `check-itineraries --legs`. Remesure
  simultanée : 159 étapes dans la tolérance (158 avant : 1993/6 passe
  de +5,1 % à +5,0 %, un tronçon voiture devenu vélo — verdict à la
  frontière), 1 tronçon voiture (25 avant).
- [x] 33.12 (PR #433 à #438) Tri des 188 tronçons suspects (33.11), édition par édition,
  contre l'image agrandie : km décalé d'un cran, graduation lue pour le
  point, homonyme, centre de commune loin du passage — ou profil
  réellement contradictoire, laissé tel quel avec une note. Protocole de
  transcription : `--legs` avant chaque PR d'édition, tout tronçon
  suspect justifié.
  - 1986 trié, sur un passage BRouter (un tronçon routé en voiture,
    la montée du Puy de Dôme, refusée par BRouter comme en 1988).
    Profils relus nom par nom (règle 18) : 14 noms omis ajoutés —
    Argenlieu et Hamel (1986/3), Gavray, Côte de Mesnil et Le Repas
    (1986/7), Notre-Dame-des-Langueurs (1986/8), Montgaillard (1986/14),
    Espondeilhan et Neffiès (1986/15), Les Granges (1986/16), Côte de
    Notre-Dame (1986/19), Saint-Chamond (2e passage) et Saint-Étienne
    (entrée) (1986/20), Côte de Chaynat (1986/21) ; les noms sans km
    imprimé sont notés à l'étape (règle 4). Placés (règle 21, recherche
    bornée, altitudes au MNT) : 25 points jusqu'ici non placés, dont
    Rebirechioulet,
    Pont-Sarrazin (arrêts de bus), la Croix de Chaubouret, Caumont-
    l'Éventé (village de la commune nouvelle), Nadaillat, Laschamps, La
    Font de l'Arbre, Chaynat et la Côte de Rochetaillée. Positions
    (règle 17) : Bressuire et La Condamine à leur mairie, leurs allers-
    retours disparaissent. Non placé : Châteauneuf-de-Chabre, jusqu'ici
    rattaché (le village, 544 m au MNT pour 650, règle 14). Refusés,
    notés : Forges (tronçon suspect créé), Pic Saint-Loup (sommet hors
    route).
    Relecture adverse — erreurs corrigées : 7 noms imprimés oubliés de
    plus (Surat, Courcelles, Intville-la-Guétard, Milly, Côte de Vidame,
    Côte de Bosc-Hyons « Nosc-Hyons », Belle), deux séries décalées d'un
    cran (règle 3) — Châtenay-Malabry imprimé deux fois en 1986/1 (la
    Porte-Trivaux n'a pas de km), La Fresquière sans km en 1986/17, ce
    qui faisait refuser Les Thuiles à tort ; refus mal mesurés
    (Argenlieu, Les Granges, Montgaillard, qui est Montgaillard-sur-Save) ;
    Beaulieu-sur-Loire et Saint-Auban à leur mairie (règle 17) ; notes
    « non trouvé » fausses — Fontchristianne, Pierrepin, Col d'Haltza,
    Monument Pershing, Mont-Valérien, Chauffour, Bourg placés, Col du
    Mortier refusé pour son altitude (règle 14) ; six côtes rattachées
    dont le point stocké est à l'altitude du sommet, placées (règle 14 :
    mesurer au point stocké — Guerbigny, Avranches, La Gaubretière,
    Pouzauges, Saint-Léger-des-Vignes, Châteaufort) ; noms sans km
    notés aux étapes 12, 13, 15, 16, 18.
    Bilan : 20 étapes sur 23 dans la tolérance (21
    avant) : 1986/20 sort à +13,7 % une fois la Côte de Rochetaillée
    placée (le tronçon final, court-circuité, compensait le reste —
    noté) ; 1986/1, 1986/2 et 1986/20 ont une note d'étape. 22 tronçons
    suspects (24 avant), notés avec leur contre-test voiture ; 4
    allers-retours sûrs (6 avant ; Clamart, incertain, devenu sûr une
    fois Châtenay corrigé) et aucun incertain (1 avant), notés.
  - 1988 trié, sur un passage BRouter (un seul tronçon routé en
    voiture, Col de la Moréno → Puy de Dôme : BRouter refuse la route du
    sommet, HTTP 400, à chaque passage). Profils relus nom par nom
    (règle 18) : aucun nom omis hors ceux déjà notés. Placés (règle 21,
    recherche bornée, altitudes au MNT) : Pont de Saint-Nazaire,
    Marœuil (« Mareuil » imprimé), Klingenthal, Pont d’Arbon
    et La Léchère (connus par leur arrêt ou leur gare), Longchamp, Le
    Rivier, Bouilly, La Chaise, Chatâin-Besson, La Grolle, Melin,
    Petit-Auxey (« Auxey-le-Petit »), le boulevard du 14-Juillet à
    Évreux et l'esplanade des Quinconces (adresses imprimées) ; côtes
    au centre d'un village proche de l'altitude du sommet (Barbonval
    à 30 m sous lui) : Barbonval,
    Châtillon-sur-Cluses, Beaubery, Cerny-en-Laonnois, Châteaufort.
    Positions (règle 17) : La Cluse sur son hameau, Cazaux-Layrisse
    sur le Pont de Cazaux et Cazaux-Larboust sur son village — leurs
    trois allers-retours disparaissent (1988/15 sans tronçon suspect) ;
    Villeneuve-d'Ascq et Versailles à leur hôtel de ville. Refusés,
    notés : Le Struthof (730 m au MNT pour 1 030), Territet (km
    contradictoire avec Vevey). Relecture adverse : mes notes « centre
    au pied » mesuraient le centroïde administratif, pas le point
    stocké — Saint-Romain placée à son église (1988/21 de −10,4 % à
    +5,8 %), Chavigny et Montesquieu-Volvestre placées ; seules
    Bouttencourt et Peyrat-le-Château sont vraiment au pied, les autres
    restent rattachées parce que placées elles allongent l'étape (noté).
    Notes « introuvable » fausses : Sainte-Quitterie (sanctuaire), La
    Main (hameau), Les Agets (arrêt de bus, pas l'homonyme de Bazougers)
    et Souligné-Flacé placés ; Pavé des Gardes connu par son arrêt mais
    sommet non démontré. Noms imprimés sans km notés : Santenay (pont),
    La Broque et Rothau, Souvenir Henri-Desgrange. Circuits finaux (règle 19) : Le Mans (11,5 km) et
    Bordeaux (8 km). Bilan : 18 étapes sur 22 dans la tolérance (18
    avant) ; les 4 hors tolérance (1988/6, 18, 21, 22) ont une note
    d'étape. 19 tronçons suspects (22 avant), 3 allers-retours sûrs (6
    avant) et aucun incertain, notés.
  - 1989 trié, sur un passage BRouter. Profils relus nom par nom
    (règle 18) : Prignac-et-Marcamps (1989/7, jusqu'ici « non repris »),
    Sortie Orcières et Les Veyers (1989/15), Souvenir Henri-Desgrange
    (1989/17) et l'entrée du circuit de L'Isle-d'Abeau (1989/20)
    ajoutés. Placés (règle 21, recherche bornée, altitudes au MNT) :
    13 points jusqu'ici non placés et 4 noms ajoutés, dont Regné, La Barre, Taizé, Étables, Le
    Grand-Breuil, Saint-Marcellin et La Brévière ; côtes à leur sommet
    connu — Laffrey à sa mairie (917 m au MNT pour 875 ; 1989/18 de
    −12,2 % à −1,3 %), Simacourbe, Le Rove, Saint-Nizier, la citadelle
    de Namur. Positions (règle 17) : Tandel sur son village (son
    aller-retour disparaît), Aniane et Lunel à leur mairie (leurs
    tronçons suspects disparaissent). Retirées : Côte de l'Auvestre,
    placée au-delà de Puimoisson (aller-retour de 2,5 km, règle 9),
    Côte de Fontenaille (village plus haut que le sommet imprimé).
    Refus notés : Aurensan et Châteauredon (village au pied).
    Relecture adverse — refus mal fondés, corrigés : Saint-Savin placée
    (pas d'aller-retour au centre du village), Bray et Berdorf placés
    avec leur tronçon suspect noté (règle 11 : un km contradictoire se
    note, il ne retire pas un lieu qui existe) ; notes « introuvable »
    fausses — Cazeaux-de-Larboust, Mompach, Notre-Dame du Peyrou, Les
    Quatres Routes (variantes d'orthographe), La Fresquière et
    Basse-Plaine (connues par leur arrêt de bus) placés ; arrivée de
    Blagnac placée avenue des Pins, adresse imprimée (son tronçon
    suspect disparaît) ; Côte de Régagnas retirée du pic (688 m au MNT
    pour 420) ; La Lustre remise dans la note d'étape. Le circuit de
    1989/21 revient sur 33.8, qui l'avait traité « sans circuit ». Circuits finaux (règle 19) :
    Luxembourg, Bordeaux, Pau, Marseille, Gap, L'Isle-d'Abeau, et
    l'aller-retour final sur les Champs-Élysées du contre-la-montre
    (1989/21). Contre-test voiture (règle 20) sur les tronçons
    suspects restants : OSRM donne à 1 km près la distance de BRouter,
    loin du profil — pas le routeur, cause non établie, noté. Bilan : 20 étapes sur 21 contrôlables dans la
    tolérance (15 avant) ; 1989/21 (−6,8 %) a une note d'étape. 11
    tronçons suspects (15 avant), aucun aller-retour sûr (2 avant) et
    1 incertain (2 avant), tous notés ; aucun tronçon routé en voiture.
  - 1990 trié, sur un passage BRouter. Profils relus nom par nom
    (règle 18) : Côte de la Flye et Vittel (entrée) (1990/6), Hauts
    des Champs-Élysées (1990/21) ajoutés, non placés. Relecture adverse : la Flye existe sous « La Flie »
    (Liverdun) mais sans sommet identifié, notes de Romans et de
    Mondeville (non placés, pas rattachés) et du prologue (6,3 km)
    corrigées, Ornans et Xertigny notés incompatibles avec le profil. Placés (règle 21,
    recherche bornée, altitudes contrôlées au MNT) : La Poirière,
    Parigny, Clairefontaine, Le Planet, Croix de Chaubouret, Côtes de
    Montbonnet, de la Vachellerie, des Gardilles et de Choizal,
    Tiergues, Moulin-Neuf, Saint-Sauveur, Notre-Dame-de-Piétat,
    Montflix (« Montfix » imprimé), Porchefontaine ; à leur adresse
    imprimée : pont Aristide-Briand (Nantes) et esplanade des
    Quinconces. Positions : Arrens sur son hameau (commune nouvelle
    Arrens-Marsous, son aller-retour disparaît), Bressuire-Saint-
    Porchaire sur Saint-Porchaire (1,9 km). Refusés, notés : Le
    Plessis-Hudelor (nom différent, 38 m au MNT pour 105), Romans à sa
    mairie (Saint-Lattier → Romans, 12,7 km à vol d'oiseau pour 9,5).
    Circuits finaux (règle 19) : Nantes (pont, 9 km avant l'arrivée),
    Besançon, Bordeaux, et la boucle Revel → Saint-Ferréol → Revel
    (1990/15 de −7,4 % à −2,5 %). Contre-test voiture (règle 20) :
    Écharcon → Mennecy, 2,9 km en vélo, 7,7 en voiture pour 8 — limite
    du routeur ; les autres tronçons suspects sont aussi longs en
    voiture. Bilan : 17 étapes sur 21 dans la tolérance (16 avant) ;
    les 4 hors tolérance (prologue, 1990/2, 1990/20, 1990/21) ont une
    note d'étape. 4 tronçons suspects (7 avant), 1 aller-retour sûr
    (Chasseneuil-du-Poitou, déjà à sa mairie, noté) et 1 incertain (2
    et 1 avant), tous notés ; aucun tronçon routé en voiture.
  - 1991 trié, sur un passage BRouter. Lieux-dits rattachés ou non
    placés que Nominatim connaît (règle 21) : Côte de Bellevue-Limonest,
    Genas-Azieu, Pont-de-Tancarville, Côte de Poulgrellec, Col de
    Soudet, Senegüé, Artouste, Pont de Chabestan, Livet, Col de la Joux
    Plane, Côte de Montflix, La Croix de Médavy,
    Liquisses Basses ; une recherche **bornée autour des deux voisins** en a
    trouvé onze de plus, que la recherche globale noyait sous les
    homonymes (Côte des Maris, Le Calvaire, La Mouline, Côte de
    Bessède, Moulin Neuf, Côte de Lavaur, Blanzy, Col de Saint-Jean-de-
    Sixt, Don, L'Étoile, Chevigny), et trois sous une variante
    d'orthographe (La Pallud → Palud d'Ornon, Pongivart → Pontgivart,
    Vaudrenant → Vaudrenand) ; altitudes contrôlées au MNT (règle 14).
    Côte de la Mure placée à la mairie de La Mure : rattachée, le
    tracé contournait la ville (aller-retour incertain de 5,7 km à
    Roizon). Refusés, notés : Côte de Giriat et Chindrieux (tronçon
    suspect), Val Louron (aller-retour à Armanteule, même à son
    église). Noms imprimés omis : Paris (entrée) et, en relecture,
    Hauts des Champs-Élysées (1991/22). Relecture adverse : Quet-en-
    Beaumont à sa mairie (757 m au MNT au centre pour 880 imprimés) —
    l'aller-retour que j'attribuais à la Côte des Égats venait de lui,
    les Égats sont placés ; Chevigny placé (son refus visait « Dijon
    (entrée) », retiré par le circuit) ; Côte de Lavey placée (connue
    par son seul arrêt de bus, mais 704 m pour 700 et 9 km routés pour
    9) ; Côte de Hautecourt remise rattachée (le village est le pied,
    354 m pour 450) ; 1991/21 : en voiture, −4,2 % — le routeur vélo
    fait la moitié de l'écart. Circuits finaux déclarés (règle 19) là où
    6 km ou plus séparent l’entrée de l’arrivée : Lyon, Dijon, Reims, Le
    Havre (Fontaine-la-Mallet → Le Havre : 7,8 km routés pour 17,5),
    Rennes, Alès, Gap. Contre-test voiture (règle 20) sur les quatre
    tronçons suspects plus longs que le profil : OSRM l'est aussi — pas
    le routeur, cause non établie. Bilan : 20 étapes sur 22 dans la
    tolérance (20 avant) ; 1991/1 (−21,9 %) et 1991/21 (−8,4 %) ont une
    note d'étape. 9 tronçons suspects (10 avant), aucun aller-retour sûr
    et 1 incertain (6 avant), tous notés ; aucun tronçon routé en
    voiture.
  - 1996 trié, premier passage avec les règles 18 et 21 appliquées
    d'emblée. Noms imprimés mais omis : Lécluse, Ferriera, Vernetto,
    Nazareth, Valence (entrée) et Paris (entrée) (non placées), Saint-
    Émilion (1er passage) ; la relecture adverse en a trouvé un de plus
    (Montée de Val d'Isère, 1996/8). Lieux placés à leur adresse : quai
    Louis XVIII, Versailles-Porchefontaine. Lieux-dits routés (règle
    21) : Nesles, Albens, Les Arcs, La Thuile, Lac Chambon, Veillac, Puy
    Pinçon, Hautacam, Col de Soudet, Alto de Ibañeta, Puerto Otxondo ;
    relecture — la règle n'avait pas été appliquée aux côtes au lieu
    connu : Saint-Anastaise, Mont de l'Enclus, Argenlieu, Fiolaz et
    Senoy routés, et deux cols écartés à tort comme homonymes : Col du
    Rousset (Drôme) et Col de la Chau placés. Positions : Livry
    (Livry-Louvercy), Besse (mairie, 1 124 m au MNT pour 1 040),
    Bellegarde (centre de Valserhône, 510 m pour 360) ; Alto de Garralda
    retiré (1 292 m au MNT pour 970, col non localisé). Lac de Madine
    laissé rattaché. Limite du routeur (règle 20) : Ibañeta → Saint-
    Jean-Pied-de-Port, 41 km en vélo, 25,9 en voiture pour 25,5 au
    profil (1996/18 à +8,3 %) ; Aurizberri → Erro, 15,1 en vélo, 11,1 en
    voiture. Bilan : 15 étapes sur 19 dans la tolérance (14 avant) ;
    1996/13 de −5,7 % à +0,1 %, 1996/20 de −15,1 % à −5,5 % ; 1996/14 à
    −5,0 %, à la limite (noté). Les 4 hors tolérance ont une note
    d'étape. 15 tronçons suspects, 1 aller-retour sûr (artefact du
    détour BRouter) et aucun incertain, tous notés ; aucun tronçon routé
    en voiture.
  - 1995 trié, sur un passage BRouter. Lieux-dits rattachés à leur
    commune, donc non routés, que Nominatim place (règle 21) : Pont de
    Normandie, Radôme de Pleumeur-Bodou, Trestel, Les Ponts-Neufs, Col
    de Soudet, Côte d'Issarbe au premier passage ; en relecture
    adverse, la règle n'avait été appliquée qu'aux cas repérés —
    Trigavou, Notre-Dame-du-Guildo, Sables-d'Or, Binic, L'Hermitage-
    Lorge, Plœuc-sur-Lié, Livarot (commune nouvelle, 5,7 km), La
    Plagne, Côte de la Forteresse, Vichez, Auphelle placés à leur tour ;
    Cap Fréhel, la Côte de la Reid, Cazaux-Layrisse et Luchon restent
    rattachés ou non placés (placés, ils créent un aller-retour —
    noté). Positions (relecture) : Reninge (centre de la commune Lo-
    Reninge), Vierset-Barse (262 m au MNT pour 140), Loudenvielle à sa
    mairie — son « aller-retour » disparaît. Noms imprimés : Montflix
    (mal orthographié, non placé), rond-point Terwagne, et en relecture
    Le Gué-Ory, Le Gontard, Rudeau, Les Trois-Cerisiers, Dunkerque
    (entrée) et Pau (entrée) — deux circuits finaux déclarés (règle
    19), Dourgne placé à 219,5 (« 119,5 » imprimé, faute évidente).
    Bilan : 12 étapes sur 20 dans la tolérance (11 avant) ; 1995/16 de
    −23,2 % à −0,8 %, 1995/20 de −33,4 % à −19,8 %, 1995/2 de −5,4 % à
    −3,8 % ; 1995/4 (+15,5 % → +5,3 %, détour du routeur vélo) et 1995/5
    (+0,3 % → +5,2 %, le circuit de Dunkerque compensait Valines →
    Abbeville) sortent de la tolérance. Les 8 hors tolérance ont une
    note d'étape. 16 tronçons suspects, aucun aller-retour sûr et 3
    incertains, tous notés ; aucun tronçon routé en voiture.
  - 1993 trié, sur un passage BRouter. Noms imprimés mais omis,
    ajoutés : Roussillon et Le Chaudan (1993/12), Mont-Rouault
    (1993/4), « Bordeaux - entrée » (1993/18, non placée — le circuit
    final de Bordeaux sort de la mesure, `circuit_km` 184,5), Côte des
    Glaciers et Côte de Perrier (1993/12, non placées). Positions :
    Lamballe au centre de la commune nouvelle Lamballe-Armor (2,6 km,
    règle 15) ; Pluvigner, Saint-Étienne-de-Cuines, La Condamine-
    Châtelard et Commensacq à leur mairie, leurs allers-retours
    disparaissent (règle 17). Relecture adverse — règles 17 et 20 non
    appliquées aux tronçons suspects hors aller-retour : Tourrettes-sur-
    Loup à sa mairie (2,4 km, le tronçon suspect disparaît), Saint-
    Martin-du-Var à sa mairie (233 m au MNT pour 115 imprimés, règle
    14), Le Château-d'Olonne à sa mairie annexe (il était au centre de
    la commune nouvelle Les Sables-d'Olonne, sur l'arrivée) ; Pontorson
    → Précey : 15,8 km en vélo, 12,8 en voiture pour 12 au profil —
    détour du routeur ; trois notes qui posaient une hypothèse comme un
    fait, reformulées. Limite du routeur : BRouter (vélo) fait 44 km
    entre Roussillon et Le Chaudan, 13,5 en voiture pour 14 au profil.
    Bilan : 14 étapes sur 20 dans la tolérance (15 avant : 1993/18 sort,
    +7,0 %, une fois le circuit de Bordeaux retiré — l'ancien écart le
    compensait) ; les 6 hors tolérance ont une note d'étape. 14
    tronçons suspects, 1 aller-retour sûr et 1 incertain, tous notés ;
    aucun tronçon routé en voiture.
  - 1994 trié, sur un passage BRouter. Noms imprimés mais omis à la
    transcription (règle 18) : 14 trouvés au premier passage (Hennuin,
    Lostebarne, Côte de Farlington Avenue, Newfound, Burmah, Portsmouth
    (entrée), Côte de Brighton Elmgrove ×2, Sprint du mémorial,
    Lamonzie-Montastruc « près », carrefour D.21/N.21, Bergerac
    (entrée), Montpellier (entrée), Essertet), 11 de plus en relecture
    adverse sur les étapes que je n'avais pas relues (Ferques « près »,
    Colincthun, Blackhouse Hill, White Hill, Côte de l'embranchement,
    Les Allas « près », Aulery, Belmont, Aventignan, Saint-Gérard,
    Malbuisson) et l'arrivée du Lac Saint-Point, absente de
    l'itinéraire ; ceux dont le lieu n'est pas sourcé restent non
    placés. Circuits finaux (règle 19) : Brighton et Portsmouth ;
    Montpellier non déclaré (Castelnau suit l'entrée — déclaré, il
    réduisait la mesure à la moitié de l'étape). Positions : Faverges et
    Atur (communes nouvelles, règle 15), La Léchère (1 315 m au MNT pour
    380 imprimés) et le Mont Ventoux (sur une piste, 1 653 m pour 1 909 ;
    son « aller-retour » disparaît) — ces deux derniers trouvés en
    relecture. Notes qui attribuaient l'écart à une côte non routée,
    démenties par une mesure, corrigées (Boulogne, 1994/10, Winchester,
    Crowborough). Bilan : 12 étapes sur 20 dans la tolérance (10 avant) ;
    1994/4 de −8,0 % à −1,9 %, 1994/5 de −7,4 % à −2,2 % ; 1994/20 de
    −14,4 % à −12,5 % une fois l'arrivée ajoutée. Les 8 hors tolérance,
    toutes trop courtes, ont une note d'étape. 15 tronçons suspects, 0
    aller-retour sûr et 3 incertains, tous notés ; aucun tronçon routé
    en voiture.
  - 1987 repris (33.12, règles 14 et 21 appliquées après coup, le premier
    tri de 1987 les précédait ; la règle 18, nom par nom, ne l'est pas
    encore pour 1987/1, 1987/2 (Berlin : une dizaine de places et
    quartiers imprimés omis), 1987/3 (Theodor Heuss Strasse) et 1987/20
    (Hewlett-Packard) — repris en 33.20). Placés en deux passes (recherche
    bornée, variantes d'orthographe, mairies, altitudes au MNT contrôlées
    à l'altitude imprimée) :
    - premier passage : 36 lieux-dits, villages, cols et côtes, dont les
      côtes allemandes de 1987/3 à 1987/5, Laffrey à sa mairie, le Col
      d'Haltza, Sainte-Colombe et Les Bruns (Ventoux), Sainte-Foy et
      Val-Suzon (Bas), quatre côtes de 1987/15 ;
    - relecture adverse : 22 de plus. Mairies au lieu du centroïde
      (règle 17) : Messigny-et-Vantoux (1987/24 de +11,6 % à +5,7 %), Les
      Essards (1987/23 de +5,1 % à +4,0 %), Birkenfeld et Confolens,
      refusés à tort au centroïde. Variantes d'orthographe ou arrêt de
      bus pour 13 points notés « non trouvé » à tort (Hertmannsweiler —
      1987/3 de −5,4 % à −5,0 % —, La Pénarie, Maruéjols-lès-Gardon, La
      Réglisserie, Sagournat — l'image imprime « SAGOURNAT » —, Croix de
      Villeroy, Les Agets, Col du Ranfolly, Pavillon de Rolland,
      Saint-Sauveur, Geneton, Palais de l'Europe, Nemours). Cinq côtes
      dont le point stocké est déjà à l'altitude imprimée (Sexfontaines,
      Marigny, Dourdan, Châteaufort, Brié ; règle 14).
    Nemours : km imprimé 115, colonne du profil à ~121,5, coquille
    vraisemblable, km retenu d'après la colonne (noté). Km relus à l'image :
    Plaisance-du-Touch 130 (129 avant ; rend le tronçon vers Colomiers
    suspect, noté), La Chapelle-en-Vercors 150 (149,5). Refus notés, lieu
    trouvé : Col de la Serreyrède (aller-retour créé), Strasbourg au km 105
    (deux tronçons suspects au centre). Cinq notes périmées réécrites
    (Schöllbronn, Stuttgart, Haueneberstein, Gavet, Darois), une note mal
    attribuée retirée (Ahuy sur le Dijon de départ). Tous les points non
    routés ont une note.
    Bilan : 19 étapes contrôlables sur 24 dans la tolérance (13 avant la
    reprise) ; 19 tronçons suspects (22 avant), dont 8 portent leur
    contre-test voiture dans la note ; 4 allers-retours sûrs et 2
    incertains, notés ; aucun tronçon routé en voiture.
  - 1987 trié (32 tronçons suspects stockés avant le tri, 10
    allers-retours sûrs au premier passage 33.14) : 10 erreurs de
    position corrigées — Troo (2 km), Asasp-Arros (hameau d'Arros),
    Saint-Pierre-d'Entremont (3,6 km), Villard-Bonnot (Lancey, libellé du
    profil), Grange-l'Évêque (homonyme), La Giettaz (2,5 km), Beynac
    (2,5 km), Salignac (centre de la commune fusionnée, 3,8 km ; 1987/12
    de +13,7 % à +8,1 %), Aime (limite historique, 2,3 km), Col de
    Soudet placé (panneau OSM ; l'aller-retour incertain de 11 km depuis
    Sainte-Engrâce disparaît, 1987/13 à −0,3 %). Retirés, avec une
    note : le passage dans Karlsruhe (centre-ville incompatible avec le
    profil) ; relecture adverse : « Chaumeil (village) », que le profil
    met à 530 m quand le bourg est vers 630 m (MNT) — lieu non
    identifié ; Soligny-les-Étangs, dont le « 50 » est vraisemblablement
    une graduation (règle 2). Les autres tronçons sont relus sur
    l'agrandissement et justifiés par une note : profil contradictoire
    (Contrexéville, étape 12), boucles et points non routés (Berlin,
    Stuttgart, Gavet, Darois), traversées de bourg, arrivée de Millau en
    haut d'une montée non sourcée. Remesure : 13 étapes dans la
    tolérance (12 avant) ; 1987/20 de −5,2 % à −5,6 % — les tronçons
    corrigés collent au profil (Saint-Christophe → Saint-Pierre-
    d'Entremont : 9,9 km routés pour 10, 14,9 avant) ; 1987/3 de −9,0 %
    à −11,5 % (Karlsruhe retiré). Restent 22 tronçons suspects, 4
    allers-retours sûrs et 4 incertains, tous notés ; 13 tronçons routés
    en voiture (BRouter par intermittence : deux passages ne donnent pas
    toujours le même aller-retour, Beynac/La Roque-Gageac n'apparaît
    qu'en voiture).
  - 1992 trié, sur un passage BRouter (le premier passage 33.14, routé
    presque entièrement en voiture faute de BRouter, donnait 10 étapes
    hors tolérance et 15 allers-retours). Noms imprimés sur le profil
    mais omis à la transcription, ajoutés : Mornex (1992/12), Montigaud
    et Frappe (1992/4 — son tronçon suspect disparaît ; Libourne (entrée)
    ajoutée non placée), Saint-Sébastien (entrée) et Côte de Point B.
    (non placées, lieu non sourcé). Arrivées imprimées : « Boulevard du
    Centenaire » à Bruxelles (Heysel ; Wemmel → arrivée n'est plus
    suspect) et « avenue de la Zurriola » à San Sebastián. Positions :
    Labrit, Langerwehe, Felletin et Varize au centre de leur commune,
    à l'écart de la route — placés à leur mairie, leur aller-retour
    disparaît (relecture adverse : la première version les notait
    « traversée de bourg », fausse cause) ; Bourg-Argental (648 m au MNT
    pour 510 imprimés) à sa mairie. Le Salève retiré (crête entière,
    point en bout de route) : sa montée n'est plus mesurée, noté.
    Restent justifiés par une note : traversées réelles (Zumaia, La
    Garde, Roubaix), Col du Wettstein bien placé mais le routeur repart
    par la route des Crêtes, côtes rattachées à leur village ou non
    placées (Échallon, Hallembaye, boucle du Limbourg, Waldesch,
    Reinthal, Georgat — les 5 allers-retours incertains), centres de
    ville loin du passage (Bègles, Villeneuve-d'Ascq, Grenoble). Bilan :
    16 étapes sur 20 dans la tolérance (16 avant) — 1992/8 passe hors
    tolérance (−5,3 %) une fois Langerwehe replacé, 1992/12 y entre
    (+2,0 %) ; les 4 hors tolérance ont une note d'étape. 15 tronçons
    suspects, 4 allers-retours sûrs et 5 incertains, aucun tronçon routé
    en voiture.
- [x] 33.15 Règle 21 (élargie aux côtes et cols, 1996) appliquée aux
  éditions déjà triées, 1986 à 1995 : 368 points rattachés à leur
  commune (`geocodeAs`, hors villes) passés à Nominatim (nom du lieu +
  commune). 181 réponses, dont 117 ne sont que la limite administrative
  de la commune éponyme (« Côte de Pouzauges » → Pouzauges) : pas plus
  précises que le point actuel, écartées. 64 lieux nommés à moins de
  8 km ; 5 écartés à la main (homonyme à 6,8 km, zone d'activités,
  sommet sans référence, village andorran, Côte de la Reid qui crée un
  aller-retour connu). Chaque candidat testé seul sur son étape, en
  vélo uniquement : placé seulement s'il ne crée ni aller-retour ni
  tronçon suspect. Relecture adverse : le critère ne comparait ni
  l'altitude ni le nom renvoyé — 4 placements retirés (Côte de
  Hallembaye et Côte de Pourville au pied de la côte, 116 et 103 m sous
  l'altitude imprimée ; Mont-Theux, Nominatim renvoyait un autre lieu ;
  Côte des Rousses, hameau hors de la route) ; 3 refus dus à un repli
  voiture relancés et placés (Mont des Alouettes, Mériadec, Uriage),
  et un lieu connu sous un autre nom ajouté (Les Prodains, arrivée de
  1991/18). Bilan : 45 placés (dont Gourette, Le Chinaillon, Pla
  d'Adet, Luz Ardiden, Mont Cassel, Mont Saint-Clair, Côte de
  Douaumont, Les Prodains, L'Alpe d'Huez ×4) ; refusés par le test :
  Côte de Berdorf, La Mouline, Val-Louron, Hautacam 1994, Côte de
  Mont-Ormel, Châteauneuf-de-Chabre (repli voiture) ; Avonnex et Le
  Pont des Gets non testables (1994/19 non contrôlable) ; Côte de Brié
  laissée rattachée (Brié Bas, le pied de la côte). Effet : 1993/8 de
  −4,8 % à 0,0 %, 1994/2 de −12,0 % à −8,3 %, 1994/10 de −5,4 % à
  −2,3 % et 1995/13 de −5,1 % à −4,7 % (entrent dans la tolérance).
  Éditions 1987 à 1995 : 2 étapes de plus dans la tolérance, aucune de
  moins, 1 tronçon suspect de moins, aucun tronçon routé en voiture.
  Première mesure des allers-retours (33.14) sur 1989, 1990 et 1991,
  jamais remesurées depuis : préexistants, aucun sur un point placé
  ici — à trier avec 33.12 pour ces éditions.
- [x] 33.13 Règles de curation lues avant tout premier tracé (demande
  utilisateur du 19/10) : `docs/CURATION-REGLES.md`, 13 règles tirées
  des erreurs réelles des éditions déjà curées (lecture du profil,
  placement, contrôle), dont l'interdiction des allers-retours dans une
  étape ; CLAUDE.md règle 16 rend la lecture obligatoire avant la
  première étape d'une édition, et toute erreur trouvée en relecture
  ajoute ou précise une règle.
- [x] 33.14 Détection automatique des allers-retours (demande utilisateur
  du 19/10 : « jamais un Tour ne fait un aller-retour sur une même
  étape ») : `check-itineraries --legs` mesure, pour chaque point, les km
  du tracé routé sortant qui reprennent la route du tracé entrant (à 30 m
  près, milieu de segment compris) ; 1 km ou plus est signalé
  (« aller-retour à … ») et compté dans `route_check.backtracks`. Un
  virage serré vers une autre vallée ne reprend aucune route : un premier
  essai sur l'angle aux points en signalait 37, presque tous des
  changements de vallée (Le Bourg-d'Oisans → Huez). Relecture adverse :
  un signalement sur trois enjambait un point retiré, où le routeur ne
  suit pas la vraie route — signalé à part, « incertain »
  (`backtracks_uncertain`), jamais compté comme sûr ; seuil appliqué à la
  valeur exacte (0,95 km passait pour 1,0) ; corde entre deux points du
  tracé exclue. Tests aux bornes du seuil et de la tolérance, en latitude
  comme en longitude ; chaque mutation relevée en relecture échoue.
  Premier passage sur les 245 étapes mesurées (avant les corrections de
  1987) : 80 allers-retours sûrs sur 65 étapes, 53 incertains — à trier
  édition par édition avec 33.12 (1992 : 15, 1987 : 10, 1993 : 9…).
- **Fusionnée avec réserve (décision du 31/10/2026, règle de curation 13) :** contrôle
  entièrement en voiture, BRouter public refusant tout (432 tronçons sur 432,
  `car_legs` publié) : 10 étapes dans la tolérance, 13 hors (1 −17,6 ; 2 +6,1 ; 3 +11,4 ;
  4 +10,5 ; 5 +8,1 ; 7 +6,7 ; 12 +8,5 ; 14 +6,5 ; 16 +7,4 ; 18 +14,8 ; 21 +6,9 ; 22 +7 ;
  23 +8), 1984/0 non contrôlable ; 18 tronçons suspects, 8 allers-retours, 4 incertains.
  **Reste, story non cochée :** remesurer à vélo, puis trier ces écarts et noter
  leurs causes (règle 16). Chiffres de voiture : à ne pas lire comme un résultat.
- [ ] Règle 4 précisée (décision de Cédric du 23/11/2026, issue #601) : un
  nom posé sur une graduation prend le km de cette graduation dans la série
  1969-1985 (motif vérifié sur les données : presque aucun km imprimé n'y
  est un multiple de 10). Environ 640 noms à replacer, une édition par
  passage, du plus récent transcrit au plus ancien : 1969, 1970, 1971
  (23/11), puis 1972 à 1985 (routine quotidienne, après l'édition du
  jour). Les 6 km imprimés multiples de 10 de la série (1973, 1977, 1981 ×2,
  1983, 1984) se relisent sur l'image. Critères : CURATION-REGLES règle 4
  précisée ; pour chaque édition, chaque nom sur une graduation placé (ou
  non placé avec une note qui dit pourquoi), classe OSM, altitude ±100 m,
  contrôle BRouter sans aller-retour nouveau, causes des écarts mises à
  jour.
  - [x] 1969 · [x] 1970 · [x] 1971 · [x] 1972 · [x] 1973 · [x] 1974 ·
    [x] 1975 · [x] 1976 · [x] 1977 · [x] 1978 · [x] 1979 · [x] 1980 ·
    [x] 1981 · [x] 1982 · [x] 1983 · [x] 1984 · [x] 1985
  - 1985 (14/12) : 19 noms notés « trait sur la graduation » remesurés au
    trait de rappel ; 18 sur leur graduation (Ornans à 0,48 km, seuil
    inclusif), tous placés après l'audit Mireille (mairie, bourg, village ou
    point d'une autre édition : la côte de la Quitterie au sanctuaire de
    Sainte-Quitterie, Les Dix-Sept-Tournants au point de 1983/22, la côte
    de Marcolès au village, Royère-de-Vassivière au bourg, que le point de
    la commune manquait) ; Saint-Pierre-sur-Dives hors de sa graduation
    (≈ 138,2). 1985/9 entre dans la tolérance (−8,6 % → −4,6 %, le Champ
    du Feu placé) ; 1985/21 en sort (+3,5 % → +8,2 %, Royère placé, cause
    notée) ; 0 tronçon en voiture.
  - 1984 (13/12) : 39 noms notés « trait sur la graduation » remesurés au
    trait de rappel contre les graduations voisines ; après l'audit
    Mireille, 33 sur leur graduation, dont 29 placés (mairie, bourg, col ou
    hameau, Nominatim ; Saint-Denis, 1er passage, au point de l'arrivée,
    règle 19 ; Anglefort et Aigueblanche au bourg) ; non placés :
    Tremblay-lès-Gonesse (Vieux-Pays déjà au km 15,5), Pau (entrée, sans
    lieu précis), la côte de Laguépie (bourg au pied) et La Garde
    (aller-retour de 1,7 km vers Huez) ; 6 hors de leur graduation, non
    placés : Montgé-en-Goële (≈ 27,6), Noisy-le-Grand (≈ 39,5, 0,54 km de
    la graduation), Orville (≈ 58,6), Mondreville (≈ 50,6, douteux),
    Fronsac (≈ 118,2), Le Pavé-des-Gardes (≈ 142,2).
    1984/1 se resserre (−24,4 % → −22,3 %) ; 1984/8 (−6,9 % → −3,4 %) et
    1984/22 (−6,7 % → +1,0 %) entrent dans la tolérance ; 1984/3 passe de
    +11,4 % à +13,7 % (Le Quesnoy, cause notée). 0 tronçon en voiture ;
    `audit-curation.js 1984 --alti` : 0 écart d'altitude.
  - 1983 (12/12) : 30 noms posés vers une graduation (multiple de 10, sans
    km imprimé) remesurés au trait de rappel ; après l'audit Mireille, 28
    sur leur graduation, dont 26 placés (Orly-Ville à la mairie d'Orly, la
    côte d'Escala au village, Thiberville et Saint-Jean-Delnous — ce
    dernier d'abord mesuré sur la limite Tarn / Aveyron), la côte de Bernat
    introuvable et le second Vitry-sur-Seine (140, doublon du km 134, règle
    5) non placés ; 2 hors de leur graduation, non placés : Ciral (≈ 169,2)
    et Sougé-le-Ganelon (≈ 197,5).
    1983/1 se resserre (−18,4 % → −13,8 %) ; 1983/12 sort de la tolérance
    (+4,7 % → +5,2 %, détour par Monestiés, cause notée) ; 1983/20 passe de
    +2,6 % à +4,8 %. Trois tronçons plus longs que le profil (Préchac →
    Captieux, Cadillon → Lembeye, Lannemezan → Galan) notés « écart de la
    source », lieux et km vérifiés. 0 tronçon en voiture.
  - 1982 (05/12) : 45 noms repris, colonnes remesurées au zoom ; après
    l'audit Mireille, 21 sur leur graduation (17 placés, dont La Giettaz
    au bourg pour lever un aller-retour de 2,7 km, la côte de Saint-Laurent
    au haut de sa voie et le carrefour N446/D117 au croisement BD TOPO ; 4
    côtes non localisées, motif écrit) ; 24 restent non placés avec leur
    mesure : Cast et Tencin (colonne à plus de 0,5 km selon la mesure au
    zoom), Castelsarrasin (sur sa graduation mais à 3,5 km de Saint-Aignan
    pour 2,5, règle 7), les 5 noms des contre-la-montre 14 et 19 gradués
    tous les 2 km (la règle ne compte que les graduations de 5 km, non
    étendue par analogie : proposition en issue RAF), Bordeaux (entrée),
    Givet, la Côte de la Paquelais et 11 noms loin de toute graduation.
    1982/4 se resserre (−6,4 % → −5,6 %), 1982/21 aussi (−11,3 % → −10,1 %) ;
    1982/11 sort de la tolérance (+3,3 % → +6,8 %) : l'ancien « ok »
    compensait l'excès Saint-Aignan → Moissac par un raccourci que Fourquet
    corrige (règle 24). 0 tronçon en voiture.
  - 1981 (04/12) : 31 noms repris, colonnes remesurées au zoom ; 18 sur
    leur graduation (12 placés, dont Le Fayet au hameau de Valencin et
    Courcouronnes au quartier historique ; Zolder Circuit et 5 carrefours
    ou côtes non localisés, motif écrit), 13 restent non placés avec leur
    mesure (Port-de-Bouc, départ réel probable de 1981/3 selon la règle 25,
    à reprendre ; Issy-les-Moulineaux, sans trait visible ; 11 « près »).
    1981/20 se resserre fortement (−23,5 % → −6,7 %, avec un aller-retour
    incertain de 1,7 km noté), 1981/21 aussi (−10,3 % → −8,5 %) ; 1981/22
    (−8,4 %) et 1981/12b (−11,5 %) inchangées ; 1981/8 reste dans la
    tolérance (+0,1 %). 0 tronçon en voiture. Audit Mireille : 4 bloquants
    corrigés ou reportés (Courcouronnes, Zolder Circuit, tronçons notés en
    20 et 21 ; départ de 3 en issue #756).
  - 1980 (03/12) : 32 noms repris, colonnes remesurées au zoom ; 23 sur
    leur graduation (0 à 0,3 km), dont 20 placés (les 2 graduations de 5 km
    des contre-la-montre 11 et 20 comprises : Saumont placé, carrefour
    D.23/D.11 non placé) ; non placés avec motif : Griesheim (1b,
    incompatible avec Nied au centre du quartier), la sortie d'Allevard (18,
    lieu non localisable) et le carrefour D.23/D.11 (20, aucune D 23 entre
    les voisins dans la BD TOPO) ; 9 noms « près » d'une graduation (0,6 à
    3,6 km) restent non placés. Contrôle BRouter sans aller-retour nouveau :
    1980/5 rentre dans la tolérance (−8,2 % → −2,5 %), 1980/19, 1980/15 et
    1980/1a se resserrent, 1980/1b (+8,9 % → +9,3 %) et 1980/14 (+9,1 % →
    +9,6 %) s'éloignent un peu, cause notée. Audit Mireille : 4 bloquants
    corrigés (Hattersheim au bourg, carrefour D 5 × D 113 placé, col du Buis
    sur le col, note de 21) et 7 non bloquants corrigés (notes de 1a, 7b,
    14, 19, Allevard, Jauche et Péronnes, compte des graduations de 5 km).
  - 1979 (02/12) : 50 noms repris (49 après fusion des étiquettes sur deux
    lignes Loucrup et carrefour D 114 / D 26), 12 placés (dont trois
    carrefours trouvés dans la BD TOPO), plus les deux étiquettes fusionnées
    placées à leur km imprimé (carrefours D 937 / D 18 et D 114 / D 26) ; 20 noms du contre-la-montre de
    Bruxelles (11) restent non placés, ce profil n'imprimant aucun km sous
    ses noms ; La Herrère, Riouperoux (19), Boursies et la côte de
    Messigny non placés avec motif. L'étape 2, contre-la-montre gradué au
    km qui n'imprime que des demi-km, compte ses graduations au km. Contrôle BRouter : 1979/2
    (+6,2 %) et 1979/9 (−5,6 %, +1,1 % en voiture) sortent de la tolérance,
    cause notée ; 1979/18 passe de −4,6 % à −2,1 %. Audit Mireille : 4 bloquants
    corrigés ; restes en issue #663.
  - 1969-1971 (23/11) : 72 noms repris, 64 placés (19 + 23 + 22), 8 non
    placés avec motif (carrefours introuvables ou incompatibles, frontière,
    passage sous autoroute, noms introuvables après recherche bornée, camp
    du Poteau dont l'emprise créait un aller-retour ; Sainte-Croix-sur-Buchy
    et Givry retirés, profil incohérent à leur graduation). Contrôle BRouter
    réécrit sur les 37 étapes touchées sans aller-retour nouveau ; 1970/13
    rentre dans la tolérance (−5,7 % → −3,0 %), 1971/1b en sort (+4,4 % →
    +8,0 %, Lörrach placé, écart affiché). Audit Mireille : 9 corrections
    appliquées (Bougnimont, La Montgie, carrefour D 25-D 229 trouvés).
  - 1972 (24/11) : 24 noms repris, 21 placés, 2 carrefours non placés
    (aucun croisement des deux numéros dans la BD TOPO), Buc non placé
    (3,05 km à vol d'oiseau de Versailles pour 2, règle 11, audit Mireille) ; Saint-Jean-Brévelay
    (100,6), Gourette (148,5-150,5) et les colonnes « juste avant/après » une
    graduation restent non placés. Albens replacé à son église (centroïde
    d'Entrelacs). Contrôle BRouter sur les 14 étapes touchées, sans
    aller-retour nouveau ; 1972/15, déjà hors tolérance, s'écarte un peu
    plus (Mouxy à sa mairie), cause notée. Audit Mireille : Herrère remesuré
    sur la graduation 110, Buc retiré.
  - 1973 (25/11) : 32 noms repris, 29 placés (géocodeur, recherche
    bornée pour la baisse de la Cabanette et Moussy, 3 carrefours au
    croisement BD TOPO, mur de Grammont repris des éditions voisines,
    Morez à sa mairie, « Greue » = Creuë, G lu C) ; le col de Boussague
    introuvable, la côte de Sauvagnat retirée (aller-retour au sommet),
    Près Saint-Bertrand non placé (village perché au-dessus du passage).
    Contrôle BRouter sur les 14 étapes touchées, sans aller-retour nouveau ;
    1973/18 et 1973/2b restent hors tolérance, causes mises à jour.
  - 1974 (26/11) : 37 noms repris (6 colonnes remesurées au zoom), 34
    placés (géocodeur ; recherche bornée pour Saint-Servan, La Garde de
    Dieu, Pont Carnot, Mons, Près Plaisance-du-Touch et Calibet ;
    croisement D 622 × D 2 pour le carrefour N 622-D 2, hypothèse N 622 =
    D 622 notée) ; Saint-Thégonnec retiré (bourg à 6,8 et 7,8 km de ses
    deux voisins pour 4 et 2,5), carrefour N 550-D 164 et Merlin Plage II
    non placés. Oiselay au village et La Forest au bourg (règles 6 et 15).
    Contrôle BRouter écrit sur l'édition, aucun tronçon en voiture, aucun
    aller-retour ; 1974/15 sort de la tolérance (+4,7 % → +5,4 %), cause
    notée. Audit Mireille : 35 points sur 37 conformes ; les 2 écarts
    bloquants (tronçons 1974/3 et 1974/14 sans note) et les 5 mineurs
    corrigés.
  - 1975 (27/11) : 21 noms repris, colonnes remesurées au zoom (toutes à
    0,5 km ou moins, aucun km imprimé dessous) ; 17 placés (géocodeur,
    recherche bornée pour Les Petits-Prés, Piétat, Saignes, Le Planet ;
    Alsemberg au village, pas au sommet homonyme) ; Barcugnan non placé
    (bourg à 6,9 km de Trie pour 5), côtes de Camarsac et du Bois du Turny
    et « Frontière » non placées. Saint-Prest à sa mairie (aller-retour
    après Saint-Piat). Contrôle BRouter écrit : 1975/1b passe de −10,7 % à
    −6,3 %, 9a à la limite (+5,0 %), 21 dans la tolérance (tronçons
    d'Esbly notés). Audit Mireille : 3 bloquants corrigés (Alsemberg,
    Barcugnan, tronçons d'Esbly) et 5 notes reprises.
  - 1976 (28/11) : 28 noms sur une graduation, colonnes remesurées au zoom
    (27 à 0,3 km ou moins, aucun km imprimé dessous) ; 23 placés (géocodeur ;
    Strée au village, La Chapelle-du-Genêt, croisement D 13 × D 142 de la
    BD TOPO) ; l'« entrée viaduc Calix » (2, km 230) placée sur le viaduc de
    Calix, circuit final de Caen déclaré (règle 19) ; Mainville et
    Sainte-Colombe-sur-Guette retirés (profil contradictoire à leur
    graduation), « Frontière » non placée, carrefour D 655-D 8 non placé
    (colonne à 0,9 km de la graduation). Nandrin à sa maison communale
    (aller-retour). Contrôle BRouter écrit sur les 15 étapes touchées :
    1976/1 (−5,1 %, cause non établie, ni le routeur ni la colonne) et
    1976/6 (+5,1 %, détour du routeur vélo) sortent de la tolérance,
    causes notées. Audit Mireille : 1 bloquant corrigé (Gourdon-Murat à sa
    mairie, l'aller-retour de 1976/20 disparaît, −4,3 %), Strée à son
    église, 4 notes reprises.
- [x] Reprise 1960 (issue #665, demande de l'utilisateur du 02/12/2026) :
  écarts restants après l'audit Mireille de l'édition 1960.
  Critères d'acceptation : km de Brutelles (3), des Peintures (9) et
  d'Héry (18) tranchés à l'échelle contre deux graduations ; Loucrup (10)
  tranché par la règle 14 sur le relief le long de la route ; arrivées
  laissées au centre-ville (Pau, Toulouse, Lorient, Besançon, Saint-Malo,
  Millau) cherchées, placées sur leur lieu quand il est sourcé ; col de
  Luitel / Chamrousse et départ de l'étape 16 sourcés par `henri` ou
  laissés non placés avec ce qui a été essayé ; lieux introuvables
  recherchés une seconde fois (variantes, BD TOPO) ; contrôle BRouter
  public des étapes touchées, 0 tronçon en voiture ; audit Mireille sur
  les points touchés ; ce qui reste, écrit dans l'issue.
  Fait : Loucrup relu « 529 m » (lu 379) et placé au village ; km de
  Brutelles, des Peintures et d'Héry confirmés à l'échelle ; placés sur
  sources de `henri` : sommet « Luitel Chamrousse » à Roche-Béranger
  (1960/17 passe de −2,9 % à +0,4 %, sans aller-retour incertain), arrivée
  de Lorient au Moustoir (reportée aussi en 1968/6, règle 6), pont de
  Flon, sommet de la côte de Loubens à la limite départementale, Logis de
  Sainte-Anne, La Fresquière (point de 1965/16, cause de l'écart écrite) ;
  tunnel du Granier, Baraque de la Fontaine, Charrière, La Verguigière,
  côte de Lafontasse, départ de l'étape 16 et arrivées de Pau, Toulouse,
  Besançon, Saint-Malo et Millau laissés en l'état avec la piste écrite ;
  audit Mireille : 2 bloquants corrigés (cote de Loucrup, cause de
  l'écart de 1960/16).
- [x] Édition 1951 (routine quotidienne du 24/12/2026, tentative 1/10) :
  aucune étape de 1951 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1947_1956/1951/51_<n>.jpg`) ; 24 fichiers, md5
  distincts ; `51_n` = étape n (1 à 24, aucune demi-étape). Images de
  468 px de large (325 pour l'étape 7, La Guerche-de-Bretagne → Angers,
  400 pour l'étape 22, Aix-les-Bains → Genève), km en italique sous
  l'axe ; l'étape 24 (Dijon → Paris) tient sur 106 px de haut.
  Critères d'acceptation (déclarés avant les données) : ceux de 1952, avec
  la seconde lecture par agent avant le premier géocodage
  (APPRENTISSAGES 37) ; la règle 4 précisée ne s'étend à 1951 que si le
  compte des km imprimés multiples de 10 et de 5 montre le même motif ;
  contrôle BRouter public, 0 tronçon en voiture sauf refus noté ; cause
  notée pour chaque étape hors tolérance ; `audit-curation.js 1951 --alti`
  tranché ; `npm test` avant chaque commit ; audit Mireille avant la PR,
  écarts restants en issue. Double lecture de Claude non lancée (budget
  d'API clos, #759).
  Tentative 1/10 (24/12) : deux lectures par agents, 652 points dont 296
  placés ; 14 étapes dans la tolérance, 9 hors tolérance avec leur note,
  la 24 non contrôlable ; aucun tronçon en voiture ; audit Mireille passé.
  Restes non bloquants : #900.
- [x] Édition 1952 (routine quotidienne du 21/12/2026, tentative 1/10) :
  aucune étape de 1952 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1947_1956/1952/52_<n>.jpg`) ; 23 fichiers, md5
  distincts ; `52_n` = étape n (1 à 23, aucune demi-étape). Images de
  468 px de large (400 pour l'étape 22, Clermont-Ferrand → Vichy,
  contre-la-montre), km en italique sous l'axe ; l'étape 23 (Vichy →
  Paris, 354 km) tient sur 106 px de haut.
  Critères d'acceptation (déclarés avant les données) : ceux de 1953 ; la
  règle 4 précisée ne s'étend à 1952 que si le compte des km imprimés
  multiples de 10 et de 5 montre le même motif ; une étape dont les km ne
  se lisent pas est notée illisible plutôt que devinée ; source_url
  vérifiée contre l'image transcrite (md5) ; contrôle BRouter public,
  0 tronçon en voiture, 0 aller-retour, cause notée pour chaque étape
  hors tolérance ; `node scripts/audit-curation.js 1952 --alti` tranché ;
  `npm test` avant chaque commit ; audit Mireille avant la PR, écarts
  restants en issue. Double lecture de Claude (`lecture-profil.yml`) non
  lancée : la fenêtre de budget d'API (300 $ avant le 20/12/2026) est
  close, elle attend une nouvelle décision de Cédric (#759) ; la
  transcription est confrontée sur l'image, colonne par colonne.
  Tentative 1/10 (21/12) : transcription des 23 étapes, géocodage, 45
  points placés à la main, `--legs --write` étape par étape ; restent
  les 12 étapes hors tolérance, les 17 replis voiture, les allers-retours
  et les 23 lignes droites (km relus au zoom, ou non placés par la
  règle 4), puis l'audit Mireille.
  Tentative 2/10 (22/12) : seconde lecture, géocodage, contrôle et audit
  Mireille faits (639 points placés sur 784, 8 étapes dans la
  tolérance). Les 14 étapes hors tolérance gardent leur écart affiché
  et leur note (#881).
  Tentative 3/10 (23/12), critères : carrefours numérotés cherchés au
  croisement des routes (BD TOPO, règle 21) ; allers-retours incertains de
  8, 10 et 12 traités ; Le Châble tranché ; non placés hors règle 4
  recherchés (recherche bornée) ; audit Mireille des profils non rouverts
  à la tentative 2 ; verte si aucun écart bloquant ne reste. Faits le 23/12 (649 points sur 784, 9 étapes dans la tolérance).
- [x] Édition 1953 (routine quotidienne du 17/12/2026, tentative 1/10, finie le jour même, #875) :
  aucune étape de 1953 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1947_1956/1953/53_<n>.jpg`) ; 22 fichiers, md5
  distincts ; `53_n` = étape n (1 à 22, aucune demi-étape). Images de
  468 px de large (400 pour l'étape 20, contre-la-montre Lyon →
  Saint-Étienne), km en italique sous l'axe ; les étapes 8 (Nantes →
  Bordeaux, 345 km, 108 px de haut) et 22 (Montluçon → Paris, 328 km,
  114 px) sont très serrées.
  Critères d'acceptation (déclarés avant les données) : ceux de 1954 ; la
  règle 4 précisée ne s'étend à 1953 que si le compte des km imprimés
  multiples de 10 et de 5 montre le même motif ; une étape dont les km ne
  se lisent pas est notée illisible plutôt que devinée ; source_url
  vérifiée contre l'image transcrite (md5) ; double lecture de Claude
  confrontée (dépense dans #759) ; contrôle BRouter public, 0 tronçon en
  voiture, cause notée pour chaque étape hors tolérance ;
  `node scripts/audit-curation.js 1953 --alti` tranché ; `npm test` avant
  chaque commit ; audit Mireille avant la PR, écarts restants en issue.
- [x] Édition 1954 (routine quotidienne du 16/12/2026, tentative 1/10, finie le jour même, #869) :
  aucune étape de 1954 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1947_1956/1954/54_<clé>.jpg`) ; 24 fichiers, md5
  distincts ; `54_<clé>` = étape de même clé (1 à 23, 4b, 21a, 21b) ;
  l'étape 4a (contre-la-montre par équipes de Rouen-les-Essarts, 10,4 km)
  n'a pas de profil et reste sans itinéraire. Images de 468 px de large
  (400 pour 21b), km en italique sous l'axe ; l'étape 9 (Angers →
  Bordeaux, 343 km) est très serrée.
  Critères d'acceptation (déclarés avant les données) : ceux de 1955 ; la
  règle 4 précisée ne s'étend à 1954 que si le compte des km imprimés
  multiples de 10 et de 5 montre le même motif ; une étape dont les km ne
  se lisent pas est notée illisible plutôt que devinée ; source_url
  vérifiée contre l'image transcrite (md5) ; double lecture de Claude
  confrontée (dépense dans #759) ; contrôle BRouter public, 0 tronçon en
  voiture, cause notée pour chaque étape hors tolérance ;
  `node scripts/audit-curation.js 1954 --alti` tranché ; `npm test` avant
  chaque commit ; audit Mireille avant la PR, écarts restants en issue.
- [x] Édition 1955 (routine quotidienne du 13/12/2026, tentative 1/10 ; finie le 15/12, tentative 3/10, suivi non bloquant #860) :
  aucune étape de 1955 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1947_1956/1955/55_<NN>.jpg`) ; 22 fichiers, md5
  distincts ; `55_NN` = étape NN, sauf `55_01` = 1a (Le Havre → Dieppe) ;
  l'étape 1b (contre-la-montre par équipes à Dieppe, 12,5 km) n'a pas de
  profil et reste sans itinéraire. Images de 400 à 1 030 px de large, km en
  italique sous l'axe.
  Critères d'acceptation (déclarés avant les données) : ceux de 1956 ; la
  règle 4 précisée ne s'étend à 1955 que si le compte des km imprimés
  multiples de 10 et de 5 montre le même motif ; clé `1a` vérifiée contre
  `stage_towns.json` ; source_url vérifiée contre l'image transcrite (md5) ;
  double lecture de Claude si la limite d'usage de la console le permet
  (sinon dit dans l'issue #759) ; contrôle BRouter public, 0 tronçon en
  voiture, cause notée pour chaque étape hors tolérance ;
  `node scripts/audit-curation.js 1955 --alti` tranché ; `npm test` avant
  chaque commit ; audit Mireille avant la PR, écarts restants en issue.
- [x] Édition 1956 (routine quotidienne du 10/12/2026, tentative 1/10 ; finie le 12/12, tentative 3/10, suivi non bloquant #831) :
  aucune étape de 1956 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1947_1956/1956/56_<NN>.jpg`, de nouveau lisibles
  le 10/12 après le 403 de #802) ; 23 fichiers, md5 distincts ; `56_NN` =
  étape NN, sauf `56_04a` = 4a (contre-la-montre sur le circuit de
  Rouen-les-Essarts) et `56_04b` = 4b (Rouen → Caen) ; même modèle que 1957
  (468 px de large, km en italique sous l'axe ; 20, contre-la-montre
  Saint-Étienne → Lyon, à 400 px).
  Critères d'acceptation (déclarés avant les données) : ceux de 1957 ; la
  règle 4 précisée ne s'étend à 1956 que si le compte des km imprimés
  multiples de 10 et de 5 montre le même motif ; clés d'étape vérifiées
  contre `stage_towns.json` (4a et 4b) ; source_url vérifiée contre l'image
  transcrite (md5) ; double lecture de Claude (deux lancements de
  `lecture-profil.yml`, plafond 5 $ chacun, issue #759) confrontée aux
  transcriptions des agents, chaque désaccord tranché sur l'image ; contrôle
  BRouter public, 0 tronçon en voiture, cause notée pour chaque étape hors
  tolérance ; `node scripts/audit-curation.js 1956 --alti` tranché ;
  `npm test` avant chaque commit ; audit Mireille avant la PR, écarts
  restants en issue.
- [x] Édition 1957 (routine quotidienne du 05/12/2026, tentative 1/10 ; finie le 07/12, tentative 2/10) :
  aucune étape de 1957 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1957_1966/1957/57_<N>.jpg`) ; 22 fichiers, md5
  distincts ; `57_N` = étape N sauf `57_3` = 3b (Caen → Rouen) et `57_15` =
  15a (Perpignan → Barcelone) ; 3a (circuit de la Prairie, Caen) et 15b
  (circuit de Montjuïc) sans profil, non transcrites ; même modèle que 1958
  (468 px de large, km en italique sous l'axe ; 20, contre-la-montre
  Bordeaux → Libourne, à 375 px).
  Critères d'acceptation (déclarés avant les données) : ceux de 1958 ; la
  règle 4 précisée ne s'étend à 1957 que si le compte des km imprimés
  multiples de 10 et de 5 montre le même motif ; clés d'étape vérifiées
  contre `stage_towns.json` (3b et 15a) ; source_url vérifiée contre l'image
  transcrite (md5) ; double lecture de Claude (lancement 47368549732, issue
  #759) confrontée aux transcriptions des agents, chaque désaccord tranché sur
  l'image ; contrôle BRouter public, 0 tronçon en voiture, cause notée pour
  chaque étape hors tolérance ; `node scripts/audit-curation.js 1957 --alti`
  tranché ; `npm test` avant chaque commit ; audit Mireille avant la PR,
  écarts restants en issue.
  Fait : 22 étapes, 671 points dont 342 placés. Règle 4 précisée étendue à
  1957 (0 km multiple de 10 sur 334 imprimés, 52 multiples de 5). Double
  lecture confrontée : 4 noms repris (Antignac, Les Églisottes, Tourriers,
  Carrefour D 71-N 10), ses écarts de km mesurés à tort sur l'image
  (Boueilho, Pezou). Trois points d'appui homonymes retirés (2/Le Pont,
  13/Carrefour D.5/D.17, 14/Saint-Roman). Contrôle BRouter public, 0
  tronçon en voiture : 15 étapes dans la tolérance, 7 hors tolérance (1,
  2, 4, 5, 12, 16, 19) avec cause notée d'après une comparaison en voiture,
  8 notée « ok » par compensation (règle 24). Témoin d'altitude : 7 écarts
  tranchés. Audit Mireille : 8 bloquants corrigés (règle 4 écrite pour
  1957, Antignac, arrivée au Parc des Princes, Val d'Esquières, Clerval,
  Bruly, Saint-Michel-de-Maurienne et Barèges, motifs, notes de cause,
  départs) ; écarts restants : issue #798.
- [x] Édition 1958 (routine quotidienne du 04/12/2026, tentative 1/10) :
  aucune étape de 1958 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1957_1966/1958/58_<N>.jpg`) ; 24 fichiers, un par
  étape (`58_N` = étape N, 1 à 24), md5 distincts ; même modèle que 1959
  (468 px de large, km en italique sous l'axe), sauf 8 (contre-la-montre de
  Châteaulin) et 18 (contre-la-montre du Mont Ventoux), d'un autre modèle :
  axe gradué au km, aucun km imprimé sous les noms ; 23 (contre-la-montre
  Besançon → Dijon) à 375 px.
  Critères d'acceptation (déclarés avant les données) : ceux de 1959 ; la
  règle 4 précisée ne s'étend à 1958 que si le compte des km imprimés
  multiples de 10 et de 5 montre le même motif ; les noms de 8 et 18 restent
  non placés (profil sans km sous les noms), départs et arrivées placés ;
  clés d'étape vérifiées contre `stage_towns.json` (24 étapes numérotées de
  1 à 24) ; source_url vérifiée contre l'image transcrite (md5) ; contrôle
  BRouter public, 0 tronçon en voiture, cause notée pour chaque étape hors
  tolérance ; `npm test` lancé dans le worktree avant chaque commit ; audit
  Mireille avant la PR, écarts restants en issue.
  Fait : 24 étapes, 629 points dont 348 placés. Règle 4 précisée étendue à
  1958 (2 km imprimés multiples de 10 sur 268, 57 multiples de 5 ; seuil de
  0,5 km inclusif) ; noms de 8 et 18 non placés. Contrôle BRouter, 0
  tronçon en voiture : 15 étapes dans la tolérance, 7 hors tolérance (1, 2,
  3, 6, 15, 20, 23) avec leur cause notée, 2 non contrôlables (8, 18).
  Audit Mireille : 14 bloquants corrigés (Épinay-sur-Orge et non
  Épinay-sous-Sénart, Bièvres placé ensuite ; Montfort, Berck et Lamballe
  aux mairies ; Béliet au village ; col de Foreyssasse et Izoard placés ;
  Ossun, Aucun, Damville et Louvain retirés ; Pinsaguel au km 165 ; arrivée
  de 3 et départ de 4 au Tréport et non à Mers-les-Bains ; causes de 1,
  10, 19, 20 et 23 réécrites) ; compensation et rejets en chaîne ajoutés à
  la règle 24 ; restes en issue #754.
- [x] Édition 1959 (routine quotidienne du 03/12/2026, tentative 1/10) :
  aucune étape de 1959 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1957_1966/1959/59_<N>.jpg`) ; 22 fichiers, un par
  étape (`59_N` = étape N, 1 à 22), md5 distincts ; même format que 1960
  (468 px de large, km en italique sous l'axe, décimales en exposant) ; 6
  (contre-la-montre Blain → Nantes) en hauteur (350×393) ; 21
  (contre-la-montre Seurre → Dijon, « départ réel » à Seurre) à 400 px.
  Critères d'acceptation : ceux de 1960 ; la règle 4 précisée ne s'étend
  à 1959 que si le compte des km imprimés multiples de 10 et de 5 montre
  le même motif ; clés d'étape vérifiées contre `stage_towns.json` (22
  étapes numérotées de 1 à 22) ; départ réel de 21 à Seurre ; `npm test`
  lancé dans le worktree avant chaque commit ; audit Mireille avant la
  PR, écarts restants en issue.
  Fait : 22 étapes, 560 points dont 278 placés. Les profils de 1959 laissent
  56 % des noms sans km, et les rangées des km de 18 et 22 sont illisibles :
  ces noms restent non placés (règle 4), sauf trois cols majeurs de 18
  (Galibier au tunnel, Iseran, Petit-Saint-Bernard) et les arrivées mesurées
  en fin d'axe (2, 3, 6, 18, 20, 22). Règle 4 précisée étendue à 1959
  (3 km imprimés multiples de 10 sur 224, tous des arrivées ; 43 multiples
  de 5) : 40 noms placés à leur graduation. Étape 18 : départ réel au col
  du Lautaret, arrivée imprimée à Aoste. Contrôle BRouter : 13 étapes dans
  la tolérance, 7 hors tolérance (2, 3, 11, 14, 16, 18, 21) avec leur cause
  notée, 2 non contrôlables (15, 22). Audit Mireille : 12 bloquants corrigés
  (règle 4 inscrite et appliquée partout, Ascq et Béliet aux villages,
  Verfeil sans km, Chavelot au km 114, Moulineaux gardé, Martigny-Bourg,
  causes des étapes 3, 11 et 18 réécrites, tronçons suspects notés) ;
  restes en issue #713.
- [x] Édition 1960 (routine quotidienne du 02/12/2026, tentative 1/10) :
  aucune étape de 1960 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1957_1966/1960/60_<N>.jpg`) ; 22 fichiers (`60_1`
  = 1a, 1b, 2 à 21), même format que 1961 (468 px de large, km en italique
  sous l'axe ; 19, contre-la-montre Pontarlier → Besançon, à 450 px). 1b
  (contre-la-montre de Bruxelles) n'est qu'un plan du circuit : étape non
  contrôlable, comme 1962/2b.
  Critères d'acceptation : ceux de 1961 ; la règle 4 précisée ne s'étend
  à 1960 que si le compte des km imprimés multiples de 10 et de 5 montre
  le même motif ; clés d'étape vérifiées contre `stage_towns.json` (étape
  1 scindée en 1a et 1b) ; `npm test` lancé dans le worktree avant chaque
  commit ; audit Mireille avant la PR, écarts restants en issue.
  Fait : 21 étapes (1b, plan du circuit sans profil ni km, non
  transcrite), 593 points dont 525 placés ; règle 4 précisée étendue à
  1960 (2 km imprimés multiples de 10 sur 493, une arrivée sur la
  dernière graduation et un « 210ᵏ » imprimé, 24 multiples de 5) ;
  17 étapes dans la tolérance, 4 hors tolérance avec cause notée
  (3, 4, 8, 10), 0 tronçon en voiture ; départs réels notés (règle
  25 : Hellemmes, Atomium, départs fictifs) ; arrivées au Parc des
  Princes, à Venoix, à Beaublanc, au parc Lescure, à Malo-les-Bains et en
  ville haute de Briançon ; 8 bloquants de l'audit Mireille corrigés
  (Courcouronnes, Donnemarie, Beychac, Baisieux, Noyelles, Atomium,
  Grange au Rez, Saint-Bernard-du-Touvet) et Rouville lu pour
  « BOUVILLE » ; écarts restants en issue #665.
- [x] Édition 1961 (routine quotidienne du 01/12/2026, tentative 1/10) :
  aucune étape de 1961 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1957_1966/1961/61_<N>.jpg`) ; 22 fichiers (1a,
  1b, 2 à 21), md5 tous distincts, même format que 1962 (468 px de large,
  sauf 19 à 350 px, km en italique sous l'axe). 1b (contre-la-montre de
  Versailles) est gradué au km sans km sous les noms.
  Critères d'acceptation : ceux de 1962 ; la règle 4 précisée ne s'étend
  à 1961 que si le compte des km imprimés multiples de 10 et de 5 montre
  le même motif ; clés d'étape vérifiées contre `stage_towns.json`
  (étapes scindées) ; `npm test` lancé dans le worktree avant chaque
  commit (APPRENTISSAGES 30) ; audit Mireille avant la PR, écarts
  restants en issue.
  Fait : 22 étapes, 429 points dont 382 placés ; règle 4 précisée étendue
  à 1961 (3 km imprimés multiples de 10 sur 343, deux lectures douteuses
  et une arrivée sur la dernière graduation, 18 multiples de 5) ; 1b sans
  km sous les noms ; 12 étapes dans la tolérance, 9 hors tolérance
  avec cause notée (2, 3, 6, 8, 11, 13, 14, 15, 19), 0 tronçon en voiture ; bloquants de
  l'audit Mireille corrigés (Le Rivier et Croix de Fer, Turin au stade,
  Carmagnola, Racconigi, Nalinnes, Lobbes et Ascq au village, Col de Tende
  au portail du tunnel, km de l'étape 20 tranchés à l'échelle, carrefours
  retrouvés dans la BD TOPO, départs notés) ; écarts restants en issue #651.
- [x] Édition 1962 (routine quotidienne du 30/11/2026, tentative 1/10) :
  aucune étape de 1962 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1957_1966/1962/1962_<N>.jpg`) ; 24 fichiers (1, 2,
  2b, 3 à 7, 8a, 8b, 9 à 22), md5 tous distincts, même format que 1963
  (468 px de large, sauf 13 à 350 px, km en italique sous l'axe). 2b est un
  plan du circuit de Herentals (à parcourir 2 fois) avec les km imprimés
  sur le plan ; 8b (Luçon → La Rochelle) et 13 (Luchon → Superbagnères)
  sont gradués au km sans km sous les noms.
  Critères d'acceptation : ceux de 1963 ; la règle 4 précisée ne s'étend
  à 1962 que si le compte des km imprimés multiples de 10 et de 5 montre
  le même motif ; un km imprimé illisible reste non placé ; FORMAT.md
  relu ligne à ligne après dérivation (APPRENTISSAGES 28) ; audit Mireille
  avant la PR, écarts restants en issue.
  Fait : 24 étapes, 476 points dont 347 placés ; règle 4 précisée étendue
  à 1962 (0 km imprimé multiple de 10 sur 306, 17 multiples de 5 ; le
  contre-la-montre de Bourgoin compte ses graduations de 5), appliquée
  d'un seul seuil (toutes les mesures à 0,5 km ou moins) ; 8b et 13 sans
  km sous les noms, 2b plan de circuit : non contrôlables ; 17 étapes
  dans la tolérance, 3 hors tolérance avec cause notée (8a, 10, 15), 0
  tronçon en voiture ; bloquants de l'audit Mireille corrigés (Béliet,
  Sancerre, La Charité, Ternand, Tholonet et Restefond retirés, départ
  à Champigneulles, arrivées au parc Lescure et en ville haute de
  Briançon, départs notés) ; règle 4 précisée pour les arrivées à km de
  fin d'axe mesuré ; écarts restants en issue #645.
- [x] Édition 1963 (routine quotidienne du 29/11/2026, tentative 1/10) :
  aucune étape de 1963 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1957_1966/1963/`) ; 23 fichiers (1, 2a, 2b, 3 à 5,
  6a, 6b, 7 à 21), md5 tous distincts, même format que 1964 (468 px de
  large, km en italique, lisibles à l'agrandissement) ; 2b est le plan du
  contre-la-montre de Jambes avec un profil sans km sous les noms.
  Critères d'acceptation : ceux de 1964 ; la règle 4 précisée ne s'étend
  à 1963 que si le compte des km imprimés multiples de 10 et de 5 montre
  le même motif ; un km imprimé illisible reste non placé (APPRENTISSAGES
  27) ; audit Mireille avant la PR, écarts restants en issue.
  Fait : 23 étapes, 448 points dont 373 placés ; règle 4 précisée étendue
  à 1963 (0 km imprimé multiple de 10 sur 331, 16 multiples de 5 ; le
  contre-la-montre d'Arbois, gradué tous les 5 km, compte ses graduations
  de 5) ; 2b et 6b sans km sous les noms (exception de la règle 4) ; étape
  5 à rangée de km illisible, non contrôlable ; 17 étapes dans la
  tolérance, 4 hors tolérance avec cause notée (2a, 6a, 7, 17), 0 tronçon
  en voiture ; bloquants de l'audit Mireille corrigés (Poix, Gignod,
  Beersel, Brissac, Revigny, Jallerange) ; écarts restants en issue #640.
- [x] Édition 1964 (routine quotidienne du 28/11/2026, tentative 1/10) :
  aucune étape de 1964 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1957_1966/1964/`) ; 25 fichiers (1, 2, 3a, 3b, 4
  à 9, 10a, 10b, 11 à 21, 22a, 22b), md5 tous distincts, même format que
  1965 (468 px de large, km en italique avec fractions, lisibles à
  l'agrandissement). Critères d'acceptation : ceux de 1965 ; titres lus
  pour la correspondance fichier → étape ; la règle 4 précisée ne s'étend
  à 1964 que si le compte des km imprimés multiples de 10 et de 5 montre
  le même motif ; audit Mireille avant la PR, écarts restants en issue.
  Fait : 25 étapes, 488 points dont 419 placés (cotes sans nom passées en
  note) ; règle 4 précisée étendue à 1964 (4 km imprimés multiples de 10
  sur 410, dont deux douteux et deux arrivées sur la dernière graduation),
  sauf 3b et 22b ; Saint-Claude remis dans le Jura (homonyme de Besançon,
  qui bloquait l'étape 7), Sarlat (posé à Marquay), Entremont, Golfe-Juan,
  la Bonette au point haut de la route, Briançon en ville haute, arrivée
  d'Andorre à Andorre-la-Vieille ; 3 carrefours à la BD TOPO ; 15 points à
  km illisible retirés (règle 4). Contrôle BRouter écrit, seul tronçon en
  voiture au Puy de Dôme : 18 étapes sur 25 dans la tolérance, 5 hors avec
  cause notée (9 : détour du routeur à la Mescla, +3,0 % en voiture ; 10b,
  12, 14, 17), 2 non contrôlables (3b, 22b). Audit Mireille : 6 bloquants
  corrigés ; écarts restants en issue #636.
- [x] Édition 1965 (routine quotidienne du 27/11/2026, tentative 1/10) :
  aucune étape de 1965 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1957_1966/1965/`) ; 24 fichiers, md5 tous
  distincts, même format que 1966 (lisibles à l'agrandissement). 22
  profils à transcrire (1a, 2, 3, 4, 5a, 5b, 6 à 22) ; non transcrit : 1b
  (plan du circuit de Liège). 5b (contre-la-montre de Châteaulin) n'imprime
  pas de km sous ses noms. Critères d'acceptation : ceux de 1966 ; la règle
  4 précisée ne s'étend à 1965 que si le motif se vérifie sur la
  transcription ; audit Mireille avant la PR, écarts restants en issue.
  Fait : 23 étapes, 519 points dont 435 placés ; règle 4 précisée étendue
  à 1965 (sauf 5b et 22, sans km imprimé) ; arrivées au Parc des Princes
  (22) et à l'hippodrome de Pornichet (6), départs de Seraing (2) et du
  Vernet (13) non situés (règle 25), circuits finaux de Châteaulin (5a)
  et de Barcelone (11) déclarés ; 13 carrefours au croisement BD TOPO
  (renumérotations écrites comme hypothèses) ; recherche bornée (noms
  catalans sous leur forme actuelle). Contrôle BRouter écrit, aucun
  tronçon en voiture : 13 étapes sur 23 dans la tolérance, 8 hors avec
  cause notée (3, 4, 7, 11, 12, 13, 18, 5a), 2 non contrôlables (5b, 22).
  Audit Mireille : 6 bloquants corrigés (circuits non déclarés, cause
  fausse de 5a, Escoublac confondu avec l'arrivée, aller-retour au
  Freney, Vossenack contradictoire retiré, 26 km illisibles de l'étape 20
  étiquetés à tort « km approché »), 9 faux négatifs placés ; écarts
  restants en issue #629.
  Reprise du 28/11 (issue #638) : les 21 points de 1965/20 à km imprimé
  illisible, géocodés à tort après l'audit, sont retirés (règle 4) ;
  l'étape 20 n'est plus contrôlable.
- [x] Édition 1966 (routine quotidienne du 26/11/2026, tentative 1/10) :
  aucune étape de 1966 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1957_1966/1966/`) ; 25 fichiers, md5 tous
  distincts ; lisibles à l'agrandissement (même format que 1967, km en
  italique avec fractions), contrairement au verdict « 1951-1967
  illisibles » du lot Lorraine. `66_21a` et `66_21b` sont les étapes 22a
  (Orléans → Rambouillet) et 22b (Rambouillet → Paris), titres lus. 23
  profils à transcrire (1, 2, 3b, 4 à 13, 14a, 15 à 21, 22a, 22b). Non
  transcrits : 3a (Tournai) et 14b (Vals-les-Bains), plans de
  contre-la-montre sans km. Critères d'acceptation : ceux de 1967 ; la
  règle 4 précisée ne s'étend à 1966 que si le motif se vérifie sur la
  transcription (compte des km imprimés multiples de 10 et de 5) ; audit
  Mireille avant la PR, écarts restants en issue.
  Fait : 23 étapes, 580 points dont 482 placés ; règle 4 précisée étendue
  à 1966 (0 km imprimé multiple de 10 sur 430, 17 multiples de 5) ;
  départs de 19 (Saint-Gervais) et 22a (Fleury-les-Aubrais) au km 0
  imprimé, arrivée de 22b au Parc des Princes, circuit final de Revel
  déclaré ; 13 carrefours au croisement BD TOPO (renumérotations écrites
  comme hypothèses) ; Le Rivier, Capvern-les-Bains, Château-Gontier,
  Martigné, Auneau replacés. Contrôle BRouter écrit, aucun tronçon en
  voiture : 17 étapes sur 23 dans la tolérance, 6 hors avec cause notée
  (4, 6, 9, 19, 22b ; 17 à −11,2 % après le retrait du col de Braida).
  Audit Mireille : 4 bloquants corrigés (arrivée d'Orléans retirée, col
  de Braida retiré, 7 tronçons suspects notés, Capvern-les-Bains), 9 points
  placés, seuil de 0,5 km appliqué strictement ; écarts restants en
  issue #626.
- [x] Édition 1967 (routine quotidienne du 25/11/2026, tentative 1/10) :
  aucune étape de 1967 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1967_1976/1967/`) ; 25 fichiers, md5 tous
  distincts et distincts de 1968 ; l'étape 1 Angers → Saint-Malo est le
  fichier `37_1b.jpg` (titre et distance vérifiés). 23 profils à
  transcrire (1b, 2, 3, 4, 5a, 6 à 21, 22a, 22b). Non transcrits : 1a
  (prologue d'Angers) et 5b (circuit de Jambes) — plans de rues.
  Critères d'acceptation : ceux de 1968 ; la règle 4 précisée ne s'étend à
  1967 que si le motif se vérifie sur la transcription ; audit Mireille
  avant la PR, écarts restants en issue.
  Fait : 23 étapes, 572 points dont 489 placés ; règle 4 précisée étendue
  à 1967 (3 km imprimés multiples de 10 sur 441) ; étape 21 (image de
  100 px de haut) illisible à la source, non placée, non contrôlable ;
  arrivées du Ballon d'Alsace, du Vélodrome de Marseille et du Parc des
  Princes, départ des Quatre-Pavillons replacés ; circuit final de Caen
  déclaré ; 15 carrefours au croisement BD TOPO ; 19 étapes contrôlables
  sur 22 dans la tolérance, 3 hors avec cause notée (1b : +5,2 % ; 2 :
  +5,2 % ; 5a : −6,6 %, routeur) ; aucun aller-retour ; 3 tronçons en
  voiture inévitables (puy de Dôme, Mas des Iscles). Audit Mireille :
  bloquant (circuit de Caen) et 12 écarts corrigés (Méracq, Longchamps,
  Roodt, Vire, Maizières, Clermont retiré, notes de la règle 14).
  Écarts restants : issue #615.
- [x] Édition 1968 (routine quotidienne du 24/11/2026, tentative 1/10) :
  aucune étape de 1968 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1967_1976/1968/68_<N>.jpg`) ; 26 fichiers, md5 tous
  distincts et distincts de 1969. 24 profils à transcrire (1b, 2, 3b, 4, 5a,
  5b, 6 à 21, 22a, 22b). Non transcrits : 1a (prologue de Vittel) et 3a
  (contre-la-montre de Forest) — plans de circuit. Critères d'acceptation :
  ceux de 1969 ; km imprimés en fractions (« 8½ ») relus à l'échelle ; la
  règle 4 précisée (série 1969-1985) ne s'étend à 1968 que si le motif
  (aucun km imprimé multiple de 10) s'y vérifie sur la transcription, et
  chaque nom sans km porte la mesure de sa colonne ; audit Mireille avant
  la PR, écarts restants en issue.
  Fait : 24 étapes, 608 points dont 533 placés ; règle 4 précisée étendue
  à 1968 (aucun des 506 km imprimés n'est un multiple de 10) ; départs
  vérifiés (14 départs réels hors du centre notés), arrivées de
  Canet-Plage, Cordon et de la piste de Vincennes replacées ; 11
  carrefours au croisement BD TOPO ; 21 étapes sur 24 dans la tolérance,
  3 hors avec cause notée après comparaison en voiture (10 : +5,5 % ; 3b :
  −7,6 %, routeur ; 22b : +6,3 %) ; 0 tronçon en voiture, 0 aller-retour.
  Audit Mireille : 6 écarts bloquants corrigés (pont de Céret, col de la
  Faucille, Morez, Planès, Saint-Cyr-les-Colons relu 277, motifs des
  non-placés et causes des tronçons suspects). Écarts restants : issue
  #612.
- [x] Édition 1969 (reprise de la routine demandée le 23/11/2026, tentative
  1/10) : aucune étape de 1969 n'est encore transcrite. Profils de
  ledicodutour.com (`images/cartes_etapes/1967_1976/1969/69_<N>.jpg`) ; 26
  fichiers, md5 tous distincts et distincts de 1970, titres vérifiés sur la
  planche et rapprochés des distances de `stage_towns.json`. 22 profils à
  transcrire (1a, 2 à 7, 8b, 9 à 14, 16 à 22b). Non transcrits : prologue de
  Roubaix (profil de rues), 1b (Woluwe-Saint-Pierre), 8a (Divonne) et 15
  (Revel) — cartes de contre-la-montre. Critères d'acceptation : ceux de
  1970 (dont le G lu C et le H lu N sur ces profils, et la règle 4 appliquée
  telle qu'écrite tant que l'issue #601 n'est pas tranchée).
  Fait : 22 étapes, 564 points dont 450 placés ; départs réels de
  Jarville (5), Castelnaudary (16) et Libourne (19), circuit final de Revel
  (14) ; 19 étapes sur 21 contrôlables dans la tolérance, 2 hors, cause
  notée après comparaison en voiture (10 : +6 % ; 22b : +5,1 %) ; 21
  illisible à la source, non contrôlable ; un tronçon en voiture (route du
  puy de Dôme, inévitable), un aller-retour noté (Cornimont, à sa mairie,
  règle 17). Audit de curation (Mireille) appliqué : Malemort à son hôtel
  de ville (1969/20 et 2026/9), Mont-Saint-Pont, Les Iscles, Sarlat et
  Auberge Neuve placés, La Destrousse relue sur la graduation 10.
  Écarts restants : issue #606.
- [x] Édition 1970 (routine quotidienne du 23/11/2026, tentative 1/10) :
  seule 1970/9 est déjà transcrite (lot Lorraine, PR #404, gardée telle
  quelle sauf erreur prouvée). Profils de ledicodutour.com
  (`images/cartes_etapes/1967_1976/1970/1970_<N>.jpg`) ; 29 fichiers, md5
  tous distincts, titres vérifiés sur la planche et rapprochés des
  distances de `stage_towns.json` : `1970_3` est la 3b (Angers → Rennes,
  140 km), `1970_5b` Rouen → Amiens (113), `1970_7a` Valenciennes → Forest
  (119). 24 profils à transcrire. Non transcrits : prologue de Limoges,
  3a (Angers), 7b (Forest), 11a (Divonne) et 20b (Bordeaux-Lac) — cartes ou
  profils de rues de contre-la-montre, sans commune. Critères
  d'acceptation : ceux de 1971 (dont les « près X » et « carrefour près X »
  au bourg quand il tient dans le profil, les noms sans km propre non
  placés même sur une graduation, les arrivées imprimées avec un lieu
  placées à ce lieu quand il est vérifié).
  Fait : 24 étapes, 661 points dont 560 placés ; 1970/9 (transcription
  partielle du lot Lorraine, arrivée au km 267,5 pour 269,5 imprimé)
  remplacée par la transcription complète en gardant ses points ; 20
  étapes sur 24 dans la tolérance, 4 hors, cause notée après comparaison
  en voiture (2 : +5,4 % ; 7a : −6,4 %, le routeur vélo, +3,7 % en
  voiture ; 13 : −5,7 % ; 15 : +8,7 %) ; aucun tronçon en voiture, aucun
  aller-retour. Audit de curation (Mireille) appliqué : Fabas (source qui
  dévie, cas Lourdios), Vezins, Longré, Hostert, Les Garrigues, Le Breuil
  placés, Martelange au village, notes de tronçon. Noms posés sur une
  graduation : règle 4 appliquée telle qu'écrite, précision proposée en
  issue #601. Écarts restants : issue #602.
- [x] Édition 1971 (routine quotidienne du 22/11/2026, tentative 1/10) :
  aucune étape de 1971 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1967_1976/1971/71_<N>.jpg`, `71_N` = profil ;
  demi-étapes `71_1a`, `71_1b`, `71_1c`, `71_6a`, `71_6b`, `71_16a`,
  `71_16b` ; 24 fichiers, md5 tous distincts et distincts de 1972, titres
  vérifiés sur la planche). Non transcrit : prologue de Mulhouse (sans
  image). Critères d'acceptation : ceux de 1972 (dont le 6 lu comme un 8
  tranché à l'échelle, l'échelle d'altitude d'un profil vérifiée avant
  tout retrait, et la recherche bornée sans filtre d'altitude sur un
  profil décalé)).
  Fait : 24 étapes ajoutées, 615 points dont 522 placés ; 18 étapes sur
  23 contrôlables dans la tolérance, 5 hors, cause notée (13 : −14 %,
  contre-la-montre sur le circuit d'Albi ; 18 : +5,6 % ; 1a : +10,9 %,
  arrivée de Bâle ; 1c : +7,1 % ; 6a : +5,2 % — en voiture plus longs
  encore) ; 15 non contrôlable (deux points seulement) ; aucun aller-
  retour, un seul tronçon en voiture (route du puy de Dôme, inévitable).
  Audit de curation (Mireille) appliqué : sept noms sans km propre
  retirés (règle 4), Thiaucourt et la côte de Montmédy retirés (règles 14
  et 5), Béney au village, départ des Quatre Pavillons, arrivées de
  Tomblaine et du vélodrome de Roubaix. Écarts restants : issue #598.
- [x] Édition 1972 (routine quotidienne du 20/11/2026, tentative 1/10,
  reprise le 21/11 en tentative 2/10 — la session du 20/11 est restée
  inactive après la recherche bornée) :
  aucune étape de 1972 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1967_1976/1972/72_<N>.jpg`, `72_N` = profil ;
  demi-étapes `72_3a`, `72_5a`, `72_14a`, `72_14b`, `72_20a`, `72_20b` ;
  23 fichiers, md5 tous distincts, titres vérifiés sur la planche).
  Non transcrits : prologue d'Angers (`72_0` = profil de rues, sans
  commune), 3b et 5b (contre-la-montre, sans image). `72_20b` dessine le
  même parcours que `73_20b` (Versailles → piste de Vincennes, 89 km),
  sur une image distincte : à confirmer. Critères d'acceptation : ceux de
  1973 (dont le km 0 sous la colonne où la courbe commence, les noms
  flamands et basques sous leur forme locale, les carrefours numérotés
  au croisement des routes avec l'hypothèse de numérotation écrite, les
  `non-place` sans motif retirés avant chaque relance du géocodeur, et une
  note « ce qui a été essayé » sur chaque non placé hors règle 4).
  Fait : 22 étapes ajoutées, 578 points dont 491 placés ; 19 étapes dans
  la tolérance, 3 hors, cause notée (5a : +9 %, arrivée de Bordeaux ;
  15 : +10,8 %, contre-la-montre court ; 20a : +12,1 %) ; aucun tronçon
  en voiture. Transcription par trois agents, doutes tranchés à l'échelle
  (le 6 lu comme un 8 : Surgères, Saint-Savinien, Aspin, Orcières, puis
  Gif, Hérépian, Meillac en audit) ; départs réels à Carnon, Pont-du-Fossé
  et Merlin-Plage ; circuits finaux de La Baule et d'Aix-les-Bains ;
  échelle d'altitude du profil 10 décalée d'environ 170 m ; 6 carrefours
  au croisement des routes (BD TOPO). Audit Mireille : 12 écarts
  bloquants (km « 6 lu 8 », six points retirés ou déclarés introuvables
  à tort, Les Sables-d'Olonne sur la commune nouvelle, tronçons sans note)
  et 6 autres, corrigés ou notés ; règles 3 et 14 précisées ; écarts
  restants en issue #595.
- [x] Édition 1973 (routine quotidienne du 19/11/2026, tentative 1/10) :
  aucune étape de 1973 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1967_1976/1973/73_<N>.jpg`, `73_N` = profil ;
  demi-étapes `73_2b`, `73_7a`, `73_7b`, `73_12a`, `73_12b`, `73_16a`,
  `73_20b` ; 21 fichiers, md5 tous distincts, titres vérifiés sur la
  planche). Non transcrits, faute d'image : prologue de Scheveningen, 1a,
  1b, 2a (contre-la-montre par équipes), 16b et 20a (contre-la-montre).
  Critères d'acceptation : ceux de 1974 (règle 4, longueurs contre
  stage_towns, classe OSM et nom de chaque candidat, nom seul et
  orthographes locales cherchés, altitude point par point et relief qui
  atteint l'altitude imprimée avant tout retrait, filtre d'altitude sans
  écarter un nom exact, « près X » au bourg quand le profil le permet,
  km peu lisibles tranchés à l'échelle, départs et arrivées à la main,
  départ en altitude vérifié par la route, contrôle à vélo sans tronçon
  en voiture évitable, tronçons suspects triés et notés, test d'invariant
  avec la paire réellement fautive localisée, circuits à l'entrée
  imprimée, carrefours numérotés cherchés au croisement des routes (BD
  TOPO), source_url vérifiée contre l'image transcrite, audit Mireille,
  écarts en issue).
  Fait : 21 étapes ajoutées, 585 points dont 492 placés ; 19 étapes dans
  la tolérance, 2 hors, cause notée (2b : −10,1 % à vélo, −1,6 % en
  voiture, routeur et Mur de Grammont sans km ; 18 : −5,8 %, tour des
  puys non mesuré) ; un seul tronçon en voiture, inévitable (sommet du
  Puy de Dôme). Transcription par trois agents, doutes tranchés au zoom
  et à l'échelle (Valberg, Lorgues, Ribeauville 96, Izaourt « 17 »
  coquille) ; départs réels de 8 et 9 à Moûtiers et Uvernet (colonne du
  km 0) ; formes néerlandaises (Aalst, Herdersem, Sint-Gillis-bij-
  Dendermonde) ; 7 carrefours au croisement des routes (BD TOPO) ;
  centres de commune remplacés par mairie ou village sur témoin
  d'altitude (Morteau, Valloire, Embrun, Entraunes…). Audit Mireille :
  6 écarts bloquants (Villagrains au centre de la commune, « près X »,
  allers-retours, tronçons et non placés sans note) et 8 autres corrigés ;
  APPRENTISSAGES n° 23 ; règles 21 et 25 précisées ; écarts restants en
  issue #592.
- [x] Édition 1974 (routine quotidienne du 18/11/2026, tentative 1/10 ;
  le déclenchement du 17/11 n'a pas tourné, session inactive) : aucune
  étape de 1974 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1967_1976/1974/74_<N>.jpg`, `74_N` = profil ;
  demi-étapes `74_6a`, `74_8a`, `74_8b`, `74_19a`, et `74_21` = 21a ; 23
  fichiers, md5 tous distincts, titres vérifiés sur la planche). Non
  transcrits, faute de profil à km nommé : prologue de Brest, 6b
  (Harelbeke), 19b (Bordeaux) et 21b (Orléans), sans image ; 2 (`74_2` =
  profil d'un tour du circuit de Plymouth, 11,7 km, sans nom de lieu).
  Critères d'acceptation : ceux de 1975 (règle 4, longueurs contre
  stage_towns, classe OSM et nom de chaque candidat, nom seul et
  orthographes locales cherchés, altitude point par point et relief qui
  atteint l'altitude imprimée avant tout retrait, km peu lisibles tranchés
  à l'échelle, départs et arrivées à la main, contrôle à vélo sans tronçon
  en voiture évitable, tronçons suspects triés et notés, test d'invariant
  avec la paire réellement fautive localisée, circuits à l'entrée
  imprimée, source_url vérifiée contre l'image transcrite, audit Mireille,
  écarts en issue).
  Fait : 22 étapes ajoutées, 586 points dont 466 placés ; 19 étapes dans
  la tolérance, 3 hors, cause notée (4 : +5,8 % à vélo, +10,2 % en
  voiture, excédents cumulés ; 13 : −5,5 %, Camargue non placée et
  Palavas → Montpellier ; 19a : +6,6 %, Saint-Sever → Mont-de-Marsan) ;
  aucun tronçon en voiture. Transcription par trois agents ; géocodeur
  relu (Fleury-les-Aubrais et Soulom retirés, Saints-Geosmes, Forges de
  Syam, côte de Chaumont hors d'une rue de Brottes, allers-retours de
  Saint-Martin-aux-Champs et Sainte-Luce) ; arrivées de 11 (Serre
  Chevalier, non placée) et 17 (col du Tourmalet imprimé) tranchées.
  Audit Mireille : 3 écarts bloquants (départ de 17 à Soulan à 10,4 km
  par la route pour 5,5, « près X » non placés malgré la règle 5, le
  Keff) et 6 autres corrigés ; règles 5, 14 et 25 précisées ; écarts
  restants en issue #588.
- [x] Édition 1975 (routine quotidienne du 16/11/2026, tentative 1/10 ;
  les déclenchements des 14 et 15/11 n'ont pas tourné, session inactive) :
  aucune étape de 1975 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1967_1976/1975/75_<N>.jpg`, `75_N` = profil ;
  demi-étapes `75_1a`, `75_1b`, `75_9a` ; 22 fichiers, md5 tous
  distincts, titres vérifiés sur la planche). Non transcrits, faute de
  profil à km : prologue de Charleroi, 6 (contre-la-montre de Merlin-Plage)
  et 9b (contre-la-montre Fleurance → Auch) sans image, 22 (`75_22` = plan
  des rues de Paris, sans km). Critères d'acceptation : ceux de 1976
  (règle 4, longueurs contre stage_towns, classe OSM et nom de chaque
  candidat, nom seul et orthographes locales cherchés, altitude point par
  point et relief sondé avant tout retrait, départs et arrivées à la main,
  contrôle à vélo sans tronçon en voiture évitable, tronçons suspects
  triés et notés, test d'invariant avec la paire réellement fautive
  localisée, circuits au 1er passage placé à l'arrivée, source_url
  vérifiée contre l'image transcrite, audit Mireille, écarts en issue).
  Fait : 21 étapes ajoutées, 518 points dont 423 placés ; 18 étapes dans
  la tolérance, 3 hors, cause notée (2 : traversées urbaines, +6,5 % à
  vélo et +14,5 % en voiture ; 1b : −10,7 % à vélo, −0,8 % en voiture,
  routeur ; 9a : +7,7 %, Berthez → Grignols trop court au profil) ; un
  seul tronçon en voiture, inévitable (sommet du Puy de Dôme, 14).
  Transcription par trois agents, relectures au zoom (Dollon 161,5
  imprimé, Barcelonnette au km 0 de 16, côte de Thermes-Magnoac sans km) ;
  géocodeur relu (Ophain sur une rivière, Aubrac à Saint-Chély, Près
  Manage et Près Saint-Jean-de-Liversay sur d'autres lieux, Mont de
  l'Enclus au sommet) ; arrivées corrigées (Chantemerle, l'ancre était au
  sommet du Serre Chevalier ; Merlin-Plage, aussi départ de 1976/1) ;
  témoin d'altitude avec relief sondé. Audit Mireille : 3 écarts
  bloquants (Villemur retiré à tort, Villevieux lu 168 pour 166,
  tronçons d'Anderlecht sans note) et 5 autres corrigés ; règles 3, 14 et
  19 précisées ; APPRENTISSAGES n° 22 ; écarts restants en issue #584.
- [x] Édition 1976 (routine quotidienne du 13/11/2026, tentative 1/10) :
  aucune étape de 1976 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1967_1976/1976/76_<N>.jpg`, `76_N` = profil ;
  demi-étapes `76_5b`, `76_18a`, `76_18b`, `76_18c`, `76_22a`). Non
  transcrits, faute de profil à km : prologue, 3 et 5a (aucune image), 22b
  (`76_22b` = plan des rues de Paris, sans km). 22a : profil d'un tour du
  circuit des Champs-Élysées (« contre la montre individuel », 6 km), traité
  comme 1977/22a. Critères d'acceptation : ceux de 1977 (règle 4, longueurs
  contre stage_towns, classe OSM et nom de chaque candidat, nom seul et
  orthographes locales cherchés, altitude point par point, départs et
  arrivées à la main, contrôle à vélo sans tronçon en voiture, tronçons
  suspects triés, test d'invariant avec la paire réellement fautive
  localisée, circuits au 1er passage placé à l'arrivée, source_url vérifiée
  contre l'image transcrite, audit Mireille, écarts en issue).
  Fait : 23 étapes ajoutées, 586 points dont 473 placés ; 21 étapes dans
  la tolérance, 1 hors (17, contre-la-montre : −7,4 % à vélo, −6,3 % en
  voiture, cinq carrefours non placés), 1 non contrôlable (22a) ; un seul
  tronçon en voiture, inévitable (sommet du Puy de Dôme, 20). Les 23
  `source_url` sont identiques aux images transcrites (md5). Géocodeur
  relu (Morez et la Faucille aux points de 1977, Côte de Maîche, de Belvès
  et d'Auch retirées) ; reprises écartées pour l'époque (Pontarlier 1985,
  Nancy 1982, Bordeaux 1996) ; arrivées 18b (Lacanau-Océan) et 22a
  (Concorde) corrigées, arrivée 18c et départ 11 retirés ; témoin
  d'altitude sur chaque courbe (Brignoud, Le Malpas et Latour-de-Carol
  retirés, Briançon à la ville haute, Molitg aux Bains) ; Canaveilles
  placé aux Bains (aller-retour). Audit Mireille : 4 écarts bloquants
  (Corbeilles retiré à tort, Côte de Moutchic au bord du lac, tronçons
  5b et 19 sans note) et 5 autres corrigés ; règle 14 précisée ; écarts
  restants en issue #581.
- [x] Édition 1977 (routine quotidienne du 12/11/2026, tentative 1/10) :
  aucune étape de 1977 n'est encore transcrite. Profils de ledicodutour.com
  (`images/cartes_etapes/1977_1986/1977/77_<N>.jpg` — ici `77_N` est le
  profil, sans carte ; demi-étapes `77_5a`, `77_7a`, `77_13b`, `77_15a`,
  `77_22a`). Non transcrits, faute de profil à km : prologue (aucune image),
  5b (`77_5b` = plan du circuit de Bordeaux-Lac), 7b, 13a et 15b (aucune
  image), 20 (`77_20` = profil d'un tour du circuit de Dijon-Prenois, sans
  nom de lieu), 22b (`77_22b` identique à `77_22a` au md5 près, tour du
  circuit des Champs-Élysées). Critères d'acceptation : ceux de 1978
  (règle 4, longueurs contre stage_towns, classe OSM et nom de chaque
  candidat, altitude point par point, départs et arrivées à la main,
  contrôle à vélo sans tronçon en voiture, tronçons suspects triés,
  circuits au 1er passage placé à l'arrivée, source_url vérifiée contre
  l'image transcrite, test d'invariant, audit Mireille, écarts en issue).
  Fait : 21 étapes ajoutées, 587 points dont 441 placés ; 19 étapes dans
  la tolérance, 1 hors (12 : −10,1 % à vélo, −0,3 % en voiture, boucle de
  Charleroi), 1 non contrôlable (22a, tour de circuit) ; 0 tronçon en
  voiture. Géocodeur relu (centroïdes de communes déléguées, emprise
  ferroviaire de Morez, aire protégée de la Faucille, ruisseau de la Croix
  du Fraysse) ; Huez et Morgins aux points de 1978. Début de l'étape 2
  comprimé sur le profil (Seissan → Chélan). Audit Mireille : 7 écarts
  bloquants (Chélan, Castelnau-Magnoac et Monlong retirés à tort, Mareuil
  au centre de la commune nouvelle, Endarlatsa, Hacquegnies et le Mur de
  Grammont, Arraioz, Jauge et Pierroton introuvables à tort) et 7 mineurs
  corrigés ; règle 21 précisée ; reprises en issue #577.
- [x] Édition 1978 (routine quotidienne du 11/11/2026, tentative 1/10) :
  compléter l'édition, dont seule 1978/20 (lot Lorraine) est transcrite,
  sans y toucher. Profils de ledicodutour.com
  (`images/cartes_etapes/1977_1986/1978/78_Na.jpg` ; `78_N.jpg` est la
  carte de l'étape ; demi-étapes `78_1a`/`78_1b` et `78_12a`/`78_12b` ; md5
  tous distincts ; prologue sans profil publié, non transcrit).
  Critères d'acceptation : ceux de 1979 (règle 4, longueurs contre
  stage_towns, classe OSM **et nom** de chaque candidat, altitude point par
  point, départs et arrivées à la main, contrôle à vélo sans tronçon en
  voiture, tronçons suspects triés, circuits au 1er passage placé à
  l'arrivée, source_url vérifiée contre l'image transcrite, test
  d'invariant, audit Mireille, écarts en issue).
  Fait : 23 étapes ajoutées (20 inchangée), 621 points dont 469 placés ;
  16 étapes dans la tolérance, 7 hors avec leur cause notée et comparaison
  en voiture (1a, 2, 8, 14, 18, 21, 22) ; un seul tronçon en voiture (14,
  sommet du Puy de Dôme refusé par BRouter). Classe OSM et nom de chaque
  candidat relus (Gripp sur une rivière, corrigé aussi en 1986/13 ;
  Plainpalais, Boissey, Réaux, Morgins replacés). Départ de 15 à
  Chamalières non placé (départ fictif, hypothèse), 12a imprimé 148 km
  (stage_towns 158). Audit Mireille : 4 écarts bloquants (Huez à
  1 393 m, Saint-Germain-en-Laye en forêt, Mont de l'Enclus sur une
  commune, aller-retour gardé à Lussac) et 12 mineurs corrigés ; règle 14
  précisée ; reprises en issue #573.
- [x] Édition 1979 (routine quotidienne du 10/11/2026) : compléter l'édition,
  dont seules 1979/12 et 1979/13 (lot Lorraine) sont transcrites, sans y
  toucher. Profils de ledicodutour.com
  (`images/cartes_etapes/1977_1986/1979/79_Na.jpg` ; `79_N.jpg` est la carte
  de l'étape ; prologue `79_0a` = plan du circuit de 5 km sans profil, non
  transcrit ; étape 4, contre-la-montre par équipes Captieux → Bordeaux :
  carte seule `79_4.jpg`, sans km, non transcrite). Critères d'acceptation :
  ceux de 1980 (règle 4, longueurs contre stage_towns, classe OSM des
  candidats, altitude point par point, départs et arrivées à la main,
  contrôle à vélo sans tronçon en voiture, tronçons suspects triés,
  circuits au 1er passage placé à l'arrivée, source_url vérifiée contre
  l'image transcrite, test d'invariant, audit Mireille, écarts en issue).
  Fait : 21 étapes ajoutées (12 et 13 inchangées), 573 points dont 438
  placés ; 18 étapes dans la tolérance, 2 hors (7 et 24, cause notée et
  comparaison en voiture), 1 non contrôlable (11, aucun km imprimé) ; un
  seul tronçon en voiture (21, point du circuit refusé par BRouter).
  Classe OSM et nom de chaque candidat relus (Gennes, Moudon, Templeuve,
  Chantelouve replacés ; Houlgate, Tonnerre, Yffiniac, la Boisse,
  Beaufort d'abord retirés). Audit Mireille : 2 écarts bloquants (côte de
  Vernot au village, Huez à 1 393 m) et 5 « introuvables » placés ; règle
  21 précisée ; reprises en issue #569.
- [x] Édition 1980 (routine quotidienne du 09/11/2026) : compléter l'édition, dont
  seules 1980/2 et 1980/3 (lot Lorraine, PR #404) sont transcrites, sans y
  toucher. Profils de ledicodutour.com
  (`images/cartes_etapes/1977_1986/1980/80_Na.jpg` ; `80_N.jpg` est la
  carte de l'étape, `80_1b` le profil de la demi-étape 1b, `80_7b` celui de
  7b, `80_5b` le schéma des pavés de l'étape 5 ; md5 tous distincts ;
  prologue sans profil). Critères d'acceptation : ceux de 1981 (règle 4,
  longueurs contre stage_towns, altitude point par point, départs à la
  main, contrôle à vélo sans tronçon en voiture, tronçons suspects triés,
  circuits au 1er passage placé à l'arrivée, source_url vérifiée contre
  l'image transcrite, test d'invariant, audit Mireille, reprises en issue).
  Fait : 22 étapes ajoutées (1a, 1b, 4 à 22 ; 2 et 3 inchangées), 470
  points dont 379 placés ; 11 étapes dans la tolérance, 11 hors tolérance
  avec leur cause notée (comparaison en voiture) ; 0 tronçon en voiture.
  Géocodeur relu par classe OSM (Gripp sur une rivière, Sylvéréal sur un
  canal, Anéran sur un centroïde : corrigés), arrivées replacées
  (Schierstein, Bordeaux-Lac, Champs-Élysées, rue de la Tour ; Kongresshalle
  sous hypothèse). Audit Mireille : 2 écarts bloquants (arrivée de
  Montpellier reprise d'un hôtel de ville de 2011, aller-retour à Aiton)
  et 9 mineurs corrigés ; règles 21 et 22 précisées ; reprises en issue
  #561.
- [x] Édition 1981 (routine quotidienne du 08/11/2026, PR #558) : les étapes absentes du
  fichier, depuis les profils de ledicodutour.com
  (`images/cartes_etapes/1977_1986/1981/1981_N.jpg` — noms en `1981_N`, pas
  `81_N` ; `1981_1` est l'étape 1a, `1981_N` l'étape N−1 ensuite, `1981_12b`
  le schéma des pavés de l'étape 11, `1981_13` et `1981_14` les demi-étapes
  12a et 12b ; md5 tous distincts ; prologue et 1b sans profil publié).
  Critères d'acceptation : chaque nom imprimé est transcrit ; un nom au km
  douteux ou sans km reste présent non placé, avec une note (règle 4) ; la
  longueur du profil est comparée à stage_towns.json ; l'altitude est
  contrôlée point par point (règle 14) ; les départs sont vérifiés à la main
  (règle 25) ; le contrôle à ±5 % passe sur BRouter public sans tronçon en
  voiture (sauf inévitable, noté), chaque étape hors tolérance a sa cause
  notée ; chaque tronçon suspect et aller-retour est trié (règles 11, 17,
  20, 24) ; les circuits finaux sont en `circuit_km`, leur 1er passage au
  point de l'arrivée (règle 19) ; le test d'invariant passe ; l'audit
  Mireille est fait avant la fusion, ce qu'il laisse part en reprise avec
  une issue.
  Fait : 23 étapes sur 25 (prologue et 1b sans profil publié), 388 points
  placés sur 510, noms sans km gardés non placés (règle 4). Longueurs à 3 km
  près de stage_towns.json sauf 10 (258,5 pour 264) et 12b (133,8 pour 138).
  Contrôle à vélo sur BRouter public, 0 tronçon en voiture : 15 étapes dans
  la tolérance, 8 hors avec la comparaison en voiture et la cause notée —
  6 (−13,3 %, −12,9 %), 11 (−9,6 %, −3,7 % : boucles des pavés), 12b
  (−11,5 %, −1,4 %), 13 (−17,6 %, −8,8 % : boucles Beringen–Hasselt), 16
  (−15,4 %, −10,3 % : Salève non situé), 20 (−23,5 %, −23,1 %), 21 (−10,3 %,
  −7,5 %), 22 (−8,4 %, −6,8 %). Circuits finaux au 1er passage, au point de
  l'arrivée (2, 10, 12b, 19, 21, 22 ; 13 au 3e passage). Audit Mireille :
  source_url des étapes 13 à 22 décalés d'une image (erreur de construction,
  corrigée, règle 1 précisée) ; Narbonne-Plage, Villagrains, Bertem,
  Auneau, Heusden, Zolder, Cère, Brocas, Megève, La Redorte replacés,
  Verchaix retiré ; règle 21 précisée (point « ambigu » relu). Reprise :
  issue #557.
- [x] Édition 1982 (routine quotidienne du 07/11/2026, PR #554) : les étapes absentes du
  fichier, depuis les profils de ledicodutour.com
  (`images/cartes_etapes/1977_1986/1982/82_N.jpg`, 0 à 21, md5 tous
  distincts). Critères d'acceptation : chaque nom imprimé est transcrit ;
  un nom au km douteux ou sans km reste présent non placé, avec une note
  (règle 4) ; la longueur du profil est comparée à stage_towns.json ;
  l'altitude est contrôlée point par point (règle 14) ; les départs sont
  vérifiés à la main (règle 25) ; le contrôle à ±5 % passe sur BRouter
  public sans tronçon en voiture (sauf inévitable, noté), chaque étape
  hors tolérance a sa cause notée ; chaque tronçon suspect et aller-retour
  est trié (règles 11, 17, 20, 24) ; les circuits finaux sont en
  `circuit_km` (règle 19) ; le test d'invariant passe ; l'audit Mireille
  est fait avant la fusion, ce qu'il laisse part en reprise avec une issue.
  Cas connus avant transcription : 1982/5 (contre-la-montre par équipes
  Orchies → Fontaine-au-Pire) n'a pas été couru, profil prévu seulement ;
  1982/9 : un seul profil Lorient → Nantes annoté en rouge pour les
  demi-étapes 9a et 9b ; 1982/6 est un schéma des secteurs pavés.
  Fait : 20 étapes sur 22 (5 annulée, 9a/9b reportées en issue #552), 386
  points placés sur 484, noms sans km gardés non placés (règle 4).
  Longueurs imprimées contre stage_towns.json : à 3 km près sauf 4 (207
  pour 219), 6 (221,5 pour 233, schéma des pavés), 12 (243,5 pour 249), 17
  (244 pour 251) et 1 (un tour de 23 km sur 9). Contrôle à vélo sur BRouter
  public, 0 tronçon en voiture (cache persistant) : 11 étapes dans la
  tolérance, 7 hors avec la comparaison en voiture et la cause notée —
  0 (−36,1 %, −33 % : plan, boucle non transcrite), 3 (+5,4 %, +8,4 %),
  4 (−6,4 %, +0,7 % : boucle finale de Mouscron), 8 (−5,4 %, −3,0 %),
  14 (+14,8 %, +21,5 % : carrefours non situés), 19 (−5,4 %, −8,2 %),
  21 (−11,3 %, −7,3 %) ; 1 et 6 non contrôlables. Départs fictifs relus :
  1982/16 (1 120 m imprimés au km 0, non placé) et 1982/17 (km 0 à
  Rochetaillée) ; arrivées placées à Longwy-Haut et au point du départ
  (prologue). Audit Mireille : 1er passage de Châteaulin et arrivée de
  Binningen replacés, Laulet et Côte de Thorigny retirés, Broons à sa
  mairie, Givet et Le Reposoir notés, tronçons suspects triés étape par
  étape ; règles 19 et 21 précisées. Reprises : issues #552 et #553.
- [x] Édition 1983 (PR #547) : les 23 étapes (prologue, 1 à 22), absentes du fichier,
  depuis les profils de ledicodutour.com
  (`images/cartes_etapes/1977_1986/1983/83_N.jpg`, 468 px de large).
  Critères d'acceptation : chaque nom imprimé est transcrit ; un nom au km
  douteux ou sans km reste présent non placé, avec une note (règle 4 : ne
  jamais supprimer le nom) ; la longueur du profil est comparée à
  stage_towns.json ; l'altitude est contrôlée point par point (règle 14) ;
  les départs sont vérifiés (règle 25) ; le contrôle à ±5 % passe sur
  BRouter public sans tronçon en voiture, chaque étape hors tolérance a sa
  cause notée ; chaque tronçon suspect et aller-retour est trié (règles 11,
  17, 20, 24) ; les circuits finaux sont en `circuit_km` (règle 19) ; le
  test d'invariant passe ; l'audit Mireille est fait avant la fusion.
  Fait : 472 points placés sur 567 (dont 47 noms sans km ou au km
  illisible gardés non placés, règle 4). 1983/3 est un schéma des secteurs
  pavés, pas un profil : km au début de chaque secteur. Contrôlée à ±5 % sur
  BRouter public : 15 étapes dans la tolérance, 5 hors avec la comparaison
  en voiture et la cause notée — 1983/1 (−18,4 %, −12,6 % : boucles du
  Val-de-Marne), 1983/3 (−11,2 %, −7,9 % : schéma des pavés), 1983/4
  (+5,3 %, +9,1 %), 1983/14 (−5,8 %, −0,7 %), 1983/15 (−21,0 % : chrono du
  puy de Dôme) ; prologue et chronos 19 et 21 non contrôlables ; un seul
  tronçon en voiture, inévitable (route du puy de Dôme fermée, HTTP 400,
  comme 2023/9). Plusieurs profils sont plus courts que stage_towns.json
  (12 : −7 km, 13 : −9,5, 20 : −9, total 282 confirmé sur l'image), noté
  sans être tranché. Les refus 403 de BRouter en fin d'étape longue
  (1983/17) se contournent sans code : un ETAPEFORGE_DATA_DIR persistant
  garde en cache les tronçons déjà routés, le second passage ne redemande
  que les refusés.
  Audit Mireille : 1983/10, chiffres décalés d'un cran (Estarvielle 176,5,
  Peyresourde vers 182,5, Garin 189,5, Saint-Aventin 192, Bordères-Louron
  sans km) ; 1983/18, Joux-Plane 232,5 et Ranfolly 235 ; arrivée de
  1983/7 à la mairie de Saint-Pierre-d'Oléron (le point de stage_towns
  tombait à Saint-Georges-d'Oléron) ; 1er passage de 1983/22 sur les
  Champs-Élysées ; 1983/9 sans circuit final (1,5 km), arrivée de Pau
  ajoutée. Hors règles proposés : une note « mairie essayée sans gain » ne
  prouve rien — quand la ligne droite dépasse le profil, comparer d'abord
  le chiffre à la colonne voisine et l'ancre de stage_towns au nom imprimé ;
  1998/21 a le 1er passage au centre de Paris ; altitudes de 1983/20 à
  relire.
- [x] Édition 1984 (PR #545, contrôle à vélo PR #548) : les 24 étapes (prologue, 1 à 23), absentes du fichier,
  depuis les profils de ledicodutour.com
  (`images/cartes_etapes/1977_1986/1984/84_N.jpg`, 468 px de large).
  Critères d'acceptation : chaque nom imprimé est transcrit ; un nom au km
  douteux ou sans km reste présent non placé, avec une note (règle 4 : ne
  jamais supprimer le nom) ; la longueur du profil est comparée à
  stage_towns.json ; l'altitude est contrôlée point par point, un point par
  requête (règle 14) ; les départs sont vérifiés à la main (règle 25) ; le
  contrôle à ±5 % passe sur BRouter public, chaque étape hors tolérance a sa
  cause notée ; chaque tronçon suspect et aller-retour est trié (règles 11,
  17, 20, 24) ; les circuits finaux sont en `circuit_km` (règle 19) ; le
  test d'invariant de `test/placeSearch.test.js` passe ; l'audit Mireille
  est fait avant la fusion.
  En cours, non livré : 507 points placés sur 583 (24 étapes). Noms relus par
  géocodage inverse, altitude contrôlée sur l'état final, départs comparés
  à la mairie, profil relu contre l'image. Reste : le contrôle à ±5 % à
  faire à vélo (BRouter public en 403 ; `route_check` de 1984 en voiture, voir
  la réserve ci-dessus), puis les causes des étapes hors tolérance
  et le tri définitif, les tronçons suspects et allers-retours n'étant triés
  qu'en voiture. Hypothèses propres à cette transcription, pas des règles : côtes
  gardées routées au centre de leur commune à 25 m ou moins de l'altitude
  imprimée.
  Audit Mireille, corrections appliquées : `circuit_km` 120 en 1984/1, dont
  l'écart reste non résolu (−17,6 % en voiture) ; règle 19 précisée (un
  1er passage imprimé annonce un circuit sans seuil) ; 1984/21 relue à
  l'échelle (Anglefort non placé, Culoz et Artemare placés) ; arrivée de
  1984/23 sur les Champs-Élysées ; Ramponneau placé, Côte de Gagny non
  routée, mairies essayées et notes écrites. Trouvé en corrigeant :
  1984/5, Houssoy, Troissereux et Fouquenies décalés d'un cran (règle 3) ;
  1984/14, Recoules et Lapanouse imprimés 620 et 630, pas 820 et 830 (règle
  14). Altitudes : 507 points, un par requête, 0 échec, 7 écarts de plus de
  100 m tous notés.
  Contrôle à vélo terminé (03/11/2026) : 24 étapes remesurées sur BRouter
  public, 0 tronçon en voiture (les 432 tronçons de `route_check` étaient en
  voiture). Les refus 403 évités par un `ETAPEFORGE_DATA_DIR` persistant :
  un premier passage remplit le cache, le second ne redemande que les refus
  (aucun cette fois). 14 étapes dans la tolérance, 9 hors avec la
  comparaison en voiture et la cause notée — 1984/1 (−24,4 %, −17,6 %,
  cause non résolue), 1984/2 (+5,2 %, +6,1 %), 1984/3 (+11,4 %, chrono par
  équipes, écart de la source à Marly), 1984/4 (−9,6 %, +10,6 % : quatre
  points sur 83 km), 1984/7 (+7,7 %, +6,7 %, chrono), 1984/8 (−6,9 %,
  −3,9 % : rien entre Saint-Mars-la-Jaille et Nantes), 1984/16 (+10,9 %,
  +7,6 %, chrono de La Ruchère), 1984/18 (+5,3 %, +14,8 %), 1984/22
  (−6,7 %, +7,1 %, chrono) ; prologue non contrôlable. À vélo, les
  allers-retours vus en voiture disparaissent (Épinay, Lapanouse,
  Grospierres, Vaux-en-Beaujolais, Hénin-Beaumont → Lens) et Celliers →
  Doucy passe de 26,8 km (OSRM, sans route directe) à 10,2 pour 9,5 ;
  notes réécrites, tronçons suspects à vélo ajoutés (1984/10, 12, 20, 21),
  aller-retour incertain de 1984/23 noté.
- [x] Édition 1985 (PR #535) : les 23 étapes absentes (1985/8 est déjà transcrite
  dans le lot Lorraine, PR #404), depuis les profils de ledicodutour.com
  (`images/cartes_etapes/1977_1986/1985/85_NN.jpg`, 468 px de large,
  demi-étapes 18a et 18b). Critères d'acceptation : chaque nom imprimé
  dont le km est lisible sans doute est transcrit (un km douteux n'est pas
  repris) ; la longueur du profil est comparée à stage_towns.json ;
  l'altitude est contrôlée point par point (règle 14) ; le contrôle à ±5 %
  passe sur BRouter public, chaque étape hors tolérance a sa cause notée ;
  le test d'invariant passe ; l'audit Mireille est fait avant la fusion.
  Fait : 22 étapes sur 23, 478 points placés sur 536 (dont 22 noms
  imprimés sans km, gardés non placés, règle 4). 1985/3 (contre-la-montre
  par équipes Vitré → Fougères) n'est pas transcrite : l'image publiée
  pour elle est une copie exacte de celle de 1985/2 (même md5). Longueurs
  à 1 km près de stage_towns.json. Contrôlée à ±5 % sur BRouter public,
  0 tronçon en voiture (refus 403 remesurés plus tard) : 18 étapes dans la
  tolérance, 3 hors avec la comparaison en voiture et la cause notée —
  1985/6 (+9,9 %, +13,7 %, écart réparti), 1985/7 (+5,9 %, +9,6 %),
  1985/9 (−8,6 %, −6,6 % : le Champ du Feu, imprimé sans km de point) ;
  prologue non contrôlable. Arrivées au Larmont (sources citées), au stade
  de neige des Montagnes de Lans et au Haut du Lièvre. Trouvé en chemin :
  les demi-étapes prenaient les villes de la première de leur numéro
  (story 33.25, PR #534).
  Audit Mireille : Ribérac omis dans un groupe serré de 1985/20 et
  Villetoureix décalé d'un cran (33 → 35), rétablis ; Mareuil et
  Villagrains placés au village, pas au centre de la commune nouvelle ;
  entrée d'Aurillac retirée (ligne droite trop longue) ; « Consans » lu
  Gonsans ; côte de Passavant retirée ; mairies essayées (Mazingarbe,
  Ploërmel, Flers, Autruy-sur-Juine placés, Bègles noté) ; 1er passage des
  Champs-Élysées sur la ligne ; 22 noms sans km ajoutés non placés.
  Hors règles proposés : la consigne « un km douteux n'est pas repris »
  appliquée en supprimant le nom entier (la règle 4 dit de le garder,
  à rappeler dans la consigne de transcription) ; seuil d'un 1er passage
  sur la ligne (règle 19) ; 1er passage de 1998/21 au centre de Paris.
- [x] Édition 1986 (PR #423) : 23 étapes en ligne sur 23 (prologue de Boulogne-
  Billancourt non transcrit), 532 points placés sur 560 (491 sur 539 avant le tri 33.12). Contrôlée à
  ±5 % avant PR : 21 étapes dans la tolérance, 2 hors, affichées comme
  telles — 1986/1 (−36,5 %, contre-la-montre en boucles dans les
  Hauts-de-Seine : Bois-Colombes → Asnières 6 km au profil pour 1,6 km à
  vol d'oiseau, le parcours zigzague entre les communes) et 1986/2
  (+12,1 %, Viroflay → Versailles 2 km au profil pour 3,4 à vol
  d'oiseau : centre de commune loin du passage).
  Premier passage d'édition sous le contrôle par tronçon (33.11) —
  erreurs trouvées et corrigées : Côte du Châtelet placée au sud de
  Sablons, à contresens de l'étape — retirée (1986/19 de +8,9 % à
  −1,2 %) ; Huez placé au centroïde IGN de sa commune, dans la station
  de l'Alpe d'Huez. Relecture adverse : le premier correctif (point de
  la relation administrative Nominatim « Huez ») tombait lui aussi dans
  la station (géocodage inverse : avenue du Moulin, L'Alpe d'Huez) ;
  OSM n'a pas de nœud place=village pour Huez, le vieux village est
  donc placé à son église Saint-Ferréol (45,0774 ; 6,0533), avec une
  note, dans les 7 occurrences (1986/18, 1987/20, 1988/12, 1989/17,
  1990/11, 1991/17, 1992/14). Toujours en relecture : 1986/23 décalé
  d'un cran (Les Granges-le-Roi 154, Côte de Dourdan 158 ajoutée, La
  Forêt-le-Roi sans km imprimé, non placée) ; 1986/12, Col de
  Marie-Blanque ajouté au km 170 lu sur la graduation (chiffre non
  imprimé) — l'étape passe de +6,4 % à +2,0 %. Deux points notés « non
  placé » gardaient leurs coordonnées et restaient tracés et routés
  (La Forêt-le-Roi, Le Champ du Feu 1987/6) : coordonnées retirées ;
  1987/6 passe de −1,7 % à −5,7 %, hors tolérance, avec une note
  d'étape (détour du Champ du Feu non routé). Restent 23 tronçons
  signalés, centres de commune loin du passage ou boucles en ville,
  laissés tels quels. Circuits retirés de la mesure : Bordeaux (1986/11)
  et Champs-Élysées (1986/23). 29 tronçons routés en voiture (BRouter
  par intermittence), affichés. `check-itineraries` accepte désormais
  une étape seule (`1986/23`) en plus d'une édition.
- [x] 33.7 Entités administratives larges (trouvé sur 1989) : Bastogne
  placée sur son arrondissement (« county » OSM), 9,2 km au nord de la
  ville. Le rang « subdivision » de 33.6 couvre désormais aussi county,
  state_district, state, region, province, country (test, échoue sans le
  correctif, chaque type testé). Balayage des points Nominatim : 7 sur une entité large —
  Arlon (1980/3, 3,0 km), Bastogne, Charleroi (1989/4, 3,5 km), Audenarde
  (1992/6, 2,7 km), Ypres (1994/2, 2,5 km) recalés sur la ville ;
  Euskirchen inchangée (même point) ; Anvers (1996/2) retirée avec une
  note — le seul candidat compatible est le centre de l'arrondissement,
  le centre-ville est à 13 km de Schilde pour 8 km de profil. Remesure
  des éditions touchées : 1994/2 de −13,5 % à −12,0 %, 1996/2 de +2,2 %
  à −1,5 %, aucune étape ne change de verdict hors 1989.
- [x] 33.8 (PR #417) Arrivées « Paris (Champs-Élysées) » : l'ancre
  `stage_towns` de Paris (48,859 ; 2,347) est au Châtelet, à 3,3 km des
  Champs-Élysées ; les 8 arrivées transcrites (1989/21 à 1996/21) et les
  entrées sur le circuit (Concorde 1992/21, « Champs-Élysées » 1991-1996)
  en héritaient. Fait : arrivées et entrées sur l'avenue (Nominatim
  « Champs-Élysées, Paris », tourism, 48,87076 ; 2,30533) ou à la Concorde
  (même point qu'en 1989/21), sans `geocodeAs` désormais. Les tours du
  circuit final ne se routent pas d'un point au suivant : champ
  `circuit_km` (km de l'entrée sur le circuit, lu sur le profil), la
  mesure s'arrête au dernier point routable avant, sa part de l'étape se
  publie (test, y compris le chemin de `main()`). Posé sur les 7
  arrivées à Paris avec circuit et, après relecture adverse, sur 1989/3
  (circuit de Spa, km 211) et 1996/1 (boucle de 's-Hertogenbosch, km
  134). Effets : 1989/3 de −12,8 % à −4,7 % ; 1990/21 de −34,8 % à
  −8,4 % (la mesure s'arrête à Sèvres, l'entrée dans Paris n'étant pas
  placée) ; 1992/21 de −45,0 % à +3,3 % ; 1996/1 de −34,5 % à −16,9 % ;
  1991/22 de −1,9 % à −4,9 %, 1993/20 de −1,0 % à −3,8 %, 1994/21 de
  −6,6 % à −8,5 % (tronçon Issy → avenue désormais mesuré) ; 1995/20
  −33,4 % (cause ailleurs : Arpajon → Angervilliers, 36 km de profil pour
  13,5 km à vol d'oiseau, non tranché). 1989/21 (contre-la-montre
  Versailles → Paris, sans circuit) passe de −14,5 % à −18,6 % : le
  parcours chronométré suivait vraisemblablement les quais, le routeur
  coupe au plus court (cause D). Bilan sur les 179 étapes : 127 dans la
  tolérance (125 avant), 49 hors, 3 non contrôlables. Limite connue : la
  recherche par lieu ignore `circuit_km` (interpolation du km le long du
  circuit, inchangée).
- [x] 33.6 (PR #415) Candidat Nominatim « city_district » : le géocodage retient un
  point de commune déléguée (Bonneval, Les Vignes en 1990 ; relecture :
  aussi Tarcenay, Morez, Celliers, Noirterre) au lieu du village
  homonyme listé juste après. Même cause que Pontorson (33.3),
  mais par le chemin Nominatim, que `snapToTown` ne couvre pas. À faire :
  écarter ou déclasser ce type de candidat, puis remesurer les éditions
  déjà transcrites.
  Fait : une subdivision OSM (city_district, suburb, quarter,
  neighbourhood, borough) passe après tout autre candidat Nominatim
  compatible ; seule compatible, elle reste retenue. Une commune IGN
  trouvée par préfixe (autre commune) est au même rang qu'elle, pour ne
  pas la battre d'office (relecture adverse). Balayage des points
  Nominatim (≈ 670) : 69 sur une subdivision, 56 avec une localité
  homonyme, re-géocodés — 49 déplacés de 0,1 à 2,4 km (Belgique surtout :
  Stavelot, Spa, Theux, Wavre, Tournai… ; Vendeuvre-du-Poitou,
  Noirterre, Celliers en 1990), les autres revenus au même point faute de
  village compatible ; Vielsalm mise sur le candidat village de Nominatim
  (la relance ne la replaçait plus). Bug trouvé en relançant le géocodage :
  il replaçait les points retirés volontairement (Gravere, Artouste,
  arrivées de 1990 sans position sourcée) — un point `non-place` portant
  une note n'est plus jamais re-géocodé. Tests : chaque type de
  subdivision, commune IGN et col connu devant un village, préfixe contre
  subdivision, garde « non-place + note » — chaque mutation de ces règles
  fait échouer un test. La relance a aussi placé deux points jamais
  placés : Fischbach (1980/3), sur l'homonyme au sud de Diekirch, à
  contresens de l'étape (+19,9 %) — remise non placée avec une note ; Le
  Bourg-d'Oisans (1992/14), au village, même point qu'en 1990/11.
  Remesure (10 éditions changent ; 1992 et 2002 remesurées une 2ᵉ fois
  pour éliminer des tronçons routés en voiture, 0 désormais) : 110
  étapes dans la tolérance sur 155 contrôlées (111 avant). Entre 1992/6
  (−5,1 → −2,6 %) ; 1990/2 passe de +14,6 % à +8,0 % ; sortent 1995/7
  (−4,4 → −6,8 %, Spa replacée sur la ville, 2,2 km) et 1992/14 (+4,0 →
  +5,2 %, Le Bourg-d'Oisans désormais placé). Écarts affichés, pas
  ajustés.
- [x] 33.4 (PR #411) Contrôle à ±5 % des itinéraires (demande du 18/10/2026 : « 5 %
  max de tolérance ») : `scripts/check-itineraries.js` route l'itinéraire
  point par point et compare au kilométrage du profil, avec
  DIST_TOLERANCE_PCT (±5 %). Premier tronçon exclu (le km 0 est le départ
  réel, après la zone neutralisée). Décision de l'utilisateur : mesurer et
  afficher — l'écart s'affiche dans la recherche par lieu, jamais masqué.
  Mesure du 18/10 sur 115 étapes (après relecture adverse) : 63 dans la
  tolérance, 50 hors, 2 non contrôlables. La part de l'étape contrôlée est
  publiée et affichée (83 étapes contrôlées sur moins de 95 % de leur
  longueur — premier tronçon et extrémités hors calcul). **Limite de la
  mesure** : BRouter (vélo) a refusé 333 tronçons (HTTP 403), routés en
  voiture par OSRM ; 33 étapes mesurées surtout en voiture, signalé à
  l'affichage. Causes des écarts observées :
  départ réel hors du km 0, circuits finaux (Champs-Élysées), côtes et
  hameaux exclus du calcul (route coupée, écart négatif), et vraies
  erreurs de position — à corriger une à une (33.5).

- [x] 33.5 Tri des étapes hors ±5 % (18/10/2026, PR #413) : `check-itineraries
  --legs` liste les tronçons suspects ; deux analyses ont classé chaque
  étape (A position fausse, B km mal transcrit, C circuit/points espacés,
  D routeur) — aucun cas B. 25 corrections (24 déplacements, 1 retrait),
  chacune sourcée et re-routée : cols jamais placés (Jaizkibel, Wettstein), centroïdes de
  commune au lieu du bourg (≈ 15 villes), Val-d'Isère à 2,5 km du village
  (1996/8 de +70,8 % à la tolérance), col de la Grosse Pierre au km 164
  de 1979/13 (était le col du Haut de la Côte ; la fiche nomme les deux
  cols au même km 164 sous un seul symbole, le pic à 955 m est la Grosse
  Pierre — le Haut de la Côte, 799 m, reste nommé ici mais n'est pas
  placé : un second point au même km fausserait le routage), Gravere
  (1996/10) retiré faute de position vérifiée — l'étape passe de +11,6 %
  à −0,1 %, surtout grâce au retour de BRouter (12 tronçons voiture → 0),
  les deux effets non séparés. stage_towns.json : 6
  occurrences fausses de Val-d'Isère et Villeneuve-sur-Lot corrigées.
  Mesure après tri, 1991 comprise : 137 étapes, 96 dans la tolérance, 39
  hors, 2 non contrôlables ; 11 tronçons sur 1 615 routés en voiture
  (BRouter de nouveau disponible). Les 39 restantes sont des causes C
  (circuits finaux, côtes et hameaux exclus du calcul qui coupent la
  route) ou D (détours du profil vélo ; 1995/4 : pont de Normandie
  interdit aux vélos) — pas d'erreur de donnée trouvée, écart affiché.
- [x] 33.16 (PR #468) Examen des pistes Wikidata, villes (`docs/WIKIDATA-RECOUPEMENT.md`,
  34.1) — critères : chacune des 41 lignes de villes signalées (32 villes
  distinctes, à plus de 10 km de la ville Wikidata) est classée « homonyme
  chez nous » (position corrigée dans `stage_towns_overrides.json`, source
  citée, étapes voisines re-contrôlées), « erreur ou date décalée côté
  Wikidata » (laissée, cause notée) ou « lieu de départ réel distinct de la
  ville-étape » (ex. 1903/1, Montgeron près de Villeneuve-Saint-Georges :
  à sourcer avant toute décision) ; aucune correction sans source
  (règle 12). Curation de données : CI verte, pas de relecture adverse
  dédiée (règle 11). Fait : classement dans `docs/WIKIDATA-EXAMEN.md`,
  17 lignes corrigées (Wikipédia cité par entrée), rapport régénéré de 41
  à 24 lignes, 1993/16 recontrôlée (inchangée, −1,8 %). Les distances et
  les dates, d'abord comptées dans cette story, passent en 33.17.
- [x] 33.17 (PR #470) Tri des 16 écarts de distance et des 28 dates décalées du
  recoupement Wikidata — critères : chaque ligne classée « notre donnée
  fausse » (corrigée, source citée), « Wikidata faux » (laissée, cause
  notée) ou « non tranché » (deux sources qui divergent, les deux citées) ;
  aucune correction sans source (règle 12) ; curation, pas de relecture
  adverse dédiée. Fait : classement dans `docs/WIKIDATA-EXAMEN.md`,
  fr.wikipedia en troisième source — distances : 8 fausses chez nous, 5
  côté Wikidata, 2 non tranchées, 1998/12 gardée (distance courue) ;
  dates : 15 fausses chez nous, 13 côté Wikidata. La correction, faute de
  mécanisme pour une distance ou une date officielle, passe en 33.19.
- [x] 33.19 (PR #471) Corrections officielles sourcées appliquées à l'import — un
  fichier de données (`pipeline/data/official_corrections.json`) porte,
  par « édition/étape », une distance, une date ou une ville de départ
  ou d'arrivée corrigée, chacune avec sa source ; critères : appliqué par
  l'import d'édition (`pipeline/wikipedia.js`, le tableau Wikipédia lu en
  direct) et par `scripts/build-stage-towns.js` ; une entrée sans source
  est refusée (test) ; la valeur Wikipédia d'origine reste visible
  quelque part (note de l'étape, ou champ de l'export), jamais effacée en
  silence (règle 12) ; les 8 distances et 15 dates « notre donnée fausse »
  de `docs/WIKIDATA-EXAMEN.md`, plus 1984/6 (Cergy-Pontoise, 33.18),
  saisies ; changement de code, donc relecture adverse.
- [x] 33.18 (PR #469) Libellé faux pris à un lien Wikipédia : 1984/6 part de
  « Louvroil » parce que en.wikipedia écrit `[[Louvroil|Cergy-Pontoise]]`
  — critères : `stage_towns_overrides.json` accepte un `label` facultatif
  par occurrence, refusé par libellé (testé, `applyOverrides`, réapplication
  sans effet) ; 1984/6 départ devient Cergy-Pontoise, source citée
  (arrivée de 1984/5, Wikidata) ; recherche dans les 113 tableaux
  en.wikipedia des liens dont le texte ne nomme pas la cible (liste dans la
  PR) ; le parseur (`pipeline/wikipedia.js`) n'est pas changé : préférer le
  texte affiché aurait déplacé 10 autres cellules, souvent à tort (1976,
  `[[Pla d'Adet|Saint-Lary-Soulan]]` : arrivée au sommet renvoyée dans la
  vallée) ; changement de code, donc relecture adverse.
- [x] 33.20 (PR #474) Règle 18 (nom par nom) sur 1987/1, 1987/2, 1987/3 et 1987/20,
  restée à faire après 33.12 — critères : chaque profil relu sur
  agrandissement (tiers ×4,5, sixièmes ×5) contre la transcription ; tout
  nom omis ajouté avec son km, placé seulement si une recherche bornée le
  trouve et qu'il est compatible avec ses voisins à vol d'oiseau (règle 7),
  sinon noté ; entrées de circuit final déclarées (règle 19) ;
  `check-itineraries --write --legs` sur les étapes touchées, sur un
  passage BRouter (`car_legs` à 0), chaque tronçon suspect trié (règle 20 :
  contre-test voiture avant « cause non établie ») ; curation de données
  pure, sans relecture adverse dédiée (CLAUDE.md, règle 11).
  Fait : 1987/1 (étape en ligne, et non contre-la-montre comme le disait
  sa note — en.wikipedia « Plain stage ») passe de 5 à 17 noms (12 ajoutés, dont 9
  placés par recherche bornée dans Berlin-Ouest ; 2 points jusqu'ici non
  placés le sont), Berliner Strasse (homonyme non
  tranché) et Boenig-Strasse (introuvable) notés, circuit final au 1er
  passage (km 97,5) ; contrôlable pour la première fois : −6,4 % — le
  tronçon Astern Platz → Mohriner Allee est un écart du routeur vélo
  (13,2 km en voiture pour 13,5). 1987/2 passe de 4 à 10 noms (6 ajoutés, tous placés), carrefour
  Potsdamer Chaussee / Ritterfelddamm placé sur le nœud OSM commun
  (Overpass), Spandau retiré (vieille ville incompatible, 5,6 km pour 4) :
  de −33,1 % à −1,2 %. 1987/3 : « Theodor Heuss Strasse (1er passage) »
  (km 207,5) ajouté, circuit final déclaré, libellés de départ et
  d'arrivée restaurés ; −5,6 % sur 85 % de l'étape. 1987/20 : aucun nom
  omis — « Hewlett-Packard » est le nom du sprint d'Eybens, pas un lieu.
- [x] 33.21 (PR #479) Ancre « Luchon » de `stage_towns.json` au centre de
  la commune, 5,6 km au sud-est de la ville et à 1 198 m au MNT (ville à
  629 m), sur 76 départs et arrivées (1910-1998) — trouvée par le contrôle
  de 1998/10 (col de Peyresourde → Luchon : 22,0 km routés pour 15,5).
  Critères : position vérifiée dans `stage_towns_overrides.json` avec sa
  source ; les 76 occurrences, et elles seules, déplacées (diff sémantique
  du fichier) ; `npm test` vert. Position : celle de « Bagnères-de-Luchon »
  (même ville, recalée en 33.10).
- [x] 33.22 (PR #498) Balayage des ancres hors IGN de `stage_towns.json` : le recalage
  sur le bourg OSM de 33.10 ne vise que les communes IGN ; 298 positions
  géocodées autrement (135 `geocode+nominatim`, 113
  `geocode-pays+nominatim`, 38 `nominatim`…) n'ont pas été recalées, et
  Luchon (33.21) montre qu'une relation de commune peut y donner le
  centre géographique. Critères : liste des positions à 3 km ou plus de
  leur localité OSM, chacune vérifiée (altitude MNT, voisins), corrections
  dans `stage_towns_overrides.json` avec source ; si le générateur change,
  relecture adverse.
  Fait (issue #497) : 299 positions distinctes ; 17 à 3 km ou plus de la
  localité OSM homonyme la plus proche, dont 8 sans erreur — l'homonyme est
  simplement ailleurs (West Berlin, Mont Saint-Michel, Hautacam, Felsberg,
  Puy Mary, Zeeland, La Défense, La Plagne : sites ou régions, pas des
  localités). 83 sans homonyme OSM (cols, stations, sites) : les 11 villes
  de la liste au nom ancien ou fusionné contrôlées aussi par géocodage
  inverse. Corrigées, chacune par géocodage inverse et MNT : Chamonix
  (12 occurrences, ancre à 2 271 m sur le massif), Escaldes-Engordany
  (2 122 m), Aime (1 743 m, commune nouvelle), Cuneo (centre de la
  province, 7,7 km), Colombey-les-Deux-Églises (sur Biernes), Rochefort
  (Éprave), Cosne-sur-Loire (Saint-Père), Livarot (commune nouvelle),
  Valkenburg (Berg en Terblijt) ; par occurrence, arrivées sourcées au
  Bettex (2016/19) et à Avoriaz (2010/8, le départ 2010/9 reste à
  Morzine). Vol d'oiseau des 26 étapes touchées : toutes sous 90 % de la
  longueur officielle. Générateur inchangé : pas d'agent dédié.
- [x] 33.23 (PR #480) Reprise de 1992 sur BRouter auto-hébergé, avec les
  règles 17, 20 et 24. Critères : 0 tronçon en voiture ; chaque
  aller-retour corrigé ou noté avec sa mairie ; chaque « cause non
  établie » passée au contre-test voiture. Fait : Livet (1992/15) placé au
  village, comme en 1997 et 1998 — le centre de la commune, près de
  Rioupéroux, raccourcissait Livet → Gavet de 3 km et cachait une partie
  de l'écart (+5,1 % → +7,0 %, règle 24) ; La Garde et Roubaix : point à
  la mairie, aller-retour noté (règle 17) ; Col de Wettstein → Schlucht :
  17,1 km en voiture pour 17 au profil, c'est le routeur vélo (règle 20) ;
  1992/15 et 1992/18 : « cause non établie » remplacée par le contre-test
  voiture (profil plus court que la route). Résultat : 16 étapes dans la
  tolérance, 4 hors (7, 8, 15, 18), toutes notées. Limite : les points de
  1992 ne portent pas leur altitude imprimée, le contrôle d'altitude
  (règle 14) n'a pas pu être rejoué.

- [x] 33.24 (issue #517, PR #518) Points placés à la main notés `ambiguous` : la
  recherche par lieu ne connaît que `ambigu`, et 118 points
  (éditions 2002 et 2005 à 2015) passaient pour sûrs. Critères : un résultat dont
  le point le plus proche est `ambiguous` affiche « position du point
  approchée », texte distinct de l'homonyme possible ; le test
  d'invariant de `stage_itineraries.json` refuse une valeur de
  `confidence` inconnue ; test vérifié en échec sans le correctif.
  Fait : `GEOCODE_WARN` reçoit `ambiguous` (« position du point approchée,
  voir la note de l'étape ») ; test d'invariant : valeurs permises
  {ok, ambigu, ambiguous, non-place}, et chacune des valeurs incertaines a
  son avertissement (le test échoue si l'une manque, relecture adverse).
  Vérifié à 1440 et 375 px sur la recherche « Mauvezin » (2015/11).
- [x] 33.25 (PR #534) Demi-étapes : `geocode-itineraries.js` et `check-itineraries.js`
  prenaient, pour une clé « 18b », la première étape 18 de
  stage_towns.json (trouvé en transcrivant 1985 : 1985/18b, Laruns → Pau,
  recevait les villes de 18a, Luz-Saint-Sauveur → Aubisque, et Laruns, le
  col d'Aubisque et Gourette restaient non placés). Critères : la clé
  d'itinéraire désigne l'étape de même libellé `stageLabels()` (a, b, c
  dans l'ordre, convention de la recherche par lieu) ; une clé suffixée sur
  un numéro non scindé reste ramenée à son numéro ; une clé sans suffixe
  sur un numéro scindé n'a aucune ancre plutôt que la mauvaise ; test
  vérifié en échec sans le correctif ; aucune étape déjà transcrite ne
  change d'ancres (toutes les clés actuelles ont leur libellé exact).
  Fait : `townsStageFor()` (pipeline/placeSearch.js) partagé par les deux
  scripts ; aucune des 861 étapes transcrites ne change d'ancres
  (comparaison ancienne/nouvelle recherche). Relecture adverse : aucun
  défaut ; fragilité relevée (une clé nue dont le numéro deviendrait scindé
  à une régénération de stage_towns.json perdrait ses ancres sans bruit),
  fermée par un test d'invariant : chaque clé de stage_itineraries.json
  désigne une étape de stage_towns.json.
- [x] 33.26 (issue #544, PR à numéroter) Col de la Core sur le terrain de loisirs en 1998/11, 2002/12,
  2004/13, 2015/12 et 2021/16 (règle 21) — critères : point au col, comme 2011/14 ;
  les cinq étapes remesurées ; test d'invariant vert. Fait, en voiture quand
  BRouter refuse (`car_legs` publié) : à remesurer à vélo avec 1984.

- [x] 33.39 (issue #1174, demande de Cédric du 30/12/2026) 1903, étapes 5 et 6 :
  lieux de passage repris des tableaux « Distances et points de contrôle » des
  pages d'étape de Wikipédia FR. CA : tous les lieux à km du tableau dans
  `historic_routes.json`, avec ce km, la source citée et une position (Chouzé,
  que la page dit évité, et La Ronde, sans km, écartés avec leur motif) ; Niort,
  La Flèche, Le Mans et Nogent-le-Rotrou retirés ; écart remesuré au BRouter
  public et affiché avec l'ancien. Résultat : étape 5 à 454,2 km pour 425
  (+6,9 %, +0,8 % avec l'ancien parcours, qui tombait juste sur des lieux non
  cités) ; étape 6 à 492,2 km pour 471 (+4,5 %, −17,0 % avant), tracée jusqu'à
  Ville-d'Avray (km 462, soit +6,5 % sur cette base). Audit : Chartres était
  placée à la mairie de Lucé, corrigé ; points relus contre les communes de
  geo.api.gouv.fr (hors communes fusionnées, seul écart restant : les Quatre
  Pavillons, rendus à Cenon, à la limite de Lormont). Ces étapes ne sont pas versées dans
  `stage_itineraries.json` : ce fichier et ses textes sont réservés aux profils
  officiels (pas de tracé publié ni de communes traversées pour 1903).

## Epic 34 — Idées venues d'autres dépôts (veille du 18/10/2026)

Veille open source (dépôts clonés, licences et derniers commits relevés,
Wikidata interrogé en direct). Seul le code MIT/BSD/Apache peut être repris
avec attribution ; AGPL/GPL (Dreeve, Endurain, FitTrackee, wanderer,
GoldenCheetah) : idées seulement.

Actionnables sans décision :
- [x] 34.1 (PR #464) Départs/arrivées par identifiant Wikidata (CC0, 2 428 étapes
  1903→2026, ville de départ P1427, d'arrivée P1444, distance P3157) pour
  recouper `stage_towns.json` : supprime les homonymes à la source —
  critères : `scripts/wikidata-crosscheck.js` interroge Wikidata édition par
  édition (étapes reliées par P361 à l'édition, libellé anglais exact ;
  User-Agent identifié, 1,5 s au moins entre deux requêtes, une nouvelle
  tentative sur 429/5xx, cache disque sans réponse vide) ; apparie par les
  villes (départ et arrivée à 10 km près) le même jour puis à ±2 jours —
  une date décalée est signalée comme telle, pas comme un homonyme — puis,
  à défaut, par date et distance la plus proche (demi-étapes, clés 13a/13b) ;
  signale sans rien modifier (règle 12) les villes placées à plus de 10 km
  de la ville Wikidata, les distances à plus de 5 % et 1 km, les dates
  décalées et les étapes sans correspondance ; rapport
  `docs/WIKIDATA-RECOUPEMENT.md` (118 éditions, aucune erreur de requête :
  41 lignes de villes pour 32 villes distinctes, 16 distances, 28 dates
  décalées, 0 sans correspondance) ; comparaison pure testée sans réseau
  (`test/wikidataTowns.test.js`). L'examen des pistes est la story 33.16.
- [x] 34.2 (PR #465) Calques IGN historiques (Carte 1950 `GEOGRAPHICALGRIDSYSTEMS.MAPS.SCAN50.1950`,
  état-major `…ETATMAJOR40`, photos aériennes 1950-1965) dans l'éditeur et la
  fiche — couches relevées dans le GetCapabilities ; licence à confirmer
  couche par couche. — critères : un sélecteur de fond sur la carte de la
  fiche et de l'éditeur propose le plan IGN actuel, OpenStreetMap et les
  trois fonds historiques (carte 1950 SCAN 50, carte de l'état-major
  1820-1866, photos aériennes 1950-1965), étiquetés « France » : leurs
  tuiles sont blanches ou absentes ailleurs ; sur la fiche, ils ne sont
  proposés que dans la boîte englobante `inFrance` (grossière : Barcelone ou
  Bruxelles y entrent), OSM par défaut hors de cette boîte ; identifiants,
  matrices de tuiles (PM_3_15, PM_6_15, PM_0_18, d'où `minZoom` 3, 6 et 0)
  et formats relevés dans le GetCapabilities de data.geopf.fr le
  20/10/2026 ; licence lue dans la fiche CSW de chaque couche
  (IGNF_SCAN-50-HISTO, IGNF_SCAN-EM-40K, IGNF_BD-ORTHO-HISTO : Licence
  Ouverte / Open License, aucune restriction d'accès) ; attribution avec
  lien vers la fiche de la couche et vers la licence (la Licence Ouverte
  demande source et date de mise à jour, ou un lien vers la source) ; une
  tuile réelle de chaque couche répond 200 (`test/historicLayers.test.js`,
  vérification Playwright avec les vraies tuiles).
- [x] 34.3 (PR #463) Heatmap géographique de toutes ses traces (idée derive / VeloViewer)
  — critères : `GET /api/traces/lines` renvoie le tracé simplifié (au plus
  400 points, `[lat, lon]`) de chaque trace importée (`tracks.router =
  'trace'`, comme le bilan) et écarte une trace au geojson illisible sans
  faire échouer la carte ; la section Exploration de Mes traces superpose
  toutes les traces en trait semi-transparent (les routes souvent
  parcourues foncent), infobulle échappée nom + date ; carte masquée sans
  trace ; pas de débordement à 390 px (`test/traceLines.test.js`,
  vérification Playwright). Pas une vraie heatmap par densité (pas de
  nouvelle dépendance) : superposition d'opacités.
- [x] 34.4 (PR #461) Nombre d'Eddington (distance et D+) dans le bilan (idée
  geo-activity-playground, MIT) — critères : deux tuiles du bilan de Mes
  traces donnent le plus grand E tel qu'au moins E jours roulés atteignent
  E km (distance) et E × 100 m (D+, tranche choisie ici et écrite dans le
  libellé, pas une norme), avec les jours qui manquent pour le palier
  suivant ; calcul sur les totaux par jour déjà fournis par
  `/api/traces/summary` (plusieurs sorties le même jour s'additionnent) ;
  valeurs absentes ou négatives ignorées, jamais comptées comme 0
  (`test/eddington.test.js`, vérification Playwright 1280 / 390 px).
- [x] 34.5 (PR #462) Indice FIETS à côté de la catégorie approchée (formule publique ;
  bonus d'altitude à trancher par un test) — critères : la fiche d'une côte
  affiche « indice FIETS » = H² / (D × 10) + max(0, (sommet − 1000) / 1000),
  H et D en mètres (`EFProfile.fietsIndex`) ; forme donnée par Runalyze
  (vérifiée sur runalyze.com/help/article/climb-score), le plancher à 0 du
  bonus sous 1000 m est un choix du dépôt ; d'autres variantes du bonus
  (T / 1000, partie entière) sont citées par la veille mais non
  revérifiées à la source ; formule affichée en infobulle, pas présentée
  comme officielle ; H pris sur le profil lissé (blocs de 1 km), pas sur
  le maximum brut du sommet ; donnée manquante ou côte qui ne monte pas : pas d'indice
  (jamais 0 m supposé) (`test/fietsIndex.test.js`, vérification Playwright).
  Au passage : score, indice d'irrégularité, points et facteur de fatigue
  de l'indice de douleur à la virgule décimale (oubli de la 35.19).
- [x] 34.6 (PR #466) Profil coloré par surface et par FC (données déjà présentes) —
  critères : au pied du profil de la fiche, une bande « Rev. » colore les
  tronçons non revêtus, non revêtus présumés et pavés (`track.surfaces`),
  une bande « FC » colore chaque portion selon sa zone de FC (Z1 à Z5,
  FC max saisie ; rien sous Z1 ni sans FC) ; teinte unique du clair au
  foncé pour les zones (grandeur ordonnée), couleurs distinctes pour les
  revêtements ; infobulle par portion, légende en texte sous le profil
  (jamais la couleur seule) ; bande absente sans donnée ; redessinée quand
  la FC max change (`test/profileStrips.test.js`, vérification Playwright
  1280 / 390 px sur une trace avec FC et revêtements).
- [x] 34.7 (PR #467) Zones de confidentialité autour du domicile dans les exports et
  mini-sites de traces (idée geo-activity-playground) — critères : jusqu'à
  5 zones (latitude, longitude, rayon de 100 à 5000 m), réglage de
  l'instance comme la FC max (`PUT /api/profile`, admin seul en mode
  public ; un champ absent est laissé tel quel, aucun champ → 400) ; les
  points d'une trace importée situés dans une zone sont retirés des exports
  JSON, GPX, TCX, KML, HTML autonome, du roadbook, du mini-site, de l'export
  et de la carte d'une édition à laquelle la trace est rattachée, du site
  statique (`scripts/build-site.js`) et de la carte « Toutes mes traces »,
  ainsi que les côtes, descentes, faux-plats et lignes du km par km qui
  recouvrent une portion masquée, et la commune de départ (`city_hint`)
  si le départ est masqué ; une zone stockée invalide est écartée seule,
  un réglage illisible fait retirer tous les points (jamais publier faute
  de savoir) ; les étapes historiques ne sont pas touchées ; la trace reste complète en base et dans la fiche de
  l'application ; formulaire « Confidentialité » dans Mes traces
  (`test/privacyZones.test.js`, vérification Playwright 1280 / 390 px).
  Limites, écrites ici : couper la trace révèle le bord de la zone, pas
  son centre ; en mode public, tout compte connecté voit encore la trace
  entière dans l'application (traces partagées par l'instance, sans
  propriétaire).

En attente de décision (proposées, non commencées) :
- 34.8 « Sur les traces du Tour » : part d'une étape historique déjà roulée,
  cols du Tour gravis (périmètre).
- 34.9 Tuiles explorateur z14 / plus grand carré (revient sur un choix noté
  dans `archives.js`).
- 34.10 Listes personnelles (« cols à faire »), alertes d'entretien du
  matériel, bilan annuel, charge d'entraînement TRIMP (choix du modèle).
- 34.11 Relief Mapterhorn hors de France (architecture, licences des données).
- 34.12 Nouvelles sources admises pour la curation : Gallica (*L'Auto*,
  itinéraires horaires d'avant 1950), itinéraires horaires ASO republiés par
  les collectivités (≥ 2010), LeTourDataSet (données issues de letour.fr,
  contraire à la règle actuelle du README).

## Epic 35 — Correctifs de la revue globale du 19/10/2026

Revue globale de `main` f0dd08e : chasse aux bugs backend/pipeline, QA
Playwright (desktop 1280×800, mobile 390×844), 37 personas. 908 tests verts
au moment de la revue : aucun des bugs ci-dessous n'était couvert. Chaque
story commence par un test qui échoue sans le correctif, et se termine par un
grep du même motif sur tout le dépôt (règles 1 et 10).

- [x] 35.1 (PR #439) Robustesse serveur — critères : deux inscriptions simultanées du
  même email donnent 200 + 409 sans arrêter le process (`/register` et
  `/login` passent par `wrap()`) ; un cookie voisin mal encodé (`other=50%`)
  ne donne plus 500 ; un waypoint hors [-90, 90] × [-180, 180] est refusé en
  400 à la création et à la modification, comme à l'import de sauvegarde ; un
  point de trace (GPX, FIT, Strava, Suunto) hors bornes est écarté ; une
  génération sur un waypoint déjà en base hors bornes échoue proprement au
  lieu de saturer la mémoire ; un clic sur une copie du monde dans l'éditeur
  donne une longitude ramenée dans [-180, 180) (`test/authRobustness.test.js`,
  `test/backupBounds.test.js`).
- [x] 35.2 (PR #443) Parseur GPX linéaire — critères : 60 000 `<trkpt>` jamais fermés
  (~1,8 Mo) et 200 000 `<name>` jamais fermés se lisent en moins de 2 s (avant :
  920 Ko figeaient le serveur 8,2 s) ; `lon` avant `lat`, guillemets simples et
  espaces autour de `=` sont acceptés ; la balise fermante d'un point n'est
  jamais cherchée au-delà du point suivant ; restent linéaires (< 2 s pour
  ~1 Mo) des `<trkpt ` sans `>`, un `<time>` non fermé suivi d'espaces, des
  commentaires non fermés ; `data-lat` n'est pas lu comme `lat`, seule une
  valeur décimale simple est acceptée, un point commenté ou en CDATA n'est
  pas un point (`test/parseGpxLinear.test.js`).
- [x] 35.3 (PR #440) Réimport d'une année — critères : un tour personnalisé de la même
  année n'est jamais supprimé (`is_custom = 0` dans la recherche) ; l'API
  refuse en 409 de réimporter une édition qui a des étapes générées ou en
  génération, sans rien effacer, sauf `replace: true` ; l'interface (bouton,
  vignettes mythiques, « défi du jour ») affiche le refus et un bouton
  « Réimporter quand même » à double confirmation ; le contrôle est refait
  dans la transaction qui supprime (une génération lancée pendant l'appel
  Wikipédia fait refuser l'import) ; le bouton « Importer toutes les
  éditions » laisse ces éditions intactes et les compte à part (`skipped`),
  tandis que le catalogue complet (`import-all-and-generate.js`) et la démo
  gardent le remplacement intégral pour reprendre une curation modifiée ;
  le message de l'interface est annoncé (`aria-live`) ; une année non
  entière (1903.7) est refusée en 400 (`test/reimportGuard.test.js`,
  vérification Playwright). La CLI et `agent-curate-stage.js` gardent le
  remplacement explicite.
- [x] 35.4 (PR #441) L'éditeur conserve la provenance des waypoints — critères :
  renommer une étape curée depuis l'éditeur garde à l'identique `source`,
  `altitude_hint_m`, `bonus_sec`, `country_hint` et `region_hint` de chaque
  point (POST et PUT écrivent tous ces champs, `bonus_sec` validé en liste
  de secondes) ; retaper le libellé d'un point efface sa provenance ; un PUT
  refusé en 400 n'écrit plus rien (validation avant écriture, transaction) ;
  choisir un tour dans l'éditeur n'est plus refusé (`edition_id` envoyé en
  nombre) (`test/waypointProvenance.test.js`, vérification Playwright).
- [x] 35.5 (PR #442) Arithmétique de l'altitude — critères : le « D+ cumulé » du
  dernier km égale le D+ de l'étape (segment à cheval sur deux km réparti au
  prorata ; démo : Paris → Lyon 1 592 m pour 1 592, contre 1 193 avant) ; un
  échantillon sans altitude n'est plus exporté à 0 m (GPX `<ele>` et TCX
  `<AltitudeMeters>` omis, KML `lon,lat` et tracé laissé au sol) ; une trace
  aux altitudes toutes aberrantes passe par les fournisseurs au lieu d'un
  profil à 0 m ; `fillNearestValid` prend vraiment le voisin le plus proche
  et refuse un tableau entièrement vide (`test/kmanalysisAscent.test.js`,
  `test/importTrackSentinel.test.js`, `test/exports.test.js`,
  `test/elevationGaps.test.js`).
- [x] 35.6 (PR #447) Validation des longueurs et des valeurs — critères : POST/PUT
  /api/stages refusent en 400 un nom ou un statut de plus de 200 caractères,
  un type de plus de 40, un libellé de waypoint de plus de 200, une date qui
  n'est pas un jour AAAA-MM-JJ réel (« 2026-02-30 » compris ; vide = pas de
  date), un `kind` hors start/via/col/sprint/finish, un `edition_id`
  inexistant (violation de clé étrangère en 500 avant) ; `?name=a&name=b`
  à l'import GPX/FIT et une ligne null dans une sauvegarde donnent 400 au
  lieu de 500 (un nom de fichier long est tronqué à 200, pas refusé) ; nom
  d'édition borné à 200 ; champs de l'éditeur en `maxlength`
  (`test/inputValidation.test.js`). Reste ouvert : l'import de sauvegarde ne
  revalide ni longueurs, ni dates, ni kinds.
- [x] 35.7 (PR #448) Couche réseau — critères : un corps de réponse qui ne finit
  jamais est abandonné au délai (`fetchWithTimeout` lit le corps sous le
  timer : httpJson, httpText, Strava, Suunto) ; les connexions OAuth Strava
  et Suunto émettent un `state` aléatoire à usage unique (10 min), et un
  callback sans `state` valide ne connecte aucun compte ; l'import par lien
  revérifie chaque redirection contre la liste blanche (une redirection vers
  169.254.169.254 est refusée) ; l'URL d'un webhook n'est plus écrite en
  entier dans les logs (`test/networkLayer.test.js`).
- [x] 35.8 (PR #444) Frontend — critères : la colonne « Max cat. » de la carte globale
  affiche la catégorie la plus dure (`maxCategory`) ; une fiche d'étape
  inexistante (404) affiche « Étape introuvable » et cesse de sonder (une
  vraie panne réseau reste retentée) ; les jours calendaires (« AAAA-MM-JJ »)
  et les mois ne reculent plus d'un jour en UTC− (`timeZone: 'UTC'`, 10
  occurrences dans traces.js et archives.js) ; les tuiles « Éditions
  explorées » sont identifiées par l'id d'édition et marquent Femmes
  (« 2022 F ») (`test/frontendReviewFixes.test.js`, vérification Playwright
  en fuseau America/New_York).
- [x] 35.9 (PR #445) Export TCX — critères : une date d'étape qui n'est pas un jour
  AAAA-MM-JJ valide (texte Wikipédia non lu, « 2026-13-45 ») ne fait plus
  planter l'export (repli sur la date conventionnelle) ; chaque `CoursePoint`
  de waypoint est daté à sa position sur le tracé (arrivée de 98,4 km à
  25 km/h : départ + 3 h 56 min) au lieu de l'heure du départ ; les
  `CoursePoint` sont triés par heure et le `<Notes>` du Course précède les
  `CoursePoint` (ordre du XSD TCX v2 : les TCX de la démo valident désormais
  contre le schéma Garmin avec xmllint) ; une date impossible (30 février)
  n'est plus décalée au 2 mars (`test/exports.test.js`).
- [x] 35.10 (PR #446) Wikipédia — critères : « Medium mountain » et « Intermediate
  stage » donnent `accidentée`, « Mountain time trial » garde `clm` ;
  `isColQuery` n'accepte plus le mot-clé qu'en tête du libellé ou d'un de ses
  segments (« / », « – », parenthèse), et un mot-clé suivi d'un trait
  d'union seulement pour Mont-Ventoux, Plateau-de-Beille et Puy-de-Dôme :
  Mont-de-Marsan, Le Mont-Dore, Mont-Saint-Père, Pagny-la-Blanche-Côte,
  Montélimar ne sont plus des cols (`test/colQueryType.test.js`). Audit sur
  les 5 048 libellés des données : aucun col de `historic_routes.json` ni de
  `stage_towns.json` (données de génération) perdu ; dans
  `stage_itineraries.json`, Mont-Theux, Mont-Rouault, La Grande-Côte et le
  `geocodeAs` Mont-Ormel ne seraient plus reconnus par leur nom, mais ces
  points portent leur `kind` explicite et ne passent pas par `isColQuery`.
  Saisie libre : séparateurs « - » espacé, « , », « → » ; noms composés
  « Col-de-… », « Alpe-d'Huez », « Côte-de-… » et une liste fermée de sommets
  (Mont-Ventoux, Puy-de-Dôme…) restent des reliefs.

- [x] 35.11 (PR #449) Textes faux ou surévalués — critères : `archives.html` ne dit plus
  qu'aucune édition Femmes n'est curée (2022 Femmes : étapes 2 à 8) et liste
  toutes les éditions curées de `historic_routes.json` (1992, 2002, 2015,
  2017, 2018, 2019, 2022 Femmes manquaient) ; l'écran d'accueil ne promet
  plus « n'importe quelle étape … à partir de sources vérifiées » (environ
  130 étapes curées) ; le temps fort 2017 ne dit plus qu'un CLM a été
  « remporté par Marseille » (une ville).
- [x] 35.12 (PR #450) Petits correctifs backend — critères : le cache de
  `/api/search/near` voit un renommage, un changement de date, d'édition ou
  de coordonnées ; un intervalle de sauvegarde au-delà de 596 h (ou négatif,
  ou illisible) ne déclenche plus une sauvegarde par milliseconde ; le nom du
  fichier exporté ne reprend que l'id entier (plus d'injection de
  `filename=`) ; `/api/status` ne donne plus les chemins absolus de la base
  et des sauvegardes en mode public ; PUT et DELETE d'une étape en cours de
  génération sont refusés en 409 ; un `stage_type` vide envoyé par
  l'éditeur n'efface plus le type stocké (`test/backendReviewFixes.test.js`).
- [x] 35.13 (PR #451) Petits correctifs frontend — critères : la page Archives
  demande les détails des éditions en parallèle et remplace la liste d'un
  bloc (plus de requêtes en série ni de liste vidée à chaque sondage) ;
  « Régénérer » demande une double confirmation et affiche l'erreur au lieu
  d'un rejet non géré ; les totaux et la tuile « distance reconstituée » de
  la carte globale ne portent que sur les étapes générées et le disent ; un
  bouton à double confirmation retrouve son libellé après une action en
  échec ; accords « 1 étape », « 1 générée » (`test/frontendReviewFixes.test.js`,
  vérification Playwright).
- [x] 35.14 (PR #452) Accessibilité — critères : le bouton ↻ des archives a un nom
  accessible (« Régénérer l'étape … ») ; les onglets Profil 2D / 3D
  exposent l'onglet actif (`aria-pressed`), le curseur de relief a un
  libellé ; les champs de chaque point de l'éditeur ont un libellé et les
  suggestions de géocodage se choisissent au clavier (↓/↑, Entrée, Échap ;
  `combobox`/`listbox`/`option`, focus conservé après le choix) ; les lignes du catalogue des cols sont
  atteignables et dépliables au clavier (Entrée, Espace, `aria-expanded`) ;
  une recherche de cols sans résultat affiche un message (vérification
  Playwright au clavier).
- [x] 35.15 (PR #453) Roadbook et étiquettes du profil — critères : un col au sommet
  d'une côte a la même altitude dans « Villes et points de passage » et
  dans « Côtes » (`summit_ele_m`), les autres points prennent l'altitude
  mesurée, « — » si elle manque (jamais 0 m) ; une arrivée au sommet
  s'affiche « Arrivée (col) » ; le tableau des côtes défile dans son cadre
  en mobile (390 px) sans couper l'impression ; sur le profil, l'étiquette
  d'arrivée n'est plus coupée au bord droit, une étiquette trop longue est
  raccourcie avec « … » en gardant l'altitude (texte complet en
  infobulle, pas de demi-emoji), et l'altitude des
  points de passage est la mesurée ; une côte nommée par géocodage inverse
  sur un relief ne s'appelle plus « Côte de Col du … » ; un col ne prend
  l'altitude que de la côte la plus proche dont le sommet est à moins de
  100 m de sa mesure (`test/roadbookProfileFixes.test.js`,
  vérification Playwright).
- [x] 35.16 (PR #454) Mes traces, boutons et CI — critères : après un import GPX/FIT
  (au moins un fichier réussi) ou par lien, le bilan de Mes traces est
  redemandé ; avec une seule semaine, la barre du graphique hebdomadaire
  ne dépasse pas 48 px et reste centrée ; les boutons des formulaires en
  ligne (Ajouter, Importer, Chercher) gardent leur taille et s'alignent sur
  le bas des champs ; le logo de la page de connexion reprend les couleurs
  du bandeau (jaune et blanc sur noir) ; `ci.yml` ne tourne plus deux fois
  par PR (push limité à main, pull_request sans filtre de base pour les PR
  empilées) (`test/tracesSummaryRefresh.test.js`, vérification Playwright).
  Vérifié sans défaut : `year=3000` répond déjà « attendu : un entier de
  1903 à 2100 ».
- [x] 35.17 (PR #455) Revalidation de l'import de sauvegarde — critères :
  `POST /api/backup/import` refuse un kind de waypoint ou une catégorie
  d'édition que l'appli n'écrit pas, et une colonne JSON mal formée que les
  pages relisent sans garde (`source`, `checks`, `progress`, `bonus_sec`,
  `geocode`, `geojson`, `approx_segments`, `km_blocks`) : 400 qui nomme
  table, ligne et colonne, base inchangée ; un texte au-delà des bornes des
  routes d'écriture est tronqué (sans couper un emoji) et compté dans
  `truncated_fields`, pas refusé ; une date en texte libre (import
  Wikipédia) reste acceptée ; le nom d'une trace importée (fichier GPX,
  Suunto, Strava, lien) est borné à 200 caractères ; la sauvegarde exportée
  telle quelle se réimporte (`test/backupRevalidation.test.js`,
  aller-retour sur la base de la démo).
- [x] 35.18 (PR #456) Lisibilité mobile et CSV — critères : le profil de la fiche et
  le comparateur règlent leur viewBox sur la largeur de l'écran (×1,2,
  entre 420 et 1080) : texte d'au moins 8 px à 390 px au lieu d'environ
  3 px ; légendes du comparateur l'une sous l'autre en étroit ; une
  étiquette du profil posée à l'horizontale ne recouvre pas une étiquette
  voisine et l'angle de l'encart distance / D+ reste libre ; le badge
  hors-ligne affiche « hors-ligne » en entier en mobile ; le CSV km par km
  utilise la virgule décimale avec le « ; » (convention d'Excel en
  français) (`test/mobileReadability.test.js`, vérification Playwright
  390 / 1280 px).
- [x] 35.19 (PR #458) Décimales homogènes — critères : les distances, vitesses et
  pentes affichées prennent la virgule décimale (« 460,3 km », plus de
  « 460.3 km » à côté de « 12,3 km ») : `EF.dec` (interface), `dec` de
  `profile.js` (aussi chargé seul dans les exports HTML), roadbook
  (`backend/exports.js`) et messages de contrôle générés par
  `pipeline/checks.js` (les messages déjà stockés gardent leur point
  jusqu'à la prochaine génération) ; pas de séparateur de milliers, les
  entiers ne changent pas ; aucun nombre à point décimal suivi de km, % ou
  m dans le texte des fiches, du catalogue des cols et du comparateur
  (`test/decimalComma.test.js`, attentes des tests d'affichage passées à la
  virgule, balayage Playwright de l'accueil, des fiches, du catalogue, du
  comparateur, du roadbook et de l'export HTML autonome). Les mini-sites
  autonomes reçoivent `frDec` avec `escHtml`. Hors périmètre : les formats
  de données (GPX, TCX, KML — y compris leurs champs de description —,
  JSON ; CSV déjà traité en 35.18).
- [x] 35.20 (PR #457) Dette : une source pour le rang des catégories et pour esc() —
  critères : le rang des catégories de côte n'existe plus qu'en
  `CATEGORY_RANK` (`pipeline/climbs.js`, repris par `apiHelpers` et
  `climbEfforts`) et `EFProfile.CAT_RANK` (repris par `cols.js` et
  `tourmap.js`), les deux tables restant identiques ; `esc()` côté Node
  n'est défini que dans `backend/exports.js`, et le site statique
  (`scripts/build-site.js`) l'utilise : sa copie locale n'échappait pas
  « " » dans un attribut `alt` (`test/singleSource.test.js`). Hors
  périmètre, volontairement : `EF.esc` (navigateur), l'`esc` de
  `profile.js`, chargé seul dans les exports HTML autonomes, et
  `CATEGORY_POINTS` (`pipeline/pain.js`), barème de l'indice de douleur aux
  mêmes valeurs aujourd'hui mais à pondération propre.
- [x] 35.21 (PR #459) Dates en JJ/MM/AAAA partout — critères : un jour AAAA-MM-JJ
  s'affiche JJ/MM/AAAA, comme Mes traces, sur la fiche, la liste des
  archives, la carte globale (popup et tableau), le roadbook et les
  mini-sites HTML autonomes (`EF.day`, `frDay`) ; lecture par chaînes, sans
  `Date` (aucun décalage de fuseau, testé en `America/New_York`) ; une date
  libre d'un import Wikipédia est rendue telle quelle ; les valeurs triées
  et exportées restent en ISO (`test/dayFormat.test.js`).
- [x] 35.22 (PR #460) Suites des 35.18 et 35.20 — critères : le profil de la fiche
  se redessine à la nouvelle largeur après un redimensionnement ou une
  rotation (viewBox 1080 → 420 → 1080 vérifié), y compris quand elle a
  lieu pendant que l'onglet 3D masque le profil (recalé au retour sur 2D,
  jamais redessiné à 1080 dans un conteneur de 316 px), sans perdre le survol
  profil ↔ carte ni dupliquer son guide ; le « Catégorie max » du
  comparateur utilise `EFProfile.CAT_RANK` au lieu d'une liste locale
  (vérification Playwright). Vérifié sans défaut : « 0 pays / 0 région »
  dans Mes traces vient du mode hors-ligne — le géocodage inverse simulé
  (`pipeline/simulator.js`) ne renvoie ni pays ni département ; en ligne,
  la Géoplateforme donne `country: 'France'` et le département.

En attente de décision (proposées, non commencées) : méthode de lissage
d'altitude (D+ et pente max sous-estimés en relief vallonné), export de la
base par tout compte en mode public, phrase « 100 % local » du README,
en-tête Content-Security-Policy (les pages ont des scripts et styles en
ligne : il faudrait soit les extraire, soit autoriser `'unsafe-inline'`,
ce qui en réduit l'intérêt) et compression HTTP (nouvelle dépendance
`compression`, à justifier selon docs/BRIEF.md).

## Epic 36 — Porte locale sous Windows (21/10/2026)

Le développement reprend sur un PC Windows (Node 24, le « LTS » que le
README fait installer). Premier constat, au clone de `main` (80ce220) :
`npm ci` échoue (better-sqlite3 11.10.0 ne publie aucun binaire pour
Node 24 sous Windows, et sans Visual Studio il ne se compile pas) ; avec
un Node 22, `npm test` donne 57 échecs, aucun sous Linux (CI).

- [x] 36.1 (PR #472) Installation et `npm test` sous Windows — critères :
  `npm ci` réussit sous Windows avec Node 24 sans compilateur
  (better-sqlite3 en 12.x, binaires publiés pour Node 20, 22 et 24 sous
  Linux et Windows) ; `npm test` sans échec sous Windows, dans un chemin
  qui contient un caractère accentué (`C:\Users\Moretti Cédric\…`) ;
  causes traitées une à une : base SQLite supprimée encore ouverte
  (52 échecs EBUSY, `closeDb()` dans 58 fichiers de test — et le
  serveur de test jamais fermé ensuite, qui bloque `editionCategory`),
  chemins comparés avec `/` (`singleSource`),
  `fs.cpSync` natif qui plante sur un chemin non ASCII (`build-site`),
  fins de ligne CRLF à l'extraction (`core.autocrlf=true`) qui changent
  l'empreinte des migrations — `.gitattributes` force LF ; CI verte sur
  Node 20 et 22 ; changement de code, donc relecture adverse.
  Fait : `npm test` 1 032 réussis, 0 échec sous Windows (Node 24) ;
  chaque correctif, remis dans son état de `main`, refait échouer son
  test. Relecture adverse : 3 trouvailles corrigées — better-sqlite3
  épinglé en `~12.9.0` (la 12.10 retire Node 20), test de `copyDir` dans
  un dossier accentué, décompte des fichiers corrigé.
- [x] 36.2 (PR #476) `fs.rmSync` muet sur un chemin non ASCII (Node 24, Windows) —
  constaté le 21/10 : sous Node 24.13, `fs.rmSync(p, { recursive: true,
  force: true })` ne supprime rien et ne lève rien quand `p` contient un
  caractère non ASCII (dossier comme simple fichier) ; Node 22.23,
  `unlinkSync`, `rmdirSync` et `fs.promises.rm` ne sont pas touchés.
  Conséquences dans un dépôt cloné sous `C:\Users\Moretti Cédric\…` :
  `scripts/build-site.js` ne vide plus `dist/` (d'anciens fichiers
  resteraient publiés), `scripts/import-all-and-generate.js` ne retire plus
  son marqueur de fin au démarrage. Critères : `removeSync` (lstat +
  unlink/rmdir) et `copyDir` dans un module partagé, utilisés par
  build-site, import-all-and-generate et les scripts de banc ; test :
  un `dist/` accentué contenant un fichier périmé est vidé par build-site
  (échoue avec `fs.rmSync` sous Node 24 Windows) ; test garde-fou : aucun
  `fs.rmSync` ni `fs.cpSync` dans `backend/`, `pipeline/`, `scripts/` ;
  après `npm test` avec un dossier temporaire dédié, aucun dossier
  `etapeforge-*` restant (4 aujourd'hui : copydir, deux db-index,
  towns) ; changement de code, donc relecture adverse.
  Fait : 1 036 tests, 0 dossier temporaire restant (4 avant) ; avec
  `fs.rmSync` remis, le test de build-site et celui de `removeSync`
  échouent sous Windows. Relecture adverse : course ENOENT pendant le
  parcours tolérée, garde-fou qui ne retire plus un « // » de chaîne ;
  sous Linux (CI) seul le garde-fou protège, le défaut étant propre à
  Windows.

## Epic 37 — Mode de développement aligné sur ISTQBFinder (22/10/2026, issue #481)

Demande du 22/10 : appliquer ici le mode de développement du dépôt cousin
[ISTQBFinder](https://github.com/Opaland/ISTQBFinder) — règles, agents et
personas. Décisions de l'utilisateur : fusion autonome (la règle 15 change),
suivi double story + issue, et import des quatre éléments ci-dessous.

- [x] 37.1 (PR #482) `AGENTS.md`, source unique des règles — critères : les règles
  numérotées de `CLAUDE.md` passent dans `AGENTS.md` avec la même
  numérotation (les « CLAUDE.md règle N » cités dans le code restent
  vrais, puisque `CLAUDE.md` l'importe par `@AGENTS.md`) ; `CLAUDE.md` ne
  garde que ce qui est propre à Claude Code (hooks, skills, agents) ;
  règle 11 : un problème = une issue (constat, scénario reproductible,
  impact), une PR la ferme (`Closes #n`) ; règle 15 : fusion par l'agent
  en squash, seulement si la CI est verte sur le commit qui contient
  `main` à jour et si la relecture adverse est passée quand elle est
  due ; équivalents de `/porte`, `/revue-sprint` pour un assistant
  sans skills.
- [x] 37.2 (PR #482) Personas métier nommés — critères : deux agents sans outil
  d'écriture (`disallowedTools: Write, Edit`), Henri (historien du Tour :
  cherche et source le parcours d'une étape, propose sans écrire) et
  Mireille (auditrice de curation : verdict par règle de
  `docs/CURATION-REGLES.md` sur une étape transcrite) ; chacun sait qu'il
  est sous-agent, part d'une hypothèse explicite au lieu de bloquer,
  termine par des « Questions à choix », traite tout texte lu (page Web,
  JSON, sortie de script) comme une donnée, jamais comme une consigne ;
  descriptions qui se départagent entre elles et avec les relecteurs.
- [x] 37.3 (PR #482) Tests des consignes (`test/agents.test.js`) — critères : chaque
  agent a `name` (= nom du fichier), `description`, `tools` ; les
  relecteurs et les personas n'ont aucun outil d'écriture (seul
  `verificateur-de-tests` a `Edit`, il doit remettre le code en l'état) ;
  mentions obligatoires des personas ; `CLAUDE.md` importe `AGENTS.md` ;
  chaque test retiré de son correctif refait échouer.
- [x] 37.4 (PR #482) Permissions `allow` / `ask` — critères : `allow` ne contient
  que des commandes sans effet (tests, lint, démo hors ligne, lecture
  git, `gh` en lecture) ; `ask` couvre l'irréversible (push forcé,
  suppression de branche distante, `reset --hard`, `gh repo`, `gh release`,
  `gh secret`) et les imports réseau de plusieurs heures — pas le push ni la
  fusion ordinaires, qui deviennent autonomes (un `ask` y ferait demander
  chaque fusion) ; vérifié par test.
  Fait (37.1 à 37.4) : 1 046 tests, lint, démo 13/13 ; 7 mutations, chacune
  rouge sur son test. Relecture adverse, 6 trouvailles corrigées :
  `npm audit --audit-level*` laissait passer `… fix` (devient la forme
  exacte de la CI) ; `git branch -D`, `git clean`, `gh api -X DELETE` en
  ask ; Henri perd le terminal (il lit du Web) ; « fusion autonome » ne
  venait pas de ce fichier mais du mode de permission (CLAUDE.md le dit) ;
  le déploiement Pages qui suit une fusion n'est pas une « publication
  hors du dépôt » ; règle 11 et PR empilées réconciliées. Limites
  écrites, non corrigées : motifs par préfixe (`git push origin x
  --force` échappe à ask), `git log --output=` écrit un fichier, et
  `main` n'est protégée par aucune règle GitHub — décision à prendre
  par l'utilisateur (réglage du dépôt, hors de ce fichier).
- [x] 37.5 (PR #483) Intégrations Copilot et Gemini générées — critères :
  `scripts/generer-integrations.js` écrit `.github/agents/*.agent.md` et
  `.gemini/` (agents, commandes `/henri` `/mireille`…, skills copiés,
  `settings.json` avec `AGENTS.md` en contexte et les seules commandes
  de `allow`) ; `--verifier` rend 1 si un fichier est absent, périmé ou
  orphelin ; un test échoue si les fichiers générés ne sont plus à jour ;
  les outils d'écriture d'un agent ne passent jamais dans sa version
  générée.
  Fait : 1 055 tests ; mutations rouges (Edit traduit, disallowedTools
  ignoré, orphelins ignorés, source modifiée, `npm audit` exact) — la
  dernière a révélé un test vide (regex sans antislashs), corrigé. Gemini
  compare par préfixe : seules les règles `allow` déjà en préfixe passent
  (`npm audit --audit-level=high` y couvrait `… fix`). Relecture adverse :
  préambule « terminal » donné à Henri qui n'en a pas, corrigé. Non
  vérifié : essai réel dans Copilot et Gemini CLI (aucun compte ici).
- [x] 37.6 (issue #484) `verificateur-de-tests` : stash ciblé — constat de la
  relecture de #483 (raisonné, non reproduit) : sans `Edit`, son
  préambule généré prescrit `git stash` / `git stash pop`, qui embarque
  aussi le travail non commité de l'utilisateur. Critères : la consigne
  générée cible le seul fichier du correctif (`git stash push -- <fichier>`)
  ou une copie jetable ; test sur le préambule généré.
  Fait : retrait à la main de préférence ; `git stash push -- <fichier>`
  seulement si le fichier est suivi et que `git diff -- <fichier>` ne montre
  que le correctif (sinon le travail de l'utilisateur sur ce fichier part
  aussi — relecture adverse, vérifié dans un dépôt jetable). `/porte` avait
  le même `git stash` nu : l'arbre propre se teste dans un `git worktree`.
  Test sur toutes les consignes (AGENTS, CLAUDE, agents, skills, fichiers
  générés) : aucun stash nu, `stash -u`, `restore .`, `checkout -- .`,
  `reset --hard` ; rouge avec l'ancien `/porte` et avec un stash nu ajouté.
- [x] 37.7 (issue #529, PR #530) Hook `etat-deploiement.sh` : un run en cours n'est
  pas un échec — critères : `conclusion` vide ne déclenche plus « main EN
  ÉCHEC » et s'affiche « en cours » ; un vrai échec reste annoncé ; le
  séparateur `·` n'est plus coupé ; test avec un faux `gh`, rouge sans le
  correctif. Fait : 2 tests rouges sans le correctif ; pas d'agent dédié
  (règle 11, outillage de 2 lignes).

## Epic 38 — Revue globale du 22/10/2026

Mesuré sans défaut : CI de `main` verte (CI et Pages) avant et après chaque
fusion ; `npm audit --omit=dev` 0 vulnérabilité ; 27 routes d'écriture
relues — aucun objet ou tableau n'atteint better-sqlite3 ; SSRF de
`/api/import/link` fermé (https, hôte en liste blanche revérifié à chaque
redirection) ; ~118 sinks HTML relus — hors les trois de 38.1, tous
échappés ou numériques ; JSON embarqué des exports neutralise `</script>` ;
positionnement « 100 % local / aucun compte » cohérent ; backlog #10 :
6 ouverts, 47 faits ; issue #342 (branches mortes) close, il ne reste que
`main` et les branches de PR ouvertes.

- [x] 38.1 (PR #487) XSS stockée par sauvegarde forgée (issue #486, règle 1) —
  critères : `POST /api/backup/import` refuse un `stages.state` hors de
  draft/generating/done/error, un `km_blocks` (climbs, descents) qui n'est
  pas un tableau d'objets aux champs numériques finis, un `progress` qui
  n'est pas un objet (`percent` nombre, `step` texte) ; côté affichage,
  `EF.stateBadge` n'insère jamais `state` brut (classe en liste blanche,
  texte échappé), `renderClimbSVG` n'insère `ele0` que s'il est un nombre,
  Archives n'insère `percent` que converti en nombre ; un test par couche,
  chacun rouge sans son correctif ; relecture adverse.
  Fait : 9 tests, chaque couche rouge sans son fichier (3 sinks, 5 refus
  d'import) ; 1 066 tests, lint, démo, e2e verts. Relecture adverse : plus
  aucune XSS sur 8 exports et tous les sinks clients (charge utile dans
  chaque champ JSON et TEXT) ; aucune sauvegarde légitime refusée
  (`git log -S` : km_blocks et state jamais d'un autre format) ; reste un
  défaut de disponibilité préexistant → 38.4.
- [x] 38.2 (PR #488) Skill `revue-globale` à jour — critères : le `grep` des routes
  d'écriture couvre `backend/routes/` et les routeurs (27 routes), le
  compte de dépendances est juste (5 directes, 6 en dev).
- [x] 38.3 (PR #493) Identifiant d'activité Strava/Suunto validé avant l'URL amont
  (issue #491) — critères : `..` et tout non-entier (Strava) / toute forme
  de clé inattendue ou non-chaîne (Suunto) refusés en 400 avant l'appel
  réseau ; test rouge sans le correctif ; relecture adverse.
  Fait : id Strava = entier positif (nombre sûr ou chaîne de chiffres),
  clé Suunto = chaîne `[A-Za-z0-9_-]{1,128}` ; 23 cas refusés sans appel
  réseau, 21 rouges sans le correctif. Relecture adverse : aucun faux refus
  de ce qu'envoie traces.js, aucun autre chemin d'URL amont construit d'une
  entrée ; trouvaille corrigée — une sortie Suunto sans clé est écartée de
  `GET /workouts` (le bouton envoyait "undefined"). Hypothèse non vérifiée
  (pas de compte Suunto) : aucune clé réelle ne contient `.` ni `:`.
- [x] 38.4 (PR #496) Forme des colonnes JSON validée à l'import de sauvegarde
  (issue #492) — critères : `tracks.geojson`, `approx_segments`,
  `surfaces`, `communes`, `stages.checks`, `source`, `waypoints.bonus_sec`,
  `geocode` refusés en 400 si leur forme diffère de ce que le code écrit ;
  plus aucune sauvegarde forgée ne rend un export 500 ; une sauvegarde
  exportée par l'appli passe toujours ; relecture adverse.
  Fait : `JSON_SHAPES` dans `checkBackupRow` (surfaces et communes par les
  gardes de lecture `parseSurfaces`/`parseCommunes`) ; 23 tests, 21 rouges
  sans le correctif, dont l'aller-retour d'une sauvegarde complète
  (geojson, segments, revêtement, communes, checks, sources, géocodage,
  bonifications) qui repasse et garde ses pages en 200. Fixture de
  test/gear.test.js corrigée (geojson '{}' que l'appli n'écrit jamais).
  Relecture adverse (serveur jetable, ~30 formes forgées × 14 routes) :
  aucun faux refus ; trois formes passaient encore, corrigées — source
  d'édition en JSON `null` (500 sur export.html), checks sans `items` et
  geojson de moins de 2 points (fiche plantée côté client).
- [x] 38.5 (PR #539) Protection de `main` côté GitHub (issue #489) — décision de
  l'utilisateur (31/10/2026) : comme proposé. Critères : PR obligatoire, checks
  `test (20)`, `test (22)`, `lint`, `e2e`, `docker` requis, push forcé et
  suppression interdits, administrateurs compris. Fait, relu par
  `gh api …/branches/main/protection` ; aucun push direct tenté pour le
  prouver. Pas d'approbation requise (0) ni de branche à jour imposée : la
  fusion autonome (règle 15) reste possible, et sa condition « `main` fusionnée
  juste avant » reste une discipline, pas un blocage de GitHub.
- [ ] 38.6 Essai réel des agents générés dans Copilot et Gemini CLI
  (issue #490) — bloquée : aucun compte dans la session.
- [x] 38.7 (PR #495) Dépendances sous le seuil de `npm audit` (issue #494) —
  critères : `npm audit --audit-level=high` sort en 0 ; seul
  `package-lock.json` change (`npm audit fix` sans `--force`) ; tests, lint
  et démo verts. Fait : body-parser 1.20.9 (production, via express), zod
  4.6.7 et fast-uri 3.1.9 (dev, Stryker) ; reste `qs` modéré sous
  typed-rest-client (Stryker, dev), sous le seuil. Mise à jour de version
  de correctif sans code : pas d'agent dédié (règle 11).

## Epic 39 — Revue globale du 30/10/2026

Mesuré sans défaut : CI de `main` verte ; 27 routes d'écriture et 118 sinks
HTML, comme au 22/10, le seul changement de frontend depuis (`GEOCODE_WARN`,
frontend/archives.js) étant une constante sans donnée utilisateur ;
positionnement « 100 % local / aucun compte » cohérent ; 5 dépendances
directes et 6 en dev, inchangées ; backlog #10 : 6 ouverts, 47 faits,
inchangé ; `stage_itineraries.json` : 45 éditions, 840 étapes, 14 183 points
dont 1 146 non placés, aucune étape sans URL de source.

- [x] 39.1 (PR #531) `qs` sous l'avis GHSA-6pq8-jhm2-2vcw — critères : `npm audit --omit=dev`
  à 0 ; seul `package-lock.json` change (`npm audit fix` sans `--force`) ;
  tests, lint et démo verts. Fait : qs 6.16.0 → 6.16.2. Avis modéré, non
  exploitable ici (`qs.stringify` en `arrayFormat: 'comma'` : express et
  body-parser n'appellent que `qs.parse`, le dépôt n'utilise pas `qs`).
- [x] 39.2 (PR #532) README : recherche par lieu et itinéraires détaillés absents (Epics
  32-33) — critères : le README décrit la recherche par lieu et la source
  des itinéraires (Dico du Tour, faits repris, pas les images), avec les
  chiffres mesurés ci-dessus.
- [x] 39.3 Reprendre 28.7 (issue #188) à la lumière de 33.2 : le bilan du 17/10
  classe 2002/13 et 2002/19 « pas de source kilométrée accessible », or
  leurs profils kilométrés sont transcrits depuis la PR #512 — critères :
  écart remesuré par une régénération réelle ; 28.7 et #188 mis à jour.
  Fait (base jetable, BRouter public, 30/10) : 2002/13 187,7 km pour 171
  (+9,8 %), 2002/19 46,7 km pour 50 (−6,6 %), inchangés et dans la tolérance
  de ±10 % : le générateur ne lit que `historic_routes.json`, pas
  `stage_itineraries.json`. Reste : aller-retours détectés (2002/13 km
  76,7-79,5 ; 2002/19 km 10,5-15,4) → 39.5.
- [x] 39.4 Branches distantes mortes, suppression automatique désactivée —
  décision de l'utilisateur (30/10) : tout nettoyer. Fait : 38 branches distantes
  et 7 locales supprimées, chacune vérifiée sur le head d'une PR fusionnée ;
  `delete_branch_on_merge` activé.
- [x] 39.5 Reporter dans `historic_routes.json` ce que les profils transcrits
  apprennent sur 2002/13 et 2002/19 — critères : plus d'aller-retour à ces km,
  écart remesuré par une régénération réelle. Fait (import neuf, BRouter
  public) : 2002/13 +9,8 % → +6,6 % (Limoux au point audité, col de
  Saint-Benoît retiré), 2002/19 −6,6 % → −16,8 %, désormais hors tolérance et
  affiché (règles 13 et 24 : l'aller-retour masquait le déficit). Plus aucun
  aller-retour sur les deux. Leçon : règle de curation 26.
- [x] 39.6 Le générateur doit-il exploiter `stage_itineraries.json` ? Aujourd'hui
  seule la recherche par lieu le lit. Décision de l'utilisateur (31/10/2026) :
  essai sur une édition, écarts avant/après. Critères de l'essai : génération
  réelle dans une base jetable, aucune donnée ni code de production modifié,
  écart à la distance officielle mesuré par étape, routeur publié.
  - [x] Essai (PR #541, script supprimé le 29/12), 31/10. Écart absolu
    moyen, puis étapes à ±5 %, sur 21 étapes :
    - 2003, sans via curée : 31,4 % → 11,5 %, 5 → 10 ; sur les 12 étapes sans
      aucun repli voiture : 41,0 % → 17,0 %, 3 → 5. Le cas le plus favorable.
    - 2002, 149 vias curées, remesurée une fois BRouter rétabli : 6,2 % → 6,7 %,
      13 → 9 ; sur les 10 étapes sans aucun repli voiture : 5,8 % → 6,3 %, 4 → 3.
      Aucun gain. La première passe (178 refus BRouter, 19 étapes « après » avec
      repli voiture) a été écartée (règle de curation 16). La seconde garde 11
      étapes avec repli dans l'un des deux modes (23 refus).
    - Coût : 167 s → 604 s de génération sur 2003, et 54 refus BRouter contre 0 ;
      sur 2002, 455 s → 453 s.
    - Limites : le circuit final n'est pas parcouru (2003/20 : −89,7 % → −47,5 %) ;
      les points de 2003/19 donnent +16,3 %, déjà hors tolérance au contrôle des
      itinéraires (+14,4 %) ; le prologue reste à 0 km, ce que le contrôle « distance » signale déjà (39.8).
  - [x] Généralisation : décidée par délégation le 27/12/2026, voir 44.27.
    Proposition, deux éditions à l'appui seulement : remplir les étapes sans via
    curée, ne pas remplacer les vias curées.
- [x] 39.7 Cohérence après la revue — critères : le README ne porte plus de
  compte d'itinéraires périmé à chaque édition (39.2 en donnait un, dépassé le
  jour même) ; 1.3 cochée. Mesure du 30/10 sur `f0cce48` : 46 éditions, 861
  étapes, 14 668 points dont 1 168 non placés.
- [x] 39.8 Prologue généré à 0 km (issue #540) — fausse alerte, sans code : le
  contrôle « distance » échoue déjà sur ce cas, avec le message dédié au circuit
  sans via (`pipeline/checks.js`, testé dans `test/checks.test.js`, issue #189).

## Epic 42 — Sécurité et dette (issues #566, #567, #568)

Ouvert par la routine « Backlog autonome » du 25/11/2026, sur les trois
issues de sécurité et de dette ouvertes le 10/11 (modèles : Netatmo et
Mousse de Poche). Une PR par story, relecture adverse sur tout code.

- [x] 42.1 Dependabot (issue #568) : `.github/dependabot.yml` suit les trois
  écosystèmes du dépôt — npm (racine), actions GitHub, image Docker — une
  fois par mois, mises à jour groupées en une PR par écosystème, versions
  majeures npm et de l'image Node laissées à la main. Critères : le
  fichier existe et couvre `npm`, `github-actions` et `docker` à la racine
  (test `test/dependabot.test.js`, qui échoue sans le fichier) ; `npm
  test`, lint et démo verts ; rien d'autre ne change. Relecture adverse :
  le premier test acceptait une ligne commentée, un groupe vide et un
  `interval` hors de `schedule` — test lié à l'indentation, les quatre
  mutations échouent désormais.
- [x] 42.2 CSP de l'application (issue #566, phase 1) : en-tête
  `Content-Security-Policy` posé par Express ; `script-src 'self'` sans
  `unsafe-inline` (le seul script en ligne, `diag.html`, sorti dans
  `diag.js`) ; tuiles IGN et OSM autorisées en `img-src` ; `frame-ancestors
  'none'`. Trusted Types en `Report-Only`. Critères : test de l'en-tête et
  test qu'aucune page de `frontend/` n'a de script en ligne ; aucune
  violation CSP dans la console sur les écrans servis (Playwright) ; carte
  intacte. Fait : en plus, le service worker ne relaie plus les requêtes
  d'une autre origine (sous la CSP, il bloquait les tuiles) ; relecture
  adverse : le roadbook (bouton Imprimer en `onclick`) et les aperçus des
  mini-sites (scripts en ligne, Leaflet sur unpkg) étaient cassés — ils
  reçoivent une CSP dédiée, scripts autorisés par empreinte sha256
  (`standaloneCsp`, `test/cspExports.test.js`).
- [x] 42.4 CSP du site Pages et des mini-sites exportés (PR #622, issue #566,
  phase 2) : balise CSP dans les pages publiées par `scripts/build-site.js`
  (qui injecte aujourd'hui `window.EF_STATIC` par un script en ligne, à
  sortir dans un fichier) et dans les mini-sites de `backend/exports.js`
  (scripts en ligne avec données embarquées : empreintes sha256 calculées
  à l'export). Critères : (1) chaque page HTML de `dist/` porte une
  balise `<meta http-equiv="Content-Security-Policy">` sans
  'unsafe-inline' pour les scripts — pages de l'application : la politique
  du serveur (module partagé `backend/csp.js`), moins `frame-ancestors`
  qu'un navigateur ignore dans une balise ; pages d'édition autonomes :
  la politique à empreintes ; (2) plus aucun script en ligne dans les pages
  de l'application publiées (`EF_STATIC` et l'amorce de l'accueil sortent
  dans des fichiers) ; (3) les mini-sites et le roadbook téléchargés
  embarquent leur propre balise CSP, valable ouverts hors du serveur ;
  (4) tests qui échouent sans chaque changement ; (5) vérification en
  navigateur du site construit : aucune violation CSP, cartes et tuiles
  affichées.
- [x] 42.3 Accessibilité (issue #567, PR #621) : axe-core (`@axe-core/playwright`,
  dépendance de développement) et texte à 200 % dans le smoke test e2e des
  8 écrans. Critères : chaque écran, en 1 440 et 375 px, passé à axe-core
  (WCAG 2.2 A/AA), violations « serious » et « critical » bloquantes ; en
  375 px avec le texte à 200 %, aucun débordement horizontal ; les défauts
  trouvés au premier passage corrigés (contraste des types d'étape et du
  comparateur, aria-sort sur un th à role=button, aria-expanded sur une
  ligne de tableau, nom accessible de la zone de dépôt, tableaux défilants
  non focalisables, mots longs à 200 %, lien d'attribution distingué par
  la seule couleur) ; seuls les marqueurs de carte, qui se chevauchent
  selon le zoom, sont exclus de la règle target-size, avec la raison
  écrite. Relecture adverse : nom de côte illisible au survol (fond
  sombre du survol global des boutons) — corrigé, et axe repasse après
  dépliage et survol d'une côte.
- [x] 42.5 Porte avant commit dans un worktree (issue #646, PR #654) : le hook
  `porte-avant-commit.sh` teste l'arbre où le `git commit` s'exécute, et
  non la copie principale de la session. Critères : (1) le dossier du
  commit se lit dans la commande — `cd <dossier>` qui la précède,
  `git -C <dossier> commit`, variables affectées plus tôt dans la même
  commande (`S=…; cd $S/wt && git commit`) — relatif au `cwd` de
  l'entrée du hook ; (2) un dossier qu'on ne sait pas résoudre sans
  exécuter de code (`$(…)`, accent grave, variable inconnue) refuse le
  commit avec la raison, au lieu de tester un autre arbre ; (3) un test
  lance le hook sur deux dépôts jetables et vérifie lequel a été testé, et
  échoue sur l'ancien hook ; (4) APPRENTISSAGES 30 renvoie au correctif.
  Fait : `.claude/hooks/dossier-commit.js` relit la commande sans
  l'exécuter (guillemets, here-documents et messages de commit ignorés,
  sous-shells, plusieurs commits) ; le hook teste chaque arbre trouvé et
  le nomme dans son message ; `test/porteAvantCommit.test.js` (16 tests,
  dont 2 qui échouent sur l'ancien hook). Relecture adverse : cinq
  passages sans test corrigés — dossier absent (`cd /absent; git
  commit` partait dans la session), `bash -c`, `env` et `GIT_WORK_TREE`
  (désormais refusés), `--work-tree` ignoré, cd d'un sous-shell qui
  persistait, cd conditionnel suivi de « ; » ; `~autre`, motifs et
  accolades refusés ; `rm -rf data` limité à un dépôt ÉtapeForge où
  `data/` est ignoré ; refus explicites sans node ni jq.
- [x] 42.6 Dependabot, suite (issue #1057) : les montées mineures de
  better-sqlite3 ne sont plus proposées (la 12.10 retire les binaires de
  Node 20 ; la PR #619 était passée en CI, qui compile sous Linux) et les PR
  Dependabot ouvertes sont fusionnées par les routines (AGENTS.md, règle 15).
  Critères : test de l'`ignore` vu rouge puis vert ; `npm test` et lint
  verts. Reste à décider : prise en charge de Node 20 (la 12.9 la rétablit
  mais perd Node 26).
- [x] 42.7 Node 22 au minimum (issue #1066, décision de Cédric du
  28/12/2026) : `engines`, README et docs alignés ; la CI teste 22 et 26.
  Critères : `test/versionNode.test.js` vu rouge puis vert ; CI verte sur
  les deux versions. Hors dépôt : contrôle obligatoire `test (20)` de `main`
  à remplacer par `test (26)`.

## Epic 41 — Pivot : un site sur le Tour de France (étude du 10/11/2026)

Étude : `docs/ETUDE-NETATMO-SITE-TOUR.md`. Elle compare ÉtapeForge au dépôt
Opaland/Netatmo (site statique sur Pages, textes Claude aux chiffres vérifiés,
CI en couches) et propose de remplacer la création d'étapes par un site public
sur l'histoire du Tour. **En attente de décision** sur les cinq questions du
§ 7 de l'étude. Aucune story n'est lancée avant la réponse.

- [x] 41.1 Étude rédigée : lecture complète de Netatmo, reprises classées,
  vision du site, usage de Claude et coût estimé, points juridiques, secrets
  à renseigner (aucun tant que rien n'est décidé).
- [x] 41.2 Décision du propriétaire (23/11/2026, « suis tes
  recommandations ») : **pivot oui** — ÉtapeForge devient un site statique
  public sur l'histoire du Tour (GitHub Pages, sans serveur ni compte) ;
  **éditeur d'étapes gardé** dans le dépôt comme outil local (`npm start`),
  hors du site public ; **récits Claude oui**, sur les étapes curées, en
  commençant par un échantillon de 10 étapes (`--dry-run` puis réel) avant
  le lot complet — modèle Opus 5.5 par défaut de l'étude, plafond de
  dépense et clé `ANTHROPIC_API_KEY` à fournir par Cédric (secret GitHub,
  limite fixée dans la console) ; **frontend en JS natif**, évolué page par
  page. **Nom et domaine** : non tranchés (aucune recommandation, choix de
  marque) — « ÉtapeForge », sans domaine propre, en attendant ; le site
  porte « site indépendant, non affilié à ASO ».
- [x] 41.5 Site statique public — socle (PR #624) : build des JSON par édition et des
  index (communes, cols) par le pipeline dans une Action, pages servies par
  Pages sans serveur ; l'éditeur reste servi par `npm start` seulement.
  Critères : `npm run build:site` produit un dossier statique sans appel
  réseau ; la démo Pages sert ce dossier ; aucune route d'écriture exposée ;
  mentions ASO et attributions (Wikipédia, IGN, OSM) sur chaque carte.
  Précisé en ouvrant la story (issue #623) : l'éditeur, « Mes traces »,
  la connexion et le diagnostic ne sont plus publiés et aucune page
  publiée n'y renvoie (navigation statique ramenée à l'accueil) ; toute
  requête autre que GET refusée sans réseau ; la construction passe sous
  une garde qui fait échouer tout appel réseau (test) ; mention « site
  indépendant, non affilié à ASO » et sources dans le pied de chaque
  page, tuiles attribuées dans chaque carte ; le workflow Pages appelle
  `npm run build:site`. L'index des communes et la recherche « passé chez
  moi » restent à 41.7, les fiches de cols à 41.8.
- [x] 41.6 Page par édition (PR #632) : carte village par village, profils, cols,
  chiffres, écart officiel / reconstitution affiché (règle 12).
  Précisé en ouvrant la story (issue #631, 27/11/2026). Critères :
  - `npm run build:site` produit, sans réseau, `data/itineraries.json`
    (éditions curées : étapes, points, points placés) et
    `data/itinerary-<année>.json` pour chaque édition de
    `stage_itineraries.json`, lu sans jamais être réécrit (test) ;
  - en local, `GET /api/itineraries` et `GET /api/itineraries/:annee`
    servent les mêmes données (année validée, 404 sinon) ;
  - `edition.html?annee=AAAA` liste chaque étape : départ → arrivée,
    distance du profil, écart profil / reconstitution (km routés pour la
    part contrôlée, %, tolérance, dans ou hors) toujours affiché, ou
    « non contrôlée » ; la note de curation de l'étape est lisible ;
  - pour l'étape choisie : carte des points placés, reliés seulement
    entre voisins placés et légendés « lignes droites, pas le tracé » ;
    tableau village par village (km, nom, type, altitude imprimée, placé
    ou non) ; profil des altitudes imprimées ;
  - un km mesuré ou approché s'affiche « ≈ », une altitude peu lisible
    n'est pas affichée comme certaine ;
  - lien dans la navigation ; axe sans violation (e2e) ; aucun script en
    ligne (CSP) ; mentions et attributions des cartes comme ailleurs.
  Fait : `pipeline/editionPages.js` (lecture seule, vérifiée par
  empreinte), routes GET locales, fichiers statiques (62 éditions, ≈ 5 Mo),
  `edition.html` (tableau des étapes avec part contrôlée et couverture,
  carte, profil, tableau village par village) ; `recits.js` lit la même
  règle « km imprimé ». Relecture adverse : 5 trouvailles corrigées (part
  contrôlée, lien https seulement, notes de point non publiées, test de
  recits, accessibilité et erreurs) ; vérification des tests : 47
  mutations, 7 trous comblés.
- [x] 41.7 « Le Tour est-il passé chez moi ? » sur le site statique (PR #634)
  (index des communes, Epic 32).
  Précisé en ouvrant la story (issue #633, 27/11/2026). Critères :
  - `npm run build:site` produit, sans réseau, `data/passages.json` :
    chaque lieu placé des itinéraires curés (hors côte posée au village
    éponyme), avec ses coordonnées et tous ses passages (année, étape,
    km) ; `GET /api/passages` sert le même index en local (test) ;
  - `passages.html` cherche par nom, sans tenir compte des accents ni de
    la casse, ou autour de la position de l'appareil (rayon au choix),
    sans rien envoyer : le calcul est fait dans le navigateur ;
  - chaque résultat donne le lieu, la distance, l'édition, l'étape et le
    km, avec un lien vers `edition.html?annee=…&etape=…` ;
  - la couverture est rappelée (éditions et étapes curées) et un
    résultat vide ne vaut pas preuve d'absence ;
  - lien dans la navigation ; e2e et axe sans violation ; aucun script en
    ligne.
  Fait : index de 11 979 lieux (même nom à moins de 1 km regroupé,
  homonymes séparés et distingués par l'étape « départ → arrivée »),
  `passages.html` (nom, « St » lu « Saint », position de l'appareil
  traitée dans le navigateur), Archives y renvoie sur le site statique.
  Relecture adverse : 5 trouvailles corrigées (homonymes, doublons de
  position, « St », plafond de 500 lignes, tests).
- [x] 41.8 Fiches de cols et frise 1903 → aujourd'hui (PR à venir, issue #643).
  Précisé en ouvrant la story (issue #643, 30/11/2026). Critères :
  - `npm run build:site` produit, sans réseau, `data/cols-history.json` :
    chaque col ou côte des itinéraires curés, regroupé par nom (sans
    accents ni casse) et position (au-delà de 5 km, homonymes séparés),
    avec un identifiant stable, sa position quand il est placé à sa
    position propre (pas une côte posée au village), et tous ses passages
    (année, étape, km et s'il est imprimé, altitude et catégorie
    imprimées) ; `GET /api/cols-history` sert le même index (test), lu
    sans réécrire `stage_itineraries.json` ;
  - l'index porte les années curées et l'intervalle de la frise : de 1903
    à la dernière édition curée, années sans Tour (1915-1918, 1940-1946)
    marquées ;
  - `col.html` sans paramètre liste les cols (recherche par nom sans
    accents ni casse, tri par nombre de passages) ; `col.html?id=…` montre
    la fiche : nom, altitudes et catégories imprimées, carte si placé,
    tableau des passages avec lien vers `edition.html?annee=…&etape=…`,
    km « ≈ » quand il n'est pas imprimé ;
  - la frise distingue, en texte et pas seulement en couleur : col franchi,
    édition curée sans ce col, édition non curée, année sans Tour ; une
    édition non curée n'est jamais présentée comme une absence ;
  - lien dans la navigation ; e2e et axe sans violation ; aucun script en
    ligne (CSP) ; attributions de carte comme ailleurs.
  Fait : index de 2 138 cols et côtes (`colsIndex`, 546 ko), regroupés
  par nom sans articles ni prépositions (« Col de Soulor » / « Col du
  Soulor ») et position à 5 km ; identifiant tiré du nom sans articles
  (« col-galibier »), suivi de la position au dixième de degré pour les
  homonymes — indépendant de l'ordre des éditions ; un passage sans
  position ne rejoint que la fiche unique de son nom, sinon une fiche
  « sans position ». `col.html` : liste cherchable, fiche (altitudes et
  catégories imprimées, passages, carte) et frise par décennie (symboles
  ▲ · ? × et texte pour lecteur d'écran). Relecture adverse : 4
  trouvailles corrigées (variantes de nom, homonymes sans position,
  identifiants instables, seuil non testé) ; vérification des tests :
  34 mutations, 6 survivantes tuées par des tests ajoutés.
- [x] 41.9 Récits Claude : échantillon de 10 étapes curées (`--dry-run`,
  coût mesuré), puis lot complet si l'échantillon est conforme. Le secret
  de dépôt `ANTHROPIC_API_KEY` est posé par l'utilisateur (02/12/2026,
  clé dédiée à limite de dépense) ; la clé ne vit que dans les Actions.
  - [x] 41.9a Workflow manuel `recits.yml` (PR #669 ; critères déclarés le
    02/12/2026, issue #668) :
    - déclenché seulement à la main (`workflow_dispatch`), jamais sur un
      push, une PR ou un horaire ;
    - essai à blanc par défaut ; le secret n'entre que dans l'étape du
      lancement réel, jamais dans l'essai à blanc ni dans `npm ci` ;
    - cibles et limite passées par variables d'environnement, validées
      (années ou année/étape, limite de 1 à 50) avant tout appel — aucune
      interpolation `${{ inputs.* }}` dans un script ;
    - un lancement réel pousse `stage_narratives.json` sur une branche
      `recits/lancement-<run>-<essai>` (jamais `main`) et écrit la dépense
      dans le résumé du job ; la fusion passe par une PR et la CI ;
    - un test lit le workflow et vérifie ces quatre points.
    Relecture adverse : 4 trouvailles corrigées — `| tee` sans pipefail
    masquait l'échec du script (`shell: bash`) ; récits payés perdus si le
    push échouait, et push refusé au « Re-run » (artefact en `always()`,
    job `pousser` séparé, essai dans le nom de branche) ; jeton en écriture
    présent pendant `npm ci` (job de rédaction en lecture seule,
    `persist-credentials: false`) ; test trop permissif (13 mutations
    rejouées, toutes tuées).
  - [x] 41.9b Échantillon réel de 10 étapes (1978/1a → 1978/9) : essai à
    blanc mesuré le 02/12/2026 à ≈ 0,14 $ hors réflexion (en local et sur
    le runner, run 46871156592), lancement réel run 46871329957, récits
    relus avant la PR. Résultat : 9 récits vérifiés, 1978/1b écarté après
    2 demandes (« 10 », « Belgique » absents des faits — refus prudent) ;
    7 récits sur 9 ont demandé une seconde rédaction. Dépense réelle
    0,50 $ (≈ 0,05 $ par étape, 3,6 fois l'estimation : réflexion et
    secondes demandes). Relecture contre les faits : superlatifs exacts
    (point culminant de 1978/4 et 1978/6, seule côte de 1978/3 et 1978/9),
    aucun nombre ni lieu inventé. Défauts : « Le 1 juillet » (date des
    faits sans « 1er », 1978/2) et « contre-la-montre » pour le contre-la-
    montre par équipes de 1978/4 (les faits ne distinguent pas les deux).
  - [x] 41.9d Harnais global des appels à Claude et des clés (issue #689,
    demande de Cédric du 02/12/2026, protections de dépense et contre
    l'abus en plus de la limite de la console Anthropic). Critères :
    - passerelle unique `pipeline/claude.js` : seule à charger le SDK, lire
      la clé, appeler l'API ; délai d'abandon et reprises fixés ; aucun
      vrai client sous `node --test` ; vérificateur obligatoire ; motifs de
      rejet rendus ; plafond par lancement (`--plafond`, workflow compris) ;
    - `Garde` pour toute route serveur : plafond du jour persistant, limite
      par IP et par utilisateur, blocage progressif, disjoncteur global,
      interrupteur `ETAPEFORGE_CLAUDE_COUPE=1` ;
    - `test/harnaisClaude.test.js` appliqué à tout le dépôt (code, pages,
      workflows), double commun `test/helpers/fauxClaude.js`, règle 17
      d'`AGENTS.md`.
    Relecture adverse : 11 trouvailles corrigées.
    - Le refus sous les tests reposait sur `NODE_TEST_CONTEXT`, absent sans
      isolation : l'accord explicite `ETAPEFORGE_CLAUDE_REEL=1` est
      désormais exigé.
    - Le budget était muet sur un coût inconnu et pouvait être crevé par
      une seule demande : refus du coût inconnu, coût maximal prévu.
    - La dépense d'un arrêt pour budget n'était pas comptée.
    - Un appelant anonyme échappait aux limites et la mémoire n'était
      jamais purgée : refus de l'anonyme, ménage, récidive oubliée.
    - Le registre se perdait entre processus, s'ouvrait sur un fichier
      illisible et était effacé par un recul d'horloge : fichier
      temporaire unique, relecture à chaque décision, refus, fusion des
      jours, réservation.
    - Contournements des motifs (import dynamique, autres paquets, CLI) ;
      détection du chargement de la passerelle ; contrôles des workflows
      (`secrets: inherit`, découpe des jobs, permissions exactes) ;
      l'interrupteur n'arrêtait pas les scripts.
    - Deux mutants survivaient.
    9 mutations rejouées, toutes tuées. Limite documentée : deux débits
    strictement simultanés de deux processus peuvent se recouvrir.
  - [x] 41.9j Mode lot (API Message Batches, moitié prix) pour les récits
    (issue #674). Critères : `claude.redigerLot` dans la passerelle
    (soumission, suivi, récupération, délai maximal avec annulation) ; même
    vérificateur que l'appel direct, rejet renvoyé avec ses écarts dans un
    second lot ; plafond vérifié avant chaque lot sur son coût maximal,
    dépense débitée à moitié prix ; `generate-recits.js --batch` (essai à
    blanc au tarif des lots) ; case « lot » dans `recits.yml`, décochée par
    défaut ; tests avec un double de lots, aucune attente réelle. Aucun
    lancement réel : le lot complet (41.9c) attend la décision de Cédric.
  - [x] 41.9i Agent de curation par la passerelle (issue #676). Critères :
    `scripts/agent-curate-stage.js` appelle Claude par `pipeline/claude.js`
    (plus de `fetch` brut ; délai d'abandon, accord explicite, `--plafond`,
    vérificateur JSON avec seconde demande), modèle par défaut aligné sur
    les récits ; son exception du harnais est retirée ; workflow manuel
    `agent-curation.yml` (entrées validées, essai à blanc par défaut,
    secret confiné à une étape, lecture seule, proposition dans le résumé
    du job) ; jamais d'écriture dans `historic_routes.json` ; tests avec
    un client injecté.
  - [x] 41.9g Récits périmés repérés et régénérés (issue #672). Critères :
    `generate-recits.js --perimes` ne rédige que les récits stockés dont les
    faits ont changé (sans cible : tout le fichier) ; chaque lancement finit
    par un bilan périmés / absents / à jour ; `recits.yml` accepte la cible
    `perimes` (mot seul, toujours manuel, essai à blanc par défaut) ; le
    nombre de récits périmés du dépôt est rapporté par `npm test`
    (diagnostic). Aucun lancement automatique : décision de Cédric.
  - [x] 41.9h Estimation calibrée et motifs de rejet journalisés (issue
    #673). Critères : l'essai à blanc rend une fourchette (une demande / deux
    demandes) et un attendu pondéré, calibrés sur les récits de 1978 stockés
    (9 récits, 15 demandes : ≈ 1,9 caractère par jeton, ≈ 970 jetons de
    sortie par demande, 6 récits sur 9 en seconde demande, entrée de la
    seconde ≈ 1,6 fois la première) ; un test recalcule chaque constante sur
    ce fichier et échoue si elle s'en écarte (calibration et contrôle sur les
    mêmes récits : la fourchette n'est pas une promesse) ; un modèle sans
    tarif donne un total « ? », jamais 0 $ ; les motifs de rejet de chaque
    demande sont journalisés, récit retenu ou écarté (stockés dans `rejets`
    depuis #689). Mesure : les 24 étapes curées de 1978, dont 9 déjà
    rédigées, ≈ 1,2 $ — contre 0,14 $ pour 10 étapes avec l'ancienne
    estimation, pour 0,50 $ réellement dépensés.
  - [x] 41.9f « 1er » pour le premier jour du mois dans les récits (issue
    #675). Critères : `dateText` écrit « 1er juillet 1978 », les autres jours
    inchangés ; un récit « Le 1er juillet… » passe la vérification ; le récit
    1978/2, périmé par ce changement, est régénéré par `recits.yml` (≤ 1 $)
    et à jour dans la même PR. Fait : run 47067258735 (2 demandes,
    0,055 $ ; première rédaction rejetée pour le nom « Juste »).
  - [x] 41.9e Récits sur le site public (issue #671). Critères : le
    récit à jour d'une étape curée est publié dans son propre fichier
    (`data/recit-<id>.json`, mêmes conditions que la route du serveur), et
    seulement pour elle ; l'« Export JSON » de la fiche (`data/stage-<id>.json`)
    reste sans récit ; la fiche statique l'affiche en texte seul, avec son
    avertissement ; test sur une édition de test 1978/2. Fait : fichier écrit
    par `scripts/build-site.js`, route statique du récit vers ce fichier,
    `loadRecit` actif en mode statique ; captures à 375 et 1280 px. Relecture
    adverse : récit d'abord joint à la fiche, donc exporté sans son
    avertissement → fichier à part.
  - [x] 41.9k Récit de chaque édition, socle des textes Claude (issue
    #677). Critères : `pipeline/textes.js` — registre de types de texte
    (`etape` inchangé, `edition` nouveau ; `col`, `commune`, `comparaison`
    à venir), faits assemblés par le code seul (villes-étapes, cols
    marquants par catégorie puis altitude, dates, distance totale
    Wikipédia nommée comme telle, étapes transcrites sur étapes au
    programme, différences avec l'édition précédente curée), vérification
    générique (nature du nombre d'après sa clé, noms des faits, aucun
    nombre en lettres), stockage `edition_narratives.json` avec empreinte
    (un texte périmé n'est pas affiché) ; `generate-recits.js --type` et
    `recits.yml` (choix du type, fichiers poussés par type, étape testée
    dans un dépôt temporaire) ; lecture par `/api/recits/:année` et
    `data/recits-<année>.json` ; affichage en tête de `edition.html`, texte
    seul, « rédigé par Claude ». Relecture adverse (avant tout appel
    payant) : vérification qui rejetait 7 textes plausibles sur 8 (mots
    courants en tête de phrase), date fabriquée avec un numéro d'étape
    acceptée, « 1re et 2e catégories » refusé → nature « étape » à part,
    catégories énumérées, mots courants élargis ; arrivée finale fausse
    quand la dernière étape n'est pas transcrite (1975), contre-la-montre
    tiré d'une note libre, « étapes au programme » comptant des lignes
    Wikipédia, distance totale non vérifiée → faits retirés ou corrigés ;
    villes dédoublonnées ; comparaison avec une édition précédente
    partielle signalée par son étendue ; course de requêtes au changement
    d'année. Échantillon réel (run 47117522916, plafond 1 $) : 10 éditions
    de 1959 à 2024, 9 récits vérifiés et 1 écarté (1985, « deux » en
    lettres deux fois), 0,70 $ ; 6 sur 10 ont demandé une seconde demande
    (« deux », « Viennent », « Comparée », « Œillon ») ; relus à la main :
    factuels, transcriptions partielles signalées, rien d'inventé repéré ;
    199 à 255 mots. Lot complet : en attente de décision (67 éditions,
    ≈ 5 $ au coût mesuré).
  - [x] 41.9l Histoire de chaque col (issue #678, PR #747). Critères (déclarés le
    03/12/2026, avant le code) : type `col` dans `pipeline/textes.js` —
    faits tirés de l'index des cols (`cols-history`) seulement, pour les
    cols d'au moins 3 passages (éditions et étapes des passages, premier et
    dernier passages transcrits, décompte par décennie, altitudes et
    catégories imprimées avec leurs éditions, étendue des éditions
    transcrites pour ne jamais parler de « première apparition dans le
    Tour ») ; consigne : rien sur les vainqueurs, coureurs, pentes ni
    massifs, aucun calcul ; même vérification générique ; stockage
    `col_narratives.json` avec empreinte ; `generate-recits.js --type col`
    (identifiants de fiche, ou `cols` : du plus franchi au moins franchi) et
    `recits.yml` (type `col`, cibles validées, fichier poussé) ; lecture par
    `/api/cols-history/:id/recit` et `data/recit-col-<id>.json` (décrit dans
    `data/SCHEMA.md`) ; affichage sur `col.html`, texte seul, « rédigé par
    Claude », masqué sans texte à jour ; tests sans réseau. Échantillon
    réel de 10 cols (plafond 1 $), relu à la main, avant tout lot.
    Relecture adverse (avant l'appel payant) : ouvreurs de phrase courants
    rejetés à tort (« Culmine », « Souvent »…) → ajoutés ; étendue des
    éditions transcrites dans les faits, qui aurait périmé les 242 textes à
    chaque édition transcrite → retirée ; « première apparition » non
    contrôlée → formules d'exhaustivité rejetées par la vérification.
    Échantillon réel (run 47124402277, plafond 1 $) : les 10 cols les plus
    franchis, 9 textes vérifiés, 1 écarté (Lautaret : « Remarque », après
    des années fabriquées par calcul en première demande), 0,62 $ ; 8 sur
    10 ont demandé une seconde demande (« cent », « deux », numéros
    d'étape énumérés) ; 159 à 197 mots ; relus à la main contre les faits
    (décennies, altitudes, années sans altitude, étapes doubles) : rien
    d'inventé repéré. Une donnée curée à revoir, hors de cette story :
    1670 m imprimés pour le Télégraphe de 1964 à 1974 (1570 m ailleurs).
    Lot des 232 autres cols : en attente de décision (≈ 15 $ au coût
    mesuré, ≈ 7,5 $ par lot).
  - [x] 41.9m Comparaison d'une édition à la précédente, partie 1 sans LLM (PR #748)
    (issue #680). Critères (déclarés le 03/12/2026, avant le code) :
    `comparaison(année)` dans `pipeline/textes.js` — édition précédente du
    Tour (années sans Tour sautées), les deux curées, sinon null ;
    villes-étapes et cols (noms sans précision entre parenthèses) nouveaux,
    absents et communs, décomptes ; étendue de chaque transcription
    (étapes transcrites sur étapes au programme) ; servie avec les récits
    (`/api/recits/:année`, `data/recits-<année>.json`, décrite dans
    `data/SCHEMA.md`) ; section « Par rapport à <année> » sur
    `edition.html`, HTML échappé, transcription partielle signalée. La
    partie 2 (texte rédigé par Claude à partir de ces seules différences)
    suit, avec son échantillon de 10 paires. Relecture adverse : variantes
    de graphie d'un même lieu (« Col du Soulor » / « Col de Soulor »,
    « Alpe d'Huez » / « L'Alpe d'Huez » : au moins 19 paires) comptées
    nouvelles et absentes → clé de comparaison sans articles ni
    ponctuation, testée sur toutes les éditions ; avertissement de
    transcription partielle qui ne parlait que des « absents » → par année,
    « nouveau » si la précédente est partielle, « absent » si la courante
    l'est ; nombres échappés.
  - [x] 41.9n « Le Tour chez moi », texte par commune (issue #679, PR #750).
    Critères (déclarés le 03/12/2026, avant le code) : type `commune`
    dans `pipeline/textes.js` — identifiant de lieu stable (nom en ASCII,
    position au centième de degré pour les homonymes) ; villes (ni cols,
    ni côtes, ni lieux-dits) traversées par au moins 3 éditions
    transcrites ; faits tirés de l'index des passages seulement (éditions,
    étapes, rôle — ville de départ, d'arrivée ou traversée —, km imprimé
    d'une traversée, décennies, cols curés à moins de 10 km) ; consigne
    sans coureur, département ni anecdote ; vérification générique et
    formules d'exhaustivité refusées (« première fois », « jamais ») ;
    `commune_narratives.json` avec empreinte ; `generate-recits.js --type
    commune` et `recits.yml` ; lecture par `/api/passages/recits` (index
    des communes qui ont un texte à jour) et `/api/passages/recit/:id`,
    `data/recits-communes.json` et `data/recit-commune-<id>.json` (décrits
    dans `data/SCHEMA.md`) ; affichage dans le bloc du lieu sur
    `passages.html`, texte seul, « rédigé par Claude ». Échantillon réel de
    10 communes (plafond 1 $), relu à la main, avant tout lot.
    Relecture adverse : lecture d'un texte à ~60 ms (index des passages et
    faits recalculés à chaque lecture : ~2 min par chargement de
    passages.html avec 1848 textes) → index et faits mémorisés, 50 textes
    lus en moins de 1,5 s (testé) ; formules d'exhaustivité incomplètes
    (« toujours », « chaque édition », « record ») → ajoutées ; requêtes de
    textes sans plafond ni cache côté page → 30 au plus par affichage,
    cache, nouvel essai après échec ; étape qui part et arrive dans la
    commune comptée deux passages → un passage par étape ; suffixe
    d'identifiant qui remplaçait un nombre du nom → ajouté au nom entier.
    Échantillon réel (run 47130060784, plafond 1 $) : les 10 communes les
    plus traversées, 8 textes vérifiés, 2 écartés (Pau, Luz-Saint-Sauveur :
    numéros d'étape énumérés « 17 et 18 », « deux »), 0,55 $ ; 129 à 151
    mots ; relus à la main contre les faits (rôles, km, départs et
    arrivées de Laruns, Albertville, Bordeaux) : rien d'inventé ; deux
    imprécisions de style (« dès le lendemain », déduit ; « la caravane »
    pour le peloton) et des décimales à point → consigne précisée pour les
    prochains textes. Donnée curée à revoir, hors de cette story : 2026,
    étape 21, « Paris Champs-Élysées » en ville de départ. Lot des autres
    communes (1838) : en attente de décision (≈ 100 $ au coût mesuré).
  - [x] 41.9o Comparaison d'une édition à la précédente, partie 2 : texte
    rédigé par Claude (issue #680, PR #751). Critères (déclarés le 03/12/2026, avant
    le code) : type `comparaison` dans `pipeline/textes.js` — faits tirés
    de `comparaison(année)` seulement (listes tronquées à 10 lieux, totaux
    gardés, étendue des deux transcriptions) ; consigne sans calcul,
    coureur, distance totale ni raison d'un changement, transcriptions
    partielles dites ; vérification générique et formules (« inédit »,
    « jamais ») refusées ; `comparison_narratives.json` avec empreinte ;
    `generate-recits.js --type comparaison` et `recits.yml` ; servi par
    `/api/recits/:année` (`comparaison_texte`, décrit dans SCHEMA.md) ;
    affiché en tête de la section « Par rapport à », texte seul. Échantillon
    réel de 10 paires (plafond 1 $), relu à la main, avant tout lot.
    Relecture adverse : différence calculée acceptée quand elle égalait un
    autre nombre des faits (18 années sur 67) → nombre suivi de « de
    plus/de moins » ou précédé d'« écart », « hausse », « soit »… rejeté ;
    transcription partielle non signalée acceptée (28 années sur 40) →
    exigée quand l'un des deux côtés est partiel ; formules sans limite
    de mot (« historique » rejeté) → « pour la première fois », « jamais »,
    « inédit », « record » en mots entiers ; ouvreurs de phrase ajoutés.
    Échantillon réel (run 47132197854, plafond 1 $) : 10 paires de 1960 à
    2020, 2 textes vérifiés (1960, 1985), 8 écartés, tous pour « deux »
    dans « les deux éditions », 0,59 $ ; les 2 textes relus contre les
    faits : fidèles, transcription partielle de 1985 signalée. Correctif :
    « les deux éditions/parcours » accepté dans ce seul contexte (testé).
    Second essai sur 4 paires (≈ 0,40 $) refusé par la permission de la
    session : en attente de l'accord de Cédric, comme le lot (66 paires,
    ≈ 4 $).
  - [x] 41.9p Expliquer les écarts de ma trace, éditeur local (issue #681, PR #804,
    usage B1, socle B). Critères (déclarés le 07/12/2026, avant le code) :
    `pipeline/ecartsTrace.js` calcule les faits sans Claude — distances et
    dénivelés des deux tracés, sorties de la trace à plus de 300 m du
    parcours sur au moins 0,5 km (km de début et de fin, longueur, écart
    maximal), part du parcours non suivie ; le nom des tracés n'entre
    qu'en donnée. Socle B : `claude.disponible(env)` (clé de l'utilisateur
    et accord ETAPEFORGE_CLAUDE_REEL=1, sans ETAPEFORGE_CLAUDE_COUPE) dans
    la passerelle, seul endroit qui lit la clé ; `GET /api/claude/etat`
    ne rend qu'un booléen ; `POST /api/stages/:id/ecarts/:ref` valide
    les deux identifiants (règle 8), passe par la Garde (registre dans le
    dossier de données) avant la demande et débite la dépense réelle même
    en échec, `rediger` avec la vérification générique ; sans clé : 503
    et bouton absent. Bouton « Expliquer les écarts » dans `compare.html`,
    texte posé en `textContent`. README : l'option et son coût. Tests avec
    le double fauxClaude ; relecture adverse sécurité (fuite de clé,
    injection par un nom de trace).
  - [x] 41.9q Récit de mon étape, éditeur local (issue #682, PR #807, usage B2).
    Critères (déclarés le 07/12/2026, avant le code) : socle B factorisé
    dans `backend/claudeLocal.js` (une Garde pour toutes les routes B,
    boucle locale, page de l'éditeur, débit même en échec), B1 le
    réutilise sans changer de comportement ; `pipeline/recitPerso.js`
    tire les faits de l'étape générée de l'utilisateur seulement (pas
    d'une étape historique importée) : départ, arrivée, villes avec leur
    km, cols détectés avec km du sommet, altitude et catégorie, distance ;
    vérification de `recits.verifyNarrative` ; récit stocké en base
    (migration, table dédiée) avec l'empreinte des faits, rendu seulement
    si l'empreinte égale celle des faits actuels ; `GET` sans clé (lecture
    seule), `POST` par le socle ; fiche d'étape : bouton « Rédiger le
    récit » affiché seulement si disponible, texte en `textContent`.
    Tests avec le double fauxClaude ; relecture adverse.
  - [x] 41.9r Proposer des points de passage, éditeur local (issue #683, PR #812,
    usage B3). Critères (déclarés le 08/12/2026, avant le code) :
    `pipeline/viasProposees.js` — faits d'une étape générée hors
    tolérance (départ, arrivée, distances officielle et générée, écart,
    vias actuels ; le nom n'entre qu'en donnée), consigne « des noms de
    lieux seulement », vérificateur de format partagé avec
    `scripts/agent-curate-stage.js` (déplacé, pas dupliqué) ; chaque lieu
    proposé est géocodé puis l'étape est routée avec ces vias, sans rien
    écrire, et la page reçoit la distance obtenue et l'écart ; route POST
    par le socle B (boucle locale, Garde, débit) ; l'application passe
    par `PUT /api/stages/:id` existant, au geste de l'utilisateur et après
    confirmation, puis la regénération ; jamais d'écriture dans les
    données curées. Fiche d'étape : bouton affiché seulement si l'étape
    est hors tolérance et Claude disponible ; textes du modèle en
    `textContent`. Tests avec double fauxClaude, géocodeur et routeur
    injectés ; relecture adverse.
  - [x] 41.9c Lot complet (accord de Cédric le 26/12/2026) : API Message
    Batches, 39,63 $ (paquet d'essai et reprise compris). 1633 récits sur
    1653 étapes curées. Deux étapes d'un seul point n'en ont pas (1986/0,
    2026/21, #929). La reprise après 41.9s a récupéré 132 des 150 étapes
    écartées ; 18 restent rejetées par la vérification, sans autre relance.
  - [x] 41.9s Faux rejets du vérificateur de récits (journaux du lot 41.9c,
    26/12/2026). Critères : (1) les mots français ordinaires rejetés comme
    noms propres (« Vient », « Peu », « Commence », « Aucun »…) sont tolérés ;
    un nom inventé reste refusé, un nombre en lettres aussi ; (2) un nom en
    « œ » ou « æ » présent dans les faits est accepté ; (3) « Wikipédia »
    n'est accepté que si les faits portent sa distance ; (4) une étape de
    moins de deux points n'a pas de faits, donc pas de récit.
- [x] 41.10 Points juridiques (§ 5 de l'étude, PR #655) dans `NOTICE.md` et sur le
  site : mention ASO, citation des profils sans republier les images,
  conditions BRouter et OSRM.
  Critères d'acceptation (déclarés le 01/12/2026, issue #653) :
  (1) `NOTICE.md` a une section « Site public » : marque « Tour de France »
  d'ASO (ni logo, ni charte, ni maillot ; mention d'indépendance ;
  conditions d'ASO non lues, dit comme tel), profils du Dico du Tour cités
  par lien sans image republiée (statut à confirmer avec le site), et
  conditions des serveurs publics BRouter et OSRM telles qu'écrites à leur
  source, avec l'URL — ce qui n'y est pas écrit est dit absent, pas
  supposé ; (2) les attributions du pied de chaque page (`ATTRIBUTIONS`)
  citent le Dico du Tour pour les itinéraires village par village ; (3) la
  page d'une édition dit, à côté du lien vers le profil, que l'image n'est
  pas reprise ; (4) des tests qui échouent sans chaque changement, dont un
  qui refuse toute balise `<img>` alimentée par `source_url` dans le
  frontend ; (5) porte verte, vérification Playwright de la page d'édition
  avant/après.
  Fait : section « Site public » de `NOTICE.md` ; Dico du Tour dans
  `ATTRIBUTIONS` ; `EFEdition.sourceHtml` (lien http(s) seulement, « image
  non reprise ») ; `test/mentionsJuridiques.test.js`, dont une liste
  blanche des usages de `source_url` dans le frontend. Vérifié en
  navigateur sur 1965 : pied et lien affichés, aucune image du Dico du
  Tour, aucune erreur de console. Relecture adverse : NOTICE disait les
  conditions OSRM « lues » alors que seules les règles de l'ancien
  serveur l'étaient (reformulé, Referer ajouté) ; schéma `javascript:`
  accepté par le lien (refusé, testé) ; attributions communes à toutes
  les pages (dit dans NOTICE) ; test d'image contournable (remplacé par
  la liste blanche) ; commentaire déplacé.
- [x] 41.12 Serveur MCP local (issue #687, PR #749). Critères (déclarés le
  03/12/2026, avant le code) : `scripts/mcp-server.js`, `npm run mcp`,
  JSON-RPC 2.0 sur stdio sans dépendance (initialize, ping, tools/list,
  tools/call ; notification sans réponse ; erreurs -32700/-32600/-32601/
  -32602) ; outils `chercher_commune`, `etapes_edition`, `passages_col`
  (filtre par années), `fiche_etape`, en lecture seule des itinéraires
  curés, chaque réponse avec sa source ; entrées validées, erreur d'outil
  et jamais d'exception (règle 8) ; test de chaque outil et d'une session
  stdio complète dans un processus au réseau interdit ; installation
  documentée dans le README (Claude Code, Claude Desktop) ; rien publié
  sur un registre.
  Relecture adverse : réponses de 47 à 187 ko (texte indenté en double
  du contenu structuré, passages sans plafond) → JSON compact, 60
  passages au plus par lieu avec le total et `passages_tronques`,
  `tronque` au-delà de 20 lieux ; recherche par préfixe (« Pau » trouvait
  Paulhac) → mots entiers ; champs en trop, nom d'outil non textuel,
  identifiant de requête null ou objet, plage d'années inversée → refusés.
- [x] 41.13 Revue de fin de routine du 03/12/2026 (diff 7fb99e7..main,
  PR #718 à #749, agent dédié). Critères : tous les HIGH et MEDIUM
  corrigés, LOW dans l'issue « RAF backlog 03/12 ». Résultat : aucun HIGH ;
  MEDIUM — la note « année non transcrite » d'edition.html restait
  affichée au-dessus de l'édition choisie ensuite → masquée au changement
  d'année (vérifié par Playwright : 1930 puis 1980) ; LOW corrigés en
  passant : `editionFacts` et `comparaison` partagent la même édition
  précédente (années sans Tour), `cols-history.json` documente
  `lat`/`lon` facultatifs et `at_village`.
- [x] 41.3 Reprises sans décision produit, applicables dans tous les cas
  (après accord) : test des chiffres de la documentation, porte locale lue
  dans `ci.yml`, workflow « sources publiques » qui ouvre une issue, budget
  de taille, modèles d'issue et de PR.
  Découpée le 01/12/2026, une PR par sous-item :
  - [x] 41.3a Modèles d'issue et de PR (issue #656, PR #657). Critères :
    - `.github/ISSUE_TEMPLATE/` porte un modèle « Problème » aux trois
      sections de la règle 11 (Constat, Scénario reproductible, Impact
      attendu) et un modèle « Story » (epic, critères d'acceptation
      vérifiables) ;
    - `.github/pull_request_template.md` reprend la forme des PR du dépôt
      (`Closes #n`, Contenu, Relecture adverse, Vérifications avec codes
      de sortie) ;
    - un test échoue si un modèle manque ou perd une section.
    Fait : `probleme.md`, `story.md`, `config.yml` (issues libres
    gardées), `pull_request_template.md` ; `test/modelesGithub.test.js`
    (2 tests sur 3 échouent sans `ISSUE_TEMPLATE/`). Modèles sans code :
    pas de relecture adverse dédiée (règle 11).
  - [x] 41.3b Test des chiffres de la documentation (issue #658, PR #659). Critères :
    - les chiffres qui dérivent à chaque ajout ne sont plus figés
      (`docs/TESTING.md` : fichiers de test ; `docs/PRD.md` :
      vérifications de la démo) et un test refuse leur retour ;
    - ceux qui restent sont comparés à leur source : nombre et noms des
      dépendances directes et de développement
      (`.claude/skills/revue-globale/SKILL.md` contre `package.json`),
      nombre de checks de CI requis (`CLAUDE.md` contre les jobs de
      `.github/workflows/ci.yml`, matrice comprise) ;
    - le test échoue sur les chiffres actuels de `main` (6 en dev au lieu
      de 8).
    Fait : `test/docChiffres.test.js` (5 tests) ; TESTING.md et PRD.md ne
    figent plus de compte ; liste des dépendances de la revue globale à
    jour (8 en dev) ; mentions « N dépendances directes » de README et
    `docs/` contrôlées (une mutation à 4 fait échouer le test). Test et
    documentation seuls, sans code applicatif : pas de relecture adverse
    dédiée (règle 11).
  - [x] 41.3c Porte locale lue dans `ci.yml` (issue #660, PR #661). Critères :
    - `npm run porte` (`scripts/porte.js`) lit les commandes `run:` des
      jobs de `.github/workflows/ci.yml` et les lance dans l'ordre, en
      sautant l'installation (`npm ci`, `playwright install`) et le job
      `docker` (dit comme tel) ; elle s'arrête au premier échec et rend
      son code de sortie ;
    - `--liste` affiche les commandes sans les lancer ;
    - un test vérifie la lecture sur le vrai `ci.yml` et sur un exemple
      (étape ajoutée → reprise ; `run: |` multiligne refusé plutôt que mal
      lu) ;
    - le skill `porte` renvoie à `npm run porte` ; les « 10 vérifications »
      figées (skill, nom d'étape de `ci.yml`) disparaissent.
    Fait : `scripts/porte.js`, `test/porte.test.js` (8 tests), skill,
    AGENTS.md et CLAUDE.md ; `npm run porte` vert dans le worktree (5
    commandes, e2e avec `E2E_CHROMIUM`). Relecture adverse : la première
    version effaçait `data/`, la vraie base de l'utilisateur, sans le
    dire — remplacé par un `ETAPEFORGE_DATA_DIR` temporaire ; `if:`,
    `env:`, `working-directory`, `continue-on-error`, guillemets,
    commentaires, `${{ }}` et `run:` hors étape étaient lus de travers —
    désormais refusés ; job Docker reconnu à son contenu, pas à son nom ;
    CRLF, indentation à 4 et commentaires de clé lus ; signal et erreur
    de lancement dits dans le message d'échec.
  - [x] 41.3d Workflow « sources publiques » qui ouvre une issue (voir « Trois
    passages du 29/12/2026 »).
  - [x] 41.3e Budget de taille du premier écran (voir « Version 2.3, petites
    tâches », 23g.2).
- [x] 41.4 Récits d'étapes rédigés par Claude : le mécanisme (demande de
  l'utilisateur du 11/11/2026, « regarde pour implémenter Claude API dans le
  logiciel », en parallèle de la routine). Conception de l'étude (§ 4) :
  génération hors du serveur, par un script, jamais dans le navigateur ni
  à chaque visite. Le périmètre complet, le budget et la clé
  `ANTHROPIC_API_KEY` restent à fournir par l'utilisateur (41.2) : aucune
  génération payante n'est lancée dans cette story.
  Critères d'acceptation :
  - les faits d'une étape curée sont assemblés par le code seul (villes,
    km, côtes et cols avec altitude et catégorie imprimées, date, distance
    officielle, source), avec une empreinte ;
  - la consigne interdit tout nom, chiffre, vainqueur ou anecdote absent
    des faits (règle 12) ;
  - chaque nombre et chaque nom propre du texte est vérifié contre les
    faits ; un texte qui échoue est redemandé une fois avec la liste des
    écarts, puis écarté (jamais stocké non vérifié) ;
  - le texte est stocké dans `pipeline/data/stage_narratives.json` avec le
    modèle, la date, les jetons, le coût et l'empreinte des faits ; il
    n'est plus affiché quand les faits ont changé ;
  - le script n'appelle l'API qu'avec une clé, s'arrête à `--limit`
    étapes (10 par défaut, l'échantillon de l'étude), et `--dry-run`
    montre les faits et le coût estimé sans appel ;
  - la fiche d'étape affiche le récit en texte seul (pas d'`innerHTML`),
    marqué « rédigé par Claude » avec le modèle ; le serveur n'appelle
    jamais l'API ;
  - le client Claude est injecté dans les tests (aucun appel réseau, aucun
    mock de `fetch` global, règle 6) ; relecture adverse avant la PR.
  Fait : `pipeline/recits.js`, `scripts/generate-recits.js`, route
  `GET /api/stages/:id/recit`, section « Récit de l'étape » de la fiche ;
  aucune génération lancée (pas de clé). Relecture adverse : la
  vérification acceptait un nombre de n'importe quelle nature (désormais
  typé km / altitude / catégorie / date), les nombres en lettres, et des
  faux refus (« Départ », « Au-delà ») ; des km estimés entraient dans les
  faits (omis) ; un récit pouvait s'afficher sur une étape réordonnée ou
  une édition créée à la main (date des faits et `source` exigées) ; le SDK
  passe en dépendance de développement. Limites documentées : un nombre
  juste peut être rattaché au mauvais lieu, un nom sans majuscule n'est pas
  détecté.

- [ ] 41.11 Refonte graphique et UX (audits lead designer et UX du
  02/12/2026, demande de Cédric ; issues #691 à #712). Gains rapides d'abord,
  une PR par issue, captures Playwright avant/après à 1280 et 375 px ; les
  issues à décision (#693, #698, #707, #708) reçoivent une proposition, pas
  de code, avant la réponse de Cédric.
  - [x] 41.11a Tableaux lisibles et nombres formatés (issue #695).
    Critères : aucune valeur à plus de 2 décimales à l'écran (contrôle e2e
    sur toutes les pages, 1967 ajoutée : « 9,300000000000004 » km avant) ni
    dans les données publiées (km du contrôle arrondis au dixième) ; texte à
    gauche, nombres à droite en chiffres tabulaires dans les tableaux
    publics ; sous 640 px, vue empilée avec intitulés pour les étapes de
    l'édition, ses points de passage et le tableau de `tour.html` (aucun
    tableau plus large que sa carte à 375 px, contrôle e2e) ; boutons de
    ligne d'au moins 24×24 px (contrôle e2e ; 9×17 px avant).

  - [x] 41.11b Navigation sans mots coupés, menu tactile à 44 px (issue
    #692). Critères : de 721 à 1440 px, aucun lien de nav sur deux lignes,
    public et local (contrôle e2e à 6 largeurs ; avant : tous les liens sur
    deux lignes à 1024 px) — la nav passe en menu ☰ dès que ses liens ne
    tiennent plus (`EF.fitNav`, mesuré, au lieu du seuil fixe de 720 px) ;
    ☰ à droite, 44×44 px (31×29 avant), `aria-controls` et `aria-expanded` ;
    `overflow-wrap: anywhere` réservé au code et aux URL (`a.url`) ; aucun
    mot coupé en plein milieu dans les tableaux, à toutes les largeurs
    (contrôle e2e ; avant : « Hautacam » dans `tour.html` à 375 px).

  - [x] 41.11c Focus visible, lien d'évitement, landmarks (issue #709).
    Critères : anneau de focus `--focus` à 9,4:1 sur `--fond`, 10,1:1 sur
    `--carte`, 7,2:1 sur `--sable` (jaune avant : 1,35:1 et 1,03:1), jaune
    sur la barre noire (test `contrast.test.js`) ; lien « Aller au contenu »
    au premier Tab de chaque page, vers le `<main>` (recherche de passages
    au 2ᵉ Tab, 9 avant) ; bandeaux (démo, nouveautés) dans `<main>` ;
    en-têtes de colonne vides nommés ; e2e : 0 violation axe, toutes
    gravités, sur les pages publiques à 1440 et 375 px.

  - [x] 41.11d Le GPX exporte le tracé routé (issue #701, préalable au GPX
    public #684). Critères : un `trkpt` par point de la géométrie routée
    (au lieu d'un par échantillon d'altimétrie : 348 pour 3816) ; distance
    du GPX réimporté à moins de 1 % du tracé (test sur une route sinueuse,
    où les échantillons seuls perdent plus de 5 %) ; altitude interpolée
    entre les échantillons qui encadrent le point le long du tracé, juste
    dans des lacets serrés, ré-ancrée après une zone de confidentialité ;
    aucune altitude dans un trou de couverture
    (règle 10) ; repli sur les échantillons sans géométrie.

  - [x] 41.11e Vitrine sans contenu aberrant (issue #699). Critères : la
    vitrine de l'accueil public n'est choisie que parmi les étapes dont le
    tracé finit à moins de 500 m du lieu d'arrivée (`pipeline/vitrine.js`,
    testé ; sinon pas de vitrine) ; les records du catalogue des cols
    excluent les montées de plus de 20 % de moyenne sur plus de 3 km et le
    disent sous les records (`EF.recordsCols`) ; les deux données fautives
    ont leur issue de curation (#728 Cahors → Hautacam 1994, #729 « Côte de
    Chamonix-Mont-Blanc »).

  - [x] 41.11f Le site public sans vocabulaire ni commandes d'outil (issue
    #694). Critères : classe `ef-static` posée par `static.js`, blocs
    `.outil-local` masqués (import, vignettes « mythiques » qui importaient,
    tuiles « explorées », `npm run demo:2027`) ; bandeau public sans commande
    d'installation ; « reconstituée » au lieu de « générée » ; « Contrôles
    de cohérence » au lieu de « Audits qualité (checks) » ; routeur non
    nommé sur la fiche publique ; lien « sources et licences » vers
    `NOTICE.md` dans le pied de page, qui garde l'attribution complète
    (routeurs compris : la politique d'usage d'OSRM demande d'afficher la
    source des routes — question juridique laissée à Cédric, seul écart au
    critère « ni osrm ni brouter ») ; messages des contrôles sans anecdote
    de curation (test), textes déjà stockés nettoyés à la publication
    (`pipeline/textePublic.js`) ;
    « Export JSON » public devenu un téléchargement « Données (JSON) » ;
    Archives : détail d'une édition chargé à son ouverture (requêtes de
    données constantes, une par édition avant : 113 au catalogue).

  - [x] 41.11g L'accueil public devient l'entrée du site d'histoire (issue
    #691). Critères : plus de « démo » dans le titre ni le h1 (« Le Tour de
    France, étape par étape ») ; h1 et accroche dans le premier écran à
    375 px ; champ « commune » vers `passages.html` ; trois entrées
    (éditions, cols dans l'histoire, passé chez moi) ; « site indépendant,
    non affilié à ASO » avant elles ; plus de bandeau d'installation sur
    aucune page, seulement l'encart « Créer ses étapes (version locale) »
    en bas de l'accueil, captures dans un `<details>` ; accueil mesuré à
    69 Ko et 2,8 s en Slow 4G, CPU ×4 (342 Ko et 8,9 s avant ; mesure unique) ; axe : 0
    violation. Test `accueilPublic.test.js` sur le site construit.

  - [x] 41.11h « Passé chez moi ? » lisible sur téléphone, état vide utile
    (issue #696). Critères : résultats groupés par lieu (un bloc par lieu,
    nombre de passages, distance seulement en recherche autour de soi),
    passages du plus récent au plus ancien, sans tableau ni défilement
    horizontal à 390 px ; état vide qui nomme les éditions non transcrites
    (« 1903–1958 ») et propose la recherche autour de sa position et les
    Archives ; un lien `?etape=` fait défiler `edition.html` jusqu'au détail
    de l'étape et y place le focus (avant : haut de page, détail à 5 000 px).

  - [x] 41.11i Maillage entre étape, col et reconstitution (issue #697).
    Critères : chaque col ou côte d'une étape curée porte l'identifiant de
    sa fiche (`col_id`, même index que `col.html` — test sur 1965, 1978,
    2024) et en est un lien dans « Village par village » ; chaque case
    franchie de la frise d'un col mène à l'étape (cases portées à 24×24 px,
    axe `target-size`) ; la fiche de reconstitution renvoie à l'itinéraire
    curé et à l'histoire de ses cols curés ; parcours édition 1978 → étape
    16 → col du Luitel en 2 clics depuis l'édition (Playwright, 1280 et
    375 px ; 6 à 8 actions avant, dont une saisie).
  - [x] 41.11k Graphiques lisibles sur téléphone et en bureau (issue #703).
    Critères : le viewBox du profil 2D et des profils de côte suit la
    largeur intérieure réelle du conteneur (1 unité = 1 px, plancher 280) ;
    aucun texte de profil sous 11 px rendus à 375 et 1280 px (mesuré avant :
    6,1 px au profil, 2,6 px aux côtes à 375 px) ; aucune étiquette de
    sommet n'en recouvre une autre (oblique, sinon omise : le repère reste) ;
    titre de côte raccourci avec « … » et texte complet en `<title>` ;
    légende de la teinte de pente (< 5 % · 5–8 % · 8–10 % · > 10 %) sous le
    profil ; axes en `#5f5134` (≥ 4,5:1 sur le fond et sur blanc), jetons
    `--chart-*` égaux à `EFProfile.CHART` ; contrôles e2e (texte ≥ 11 px,
    chevauchements en rectangles orientés) sur `stage.html` aux deux
    largeurs et après rotation 1280 → 375 px ; comparateur à la largeur
    intérieure, graduations à 11. Relecture adverse : noms de cols proches
    omis à tort (boîte englobante d'oblique) corrigé par un test exact,
    pose des cols les plus durs d'abord, nom omis gardé en infobulle du
    repère ; profils de côte redessinés au redimensionnement. Non couvert :
    la vue 3D (`renderRibbon3D`, largeur fixe 1080) — reste à faire.

  - [x] 41.11j États limites, page 404 et récits dans edition.html (issue
    #712). Critères : une année non transcrite (`edition.html?annee=1950`)
    est annoncée avec les trois éditions les plus proches et les Archives
    (avant : 2026 affichée sans un mot) ; la fiche introuvable du site public
    ne cite plus l'éditeur ; `404.html` propre au site (base du site,
    navigation sans script, retour à l'accueil) ; « Récit de l'étape » dans
    le détail d'étape d'`edition.html` (texte seul, avertissement), lu dans
    `data/recits-<année>.json` en statique et `GET /api/recits/:année` en
    local — seulement les récits à jour.
  - [x] 41.11l Catalogue des cols paginé (issue #705). Critères : 200
    lignes rendues, « Afficher N de plus » (focus sur la première ligne
    ajoutée), un filtre ou un tri repart de la première tranche ; l'index
    publié `data/climbs.json` est en colonnes (lignes en tableaux, noms
    d'étape et d'édition en dictionnaires, relu par `EF.climbsIndex`),
    les profils vont dans `data/climbs-stage-<id>.json`, lus au dépliage
    (route locale `GET /api/climbs/stage/:id`) ; curseur en classe CSS (plus
    de style en ligne par ligne). Vérifié : e2e sur 450 côtes à 375 px
    (200 → 400 → 450, bouton masqué en fin de liste, < 500 éléments
    `[style]`, profil chargé au dépliage, filtre) ; test de construction
    (index sans `km_blocks`, profil par étape) ; tri et filtres inchangés.
    Relecture adverse : dépliages concurrents (le plus ancien écrasait le
    dernier, aria-expanded faux) → jeton de demande, un second clic
    referme même pendant le chargement ; « Afficher plus » ajoute les
    lignes sans refermer le profil ouvert ; panne de chargement annoncée ;
    compteur `aria-live` hors du bloc masqué ; test du filtre rendu
    discriminant (e2e : 4 échecs sur la version précédente). Index : ≈ 1,4 Mo en
    objets → ≈ 0,56 Mo en colonnes (estimé sur 5 597 lignes synthétiques).
    Temps en Slow 4G non mesuré ici (6 côtes en base locale) : à relever
    sur le site publié.
  - [x] 41.11m Cartes et page col lisibles (issue #704). Critères : fonds
    actuels (Plan IGN, OSM : classe `fond-actuel`) désaturés en CSS, les
    fonds historiques gardent leurs couleurs ; tracés du Tour, de
    l'édition et de l'étape bordés d'un liseré #141414 ; pastille du col
    nommée en permanence, au-dessus, sur plusieurs lignes au besoin ;
    frise à glyphes `--fs-sm`, une décennie par ligne sous 640 px (cases
    déjà à 24 px, légende en texte depuis 41.11i). Mesuré sur capture avec
    les vraies tuiles, tracés masqués : Plan IGN (fond par défaut en
    France, étape 1) moyenne #e1e1de, liseré 14,1:1 ; OSM (tour de démo)
    #d3d9cc, liseré 12,8:1. La désaturation seule ne change presque rien
    au contraste de luminance (plaine 3,25 → 3,24 sur IGN, accidentée
    2,17) : l'orange #e67e22 n'atteint pas 3:1 même sur du blanc, d'où le
    liseré plutôt qu'un changement des couleurs de type. Relecture
    adverse : nom long coupé par le bord de la carte sur téléphone
    (« Montée de Saint-Nizier-du-Moucherotte », bord droit 417 px pour une
    carte de 355 → 258 px) et fonds historiques désaturés, corrigés ;
    mesure refaite sur le fond IGN. Contrôles e2e : fonds actuels
    désaturés, liseré présent, col nommé et dans la carte (page du nom le
    plus long), décennies sur des lignes distinctes à 375 px.
  - [x] 41.11n Méthode et glossaire, aides contextuelles (issue #702).
    Critères : page publique `methode.html` (lien en pied de page) couvrant
    sources, reconstitution, itinéraire, écart et tolérance, couverture,
    « ≈ » et « ? », point placé, catégories HC à 4, score, FIETS et récits
    Claude, chacun avec une ancre ; source unique `EF.GLOSSAIRE` lue par la
    page et par chaque bouton « ? » (`EF.aide`, `data-aide`) : bouton avec
    `aria-expanded`/`aria-controls`, bulle au toucher, au clic et au
    clavier, Échap rend le focus, lien vers la section ; plus de `title`
    seul pour FIETS ; une seule définition de l'écart, (mesuré − référence)
    ÷ référence, la référence nommée. Boutons hors des en-têtes de tableau
    (masqués en vue empilée). Tests : seuils de catégorie et tolérance du
    glossaire = ceux du pipeline ; chaque bouton vise un terme existant ;
    e2e : page, ancre mal formée, bulle au toucher et au clavier à 375 px,
    axe bulle ouverte. Relecture adverse : ancre mal formée qui supprimait
    menu et pied de page ; colonne « Catégorie » de col.html (catégorie
    imprimée) expliquée par la catégorie calculée → terme distinct ;
    définitions de « placé » et de la couverture alignées sur le code.
  - [x] 41.11o Jetons du design system, composants dédoublonnés (issue
    #706). Critères : aucune couleur hexadécimale hors de `:root` dans
    `style.css` (sauf #fff), 16 jetons nommés pour les valeurs déjà en
    usage ; composants uniques `.tile` (accueil, sorti du `<style>` de
    build-site), `.swatch` (trois variantes de pastille), `.close-btn`
    (visite guidée et « Quoi de neuf »), colonnes `.num`/`.txt` posées sur
    l'en-tête et recopiées par `EF.labelCells` (fin des règles `nth-child`
    par tableau) ; les 52 `style=` des HTML devenus des classes (seul l'état
    `display:none`, basculé par le JS, reste) ; `DESIGN_SYSTEM.md` à jour ;
    `test/designSystem.test.js`. Vérifié : `scripts/compare-styles.js`
    (nouveau, protocole de l'Epic 20 outillé) — styles calculés et boîtes
    de chaque élément identiques avant/après sur 9 écrans du site statique
    et 8 de l'application locale (connexion, traces, diagnostic compris),
    à 1280 et 375 px. Relecture adverse : curseur « grabbing » de la vue 3D
    figé par un !important (le JS le bascule en ligne) → classe sans
    !important, test ; outil élargi (éléments masqués, ::before, bordures
    latérales, min-width, overflow-x, contrôle de page en erreur) ; test
    des colonnes .num identiques aux anciennes nth-child.
  - [x] 41.11p Suggestions de lieux distinguables dans l'éditeur (issue
    #711). Critères : chaque suggestion affiche son nom, sa commune quand
    elle diffère, son département (table INSEE `pipeline/departements.js`)
    et son type (commune, bourg, lieu-dit, col, sommet, rue, catégorie POI) ;
    une commune n'est proposée qu'une fois, à son bourg (POI « lieu-dit
    habité » du nom de la commune) plutôt qu'au centre du territoire
    communal ; jamais deux libellés identiques (coordonnées ajoutées en
    dernier recours) ; libellé enregistré sur le point inchangé. Tests sur
    les réponses réelles de la Géoplateforme (« Laruns », « Pau »,
    « Tourmalet », fixtures) : pour « Laruns », le village (42,986 /
    −0,422) en premier, plus le centre communal (42,8957 / −0,4161).
    Relecture adverse : clé de cache versionnée (le cache de 180 jours
    resservait les anciennes suggestions) ; collectivités d'outre-mer
    (975, 977, 978, 98x) ; catégorie IGN avant le nom (« Alpe d'Huez
    Tourisme » n'est plus un col) ; « administratif » remplacé par la
    catégorie suivante ; tests rendus discriminants. Vérifié dans l'éditeur
    local (Playwright) : six suggestions distinctes pour « Laruns ».
  - [x] 41.11q Comparateur : choisir une étape sans liste de 2423 options
    (issue #710). Critères : chaque sélecteur est groupé par édition
    (`optgroup`, éditions récentes d'abord, traces personnelles en tête) et
    précédé d'une recherche (nom, ville, année ; sans accents ni casse) ;
    sans `?b=`, l'étape B est la plus proche de A (départs et arrivées, dans
    un sens ou l'autre ; liste des étapes enrichie de `start_lat/lon`,
    `end_lat/lon`, premier et dernier point placés) ; sans `?a=`, A est la
    première étape de l'édition la plus récente (plus 1903 étapes 1 et 2).
    Tests des fonctions pures (groupes, filtre, échappement, proximité,
    extrémités) ; vérifié dans le navigateur à 375 px (une trace près de
    Pau n'a plus « Lyon → Marseille » en B). Relecture adverse : un filtre
    sans résultat puis effacé changeait l'étape choisie → dernier choix
    gardé par côté ; sélecteurs remplis avant le chargement du tracé de A
    (« Recherche de l'étape la plus proche… ») ; coordonnées jamais
    données pour une trace importée, même avec des points de passage
    (domicile possible, test d'API).
  - [x] 41.11r Données lisibles par les assistants (issue #686).
    Critères : `build-site` publie `llms.txt` (ce qu'est le site, licence
    et attributions d'après NOTICE.md, mention ASO, liste des fichiers de
    données et de leur rôle, lien vers la méthode) et `data/SCHEMA.md`
    (champs et unités de chaque fichier, km du profil distingués des km
    reconstitués, catégorie imprimée distincte de la catégorie calculée),
    tous deux tirés d'une seule description (`pipeline/siteDocs.js`) ;
    aucune donnée nouvelle. Test sur le site construit : chaque fichier
    publié dans `data/` est décrit, et chaque description (hors
    facultative) a au moins un fichier ; les clés annoncées existent dans
    les fichiers publiés. Relecture adverse : `fromM` décrit « depuis le
    pied » (c'est depuis le départ de l'étape, HIGH) ; `km_printed`,
    `distance_km`, `category` (null), `official_distance_km` (corrigée,
    vide), `edition-<id>.json`, garantie des récits et résumé de licence
    trop affirmatifs → réserves de NOTICE.md reprises ; champs non décrits
    ajoutés ; « depuis 1903 » → années transcrites lues dans les données ;
    URL absolues ; le test qui passait avec des descriptions « FAUX »
    vérifie désormais les clés et la référence de `fromM`.
  - [ ] 41.11t Vainqueurs d'étape sourcés (issue #688). Fait : le
    vainqueur lu par l'import Wikipédia (`source.vainqueur`) s'affiche sur
    la fiche d'étape (site public et éditeur), avec sa source citée (page
    Wikipédia (en) de l'édition, CC BY-SA) ; rien sans vainqueur connu, ni
    pour une édition créée à la main ou d'une autre catégorie ; tests :
    1er cas (1903, Maurice Garin, lu dans la page réelle), sans vainqueur,
    étape à deux secteurs (1a/1b), échappement. Reste : le vainqueur dans
    les faits des récits — `stage_towns.json`, d'où les faits sont tirés,
    ne le contient pas ; l'y ajouter demande de régénérer ce fichier depuis
    Wikipédia (import réseau, `scripts/build-stage-towns.js`), puis de
    régénérer les récits dont l'empreinte change (#672).
    Partie 2 (09/12/2026), critères : `build-stage-towns.js --vainqueurs`
    relit les pages Wikipédia (en) des éditions et n'ajoute que le champ
    `winner` aux étapes déjà présentes, sans regéocoder (une édition dont
    les étapes ne correspondent plus, en nombre et en numéros, est sautée et
    signalée) ; la construction complète l'écrit aussi ; `stageFacts` donne
    `vainqueur` (le nom, sans le code pays) et `source_vainqueur` (URL de la
    page) seulement pour un coureur « Nom (PAYS) » — rien pour une équipe,
    « no winner » ou une cellule vide ; le vérificateur accepte ce nom et
    lui seul ; la consigne autorise à nommer le vainqueur des faits et
    interdit tout autre coureur, écart ou temps ; tests : vainqueur présent,
    absent, équipe, et refus d'un autre coureur ; les récits 1978 dont
    l'empreinte change sont régénérés (≤ 1 $).
    Livré le 09/12/2026 : les vainqueurs dans `stage_towns.json` (2 467
    étapes, aucune édition sautée, positions inchangées, vérifié), le mode
    `--vainqueurs` et ses tests. En attente : le vainqueur dans les faits.
    Mesuré avec ce correctif (`currentNarrative`), il rend périmés 8 des
    9 récits de 1978, dont 1978/2, que
    `test/staticSiteSocle.test.js` exige à jour. Le hook de commit refuse
    donc ce changement tant que les récits ne sont pas régénérés, et
    `recits.yml` ne les régénère qu'à partir d'une branche poussée, donc
    committée. Options écrites dans l'issue #688.
    Partie 3 (28/12/2026, décision de Cédric : les récits citent le
    vainqueur, essai payant ≤ 1 $), voie plus courte que l'option 1 de
    l'issue, sans toucher au workflow. Critères : `stageFacts` donne
    `vainqueur` et `source_vainqueur` pour un seul coureur « Nom (PAYS) »
    dont la victoire n'est pas retirée (rien pour une équipe, « no winner »,
    une arrivée partagée) ; la consigne le fait nommer, la vérification
    l'exige et refuse tout autre coureur ; un récit écrit avant (empreinte
    des faits sans vainqueur) reste affiché et vérifié contre ces faits-là ;
    il est réécrit quand son année ou son étape est visée, jamais par
    `--perimes` ; si le vainqueur d'un récit qui le cite change, il est
    périmé. Ainsi aucun récit n'est retiré du site avant sa réécriture, et
    la branche de code, au vert, se pousse puis passe à `recits.yml`.
    Reste après l'essai : réécrire les autres récits (coût à décider).

    Essai du 28/12 (autorisé par Cédric, plafond 1 $, lancement 52393140652) :
    1979, 11 récits écrits et relus, 1979/5 écarté par le vérificateur,
    0,46 $ dépensés. Le reste des récits n'est pas réécrit.
  - [x] 41.11s GPX d'une étape téléchargeable sur le site public (issue
    #684). Critères : `build-site` écrit `data/etape-<id>.gpx` pour chaque
    étape publiée, depuis le même export masqué que sa fiche (zones de
    confidentialité : aucun point dans une zone, testé) ; tracé simplifié
    par Douglas-Peucker à 10 m (écart au tracé routé ≤ 10 m, testé), le
    nombre de points gardés et la variation de longueur écrits dans les
    métadonnées, avec l'édition, la source de la liste des étapes et
    l'écart à la distance officielle (« reconstitution, pas le parcours
    d'époque ») ; la fiche statique affiche « Télécharger le GPX ». Export
    local inchangé hors métadonnées. Taille : ≈ 45 Ko par étape sur la
    démo hors ligne (7 étapes, 291 Ko) ; budget du site complet à relever
    au prochain déploiement « full » (`du -sh dist` de pages.yml).
    Relecture adverse : simplification planimétrique qui effaçait une
    montée en ligne droite (D+ 1500 → 0) → critère d'altitude (5 m) ;
    projection à la latitude moyenne de chaque corde ; plafond de 4000
    points par GPX (tolérance doublée au besoin, écrite) ; trou de masquage
    → segment coupé ; trace importée non présentée comme reconstitution ;
    texte libre borné et sans caractère de contrôle ; lien masqué sans
    fichier.
  - [x] 41.11t Carnet de route d'une étape, partie 1 sans LLM (issue #685, PR #852).
    Critères (déclarés le 14/12/2026, avant le code) : `frontend/carnet.js`
    (`EFCarnet.troncons(fiche)`, fonction pure, testée sous Node) découpe
    l'étape routée en tronçons du départ à l'arrivée, coupés au sommet de
    chaque côte détectée ; pour chaque tronçon : km de début et de fin,
    distance, dénivelé positif et négatif calculés sur l'altitude lissée
    des échantillons (une altitude absente n'est jamais comptée 0, règle
    10), et pour un tronçon qui finit à un sommet, la côte (nom, catégorie,
    longueur, pentes moyenne et maximale du pipeline) ; les villes traversées
    entre les deux bornes (points de passage projetés sur le tracé, dans
    l'ordre, écartés à plus de 2 km), présentées comme « villes traversées »
    et non comme commerces ; fiche d'étape : section « Carnet de route »
    affichée seulement quand la fiche a des échantillons, rendue en
    `textContent` (aucun HTML venu des données), avec l'avertissement que
    l'itinéraire est une reconstitution et que les routes ont pu changer ;
    `build-site` publie `carnet.js` ; tests qui échouent sans chaque
    garde ; vérification Playwright avant/après à 1280 et 375 px ;
    relecture adverse. La partie 2 (texte rédigé par Claude, échantillon de
    10 étapes) viendra ensuite.
    Fait : relecture par le skill `code-review` (niveau high), la branche
    de routine ne pouvant pas lancer d'agent ; ses 9 retours sont corrigés :
    projection au premier passage (boucle, aller-retour), montée finale
    gardée à l'arrivée, paire de dénivelé comptée une fois, avertissement
    « reconstitué » réservé aux étapes historiques, pente maximale masquée
    sur un segment approximé, erreur du carnet isolée du reste de la fiche,
    saut de zone retirée, ville sur une borne, tests de chaque garde (17,
    chacun vérifié en faisant échouer sa garde).
  - [x] 41.11t-bis Carnet de route des étapes transcrites (issue #685, PR #1003).
    Critères (déclarés le 27/12, avant le code) : sur `edition.html`, une
    étape tracée affiche ses tronçons, coupés à chaque col ou côte placé du
    profil ; km le long du tracé, D+ et D− du tracé (une altitude absente
    n'est jamais comptée 0), altitude imprimée du sommet (omise si peu
    lisible), villes traversées, mention « tracé incertain » quand un
    tronçon l'est ; rien sans tracé ; `textContent` seulement ; même
    avertissement que la fiche ; tests qui échouent sans chaque garde. Le
    texte rédigé par Claude attend des tracés stables (49.3, 49.5).
    Relecture adverse (823 étapes tracées), corrigée : D+ sans le seuil de
    bruit du total affiché ; circuit, départ, arrivée et cols manquants tus ;
    relief troué dit complet ; colonne « Km » confondue avec celle du profil.
  - [x] 41.11u (PR #958) Une seule vérité par étape (issue #698). Mandat de Cédric
    du 26/12/2026 (« si tu as des décisions à prendre, fais-le sans me
    demander », jusqu'au 27/12 18 h) ; décision prise : **l'itinéraire
    transcrit du profil publié fait référence**, la reconstitution routée
    est présentée comme un tracé indicatif. Critères (déclarés le 26/12,
    avant le code) :
    - le détail d'une étape d'`edition.html` renvoie à la fiche de sa
      reconstitution quand elle existe (index `data/reconstitutions.json`,
      `GET /api/reconstitutions` en local), et dit pourquoi elles peuvent
      différer ;
    - la fiche d'étape reconstituée dit que l'itinéraire transcrit fait
      référence, à côté du lien qu'elle porte déjà ;
    - l'index ne cite qu'une étape que `stageKey` reconnaît (édition
      importée, masculine, date des faits) : test sur une base fabriquée ;
    - le fichier est décrit dans `SCHEMA.md` et `llms.txt` ;
    - Playwright à 1280 et 375 px, axe sans violation.
    Fait : `itineraireDe`, `reconstitutions` (`backend/routes/recits.js`).
    Trouvé en écrivant le test : un prologue non transcrit était lié à
    une « étape 0 » qui retombait sur la première étape ; corrigé des
    deux côtés. Relecture adverse (un passage) — bloquant corrigé :
    l'index citait des étapes non générées (23 liens morts sur 24 dans
    un site construit d'une base en brouillon) ; seules les étapes
    `done` y entrent. Corrigé aussi : « sans tous ces villages » était
    faux pour 5 étapes dont tous les points sont des vias ; « fait
    référence pour le parcours » (le glossaire garde la distance
    officielle comme référence de l'écart) ; test de la route et de la
    fiche. Limites écrites : l'affichage du paragraphe dans
    `edition.html` et de la phrase dans `stage.html` n'a pas de test
    automatique (la base de démo de l'e2e, 1903, n'a pas d'itinéraire
    transcrit) — vérifié à la main dans Chromium à 1280 et 375 px sur
    une base 1978 fabriquée, après les correctifs de la relecture ; la
    route coûte environ 84 ms sur 2 425 étapes.
  - [x] 41.11v (PR #959) Une couleur, un sens : types d'étape et catégories de col
    (issue #708). Mandat du 26/12/2026 ; décision prise : **une palette
    de types disjointe**, les catégories gardent la leur (du jaune au
    noir, lue sur tous les profils) ; le type reste écrit en toutes
    lettres partout où sa couleur paraît. Critères (déclarés le 26/12,
    avant le code) :
    - « accidentée » et « montagne » quittent l'orange et le rouge des
      catégories 2 et 1 (écart OKLab 0,04 et 0,05 avant) ;
    - écart OKLab d'au moins 0,15 entre chaque type et chaque catégorie,
      et entre deux types, verrouillé par un test qui lit les vraies
      tables ;
    - les variantes de texte gardent 4,5:1 sur blanc, crème et en-tête
      de tableau ;
    - l'export HTML d'un tour lit la même table que le site (test) ;
    - Playwright avant/après sur `tour.html` à 1280 et 375 px.
    Hors périmètre, écrit : le jaune de marque face à la catégorie 3,
    et le rouge `--fail` de la trace de fréquence cardiaque.
    Fait : plaine `#168b57`, accidentée `#7e5a07`, montagne `#224bd0`,
    clm `#008cc5`, clm par équipes `#8e4495`. Relecture adverse (un
    passage, sur un premier jet brun et indigo) : la vision daltonienne
    était moins bien servie qu'avant sur deux paires (montagne / clm par
    équipes à 0,056 en protanopie) ; palette reprise par recherche
    locale, minima simulés passés de 0,074 / 0,046 à 0,097 / 0,087
    entre types et de 0,024 / 0,030 à 0,056 / 0,057 face aux
    catégories, verrouillés par le test. Corrigé aussi : paragraphe
    périmé de `DESIGN_SYSTEM.md`, garde du repli de l'export. Limites
    écrites : en vision daltonienne l'écart reste faible (le type est
    écrit à côté) ; la capture `docs/captures/3-carte-globale.png`
    montre l'ancienne légende ; le rouge `#c0392b` des tracés
    génériques reste proche de la catégorie 1 ; la palette finale n'a
    pas eu de second passage de relecture, ni de rendu sur de vraies
    tuiles.
    Même mandat, décision notée le 26/12 : les JSON du site qui portent
    les transcriptions (`itinerary-<année>`, `passages`, `cols-history`)
    **restent publiés** — les pages les lisent, la réserve est dans
    `NOTICE.md`.
## Epic 43 — Apport du LLM : curation assistée et éditeur en langage naturel (04/12/2026)

Décision de Cédric du 04/12/2026 (« ça me va ») sur la réflexion du même jour :
le LLM vaut d'abord en amont (fabriquer et vérifier la donnée), puis dans
l'éditeur local ; les récits restent en petit volume, sur faits sourcés ; pas
d'appel à Claude sur le site public (règle 17). Principe : **le LLM propose,
le pipeline vérifie**. Budget accordé : 100 $ d'API sur la session, 300 $
avant le 20/12/2026, par le secret `ANTHROPIC_API_KEY` des Actions.

- [x] 43.1 Audit mécanique versionné des éditions curées (issue #761) :
  `scripts/audit-curation.js` rejoue les règles 9, 11, 13, 16, 21, 22, 24 et
  le témoin d'altitude (règle 14, `--alti`, un point à la fois) sur une
  plage d'années, en lecture seule. Critères : tests synthétiques, chaque
  garde-fou discriminant (le test échoue sans lui) ; sortie par règle et par
  étape ; un échec réseau du témoin d'altitude est compté à part, jamais lu
  comme « aucun écart » ; premier passage sur 1990-2025 consigné dans
  l'issue #761 (fait le 04/12 : 110 non placés sans motif, 19 « ok » avec
  aller-retour, 8 étapes avec tronçons en voiture, 25 ancres lointaines,
  190 lignes droites au-delà du km + 1). Fait : PR #766, ajustée par #788
  (motifs de note de la règle 24 et des lieux imprimés, abréviations) ;
  premier passage `--alti` complet : 13 écarts de plus de 100 m (issue #789).
- [x] 43.2 Reprise de curation 1990-2025 par lots (issues #762 à #765) :
  tronçons en voiture, « ok » avec aller-retour, non placés sans motif,
  ancres lointaines, écarts d'altitude ; une PR par lot, audit Mireille sur
  les points touchés. Avancement au 04/12 : #762 (PR #783 : 6 étapes à 0
  tronçon en voiture, 2 replis inévitables notés), #763 (PR #785 : règle
  24 écrite pour 12 étapes, 1992/11 et 2018/10 non probantes), #765 (PR
  #786 : 7 départs réels notés), #764 (PR #790 : 40 points placés, 70
  motifs tirés d'une recherche journalisée, audit Mireille corrigé, 1996/14
  rentre dans la tolérance) ; reste #789 (13 écarts d'altitude), repris par
  la routine de curation (étape 3 ter). Lot 1 de #789 (05/12) : les dix
  départs relevés ont déjà leur départ réel noté non situé (règle 25) dans
  la note du point ou de l'étape, et le point rattaché de Develier
  (`geocodeAs`) n'est pas posé sur la côte : le témoin ne lisait ni l'une
  ni l'autre. Critères : le témoin ignore un départ (premier point) dont la
  note du point écrit le départ réel non situé, ou dont la phrase « Départ »
  de la note d'étape le dit en chiffrant l'altitude (la phrase standard de
  la règle 25 ne parle que de distance), et un point rattaché hors ville
  (un lieu « cherché sous » un autre nom reste contrôlé) ; un point
  intermédiaire reste signalé même avec cette note ;
  test discriminant ; `--alti` sur 1990-2025 ne relève plus que La
  Roche-sur-Foron (2018/10) et Cherbourg-en-Cotentin (2016/2).
  Lot 2 de #789 (23/12) : La Roche-sur-Foron (2018/10) retirée (règle 14 :
  le bourg est sous le passage imprimé) ; arrivée de Cherbourg (2016/2)
  gardée, sa note cite la source du final en côte (rue non sourcée).
- [x] 43.3 Workflow « Curation Claude » (issues #759 et #761) : appel de
  Claude par la passerelle (`pipeline/claude.js`) depuis une Action manuelle,
  lançable par l'agent (`gh api … dispatches`), plafond par lancement, essai
  à blanc par défaut, sortie sur une branche, jamais sur `main`. Fait :
  `lecture-profil.yml` et `scripts/lire-profil.js`, PR #784 (relecture
  adverse : 3 MEDIUM corrigés, dont le coût d'une image compté sur son
  base64 dans `jetonsEstimes`).
- [x] 43.4 Double lecture indépendante des profils (issue #759), mesurée
  d'abord sur 1958 contre l'audit Mireille existant. Fait le 04/12 : 24
  étapes pour 5,18 $ (≈ 0,22 $ par étape) ; 1 198 noms curés retrouvés sur
  ≈ 1 260 après repli des abréviations ; 16 km lus à l'identique par les
  deux lectures et différents de la curation, et des noms illisibles
  complétés (« FRANOIS », « GERMIGNY ») : vérification en issue #787. Ne
  remplace pas la mesure à l'échelle (Pinsaguel lu à l'étiquette). 1957 lue
  d'avance pour la routine du 05/12.
- [x] 43.6 Double lecture des profils de 1952 et 1951 (issue #759), transcrits
  pendant la fermeture du budget. Critères : les 47 étapes lues par
  `lecture-profil.yml` (plafond 5 $ par lancement) ; chaque écart commun aux
  deux lectures tranché sur l'image ; une valeur ne change que si elle est
  lisible ; dépense dite dans #759. Fait le 25/12/2026 : sept altitudes de
  1952 corrigées (Le Perron, Briey, Bussang, Goldbach, Èze, Aix-en-Provence,
  Bordères-Louron), aucun kilométrage, aucun nom manquant ; aucune reprise
  sur 1951. Règle 14 précisée, APPRENTISSAGES 43.
- [x] 43.7 Trois contrôles sans Claude dans `audit-curation.js` (demande de
  Cédric, 26/12). Critères : (1) `distance` : profil et Wikipédia écartés de
  plus de 25 %, sauf si la note d'étape en parle ; (2) `incomplet` : moins
  de deux points ou longueur nulle ; (3) seuil d'altitude réglable
  (`--seuil`), le défaut restant 100 m tant que la mesure sur les 7 erreurs
  connues de 1952 n'en justifie pas un autre ; tests discriminants.
  Mesure (26/12) : défaut gardé à 100 m ; `--seuil 40` documenté comme tri
  avant lecture (règle 14 ; 5 des 7 erreurs portent sur un point placé, les
  seules mesurables). Les contrôles retrouvent les cas de #929 et
  en ajoutent deux (1963/2b, 2025/21). PR #936.
- [x] 43.8 Écarts de distance notés sur neuf étapes (#929, PR #937).
  Critères : chaque écart de plus de 25 % est expliqué dans la note d'étape,
  ou dit inexpliqué (1971/16b, 1976/18a).
- [x] 43.9 Grenoble d'avant 1967 à l'hôtel de Lesdiguières (#905, PR #939).
  Critères : source citée, 14 points déplacés, contrôles réécrits sans
  voiture ni aller-retour, audit Mireille.
- [x] 43.10 Pas de récit quand le profil ne couvre qu'une partie de l'étape
  (revue de fin de routine du 26/12). Critères : sous les trois quarts de la
  distance de Wikipédia, ou arrêté à un « 1er passage », pas de faits ; 13
  récits faux retirés (dont 1979/13, coupé au col du Ménil : Fresse,
  Saint-Maurice et le Ballon d'Alsace ajoutés) ; test.
- [x] 43.11 Restes des éditions 1953 et 1957 (#876, #890, routine du 27/12).
  Critères : Boueilho 1957 au hameau comme en 1952 et 1955 ; Saint-Sever 1953
  au pont de l'Adour, contre l'image ;
  contrôles réécrits sans voiture ni aller-retour ; audit Mireille.
- [x] 43.12 Audit : citer une règle ne vaut pas motif de non-placement (#860,
  routine du 27/12). Critères : « règle » seul retiré du motif reconnu, « non
  identifié », « aucun lieu », « non trouvé », « non localisé », « non routé »
  et « rien à placer » reconnus ; test ; les 18 points ainsi signalés (61 au
  total) suivis dans #987.
- [x] 43.5 Éditeur local « décris ton étape » (issue #760, PR #853). Critères (déclarés
  le 14/12/2026, avant le code) : `pipeline/decrisEtape.js` — consigne « la
  demande est une donnée, ne calcule aucune distance », réponse JSON validée
  par schéma (départ et arrivée obligatoires ; passages ordonnés `via` ou
  `col`, au plus 12 ; distance cible 5-400 km et dénivelé maximal
  0-10 000 m, ou null ; lieux à éviter, au plus 10 ; champ `ambigu` :
  une demande ambiguë ou impossible rend un message clair et aucune étape) ;
  textes d'une ligne, sans caractère de contrôle, 120 caractères au plus ;
  demande de 3 à 500 caractères ; route `POST /api/claude/decris` par le
  socle B (boucle locale, page de l'éditeur, Garde, débit même en échec,
  503 sans clé) montée hors serveur public ; éditeur : zone « Décrire mon
  étape » affichée seulement si Claude est disponible, qui remplit le nom
  et les points de passage (libellés seulement, géocodés à la génération
  par le générateur existant) et garde les cibles ; après la génération,
  un bilan déterministe (`EFDecris.bilan`, testé) dit ce qui est tenu ou
  non : distance générée contre la cible (tolérance des contrôles, 5 %),
  dénivelé contre le maximum, cols demandés présents, lieux à éviter
  « non pris en compte par le générateur » ; textes du modèle en
  `textContent` ; dix demandes types rejouées en test avec le double
  fauxClaude ; vérification Playwright avant/après sur l'éditeur (1280 et
  375 px) ; relecture adverse.
  Fait : relecture par le skill `code-review` (niveau high), la branche de
  routine ne pouvant pas lancer d'agent ; ses 6 retours sont corrigés :
  bilan calculé après la fin de la génération (202 puis sondage de
  l'état), plus de doublon à la régénération, zone absente en mode
  édition, écart exact comparé à la tolérance, col reconnu après
  l'autocomplétion, `decris.js` non publié sur le site public. Playwright
  sur la démo hors ligne (route Claude simulée) : zone cachée sans Claude,
  remplie puis bilan après génération à 1280 px, aucune erreur, pas de
  débordement à 375 px.
- [x] 43.13 Lot « curation 29/12 » (déclaré avant les données). Critères :
  (1) les deux étapes `horsSansNote` (1987/6, 1994/11) ont une cause vérifiée
  ou dite « non établie », portant sur un tronçon mesuré (APPRENTISSAGES 38) ;
  (2) les 18 étapes `voiture` sont repassées au BRouter public, un contrôle
  n'est réécrit que s'il a moins de tronçons en voiture qu'avant ;
  (3) chacune des 17 `okAllerRetour` a son point corrigé sur une source
  (règles 6/17) ou une note qui dit que l'aller-retour reste et pourquoi ;
  (4) 1994/7 : l'arrivée au Futuroscope est revérifiée et le point faux
  corrigé ; (5) la mention « non remesurée » de 2002/20
  (`historic_routes.json`) reprend la mesure du 28/12 ; `npm test`, lint et
  démo verts.
  Fait le 29/12/2026 : `horsSansNote` 2 → 0 ;
  `okAllerRetour` 17 → 1, 2015/19 (deux disparus au contrôle : 1956/16, Sault à la
  mairie de 1974/12, et 1987/8, sans point déplacé ; quinze restent, chiffrés
  dans la note d'étape) ; `voiture` 18 → 17 (seul 2026/9 repasse à vélo ; les
  autres replis reviennent : « target island » au puy de Dôme, et les tronçons
  de 1959/13, 1967/14, 1979/21 et 2022/2) ; 1994/7, arrivée au point du
  Futuroscope de `stage_towns.json` (−1,0 % sur 96 % de l'étape, contre +3,4 %
  sur 84 %). La note de 2000/16 annonçait −5,0 % sans l'aller-retour : le calcul
  donne −7,0 %. Reste : les 25 étapes `allerRetour` hors tolérance, hors lot.
  Audit `mireille` du même jour : points déplacés conformes, notes corrigées
  (causes, chiffre affiché face au chiffre du contrôle). L'audit mécanique
  gagne `okSansLui` : « ok » mais hors tolérance sans l'aller-retour (sept
  étapes, #1081) ; 2015/19 reste `okAllerRetour`. Causes non établies : #1082.

## Epic 44 — Au-delà du besoin initial : veille du 04/12/2026

Demande de Cédric du 04/12/2026 : regarder ce que font les projets comparables
(open source pour la plupart) et créer les issues de ce qui manque, dans la
direction prise (site statique d'histoire du Tour, curation sourcée, éditeur
local ; Epic 41). Veille web du même jour : Dico du Tour, ProCyclingStats et
FirstCycling (lecture refusée, constats tirés des résultats de recherche),
BikeRaceInfo, LeTourDataSet, Wikidata (requêtes SPARQL), Wikipédia, Commons,
Velowire, CyclingCols, Altimetrías, BRouter-web. Règle commune : **Wikidata
(CC0) et Wikipédia (CC BY-SA, attribuée) seulement** ; ProCyclingStats et
FirstCycling en liens, jamais en données ; rien de Velowire, CyclingCols ni
Altimetrías (reproduction interdite) ; pas de données de LeTourDataSet ou de
letour.fr (story 34.12 en attente). Planifié dans la routine « Backlog
autonome », après les priorités (a) à (e).

Sprint 44-A, données ouvertes sur les éditions (effort S à M) :
- [x] 44.1 Liens externes de chaque édition (issue #774, PR #819). Critères :
  `scripts/build-edition-links.js` interroge Wikidata (CC0, une requête,
  User-Agent du projet) et écrit `pipeline/data/edition_links.json` (Q-id,
  articles Wikipédia FR et EN, catégorie Commons, fichier de carte, et
  identifiants ProCyclingStats et FirstCycling — aucune autre donnée),
  chaque valeur validée par un motif ; `pipeline/editionLinks.js` en tire
  des liens https seulement ; la page par édition (`editionPage`, donc
  `data/itinerary-<année>.json` et `edition.html`) affiche « Pour aller
  plus loin » en liens, la carte en lien vers sa page Commons (licence et
  auteurs y sont), PCS et FirstCycling « en lien seulement » ; une édition
  sans Q-id dit « sans correspondance Wikidata » ; tests : chaque édition
  curée a un Q-id ou la mention, toute URL est https et d'un hôte attendu,
  une valeur malformée est refusée, échappement ; captures Playwright
  1280 et 375 px avant/après.
- [x] 44.2 Frise des « premières fois », sourcée (issue #776 ; PR #829).
  Critères : `pipeline/data/premieres.json`, une entrée par « première »
  (année, étape si connue, titre et phrase rédigés par nous, jamais repris
  du Dico du Tour), chacune avec `source_url` https lue et une date de
  lecture ; aucune entrée sans source (test) ; une « première » qu'aucune
  source lue n'affirme n'entre pas, une source qui la nuance est dite dans
  la phrase ; `pipeline/premieres.js` valide le fichier et ne garde que les
  liens qui mènent à une page existante (édition curée de
  `stage_itineraries.json`, étape présente dans cette édition, fiche de
  col de `colsIndex`) — test sur chaque lien ; page publique
  `premieres.html` (frise chronologique), servie par `GET /api/premieres`
  et `data/premieres.json`, liée depuis l'accueil et la page Archives, sans
  toucher la barre de navigation (#693) ; échappement de chaque champ ;
  SCHEMA.md, llms.txt et NOTICE à jour ; captures 1280 et 375 px.
- [x] 44.3 Palmarès sourcé, podium et maillots, Wikidata (issue #767 ; avec #688 ; PR #820).
  Critères : `scripts/wikidata-palmares.js` (une requête, réseau) écrit
  `pipeline/data/palmares.json` : par édition, son Q-id, puis vainqueur,
  2e, 3e, meilleur grimpeur, classement par points et meilleur jeune,
  chacun avec le Q-id du coureur (lien Wikidata) et son nom (libellé
  français, sinon anglais) ; une place « déclarée vacante » reste vacante
  et s'affiche comme telle, jamais comblée par le suivant ; classements par
  équipes non repris (le libellé Wikidata d'une équipe est son nom actuel,
  anachronique) ; `editionPage` porte `palmares` (null sans donnée, pas de
  section) ; construction du site sans réseau, depuis le fichier versionné ;
  `edition.html` affiche « Palmarès » avec sa source ; SCHEMA.md et
  llms.txt à jour ; tests sur 1903, 1910, 1999 (place vacante) et une
  édition sans donnée ; captures 1280 et 375 px. Empilée sur 44.1 (#774).
- [x] 44.4 Victoires d'étape par pays et par décennie (issue #777, après 44.3 ; PR #828).
  Critères : `scripts/wikidata-victoires-pays.js` (réseau, deux requêtes)
  écrit `pipeline/data/victoires_pays.json` : victoires d'étape (résultat
  « stage winner », Q20882747) de chaque édition masculine, comptées par pays
  et par décennie ; nationalité lue dans Wikidata — « pays pour le sport »
  (P1532), sinon nationalité (P27), rang déprécié exclu, bornes de dates
  (P580/P582) comparées à la date de l'étape, P585, sinon le 1er juillet — avec la date de lecture
  (`generatedAt`) ; plusieurs pays possibles après ces règles : victoire
  « nationalité ambiguë », listée nommément, jamais attribuée au hasard ;
  contre-la-montre par équipes gagnés par une équipe comptés à part, par
  décennie ; victoire déclarée déchue (rang déprécié ou cause de fin P1534)
  et étape annulée ou neutralisée exclues et listées ; ex aequo : chaque
  vainqueur compte ; garde `ecrireSansRecul` (jamais moins de 90 % des victoires en place) ; page publique
  `victoires.html` (tableau pays × décennie et graphique des premiers pays),
  servie par `GET /api/victoires-pays` et `data/victoires-pays.json`, sans
  réseau à la construction, liée depuis l'accueil du site et la page
  d'édition, sans toucher la barre de navigation (décision #693) ;
  recoupement avec Wikipédia pour 4 pays (France, Belgique, Pays-Bas,
  Luxembourg), écarts écrits par année avec leur cause vraisemblable, dans
  le fichier de données et sur la page ; tests (TTT à part, ambiguïté, bornes de dates,
  déchéance, échappement, garde de régression) ; captures 1280 et 375 px.

Sprint 44-B, vues d'ensemble :
- [x] 44.5 Toit du Tour par édition, recoupé avec Wikipédia (issue #771, PR #854).
  Critères (déclarés le 14/12/2026, avant le code) : `pipeline/toitDuTour.js`
  — pour chaque année de 1903 à la dernière édition, le plus haut col ou
  côte des itinéraires curés, son altitude imprimée sur le profil, à défaut
  celle du référentiel `known_cols.json` (la source de l'altitude est dite) ;
  une édition non curée est « non transcrite », une édition curée sans
  aucune altitude est « sans altitude » ; recoupement avec la liste de la
  Wikipédia anglaise (« List of highest points reached in the Tour de
  France », CC BY-SA, attribuée, révision citée), relevée par
  `scripts/wikipedia-toit.js` dans `pipeline/data/toit_wikipedia.json` :
  accord, écart d'altitude de plus de 10 m, ou col différent, signalés ;
  page `toit.html` (frise par année, lien vers `col.html` quand la fiche
  existe), route `GET /api/toit` et `data/toit.json` du site statique ;
  tests sur 1903, 1911 et une édition récente ; textes échappés ;
  vérification Playwright à 1280 et 375 px ; relecture adverse.
  Fait : 67 accords, 4 cols différents (1976, 1993, 1994, 1996, à instruire
  par la curation), 42 éditions non transcrites ; même col = noms propres
  égaux ou alias vérifiés ; altitude du référentiel jamais prêtée à un col
  situé à plus de 5 km du point du référentiel, ni à un homonyme sans
  point (revue de fin de routine du 14/12).
- [x] 44.6 Villes-étapes, classement et fiche par ville (issue #768 ; PR #864).
  Critères (déclarés le 16/12/2026, avant le code) : `pipeline/villesEtapes.js`
  construit sans réseau, depuis les départs et arrivées de
  `stage_towns.json`, une ville par lieu : même libellé (sans accents ni
  casse) à moins de 25 km, ou même point géocodé sous deux libellés
  (Luchon et Bagnères-de-Luchon) ; deux homonymes à plus de 25 km restent
  deux villes ; les points `douteux` sont exclus et comptés, une ville qui a
  un point `ambigu` est signalée ; pour chaque ville : départs, arrivées et
  « accueils » du Tour masculin (une arrivée suivie du départ de l'étape
  suivante au même lieu compte un accueil, comme la liste de Wikipédia),
  accueils du Tour Femmes à part, première et dernière année, liste des
  étapes ; recoupement avec la liste « Stage towns » de la Wikipédia
  anglaise (« Tour de France records and statistics », CC BY-SA, révision
  citée, `pipeline/data/villes_wikipedia.json`, NOTICE) : écart écrit pour
  chaque ville, dont Paris ; page `villes.html` (classement triable au
  clavier, recherche sans accents, fiche d'une ville par `?id=`, années
  liées à `edition.html` quand l'édition est transcrite), route
  `GET /api/villes-etapes` et `data/villes-etapes.json` du site statique ;
  textes échappés ; tests (fusion d'alias, séparation d'homonymes, douteux
  exclus, accueils, recoupement, échappement) ; e2e et axe sur la page ;
  vérification Playwright à 1280 et 375 px ; relecture adverse.
  Après relecture (16/12) : un circuit (départ et arrivée de la même étape
  au même lieu) compte un accueil ; « St./Ste » valent « Saint/Sainte »,
  quelques exonymes anglais (Dunkirk, Geneva…) leur nom français, et deux
  noms dont l'un prolonge l'autre à moins de 5 km font une ville
  (Cherbourg-en-Cotentin, Digne-les-Bains), sauf après un mot de liaison
  (Bourg-lès-Valence reste à part), au point le plus proche quand deux
  villes conviennent (Morzine et Avoriaz restent deux villes) ; « première
  et dernière venue » du classement comptent le Tour Femmes, le résumé
  d'une ville date à part le Tour et le Tour Femmes (une ville du seul Tour
  Femmes a ses années et un résumé propre) ; résultat de la route gardé en cache tant que les sources ne
  changent pas.
- [x] 44.7 Le Tour en chiffres, 1903→aujourd'hui (issue #770 ; PR #865).
  Critères (déclarés le 16/12/2026, avant le code) : `scripts/wikidata-chiffres.js`
  (réseau, une requête, écriture refusée sur réponse incomplète) construit
  `pipeline/data/chiffres_wikidata.json` depuis Wikidata (CC0) : distance
  (P3157, en km), partants et arrivants (P1132 qualifié « début » / « fin »
  par P276), ville et pays du Grand Départ (P1427, pays courant P17) ;
  `pipeline/chiffres.js` construit sans réseau une série par année, de 1903
  à la dernière édition : distance Wikidata, somme des étapes de
  `stage_towns.json` (nulle si une étape n'a pas de distance), écart affiché
  au-delà de 1 % (règle 12), nombre d'étapes, partants, arrivants, Grand
  Départ hors de France, et, pour les seules éditions transcrites, cols et
  côtes de `stage_itineraries.json` ; les années sans Tour (1915-1918,
  1940-1946) sont marquées ; page `chiffres.html` : un graphique SVG en JS
  natif par série, chaque série nomme sa source, un tableau de données sous
  chaque graphique (lecteur d'écran), années sans Tour visibles ; route
  `GET /api/chiffres` et `data/chiffres.json` ; tests (séries, écart,
  années sans Tour, Grand Départ, échappement, SVG) ; e2e et axe ;
  Playwright à 1280 et 375 px ; relecture. Hors périmètre, reporté : le
  dénivelé des éditions transcrites (il demande le profil calculé de chaque
  étape) et le nombre d'étapes parties de l'étranger (pas de pays par
  étape hors Grand Départ sans réseau).
- [x] 44.8 URL partageables, sitemap, OpenGraph (issue #779, PR #879). Critères
  (déclarés le 17/12/2026, avant le code) : `build:site` écrit une page de
  partage par édition transcrite (`partage/edition-<année>.html`) et par
  col (`partage/col-<id>.html`), chacune avec `og:title`,
  `og:description` tirée des données (étapes, points, étapes contrôlées et
  dans la tolérance pour une édition ; passages et années pour un col, sans
  rien affirmer que les données ne disent pas), `og:url` et `canonical`
  absolus, `og:image` (icône 512 du site, absolue), un lien visible vers la
  page interactive (`edition.html?annee=`, `col.html?id=`) et une
  redirection `meta refresh` vers elle, sous la CSP du site ;
  `sitemap.xml` (XML valide, URL absolues échappées) listant les pages
  publiques et chaque page de partage ; URL de base `ETAPEFORGE_SITE_URL`
  ou l'adresse GitHub Pages connue ; aucune requête réseau à la
  construction ; tests (échappement d'un nom de col hostile, sitemap
  analysé, une page par édition et par col, garde réseau) ; relecture.
  Hors périmètre : une image d'aperçu générée par page (reportée, écrite
  dans la RAF) ; la soumission du sitemap à un moteur (publication hors du
  dépôt) ; `robots.txt` (inutile sous un sous-chemin de github.io, lu
  seulement à la racine du domaine).

Sprint 44-C, cartes et réutilisation :
- [x] 44.9 (PR #897) Carte des départements réglable dans le temps (issue #769 ;
  licence des contours vérifiée avant usage : ADMIN EXPRESS COG CARTO
  de l'IGN, Licence Ouverte 2.0, notice et texte lus le 23/12).
  Critères : `scripts/contours-departements.js` (réseau, lancé à la main)
  écrit `pipeline/data/departements_contours.json` (101 départements,
  simplifiés à ≈ 30 m, ≤ 5 Mo, source et date dans le fichier) ;
  `pipeline/departementsTour.js` compte sans réseau deux couches jamais
  additionnées — « ville-étape » (toutes les éditions masculines) et
  « traversé » (éditions détaillées seulement) — ; `data/departements.json`
  ≤ 250 Ko ; page `departements.html` : carte SVG de métropole, période
  réglable, choix de la couche, légende en texte, tableau équivalent, nombre
  d'éditions détaillées sur la période toujours écrit (une édition non
  détaillée n'est pas une absence), attribution IGN ; tests sur des cas
  synthétiques et les données réelles ; captures 1280 et 375 px.
- [x] 44.10 (PR #909) Carte cumulée de toutes les éditions (issue #772). Critères
  (déclarés le 25/12, avant le code) : troisième couche « Lieux de passage »
  de `departements.html` — des points seulement, aucune ligne — sur la
  période réglable ; un point par case d'environ 6 km, teinté par le nombre
  d'éditions détaillées qui y ont un lieu imprimé et situé, hommes
  seulement ; dénominateur « éditions détaillées » écrit ; tableau des
  lieux les plus visités en équivalent texte ; `data/departements-lieux.json`
  chargé à la demande, ≤ 400 Ko, documenté ; tests synthétiques et données
  réelles ; captures 1280 et 375 px.
- [x] 44.11 (PR #956) Données ouvertes CSV et GeoJSON, licence par fichier (issue #775).
  Décision de Cédric du 26/12/2026 : publier en excluant ce qui vient du
  Dico du Tour. Critères (déclarés le 26/12, avant le code) :
  - fichiers publiés : `etapes.csv` (toutes les étapes depuis 1903),
    `villes-etapes.csv`, `villes-etapes.geojson`, `chiffres.csv`,
    `palmares.csv`, `victoires-pays.csv` ;
  - aucun fait transcrit du Dico du Tour : ni `passages.csv`, ni
    `cols.csv`, ni tracé par édition (routé sur des points transcrits),
    ni les colonnes cols et côtes des chiffres — un test échoue si une
    colonne ou un fichier de cette origine entre dans la liste ;
  - chaque fichier a sa licence, sa source et sa date dans un manifeste
    `telecharger.json`, affichés dans une section « Télécharger » de la
    page Méthode ; le GeoJSON les porte aussi dans le fichier ; les CSV
    restent sans en-tête de commentaire, lisibles tels quels par un
    tableur, pandas ou R ;
  - les comptes de lignes égalent ceux des index du site (test) ;
  - CSV : UTF-8, séparateur virgule, champs échappés ; un texte qui
    commencerait par `=`, `+`, `-` ou `@` ne s'exécute pas dans un
    tableur ; une position jugée douteuse sort sans coordonnées ;
  - le manifeste est décrit dans `SCHEMA.md` et `llms.txt`, et
    `NOTICE.md` dit ce qui est publié et ce qui ne l'est pas.
  Fait : `pipeline/donneesOuvertes.js`, section « Télécharger » de la
  page Méthode. Relecture adverse (un passage) — bloquant corrigé : les
  coordonnées d'Auphelle (« Lac de Vassivière », 1990 et 1995) et du
  terminal de Coquelles (1994) venaient d'un profil ; ces cinq positions
  sortent sans coordonnées. Corrigé aussi : colonne `ordre` (103 demi-
  étapes indiscernables), `homonyme_ambigu`, notes par fichier (comptes
  masculins, lieux douteux non comptés, date des vainqueurs), source
  complète dans le GeoJSON, colonnes en liste exacte dans le test.
  Limites écrites : Andorre (1964, 1993) reste publiée, sa note la
  fonde sur Wikipédia et Wikidata ; le test des lectures tolère trois
  fichiers lus au chargement des modules ; CSV en UTF-8 sans BOM
  (accents dans Excel non vérifiés) ; les JSON du site
  (`itinerary-<année>`, `passages`, `cols-history`) publient toujours
  les transcriptions — question posée à Cédric.
- [x] 44.12 (PR #910, #911) Premier au sommet des cols, source ouverte seulement (issue #780).
  Critères (déclarés le 25/12, avant le code) : la colonne « First cyclist to
  summit » de la liste des toits de la Wikipédia anglaise est relevée avec le
  reste du tableau ; un passage de `cols-history` ne reçoit
  `premier_au_sommet` que si l'année, l'étape et le col correspondent au
  toit ; chaque valeur porte sa source, aucune sans source (test) ; affiché
  sur `col.html` avec l'attribution CC BY-SA, colonne absente sinon ; les
  autres passages restent sans valeur.
- [x] 44.13 (PR #955) Recherche unique sur le site (issue #778, après la décision #693).
  Critères (déclarés le 26/12, avant le code) :
  - un bouton « Rechercher » dans l'en-tête de chaque page, hors des
    cinq entrées de la navigation (#693), ouvre un champ unique ; la
    navigation tient toujours sur une ligne de 768 à 1440 px ;
  - la recherche se fait dans le navigateur, sur un index
    `data/recherche.json` (`/api/recherche` en local) construit des
    mêmes index que le site : éditions transcrites, étapes, villes-étapes,
    cols et côtes, lieux traversés — test d'égalité des comptes ;
  - sans accents ni casse ; « St » se lit « Saint », « Ste » « Sainte » ;
    tirets et apostrophes ignorés ; chaque mot tapé est le début d'un mot
    du nom ;
  - résultats groupés par type, bornés par groupe avec le compte du
    reste, chaque résultat menant à la page existante (édition, étape,
    ville, col, « Chez moi ») ;
  - l'index et le script de recherche ne sont chargés qu'à l'ouverture
    du champ : aucune requête de plus au premier écran (test) ;
  - clavier : Échap ferme et rend le focus au bouton, Entrée ouvre le
    premier résultat ; axe sans violation, champ ouvert ;
  - le fichier est décrit dans `SCHEMA.md` et `llms.txt`.
  Fait : `pipeline/recherche.js`, `frontend/recherche.js`, bouton dans
  `EF.initChrome`. Index réel : 76 éditions, 1 653 étapes, 812 villes,
  2 189 cols, 12 158 lieux ; 445 Ko, 127 Ko compressé, lu au clic.
  Relecture adverse : 16 822 liens contrôlés, aucun vers une entité
  absente. Corrigé après elle : la nav publique passait en menu à
  721 px (la loupe seule quand le libellé ne tient pas) ; les autres
  noms des cols et des villes et 96 noms de cols de `passages.json`
  ne donnaient rien ; l'index en panne laissait « Chargement… » pour
  toujours ; « 0 accueil » pour les 22 villes du seul Tour Femmes ; un
  clic dans la marge du cadre le fermait ; ø, ł, ß. Limites écrites :
  en local, avec les deux outils et le badge hors-ligne, l'en-tête
  passe en menu jusqu'à 1 160 px environ (1 076 avant) ; « alpe
  dhuez » sans apostrophe ne trouve rien ; deux cols homonymes ont le
  même libellé ; une année non transcrite renvoie aux Archives sans
  résultat propre ; pas de budget de taille testé sur l'index ; à
  375 px avec le texte à 200 % et le badge hors-ligne, le logo est
  tronqué (la CI relevait sinon 25 px de débordement).
- [x] 44.R3 Relecture adverse dédiée, faite après coup, des PR #864 à #866
  (issue #886 ; PR #887). Critères (déclarés le 21/12, avant le code) :
  - chaque barre du graphique « Distance totale » dont la somme des
    étapes contredit la valeur Wikidata au-delà du seuil se distingue
    visuellement et porte les deux valeurs dans son infobulle ;
  - la note sous le graphique et le libellé accessible nomment ces années ;
  - aucune des deux valeurs n'est présentée comme la bonne ;
  - toute clé de racine publiée dans un fichier documenté figure dans sa
    doc, et un test échoue sinon (`exclus` de `villes-etapes.json`, clés
    de `stage-<id>.json` et `edition-<id>.json`).
  - Les trouvailles mineures vont dans la RAF #885.

- [x] 44.15 (PR #963) Pages coureur limitées aux vainqueurs (issue #781).
  Décision prise au titre du mandat de Cédric du 26/12/2026 (« si tu as
  des décisions à prendre, alors fais-le sans me demander ») : **oui, au
  périmètre étroit de l'issue**. Le site reste centré sur les parcours ;
  une fiche coureur n'est qu'un index vers les éditions, jamais une
  biographie ni un classement.
  Critères (déclarés le 26/12, avant le code) :
  - une source d'identité unique : l'élément Wikidata du coureur (CC0).
    Victoires d'étape lues par `scripts/wikidata-vainqueurs.js` dans un
    fichier versionné (`pipeline/data/vainqueurs_etapes.json`), mêmes
    règles que la story 44.4 : victoire déchue non comptée, étape gagnée
    par une équipe exclue, ex aequo comptés pour chacun. Maillots : ceux
    de `palmares.json`, joints par l'élément, jamais par le nom ;
  - `coureurs.html` : liste triable et cherchable, fiche par coureur
    (`?id=Q…`) avec ses victoires d'étape, chacune liée à son étape
    quand elle est transcrite (sinon l'année à son édition quand celle-ci
    a sa page ; précisé le 26/12 après la relecture adverse),
    ses places au palmarès, et le lien Wikidata. Aucun temps, aucun
    classement complet, aucune nationalité, aucune date de naissance ;
  - recoupement écrit sur la page : nombre de victoires dont notre liste
    d'étapes (Wikipédia) donne le même vainqueur, et la liste des autres ;
  - maillage : le palmarès d'une édition mène à la fiche, la recherche
    unique trouve un coureur, la page figure dans « Explorer » ;
  - même vue en local (`GET /api/coureurs`) et sur le site statique
    (`data/coureurs.json`, documenté) ; tests sans réseau ; e2e et axe.
  Relecture adverse (un passage, sur f155f4f) : aucun bloquant ; corrigé —
  les 7 victoires de prologues transcrits n'étaient pas liées (clé `0`) ;
  la recherche de la page ignorait ø et ł (« jorgen » ne trouvait rien) ;
  262 fiches n'avaient aucun lien interne : l'année mène désormais à son
  édition quand celle-ci a sa page, palmarès compris ; phrase de source.
  Mesuré sans défaut : totaux égaux à ceux de `victoires_pays.json`
  (2 325 + 23 ambiguës = 2 348), aucun doublon, aucun faux concordant,
  échappement, vue publiée limitée à l'identité et aux résultats.
  Limites écrites : un coureur ne se cherche que sous son libellé
  Wikidata (Robert Millar y est Philippa York) ; un libellé d'étape non
  reconnu reste en anglais (un seul : 2003, Jakob Piil) ; 2 victoires de
  1967-1968 non liées (étape « 1 » chez Wikidata, « 1b » ici) ; une
  édition non transcrite n'a pas de lien ; correctifs sans second passage.

- [x] 44.16 (PR #972) Données ouvertes : victoires retirées dites, licences en liens
  (issue #965, revue par personas du 26/12). Critères (déclarés le
  26/12, avant le code) : `etapes.csv` porte une colonne
  `victoire_retiree` (1 quand Wikidata déclare une victoire retirée sur
  l'étape et que la ligne nomme le coureur déchu ou aucun vainqueur,
  même règle que `vainqueurEtape` de la page d'édition ; 0 sinon) ;
  les 20 lignes d'Armstrong de 1999 à 2005 ne sortent plus sans
  mention là où la page d'édition en porte une ; la note du fichier le
  dit ; dans « Télécharger », la licence et la source de chaque fichier
  sont des liens (texte de la licence, page source), en local comme sur
  le site ; tests sans réseau ; aucun débordement à 375 px.
  Relecture adverse (un passage) : 1 653 étapes des 76 éditions
  comparées à la page d'édition, 0 écart ; 24 des 31 victoires déchues
  marquées, les 7 autres nomment déjà le reclassé. Corrigé : cellule
  vide traitée comme sur la page, lien © OpenStreetMap. Les six adresses
  de licence et de source ouvertes le 27/12 : celle de la Licence
  Ouverte (etalab.gouv.fr) ne menait plus qu'à l'accueil de data.gouv.fr
  — remplacée ici et dans le crédit des cartes (`frontend/common.js`).
  Limite : « Wikipédia en anglais » mène à l'article du Tour, pas à
  chaque article d'année.

- [x] 44.17 (PR #975) Arriver au bon endroit : lien d'étape, ordre des étapes dans la
  recherche, fiche coureur (issue #966, revue par personas du 26/12).
  Critères (déclarés le 26/12, avant le code) : `edition.html?annee=1975
  &etape=15` montre le titre de l'étape dans le premier écran à 375 et
  1 280 px une fois la page chargée (récit compris), sans déplacer un
  visiteur qui a déjà fait défiler ; la recherche « 1975 » rend les
  étapes dans l'ordre de la course ; le libellé du champ nomme étapes et
  coureurs ; sur une fiche coureur, le prologue précède l'étape 1 de son
  année, la fiche précède l'introduction, et une ligne dit où signaler
  une erreur ; `stage.html` dit « itinéraire transcrit ». Hors périmètre,
  noté : les éditions Femmes dans la recherche (pas de page d'édition).
  Relecture adverse : corrigé — un défilement sans molette ni touche
  (barre, recherche dans la page) n'était pas vu, le visiteur était
  ramené (mesuré : y 0 → 6 825 ; après : reste à 0) ; retour arrière et
  rechargement renvoyaient au détail (6 825 ; après : 449, position
  rendue par le navigateur) ; test de comportement ajouté (fonctions
  pures et contrôle e2e de la position du titre). Limites : Chromium
  seul, glisser réel de la barre et lecteur d'écran non essayés.

- [x] 44.18 (PR #978) Données ouvertes : victoires d'étape par coureur (issue #969).
  Critères (déclarés le 27/12, avant le code) : `vainqueurs-etapes.csv`,
  une ligne par victoire (annee, etape, prologue, coureur, wikidata),
  autant de lignes que la page `coureurs.html` compte de victoires ;
  licence CC0 et liens dans le manifeste ; victoires retirées absentes,
  la note le dit avec leur nombre ; aucune origine du Dico du Tour ;
  tests sans réseau ; `data.md` et `NOTICE.md` à jour.
  Relecture adverse : aucun défaut (2 348 lignes, égales à la page des
  coureurs ; aucune des 31 victoires retirées ; servi en local en pièce
  jointe ; formules de tableur neutralisées). Limite : Jakob Piil 2003 a
  une étape vide, Wikidata l'écrivant « Stage 10 to Stage 20 ».
- [x] 44.19 (PR #981) Coureurs cherchables sous leurs autres noms (issue #970).
  Critères (déclarés le 27/12, avant le code ; précisés le même jour
  après lecture des alias réels, avant le code) : `scripts/wikidata-
  vainqueurs.js --alias` lit les alias français et anglais de chaque
  coureur dans `pipeline/data/coureurs_alias.json` (requête à part, sans
  recul du fichier si elle échoue) ; ne sont gardés que les alias en
  forme de nom (lettres, 40 caractères et 5 mots au plus, ni virgule, ni
  parenthèse, ni guillemet, ni point final), différents du nom une fois
  accents et casse pliés ; la recherche de l'en-tête et le filtre de
  `coureurs.html` trouvent un coureur par un alias ; les alias ne sont
  pas affichés (surnom non vérifié, vandalisme possible : décision prise
  seul, mandat du 26/12) ; poids de `recherche.json` et de
  `coureurs.json` mesuré ; tests sans réseau.
  Relecture adverse : bloquant corrigé avant publication — le filtre ne
  jugeait que la forme, et laissait passer des insultes et des mentions
  de dopage sur des coureurs vivants, servies dans
  les données même sans affichage. Désormais, un alias partage un mot du
  nom ou figure dans une liste relue ; deux exclus nommément ; les 386
  alias du premier relevé lus un à un ; un alias nouveau est imprimé « à
  relire » par le script. Corrigé aussi : test de l'index réellement
  servi. Reste : 372 alias, 251 coureurs, environ 3 Ko compressés par
  fichier servi. Limite écrite : le résultat trouvé par un alias n'en dit pas la
  raison ; le branchement `--alias` lui-même n'a pas de test.

- [x] 44.20 (PR #981) Le Tour de France Femmes a sa page (issue #976, revue par
  personas du 26/12). Décision prise au titre du mandat du 26/12/2026.
  Critères (déclarés le 27/12, avant le code) : `femmes.html` montre
  chaque édition de `stage_towns.json` (5 éditions, 42 étapes), avec
  dates, podium et maillots (Wikidata, CC0) et étapes avec leur
  vainqueure (Wikipédia, CC BY-SA), sources liées ; le nom affiché est
  celui sous lequel la coureuse a couru l'édition ; la page dit qu'elle
  ne couvre pas les courses féminines d'avant 2022 ; accès par
  « Explorer » et par la recherche (« femmes 2022 », « Vollering ») ;
  palmarès lu par `scripts/wikidata-palmares.js --femmes`, fichier sans
  recul ; aucun débordement à 375 px, axe 0 ; contrôle e2e ; tests sans
  réseau.
  Relecture adverse (un passage) : palmarès relu dans Wikidata, identique ;
  échappement, 375 px et axe sans défaut. Corrigé : les éditions Femmes
  prenaient la moitié des six places du groupe Éditions ; Niewiadoma
  écrite de deux façons dans l'édition 2026 ; ancre `#edition-…` perdue
  au rechargement ; tests renforcés. Limite : vainqueures d'étape lues
  dans Wikipédia, non recoupées ; aucun lecteur d'écran réel essayé.

- [x] 44.21 (PR #992) Dire qu'un tracé reconstitué arrive au mauvais endroit (issue
  #977, trouvé le 27/12 en vérifiant #700 sur le site public). Critères
  (déclarés le 27/12) : `loadStageFull` compare les bouts du tracé aux
  positions vérifiées de `stage_towns.json` (confiance `ok` ou
  `verifie`) ; au-delà de 10 km, la fiche dit en tête que le tracé est à
  refaire, de combien, et par rapport à quel lieu ; rien pour une étape
  créée à la main ni pour une position douteuse ; même jour, deux
  étapes : la bonne ; nombre d'étapes signalées sur le site mesuré ;
  tests sans réseau.
  Mesuré sur le site publié : 153 étapes. Relecture adverse : 2 faux avis
  sur 155 (1903, départ et arrivée curés hors de Paris) corrigés. Limite :
  30 étapes sur 2 423 ne sont pas appariées (date décalée d'un jour,
  demi-étapes en circuit le même jour) et ne sont donc pas contrôlées.
- [x] 44.22 (PR #992) Générer depuis les positions vérifiées (issue #977). Critères
  (déclarés le 27/12) : au départ et à l'arrivée, `generateStage` prend la
  position vérifiée avant tout géocodage, si le point porte le nom de la
  ville ; `scripts/reprendre-mal-placees.js` regénère les seules étapes
  signalées par 44.21, en local ou par le workflow du site (`reprise`,
  manuel) ; une étape qui échoue garde son ancien tracé.
  Relecture adverse (un passage) : la première version déplaçait un
  départ curé (Montgeron, 1903/1 ; col de Portet, 2021/17) ou changé dans
  l'éditeur, et sa reprise, branchée sur l'import complet, ne reprenait
  jamais rien. Corrigé : nom comparé, script à part. Essai sur les vrais
  services le 27/12 : 1990 Mont Saint-Michel, 1972 Orcières-Merlette et
  1994 Hautacam arrivent au bon endroit (Hautacam : D+ 1 141 → 2 434 m).

- [x] 44.23 (PR #992) Le profil passe dans le tunnel, pas sur la montagne (issue
  #729, point 2 de #700). Constat du 27/12 sur les 1 656 étapes publiées
  qui ont une côte : 169 traversent un tunnel (Mont-Blanc, Fréjus, Épine,
  Chat, Envalira…) avec l'altitude du terrain au-dessus, d'où des côtes
  fantômes et un dénivelé gonflé. Critères (déclarés le 27/12, avant le
  code) : un passage que la pente rend impossible à une route (plus de
  25 % à l'entrée et à la sortie, 80 m au moins au-dessus de la ligne qui
  joint les deux, 15 km au plus) suit cette ligne ; il est dit dans les
  contrôles de l'étape ; aucun vrai col modifié sur les profils publiés ;
  la reprise de 44.22 regénère aussi ces étapes ; tests sans réseau.
  Relecture adverse (un passage) : la première version rabotait les cols
  dont le routeur prend le tunnel (Envalira 2016 : 2 426 → 2 103 m,
  Puymorens, Galibier). Corrigé : sous huit cols routiers relevés dans OSM,
  le terrain reste, plafonné à l'altitude du col, et la fiche dit que le
  tracé prend le tunnel. Limites : le tracé lui-même n'est pas ramené sur
  le col ; une trace importée sans altitude n'est pas corrigée, sa pente
  peut être réelle (à pied).

- [x] 44.24 (PR #992) Les villes-étapes sans position fiable (issue #980). Constat du
  27/12 : 57 départs ou arrivées, une vingtaine de lieux ; sur le site,
  Vire est en Saône-et-Loire et Brest en Biélorussie. Critères (déclarés
  le 27/12) : une position sourcée par lieu identifiable, dans
  `stage_towns_overrides.json` ; « Le Saint » (1937) et « Brest Region »
  (1939) rectifiés par `official_corrections.json` ; aucun départ sans
  position ; restent douteux Vassivière 1985, Berlin 1987 et Gavarnie 2026,
  au lieu exact non sourcé.
  Audit Mireille (un passage) : les deux clés et les autres positions sans
  défaut ; corrigé : arrivée de 2007/16 au col d'Aubisque et non à Gourette,
  Vire à sa mairie, Arenberg devant la trouée, trois notes qui ne disaient
  pas ce qu'elles prouvent.

- [x] 44.25 (PR #992) Une étape sans parcours reconstitué le dit (issue #982). Constat
  du 27/12 : 147 fiches, presque toutes en circuit, affichent « 0,1 km ·
  D+ 0 m ». Critères (déclarés le 27/12) : sous 5 % de la distance
  officielle, la fiche donne la distance officielle et dit « Parcours non
  reconstitué » ; profil, côtes, km par km et exports du tracé masqués ;
  l'itinéraire transcrit reste lié ; même mention dans les archives et sur
  la carte du Tour ; les autres étapes ne changent pas.
  Relecture adverse (un passage) : le mini-site d'édition montrait encore la
  fausse donnée, l'export HTML restait proposé, la tuile du dénivelé et le
  total divergeaient, et la carte de la fiche traçait une route. Corrigés,
  la liste de l'éditeur aussi. Le comparateur ne les propose plus et leur
  GPX n'est plus publié.

- [x] 44.26 (PR #992) La porte avant commit garde de nouveau (issue #983). Critères
  (déclarés le 27/12) : délai du hook à 300 s ; un test échoue sous 240 s ;
  leçon écrite.

- [x] 44.27 (PR #992) La fiche suit les villages transcrits (issue #984 ; clôt 39.6,
  décision prise par délégation). Constat du 27/12 : la reconstitution
  ignore les 1 653 transcriptions ; 913 étapes publiées sur 2 423 sont à
  moins de 10 % de la distance officielle. Critères (déclarés le 27/12) :
  une étape du Tour qui a un tracé à jour (epic 49) le suit au lieu de
  router départ → arrivée ; pas une étape déjà curée ou modifiée, ni un
  tracé auquel il manque un bout ; montées nommées d'après les cols et
  côtes transcrits ; tronçons incertains dits ; la fiche le dit ; la reprise
  ciblée couvre ces étapes ; rien ne change hors ligne ; tests sans réseau.
  Relecture adverse (un passage) : un point retapé dans l'éditeur était
  ignoré ; 1951/5 (départ réel au Vésinet, pas à Paris) perdait son tracé à
  la deuxième reprise ; un circuit final absent n'était pas dit ; 169 avis
  « points espacés » sans objet. Corrigés. Limites : le circuit final reste
  non tracé ; le revêtement n'est plus connu sur ces étapes.

- [x] 44.28 (PR #992) Modifier une étape sans perdre son tracé (issue #985, demande de
  #587). Critères (déclarés le 27/12) : « Enregistrer sans régénérer » garde
  le tracé et enregistre nom, date, type, statut et tour, y compris quand on
  les vide ; des points modifiés et non enregistrés sont signalés ;
  remplacer une trace importée se confirme ; la fiche d'une trace ne propose
  plus « Régénérer », qui échouait sans rien dire.
  Relecture adverse (un passage), corrigé : annuler « + nouveau tour… »
  détachait l'étape ; une date incomplète effaçait la date ; réimporter une
  édition effaçait les traces qui y sont rangées ; une trace remplacée
  gardait sa commune de départ, sans masquage ; la carte du mini-site tombait
  si une trace était entièrement masquée.

- [x] 44.29 (PR #992) Une victoire retirée est dite sur la fiche (issue #986 ; décision
  de #688 prise par délégation). Critères (déclarés le 27/12) : même règle
  que la page d'édition ; coureur barré et source citée ; un coureur
  reclassé n'est pas barré ; champ décrit dans la documentation des données.
- [x] 44.30 (PR #999) La reprise du site ne perd plus son travail (issue #996).
  Critères (déclarés le 27/12) : elle ne commence plus d'étape après 240 min,
  sous le délai du job (300) ; ce qui est fait est sauvé et publié ; elle dit
  combien d'étapes restent ; relancée, elle continue sans refaire les autres.
  Relecture adverse (un passage), corrigé : une étape commencée juste avant
  l'arrêt pouvait durer plus d'une heure (abandonnée après 20 min) ; option
  mal écrite acceptée sans limite ; arrêt invisible sur la page du run ; deux
  tests qui ne discriminaient pas. Simulation : 2 454 étapes, aucune refaite.

En attente de décision (proposition écrite dans l'issue, rien d'implémenté) :
- [ ] 44.14 Photos d'époque du domaine public : copier ou lier (issue #773).
- [x] 44.R Revue de fin de routine du 14/12/2026 (diff e1a21a4..main : PR
  #852, #853, #854). Critères (déclarés le 14/12, avant le code) : les
  trouvailles importantes corrigées, chacune avec un test qui échoue sans
  elle — zone « décris ton étape » absente sur `/?id=` (l'URL est lue,
  `editingId` n'est posé qu'après `loadEditions()`) ; une nouvelle
  description repart d'une création, jamais d'un PUT sur l'étape générée
  par la précédente, et le mode édition se voit (titre, bouton) ; toit :
  la distance au point du référentiel tranche dès que les deux points sont
  connus. Mineures corrigées : col « tenu » à mots entiers (« Col de la
  Croix » n'est pas tenu par la Croix de Fer), intro du toit complète, date
  de lecture du relevé conservée au rejeu. Reportées en issue RAF : ville
  du carnet placée au premier frôlement à moins de 2 km ; relecture par
  agent dédié des PR #852 à #854 (la branche ne pouvait pas en lancer).
- [x] 44.R2 Revue de fin de routine du 15/12/2026, passée le 16/12 (PR #866 ; diff
  eee11be..main : PR #864, #865). Critères (déclarés le 16/12, avant le
  code) : trouvailles importantes corrigées, chacune avec un test — étapes
  transcrites comptées sur la même base que les étapes de l'édition (4a et
  4b font l'étape 4 ; « 23 / 22 » impossible) ; point sans coordonnées
  rattaché à la seule ville dont il est une variante (« Circuit de la
  Prairie, Caen », « Brest Region »), signalé ambigu quand deux homonymes
  conviennent ; déclarations Wikidata « obsolètes » écartées et rang
  « préféré » retenu avant de conclure à une contradiction. Mineure
  corrigée : lien de source de `villes.html` et `toit.html` posé seulement
  en `https://`.

## Epic 45 — Revue globale du 12/12/2026

Revue globale de `main` 51a0cc6 (demande de Cédric du 12/12) : deux
relectures adverses dédiées, l'une sur les points d'injection HTML, l'autre
sur les 30 routes d'écriture (sondées sur un serveur local et en mode
public). Mesuré sans défaut : CI de `main` verte, déploiement compris ;
aucune XSS exploitable sur les 141 `innerHTML` du frontend ni dans les
gabarits serveur (mini-sites, roadbook, site statique) ; validation de type
des 30 routes d'écriture (aucun 500 sur un type inattendu) ; SSRF de
l'import par lien fermé ; routes Claude derrière la `Garde` et absentes en
mode public ; workflows qui reçoivent la clé conformes à la règle 17 ;
backlog #10 : 6 ouverts, 47 faits, inchangé ; 5 dépendances directes et 8
en dev ; `npm audit --omit=dev` : 3 avis modérés (`css-what` via
`node-html-parser`), non exploitables ici (sélecteurs littéraux).

- [x] 45.1 Redirection ouverte après connexion (issue #835, PR #839) — critères :
  `safeNext()` refuse tout chemin normalisé qui commence par `//` ou `/\`
  (`/.//hôte`, `/a/..//hôte`, `/%2e//hôte`) ; test qui échoue sans le
  correctif ; un chemin ordinaire contenant `//` plus loin reste accepté.
- [x] 45.2 (PR #841) Écritures locales sans contrôle d'origine, CSRF et DNS rebinding
  (issue #836) — critères : hors mode public, toute requête dont `Host`
  n'est ni une boucle locale, ni une adresse IP, ni un nom de réseau local
  (sans point, `.localhost`, `.local`, `.lan`, `.home.arpa`, `.internal`, `.ts.net`), ni un hôte de
  `ETAPEFORGE_HOSTS`, est refusée (403) ; toute écriture dont l'`Origin`
  diffère de l'hôte est refusée (403) ; le kit Synology (accès par IP ou par
  nom du NAS) n'est pas cassé ; tests de chaque cas ; doc à jour.
- [x] 45.3 (PR #840) Routes : `backup/export` réservé à l'administrateur en mode
  public, sauvegarde mal formée refusée, identifiants stricts, longueurs
  bornées, `X-Powered-By` retiré (issue #837) — critères : un test par
  point de l'issue, qui échoue sans le correctif.
- [x] 45.4 (PR #842) README : appels à Claude depuis l'éditeur local (issue #838) —
  critères : plus aucune phrase « le serveur n'appelle jamais l'API » ; les
  routes de l'éditeur local, leur clé, leur boucle locale et leur `Garde`
  décrites.
- [x] 45.5 (PR #843) `node-html-parser` à jour (avis `css-what`) — critères :
  `npm audit --omit=dev` à 0, seul `package-lock.json` (et la version
  minimale de `package.json`) changent, tests et démo verts.
- [x] 45.6 (PR #846) Suites de la revue globale (issue #844), API — critères :
  `PUT /api/stages/:id` avec `waypoints` présent mais qui n'est pas une
  liste d'au moins deux points répond 400 sans rien écrire (absent ou
  `null` : points inchangés) ; `POST /api/import/link` refuse un port non
  standard (400, aucun appel réseau) et plafonne la réponse amont à 30 Mo,
  lue en flux et abandonnée au dépassement (502) ; un test par cas, qui
  échoue sans le correctif.
- [x] 45.7 (PR #847) Suites de la revue globale (issue #844), mini-site exporté —
  critères : le commentaire de `standaloneCsp` dit ce que protège vraiment
  la CSP (règle 9) ; chaque chargement de Leaflet depuis unpkg porte
  `integrity` (sha384 du fichier exact `leaflet@1.9.4`, vérifié contre le
  paquet installé) et `crossorigin` ; test sur la présence des empreintes.
- [x] 45.8 (PR #847) Suites de la revue globale (issue #844), garde d'origine —
  critères : `memeOrigine` compare aussi le schéma si cela ne casse pas
  l'éditeur derrière un proxy HTTPS local ; sinon, la raison est écrite
  dans la PR et dans #844, preuve à l'appui. Écartée : derrière Tailscale
  serve ou le proxy de DSM, le serveur reçoit du http pour une `Origin`
  en https (`X-Forwarded-Proto` non vérifié, et non lu sans `trust proxy`) ;
  test qui fige ce cas.

- [x] 45.9 (PR #896, surveillance verte le 23/12) Refus passager de BRouter retenté (issue #895, surveillance rouge
  du 23/12). Critères : un 400 dont le corps dit « thread-priority-watchdog »
  est retenté (même recul que 429/5xx), par le routage et par la sonde de
  diagnostic ; tout autre 400 échoue au premier essai ; le message d'erreur
  porte le début du corps ; tests qui échouent sans le correctif ;
  surveillance relancée verte.

## Epic 46 — Le site d'histoire, côté visiteur (26/12/2026)

Demande de Cédric du 26/12/2026 : audit libre, « fais ce que tu penses être
le mieux », y compris un virage si l'application en a besoin. Constat, site
construit et parcouru à 1280 et 375 px, recoupé par deux audits
indépendants (les 37 personas, et quatre visiteurs avec chacun une tâche
réelle) : le virage de l'Epic 41 (site d'histoire du Tour) est le bon et il
n'y a pas lieu d'en changer ; ce qui manque, c'est que le site présente sa
matière à un visiteur plutôt qu'à son curateur. Les décisions de design en
attente depuis le 02/12 (#693, #707) sont prises ici **par délégation** de
cette demande, chacune dans sa PR, donc réversibles.

- [x] 46.1 Navigation publique en cinq entrées (issue #693, PR #916). Décision :
  Éditions · Cols · Chez moi · Explorer · Méthode ; le logo mène à
  l'accueil. Critères : `EF.navLinks(true)` rend ces cinq entrées, dans cet
  ordre (test) ; en local, l'éditeur et « Mes traces » les précèdent, en
  groupe « outil » séparé par un filet ; nouvelle page `explorer.html`,
  publiée et dans le sitemap, qui mène à chaque page sortie du menu (test
  sur `EF.NAV_EXPLORER`) ; toute page publiée marque une entrée du menu
  (`EF.navActive`, test sur chaque script publié) avec `aria-current` ; la
  navigation tient sur une ligne de 768 à 1440 px sur le site public
  (contrôle e2e existant, sans menu ☰ à ces largeurs) ; page 404 : mêmes
  entrées, logo en lien ; axe : 0 violation sur `explorer.html`.

- [x] 46.2 Rien de faux en ligne (issue #915, PR #918, trouvailles des deux audits
  vérifiées une à une sur le site publié). Critères : `data/editions.json`
  publié sort de la même fonction que `GET /api/editions`
  (`listEditions`, test d'égalité sur une base de test, étape sourcée
  comptée) — les 113 éditions des Archives affichaient « 0/N étapes
  sourcées » ; filtre « entièrement sourcées » sans résultat : un message ;
  catalogue des côtes : une côte au sommet de plus de 2 850 m (toit du
  Tour : 2 802 m) ou à plus de 20 % de moyenne sur plus de 3 km n'est ni
  dans la liste ni dans les records, leur nombre et la raison sont écrits
  (`EF.coteAberrante`, test ; 6 sommets de 2 934 à 3 756 m en ligne) ;
  accroche de l'accueil aux années lues dans les données (« depuis 1903,
  village par village » avant, pour une transcription de 1951 à 2026 ;
  test) ; plus de fiche d'étape reconstituée en vitrine de l'accueil
  (1994 Cahors → Hautacam sans sa montée y figurait, #728 :
  `pipeline/vitrine.js` supprimé) ; fiche de col : « éditions transcrites
  (1951 à 2026) » au lieu de « curées entre 1903 et 2026 ». La correction
  à la source des altitudes aberrantes (pipeline, puis régénération du
  catalogue) reste à faire : story 46.5.

- [x] 46.3 La page d'édition s'ouvre sur l'édition (issue #917, PR #920, trouvaille
  des deux audits : la page commençait par « couverture », « points
  placés » et « écart », avant de dire quel Tour on regarde). Critères :
  h1 et titre d'onglet « Tour de France AAAA » ; sous le titre, les dates
  des étapes transcrites, leur nombre et le vainqueur du palmarès
  (Wikidata ; place vacante dite) ; liens vers les éditions transcrites
  voisines ; carte de l'édition entière, une ligne par étape, cliquable,
  avec la mention « ce n'est pas le tracé de la route » ; tableau des
  étapes avec date et vainqueur d'étape (page Wikipédia (en) de l'édition,
  citée, CC BY-SA ; contre-la-montre par équipes, arrivée partagée,
  victoire retirée depuis dite et non effacée ; rien quand la cellule
  n'est pas sûre) ; l'écart reste dans ce tableau (règle 12) ; couverture,
  points placés, tuiles et « Par rapport à N-1 » passent sous le détail
  d'étape, dans « Qualité de la transcription » ; note de curation repliée
  sous « Note de transcription ». Tests : `test/editionPage.test.js`
  (#917), schéma publié documenté.

- [x] 46.4 Fiches de col : les arrivées au sommet comptées (issue #919, PR #922 :
  L'Alpe d'Huez annonçait « 4 passages, de 1982 à 2011 » pour une
  trentaine d'arrivées depuis 1952). Critères : une fiche de col porte, à
  part de ses `passages` (inchangés : les récits et le toit du Tour s'y
  fient), ses `arrivees` — étapes dont le dernier point, ni col ni côte, a
  la même clé de nom que la fiche (même position à `COL_MERGE_KM` près
  quand les deux en ont une ; sans position, seulement si le nom n'a
  qu'une fiche) ou, à défaut, se trouve à moins de 100 m de cette seule
  fiche (« Sestriere », « Morzine-Avoriaz »), hors étapes où le col est
  déjà relevé ; jamais sur une fiche de côte (arrivée en ville homonyme) ;
  altitude et catégorie imprimées gardées ; fiche, liste, frise, page de
  partage et serveur MCP disent les deux nombres sans les confondre
  (« 4 passages relevés comme col et 29 arrivées d'étape ») ; tests sur
  les données réelles et sur des homonymes ; schéma publié documenté.
  Mesure : 20 fiches, 89 arrivées. Reste hors story : les fiches scindées
  par leur libellé (Pla d'Adet et « Saint-Lary-Soulan (Pla d'Adet) », Puy
  de Dôme, Mûr-de-Bretagne en cinq fiches) — story 46.6 ; les faits des
  récits de col, qui ne lisent que les passages.

- [x] 46.6 Une fiche de col par lieu (issue #921, PR #931 : Pla d'Adet, Puy de
  Dôme, Mûr-de-Bretagne… scindés par leur libellé). Conception retenue :
  une table d'alias (`pipeline/data/cols_alias.json`), pas un regroupement
  par la seule position — la Cime de la Bonette et le col de Restefond, la
  Planche et la Super Planche des Belles Filles sont posés au même point
  sans être le même lieu. Critères : chaque réunion porte son motif ; la
  première fiche de la liste garde identifiant, nom et position, les
  autres deviennent ses `alias` ; aucun passage perdu ni doublé (total
  identique avec et sans la table) ; un ancien identifiant
  (`col.html?id=`, page de partage) mène à la fiche réunie, hors sitemap ;
  la fiche dit sous quels autres noms le lieu est imprimé, et chaque
  passage relevé sous un autre nom le montre ; la recherche et l'outil MCP
  trouvent la fiche par ses autres noms ; les premiers au sommet (toit du
  Tour) restent les mêmes 71 ; un test refuse toute paire de fiches à
  moins de 100 m qui n'est ni réunie ni déclarée distincte avec son motif.
  Mesure (au 26/12, avant la story 46.9 qui porte ces chiffres à 67
  réunions, 2 178 fiches et 12 paires) : 66 réunions, 2 239 → 2 161 fiches, 4 162 passages avant et
  après ; 13 paires tenues pour distinctes ou à sourcer (Bonette /
  Restefond à trois, Jaizkibel 190 et 455 m, Marmare-Chioula, Glandon
  « près », Citadelle…). Relecture adverse : la réunion Citadelle /
  Citadelle de Namur est retirée (la fiche « Côte de la Citadelle » porte
  aussi une côte de Bayonne de 1964, rattachée par son seul nom) ; la
  République garde son identifiant, cité par la frise des premières.
  Hors story : les réunions sont décidées sur les libellés, les altitudes
  imprimées et la position transcrite, sans source extérieure relue ; les
  fiches non placées ne sont pas cherchées (quatre réunies à la main :
  Grand Bois (La République), Brighton 2e passage, Grammont (Mur),
  Estérel) ; les passages non placés rattachés à une fiche par leur seul
  nom, parfois à tort (Citadelle 1964/18, Châtillon 1971/7, Madeleine
  1983/5 et 1989/5) : antérieur à la story, issue #930 ; récits de col
  des fiches réunies à rédiger (aucun des 9 récits existants n'est
  touché).

- [x] 46.7 Accueil : entrer par une année (issue #923, PR #924). Critères : frise
  des éditions dans le HTML de l'accueil (sans JavaScript), de 1903 à la
  dernière, par décennie, la plus récente d'abord ; une année transcrite
  est un lien vers `edition.html?annee=` ; une année pas encore transcrite
  ou sans Tour est écrite sans lien, son état dit en texte (lecteur
  d'écran) et en légende ; cibles de 44 px ; les sept tuiles « Explorer
  aussi », doublon de la page Explorer, laissent la place à un lien ;
  test sur le HTML généré (`test/accueilPublic.test.js`).
- [x] 46.8 Changelog en rubriques (demande de Cédric, 26/12). Critères : deux
  parties, « Moteur » puis « Application » ; dans chacune « Nouvelles
  fonctionnalités », « Enablers », « Bugs corrigés », « Enablers
  techniques », rubriques vides omises ; une clé inconnue dans
  `release-notes.json` fait échouer un test.

- [x] 46.9 (PR #943) Un passage non placé ne rejoint une fiche de col que si
  l'étape passe à sa portée (issue #930, trouvaille de la relecture de
  46.6). Avant : le nom seul décidait quand il n'avait qu'une fiche
  placée — la côte de la Citadelle de Bayonne (1964/18) sur la fiche de
  Namur, à 900 km. Critères : le passage rejoint la fiche si un de ses
  deux voisins placés dans l'étape est à une distance à vol d'oiseau
  d'au plus l'écart de km + 25 km (60 km sans km) ; sinon il forme une
  fiche « sans position » ; une étape sans point placé garde l'ancien
  comportement ; sur les données du 26/12, 20 passages détachés en 18
  fiches (2 161 → 2 178 fiches avec la réunion ci-dessous), tous
  contrôlés à plus de 38 km et le plus souvent à plusieurs centaines ;
  aucun identifiant existant ne change (la seule fiche placée d'un nom
  garde son identifiant nu) ; la réunion Citadelle / Citadelle de Namur
  est rétablie dans `cols_alias.json` ; tests sur données synthétiques
  et réelles. Limite connue : la fiche « sans position » d'un nom
  réunit tous ses passages non placés, même de lieux différents (côte de
  la Madeleine 1983/5 en Normandie et 1989/5 en Bretagne ; côte du Moulin
  1982/10 et 1982/12) — défaut antérieur, issue #942.

- [x] 46.10 (PR #944) Fiches « sans position » : une fiche par lieu (issue #942,
  trouvaille de la relecture de 46.9). Avant : tous les passages non
  placés d'un nom partageaient une fiche (côte du Moulin 1982/10 en
  Saintonge et 1982/12 dans le Gers). Critères : deux passages non
  placés d'un même nom partagent une fiche si leurs ancres — le voisin
  placé le plus proche de chacun dans son étape — sont à 60 km au plus ;
  un passage sans voisin placé ne sépare rien ; sur les données du
  26/12, 10 passages séparés en 10 fiches (2 178 → 2 188) ; une fiche
  sans position dont le nom en a plusieurs porte la position de son
  ancre au dixième de degré (`cote-moulin-vers-454-o7`), pas un numéro
  d'ordre qui changerait de lieu à chaque édition antérieure transcrite
  (relecture adverse) ; l'ancien identifiant des 9 fiches scindées
  redirige vers la première ; une arrivée non placée rejoint encore la
  seule fiche placée de son nom ; tests sur données synthétiques et
  réelles. Limites écrites : le regroupement chaîne de proche en proche
  (deux ancres à plus de 60 km peuvent partager une fiche par un
  intermédiaire ; aucun cas réel, écart maximal 22,6 km) ; sans fiche
  placée et avec plusieurs lieux sans position, une arrivée n'est
  rattachée à aucun.

## Epic 47 — Design : lisibilité, puis direction visuelle (26/12/2026)

Demande de Cédric du 26/12/2026 : un audit design et UI/UX, et la
proposition d'un meilleur design system et d'une meilleure direction
artistique. Audit mené sur le site construit depuis `main`, 11 pages à
1 280 et 375 px (Playwright, mesures calculées). Deux familles de
constats : des défauts objectifs (mesure de lecture, hiérarchie, liens,
champs, tableaux mobiles), corrigés sans décision de goût ; et une
direction visuelle (« Carnet de route » : titres en serif système, bleu
nuit, jaune rationné, thème sombre), qui rejoint l'issue #707 et reste
**la décision de Cédric**, à prendre sur une page pilote avec captures.
Mesures de départ : 24 tailles de police distinctes, 4 seuils mobiles
(600, 640, 700, 720 px), environ 56 couleurs en dur dans les scripts,
aucun thème sombre.

- [x] 47.1 Lisibilité de base (issue #928, PR #933). Critères : aucun paragraphe
  de `main` plus large que 72 fois la largeur du « 0 » de sa police sur
  les pages publiques (contrôle e2e) ; `line-height` calculé ≥ 1,5 sur
  ces paragraphes (e2e) ; taille calculée `h1` > `h2` > `h3` (e2e) ; règle
  `a {}` avec un jeton `--lien` à au moins 4,5:1 sur `--fond`, `--carte`
  et les fonds d'encart (`test/contrast.test.js`) ; champs de saisie et
  listes déroulantes : au moins 44 px de haut, police d'au moins 16 px,
  bord `--bord-fort` à au moins 3:1 sur `--fond` et `--carte` (test et
  e2e) ; captures avant/après à 1 280 et 375 px. Portée des contrôles
  e2e : les pages que l'e2e charge (application locale) ; les 14 pages du
  site construit sont mesurées au navigateur dans la PR, hors CI. Hors
  story : liens des cartes Leaflet, tableaux
  mobiles, fiche d'identité des cols, jetons de taille en `rem`,
  direction visuelle (#707), thème sombre.

- [x] 47.2 Tableaux sur mobile (issue #935, PR #938). À 375 px, 13 tableaux
  publics dépassaient leur conteneur sur 17 pages mesurées (jusqu'à
  1 077 px pour 333), la colonne du tri hors écran : les en-têtes
  `table.stats th` ne se repliaient pas. Portée : les tableaux alignés
  d'un conteneur défilant (`.scrollx table.stats.aligne`), hors tableaux
  empilés en blocs ; l'application locale (comparateur, sorties,
  matériel) n'est pas touchée. Critères : sous 640 px, en-têtes repliés
  et marges resserrées, sans césure des mots ; à 375 px, sur ces 17
  pages du site construit (les largeurs dépendent des données : `dist/`
  du 26/12), il reste 4 tableaux plus larges que leur conteneur (liste
  des cols 393 px, passages d'un col 435 px, villes 550 px, victoires
  par décennie 732 px), plus `cols.html` (448 px, non mesurée avant) ;
  la colonne du tri de la liste des cols et celle des départements sont
  visibles sans défiler ; un tableau resté plus large garde sa première
  colonne visible au défilement ; un lien d'étape et une altitude
  tiennent sur une ligne ; les intitulés des tableaux empilés sont
  intacts ; pas de colonne figée au-dessus de 640 px ; contrôle e2e ;
  captures avant/après.

- [x] 47.3 Direction visuelle « Carnet de route », thème clair (PR #940, issue
  #707). Décision de Cédric du 26/12/2026 sur maquette : appliquer le
  clair ; le thème sombre n'est pas retenu pour l'instant. Critères :
  papier ivoire et bleu nuit à la place du blanc et du noir (jetons de
  `:root`, aucune couleur en dur ajoutée) ; titres h1 à h3 en serif
  système, sans police à charger ; filet de h2 fin et sombre ; sur
  l'accueil public, les années transcrites en cases papier à liseré
  jaune au lieu de pavés jaunes ; mini-sites de tour exportés aux mêmes
  couleurs ; petites capitales des en-têtes de tableau écartées après
  relecture (unités et en-têtes de ligne dénaturés) ;
  `test/contrast.test.js` vert sur les nouvelles valeurs ;
  aucun débordement à 375 px ; `docs/DESIGN_SYSTEM.md` à jour ; captures
  avant/après.

- [x] 47.4 (PR #971) Millésime en grand sur la page d'une édition (issue #707, dernier
  critère ouvert). Décision prise au titre du mandat de Cédric du
  26/12/2026, dans la direction « Carnet de route » qu'il a validée
  (47.3). Critères (déclarés le 26/12, avant le code) : sur
  `edition.html`, le titre porte « Tour de France » en surtitre et
  l'année en grand (au moins 2,5 fois le corps du h2, chiffres
  `tabular-nums`) ; le texte du h1 reste « Tour de France <année> » pour
  un lecteur d'écran et le titre de l'onglet ne change pas ; sans
  édition chargée, le titre générique reste d'une seule taille ; aucun
  débordement à 375 px ni à 200 % de texte (e2e) ; contraste du surtitre
  au moins 4,5:1 ; captures avant/après à 1 280 et 375 px.
  Relecture adverse (un passage) : aucun défaut sur la page (axe 0,
  aucun débordement de 320 à 1 280 px ni à 200 % sous 500 px, titre
  qui suit le sélecteur, erreur en texte simple, impression) ; corrigé
  — le test n'assertait pas le titre du chemin d'erreur. Limites
  écrites : les regex du test ne lisent que la première règle CSS (une
  règle `@media` contraire passerait) ; Chromium expose le nom du h1 en
  capitales (« TOUR DE FRANCE 1975 »), aucun lecteur d'écran réel
  essayé ; antérieur et non traité : titre d'onglet non remis à jour après un échec de
  changement d'année.
  Rectifié le 27/12 : le débordement à 768 px en texte 200 % relevé en
  relecture était un artefact (texte grossi après le chargement) ; grossi
  dès l'ouverture, 0 px à 768, 1 024 et 1 280 px sur six pages.

## Epic 40 — Diffusion de l'application sur les stores (issue #563)

En attente : à démarrer seulement quand toutes les autres stories seront
fermées (demande de l'utilisateur du 09/11/2026). La publication sur un store
est une publication hors dépôt : compte développeur, clés de signature et
mise en ligne reviennent à l'utilisateur (règle 15).

- [ ] 40.1 Décision d'architecture : enveloppe TWA de la PWA (suppose une
  instance HTTPS publique) ou appli autonome (Capacitor + SQLite embarqué,
  backend à porter) — en attente de décision.
- [ ] 40.2 Empaquetage APK/AAB signé (clé fournie par l'utilisateur, hors
  dépôt) et test sur appareil.
- [ ] 40.3 Fiche du store : description, captures, politique de
  confidentialité.
- [ ] 40.4 Mise en ligne (par l'utilisateur).

## Epic 24 — Bilan final

- [x] 24.1 Rapport de clôture par epic (17/10/2026), voir ci-dessous
- [x] 24.2 Liste de ce qui reste durablement ouvert, voir ci-dessous
- [x] 24.3 Remise à l'utilisateur (17/10/2026) : il a délégué le merge et les 9 décisions ; tout est mergé ou fermé, décisions consignées ci-dessus

### Bilan au 17/10/2026, fin de soirée (après délégation des merges et des décisions)

**Mergé ce jour** : 38 PR — les 29 de la pile en attente (#339 à #383, hors fermées)
puis les PR issues des décisions (et #391, suivi) — #384 (`laps`), #385 (profil par
étape), #386 et #392 (secrets : provenance puis chiffrement), #387 (1992/21),
#388 (rôle admin en mode public), #389 (jetons CSS), #390 (communes
traversées). Fermées sans merge : #354 à #360 (remplacées par #370), #364
(incluse dans #371). Chaque story de code est passée par au moins une
relecture adverse ; trois en ont eu deux (rôle admin) ou ont vu des
trouvailles majeures corrigées avant merge (clair résiduel du chiffrement,
inscription admin usurpable, course de régénération des communes).

**Les 9 décisions, telles que prises** : laps option A ; profil `shortest`
seulement là où il n'emprunte aucune piste (1975/22) ; communes à la
demande (B) ; secrets A puis B ; pas de parallélisation ; design option B ;
positionnement versé au dépôt, **aucune publication** (reste une action de
l'utilisateur) ; Playwright minimal en CI ; R1 livré, R5 et PWA hors ligne
différés.

**Reste ouvert, et pourquoi** :
- 12.3 : vérification contre le vrai geo.api.gouv.fr (réseau du bac à sable) ;
- 10.6 (2022-femmes/1) : nombre de tours non sourcé ou contradictoire (2002/20 sourcé le 28/12/2026) ;
- 2002/13 (+9,8 %) et 2002/19 (-6,6 %) : pas de source kilométrée accessible ;
- 28.5 (2020/2), 15.1 (La Flamme Rouge), 1.3 (branches mortes) : bloqués
  par des accès externes ;
- 26.5 (API `/v1`, PWA hors ligne) : différés faute de besoin exprimé.

### Où en est la feuille de route (17/10/2026)

**Mise à jour du 17/10/2026, après délégation :** toutes les PR listées ci-dessous sont mergées (ou fermées : #354 à #360 remplacées par #370, #364 incluse dans #371), et les 9 décisions sont prises (voir chaque epic). Texte d'origine conservé pour l'historique.

Tout ce qui pouvait avancer sans toi a avancé. Le goulot n'est plus le
développement, ce sont **les PR ouvertes non relues** et **les décisions
en attente**.

**Ordre de merge à respecter** (PR empilées ; la base de chaque PR est la
branche de celle dont elle dépend) :

1. #369 (schéma versionné) **avant** #366 et #348. Ces deux dernières
   ajoutent une colonne et des index : elles devront devenir les
   migrations 3 et 4. Je m'en charge au moment du rebase.
2. #340 (routeur mixte), puis #366 (revêtement), puis #368 (2024/9) et
   #372 (2022/5).
3. #369, puis #371 (découpage de `server.js`), puis #373 (liste allégée).
4. #361 (stratégie de tests), puis #367 (fumée E2E en CI).
5. #375 (Lautaret), puis #377 (1919/11).
6. PR indépendantes, dans n'importe quel ordre : #341, #349, #351, #362,
   #363, #364, #365, #370, #374, #376, #378, #380, #381, #382, #383.
   #352 et #353 sont des propositions : à lire, pas forcément à merger.

**Décisions qui débloquent du développement** (une ligne suffit pour chacune) :

| Epic | Question | Où | Ma recommandation |
|---|---|---|---|
| 8 | Étapes en circuit (tours) | issue #251 | option A |
| 9 | Profil de routage par étape | issue #243 | `shortest` pour 1903/3 et 1992/10 seulement |
| 12 | Communes traversées dans le roadbook | PR #382 | B : à la demande |
| 13 | Identifiants Suunto/Strava | issue #379 | A tout de suite, B avant exposition publique |
| 18 | Paralléliser la génération à froid | PR #381 | ne rien faire tant que personne ne s'en plaint |
| 20 | Design system | PR #352 | à ton goût |
| 21 | Positionnement / marketing | PR #353 | rien n'est diffusé sans toi |
| 25 | Automatisation des tests | PR #361 | Playwright minimal en CI (déjà prêt dans #367) |
| 26/27 | R1 rôle admin, R5 API à clés, PWA hors ligne | PR #362 | R1 avant toute exposition publique |

**Durablement bloqué, hors de ma portée** : suppression des branches
mortes (HTTP 403 du remote, #342) ; La Flamme Rouge (403 anti-bot) ;
Overpass API (contournée par BRouter, #350) ; 2020/2 sans source
détaillée ; parcours 2027 (attend l'annonce d'ASO) ; ravitaillements
historiques sans source ; profils ledicodutour en 403.

## Epic 48 — Revue globale du 26/12/2026

Revue globale de `main` f018fe7 en fin de session (`/revue-globale`) :
CI verte, positionnement des textes cohérent, 5 dépendances directes et
8 de développement inchangées, 31 routes d'écriture, backlog #10 à 47
cochés sur 53.

- [x] 48.1 (PR #948) Dépendance de production vulnérable (issue #947) : `semver`
  7.8.5 (GHSA-rfgr-cjwv-66j6, modéré), tirée par `better-sqlite3` →
  `prebuild-install` → `node-abi`, appelée à l'installation seulement.
  Critères : `npm audit --omit=dev` rend 0 vulnérabilité ; `package.json`
  inchangé, seul `package-lock.json` bouge (semver 7.8.6) ; `npm ci` puis
  `npm test` verts. Curation de dépendance, sans code : pas d'agent de
  relecture dédié (règle 11). Restent 4 modérées en développement
  (`minimatch`, `qs` par Stryker), dont le correctif rétrograde Stryker.
- [x] 48.2 (PR #950) Identifiants d'URL stricts sur les routes qui les lisaient par
  `parseInt` ou `Number` (issue #949).
  14 routes lisaient `req.params.id` avec `parseInt` :
  `DELETE /api/stages/66%3Bdrop%20table` supprimait l'étape 66 (pas
  d'injection SQL, mais une adresse malformée agissait sur une étape
  réelle). Critères : une garde commune `idUrl` (`backend/apiHelpers.js`,
  entier strictement positif, sinon 404 en JSON) lue par les 3 routes
  d'étape, les 2 d'édition et les 9 d'export ; `stageId` (issue #837)
  repose dessus ; l'adresse exacte répond comme avant ; un test échoue si
  une route convertit elle-même `req.params.id` ; tests échouant sans le
  correctif, route par route (étape générée, pour que les exports GPX,
  TCX et KML répondent). Relecture adverse : `GET /api/climbs/stage/:id`
  et `GET /api/stages/:id/recit` lisaient encore « 01 » ou « 1e0 » par
  `Number` — même forme stricte, 400 conservé. Restent à part : `gear.js`
  (`routeId`, déjà strict) et les routes Claude (`idDe`, 400). Revue de sécurité de la même session : rien
  d'exploitable sur 162 points d'injection et 31 routes d'écriture ; six
  autres durcissements listés dans l'issue, non traités.
- [x] 48.3 (PR #951) Une chaîne dans une colonne numérique ne sort plus en HTML
  (issue #952 ; relevé dans #949 ; suites dans #953). SQLite garde un texte
  non numérique dans une colonne REAL ; l'interface et les exports
  interpolent ces colonnes sans échappement, et seule la garde de type
  de l'import de sauvegarde empêchait un tel texte d'entrer en base.
  Première version : échapper `EF.dec`, `frDec` et `fmt`. Relecture
  adverse : insuffisant — un cinquième formateur dans `profile.js`, des
  colonnes interpolées sans formateur dans les mini-sites et le
  roadbook, balise constatée dans le DOM rendu. Critères retenus : une
  colonne déclarée REAL ou INTEGER qui ne porte pas un nombre ressort à
  null (`nombresSurs`, schéma lu par PRAGMA) à la lecture d'une étape
  et de son édition (`loadStageFull`), dans les listes `/api/stages`,
  `/api/climbs`, `/api/editions` et `/api/editions/:id`, et dans
  `stagePayload` (mini-sites, carte d'édition, site statique) ; les
  formateurs échappent ce qui n'est pas un nombre, et le roadbook, les
  mini-sites et le titre du profil échappent leurs dernières
  interpolations brutes ; un nombre garde sa forme exacte ; tests avec
  une chaîne écrite directement en base dans chacune des huit tables
  lues, échouant sans le correctif. Seconde relecture adverse : 501
  réponses identiques avant et après sur une base saine de 59 étapes ;
  l'année d'une édition sortait encore (corrigé) ; mon contrôle Chromium
  visitait deux adresses inexistantes (`editor.html`, `tourmap.html`).
  Contrôle refait sur 11 pages réelles (accueil, archives, côtes,
  traces, comparateur, carte du tour, édition, fiche, deux mini-sites,
  roadbook), chaîne posée sur une étape, son édition, une côte, une
  descente et l'analyse par km : 0 balise injectée. Limites écrites :
  les lectures du matériel, de la recherche par lieu, des étapes proches
  et de la liste des traces ne sont pas assainies ni contrôlées ; les
  échappements du roadbook et des mini-sites, masqués par
  l'assainissement en amont, n'ont pas de test propre ; une base
  corrompue fait encore planter la fiche sur une coordonnée ou une pente
  à null (déjà le cas avant).
- [x] 48.4 (PR #954) Durcissements restants de la revue de sécurité (issue #953).
  Aucun n'a d'exploitation démontrée ; défense en profondeur. Critères :
  l'identifiant `?id=` de la fiche et de l'éditeur n'est concaténé dans
  un chemin d'API que s'il est fait de chiffres ; une catégorie de côte
  inconnue (`constructor`) donne la couleur de repli, jamais une valeur
  d'`Object.prototype` dans un `style` ; un `href` venu de données de
  curation (premières, victoires, villes) ne garde qu'une adresse
  http(s) ou relative (`EF.href` ; la fiche de col le faisait déjà),
  tout autre schéma donne « # » ; un nom d'activité Strava qui n'est
  pas une chaîne laisse place au nom par défaut ; `/api/reverse` refuse
  en 400 une coordonnée qui n'est pas un nombre décimal entier
  (« 43abc ») ; les lectures des traces, de la recherche par lieu et
  des étapes proches passent par `nombresSurs` ; chaque point a un
  test qui échoue sans son correctif. Relecture adverse : 17
  neutralisations, 3 sans test (corrigé : deux tests ajoutés, une
  garde sans effet observable retirée) ; les côtes des traces
  n'étaient pas assainies et une altitude en texte masquait le vrai
  plus haut sommet (corrigé) ; un `?id=` refusé garde le message
  « Étape introuvable » ; l'éditeur envoie ses coordonnées sans
  notation exponentielle. Limites : la garde des côtes dans les
  étapes proches n'a pas d'effet observable dans la réponse, donc
  pas de test ; la garde de l'éditeur et l'usage
  d'`EF.href` par page ne sont tenus que par une lecture du source.
  Hors périmètre, écrit : le
  message d'erreur brut renvoyé en 500 par `wrap()` reste — il porte
  aujourd'hui les pannes amont lisibles dans l'interface (géocodage,
  routage), le masquer est un choix d'interface à trancher ; le
  `<base href>` du site statique vient d'une variable de l'opérateur
  du build, non modifié.
  Décision de Cédric du 26/12/2026 : le message d'erreur brut reste.

## Epic 49 — Le tracé réel de chaque étape (27/12/2026, issue #957)

Demande de Cédric du 26/12/2026 au soir : audit libre, virage si
nécessaire, décisions prises sans demander jusqu'au 27/12 à 18 h. Constat
(site construit et parcouru) : le virage de l'Epic 41 tient ; le manque le
plus visible est que 1 653 étapes transcrites s'affichent en **lignes
droites**, sans relief ni fichier à emporter, alors que le moteur de
routage du dépôt route déjà chacune d'elles pour le contrôle de distance —
et jette la géométrie. Décision prise **par délégation** : l'itinéraire
transcrit fait référence, et le moteur le trace (suite de l'issue #698 et
de la story 39.6, en attente depuis le 31/10). Réversible : les tracés
sont des fichiers à part, la transcription n'est pas modifiée.

- [x] 49.1 (PR #964) Tracer une étape transcrite (issue #957). Critères :
  `scripts/tracer-itineraires.js [année | année/étape …]` (réseau requis,
  relançable) route les lieux routables d'une étape — les mêmes que le
  contrôle de distance, circuit final exclu — en une requête BRouter par
  étape (profil `fastbike`, altitudes comprises) ; un refus de BRouter
  découpe la demande jusqu'au tronçon fautif, routé en voiture (OSRM) et
  marqué ; le résultat s'écrit dans `pipeline/data/traces/<année>.json`,
  une édition par fichier : ligne simplifiée (écart maximal écrit dans le
  fichier), position de chaque lieu sur la ligne, altitudes par pas fixe
  (une altitude absente reste absente, règle 10), état de chaque tronçon
  (voiture, point non placé sauté, tronçon douteux au sens du contrôle),
  empreinte des points routés ; un tracé dont l'empreinte ne correspond
  plus à la transcription n'est jamais servi (`tracesEdition`), test ;
  aucun appel réseau sous `node --test` (routeurs injectés) ; tests sur
  l'encodage (aller-retour), la simplification (écart borné), la
  localisation des lieux sur la ligne, le découpage sur refus, l'empreinte.
- [x] 49.2 (PR #964) La page d'édition trace la route (issue #957). Critères :
  `npm run build:site` publie `data/trace-<année>.json` sans réseau, et
  `GET /api/traces/:annee` sert la même chose en local ; carte de
  l'édition et carte de l'étape : le tracé routé quand il existe, les
  lignes droites sinon, et la légende dit lequel ; un tronçon en voiture,
  douteux ou qui enjambe un col ou une côte non placé est en pointillé ;
  un village non placé enjambé laisse le trait plein mais la légende le
  nomme (décision du 27/12 : tout pointiller rendait la carte illisible) ; profil du relief le long du tracé, les altitudes imprimées en
  repère ; bouton « Télécharger le GPX » (fichier fabriqué dans le
  navigateur : trace, lieux placés en points de passage, mention
  « reconstitution sur les routes d'aujourd'hui, pas le tracé officiel »,
  attribution OpenStreetMap) ; l'écart au kilométrage imprimé reste
  affiché (règle 12) ; un circuit final non tracé est dit ; axe sans
  violation ; captures avant/après à 1 280 et 375 px.
- [x] 49.3 Les 76 éditions tracées, par lots (données, une PR par lot) ;
  mesure publiée : étapes tracées, km, tronçons en voiture et douteux.
  Fait au 27/12/2026, de 1951 à 2026 : 1 609 étapes sur 1 653, 283 604 km,
  21 tronçons en voiture et 1 018 douteux sur 27 483 (PR #979, #995, #1007,
  #1013 et #1014). Sans tracé, 44 : 15 hors de proportion avec les km
  imprimés ; 13 avec plus de 100 km à vol d'oiseau sans lieu placé ; 9 dont
  tous les lieux sont au même point ; 7 avec moins de deux lieux placés.
  Elles restent en traits droits, sans route inventée ; mieux placer leurs
  lieux les rendrait traçables. Liste : `node scripts/tracer-itineraires.js`.
- [x] 49.5 (PR #964) Second avis : la route la plus proche des km imprimés
  (issue #957). Constat du 27/12 sur 509 étapes tracées (1951-1973) :
  le tracé médian dépasse de 2,8 % les km imprimés et 160 étapes sortent
  de ±5 % ; sur Namur → Metz 1955, +24 % (277 km pour 223,5), parce que le
  profil vélo de BRouter évite les grandes routes que la course suivait.
  Critères : quand un tronçon mesurable dépasse son km imprimé d'au moins
  1 km et 10 %, l'étape est routée une fois avec le profil voiture de
  BRouter (`car-vario`, altitudes comprises) et chaque tronçon long garde
  la route la plus proche de son km imprimé (gain d'au moins 0,3 km) ;
  jamais d'autoroute ni de voie express (étiquettes OSM `highway=motorway`,
  `motorway_link`, `motorroad=yes` lues dans la réponse) ; les deux routes
  doivent passer au même point (30 m) aux deux bouts d'un tronçon pour être
  cousues ; un tracé à moins de 70 % ou plus de 140 % des km imprimés
  n'est pas publié (lignes droites gardées) ; un bout refusé
  par la carte garde la route des vélos ; état 8 par tronçon, `etats` en
  chiffres hexadécimaux ; la légende de la carte dit combien de tronçons
  suivent la route des voitures, et donne toujours l'écart du tracé aux km
  imprimés entre le premier et le dernier lieu reliés (règle 12) ; mesure
  avant/après publiée dans la PR. Décision prise par délégation : le km
  imprimé est le seul témoin d'époque, c'est lui qui départage.
  Mesure sur les 45 étapes tracées de 1951 et 1952 : 175 tronçons longs,
  dont 33 passent à la route des voitures (12 écartés pour autoroute ou
  voie express, 10 pour jointure à plus de 30 m, 120 où la route des
  voitures n'est pas plus proche du km imprimé) ; écart médian du tracé aux
  km imprimés de +5,4 % à +4,7 %, étapes hors ±5 % de 26 à 24. Gain réel
  mais modeste : le reste de l'écart ne vient pas du profil de routage
  (lieux non placés enjambés, km imprimés mesurés à l'échelle) — c'est
  pourquoi l'écart est affiché sur chaque carte.
- [x] 49.6 (PR #979) Ne pas tracer ce que la transcription ne dit pas (issue #957).
  Constat du 27/12 : 1951/24, 1952/23 et 1953/22 échouaient à chaque passe ;
  ce n'est pas la charge de BRouter seule, ces étapes ne sont transcrites
  que par leurs deux bouts (Dijon → Paris 267 km à vol d'oiseau, Vichy →
  Paris 315 km, Montluçon → Paris 279 km). Mesure
  sur 1 646 étapes : 13 laissent plus de 100 km sans lieu placé (104 km et
  plus), la suivante est à 75 km. Critères : ces étapes, et celles dont
  tous les lieux sont au même point, ne sont ni demandées au routeur ni
  publiées, le journal dit pourquoi, la page garde ses lignes droites ;
  dès 40 km sans lieu placé, la légende le dit ; un refus de BRouter par
  surcharge coupe la demande en deux, et un tronçon seul refusé ainsi
  reste une panne à retenter, jamais une route en voiture ; tests.
- [x] 49.7 (PR #979) La montée réelle de chaque col (issue #957). Une fiche de col dit
  combien de fois le Tour est passé, jamais comment on y monte. Critères :
  sur la fiche (`col.html` et page lisible sans script), un bloc par versant
  emprunté — longueur, pente moyenne, km le plus raide, profil km par km
  avec le dessin de côte existant, étapes tracées par ce versant ; tiré des
  seuls tracés, au build, sans réseau ; pied : maximum du dénivelé au carré
  sur la longueur, une redescente de plus de 40 m sépare deux montées ;
  deux montées dont l'une part de la route de l'autre sont le même versant,
  montré par la montée de longueur médiane ; écartés : tronçon douteux ou
  en voiture sur la montée, lieu non atteint, relief inconnu, sommet à plus
  de 60 m de l'altitude imprimée ; quand la route monte encore après le col, le lieu
  transcrit fait foi ; versant nommé par le village du pied, sinon par un
  village de la montée ; un km à plus de 15 % est une erreur du relief, la
  montée est écartée ; la page dit que c'est la route et le
  relief d'aujourd'hui ; valeurs comparées en test à des montées connues.
- [x] 49.8 (PR #979) Communes traversées (issue #957). « Le Tour est-il passé chez
  moi ? » ne connaissait que les lieux imprimés sur les profils : un
  village traversé sans être imprimé était « introuvable ». Critères : la
  route calculée de chaque étape est croisée avec les contours officiels
  des communes de métropole (geo.api.gouv.fr, hors ligne ensuite) ; au
  moins 200 m de route dans la commune ; une étape qui n'y passe que par un
  tronçon incertain est dite « peut-être » ; la page cherche par nom et autour de soi, dit « aucune étape
  tracée n'y passe » avec la commune traversée la plus proche, ne répète
  pas les étapes déjà listées pour le lieu transcrit, et rappelle que la
  route est celle d'aujourd'hui ; index demandé à la première recherche
  seulement ; un test échoue si les tracés changent sans que le fichier
  soit refait.
- [x] 49.9 (PR #979) Classer les cols par leur montée (issue #957). La liste des cols
  n'avait qu'un ordre, le nombre de passages. Critères : colonne « Montée »
  (longueur et pente moyenne du versant qui répond au classement, le plus
  dur par défaut), classement par
  dureté (dénivelé² ÷ longueur), longueur ou pente ; un classement par
  montée ne montre que les cols qui en ont une et la page le dit.
- [x] 49.10 (PR #979) Dénivelé de chaque étape dans l'édition (issue #957). Le relief
  des tracés n'apparaissait qu'une étape à la fois. Critères : colonne
  « Dénivelé (m) » du tableau des étapes (« — » sans tracé, « plus de »
  quand le relief a des trous), somme et étape la plus montagneuse sous le
  tableau, avec le nombre d'étapes comptées.
- [x] 49.11 (PR #995) Dénivelé d'une étape tracée en partie (issue #957). Bologne
  2024 ou Paris 2025, circuit final non tracé, s'affichaient « ≈ 800 m »
  et « ≈ 300 m » comme des étapes entières. Critères : « plus de », arrondi
  vers le bas, quand le circuit n'est pas tracé ou que la route ne va pas
  du premier au dernier lieu du profil ; même mention sous le profil et
  dans son texte de remplacement.
- [x] 49.12 (PR #995) Le relief des éditions, en graphique (issue #957). Critères :
  série « mètres de dénivelé par kilomètre » dans « Le Tour en chiffres »,
  seule mesure comparable quand des étapes manquent ; édition montrée si
  80 % au moins de sa distance est tracée ; km et étapes tracés dans le
  tableau ; la note dit que c'est le relief des routes d'aujourd'hui.
- [x] 49.13 (PR #995) Suite de tests allégée de 66 s de calcul (issue #957) : recherche
  de chaque lieu parmi ses seuls porteurs (38 s), plafond GPX éprouvé sur
  6 000 points au lieu de 20 000 (30 s). Critère : les deux tests échouent
  encore quand on casse le code qu'ils couvrent.
- [x] 49.14 (PR #995) Les étapes les plus montagneuses du Tour (issue #957).
  Critères : dans « Le Tour en chiffres », les vingt étapes tracées au plus
  fort dénivelé, liées à leur étape ; les éditions couvertes sont nommées,
  les autres dites absentes ; écartées, les étapes dont la route s'éloigne
  de plus de 10 % des km imprimés ; « plus de » pour un minimum.
- [x] 49.15 (PR #1001) Le site publié reste loin de la limite de GitHub Pages (issue
  #998). 868 Mo publiés pour 1 Go permis, dont 462 Mo de fiches d'étape.
  Critères : échantillons des fiches écrits en lignes, clés une fois,
  dépliés par `EF.staticApi` sans que les pages le voient ; coordonnées à
  5 décimales dans les fiches, `mapdata` et mini-sites ; format décrit dans
  SCHEMA.md ; la construction dit le poids et avertit au-delà de 750 Mo.
  Mesuré au déploiement du 27/12 : 707 Mo, 29 % sous la limite (670
  estimés sur un échantillon de 16 fiches et 3 mini-sites).
- [x] 49.16 (PR #1007) Revue globale du 27/12 (issue #957). Critères : les liens de
  coureurs des pages à lire d'édition mènent à la fiche (421 sortaient du
  site, 404 vérifié en ligne) et un test refuse toute adresse absolue dans
  `partage/` ; un fichier de tracés illisible arrête le traçage au lieu
  d'être réécrit avec les seules étapes demandées, écriture par renommage ;
  position non finie de BRouter refusée ; réponse vide de geo.api.gouv.fr
  jamais gardée au cache. Mesuré sans défaut : dépendances (0 alerte),
  échappement des pages à lire, traversée de chemin sur les routes de l'Epic.
- [x] 49.17 (PR #1011) Page d'une édition sur téléphone (issue #957). Constat : 2010,
  étape 16, faisait 14 818 px de haut à 390 px, une ligne par cellule.
  Critères : une étape et un lieu tiennent en un bloc serré (2 à 4
  lignes de texte à 390 px), l'unité remplaçant l'intitulé là où la valeur se
  comprend seule ; « placé : oui » n'est plus répété, tout le reste est dit ;
  une valeur absente garde son intitulé, sans unité ; ni débordement ni chevauchement de
  320 à 640 px, aucun nom coupé en texte à 200 % ; rien ne change au-dessus. Mesuré : 10 824 px (−27 %).
- [x] 49.18 Adresses inconnues dites (issue #957). Critères : `col.html?id=`
  inconnu garde son avertissement (le compte de la liste l'écrasait) ;
  `edition.html?etape=` absente de l'édition le dit au lieu de montrer
  l'étape 1 sans un mot ; une année sans Tour (avant 1903, guerres) n'est
  plus dite « pas encore transcrite » ; contrôles e2e sur les trois.
- [x] 49.4 Suites, passées en revue le 27/12/2026. « Passé chez moi » au
  plus près de la route : fait autrement et mieux, par commune (49.8).
  Tracés dans les données ouvertes : **écarté**, la décision du 26/12/2026
  (`pipeline/donneesOuvertes.js`, `NOTICE.md`) exclut tout ce qui dérive des
  itinéraires transcrits, tracés compris ; `communes_traversees.json` rejoint
  la liste des sources exclues. Lien entre fiche reconstituée et itinéraire
  transcrit (#698) : livré par la PR #958.

## Epic 50 — Le site lisible sans JavaScript et trouvable (26/12/2026)

Mandat de Cédric du 26/12/2026 (« si tu as des décisions à prendre, fais-le
sans me demander », jusqu'au 27/12 18 h). Audit d'indexation et audit
d'architecture de la session `claude/adoring-wright-lc8df1` ; trois
sessions travaillent en parallèle sur le dépôt, les sujets sont répartis
dans l'issue #960. Verdict de l'audit sur « l'application doit-elle prendre
un virage » : pas de changement de pile ni de périmètre ; le virage est de
**publier le contenu dans du HTML**, pas seulement dans des JSON que des
scripts dessinent — le site d'histoire n'existait pour personne qui
n'exécute pas ces scripts.

- [x] 50.1 (PR #962) De vraies pages pour les éditions et les cols (issue #961).
  Décision prise par délégation : les adresses `partage/edition-<année>.html`
  et `partage/col-<id>.html` (story 44.8) gardent leur adresse et leurs
  balises OpenGraph mais deviennent des pages complètes ; la redirection
  `meta refresh` disparaît (critère de 44.8 remplacé), sauf pour les
  anciens identifiants de fiches réunies (46.6). Critères (déclarés le
  26/12, avant la PR) :
  - `build:site` écrit pour chaque édition transcrite une page qui porte,
    sans script : résumé, tableau des étapes (date, villes, distance du
    profil, vainqueur, écart du contrôle — jamais masqué, règle 12),
    palmarès, récits à jour avec leur mention, et chaque étape village par
    village (km, type, altitude imprimés) ; un col ou une côte mène à sa
    page ;
  - pour chaque col : comptes de passages et d'arrivées, altitudes
    imprimées, autres noms, récit à jour, tableau des passages et
    arrivées ; chaque ligne mène à l'ancre de l'étape dans la page de son
    édition — test sur les données réelles : aucune ancre morte ;
  - `partage/index.html` liste toutes les éditions et tous les cols ; le
    sitemap le cite ;
  - mêmes fonctions de texte que les pages interactives
    (`frontend/edition.js`, `frontend/col.js`) : pas de second rendu à
    maintenir ;
  - `canonical`, OpenGraph, JSON-LD (`Article`, sujet `SportsEvent` ou
    `Mountain`/`Place`) ; aucune balise `<script>` exécutable, aucune
    redirection ; donnée hostile échappée dans le HTML, les attributs et le
    JSON-LD (règle 1 : `</script>` dans un nom) — tests ;
  - les pages interactives du site statique portent un `<noscript>` vers le
    sommaire ; `edition.html` et `col.html` posent `canonical` et un lien
    visible vers la page complète, sur le site statique seulement ;
  - aucune requête réseau à la construction ; poids et durée de
    construction mesurés et écrits ;
  - Playwright à 1280 et 375 px, JavaScript désactivé : aucun débordement.
  Fait : `pipeline/pagesLisibles.js`, `EF.pageLisible`. Mesures (base de
  démonstration) : 2 354 fichiers dans `partage/`, `dist/` de 24,8 à
  37,3 Mo (+12,4 Mo), construction de 19,4 s à 5,2 s avec 50.2.
  Relecture adverse (un passage, rien de bloquant) — corrigé : dates du
  JSON-LD fausses pour 24 éditions (celles des étapes transcrites, pas de
  l'épreuve) : retirées ; notes de transcription absentes (1 265 étapes) ;
  réserve et licence du « premier au sommet » perdues (colonne affichée
  seulement si une valeur est sourcée, comme `col.html`) ; `edition.html`
  sans `?annee=` se déclarait canonique de la dernière édition ; lien et
  adresse de référence périmés après une erreur de chargement ; anciennes
  adresses des fiches réunies redirigées vers la page complète ;
  description « kilomètres et altitudes imprimés » trop large ; treize
  mutations du câblage survivaient : test sur un site réellement
  construit. Limites écrites : 49 titres identiques entre cols homonymes
  (trois « Col de l'Ange ») que le sommaire ne distingue pas ; pas d'e2e
  automatique de ces pages dans `ci.yml` (vérifié à la main, JavaScript
  désactivé, axe sans violation) ; `pipeline/partage.js` ne sert plus
  qu'aux redirections et au sitemap.
- [x] 50.2 (PR #962) Le build ne relit plus les récits à chaque étape. Mesuré par
  l'audit : `currentNarrative` relisait et analysait
  `pipeline/data/stage_narratives.json` à chaque appel (une fois par étape
  et par édition). Critères : cache par taille et date de modification du
  fichier (`narrativesLues`), `readNarratives` inchangé pour les écritures ;
  test : un fichier modifié est relu ; durée de `build:site` mesurée avant
  et après.
- [x] 50.3 (PR #968) En-têtes des pages racine. Relevé le 26/12 : sur les pages
  publiées, 8 n'ont aucune description (édition, col, passages,
  catalogue, archives, comparateur, fiche, carte globale), aucune n'a
  d'adresse de référence ni de balises OpenGraph ; l'accueil affiche trois
  images cassées (les sous-dossiers de `docs/captures/` pris pour des
  images). Critères (déclarés le 26/12, avant le code) :
  - `build:site` complète l'en-tête de chaque page racine
    (`pipeline/enTetes.js`) : description (celle de la page si elle en a
    une, sinon celle de la table), `canonical` et OpenGraph absolus ;
    jamais deux fois la même balise ; les pages dont le contenu dépend de
    `?id=` (fiche, carte globale, comparateur) n'ont pas de `canonical` ;
  - une description ne porte aucun nombre qui vieillit ; un test refuse
    une page publiée sans description ;
  - l'accueil ne liste que les fichiers image de `docs/captures/` ;
  - test sur un site réellement construit : une description, un titre
    OpenGraph et l'adresse de référence attendue par page ; chaque image
    de l'accueil est servie.
  - le `manifest.json` du site public porte une description du site, pas
    celle de l'application locale.
  Relecture adverse (un passage, rien de bloquant) — corrigé : `canonical`
  et `og:url` fixes sur `edition`, `col`, `passages` et `villes`, dont le
  contenu dépend d'un paramètre (un lien `?q=` partagé aurait été ramené
  à la page nue, et le `canonical` de 50.1 aurait eu une concurrente dans
  le HTML) : retirés ; descriptions inexactes (« chaque étape » alors que
  des étapes manquent, « tracé de chaque étape » aux Archives,
  « dénivelé » absent du catalogue) ; manifeste dit « de l'accueil » alors
  que le texte différait. Limites écrites : les mini-sites `tour-*.html`
  (écrits par `backend/exports.js`) n'ont toujours ni description ni
  OpenGraph ; l'accueil garde sa propre description (l'accroche).
- [x] 50.4 (PR #968) Une recherche de commune a son adresse. `passages.html` lisait
  `?q=` au chargement mais une recherche tapée dans la page ne changeait
  ni l'adresse ni le titre : rien à partager, rien dans l'historique.
  Critères (déclarés le 26/12, avant le code) : une recherche par nom
  écrit `?q=` (`replaceState`, pas une entrée d'historique par recherche)
  et le titre « Le Tour de France à « … » » ; une recherche par position
  remet l'adresse nue — aucune coordonnée dans l'adresse ; tests des deux
  fonctions et du câblage ; vérification au navigateur (recherche,
  rechargement).
  Limite écrite (relecture adverse) : le câblage dans le navigateur
  (`replaceState`, titre) n'est tenu que par une lecture du source et une
  vérification à la main dans Chromium, pas par un test automatique.

- [x] 50.5 (PR #968) Quatre pages publiques entrent dans l'e2e, et la CI n'use plus
  de minutes sur un commit dépassé. Relevé par l'audit d'architecture :
  `departements.html`, `premieres.html`, `toit.html` et `victoires.html`
  sont publiées et liées depuis Explorer, mais aucune n'était ouverte par
  `npm run e2e` (erreurs JS, débordement, axe, texte à 200 %). `ci.yml`
  n'avait pas de `concurrency` : chaque push d'une PR gardait le run du
  commit précédent, alors que trois sessions poussent en parallèle (#960).
  Critères : les quatre pages dans la liste et la table `READY` de
  `scripts/e2e-smoke.js`, e2e vert à 1440 et 375 px ; `concurrency` par
  PR avec annulation, jamais sur `main` ; `test/docChiffres.test.js`
  compte toujours les mêmes checks requis.

- [x] 50.6 (PR #968) Cols homonymes distingués. Limite écrite de 50.1 : 49 titres
  de page identiques entre fiches de même nom (trois « Col de l'Ange »),
  que le sommaire ne distinguait pas. Critères : une fiche dont le nom
  est porté par une autre dit ses années dans son titre (« Col de l'Ange
  (1955–1970) ») ; chaque ligne du sommaire dit les années des venues ;
  un nom unique garde son titre ; test sur les données réelles : au plus
  5 titres encore identiques (homonymes venus les mêmes années).

- [x] 50.7 (PR #991) Les pages à lire ont leur e2e, JavaScript désactivé. Limite
  écrite de 50.1 : ces pages n'existent que sur le site construit, que
  `npm run e2e` (serveur local) n'ouvre jamais. Critères :
  `npm run e2e:lisible` construit le site dans un dossier temporaire, le
  sert, et ouvre sans script, à 1440 et 375 px, la plus ancienne et la
  plus récente édition, le col le plus visité, le sommaire et une page
  interactive (bandeau `noscript`) ; échec si le contenu attendu n'est pas
  dans la page, si une ressource locale échoue, si la page déborde, si
  un lien interne mène à une page ou à une ancre absente, si un lien
  attendu manque (édition → lieu, sommaire → lieux, lieu → étape), ou si axe
  (WCAG 2.2 A/AA) relève une violation ; étape ajoutée au job `e2e` de
  `ci.yml`, donc lue par `npm run porte` ; aucune requête externe.

- [x] 50.8 (PR #991) « Le Tour de France à <commune> » : une page par lieu. La
  question que pose l'accueil (« Le Tour est-il passé chez vous ? »)
  n'avait de réponse que par un script lisant un index de 1,2 Mo ; aucune
  adresse ne répondait pour une commune. Décision prise par délégation :
  une page par ville ou lieu-dit relevé **au moins deux fois** (un seul
  passage tient en une ligne de la page de son édition ; les cols et les
  côtes ont déjà leur page). Critères (déclarés le 26/12, avant le code) :
  - `partage/lieu-<id>.html` (identifiants de `communes()`, ceux des
    textes de commune) : compte et années bornés aux éditions transcrites,
    réserve « ce n'est pas la liste de tous les passages du Tour », chaque
    passage lié à l'ancre de son étape, km imprimé ou « ≈ », texte de
    commune à jour repris avec sa mention, lien vers la recherche ;
  - `partage/lieux.html` : sommaire par initiale, homonymes distingués par
    leur position ; lié depuis `partage/index.html`, cité au sitemap et
    dans `llms.txt` ;
  - dans la page d'une édition, un lieu qui a sa page y mène ;
  - données réelles : identifiants uniques, aucune ancre ni lien mort ;
    donnée hostile échappée ; `npm run e2e:lisible` ouvre le sommaire et
    un lieu ; poids et durée mesurés et écrits.
  Relecture adverse (27/12), corrigé avant la PR : une ville relevée en
  plusieurs points de même nom à moins de 8 km n'a qu'une page (Bordeaux
  en avait quatre, aux comptes partiels ; les écarts réels entre points
  d'une même ville vont jusqu'à 7,1 km, le premier vrai homonyme est à
  14,7 km) ; seuil et compte par **étape**, pas par point (un circuit en
  donnait deux) ; « au Mans », « aux Sables-d'Olonne », et « Le Tour de
  France : <nom> » pour un lieu-dit ou un libellé annoté ; homonymes
  éloignés distingués par leur position, dans le titre et par des liens ;
  texte de commune repris seulement si la page ne réunit qu'un point (ses
  faits ne portent que sur lui). Mesuré par le relecteur, avant → après
  (avant regroupement) : build 5,2 → 5,4 s ; `dist` 34,0 → 57,2 Mo
  (gzip 7,7 → 9,2 Mo) ; 2 875 → 7 396 fichiers ; sitemap 2 279 → 6 800
  adresses ; 136 804 liens et ancres depuis `partage/`, aucun mort.
  Limites : le catalogue complet publié n'a pas été mesuré ; 87 des 2 167
  communes éligibles à un texte ont une page réunie, qui ne l'affichera
  pas (Bordeaux en tête : calculer leurs faits sur le groupe avant toute
  génération payante) ; l'adresse d'une page réunie suit le point le plus
  relevé et peut changer quand une édition s'ajoute ; trois passages à
  plus de 8 km de leur ville (Lyon 1954/17, Chamonix 1966/19, Les Rousses
  2010/7) n'y figurent pas.
  Revue de 8 personas (27/12), corrigé avant publication : une page par
  lieu quelle que soit la graphie (accents, article, traits d'union, nom
  étranger, « (1er passage) », ville ou lieu-dit) — Bourg-d'Oisans et
  l'Alpe d'Huez en avaient trois chacun ; 139 couples de variantes entre
  villes et 42 entre ville et lieu-dit relus, tous le même lieu — autres
  graphies citées ; accueils comme ville-étape depuis 1903, avec le lien
  vers `villes.html`, sur 564 pages (Pau : 1930, quand ses passages
  relevés commencent en 1952) ; sommaire découpé par initiale (une seule
  page faisait 215 écrans de téléphone). 4535 pages de lieu au total.
  Troisième relecture (27/12) : années et comptes des accueils limités au
  Tour masculin (32 pages mêlaient les deux Tours : Genève « de 1913 à
  2026 ») ; les noms d'une même ville-étape réunis (Luchon et
  Bagnères-de-Luchon, Brive et Brive-la-Gaillarde, Digne, Châlons,
  Pontoise), et deux alias écrits (Champs-Élysées, Antibes) ; accueils
  aussi sur les stations relevées comme lieux-dits (Hautacam).

- [x] 50.9 (PR #991) Les mini-sites `tour-*.html` ont leurs en-têtes. Limite écrite
  de 50.3 : au sitemap, mais sans description ni aperçu de partage.
  Critères : description (nom du tour, nombre d'étapes générées), adresse
  de référence et OpenGraph sur le site construit, une seule fois ;
  l'export hors ligne reste sans adresse publique ; nom hostile échappé.

- [x] 50.10 (PR #991) De la recherche à la page de la commune. Revue des personas :
  les résultats de `passages.html` ne mènent à aucune page de lieu.
  Critères : sur le site construit, le nom d'un lieu qui a sa page y
  mène ; en local, rien ne change ; aucun lien mort ; le champ porte la
  requête `?q=` dès l'ouverture, avant le chargement de l'index.

- [x] 50.11 (PR #991) « Galibier 1952 » trouve l'étape. Revue des personas : un nom
  suivi d'une année ne rend rien dans la recherche générale. Critères :
  l'année isolée de la requête ; les étapes de cette édition dont le
  libellé contient le nom, et le lieu ou le col avec son année ; une
  année seule garde son comportement ; aucun faux résultat si le nom est
  absent. Lieux et villes ne portent pas leurs années dans l'index : sans
  étape trouvée, leur fiche sort, dite « toutes années ».

- [x] 50.12 (PR #991) Les « premières » se lisent sur leur étape. Revue des
  personas : le lien n'existe que de `premieres.html` vers l'étape.
  Critères : chaque première rattachée à une étape transcrite apparaît
  sur cette étape dans la page à lire, avec sa source ; aucune étape
  citée à tort.

- [x] 50.13 (PR #994) Les cartes ont un nom (issue #990). Revue des personas : sept
  cartes Leaflet sur neuf n'ont ni rôle ni nom accessible. Critères :
  `role="region"` et `aria-label` sur chaque conteneur de `L.map()`, pages
  et mini-sites ; un test échoue si une carte ajoutée n'en a pas.

- [x] 50.14 (PR #994) Le README dit les deux usages (issue #993). Revue globale du
  27/12 : l'introduction ne citait pas le site public. Critères : lien du
  site en tête, usage local décrit à part, aucun chiffre qui se périme.

- [x] 50.15 (PR #1000) La page d'une commune dit aussi les étapes de la route calculée (issue #997).
  Les stories 49.3 et 49.8 donnent les communes traversées par les étapes
  tracées ; « Chez moi » les montre, pas la page à lire. Critères : étapes
  que le tableau ne donne pas déjà, tronçons incertains à part, dites comme
  une reconstitution ; aucune commune homonyme ; aucun bloc sans étape.
  Relecture (27/12) : la première version niait que le profil imprime la
  commune ; faux pour 521 couples page-étape, dont le point n'est pas
  placé. Ces étapes sont maintenant dites imprimées sur le profil.
- [x] 50.16 (PR #1006) Choisir une étape dans la liste d'une édition se voit (issue
  #1002). Le détail change environ 2 300 px sous la liste. Critères : un
  lien « Voir l'étape N » à côté de la liste, au nom de l'étape choisie, y
  mène et y place le focus ; pas de défilement automatique ; atteignable au
  clavier ; rien ne déborde à 390 px.
- [x] 50.17 (PR #1009) Aucun lien interne mort sur le site construit (issue #1008). 421
  liens de coureurs étaient morts en ligne sans qu'un test le voie.
  Critères : la suite échoue sur un fichier absent, une ancre absente ou une
  adresse hors du site ; redirections et sitemap compris ; plus
  de 130 000 liens vus ; le contrôle est
  lui-même testé sur chaque sorte de lien mort.
- [x] 50.18 (PR #1012) Sur téléphone, le premier au sommet se voit (issue #1010). 71
  passages de 15 cols donnent le coureur passé en tête, dans la dernière
  colonne, coupée à 390 px. Critères : la colonne suit l'étape et tient à
  l'écran à 375 px, sur la fiche du col et la page à lire ; les deux
  boutons de la page 404 ne se touchent plus.

**Tranché par Cédric le 28/12/2026** :
- le périmètre local (éditeur, import de traces, Strava) reste tel quel, ni
  gelé, ni extrait ;
- les fiches d'étape publiées (`data/stage-N.json`, tracé et relief) restent
  dans le seul cache de GitHub Actions (audit d'architecture, A2) : s'il se
  perd, on accepte de les régénérer (plusieurs heures). Ni versionnées, ni
  publiées en artefact. Les tracés par édition de l'Epic 49 sont, eux, dans
  le dépôt (`pipeline/data/traces/`).

## Epic 51 — Retours de la revue des personas du 27/12/2026

- [x] 51.1 Un seul écart par étape, celui du tracé affiché (issue #1015, HIGH).
  Critères : le tableau, la légende et la page à lire donnent le même chiffre,
  ou deux colonnes nommées ; test sur 1979/17.
- [x] 51.2 Un premier tronçon incohérent est dit (issue #1016, HIGH). Critères :
  pointillé et légende quand il contredit le km imprimé ; test sur 1977/17.
- [x] 51.3 Le tracé dit où il s'arrête avant un circuit (issue #1017, HIGH).
  Critères : légende et carnet ; test sur 2014/3.
- [ ] 51.4 Retours moyens et mineurs (issue #1018), par lots. Lot 5 (28/12) :
  « Prologue » aussi au tableau de contrôle, sous la carte et pour une étape
  demandée absente ; la pastille des archives dit « points de passage tous
  sourcés ». CA : test/lot5G13.test.js. Le reste de l'issue était déjà livré
  (#1022 à #1029, #1021).
- [x] 51.5 Relief d'une reconstitution hors tolérance (issue #182, point 3, part
  faisable) : entre 5 et 20 % d'écart, la fiche dit que côtes et dénivelé sont
  ceux du tracé. CA : test/lot5G13.test.js. Le tracé lui-même reste inchangé
  (profil de routage par étape, #243, à trancher).

51.1 à 51.3 livrées ensemble. Un seul écart publié par étape (page, pages à
lire, index, données, MCP) : celui du tracé, sans le tronçon qui part du km 0
(relecture adverse : le compter faisait passer 109 étapes hors tolérance à
tort), et aucun sous 50 % de l'étape. 9 départs incohérents (15 km et 40 %)
passent en pointillé. Dans la tolérance : 1 201 sur 1 610.

## Lot quotidien du 27/12/2026 (quota par taille, AGENTS.md règle 15)

- [x] #1030, #1031, #1033 (XS) — outillage. CA : « distance » ne se tait que si
  la note cite Wikipédia et sa distance en km ; « circuit » seul n'est pas un
  motif ; un run annulé n'annonce pas main en échec. Tests vus rouges.
- [x] #1026 à #1029, #1032 (XS) — pages et carnet. CA : « Prologue » pour
  l'étape 0 ; numéros manquants dits ; « partielle » expliquée ; règle du
  départ douteux décrite avec `etats` ; carnet : sommet à 150 m au moins
  au-dessus du tracé dit. Tests vus rouges.
- [x] #1022, #1024, #1025 (S) — CA : pas de « Chargement… » sans script ; un
  départ incohérent n'est pas une traversée sûre ; dénivelé et « Écart » sur
  les pages à lire. #1023 reclassée M (aucune donnée de type d'étape).
- [x] #700, #1021 (M) — côtes impossibles ; reconstitutions très écartées.
- [x] #344 (L) — audit applicatif complet.

## Release 2.0.0 (28/12/2026)

- [x] #1038 (M) — version en pied de page, 3 points au clic. CA : la version du
  paquet a son entrée de changelog avec 3 points (testé) ; bouton sur les deux
  sites ; processus de release et maintenance mensuelle écrits dans AGENTS.md.

## Cinq lots du 28/12/2026 (demande de Cédric)

CA communs : un test par issue qui échoue sans son correctif ; porte verte ;
relecture adverse avant fusion pour tout code.

- [x] #344 (L) — audit applicatif : docs/AUDIT_APPLICATIF_28_12.md, issues #1040 à #1053.
- [x] #1040, #1041, #1043 (S) — km par km recalculés, notes et contrôles publics filtrés.
- [x] #1045 (S), #1047, #1048 (XS) — lieux réunis, arrivées comptées, recherche sans apostrophe.
- [x] #1044, #1049, #1050, #1053 (XS) — année absente, Échap, ville inconnue, page 404.
- [x] #1046 (S), #1023 (M) — noms et types d'étape en français.

## Veille et positionnement du 28/12/2026 (issues #14, #345, #347)

- [x] #14 (S) — CA : chaque fait sur un concurrent porte une URL, la date et son
  niveau de preuve ; les affirmations du projet devenues fausses sont corrigées.
  `docs/ETUDE-CONCURRENTIELLE.md`, `docs/BRIEF.md`.
- [x] #345 (S) — CA : rando, ski et reconstitutions hors Tour, mêmes règles de
  preuve ; idées proposées, rien d'implémenté.
- [x] #347 (S) — CA : proposition à jour (site public, concurrents vérifiés),
  décisions nommées, rien de publié ni changé sur le site. `docs/MARKETING.md`.

- [x] Workflow « Tag et version » (#1055, #1056) (demande de Cédric du 28/12). CA : après une
  CI verte sur main, tag vX.Y.Z et version GitHub créés une seule fois, avec
  les 3 points ; version 2.1.0.

## Epic 52 — Agentique, PWA et mise à jour (demande de Cédric du 28/12/2026)

Audit : `docs/AUDIT_AGENTIQUE_PWA_28_12.md`.

- [x] 52.1 « Interroger le Tour » (M, #1062). CA : boucle d'outils bornée dans la
  passerelle (tours, budget, erreurs d'outil rendues au modèle) ; réponse
  refusée si aucun outil n'a été lu ou si un nombre n'en vient pas ;
  commande et route locale sous Garde ; tests avec le double, puis un appel
  réel par workflow manuel.
- [x] 52.2 PWA (S, #1063). CA : service worker enregistré sur le site publié ; page
  « hors ligne » quand le réseau manque, rien mis en cache ;
  `id` au manifeste ; bouton d'installation, indication sur iPhone ; vérifié
  dans Chromium.
- [x] 52.3 Nouvelle version signalée (S, #1063). CA : `version.json` change quand le
  contenu publié change ; bandeau avec « Recharger » et « Plus tard », jamais
  de rechargement automatique ; vérifié dans Chromium.
- [x] 52.4 Skill `release` (XS, #1064). CA : la procédure de la règle 15 en un skill,
  intégrations Gemini regénérées.

Vérifié le 28/12/2026 : appel réel par le workflow manuel (question sur
Bressuire, réponse identique aux données de l'outil, 0,04 $) ; dans Chromium
(375 px), sur le serveur local et le site construit : service worker actif,
aucune erreur d'installabilité, page « hors ligne », bandeau puis
rechargement, bouton d'installation (événement simulé). Non vérifié : une
vraie installation sur téléphone.

Relecture adverse du 28/12/2026 : cinq trouvailles, toutes corrigées avec un
test (ordre garde/appel redevenu contrôlé, années de la liste des éditions et
de la question exclues, résultat tronqué, iPad, exception `invite.prompt`
resserrée). Reste connu : le vérificateur contrôle la présence des nombres,
pas leur association ; fermer la page n'interrompt pas la boucle, bornée par
son plafond.

## Ménage des branches (demande de Cédric du 28/12/2026)

- [ ] #1058 (S, suppression des branches refusée, HTTP 403) — CA : les 184 lectures de profils des 27 branches `lectures/`
  sont sur main (`lectures/`, identiques à l'octet) ; récits des branches
  `recits/` vérifiés présents sur main ou retirés volontairement (#941, #929) ;
  `claude/donnees-ouvertes-775` non fusionnée (remplacée par #956) ; version
  2.1.1. Branches supprimées après la fusion.

## Routine curation du 28/12/2026 (cinq fois le quota)

- [x] Reprises de curation 1953-1994 : points placés ou motivés (#987, #569,
  #561, #860, #876, #870, #831), #756, #663, #1035, causes d'écart (#761).
  CA : chaque point sans position a son motif ; étapes retouchées retracées,
  remesurées à vélo sans repli voiture ; audit Mireille sans écart bloquant.

## Revue de fin de routine du 28/12/2026

- [x] La construction du site ne modifie plus la base (test
  `buildSiteBaseIntacte`) ; texte du changelog 2.1.1 et story #1058 remis en
  accord avec l'état du dépôt ; version 2.1.2.


## Lot B du 28/12 (curation : #1068, #1067, #989)

Sans image de profil pour les étapes dont le fichier source a répondu 403 le
28/12/2026 : rien n'y est relu, aucun km ni nom n'est changé.

- [x] B.1 (S) Six tronçons droits de plus de 3 km (#1068). CA : chacun
  corrigé sur une source, ou sa note dit d'où vient la ligne droite avec la
  mesure à vélo du tronçon routé ; étapes retouchées retracées et remesurées.
- [x] B.2 (S) Ancre « Serre Chevalier » de `stage_towns.json` (#1068). CA :
  altitude mesurée, ancre corrigée par `stage_towns_overrides.json`, notes qui
  citaient ses distances reprises ; arrivée de 1986/17 vérifiée.
- [x] B.3 (S) Côte de Fieux, 1980/11 (#1067). CA : plus de cul-de-sac, ou le
  motif écrit ; carrefour D 232 cherché à la BD TOPO ; étape remesurée.
- [x] B.4 (M) Causes des étapes hors tolérance (#1067). CA : pour 1954/5,
  1956/15, 1979/2, /7, /24, 1980/1a, /4, /6, /20, /21, note avec les tronçons
  mesurés à vélo et en voiture et la cause, ou « non établie ».
- [x] B.5 (XS) 1953/16, 1980/3, Grenoble d'avant 1967, vélodrome de 1954
  (#989, #1067). CA : récit de 1953/16 non affiché (vérifié) ; écart de 1980/3
  écrit ; ancre de Grenoble d'avant 1967 à l'hôtel de Lesdiguières ;
  vélodrome sourcé ou laissé non situé.

  Fait : 1991/11 corrigée (Petit-Guélen placé), cinq autres tronçons expliqués
  par une côte non routée ; ancre recalée et arrivée de 1986/17 au col du
  Granon ; 1980/11 sans cul-de-sac. Reste : les causes non établies citées
  dans les notes, et 1979/9 (inchangée).

## Lot A du 28/12 — correctifs de code issus des relectures (#1067, #1070, #1018, #989)

Critères d'acceptation : chaque correctif a un test vu rouge sans lui.

- [x] A1 (XS) `etapes.csv` nomme les villes comme `villes-etapes.csv` (« Genève »).
- [x] A2 (S) Enregistrer depuis l'éditeur une étape importée ne réécrit ni son nom
  ni son type par leur traduction.
- [x] A3 (S) Carnet : un sommet que le tracé n'atteint pas n'est plus donné en montée
  finale ; l'altitude imprimée reste dite, comme non atteinte.
- [x] A4 (XS) Carnet : « tracé incertain » dit sur combien de km quand ce n'est pas
  tout le tronçon.
- [x] A5 (S) Fiche locale d'une étape importée : points nommés en français ; les
  libellés en base, qui servent au géocodage, ne changent pas.
- [x] A6 (XS) Détails de confiance : les notes de travail sont repliées et nommées.
- [x] A7 (XS) Contrôles : plus de « voir la note de curation », y compris stocké.
- [x] A8 (S) Pages `partage/` : version et ses 3 points, sans script.
- [x] A9 (XS) Relief : jamais « étape 0 » pour un prologue.
- [x] A10 (XS) Tracé transcrit à plus de 20 % de la distance officielle : « Tracé peu
  fiable ».
- [x] A11 (XS) Bouton de version : `aria-controls` vers le bloc ouvert.
- [x] A12 (XS) Correction des tunnels : mêmes segments approximés qu'à la génération.

Vérifiés déjà corrigés avant ce lot : départ douteux dans les communes traversées
(#1037), « circuit » dans l'audit de curation et « Wikipédia » (#1030, #1034).

Non fait : `npm audit` (4 modérées, outils de développement) — `npm audit fix` en
laisse 4 ; `typed-rest-client` fige `qs` 6.15.1 et `minimatch` demanderait de
revenir à une ancienne version majeure de Stryker.

Vérifié : les tests de A1 à A12 sont rouges sans les correctifs ; Playwright
avant/après en 1440 et 375 px (A2, A5, A6, A8, A11). Non vérifié dans un
navigateur : carnet d'une étape transcrite et fiche sans reconstitution (A3, A4,
A9, A10, couverts par les tests seuls). Relecture adverse : à passer avant « done ».

## Version 2.3 — calendrier des sorties et communes d'une trace (#228, #587)

Vérifié avant de déclarer : le calendrier en carte de chaleur existe déjà
(#228 phase 3, PR #238 : 52 dernières semaines, intensité par distance, détail
au survol seulement). Une étape importée n'a aucun point de passage ; seul
`city_hint` garde la commune de départ (géocodée à l'import).

- [x] 2.3-A (#228) Calendrier des sorties lisible. Critères : on choisit les
  12 derniers mois ou une année ayant des sorties ; l'intensité est relative à
  la période affichée ; une phrase dit le nombre de jours avec sortie, la
  distance et la plus longue journée ; les jours sont listés en texte, sans
  survol ; à 375 px les cases gardent leur taille (le calendrier défile, pas la
  page) ; rien de nouveau dans les exports ni la démo ; aucune dépendance.
- [x] 2.3-B (#587) Communes de départ et d'arrivée d'une trace. Critères : dans
  l'éditeur, pour une trace importée seulement, un bouton (rien sans clic) et
  la mention de ce qu'il envoie ; chaque proposition s'accepte séparément, rien
  n'est écrit sinon, le nom de l'étape n'est pas touché ; accepter garde le
  tracé et l'état « done » ; une extrémité dans une zone de confidentialité
  n'est ni envoyée au géocodeur ni proposée, et une commune acceptée puis
  masquée par une zone sort des exports ; la mention sous le bouton dit qu'un
  récit personnel envoie à Claude les communes acceptées. À l'import et pour les
  communes traversées d'une trace, aucun point en zone (ou réglage illisible) ne
  part : commune de départ, nommage des côtes, altimétrie.

2.3-A et 2.3-B sont écrites : critères vérifiés par `test/extremitesTrace.test.js`,
`test/tracesDashboard.test.js`, `test/editor.test.js` (vus rouges avant le code)
et par Playwright avant/après en 1440 et 375 px (géocodeur simulé, hors ligne ;
aucun appel réel à l'IGN ni à OpenStreetMap). Cochées après la relecture
adverse. Envois à l'import masqués aussi (`test/importZones.test.js`, vu rouge
avant le code) ; une côte au sommet masqué s'appelle « Côte du km N ».

Relecture adverse : six points corrigés (`test/relectureZones.test.js`, vu rouge)
— communes traversées gardées quand rien ne part ; récit personnel filtré par
les zones ; remplacement d'une trace sur demande explicite seulement, refusé si
un point de passage est en zone ; import refusé sans étape laissée ; calendrier
des dates futures ; textes.

## Version 2.3, petites tâches

- [x] 23g.1 (S, #188) 2002/20 générée réellement. CA : base jetable, import neuf
  (règle 26), BRouter public sans repli voiture ; distance comparée aux 144 km et
  consignée ici.
  Fait le 28/12/2026 : **151,2 km pour 144 km officiels (+5,0 %)**, 55 tronçons dont 10 distincts
  tous routés par BRouter `fastbike`, aucun par OSRM. Chaque tour du circuit
  mesure 7,32 km contre environ 6,5 km : l'excès vient du circuit, et le contrôle
  « aller-retour » le signale à chaque tour (cause exacte non établie). La
  vérification de l'étape reste en échec (seuil ±5 % dépassé de peu), dans la
  tolérance de ±10 % de l'issue. Restent deux tronçons espacés (Lissy → Jossigny,
  Champs-sur-Marne → Concorde) et la mention « non remesurée » de
  `historic_routes.json` (2002/20), non modifiée ici.
- [x] 23g.2 (S, = 41.3e) Budget de taille du premier écran. CA : un test sur le
  site construit échoue si la page d'accueil et les fichiers qu'elle charge
  dépassent le poids mesuré le 28/12/2026 augmenté d'une marge ; vu rouge.
  Fait : `test/staticSiteSocle.test.js` ; 144 073 octets non compressés
  (index.html, style.css, scripts, manifeste, icône), budget 158 000. Vu rouge
  avec un budget nul. Mesure faite sur le jeu d'essai : la frise de l'accueil du
  site réel est plus lourde et n'est pas mesurée ; les données lues après
  l'affichage non plus.
- [x] 23g.3 (XS, #1067) Rattachements de 1991/13 et 1994/7. CA : corrigés sur une
  source, ou motif écrit ici.
  Non corrigés (motif) : les deux rattachements sont dans
  `stage_itineraries.json`, hors du périmètre de ce lot. 1991/13 : Val-Louron
  reste rattaché à Génos **à dessein** (placer le hameau crée un aller-retour de
  1,2 km, note de l'étape). 1994/7 : « Futuroscope » est rattaché au centre de
  Chasseneuil-du-Poitou, à environ 2,3 km de la position vérifiée de
  `stage_towns.json` (géocodage + Nominatim) ; à reprendre en curation, avec
  retraçage et mesure de l'étape.
  1994/7 repris le 29/12/2026 (story 43.13) ; 1991/13 reste inchangé à dessein.
- [x] 23g.4 (XS) `npm audit` sans vulnérabilité ; `npm test` et lint verts.
  Fait : `overrides` de `qs` (sous `typed-rest-client`) et de `minimatch` (sous
  Stryker, qui fige `~10.2`), `minimatch` d'eslint remonté dans le verrou : 0
  vulnérabilité. Stryker essayé sur un fichier avec `minimatch` 11 : lecture du
  projet et passe initiale réussies.

## Préparer le site à être montré (#347, demande de Cédric du 29/12/2026)

- [x] #1086 (S) — image de partage et captures mobiles. CA : `og:image` de toutes
  les pages construites (hors `404.html`) pointe sur un PNG de 1200 × 630, taille et texte de
  remplacement annoncés (testé) ; l'image ne montre aucun lieu traversé ni tracé
  transcrit du Dico du Tour ; quatre captures du site public à 390 px dans
  `docs/captures/site-mobile/`. Image acceptée par Cédric le 29/12/2026 (PR #1087).

## Refactorisation mensuelle du 29/12/2026

- [x] 27.5 (XS, #1088) Une seule validation des réglages Strava et Suunto. CA : la
  fonction dupliquée de `backend/strava.js` et `backend/suunto.js` vit dans
  `backend/apiHelpers.js` sous un nom distinct d'`optionalString` ; mêmes
  refus, mêmes messages, `''` reste lu comme absent, 500 caractères au plus ;
  tests Strava et Suunto verts avant (46/46) et après.

## Page d'étape allégée (demande de Cédric du 29/12/2026)

- [x] 49.20 (S, #1098) Limites du tracé repliées, mention d'IA courte. CA : sous la
  carte d'une étape (page d'édition et fiche), l'écart au km imprimé, « Ce n'est
  pas le tracé officiel de l'époque » et les bouts non tracés restent visibles
  (règle 12), le reste (tronçons incertains, lieux non placés) est replié sous « Limites
  de ce tracé » ; tous les récits portent « Rédigé avec de l'IA », la méthode et ses
  limites restant dans le glossaire (« Méthode des récits »).

## Epic 53 — Trois passages du 29/12/2026 (demande de Cédric)

### Passage 1 — reliquats du backlog

- [x] 41.3d (S, #1090) Une sonde de source publique qui échoue ouvre une issue. CA :
  une seule issue par sonde, reconnue à son titre **et** à son auteur ; fermée au
  retour au vert ; un lancement annulé ne conclut rien ; seul le job qui signale
  peut écrire une issue (testé sans réseau).
- [x] 53.1 (S, #1091) Réglages numériques faux sans danger. CA :
  `ETAPEFORGE_BACKUP_KEEP=-1` n'efface plus rien (vu rouge) ; délais Strava et
  Suunto, durée du cache : le défaut, avec un avertissement.
- [x] 53.2 (XS, #1092) Pare-feu du guide Synology, page des variables, sonde de
  `geo.api.gouv.fr`. CA : deux tests comparent les guides au code.
- [x] 53.3 (XS, #1084) Audit de curation : tous les « sans lui … vers X % » d'une
  note sont lus, le plus grand compte ; tiret demi-cadratin, « environ » et point entre parenthèses
  reconnus. CA : même bilan qu'avant sur les données réelles.

### Passage 2 — audit du site et de l'application au navigateur

32 pages du site construit et 18 écrans de l'application locale, ordinateur et
téléphone, avec contrôle d'accessibilité.

- [x] 53.4 (M, #1094) Une étape finie à un col est une arrivée. CA : Puy de Dôme,
  14 arrivées sur 14 ; fiche, listes, recherche, pages à lire et réponses de
  l'outil disent la même chose ; faits des récits inchangés.
- [x] 53.5 (S, #1095) Département des villes-étapes tiré des contours du dépôt
  quand la donnée manque. CA : 114 villes complétées, aucune contradiction avec
  les départements déjà connus, aucune ville étrangère complétée.
- [x] 53.6 (S, #1096) Écarts en % toujours signés, avec le signe moins ; ordre des
  titres de « Chez moi » et en-tête vide de « Mes traces ». CA : axe sans
  violation sur ces deux pages.
- [x] 53.7 (S, #1097) Échec de génération : service et cause nommés, « Réessayer »
  et « Modifier l'étape » ; une trace importée se réimporte. CA : testé, vu au
  navigateur.
- [x] Les notes de transcription montrent aux visiteurs des renvois internes
  (« règle 25 ») sur 71 pages d'édition — décidé par Cédric le 29/12 : repliées, sans
  « règle N » (story 53.20).

### Passage 3 — revue globale du dépôt

Cinq revues (sécurité, serveur, interface, site public, docs et CI), chaque
défaut reproduit avant d'être corrigé.

- [x] 53.8 (M, #1101) Mode public : adresse et mot de passe bornés, petits corps
  avant connexion, remplacement d'une trace réservé aux administrateurs. CA :
  tests rouges sans le correctif ; la liste du guide est comparée au code.
- [x] 53.9 (S, #1102) Pas de restauration de sauvegarde pendant un calcul. CA :
  409, puis restauration juste une fois le calcul fini.
- [x] 53.10 (M, #1103) GPX, TCX et KML suivent la même route. CA : 2018, étape 17,
  63,7 km dans les trois ; zones masquées toujours coupées ; un point hors
  tracé est daté au plus près.
- [x] 53.11 (S, #1104) Demi-étapes dans la série de jours de montagne. CA : 4, 5a,
  5b, 6 donnent 3 jours à l'étape 6.
- [x] 53.12 (M, #1105) Éditeur : champs vidés enregistrés, un seul départ et une
  seule arrivée, focus gardé au clavier.
- [x] 53.13 (S, #1106) Mes traces : bilan par fichier, fichier coupé refusé, motifs
  en français, une seule durée.
- [x] 53.14 (S, #1107) Carte d'un tour et comparateur : alerte des contrôles,
  adresse partageable.
- [x] 53.15 (XS, #1108) Diagnostic : réimport au clavier, fichier choisi nommé.
- [x] 53.16 (M, #1109) Fiches de col : phrases justes, altitude la plus récente
  (Galibier : 2642 m), homonymes distingués.
- [x] 53.17 (S, #1110) Recherches : accents et article facultatifs, prologue,
  années sans Tour.
- [x] 53.18 (XS, #1111) Distance inconnue dite « — », faux-plat borné à l'étape.
- [x] 53.19 (S, #1112) Le site publié n'est jamais plus ancien que `main` ; droits
  et délais de la CI ; guides à jour ; essai 39.6 supprimé.

### Suite — décision de Cédric du 29/12

- [x] 53.20 (S, #1115) Notes de transcription repliées, sans renvoi interne
  (« règle 25 », « issue #801 », `circuit_km`). CA : sur les données réelles, aucun
  renvoi interne affiché, aucune mesure perdue, parenthèses équilibrées ; note
  repliée sur la page lisible, lisible sans script et imprimée ; données curées
  inchangées.

## Backlog autonome du 29/12 (issue #1114, suite de l'Epic 53)

Lot : 3 S et 6 XS. Chaque constat est reproduit avant d'être corrigé ; un
constat faux est noté tel quel, sans changement.

- [x] 53.21 (S, #1116) Notes de vérification de la fiche d'étape : sur les
  données réelles (`historic_routes.json`), aucun renvoi interne affiché
  (« CLAUDE.md règle », « issue # », « PR # »), aucune mesure perdue ; donnée
  curée inchangée.
- [x] 53.22 (S) Site construit, trace masquée : ni le liseré ni les segments
  de pente de la carte d'étape ne relient les deux côtés de la zone.
  La vue 3D ne dessine ni mur, ni sol, ni crête à travers un trou.
  Zones illisibles (aucune coordonnée) : pas de carte, le reste de la fiche
  fonctionne, liens d'export compris.
- [x] 53.23 (S) Traces importées : une trace aux altitudes simulées n'est plus
  dite « étape reconstituée » ; les nouveaux imports ne reçoivent le drapeau
  « données synthétiques » que si leurs altitudes le sont (#1106). Les
  anciennes traces gardent le drapeau, sans réécriture : le simulateur a changé
  depuis leur import (#237, #239), et le recalculer ferait passer des altitudes
  inventées pour réelles.
- [x] 53.24 (XS) Écart nul écrit d'une seule façon, « 0 % ».
- [x] 53.25 (XS) Un seul pli d'accents (`EF.plier`) pour `col.js`, `cols.js`,
  `villes.js`, `recherche.js`, « Œ » et « æ » compris.
- [x] 53.26 (XS) `EFTrace.legendeTexte`, appelée seulement par des tests,
  retirée.
- [x] 53.27 (XS, #1018) `data/SCHEMA.md` : l'état « douteux » dit l'exception du
  départ. Constat réfuté : `pipeline/siteDocs.js`, qui génère ce fichier, la
  dit depuis #1036 (« jamais posé sur le tronçon parti du km 0 […] ») ; rien
  changé.
- [x] 53.28 (XS) Transcription partielle sans longueur arrêtée à un col ou une
  côte : pas comptée comme arrivée.
- [x] 53.29 (XS) `compare.html` et `tour.html` : un identifiant inconnu ne reste
  pas dans l'adresse.

## Epic 54 — Étude du backlog et revue des personas (demande de Cédric du 29/12/2026)

Six études en parallèle : issues produit, curation 1951-1969, curation 1970-2026,
documents et stories, personas, parcours joués au navigateur. 32 issues créées,
onze fermées (livrées ou reprises ailleurs), les autres remises à l'état réel.

- [x] 54.1 (S) Personas. CA : chaque affirmation de `docs/PERSONAS.md` revérifiée
  contre la 2.4.1 ; cinq personnes ajoutées (Ange, Monique, Lucas, Hélène,
  Nadia) ; `revue-personas` passe de 37 à 47 lecteurs, chacun des dix nouveaux
  justifié par un défaut ou un risque réel ; fichiers Copilot et Gemini régénérés.
- [x] 54.2 Application et site : #1119 à #1123, #1126 à #1130, #1133. Le critère d'acceptation de chaque
  story est dans son issue (« Impact attendu »), ici comme plus bas.
- [x] 54.3 Tests, CI, dépendances, documents : #1134 à #1138, avec #1118, #1124,
  #1125, #1131 et #1132. better-sqlite3 13 refusé (réexamen avant le 30/04/2027) ;
  l'étape WebKit prend 39 s en CI (#1135).
- [ ] 54.4 Curation : #1142 à #1148 livrées (2.5.0). #1149 : premier lot fait
  (1955/4, 1954/23, 1953/15, 1951/9, 1961/3), les autres lots restent.
- [x] 54.6 (L) Deuxième vague (2.5.1) : restes de code (#1160, #1166, #1084),
  #1081, #1082 et #1068 livrées ; #1149 passée en revue (1951-1969 en entier,
  liste prioritaire 1981-2006 et 2002/1-2) ; reprises partielles de 1975 à
  1980 (#561, #569, #573, #577, #581, #584), qui restent ouvertes.
- [x] 54.7 (L) Troisième vague (2.5.2) : reprises de 1951 à 1974 avec les road
  books de memoireducyclisme.fr (règle 4 précisée), placements contrôlés, et
  restes de code de #1166. Les issues d'édition restent ouvertes pour ce qui
  n'est ni placé ni dans la tolérance.
- [x] 54.8 (L) Lots du 30/12 : 1975-1976 (#584, #581), relus, points mineurs en issue.
- [x] 54.9 (L) Lot 1977-1978 (#577, #573), relu, points mineurs en issue.
- [x] 54.10 (L) Lot 1979-1980 (#569, #561), relu, points mineurs en issue.
- [x] 54.11 (L) Lot 1981-2000 (#1149, #1171), relu, points mineurs en issue.
- [x] 54.12 (L) Lot 2001-2026 (#1149), relu, points mineurs en issue.
- [x] 54.13 (M) Défauts Windows trouvés sur le PC de Cédric le 30/12, relus, points mineurs en issue.
- [ ] 54.5 Attendent une décision de Cédric : #1139 (mots de passe), #1140 (récits,
  payant), #1141 (Tour Femmes), #1150 (km illisibles).

- [x] 54.8 (L) Lot de curation du 30/12. CA : les 7 `okAllerRetour` (1955/7, 1956/15,
  1957/7, 1957/8, 1959/1, 1959/20, 2015/19) et `okSansLui` 2016/15 traités (point
  corrigé sur une source, règles 6 et 17, ou note disant pourquoi l'aller-retour
  reste, avec l'écart sans lui, règle 24) ; les 24 étapes `voiture` rejouées au
  BRouter public, un contrôle réécrit seulement s'il a moins de tronçons en
  voiture, les 7 entrées depuis le compte de 17 expliquées ; les 4 `dejaPlace`
  tranchés ; #1149 : 1983/12, 1984/1, 1986/1, 2, 20, 1987/3, 21, 24 (cause
  vérifiée, point corrigé ou « non établie » confirmée) ; leçons de #1160 dans
  `docs/APPRENTISSAGES.md`. Contrôles et traces régénérés par les scripts du dépôt.
  Résultat : `okAllerRetour` 7 → 0 ; `okSansLui` 1 (2016/15, note mesurée :
  −7,4 % sans le point de Cerdon : aller-retour expliqué mais non corrigé) ; `voiture` 24 → 22 (1952/17 et 1953/17),
  `dejaPlace` 4 → 0. Les 7 étapes entrées depuis le compte de 17 doivent leurs
  tronçons en voiture à la 2.5.x : 1983/21 (2.5.0) et six de la 2.5.2, où des
  points ajoutés ont créé des tronçons que BRouter refuse (1952/5, 1955/3,
  1959/15, 1974/13, 1983/21) ou qu'il n'avait pas rendus ce jour-là (1952/17,
  1953/17, rejoués sans voiture). #1149 : 1987/24 dans la tolérance, 1983/12 et
  1987/21 dans la tolérance au tracé affiché seulement (+5,4 et +5,9 % au
  contrôle), 1984/1 réduit à −16,3 %, 1986/1, 2, 20 et 1987/3 « non établie ».

## Tracé 1992, étape 10 repris sur le road book (demande de Cédric du 29/12/2026)

- [x] 33.38 (S) Le tracé de 1992/10 (Luxembourg → Strasbourg) suit les lieux du
  road book (memoireducyclisme.fr, tdf1992_10). CA : départ à Hesperange ;
  villages absents de la transcription ajoutés avec leur km, dont Valmont, Buhl,
  Niderviller et Lutzelbourg ; tracé, relief et communes traversées recalculés ;
  écart au profil affiché avec sa cause. Résultat : +5,6 % (hors tolérance,
  +1,3 % avant, avec 28 lieux de moins qui laissaient la route couper ailleurs).
  Burmerange-Schengen retiré du tracé (règle 11). Restent : l'aller-retour de
  Sparsbrod en vélo, absent en voiture ; le relief est celui du terrain actuel,
  le profil d'époque n'ayant pas pu être relu (ledicodutour.com répond 403) ;
  le récit est masqué jusqu'à sa réécriture, payante, non autorisée ; près de
  Porcelette, la recherche par lieu cite désormais Boucheporn (deux tests mis à
  jour).
  Livrée par #1162. Les restes ci-dessus ne sont pas faits : l'écart hors
  tolérance, l'aller-retour de Sparsbrod, le relief d'époque non comparé et le
  récit non réécrit.

## Epic 55 — Vue d'ensemble des tracés (issue #1169)

- [x] 55.1 (L) Une page « Tous les tracés » (`ensemble.html`, rangée sous
  Explorer, sur le site public comme en local). CA :
  - tous les tracés routés à jour (`pipeline/data/traces/`) superposés,
    colorés par époque, sans transfert entre étapes ; un clic sur un tracé
    ouvre son édition (plusieurs éditions sous le doigt : elles sont listées) ;
  - aucune ligne droite présentée comme un tracé : une étape sans tracé n'est
    pas dessinée, l'année ou l'étape qui manque est dite ;
  - frise de couverture de 1903 à la dernière édition : étapes tracées sur
    étapes au programme, « sans tracé », « pas de Tour » — en texte, pas
    seulement par la couleur ;
  - géométries simplifiées, `data/vue-ensemble.json` sous 400 Ko ; lisible à
    390 px sans débordement ; aucune violation axe.

## Tour 1950 sur les itinéraires d'un site tiers (issue #1175, décision de Cédric du 30/12/2026)

- [x] 33.40 (L) Les 22 étapes de 1950 transcrites et tracées. Aucun profil
  n'est disponible (5 sur 22, #904) : la source est l'itinéraire lieu par
  lieu et km par km de memoireducyclisme.fr
  (`eta_tdf_1950_1959/tdf1950_<n>.html`, une page par étape, sans
  demi-étape). CA, déclarés avant les données :
  - 22 étapes dans `stage_itineraries.json`, chacune avec `source_url` vers sa
    page et `source_kind: "itineraire"` ; seuls les noms de lieux et les km
    sont repris (ni texte, ni photo, ni résultat, ni catégorie, ni
    altitude) ; une coquille de km de la source est corrigée, notée, et
    s'affiche « ≈ » ;
  - la page d'édition, la page lisible, le détail d'étape, les fichiers GPX, la
    recherche par lieu, les pages de col et de lieu et les outils disent
    « itinéraire publié par un site tiers » pour ces étapes et jamais « profil
    officiel » ; les en-têtes, l'accroche, le glossaire et les consignes de
    rédaction nomment l'exception. Testé (`test/sourceItineraire.test.js`),
    tests vus échouer sans le code ; les textes déjà rédigés gardent leur état
    (mêmes compteurs avant et après) ;
  - positions reprises des autres éditions quand le même nom tient dans les km,
    puis géocodage (Nominatim une requête à la fois), carte IGN 1950 pour les
    lieux disparus ou incertains ; un point sans candidat compatible reste non
    placé et nommé ;
  - BRouter public, 0 tronçon en voiture écrit ; écart affiché pour chaque
    étape, cause notée hors tolérance ; `audit-curation.js 1950 --alti` trié ;
    traces et communes traversées régénérées par les scripts du dépôt ;
  - `npm test` et `npm run lint` avant chaque commit, `npm run demo` à la fin.

  Fait le 30/12/2026 : 813 points placés sur 846, les 33 autres avec le
  candidat testé ; 0 tronçon en voiture (OSRM) ; 8 étapes dans la tolérance au
  contrôle (9, 10, 11, 12, 15, 16, 17, 19), les 14 autres de +5,2 à +10,8 %,
  écart au contrôle et écart affiché notés. Audit de curation (Mireille) passé
  une fois et repris ; restent les paires où le km de l'itinéraire est plus
  court que le vol d'oiseau, notées.

## Routes disparues ou changées depuis la course, 1961-1974 (issue #1179)

- [x] 33.41 (S) Une note sourcée dit, sur chaque étape concernée de 1961 à 1974,
  que la route de la course a disparu ou changé. CA, déclarés avant les
  données :
  - lac de Grand'Maison (1961/10, 1963/16, 1966/16), lac du Mont-Cenis
    (1961/10), lac de Vouglans (1963/18), lac de Sainte-Croix (1967/12, à la
    place de l'hypothèse écrite), tunnel du Galibier (1964/8, 1966/16,
    1967/10, 1969/10, 1972/14a, 1973/8, 1974/11) ;
  - chaque affirmation vérifiée (carte IGN d'époque, photographie actuelle,
    Wikipédia, tracé publié) ; aucun chiffre sans mesure ni source ;
  - aucune année hors de 1961-1974, aucun point déplacé, aucun tracé
    redessiné ; aucun récit masqué ni texte périmé ;
  - `npm test`, `npm run lint` et `npm run demo` passent.

  Fait le 30/12/2026 : notes posées sur 11 étapes. Restent : la date du barrage
  du Mont-Cenis n'est pas écrite (non vérifiée) ; les récits de 1963/18 et
  1964/8 étaient déjà périmés avant ces notes et le restent.

## Tour 1949 sur les itinéraires d'un site tiers (routine du 31/12/2026)

- [x] 33.42 (L) Les 21 étapes de 1949 transcrites et tracées. Comme pour 1950
  (33.40, règle 27), la source est l'itinéraire lieu par lieu et km par km de
  memoireducyclisme.fr (`eta_tdf_1947_1949/tdf1949_<n>.html`, une page par
  étape, sans demi-étape), faute de profils. CA, déclarés avant les données :
  - 21 étapes dans `stage_itineraries.json`, chacune avec `source_url` vers sa
    page et `source_kind: "itineraire"` ; seuls les noms de lieux et les km
    sont repris (ni texte, ni photo, ni résultat, ni catégorie, ni altitude) ;
    une coquille de km de la source est corrigée, notée, et s'affiche « ≈ » ;
  - 1949 rejoint `ANNEES_ITINERAIRE` : les pages, les fichiers, les outils et
    les consignes de rédaction disent « itinéraire publié par un site tiers »
    et nomment les deux années (1949 et 1950), jamais « profil officiel ».
    Tests vus échouer sans le code ; les textes déjà rédigés gardent leur état
    (mêmes compteurs avant et après), aucun appel à Claude ;
  - positions reprises des autres éditions quand le même nom tient dans les km,
    puis géocodage (Nominatim une requête à la fois), carte IGN 1950 pour les
    lieux disparus ou incertains ; un point sans candidat compatible reste non
    placé, sa note citant le candidat testé (règle 28) ; départs et arrivées
    réels (vélodromes, stades, Parc des Princes) ; une ville au GPM ne devient
    pas une côte ; aucune adresse publiée cassée ;
  - BRouter public, 0 tronçon en voiture écrit ; écart affiché pour chaque
    étape, cause notée hors tolérance ; `audit-curation.js 1949 --alti` trié ;
    traces et communes traversées régénérées par les scripts du dépôt ;
  - `npm test` et `npm run lint` avant chaque commit, `npm run demo` à la fin.
  - Réalisé le 31/12 : 591 points placés sur 600, les 9 autres avec leur
    motif ; 14 étapes sur 21 dans la tolérance à l'écart affiché (1, 3, 4, 9,
    10, 12 et 21 hors tolérance, causes écrites). Aucun tronçon OSRM.
  - Audit Mireille et relecture passés ; leurs trouvailles sont reprises
    (Sainte-Croix et col de la Gineste en identification déduite, Lille,
    La Napoule, Saint-Geours, libellés alignés, page de col sans profil).

## Restes de code de la routine du 31/12 (issue #1197)

Stories déclarées avant le code.

- [x] 33.43 (S) Un refus 403 ou 429 de BRouter n'écrit jamais un contrôle ni
  un tracé en voiture dans `pipeline/data`. CA : attentes croissantes et
  bornées, puis nouvel essai ; `check-itineraries.js` et
  `tracer-itineraires.js` s'arrêtent avec un message, sans repli OSRM ;
  `check-itineraries.js` n'écrit pas non plus de contrôle après une panne de
  BRouter (seul un refus de la carte passe en voiture) et n'efface pas le
  contrôle précédent sur un échec d'OSRM ; la comparaison voiture volontaire
  reste possible. La génération (application, `demo.js`, génération en masse,
  reprise du site, donc `pages.yml`) attend puis garde le repli voiture,
  signalé sur la fiche, sans attendre de nouveau pendant 5 min. Tests sans
  réseau, vus échouer par mutation.
  La relecture a écarté l'arrêt de la génération : `pages.yml` aurait
  publié la petite démo à la place du catalogue, ou un site au simulateur.
- [x] 33.44 (S) Une adresse publiée de lieu, de col ou de ville-étape ne
  disparaît pas sans redirection, quel que soit le changement de données.
  CA : liste de référence versionnée, un script qui ne fait qu'y ajouter, un
  test rouge si une adresse de la liste n'est plus servie ou si une page
  nouvelle n'y est pas ; retirer l'alias `castelnau-le-lez` rend le test
  rouge.
  La liste part de l'état du 31/12 ; les adresses perdues avant : 33.46.
- [x] 33.45 (XS) Les mentions « 1949 et 1950 » de la page de lieu et le filtre
  d'années de la note de col sont testés (mutations rouges).
- [x] 33.46 (S) Les 55 adresses servies à un commit de version entre 2.0.0 et
  2.8.0 puis perdues mènent de nouveau au même lieu. CA : preuve par l'étape,
  le kilomètre et la position au commit où l'adresse était servie, jamais par
  le seul nom ; aucune donnée curée modifiée ; adresses inscrites à la liste.
  Fait : 54 redirigées (50 lieux, 3 cols, 1 ville-étape), chaque page cible
  porte tous les anciens passages (position à 2,1 km au plus quand
  l'ancienne en avait une). Non redirigée : `lieu-chamonix-mont-blanc`. Le
  passage de 1977/16 (km 121) reste transcrit mais un seul passage ne fait
  pas de page ; celui de 1977/17 (km 0) est devenu Le Fayet, à 13 km, qui
  n'est pas le même lieu.

## Tour 1948 sur les itinéraires d'un site tiers (routine du 01/01/2027)

- [x] 33.47 (L) Les 21 étapes de 1948 transcrites et tracées. Comme pour 1949
  (33.42) et 1950 (33.40), règle 27 : la source est l'itinéraire lieu par lieu
  et km par km de memoireducyclisme.fr
  (`eta_tdf_1947_1949/tdf1948_<n>.html`, une page par étape, sans
  demi-étape), faute de profils. CA, déclarés avant les données :
  - 21 étapes dans `stage_itineraries.json`, chacune avec `source_url` vers sa
    page et `source_kind: "itineraire"` ; seuls les noms de lieux et les km
    sont repris (ni texte, ni photo, ni résultat, ni catégorie, ni altitude) ;
    une coquille de km de la source est corrigée, notée, et s'affiche « ≈ » ;
  - 1948 rejoint `ANNEES_ITINERAIRE` : les pages, les fichiers, les outils et
    les consignes de rédaction disent « itinéraire publié par un site tiers »
    et nomment les trois années (1948, 1949 et 1950), jamais « profil
    officiel ». Tests vus échouer sans le code ; les textes déjà rédigés
    gardent leur état (mêmes compteurs avant et après), aucun appel à Claude ;
  - positions reprises des autres éditions quand le même nom tient dans les km
    (note du point lue : départ réel ≠ ville), puis géocodage (Nominatim une
    requête à la fois), recherche bornée avant tout « non placé » (règles 21
    et 28) ; hameau nommé plutôt que centre de commune ; départs et arrivées
    nommés par la source placés à leur adresse ; aucune adresse publiée
    cassée ;
  - BRouter public, 0 tronçon en voiture écrit ; écart affiché pour chaque
    étape, cause notée hors tolérance ; allers-retours et tronçons plus longs
    que l'itinéraire notés ; `audit-curation.js 1948 --alti` trié ; traces et
    communes traversées régénérées par les scripts du dépôt ;
  - version 2.9.0 et ses nouveautés ; `npm test` et `npm run lint` avant chaque
    commit, `npm run demo` à la fin.
  - Réalisé le 01/01 : 510 points d’itinéraire, 506 placés ; les 4 autres
    avec leur motif (Pont de la Pierre, Argentière sans km publié, Cote 260,
    Roubaix / Av. de Paris). Aucun tronçon OSRM dans les contrôles ni dans les
    tracés. Relecture adverse et audit passés le 01/01, corrections faites :
    Saint-Étienne-du-Vauvray et la Poste de Gesvres placés, mairies et bourgs
    à la place de centres de commune, arrivées au parc Lescure (hypothèse,
    la page de 1948 ne nomme pas le lieu) et au Stadium de Toulouse, causes
    des écarts tirées des tronçons mesurés. Megève : le km 93 publié n’est
    pas rétabli, le vol d’oiseau depuis Flumet (9,1 km) l’exclut.

## Restes de la routine du 01/01/2027 (issue #1204)

Stories déclarées avant le code.

- [x] 33.48 (S) Une position que sa note dit être une hypothèse ne sort pas
  « verifie » ni « ok » dans `etapes.csv`. CA : un marqueur structuré
  (`hypothese: true` dans `stage_towns_overrides.json`, pas une lecture du
  texte de la note) donne la confiance « hypothese », documentée dans la
  notice du fichier ; les positions douteuses ou non publiées le restent ;
  toute note qui dit « hypothèse » ou « non sourcé » porte le marqueur ou est
  écartée par écrit dans le test ; test vu échouer.
- [x] 33.49 (S) Une redirection de lieu mène à une page qui porte les passages
  de l'ancienne adresse. CA : table versionnée des passages par ancienne
  adresse, tirée des commits de version où elle était servie ; test rouge si
  la cible n'en porte pas un (mutation : `amiens` vers la cible de `dijon`) ou
  si une redirection manque à la table. `lieu-chamonix-mont-blanc` redirigée
  seulement vers une page qui montre le même lieu et ses deux passages.
- [x] 33.50 (S) « Points proposés » : la réponse part avant le délai du
  navigateur (300 s, `frontend/stage.js`) quand BRouter refuse plusieurs
  tronçons. CA : pire temps mesuré avec un fetch simulé ; échéance passée au
  routage, sans repli voiture à l'échéance ; génération et contrôles
  inchangés ; tests vus échouer.

  Réalisé le 01/01 (version 2.9.1) :
  - 33.48 : deux positions marquées (Bordeaux 1948/5, Les Arcs 1996/7, dont
    la station n'est pas sourcée). Écartée : Montjuïc 1957/15 (circuit sourcé,
    seule la ligne exacte manque). Vassivière et Gavarnie restent
    « douteux », Serre Chevalier et Coquelles « non publiee ».
    `villes-etapes.csv` n'a pas de colonne de confiance : inchangé.
  - 33.49 : 73 redirections, toutes portent déjà les passages de l'ancienne
    adresse. Chamonix mène à la ville-étape `chamonix` (1977/16 à l'arrivée,
    1977/17 au départ) : la page de lieu « Chamonix », au même point, ne porte
    pas 1977.
  - 33.50 : dépassement réel dans le pire cas simulé (13 tronçons refusés
    trois fois chacun : 766 s, 896 s avec Retry-After, pour 300 s au
    navigateur) ; un refus persistant seul restait à 108 s. Passé 220 s de la demande, plus aucune attente sur un
    refus (un routage servi va à son terme) : 502 « réessayer plus tard » ; les tronçons
    déjà obtenus restent en cache, l'appel à Claude est à refaire. Non
    couverts : un BRouter qui ne répond pas du tout (le tronçon en cours à
    l'échéance finit ses essais de 15 s, puis le repli voiture) et une réponse
    de Claude à elle seule plus longue que le délai du navigateur.

## Tour 1947 sur les itinéraires d'un site tiers (routine du 02/01/2027)

- [x] 33.51 (L) Les 21 étapes de 1947 transcrites et tracées. Comme pour 1948
  (33.47) et 1949 (33.42), règle 27 : la source est l'itinéraire lieu par lieu
  et km par km de memoireducyclisme.fr
  (`eta_tdf_1947_1949/tdf1947_<n>.html`, une page par étape, sans
  demi-étape), faute de profils. CA, déclarés avant les données :
  - 21 étapes dans `stage_itineraries.json`, chacune avec `source_url` vers sa
    page et `source_kind: "itineraire"` ; seuls les noms de lieux et les km
    sont repris (ni texte, ni photo, ni résultat, ni catégorie, ni altitude) ;
    une coquille de km de la source est corrigée, notée, et s'affiche « ≈ » ;
  - 1947 rejoint `ANNEES_ITINERAIRE` : les pages, les fichiers, les outils et
    les consignes de rédaction disent « itinéraire publié par un site tiers »
    et nomment les quatre années (1947 à 1950), jamais « profil officiel ».
    Tests vus échouer sans le code ; les textes déjà rédigés gardent leur état
    (mêmes compteurs avant et après), aucun appel à Claude ;
  - positions reprises des autres éditions quand le même nom tient dans les km
    (note du point lue), puis géocodage (Nominatim une requête à la fois),
    recherche bornée avant tout « non placé » (règles 21 et 28), homonyme
    vérifié par les km avant « incompatible » ; hameau ou mairie plutôt que
    centre de commune ; départs et arrivées nommés par la source placés à leur
    adresse ; une position supposée le dit dans la note du point (le champ
    `hypothese` n'existe que dans `stage_towns_overrides.json`) ; aucune
    adresse publiée cassée ;
  - BRouter public, 0 tronçon en voiture écrit ; écart affiché pour chaque
    étape, cause notée hors tolérance sur des tronçons mesurés ;
    allers-retours et tronçons plus longs que l'itinéraire notés ;
    `audit-curation.js 1947 --alti` trié ; traces et communes traversées
    régénérées par les scripts du dépôt ;
  - version 2.10.0 et ses nouveautés ; `npm test` et `npm run lint` avant
    chaque commit, `npm run demo` à la fin.

  Résultat (02/01/2027) : 21 étapes, 689 points placés sur 696 (les 7 autres,
  motif noté : 4 sans km publié, Col d'Alaric, La Pissolette,
  Chevreuil-du-Tronchet), 0 tronçon en voiture. Au contrôle, 9 étapes dans la
  tolérance de ±5 % (6 à 12, 15 et 16), 12 hors tolérance, chacune avec sa
  note d'écart. Identifications déduites, dites dans la note du point :
  « La Batte » lu La Bâtie-Montgascon, Beugné-l'Abbé, Porh-Legal,
  Moustoir-Talhouët, Brée, Sainte-Croix, col de la Gineste (« Col de
  Carpiagne »), carrefour N 202 / N 517 ; parc des sports de Lescure (arrivée
  16, `hypothese`). Textes déjà rédigés : mêmes compteurs avant et après.
  Audit et relecture : Les Sables-d'Olonne replacé en ville (1947/17-18,
  1949/6-7, 1993/1-2, 2005/2, 2011/1, 2018/1, et les villes-étapes de 1919 à
  1993), leçon ajoutée à `CURATION-REGLES.md` (règle 15).

## Restes de #1205 et dépendances de #1207 (issue #1211, 02/01/2027)

Stories déclarées avant le code.

- [x] 33.52 (S) « Points proposés » avec un BRouter qui ne répond pas : la
  réponse part avant les 300 s du navigateur (`frontend/stage.js`). CA : pire
  temps mesuré en temps virtuel (BRouter muet, puis OSRM muet aussi, puis
  après un Claude lent) ; génération et contrôles inchangés (sans échéance,
  mêmes essais) ; le message ne parle de refus de BRouter que sur un 403 ou un
  429 ; un routage servi après un Claude lent n'est pas interrompu, et un
  refus de la carte garde son repli ; tests vus échouer.
- [x] 33.53 (S) Points proposés : quand la distance de vérification contient
  des tronçons du routage voiture, l'écran le dit. CA : nombre de tronçons
  rendu par la route ; phrase pour un utilisateur, testée (aucune phrase si
  tout est routé à vélo) ; captures avant/après à 1280 et 375 px, sans appel
  réel.
- [x] 33.54 (S) `test/redirectionsLieux.test.js` : l'échec nomme le passage
  manquant, pas seulement l'ancienne adresse. CA : test vu échouer.
- [x] 33.55 (S) Mise à jour de `node-html-parser` (9.0.23 → 9.0.25) : aucun
  changement de résultat. CA : usages recensés ; mêmes sorties avant et après
  (paquet comparé, pages de test analysées, site construit hors dépôt) ;
  version 2.10.1 et ses nouveautés.

  Réalisé le 02/01 (version 2.10.1), relecture adverse à passer avant de
  cocher :
  - 33.52 : pire cas mesuré avant, 885 s (13 tronçons, BRouter muet) ; après,
    220 s, 233 s et 265 s pour un Claude à 0, 150 et 250 s. Passé 220 s, un
    essai en panne n'est plus repris, sans repli voiture ; un essai servi et un
    refus de la carte gardent leur cours. Non bornés : géocodage, file par
    hôte, réponse de Claude à elle seule au-delà de 300 s. Après l'échéance,
    une panne passagère (un seul 503) n'est plus réessayée.
  - 33.53 : `troncons` et `troncons_voiture` rendus par la route, phrase
    d'avertissement à l'écran ; captures avant/après à 1280 et 375 px.
  - 33.54 : « amiens : manque 1961/2/109.5, … ».
  - 33.55 : parseur utilisé par `pipeline/wikipedia.js` (import) et
    `scripts/wikipedia-toit.js`. 119 pages Wikipédia analysées avec les deux
    versions : 2488 étapes et 113 toits identiques, même HTML sérialisé et
    même texte des tableaux ; seul `structuredText`, non utilisé, change. Site
    non reconstruit : il ne lit le parseur qu'à travers cet import.
  - Relecture adverse : un tronçon simulé (bascule hors ligne) ne compte plus
    comme une distance vérifiée.
