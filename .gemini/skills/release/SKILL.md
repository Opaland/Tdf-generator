---
name: release
description: "Publie une version d'ÉtapeForge (numéro, notes, docs, issues, ménage) selon la règle 15 d'AGENTS.md. À utiliser à la fin d'un passage quotidien qui a livré quelque chose, ou quand on demande de sortir une version."
---
<!-- Fichier généré par scripts/generer-integrations.js depuis .claude/skills/release/SKILL.md : ne pas modifier, relancer le script. -->

# Sortir une version

La règle 15 d'`AGENTS.md` fait foi ; ceci en est le mode d'emploi. Rien à
publier si le passage n'a rien livré.

## 1. Le numéro

Depuis `package.json`, d'après ce qui a été livré : `X.0.0` majeur, `x.X.0`
mineur ou petite majeure, `x.x.X` correctifs. Regarder les commits depuis le
dernier tag, pas la mémoire de la session :

```bash
git fetch --tags origin && git log --oneline "$(git describe --tags --abbrev=0 origin/main)"..origin/main
```

## 2. Les fichiers

- `package.json` **et** `package-lock.json` : `npm version <numéro> --no-git-tag-version`.
- `frontend/release-notes.json` : une entrée **en tête** (version, date,
  titre, `resume` de 3 points choisis, `moteur`, `application`). Ces 3 points
  sont lus par les lecteurs : pied de page et bandeau « mis à jour ». Phrases
  simples, sans numéro d'issue.
- README, `docs/SPRINT-STATUS.md`, docs devenues fausses.

## 3. Vérifier

`npm run porte` (skill `porte`), puis la version par la PR habituelle.

## 4. Issues et ménage

- Issues : fermer ce qui est livré, dire ce qui reste.
- Supprimer les worktrees propres ; une branche seulement si sa PR est
  fusionnée. Toute autre branche est listée à Cédric.

## 5. Tag et version GitHub

Rien à faire à la main : après une CI verte sur `main`,
`.github/workflows/version.yml` crée le tag `vX.Y.Z` et la version. **Ne
jamais pousser de tag**, ni en supprimer sans l'accord de Cédric. Contrôler
ensuite :

```bash
gh api repos/Opaland/Tdf-generator/releases/latest --jq .tag_name
```
