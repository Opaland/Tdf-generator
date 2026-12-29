---
name: porte
description: "Lance la porte complète avant PR sur ÉtapeForge — tests, démo de validation, et vérification visuelle si le frontend a changé. À utiliser avant toute PR, et quand on veut savoir si l'arbre est sain."
---
<!-- Fichier généré par scripts/generer-integrations.js depuis .claude/skills/porte/SKILL.md : ne pas modifier, relancer le script. -->

# La porte complète

Le hook `PreToolUse` (`porte-avant-commit.sh`) ne couvre que `npm test`
et eslint avant chaque commit. Cette procédure lance le reste, avant
d'ouvrir une PR.

## L'ordre, et pourquoi

```bash
npm run porte               # les commandes `run:` de .github/workflows/ci.yml
npm run porte -- --liste    # les afficher sans les lancer
```

`scripts/porte.js` relit `ci.yml` au lieu d'en recopier la liste ici (story
41.3c) : une étape ajoutée à la CI rejoint la porte sans autre changement.
Aujourd'hui : `npm test`, `npm run demo` (bilan « N/N » en fin de sortie),
`npm run lint`, `npm audit --audit-level=high` et `npm run e2e` (smoke test
navigateur des écrans, desktop et mobile). L'installation (`npm ci`,
`playwright install`) et tout job qui appelle Docker ne sont pas lancés ;
une forme de `ci.yml` que le script ne sait pas lire (`if:`, `env:`,
guillemets, `${{ }}`, `run:` multiligne hors du job Docker…) l'arrête avec
une erreur plutôt que d'être lue de travers ; la porte
s'arrête au premier échec et en rend le code de sortie — le lire
(APPRENTISSAGES 29).

Si le navigateur installé ne correspond pas au paquet `playwright` du dépôt
(bac à sable cloud : `/opt/pw-browsers/chromium`), `npm run e2e` échoue au
lancement : `E2E_CHROMIUM=/opt/pw-browsers/chromium npm run porte`.

Si le changement touche `frontend/` (HTML/CSS/JS) : vérification visuelle
Playwright, pas une simple relecture du diff.

```bash
# Serveur local, données de démo, capture desktop (1440px) ET mobile (375px)
# des pages concernées — voir PR #24 pour le protocole de référence :
# scrollWidth === innerWidth sur mobile, interaction de bout en bout pour
# tout comportement nouveau (double-clic, formulaire, etc.), pas seulement
# une capture statique.
```

`npm run monkey` **reste volontairement hors de cette porte** — exploratoire,
non bloquant (voir README). À lancer séparément quand une graine mérite
d'être rejouée après un correctif, ou en fin de session sur une zone touchée.

## Trois pièges, tous mesurés sur ce dépôt

**Un état propre, sans toucher la base de l'utilisateur.** Une base SQLite
laissée par une session précédente peut fausser un test qui suppose un état
initial. `npm run porte` lance donc tout avec un `ETAPEFORGE_DATA_DIR`
temporaire, supprimé à la fin ; `data/` (la vraie base, ou celle de
`ETAPEFORGE_DATA_DIR`/`ETAPEFORGE_DB`) n'est jamais effacé. Une commande
lancée à la main (`npm test` seul) n'a pas cette protection.

**Le mode hors-ligne (`ETAPEFORGE_OFFLINE=1`, celui de `npm run demo` et de
`npm test`) ne teste jamais les vrais appels réseau.** Une régression sur
l'intégration Géoplateforme/OSRM/opentopodata/Wikipédia ne remonte que via
`scripts/sonde-etranger.js --online` (job mensuel séparé, `sonde-etranger.yml`) — ne
pas conclure « ça marche » d'un `npm run demo` vert si le changement touche
un appel réseau réel.

**Un changement d'interface vérifié seulement dans le code ment.** Corriger
le débordement de la nav mobile (PR #24) a révélé, une fois mesuré après
coup, deux causes additionnelles du même symptôme (ligne de waypoint,
tableau sans `overflow-x:auto`) invisibles en relisant le CSS. Toujours
mesurer après le premier correctif, pas seulement avant.

## Quand un test échoue

1. Le relancer **isolément** (`node --test test/<fichier>.test.js`).
2. Relancer la suite complète sur l'arbre propre, **dans un arbre de
   travail à part** (`git worktree add <dossier temporaire> origin/main`,
   puis `npm ci` et `npm test` dedans, puis `git worktree remove`) — jamais
   par `git stash` dans l'arbre courant, qui emporterait le travail non
   commité de l'utilisateur (#484). Si l'arbre propre échoue aussi, le
   défaut préexiste ; sinon il est du dernier changement.
3. **Ne pas conclure « flaky » deux fois pour le même test.** La deuxième
   fois, chercher la cause.

## Ce que la porte ne dit pas

Elle ne dit pas que le travail est fini. Elle dit qu'il ne casse rien.
