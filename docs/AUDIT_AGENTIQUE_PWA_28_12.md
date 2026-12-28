# Audit du 28/12/2026 — agentique, PWA, mise à jour de l'application

Demande de Cédric. Constats tirés du code et du site publié ce jour.

## 1. Agentique : ce qui existe

| Brique | Ce que c'est | Limite |
|---|---|---|
| `pipeline/claude.js` | passerelle : texte vérifié, budget, garde | un aller-retour, aucun outil |
| Éditeur local | écarts, récit de sortie, points de passage, « décris ton étape » | idem |
| `scripts/mcp-server.js` | 4 outils en lecture seule sur les itinéraires | c'est l'assistant du visiteur qui boucle |
| `scripts/agent-curate-stage.js` | proposition de vias, rejouée par le pipeline | pas de boucle : un échec ne retourne pas au modèle |
| `.claude/` | 5 sous-agents, 3 skills, hooks | rien pour la release, écrite seulement dans AGENTS.md |

**Manque principal** : aucune boucle d'agent dans le dépôt. Les quatre outils
MCP sont prêts, sans écriture ni réseau.

### Approches pesées

1. **Boucle bornée dans la passerelle + les outils existants** (retenue).
   Sans dépendance nouvelle, mêmes budget, garde et vérificateur.
2. Claude Agent SDK : une seconde voie vers l'API, contraire à la règle 17.
3. Managed Agents : un hébergement et une facturation de plus, pour des
   données qui tiennent dans le dépôt.

Retenu : « Interroger le Tour » (commande `npm run demander` et carte dans
l'éditeur local), et le skill `release`. Pas de nouveau sous-agent : les cinq
existants couvrent la relecture et la curation.

Écarté pour l'instant : boucler `agent-curate-stage.js` (il sert
`historic_routes.json`, que les itinéraires transcrits supplantent) ; un agent
sur le site public (le site n'appelle jamais Claude).

## 2. PWA

| Constat | Effet |
|---|---|
| Le site sert `sw.js` mais `EF.registerServiceWorker()` sort en mode statique | pas de service worker sur le site publié |
| Aucun repli hors ligne | application installée sans réseau : page d'erreur du navigateur |
| Manifeste sans `id` | identité de l'application liée à `start_url` |
| Aucun bouton d'installation, rien pour iPhone | l'installation reste cachée dans les menus |

Correctifs : enregistrement sur les deux sites, page « hors ligne » seule mise
en cache (aucune donnée servie d'un cache, décision de `sw.js` conservée),
`id`, bouton d'installation et indication iPhone.

Non fait : captures d'écran dans le manifeste, lecture hors ligne des pages
déjà vues (à décider : des données périmées seraient affichées), magasins
d'applications (#563).

## 3. Rechargement à la nouveauté

Rien ne prévenait une page ou une application restée ouverte, et GitHub Pages
sert avec `max-age=600`. Retenu : `version.json` (empreinte du contenu publié),
relu au retour sur la page et toutes les 30 minutes ; un bandeau propose de
recharger, sans jamais le faire seul (une saisie en cours serait perdue) ; le
service worker revalide les fichiers de l'origine.
