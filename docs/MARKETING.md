# Positionnement d'ÉtapeForge (proposition du 28/12/2026)

Issue #347, épic 21. **Une proposition : rien n'est publié, rien n'est changé
sur le site.** Aucune diffusion (réseaux, forums, Show HN, stores) sans accord
explicite. Faits sur les autres projets et niveaux de preuve :
[`ETUDE-CONCURRENTIELLE.md`](ETUDE-CONCURRENTIELLE.md).

Remplace la version du 17/10/2026, écrite avant le site public.

## Où l'on en est

Deux produits, deux publics :

1. **Le site public** (<https://opaland.github.io/Tdf-generator/>) : rien à
   installer. C'est lui qu'on peut montrer.
2. **L'application locale** : créer ses étapes, chez soi, sans compte.

Chiffres d'un build local du 28/12/2026 (`npm run build:site`) : 76 éditions
(1951-2026), 1 609 étapes tracées ; sur 1 610 étapes contrôlées, 1 201 dans la
tolérance de distance. À relire sur la page Méthode avant de les citer. Ces
chiffres précèdent l’ajout de 1947, 1948, 1949 et 1950, qui ne sont pas tirés des profils
officiels (itinéraire d'un site tiers) : ne pas les présenter comme tels.

## Positionnement proposé

> **Le Tour est-il passé chez vous ? Et par où exactement ?**
> Village par village depuis 1951, avec le kilomètre, la source de chaque étape
> et, quand notre tracé s'écarte de la distance officielle, l'écart.

- **Public premier** : la personne qui cherche sa commune ou un col. C'est plus
  large que « passionné d'histoire » et la page « Chez moi » y répond.
- **Public second** : passionnés d'histoire et cyclistes (profils, côtes, GPX).
- **Public de l'application** : auto-hébergeurs (`docs/PERSONAS.md`).

Trois promesses, dans cet ordre : **précis** (le lieu et le km), **honnête**
(source et écart affichés), **libre** (sans compte, code MIT, données
téléchargeables sous leurs licences).

À ne pas écrire : « le seul », « le premier », « personne ne le fait », « le
tracé exact », « depuis 1903 » pour les itinéraires village par village (ils
commencent en 1951).

À ne pas cacher : le tracé suit les routes d'aujourd'hui ; les récits sont
rédigés par Claude ; le site est indépendant, non affilié à ASO.

## Texte court (à valider)

> ÉtapeForge retrace le Tour de France commune par commune, de 1951 à 2026, à
> partir des profils publiés : cherchez votre ville, un col, une édition. Les
> tracés sont des reconstitutions sur les routes actuelles, avec leurs écarts
> affichés. Gratuit, sans compte. Projet indépendant, non affilié à ASO.

Version technique : « Node, SQLite, JavaScript sans framework. Itinéraires
transcrits, routage BRouter, côtes catégorisées par calcul, site statique,
données en CSV et JSON. Licence MIT pour le code. »

## Avant de le faire connaître

Dans l'ordre :

1. **Droits.** `NOTICE.md` : le statut de la compilation tirée du Dico du Tour
   est « à confirmer avant une ouverture large ». C'est le préalable.
2. **Vitrine du dépôt** : au 28/12/2026, le dépôt public n'a ni description, ni
   adresse du site, ni sujets (`gh api repos/Opaland/tdf-generator`).
3. **Vignette de partage** (#1086) : `frontend/icons/partage.png`, écrite par
   `scripts/vignette-partage.js`. La question « Le Tour est-il passé chez
   vous ? » et la carte des villes de départ et d'arrivée, sans rien des
   itinéraires transcrits.
4. **Captures mobiles** du site public (390 px, construit en local le
   29/12/2026) : `docs/captures/site-mobile/`. Sans fond de carte : les tuiles
   n'étaient pas joignables au moment de la prise.
5. **Voisin** : [tdf-history](https://github.com/glandais/tdf-history) fait un
   travail proche. Le citer, et peut-être proposer un échange à son auteur.

## Canaux envisageables (aucun engagé)

Presse locale (une commune, ses passages), forums de cyclisme et d'histoire du
sport, communautés OpenStreetMap et auto-hébergement. Les règles de chaque canal
n'ont pas été lues ; à faire avant tout message.
