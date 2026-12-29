# Variables d'environnement

Aucune n'est obligatoire : `npm start` fonctionne sans rien régler. Un
nombre illisible ou hors borne reprend le défaut, avec un avertissement
(l'intervalle de sauvegarde, lui, est ramené à sa borne). `test/variables.test.js` vérifie que toute variable
`ETAPEFORGE_*` lue par le code est dans cette page, et inversement.

## Serveur et données

| Variable | Défaut | Effet |
|---|---|---|
| `PORT` | `4567` | port de l'application locale |
| `ETAPEFORGE_DATA_DIR` | `data/` | dossier de la base SQLite |
| `ETAPEFORGE_DB` | `etapeforge.sqlite` dans ce dossier | chemin complet de la base |
| `ETAPEFORGE_HOSTS` | aucun | noms d'accès acceptés en plus des noms locaux, séparés par des virgules |
| `ETAPEFORGE_SECRET_KEY` | aucune | chiffre au repos les secrets Suunto et Strava ([SYNOLOGY.md](./SYNOLOGY.md)) |
| `ETAPEFORGE_CACHE_TTL_DAYS` | `180` | durée de vie du cache des services externes, en jours (100 ans au plus) ; `0` : jamais périmé |

## Sauvegarde et alertes

| Variable | Défaut | Effet |
|---|---|---|
| `ETAPEFORGE_BACKUP_DIR` | aucun (désactivé) | dossier des sauvegardes automatiques |
| `ETAPEFORGE_BACKUP_INTERVAL_HOURS` | `24` | intervalle, d'une minute à un an |
| `ETAPEFORGE_BACKUP_KEEP` | `7` | nombre de sauvegardes gardées, au moins 1 |
| `ETAPEFORGE_NOTIFY_WEBHOOK_URL` | aucune (désactivé) | adresse prévenue quand une génération échoue |
| `ETAPEFORGE_NOTIFY_FORMAT` | JSON | `text` : le message seul (ntfy.sh) |

## Services externes

| Variable | Défaut | Effet |
|---|---|---|
| `ETAPEFORGE_OFFLINE` | non | `1` : simulateur, aucun appel réseau |
| `ETAPEFORGE_AUTO_OFFLINE` | non | `1` : bascule sur le simulateur si un service reste injoignable |
| `ETAPEFORGE_BROUTER` | `https://brouter.de/brouter` | routage vélo |
| `ETAPEFORGE_BROUTER_PROFILE` | `fastbike` | profil BRouter |
| `ETAPEFORGE_OSRM` | `https://router.project-osrm.org` | routage de repli |
| `ETAPEFORGE_GEOAPI` | `https://geo.api.gouv.fr` | communes traversées |

Voir [CONTINUITE-APIS.md](./CONTINUITE-APIS.md) pour l'auto-hébergement.

## Mode public

| Variable | Défaut | Effet |
|---|---|---|
| `ETAPEFORGE_PUBLIC` | non | `1` : comptes obligatoires ([DEPLOY-PUBLIC.md](./DEPLOY-PUBLIC.md)) |
| `ETAPEFORGE_ADMIN_EMAILS` | aucun | comptes autorisés aux actions destructrices et aux connecteurs |
| `ETAPEFORGE_ADMIN_TOKEN` | aucun | jeton exigé pour inscrire un de ces comptes |

## Appels à Claude

| Variable | Défaut | Effet |
|---|---|---|
| `ETAPEFORGE_CLAUDE_REEL` | non | `1` : accord explicite d'appel payant, exigé en plus de la clé |
| `ETAPEFORGE_CLAUDE_COUPE` | non | `1` : coupe tout appel |
| `ETAPEFORGE_RECITS_MODEL` | celui de `pipeline/recits.js` | modèle des récits |
| `ETAPEFORGE_LECTURE_MODEL` | idem | modèle de la lecture des profils |
| `ETAPEFORGE_AGENT_MODEL` | idem | modèle de `npm run demander` et de l'aide à la curation |

## Construction du site

| Variable | Défaut | Effet |
|---|---|---|
| `ETAPEFORGE_DIST_DIR` | `dist/` | dossier de sortie |
| `ETAPEFORGE_SITE_BASE` | `/Tdf-generator/` | racine du site chez l'hébergeur |
| `ETAPEFORGE_SITE_URL` | l'adresse publiée | adresse complète, pour le sitemap et le partage |

Les connecteurs ont leurs propres variables : [STRAVA.md](./STRAVA.md),
[SUUNTO.md](./SUUNTO.md).
