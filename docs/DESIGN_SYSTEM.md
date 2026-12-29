# Design system — ÉtapeForge

Couleurs, espacement, composants — et pourquoi certaines duplications ne
doivent pas être « corrigées ». Tout vit dans `frontend/style.css` (un seul
fichier) et `frontend/common.js` (namespace `EF`) ; pas de
bibliothèque de composants, cohérent avec l'absence de framework frontend
(voir `BRIEF.md`, « ce qu'on ne fera pas »).

## Palette (`:root` dans `style.css`)

| Variable | Valeur | Usage |
|---|---|---|
| `--jaune` | `#ffd320` | Couleur de marque (maillot jaune) — logo, onglet actif, boutons primaires |
| `--noir` | `#16243a` | Bleu nuit (story 47.3) — fond de la barre de nav, texte sur bouton primaire |
| `--sable` | `#ece4d3` | Fond des en-têtes de tableau, survol de suggestion |
| `--fond` | `#f6f1e7` | Fond de page (papier ivoire) |
| `--carte` | `#fffdf8` | Fond des cartes (`.card`) |
| `--bord` | `#d8cfbc` | Bordures |
| `--texte` | `#1c2430` | Texte principal |
| `--texte2` | `#5a5f66` | Texte secondaire (`.meta-line`, libellés) |
| `--ok` | `#27764a` | Statut positif (checks, badge « générée ») |
| `--warn` | `#a15818` | Statut d'avertissement (checks, badge « génération… ») |
| `--fail` | `#b01c2f` | Statut d'échec |

**`--ok`, `--warn` et `--fail` ont été assombris** (contraste WCAG AA
insuffisant trouvé lors de l'audit UI/UX puis verrouillé par
`test/contrast.test.js`, [#18](https://github.com/Opaland/Tdf-generator/issues/18)) :

- `--warn` : `#e67e22` → `#a15818` (PR #24) — 2.85:1 → **5.35:1** sur blanc,
  2.53:1 → **4.75:1** sur le fond du badge « génération… » (`#fdf0d8`).
- `--ok` : `#2e8b57` → `#27764a` (PR #24) — 4.25:1 → **5.56:1** sur blanc, →
  **4.60:1** sur le fond du badge « générée » (`#d9efe1`).
- `--fail` : `#d7263d` → `#b01c2f` (PR #87, trouvé en écrivant
  `test/contrast.test.js` — jamais mesuré lors du correctif de #18 à
  l'époque, qui ne portait que sur `--ok`/`--warn`) — 3.87:1 → **5.36:1** sur
  le fond du badge d'erreur (`#fbdcdc`), → **6.88:1** sur blanc.

### Fonds d'état et neutres (issue #706)

Plus aucune couleur hexadécimale hors de `:root` dans `style.css` (sauf
`#fff`), vérifié par `test/designSystem.test.js`. Les valeurs déjà en usage
ont été sorties de leurs règles, sans en changer aucune :

| Variable | Valeur | Usage |
|---|---|---|
| `--warn-fond` | `#fdf0d8` | Badges « génération… », « partiel », faux plats, explorateur partiel |
| `--ok-fond` | `#d9efe1` | Badges « générée », « sourcé », explorateur complet |
| `--fail-fond` | `#fbdcdc` | Badges d'erreur |
| `--neutre-fond` | `#e8e8e8` | Badge brouillon |
| `--ligne-survol` | `#f3ecdc` | Ligne de tableau survolée ou paire |
| `--ligne-total` | `#f3ecd9` | Ligne de total (`tfoot`) |
| `--jaune-fond`, `--jaune-bord` | `#fdf6dd`, `#e8d48a` | Encart `.note` |
| `--jaune-clair` | `#ffce54` | Texte du badge « hors-ligne » de la barre |
| `--bleu-fond`, `--bleu-bord` | `#eef3fb`, `#b8cbe8` | Encart `.reconstruction` |
| `--gris-clair`, `--gris-moyen`, `--gris-fonce` | `#eee`, `#ccc`, `#444` | Liens de la nav, barre de progression, boutons secondaires, badge « hors-ligne » |
| `--noir-survol`, `--nav-survol` | `#22344f` (les deux) | Survol des boutons sombres et de la nav |

Les graphiques SVG ont leurs jetons `--chart-bg`, `--chart-axis` et
`--chart-grid`, égaux à `EFProfile.CHART` (issue #703).

**Ne pas revenir aux teintes plus vives sans faire passer
`npm test -- test/contrast.test.js`** (ou recalculer les ratios à la main —
la formule WCAG 2.1, luminance relative sRGB, est simple à rejouer) avant
toute retouche de palette.

## Couleurs de catégorie de côte (`frontend/profile.js`, `CAT_COLORS`/`CAT_TEXT`/`GRAD_COLORS`)

Deuxième famille de couleurs sensible au contraste WCAG, distincte de la
palette `:root` ci-dessus (fichier différent, pas des variables CSS) — sans
historique documenté ici jusqu'à ce que ça devienne l'occasion manquée
identifiée par une revue-personas (backlog #63) : le motif « toute retouche
de contraste documentée avec ses ratios » établi ci-dessus ne s'étendait pas
à cette table.

| Catégorie | Fond | Texte | Usage |
|---|---|---|---|
| HC | `#111111` | `#ffffff` | Pastille, bande de pente |
| 1 | `#d7263d` | `#ffffff` | Pastille |
| 2 | `#f08c00` | `#333333` | Pastille, bande de pente 5–8 % |
| 3 | `#f7d154` | `#333333` | Pastille, bande de pente < 5 % |
| 4 | `#54d854` | `#333333` | Pastille |

Toute lecture de cette table passe par `EFProfile.catStyle(cat)` (renvoie
`{color, text}`, applique le repli `#707070`/`#fff` pour une catégorie
inconnue) — jamais un accès direct à `CAT_COLORS[cat]`/`CAT_TEXT[cat]`
recopié localement. `frontend/profile.js` (3 points de rendu) et
`frontend/stage.js` (marqueur de sommet de côte sur la carte Leaflet)
utilisent tous ce seul helper.

**Historique** (verrouillé par `test/profileContrast.test.js`) :

- `CAT_TEXT['2']` : texte `#ffffff` → `#333333` sur `#f08c00` inchangé —
  2.48:1 → **5.09:1** (backlog #63, trouvaille de revue-personas sur PR #87).
- `CAT_COLORS['4']`, trois révisions successives, chacune trouvée par une
  relecture différente :
  1. Original `#3a9d4f` : texte blanc dessus 3.43:1 < 4.5:1, échoue WCAG AA
     (même trouvaille revue-personas que ci-dessus).
  2. Assombri `#268038` pour corriger (1) — mais un assombrissement en ligne
     droite fait chuter sa luminance à 0.161, quasi identique à celle du
     rouge cat.1 `#d7263d` (0.162) : sous protanopie/deutéranopie
     (rouge-vert), c'est la luminance qui portait toute l'information
     restante entre les deux, et la resserrer l'a annulée (trouvaille de
     relecture adverse, simulation CVD Machado/Oliveira/Fairchild).
  3. Éclairci `#5cb85c` pour corriger (2) (luminance 0.373, écart de +0.212
     avec le rouge, contre +0.094 pour l'original) — mais cette éclaircie
     retombe quasi exactement sur la luminance de l'orange cat.2 `#f08c00`
     (0.373 vs 0.373, écart 0.0005) : corriger l'écart avec une couleur en a
     fermé un autre, jamais mesuré parce que seule la paire rouge/vert avait
     été vérifiée (trouvaille de relecture adverse, ronde suivante — même
     défaut de méthode que (2), mesurer une paire au lieu de la table
     entière).
  Remplacé par **`#54d854`**, choisi par recherche exhaustive sur l'écart
  minimal de luminance avec les 4 autres catégories **simultanément**
  (luminance 0.516, écart minimal +0.144, contre cat.2 et cat.3 — les deux
  plus proches — et +0.355 avec le rouge), texte `#333333` conservé
  (**6.82:1**, AA confortable ; le `7.43:1` cité dans une version
  intermédiaire de ce document et du commentaire de code correspondait en
  réalité à `#141414`, une couleur jamais utilisée ici — `--noir` de
  `style.css` — pas à `#333333` réellement écrit dans `CAT_TEXT['4']`).
- Repli catégorie inconnue (`CAT_COLORS[cat] || '#999'`, mort en pratique —
  `categorize()` dans `pipeline/climbs.js` ne renvoie jamais que HC/1/2/3/4)
  assombri `#999999` → `#707070` par cohérence (2.85:1 → 4.95:1 avec texte
  blanc), pour ne pas laisser un piège prêt à s'activer si une nouvelle
  catégorie apparaissait un jour.
- `frontend/stage.js` avait sa propre copie du rendu du marqueur de sommet
  de côte sur la carte, avec un texte blanc **en dur** — ne lisait jamais
  `CAT_TEXT`, donc aucun des correctifs ci-dessus ne s'y appliquait (jusqu'à
  1.48:1 sur la catégorie 3, jaune). Corrigé pour passer par
  `EFProfile.catStyle()`, comme tous les autres points de rendu — pas une
  nouvelle copie locale de `CAT_COLORS`/`CAT_TEXT`.

**Un changement de couleur de catégorie doit vérifier l'écart de luminance
avec TOUTES les autres catégories, pas seulement celle qu'on corrige.** La
révision (2) ci-dessus a corrigé l'écart avec le rouge en cassant le
contraste texte/fond ; la révision (3) a corrigé le contraste texte/fond en
rouvrant une quasi-collision avec le rouge, puis (en la corrigeant à son
tour) en créant une quasi-collision avec l'orange — trois défauts distincts
sur la même valeur, chacun trouvé seulement parce qu'une relecture suivante
a mesuré autre chose que ce que la précédente avait mesuré.
`test/profileContrast.test.js` verrouille maintenant l'écart de luminance
minimal entre **chaque paire** de catégories (pas seulement chaque paire
texte/fond), pour qu'un futur changement de teinte ne puisse pas refaire
chuter deux catégories l'une sur l'autre sans qu'un test échoue.

## Typographie

**Direction « Carnet de route » (story 47.3, décision de Cédric du
26/12/2026, issue #707).** Papier ivoire, bleu nuit à la place du noir,
titres `h1` à `h3` en serif système (`--titres` : Iowan Old Style, Palatino,
Georgia — aucune police à charger), filet de `h2` fin et sombre. Les
années de l'accueil public passent du pavé jaune à la case papier à liseré
jaune ; le jaune plein reste à l'entrée de menu active, à l'onglet actif, à
la case « col franchi » des frises, à la barre de progression et au cran
fort de la carte des départements. Les petites capitales des en-têtes de
tableau ont été essayées et écartées : elles dénaturaient les unités
(« (m) » devenait « (M) ») et les en-têtes de ligne (noms de départements).
Les mini-sites de tour exportés reprennent le bleu nuit et l'ivoire. Thème clair seulement : pas de thème sombre.

Pile système uniquement (`"Segoe UI", system-ui, -apple-system, sans-serif`)
— **pas de police distante**, même raisonnement que Rando-generator : l'app
promet que tout reste local, charger une webfont contredirait ça pour un
gain cosmétique marginal.

- `h1` : 2rem — titre de page, un seul par écran.
- `h2` : 1.3rem, filet fin et sombre (`border-bottom: 1px solid var(--noir)`)
  — titres de section.
- `h3` : 1.08rem. La hiérarchie `h1` > `h2` > `h3` est contrôlée par l'e2e
  (issue #928 : le `h3` par défaut du navigateur dépassait le `h2`). Tailles
  en `rem` : un titre ne dépend pas de la taille de son conteneur.
- Texte courant (`main p`, `main dd`) : largeur plafonnée à `--mesure`
  (68ch, environ 75 caractères par ligne) et interlignage `--lh-texte`
  (1,55). Les lignes couraient sur 1 120 px sans interlignage. Contrôlé par
  l'e2e sur les pages qu'il charge (`npm run e2e` : toutes les pages de
  l'application sauf `login.html` ; le contrôle du site construit,
  `e2e:lisible`, ne mesure pas les paragraphes).
- Liens : `a { color: var(--lien) }` (`#1b4b8f`, au moins 4,5:1 sur les sept
  fonds où un lien de texte apparaît, `test/contrast.test.js`). Les
  liens-boutons, la barre de navigation et la frise gardent leurs règles
  propres ; les liens des cartes Leaflet gardent le bleu de Leaflet.
- Champs (`input`, `select`, `textarea`) : 16 px au moins (en dessous, iOS
  zoome à la saisie), 44 px de haut, bord `--bord-fort` (`#857c6a`, au moins
  3:1 sur `--fond` et `--carte`, WCAG 1.4.11). `--bord` (1,46:1) reste au
  décor. La règle est en `:where()` (spécificité nulle) : toute règle plus
  précise l'emporte, dont la liste dense des points de l'éditeur
  (`.wp-list`).
- `.meta-line` : 0.9em, `--texte2` — texte secondaire, toujours en dessous
  d'un titre ou d'un champ, jamais seul.

## Échelles d'espacement, de rayon et de taille (`:root` dans `style.css`)

Ajoutées le 17/10/2026 (Epic 20, option B de `docs/UI-UX-REVIEW.md`). Chaque
jeton vaut **exactement** une valeur qui existait déjà : la tokenisation n'a
rien changé à l'affichage. Les styles calculés de 13 048 éléments (9 écrans
× 1440 et 375 px, hors tuiles de carte Leaflet que `style.css` ne style pas)
ont été comparés avant et après, sans aucune différence.

| Jeton | Valeur | Usage |
|---|---|---|
| `--space-1` … `--space-6` | 4, 8, 12, 16, 24 px | `margin`, `padding`, `gap` |
| `--radius-xs` … `--radius-xl` | 3, 6, 8, 10, 12 px | `border-radius` |
| `--fs-xs`, `--fs-sm`, `--fs-md`, `--fs-lg` | 0,75 / 0,85 / 0,92 / 1,1 em | `font-size` |

Les valeurs **hors échelle** (par exemple `padding: 3px 10px`, `font-size:
0.68em`, `border-radius: 5px`) restent écrites en dur. Les ramener sur
l'échelle change l'affichage : à faire au cas par cas, avec captures avant
et après. Un nouveau composant pioche d'abord dans ces jetons.

## Composants

- **`.card`** : conteneur ivoire (`--carte`), bord `--bord`, rayon 10px — unité de base de
  toute mise en page. Classe `.u-ox-auto` (ou `.scrollx`) sur toute carte
  contenant un tableau qui peut dépasser en largeur (cols, comparateur,
  éditeur) — voir « Trois points de rupture mobile » plus bas pour pourquoi
  ce n'est pas toujours suffisant seul.
- **`button` / `a.btn`** : fond `--noir`, texte `--jaune` par défaut ;
  `.secondary` (gris clair) pour une action non destructrice secondaire ;
  `.danger` (fond `--fail`) réservé aux actions qui suppriment des données
  persistées — jamais pour une action réversible avant sauvegarde (le bouton
  ✕ qui retire un waypoint du formulaire, avant génération, reste sans
  confirmation : rien n'est encore perdu).
- **`.badge`** : pastille de statut (`.done`, `.generating`, `.error`,
  `.draft`) — toujours accompagnée d'un texte (« générée », « génération… »),
  jamais de la couleur seule comme unique porteur de sens.
- **Confirmation de suppression** : `EF.confirmClick(btn, { onConfirm })`
  (`common.js`) — double-clic armé 3 secondes, jamais de `confirm()` natif
  (PR #24, factorisé en helper réutilisable dans la session suivante). Voir
  `editor.js` pour l'usage de référence.
- **Tableaux** : trois classes selon le contexte — `table.kmtable` (analyse
  km par km, en-têtes triables), `table.stats` (cols, comparateur, sticky
  header), `table.stage-list` (liste d'étapes). Toutes bénéficient d'un
  survol de ligne (`--ligne-survol`) pour la lisibilité, pas d'une couleur par
  colonne. **Alignement** (`table.stats.aligne`) : texte à gauche, colonne
  numérique marquée `class="num"` sur son en-tête ; `EF.labelCells` recopie
  la classe sur chaque cellule de la colonne (`.txt` force le texte à
  gauche). Plus de règle `nth-child` par tableau (issue #706).
  Sous 640 px (issue #935), un `table.stats.aligne` placé dans un `.scrollx`
  (hors tableaux empilés en blocs) replie ses en-têtes, resserre ses
  marges (6 px 5 px, 0,85em) et fige sa première colonne : un tableau resté
  plus large que l'écran défile sans perdre le nom de la ligne. Les mots ne
  sont pas coupés (« Alti-tude im-pri-mée » : essayé, écarté).
- **`.tile`** (dans un conteneur `.tiles`) : vignette de lien de l'accueil,
  titre `.t` et description `.d` ; `.tile.accent` ajoute le filet jaune des
  entrées principales.
- **`.swatch`** : pastille de légende 14 px (`.serre` : marge réduite ;
  `.petit` : 10 px, bandes du profil). Sa couleur vient de son contexte
  (classe d'état de l'explorateur, ou `style="background:…"` posé par le JS
  pour une couleur de donnée).
- **`.close-btn`** : bouton de fermeture d'un bloc positionné (visite
  guidée, « Quoi de neuf ») ; la place et la taille restent propres à chaque
  bloc (`.tour-close-btn`, `.whats-new-close`).
- **Bouton « ? »** (`EF.aide`, issue #702) : bulle de définition tirée de
  `EF.GLOSSAIRE`.
- **Classes de mise en page** : les attributs `style=` des pages HTML sont
  devenus des classes (`.u-m0`, `.u-minw280`, `.carte-h460`…, en fin de
  `style.css`), en `!important` pour garder exactement la précédence d'un
  style en ligne. Seul `style="display:none"` reste dans le HTML : c'est un
  état que le JS bascule (`el.style.display = ''`).
- **Refonte sans changement visuel** : `node scripts/compare-styles.js
  <avant> <après>` relève styles calculés et boîtes de chaque élément de 9
  écrans à 1280 et 375 px et doit répondre « Aucune différence » (protocole
  de l'Epic 20).
- **`.note`** (fond `#fdf6dd`) et **`.reconstruction`** (fond `#eef3fb`) :
  deux encarts informatifs visuellement distincts par intention — `.note`
  pour un avertissement/contexte général, `.reconstruction` spécifiquement
  pour l'écart distance officielle/reconstituée. Ne pas fusionner : la
  distinction de couleur aide à distinguer « lis ceci » de « donnée
  spécifique affichée ici ».

## Trois points de rupture mobile, et pourquoi ils diffèrent

Trouvés et corrigés un par un en PR #24 (audit UI/UX, [#16](https://github.com/Opaland/Tdf-generator/issues/16)/[#17](https://github.com/Opaland/Tdf-generator/issues/17)) —
**pas un seul breakpoint global**, parce que chacun répond à un contenu qui
déborde à une largeur différente :

- **720px** : la nav (`header.topbar`) bascule en menu ☰. Les liens (5 sur le
  site public, 7 en local, `EF.navLinks`) + logo + badge ne tiennent pas en dessous ; au-dessus,
  `EF.fitNav` bascule aussi en menu si la ligne déborde (issue #692).
- **640px** : le tableau de comparaison (`#cmp-table`, 3 colonnes) passe de
  colonnes à blocs empilés par métrique. Plus étroit que 720px parce qu'un
  tableau à 3 colonnes tolère un peu plus de compression que la nav avant de
  devenir illisible.
- **600px** : la ligne de waypoint (idx + champ + select + coordonnées + 3
  boutons, `.wp-list li`) passe sur plusieurs lignes. Le plus étroit des
  trois parce que c'est la ligne la plus dense (~366px de contenu à taille
  fixe avant même le champ texte).

**Ne pas les unifier en un seul breakpoint « mobile ».** Chaque valeur a été
mesurée contre le contenu réel qui déborde, pas choisie par convention — les
regrouper romprait la logique qui les a produites, sans gain réel (aucun des
trois composants ne partage de conteneur commun qui bénéficierait d'un seul
point de bascule).

## Une duplication couleur qui reste volontaire : `EF.typeColors`

`common.js` définit `EF.typeColors` (plaine `#168b57`, accidentée `#7e5a07`,
montagne `#224bd0`, clm `#008cc5`, clm par équipes `#8e4495` — palette
disjointe de celle des catégories de col depuis l'issue #708 : l'orange et le
rouge sont réservés aux catégories 2 et 1 ; écart OKLab ≥ 0,15 en vision
normale, ≥ 0,08 entre types et ≥ 0,05 avec les catégories en protanopie et
deutéranopie simulées, verrouillés par `test/couleursSens.test.js`. Limite :
en vision daltonienne l'écart reste faible, le type est donc toujours écrit
en toutes lettres à côté de sa couleur) — des valeurs
hexadécimales dupliquées en JavaScript plutôt que lues depuis les variables
CSS. **Ce n'est pas un oubli** : ces couleurs habillent des tracés Leaflet
(`L.polyline({ color: ... })`) et des SVG de profil, rendus en canvas/SVG où
CSS ne peut pas s'appliquer directement — il faudrait lire
`getComputedStyle()` à l'exécution pour extraire une variable CSS en JS,
complexité inutile pour des valeurs qui ne changent jamais dynamiquement.

**Deux systèmes indépendants** : `--warn` est un statut (checks, badges), les
couleurs de type habillent la carte et les légendes. Jusqu'à l'issue #708,
`accidentée` valait `#e67e22`, l'ancienne valeur de `--warn` : une coïncidence,
qui n'existe plus.
