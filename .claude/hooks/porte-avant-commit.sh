#!/usr/bin/env bash
# Porte rapide avant tout commit (voir CLAUDE.md, règle 11).
#
# npm test + eslint (une minute et demie le 27/12/2026 ; délai du hook : 300 s
# dans settings.json — un hook qui expire laisse passer le commit). npm run
# demo et la vérification visuelle restent dans /porte, nettement plus
# lents (démo réseau simulée, Playwright) — les mettre ici rendrait chaque
# commit plus lent pour un gain marginal, et un garde-fou qu'on désactive
# parce qu'il gêne ne garde plus rien.
#
# Pas d'étape typecheck : ÉtapeForge n'a pas de TypeScript, contrairement
# au dépôt cousin Rando-generator dont ce hook s'inspire.
set -uo pipefail

# Le filtre `if` de settings.json n'est pas honoré partout : on relit la
# commande nous-mêmes. Sans cela la porte se déclenchait sur CHAQUE commande
# bash — et bloquer pendant le rouge casse le rouge-puis-vert du TDD.
entree=$(cat 2>/dev/null || echo '{}')
# Sans jq, on ne lit pas la commande : refuser tout ce qui ressemble à un
# commit plutôt que le laisser passer sans test.
if ! command -v jq >/dev/null 2>&1; then
  case "$entree" in
    *"git commit"*)
      printf '%s\n' '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"Porte avant commit : jq est introuvable, la commande ne peut pas être lue. Installer jq."}}'
      ;;
  esac
  exit 0
fi
commande=$(printf '%s' "$entree" | jq -r '.tool_input.command // ""' 2>/dev/null || echo "")
case "$commande" in
  *"git commit"*) ;;
  *) exit 0 ;;
esac

refuse() {
  jq -nc --arg r "$1" \
    '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"deny",permissionDecisionReason:$r}}'
  exit 0
}

# Teste l'arbre où le commit s'exécute (issue #646) : un `cd <worktree> &&
# git commit` faisait tester la copie principale de la session.
# dossier-commit.js relit la commande sans l'exécuter ; s'il ne peut pas
# savoir où elle commite, on refuse plutôt que de tester un autre arbre.
ici=$(cd "$(dirname "$0")" && pwd)
command -v node >/dev/null 2>&1 \
  || refuse "Porte avant commit : node est introuvable, ni le dossier du commit ni les tests ne peuvent être lus."
dossiers=$(printf '%s' "$entree" | node "$ici/dossier-commit.js" 2>&1) \
  || refuse "Porte avant commit : impossible de savoir dans quel dossier ce commit s'exécute (${dossiers}). Écrire le chemin en clair : cd /chemin/du/worktree && git commit …"

verifie() {
  cd "$1" || return 0
  [ -f package.json ] || return 0

  # Une base laissée par une session précédente peut fausser un test qui
  # suppose un état initial (voir /porte). Seulement dans un dépôt
  # ÉtapeForge où data/ est ignoré par git : le hook peut maintenant viser
  # un autre dépôt que celui de la session.
  if grep -q '"name": *"etapeforge"' package.json && git check-ignore -q data 2>/dev/null; then
    rm -rf data 2>/dev/null || true
  fi

  sortie=$(npm test 2>&1) || {
    # `tail` seul rate le détail : node --test place le bloc "not ok" au
    # moment de l'échec, souvent bien avant la fin d'une suite de 70+ tests.
    # On extrait chaque bloc "not ok" (avec son contexte) plus le résumé final.
    echecs=$(printf '%s' "$sortie" | grep -A 12 "^not ok")
    resume=$(printf '%s' "$sortie" | tail -8)
    refuse "Porte avant commit : npm test en échec dans $1. Corriger avant de committer.

${echecs}

${resume}"
  }

  sortie_lint=$(npm run lint --silent 2>&1) || refuse "Porte avant commit : eslint en échec dans $1. Corriger avant de committer.

$(printf '%s' "$sortie_lint" | tail -30)"
}

testes=""
while IFS= read -r dossier; do
  [ -n "$dossier" ] || continue
  # Un dossier qui n'existe pas encore ou hors d'un dépôt : git échouera
  # de lui-même, rien à tester ici.
  racine=$(git -C "$dossier" rev-parse --show-toplevel 2>/dev/null) || continue
  verifie "$racine"
  testes="${testes}${testes:+, }${racine}"
done <<< "$dossiers"

[ -n "$testes" ] || exit 0
jq -nc --arg d "$testes" '{systemMessage:("Porte avant commit : npm test et eslint au vert (" + $d + ").")}'
