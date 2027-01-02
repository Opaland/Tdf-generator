# Règles de curation des parcours (Epic 33)

**À lire avant de transcrire la première étape d'une édition** (CLAUDE.md,
règle 16). Chaque règle vient d'une erreur réelle trouvée après coup, en
relecture adverse ou par le contrôle des distances — le but est que la
première transcription soit juste, pas que la relecture la rattrape.
Toute erreur nouvelle trouvée en relecture ajoute ou précise une règle ici,
dans la même PR que son correctif.

## Lire le profil

1. **Jamais de mémoire, jamais sur l'image entière.** Transcrire seulement
   depuis des agrandissements (moitiés ×3, tiers ×4,5 pour les images
   courtes, zoom ×2,5 sur une zone dense). La première transcription faite
   sur l'image non agrandie inventait des km (Epic 33, story 33.1).
   **La source citée est l'image transcrite.** Quand les fichiers ne
   suivent pas la numérotation des étapes (demi-étapes, schéma en plus :
   1981, où `1981_14.jpg` est la 12b), vérifier chaque `source_url` contre
   l'image réellement lue (même md5) : en 1981, les étapes 13 à 22 citaient
   l'image de l'étape précédente, ce qu'aucun contrôle ne voyait (audit
   Mireille).
   **Agrandir la colonne sur toute la hauteur, nom, trait et km
   ensemble** (interpolation bicubique, ×10) : sur les profils de 1952
   (468 px de large), des km jugés « illisibles » sur des découpes par
   tiers s'y lisaient, et l'échelle mal calée avait décalé de 2 à 3 km
   toute la fin de 1952/9. Calculer l'échelle sur deux graduations
   éloignées et la vérifier sur la dernière avant de mesurer une colonne.
2. **Deux rangées de chiffres : graduations et km des points.** La rangée
   des graduations rondes (10, 20, 30…) n'est pas celle des points. Lire
   une graduation pour un point décale le km d'un cran — une trentaine de
   km faux sur 7 étapes en 1987, Col du Kreuzweg au km 60, une graduation
   (1987/6 ; même erreur en 1988). Pour chaque point : le chiffre doit être **sous la
   colonne du nom**, pas seulement voisin.
   **Un trait coudé se suit jusqu'à son pointillé**, au zoom : le nom posé
   au-dessus d'une colonne peut appartenir à la voisine. En 2022, la côte
   de Montigny-sur-Chiers et Cons-la-Grandville (2022/6), Megève et la
   montée de l'altiport (2022/10) avaient été inversées ainsi — et les
   points justes retirés ensuite pour un « aller-retour » (audit Mireille).
3. **Compter noms et chiffres d'un groupe serré.** Quatre noms pour trois
   chiffres : un nom n'a pas de km. Mesurer la position de chaque colonne
   contre deux graduations (px/km) pour savoir lequel (1986/23 : La
   Forêt-le-Roi sans chiffre, toute la série avait glissé d'un cran).
   Une étiquette de km peut être décalée pour ne pas toucher sa voisine :
   « 175.5 » centré entre deux traits (2001/2) appartenait au trait
   précédent, sans nom, et Stekene n'avait pas de km — seule l'échelle
   px/km départage. Houssoy-le-Farcy, Troissereux, Fouquenies et Beauvais
   (1984/5) : quatre noms pour trois chiffres, tout avait glissé d'un cran,
   6,2 km de ligne droite pour 5 au profil trahissaient l'erreur.
   **Un km « peu lisible » se tranche à l'échelle avant d'accuser la
   source** : Villevieux (1975/19), transcrit 168 et noté « écart de la
   source » (17 km à vol d'oiseau pour 15), était imprimé 166 — colonne
   mesurée vers 165,5 à 32 px/km (audit Mireille).
   **Sur les profils de 1972-1973, le 6 se lit comme un 8** (chiffres de
   3 à 4 px) : Surgères, Saint-Savinien, le col d'Aspin et Orcières,
   transcrits 158, 188, 118,5 et 188, étaient à 156, 186, 116,5 et 186 à
   l'échelle (1972, relecture au zoom). Tout km en 8 qui s'écarte de sa
   colonne de 2 km se mesure avant d'être gardé.
4. **Un nom sans km imprimé n'est pas placé**, même si sa position sur
   l'axe semble lisible — il garde une note qui le dit (Le Champ du Feu
   1987/6). Exception tolérée : un col majeur indispensable à la mesure,
   ajouté avec « km lu sur la graduation » dans sa note (Col de
   Marie-Blanque 1986/12).
   **Sauf avec le km d'un road book cité** (memoireducyclisme.fr,
   30/12/2026) : un nom sans km imprimé se place au km que le road book de
   l'étape lui donne, la note de chaque point citant la page et ce km.
   **Sauf un nom posé sur une graduation, dans la série 1969-1985**
   (décision de Cédric du 23/11/2026, issue #601) : sur ces profils,
   l'éditeur n'imprime pas le km d'un point quand il coïncide avec une
   graduation ronde — de 1969 à 1985, presque aucun km imprimé n'est un
   multiple de 10, alors que 17 à 38 par édition sont des multiples de 5
   (contre 8 à 22 multiples de 10 par édition à partir de 1987). Un nom
   dont la colonne tombe sur une graduation, mesurée à 0,5 km près contre
   deux graduations (règle 3), prend donc le km de cette graduation et se
   place comme les autres, avec « km de la graduation (règle 4) » dans sa
   note. Un nom « près de » une graduation, ou hors de cette série, reste
   non placé. **La série commence en 1952** (1960 d'abord, 1959 ajoutée le 03/12/2026, 1958 le 04/12/2026, 1957 le 07/12/2026, 1956 le 11/12/2026, 1955 le 13/12/2026, 1954 le 16/12/2026, 1953 le 17/12/2026, 1952 le 21/12/2026, 1951 le 24/12/2026) : sur les 506 km imprimés de
   la transcription de 1968, aucun n'est un multiple de 10, 25 sont des
   multiples de 5 (24/11/2026) ; en 1967, 3 sur 441, dont deux dans un
   groupe serré déjà noté douteux, et 25 multiples de 5 (25/11/2026) ; en
   1966, 0 sur 430, et 17 multiples de 5 (26/11/2026) ; en 1965, 0 sur
   368, et 16 multiples de 5 (27/11/2026) ; en 1964, 4 sur 410, dont deux
   lectures douteuses (« 80 ou 81 », « 180 ou 181 ») et deux arrivées posées
   sur la dernière graduation, et 46 multiples de 5 (28/11/2026) ; en
   1963, 0 sur 331, et 16 multiples de 5 (29/11/2026 ; le contre-la-montre
   d'Arbois, gradué tous les 5 km, n'imprime aucun km multiple de 5 : ses
   graduations de 5 comptent) ; en 1962, 0 sur 306, et 17 multiples de 5
   (30/11/2026 ; le contre-la-montre de Bourgoin, gradué tous les 5 km,
   n'imprime aucun km multiple de 5) ; en 1961, 3 sur 343, dont deux
   lectures douteuses (étape 2, rangée des km presque illisible) et une
   arrivée posée sur la dernière graduation, et 18 multiples de 5
   (01/12/2026) ; en 1960, 2 sur 493, une arrivée posée sur la dernière
   graduation (Paris) et un « 210ᵏ » imprimé (Les 4 Pavillons, 1960/9), et 24
   multiples de 5 (02/12/2026) ; en 1959, 3 sur 224, trois arrivées posées sur la
   dernière graduation (Rouen, La Rochelle, Saint-Gaudens), et 43 multiples de 5
   (03/12/2026 ; 56 % des noms n'y ont pas de km, souvent loin de toute
   graduation : seuls les noms à 0,5 km ou moins d'une graduation la prennent) ; en 1958,
   2 sur 268, une arrivée posée sur la dernière graduation (Brest) et un km imprimé sur le
   trait d'une limite de départements (La Chaussée), et 57 multiples de 5 (04/12/2026,
   recompte de l'audit Mireille ; le seuil de 0,5 km est inclusif : Malo-les-Bains,
   Blaye, Sainte-Marie-de-Campan et huit autres le prennent) ; en 1957, 0 sur
   334, et 52 multiples de 5 (05/12/2026 ; recompte approché de l'audit
   Mireille du 07/12 : 0 sur ≈ 314 lisibles, ≈ 45 multiples de 5) ; en 1956, 0 sur
   445, et 55 multiples de 5 (10/12/2026 ; recompte de l'audit Mireille : 0 sur
   445, 54 multiples de 5) ; en 1955, 0 sur 383, et 47 multiples de 5
   (13/12/2026) ; en 1954, 1 sur 591 (Langueux relu au km 221 le 28/12),
   l'arrivée d'Angers posée sur la dernière graduation (8), et 66 multiples de 5
   (16/12/2026, compte de l'audit Mireille ; l'étape 9, dont la rangée des km est
   illisible, n'en prend aucune) ; en 1953, 4 sur 469, quatre arrivées posées sur la
   dernière graduation (Caen, Cauterets, Saint-Étienne, Montluçon), et 57 multiples
   de 5 (17/12/2026 ; les étapes 8 et 22, dont la rangée des km est illisible, et les
   km 164 à 220 de l'étape 3 n'en prennent aucune) ; en 1952, 11 sur 576, deux
   arrivées posées sur la dernière graduation (Nancy, Toulouse) et neuf lectures dont la
   colonne tombe sur la graduation (le point y est donc le même), et 54 multiples de 5
   (21/12/2026 ; l'étape 23, Vichy → Paris, illisible à 1,3 px/km, n'en prend aucune) ; en
   1951, 0 sur 252 km imprimés, et 30 multiples de 5 hors arrivées (24/12/2026 ; l'éditeur n'imprime
   le km que sous une partie des colonnes, comme en 1959 : la graduation ne se prend
   que si les deux lectures mettent la colonne à 0,5 km ou moins)
   — le motif est le même, la règle s'y applique (la série commence donc en 1951). **Sauf sur un profil qui n'imprime aucun km sous ses
   noms** (axe gradué au km, contre-la-montre de Châteaulin et de Paris en
   1965, de Forest et de Paris en 1964, de Jambes et d'Angers en 1963, de Luçon et de Superbagnères en 1962, de Versailles en 1961, de Châteaulin et du Mont Ventoux en 1958, du circuit de Rouen-les-Essarts en 1956) : l'absence de km n'y signale pas une graduation, ses noms restent
   non placés. Avant de l'étendre à une
   autre édition, refaire ce compte.
   **Un km imprimé mais illisible n'est pas un nom sans km** : il reste
   non placé avec « km imprimé illisible », jamais « km de la graduation »
   (1968/4, km 205-230, audit Mireille).
   **Ni sur une rangée de km entièrement illisible** (1959/18 et 1959/22) :
   rien n'y dit qu'aucun km n'était imprimé sous un nom posé sur une
   graduation, il reste non placé (Villeneuve, 1959/18, audit Mireille). Sur
   une telle étape, l'exception des cols majeurs indispensables à la mesure
   vaut aussi pour un col dont le km imprimé est illisible, sa colonne
   mesurée à l'échelle et sa note disant « km lu sur la graduation » : le
   Galibier, l'Iseran et le Petit-Saint-Bernard (1959/18) donnent un sens au
   tracé du Lautaret à Aoste, qui sinon n'en aurait aucun.
   **Une arrivée sans km lisible se place quand même** : le lieu
   d'arrivée est certain, seul son km l'est moins. Son km est mesuré en
   fin d'axe et la note le dit (« km de fin d'axe mesuré et non lu ») ;
   la note d'étape le rappelle, puisque l'écart profil / reconstitution
   repose alors sur ce km mesuré (1963/3, 5, 12 ; 1962/1, 5, 19 : total
   coupé, illisible ou non imprimé, audit Mireille du 30/11/2026).
5. **Km strictement croissants** ; un nom présent deux fois dans une étape
   (Ettlingen 1987/3) se corrige sur la bonne occurrence, pas la première
   trouvée.
   **Un même nom imprimé deux fois à quelques km d'intervalle** (entrée et
   sortie de ville, « RONSE (RENAIX) » puis « RENAIX ») tombe au même point
   s'il est géocodé deux fois : le tronçon de 0 km pour 2 km ou plus au
   profil échappe au contrôle (Mons, Ronse, Douarnenez, Möhlin, Aulnay en
   1982, audit Mireille). Le dire dans la note d'étape, ou placer la
   seconde occurrence sur un lieu de sortie sourcé.
   **La première occurrence ne se pose pas non plus sur l'ancre de la
   seconde** : deux points confondus ne mesurent rien. La Roche-sur-Yon
   (1981/8, km 100 et 101,5) est deux fois au même point. Placer l'une des
   deux sur un lieu d'entrée ou de sortie sourcé, sinon le dire dans la
   note d'étape. Exception : un passage sur la ligne (règle 19).
   **« Près X » se traite d'une seule façon** : le bourg de X si la
   ligne droite vers les deux voisins tient dans le profil (+1 km), sinon
   non placé avec la note (Dompaire et Saint-Aignan placés, Saint-Méloir
   non placé, 1982).
   « Carrefour près X » et « Près X (carr. N …) » se traitent de même :
   le carrefour introuvable ne laisse pas le point non placé si le bourg
   de X tient dans le profil (Montfrin, Aigues-Mortes, Presles en 1974,
   audit Mireille).

## Placer les points

6. **Le bourg, pas le centre de la commune.** Le centroïde IGN ou le point
   d'une relation administrative peut tomber loin du village : Allemond
   (4 km), Asasp-Arros (le passage est au hameau d'Arros), Troo (2 km),
   Saint-Pierre-d'Entremont (3,6 km), Bastogne sur son arrondissement
   (9,2 km), Luxembourg au centre du pays (23 km). Huez : le point de la
   relation tombe dans la station de l'Alpe d'Huez — vérifier par
   **géocodage inverse** ; à défaut de nœud `place=village`, ancrer à
   l'église ou à la mairie, avec une note.
   **Un lieu corrigé se corrige dans toutes les éditions** : chercher son
   libellé dans tout `stage_itineraries.json` (et les notes « point de
   AAAA/n ») avant de cocher la reprise — Les Lucs-sur-Boulogne corrigé en
   1983/7, 2011/3 et 2018/2 était resté à l'ancien point en 1981/8 (audit
   Mireille, reprise #555). Un cimetière n'est pas une ancre : mairie ou
   église (Pont-de-Gennes, 1981/10).
7. **Homonymes : cohérence avec les voisins du profil.** Un point plus loin
   à vol d'oiseau de son voisin que le km du profil ne le permet est faux
   (Champigny-le-Sec au lieu de Souzay-Champigny, Marlhes pour Marlhoux,
   un ruisseau homonyme pour Canfranc).
8. **Jamais de commune de rattachement (`geocodeAs`) devinée** : une source
   ou rien (Villagrains 1988, Noyant-la-Plaine).
9. **Pas d'aller-retour dans une étape.** Un Tour ne va jamais rejoindre
   un point A pour revenir sur ses pas et tourner plus loin. Un point qui
   oblige le tracé à faire demi-tour est mal placé (homonyme, centre de
   commune, mauvais ordre) — le corriger, ou le retirer avec une note.
   Seules exceptions : les circuits finaux en boucle (Champs-Élysées,
   Bordeaux), déclarés par `circuit_km`.
   **Un point en cul-de-sac fait un aller-retour à lui seul** : circuit
   automobile, stade, zone de loisirs, sommet ou village en bout de route,
   placé en cours d'étape. Avant de le placer, regarder si la route le
   traverse ; sinon ne pas le router ou ne pas le placer, et noter la
   longueur reprise (Zolder, centre du paddock, 2,6 km, 1981/12b ; côte de
   Fieux, 0,8 km, 1980/11 ; côte de Cherave, 1,3 km, 2015/3).
   **Un « (près de) » de road book n'est pas un passage dans le bourg** : si
   le bourg fait un aller-retour ou un détour que les km n'expliquent pas,
   il reste non placé, la note citant le road book et la mesure (Bruniquel,
   cul-de-sac de 0,9 km, 2011/11 ; Le Villaret, aller-retour de 1,5 km,
   2018/10 ; Castelnau-le-Lez, 1956/15, hors de la N 113 que le road book
   fait suivre).
   **Avant de refuser un point pour un aller-retour, regarder où il
   se produit** : `--legs` nomme le point de demi-tour, pas forcément
   celui qu'on vient d'ajouter. La Côte des Égats (1991/17) a été
   refusée pour un aller-retour qui se faisait à Quet-en-Beaumont, au
   centre de sa commune — Quet à sa mairie, les deux se placent. Même
   chose pour un refus « tronçon suspect » : le refaire tester après
   tout autre changement de l'étape (Chevigny, 1991/3, refusé pour un
   tronçon vers un point retiré ensuite ; Marlioz et Génissiat, 2002/18,
   refusés pour leur distance à une côte mal placée puis retirée).
   `check-itineraries --legs` les signale (« aller-retour à … », dès 1 km
   de route reprise en sens inverse) ; « incertain » quand un point non
   placé est sauté — le placer ou l'expliquer.
10. **Retirer un point, c'est supprimer `lat`, `lon` et `how`**, pas
    seulement passer `confidence` à `non-place` : sinon il reste tracé et
    routé (Le Champ du Feu, La Forêt-le-Roi — test d'invariant dans
    `test/placeSearch.test.js`).
    L'inverse aussi : **placer à la main un point que le géocodeur avait
    laissé, c'est retirer son `confidence: non-place`** (20 points de
    1998, trouvés par ce même test).

## Contrôler avant la PR

11. `node scripts/check-itineraries.js --write --legs <année>` (ou
    `<année>/<étape>`). **Chaque tronçon suspect est trié avant la PR** :
    corrigé, ou justifié par une note. Une ligne droite plus longue que le
    profil (+1 km) est toujours une erreur, de km ou de position. Un
    tronçon routé nettement plus court que le profil se trie aussi :
    `audit-curation.js` ne le signale pas, il faut lire la sortie de
    `--legs` (huit tronçons courts sans note en 1955, trouvés au
    quatrième audit Mireille, dont La Chaussée placée à une halte
    ferroviaire au lieu du hameau sur la route).
    Avant d'écrire « km imprimé en limite de commune » ou « mairie
    essayée sans gain », relire le chiffre contre la colonne voisine et
    l'ancre de `stage_towns.json` contre le nom imprimé : en 1983/10 toute
    une série était décalée d'un cran, en 1983/7 l'arrivée de
    Saint-Pierre-d'Oléron était l'ancre « Île d'Oléron », tombée dans la
    commune voisine (audit Mireille).
    « Le profil compte court » ne s'écrit sur une ligne droite qu'après
    un géocodage inverse des deux points : en 1954, cinq des dix-neuf
    lignes droites notées ainsi venaient d'un centroïde de commune
    (La Haye, Courcouronnes), d'un homonyme (Le Hameau d'Idron pour
    celui de Pau) ou d'une étiquette rattachée au mauvais nom
    (Meteren pour Bailleul) — audit Mireille du 16/12/2026.
    **Une ligne droite qui part d'une côte rattachée à sa commune ne mesure
    aucun tronçon** : le point n'est pas routé. La note cite le tronçon que
    le contrôle mesure (entre les points routés qui l'encadrent) et la
    distance à laquelle il passe du centre de la commune (six tronçons de
    plus de 3 km, 1990-1997, #1068, 28/12/2026).
12. **Le contrôle ne voit pas tout** : un km décalé de 1 km n'est jamais
    signalé, de 2 km une fois sur cinq. La relecture contre l'image reste
    obligatoire ; « dans la tolérance » ne prouve pas la transcription.
13. **L'écart s'affiche, il ne se masque pas** (CLAUDE.md, règle 12) :
    une étape hors tolérance après correction reste hors tolérance, avec
    sa cause dans la note d'étape. BRouter renvoie parfois 403 : le
    contrôle attend puis s'arrête, à relancer plus tard (#1197). Un tronçon
    que sa carte refuse reste routé en voiture, jamais caché.
    **La note cite l'écart affiché** (#1147) : la page publie l'écart du
    tracé (`EFTrace.ecartAffiche`), pas celui de `route_check`. Quand les
    deux ne donnent pas le même verdict, la note donne les deux chiffres ;
    après un point déplacé ou ajouté, l'étape est remesurée et ses chiffres
    repris. `audit-curation.js` signale `ecartAffiche` et `perime`.
    **Un « Hors tolérance (x %) » se met à jour avec l'étape** : `x` est le
    chiffre actuel du contrôle ou de la page, et l'étape en est vraiment
    hors (1994/10 disait −5,4 % pour −2,3 % réels) ; un ancien chiffre se
    cite après l'actuel (« −6,3 %…, −10,7 % avant »).
    **Limite de `perime`** : il compare seulement le nombre de tronçons et le
    km contrôlés. Un point déplacé (`lat`/`lon` changés, même km) ne se voit
    pas : après un déplacement, relancer
    `check-itineraries.js --write --legs <année>/<étape>` sans attendre de
    signalement.
    **Le tronçon qui part du km 0 n'est pas mesuré** (`routablePoints` écarte
    le point du km 0) : il n'explique aucun écart et ne se cite pas comme
    cause (1952, notes reprises à l'audit du 22/12/2026).

## Vérifier un point placé

14. **L'altitude du profil est un témoin.** **La cote est celle de la colonne du
    nom** : sur les profils serrés, la cote d'une colonne voisine sans nom
    se lit à sa place, et « pas d'altitude imprimée » s'écrit à tort.
    Zoomer la colonne avant l'un comme l'autre (1952 : une quinzaine de
    cotes reprises à l'audit du 23/12/2026, Le Châble lu 487 pour 667).
    **Un désaccord de la double lecture se tranche sur l'image et contre le
    relief, même quand les deux lectures s'accordent** : elles viennent du
    même modèle et prennent souvent ensemble la cote de la colonne voisine
    (1952 et 1951, 25/12/2026 : Valenciennes, Bray, Binche, Saint-Angel).
    Chiffre ambigu sur l'image : la valeur transcrite reste. Chaque nom du profil porte son
    altitude : la comparer au relief (MNT) du point placé. Un écart de
    plus de 100 m trahit le mauvais lieu — Saint-Pierre-d'Entremont à
    983 m pour 650 imprimés, Aime à 895 pour 680, La Giettaz à 1 304 pour
    1 080, et « Chaumeil (village) » à 630 pour 530 : ce dernier n’était
    vraisemblablement pas le village (relecture 1987).
    **Avant de conclure à un écart de la source, relire le chiffre et le
    situer sur la courbe** : Recoules-Prévinquières et Lapanouse (1984/14),
    transcrits 820 et 830, étaient imprimés 620 et 630 ; le centre de la
    commune, jugé bon par erreur sur ce témoin, cachait la vraie position.
    **Deux cas à ne pas confondre** (audit 1978) : si la courbe elle-même
    reste à l'altitude imprimée autour du lieu (Lourdios, 1978/10 : courbe
    plate vers 337 m, village à 443), c'est la source qui dévie, le point
    se garde avec cette note ; si la courbe culmine à l'altitude imprimée
    au-dessus d'un village situé plus bas (Remonot 900 pour 764, Chavonne
    180 pour 76, Chardonne 810 pour 609), le passage est au-dessus du lieu
    et le point se retire. « Chiffre vraisemblablement fautif » ne s'écrit
    qu'après avoir regardé la courbe.
    **Avant de retirer pour un passage au-dessus du village, sonder le
    relief** (audit 1976) : Corbeilles, 198 m imprimés au sommet d'une
    pointe de la courbe, était retiré alors que le Gâtinais ne dépasse pas
    96 m alentour — aucun passage à 198 m n'existe, c'est la source qui
    dévie et le point se garde. Le relief doit **atteindre** l'altitude
    imprimée, pas l'approcher : Villemur-sur-Tarn (1975/12), 198 m imprimés,
    retiré alors que rien ne dépasse 189 m à 2,5 km — et la courbe n'y
    culminait pas, elle montait vers Le Born, gardé pour la même raison
    (audit Mireille). Et **la cote se relit contre ses voisines avant de retirer** :
    Saint-Cyr-les-Colons (1968/21), retiré pour « 377 m » (275 au MNT),
    était imprimé 277 — la pointe de la courbe était au niveau du
    carrefour voisin à 284 m (audit Mireille). **Il n'y a pas de cas « à la
    limite »** : un écart de plus de 100 m se tranche toujours entre la
    source qui dévie (courbe qui ne culmine pas au nom, ou relief qui
    n'atteint pas la cote : point gardé) et le passage au-dessus du lieu
    (relief qui atteint la cote : point retiré) — 1967, cinq notes « à la
    limite de la tolérance » refusées à l'audit. À l'inverse, **un village perché au-dessus
    de la route** (Canaveilles, 937 m au MNT pour 920 imprimés, la N 116
    en contrebas) se place sur la route, au lieu imprimé quand il existe
    (Canaveilles-les-Bains) : posé au village, il faisait un aller-retour
    de 3,1 km (règle 24).
    **Mesurer l'altitude au point stocké**, pas au centre que renvoie
    une nouvelle recherche Nominatim : en 1988, sept côtes notées « au
    pied » l'étaient pour le centroïde administratif, alors que le point
    stocké était à l'altitude du sommet (Saint-Romain, 420 m pour 415).
    **Un point par requête, jamais un lot de points dispersés** : la
    Géoplateforme dégrade la résolution du MNT quand la requête porte sur
    beaucoup de points étalés (vérifié en 2001 : Pla d'Adet à 1 622 m seul,
    1 599 dans un lot de 40 points étalés sur quelques centaines de km,
    1 451 dans un lot de 100). Sur un tracé continu, l'effet reste sous 2 m (300 points sur
    120 km). Un contrôle d'altitude d'édition entière par lot donne donc de
    faux écarts — et en masque de vrais.
    **Hors de France, la Géoplateforme ne mesure pas** : elle renvoie
    −99999 en Belgique et aux Pays-Bas, 0 au centre du Luxembourg (2006/3).
    Le témoin y est EU-DEM (opentopodata `eudem25m`), un point par requête.
    **Un point sur un tunnel se mesure aux portails** : le MNT au point
    mesure le rocher au-dessus (Grand Tunnel, 2015/20 : 1 465 m au point,
    1 281 et 1 288 aux portails pour 1 320 imprimés) — le point avait été
    refusé à tort.
    **Un décalage constant sur tout un profil vient de l'échelle de la
    source** : en 1972/10, Castres (« 10 m » pour 173), Brassac, Oulès,
    Moulin-Mage et Murat-sur-Vèbre sont tous 160 à 180 m au-dessus de
    l'imprimé — les points se gardent, la note d'étape le dit ; on ne
    retire pas un point pour un écart que tous ses voisins partagent.
    Sur un tel profil, **la recherche bornée se relance sans filtre
    d'altitude** (ou avec le décalage appliqué) : Lacaune (798 m pour
    620 imprimés) y avait été déclarée introuvable (audit Mireille).
    **Un filtre d'altitude de recherche n'écarte pas un nom exact** : la
    recherche bornée garde ses candidats à ±40 m de l'imprimé, mais un
    candidat qui porte exactement le nom imprimé et tient dans le profil
    passe par le test de cette règle (écart sous 100 m, ou relief qui
    atteint la cote), pas par le filtre. En 1974, le Pas du Portel
    (497 m pour 417) et Noidant-Chatenoy (425 m pour un « 130 »
    impossible) avaient été notés « aucun lieu compatible » (audit
    Mireille).
    **Avant une lecture payante, trier gratuitement** :
    `audit-curation.js <année> --alti --seuil 40` liste les colonnes à
    regarder sur l'image. Mesuré sur 1952 avant correction (26/12/2026) :
    sur les 7 erreurs de cote connues, 5 portent sur un point placé ; à
    100 m, aucune n'est signalée ; à 40 m, 3 sur 5, pour
    35 signalements sur 514 points. Le seuil de 40 m ne sert qu'à choisir
    quoi relire : il ne déplace ni ne retire aucun point.
15. **Commune nouvelle : le village, pas la commune fusionnée.** Le centre
    de Salignac-Eyvigues tombait vers Eyvigues, 3,8 km du village de
    Salignac nommé par le profil (1987/12, aller-retour de 5 km) ;
    Beynac-et-Cazenac, Aime-la-Plagne, Asasp-Arros : même piège. La
    mairie d'une commune fusionnée aussi : celle de
    Boueilh-Boueilho-Lasque est à Boueilh, 2,1 km du hameau de Boueilho
    nommé par le profil (1955/19) ; la règle 17 ne s'applique qu'au lieu
    nommé. **Le centre officiel d'une commune nouvelle n'est pas la ville
    dont elle a gardé le nom** : depuis 2019, celui des Sables-d'Olonne tombe
    à Olonne-sur-Mer, à 3,5 km (audit de 1947, présent aussi en 1949, 1993,
    2005, 2011 et 2018). Géocodage inverse : l'ancienne commune (`oldcity`)
    doit être celle que la source nomme.
16. **Trier sur un passage BRouter, pas sur la voiture.** Un BRouter
    auto-hébergé (`ETAPEFORGE_BROUTER=http://127.0.0.1:17777/brouter`,
    tuiles `segments4` de brouter.de, profil `fastbike` de la même
    version) n'a renvoyé aucun 403 ni aucun repli voiture sur deux contrôles
    complets de 1997 (21/10/2026), de quelques minutes chacun. Avant #1197,
    un 403 faisait router en voiture : 1992 passait de 10 étapes hors
    tolérance à 6, et ses allers-retours changeaient. Pour comparer
    volontairement à la voiture : `check-itineraries.js --voiture` (sans
    écriture) ; un aller-retour qui n'apparaît qu'en voiture se note comme
    tel.
17. **Un aller-retour ou un tronçon suspect sur un point de commune :
    essayer la mairie avant d'écrire « traversée » ou « laissé tel
    quel ».** Pas seulement pour les allers-retours : Tourrettes-sur-Loup
    (1993/12), « entre les centres, laissé tel quel », était à 2,4 km de
    sa mairie — placé là, le tronçon suspect disparaît. Labrit, Langerwehe, Felletin et Varize
    (1992) étaient notés « traversée de bourg » : placés à leur mairie
    (Nominatim `amenity=townhall`), l'aller-retour disparaît. La note
    n'est juste que si l'aller-retour reste avec le point sur la mairie
    (Zumaia).
18. **Relire tout le profil de chaque étape, nom par nom, contre la
    transcription — pas seulement autour des tronçons suspects.** En
    1994, 11 noms omis étaient dans des étapes sans aucun tronçon
    suspect (relecture adverse). Pour un tronçon suspect, relire
    d'abord le profil entre ses deux points. Le premier suspect est un nom imprimé mais omis à la
    transcription — Mornex, Montigaud, Frappe, Côte de Point B. (1992).
    Une arrivée imprimée avec son adresse (« Boulevard du Centenaire »,
    « avenue de la Zurriola ») est une source : la placer là, pas au
    centre-ville.
    Un nom de sprint imprimé à côté d'une ville n'est pas un lieu :
    « Hewlett-Packard » (Eybens, 1987/20), « Schwaben Bräu » (1987/3) sont
    des sponsors. Un « 1er passage » imprimé avant l'arrivée annonce un
    circuit final, comme une entrée de ville (règle 19 ; Berlin et
    Stuttgart, 1987/1 et 1987/3).
    **Comparer chaque étape à son road book avant de la dire finie**
    (1979-1980, 30/12/2026) : km par km et nom par nom. La comparaison a
    trouvé des dizaines de noms absents dont l'ajout ramène des étapes dans
    la tolérance (1979/7, 1980/21). **Quand l'image du profil et le road
    book se contredisent, l'imprimé du profil reste** (libellé et km) et la
    note donne les deux valeurs : « Côte de Perrières » imprimée, « Côte de
    Serrières » au road book (1980/19) ; Montpeyroux imprimé au km 148, où
    le road book met Arboras, et Montpeyroux au km 151,5 (1980/14) — même si
    la géométrie penche pour le road book. Un nom ajouté ne prend que le km
    que le road book imprime pour lui : un lieu cité sans km (note de
    parcours modifié) ne se place pas.
19. **Une entrée de ville imprimée annonce un circuit final.** « Bordeaux
    - entrée » au km 184,5 (1993/18) : l'arrivée est 16 km plus loin sur
    un circuit — `circuit_km` au km de l'entrée, sinon le circuit fausse
    la mesure et compense un vrai écart ailleurs. Repère appliqué à partir de 1991 (1994/14 Montpellier, non
    déclaré pour la raison notée, et 1996/5 Besançon, triés avant, sont à
    revoir) :
    6 km ou plus entre l’entrée et l’arrivée (Pau 1995/16 : 6 km). En
    deçà, l'entrée reste un point de passage (non déclarée en 1991 :
    Argentan, Alençon, Castres, Aix-les-Bains, Mâcon). Ce seuil vise une
    « entrée » : un « 1er passage » imprimé (règle 18) annonce un circuit
    sans seuil (1985/2, 1985/5, 2024/2, 1984/1, 5, 12, 14 ; 2018/10 fait
    exception).
    Une **entrée imprimée sans nom de lieu** (« (entrée du circuit) »,
    Fleurance 1975/9a) suivie de passages sur la ligne prend quand même
    `circuit_km` : au km de l'entrée, pas du 1er passage (audit Mireille).
    **Un « 1er passage sur la ligne » prend le point de l'arrivée**, posé
    à la main : laissé au géocodeur, celui de Châteaulin (1982/8) tombait à
    Dinéault, 9,7 km plus loin, et faisait passer l'étape « ok » (audit
    Mireille). Même chose pour une arrivée imprimée au point du départ
    (prologue de Binningen, 1982/0, qui tombait sur l'ancre de Bâle).
    **La transcription ne s'arrête pas au 1er passage** : après lui, ajouter
    le point d'arrivée au km d'arrivée, à la ligne (même point), et décrire le
    circuit dans sa note. Dix étapes s'arrêtaient là et se présentaient comme
    entières (#1142 ; test `test/arriveeFinale.test.js`).
    **Une boucle finale non imprimée** (Mouscron, 1982/4 : 15,5 km au
    profil après le dernier point, 2,7 à vol d'oiseau) ne se déclare pas en
    `circuit_km` sans km d'entrée imprimé : l'écart s'affiche, avec la boucle
    pour cause dans la note d'étape.
20. **Avant d'accuser la transcription — ou d'écrire « cause non
    établie » —, comparer au routage voiture (`--voiture`).** Pontorson → Précey
    (1993/4), noté « cause non établie », faisait 12,8 km en voiture pour
    12 au profil.
    BRouter (vélo) évite certaines routes (tunnels, routes de gorges) :
    Roussillon → Le Chaudan, 44 km en vélo, 13,5 en voiture pour 14 au
    profil (1993/12). Si OSRM colle au profil, c'est le routeur — le
    noter, ne pas déplacer les points.

21. **Un lieu-dit que Nominatim connaît se place, il ne se rattache pas.**
    Rattaché à sa commune (`geocodeAs`), un lieu-dit n'est pas routé :
    le Pont de Normandie (1995/4, +15,5 %) et le Col de Soudet (1995/16,
    −23,2 %) faussaient toute l'étape. Le rattachement est réservé au
    lieu introuvable, au lieu en bout de route (Cap Fréhel), qui
    créerait un aller-retour, et au lieu que Nominatim ne connaît que
    par un centre administratif (Bonneval-Tarentaise). **Appliquer la
    règle à tous les rattachements de l'édition**, pas seulement à ceux
    qui sautent aux yeux : en 1995, 11 de plus en relecture. **Côtes et
    cols compris** : une côte rattachée au centre de sa commune alors
    que son hameau ou son sommet est connu n'est pas routée (1996 :
    Saint-Anastaise, Mont de l'Enclus, Fiolaz, Senoy) ; un col écarté
    pour homonymie se retrouve en cherchant avec le département (Col du
    Rousset, Drôme). **Deux contrôles avant de placer** (33.15) : le nom
    renvoyé est bien celui cherché (« Thier de Theux » n'est pas
    « Mont-Theux ») ; pour une côte, l'altitude MNT du point est celle
    du sommet imprimé — un hameau au bord de l'eau (Hallembaye,
    Pourville) est le pied de la côte, pas son sommet. Pour un col, le
    type de l'objet renvoyé est `mountain_pass` : « Col de la core »
    (2011/14) était un terrain de loisirs (`leisure=pitch`) à 0,5 km et
    67 m au-dessus du col.
    **Chercher borné autour des voisins** (`viewbox` des deux points
    voisins, `bounded=1`) avant de conclure « introuvable » : un nom
    courant (Don, L'Étoile, Le Calvaire, Blanzy) se noie sous ses
    homonymes dans une recherche globale — onze lieux de 1991 n’étaient
    trouvés qu'ainsi. Essayer aussi la variante d'orthographe (Pallud /
    Palud, Pongivart / Pontgivart, Cazaux / Cazeaux, Monpach / Mompach,
    Pétrou / Peyrou, Gévaudaz / Gevoudaz, Pierrepin / Pierre-Pin, Perthus / Pertus ; sur les profils de 1967-1976, aux lettres de 3 px, **le G se lit comme un C et le H comme un N**, et en 1967 le B comme un S (« Sédarrides » = Bédarrides) et le É comme un I (« Miraco » = Méracq, audit Mireille) : « Loncré », « Les Carrigues » et « Noster » (1970) étaient Longré, Les Garrigues et Hostert, déclarés introuvables avant l'audit Mireille — le col du Perthus de 2011/9, noté
    « inconnu de Nominatim », y est sous « Col du Pertus »). Un lieu-dit que Nominatim ne connaît que par son
    arrêt de bus ou un poteau homonyme sur la route (Lavey 1991, La
    Fresquière et Basse-Plaine 1989) se place sur cet arrêt, altitude
    contrôlée. **Relire les vias curées de `historic_routes.json` pour l'étape**
    avant de conclure « introuvable » ou « non sourcé » : en 2002, les Bois
    de Serves, la Badourade et l'arrivée de La Plagne y étaient déjà
    placés et sourcés (Epic 28.7). **« Un tronçon suspect ne fait pas
    refuser un lieu » vaut dans la marge du test d'invariant** (ligne droite
    au plus le profil + 3 km, `test/placeSearch.test.js`) : au-delà, le lieu
    existant reste non placé, sa note cite la distance et la cause établie
    (1956/14 : col de la Fénille à 7,5 km de Lacabarède pour 4, Courniou à
    10,6 pour 7, la source répartissant mal ses km — 16,5 km en voiture
    pour 12 de Lacabarède à Saint-Pons ; audit Mireille du 12/12/2026).
    **La marge se calcule contre le voisin que retient le test**, pas contre
    le voisin imprimé : `test/placeSearch.test.js` ignore une côte
    rattachée à sa commune (`geocodeAs`) ; Anglefort (1984/21) avait été
    écarté pour 5,7 km depuis la côte de Seyssel « pour 2 », alors que la
    côte est posée sur Seyssel (km 194) : 5,7 km pour 6, le bourg tient
    (audit Mireille du 13/12/2026).
    Le nom alternatif OSM (`alt_name`) d'une voie peut porter le nom de la côte : « Côte de Bohissau » (2015/3) était l'`alt_name` de la voie Bousalle, notée « nom non confirmé » avant l'audit. Et un tronçon suspect ne fait pas refuser un lieu qui
    existe : il se note (règle 11 ; Bray, Berdorf 1989).

    **Une passe de placement automatique ne prouve pas le nom** — celle de
    `geocode-itineraries.js` comprise : la « Côte de Thorigny » (1982/20)
    était le « Bois de la Côte » de Fleurigny. Une recherche bornée qui
    prend le premier candidat compatible avec les
    voisins et l'altitude a placé La Houga sur le lieu-dit « La Jalousie »
    et Bas-Mornex sur Mornex (1984). Comparer le nom renvoyé au nom cherché
    pour chaque point, et le relire par géocodage inverse, avant de compter
    le point comme placé ; la compatibilité géométrique ne suffit pas.
    Un point laissé `confidence: ambigu` par le géocodeur se relit par
    géocodage inverse avant d'être gardé : en 1981, Villagrains tombait sur
    une route de Cabanac et Auneau à Aunay-sous-Auneau (audit Mireille).
    La classe OSM du candidat se lit dans le cache du géocodeur : en 1980,
    Gripp tombait sur la rivière « L'Adour de Gripp », Sylvéréal sur un
    canal, Anéran sur le centroïde de sa commune nouvelle. Une note « non
    placé » nomme ce qui a été essayé ; « aucun lieu de ce nom compatible »
    ne vaut qu'après la recherche bornée (5 faux négatifs sur 6 sondés en
    1980, audit Mireille).
    Avant d'écrire « introuvable », chercher aussi le libellé et ses
    variantes composées dans tout le fichier : Bonneval-les-Bains était déjà
    placé en 1984/19 et 2018/11 quand « Bonneval (près) » a été déclaré
    introuvable en 1979 (audit Mireille).
    **Chercher le nom seul et ses orthographes locales** (audit 1977) : une
    recherche sur « Hacquegnies (carrefour N60-N58) » ne trouve rien,
    « Hacquegnies » si ; Endarlaza s'écrit Endarlatsa, Arrayoz Arraioz
    (basque). Un « carrefour » qui porte un nom de lieu-dit (Jauge,
    Pierroton, 1977/5a) se cherche par ce nom, il n'est pas « sans lieu
    cherchable ».
    **En Flandre, chercher la forme néerlandaise** du nom imprimé en
    français (1973/2b : Alost = Aalst, « Herdesem » = Herdersem,
    « Hamme-s/Durme » = Hamme) — et l'homonyme compatible avec les
    voisins : « Saint-Gillis » était Sint-Gillis-bij-Dendermonde, au sud,
    pas Sint-Gillis-Waas, au nord de Sint-Niklaas (règle 7).
    **Un carrefour numéroté se cherche au croisement des routes** (BD
    TOPO, couche `troncon_de_route`, extrémité commune des tronçons des
    deux numéros) : une nationale de 1973 porte souvent aujourd'hui le
    numéro départemental (réforme de 1972) ; le dire dans la note, et
    garder le carrefour non placé quand aucun croisement des deux
    numéros n'existe plus. Les nationales déclassées en 2006 ont souvent
    pris un numéro à préfixe 8xx, 9xx ou 10xx, ou un suffixe (D 106.4) :
    en 1955, les carrefours des N 6, N 117, N 134 et N 644 sont aux
    croisements actuels des D 1006, D 817, D 834 et D 944 (correspondances
    déduites de la géométrie, non sourcées, #860). Comparer les
    seuls chiffres, ou « 9 » + numéro, a fait écrire « n'existe plus »
    pour trois carrefours de 1955 qui existaient (8/133, 19/20, 22/152,
    audit Mireille du 14/12/2026) : chercher par la géométrie, toutes
    routes numérotées croisant celle dont on est sûr, et noter le numéro
    actuel comme déduit.
    **« Carrefour D n / V.O. de X »** se cherche au croisement de la D n avec
    la voie nommée « route de X » (BD TOPO, `nom_collaboratif_gauche`) :
    1980/11, D 232 × route de Fieux, 2,9 km de Francescas pour 3 (#1067).
    **Une recherche bornée a trois issues, le motif dit laquelle** :
    requête échouée (refus 429 ou 629 de Nominatim, délai : à refaire,
    jamais « aucun lieu ») ; lieu du nom existant mais incompatible avec
    les voisins (citer les distances : lecture du nom ou du km à refaire,
    règle 23) ; aucun lieu de ce nom. Reprise 1990-2025 (issue #764) : 7
    motifs sur 10 sondés par l'audit Mireille mélangeaient ces cas.
    **Le hameau éponyme d'une côte n'est pas la côte quand il est au
    pied** : Raujolles (1995/13, 362 m pour 500 imprimés), Pont de Bonne
    (1995/8, 187 m pour 250) ; un sommet sans nom ne se place pas (règle
    14), la côte reste non placée avec cette mesure.

22. **Vérifier le départ et l'arrivée de chaque étape avant le reste.**
    Le dernier point doit être l'arrivée : 1979/13 s'arrêtait au col du
    Ménil (km 182) alors que le profil imprime trois noms de plus jusqu'au
    Ballon d'Alsace (km 204), et le récit annonçait l'arrivée au col
    (26/12/2026). Après la transcription, relire le bord droit de l'image.
    Une ville-étape devenue commune déléguée n'est plus dans l'index IGN
    des communes, et `stage_towns.json` peut n'en avoir aucune position
    (Vire, Vire Normandie, 1997) : le géocodeur prend alors le premier
    candidat Nominatim, ici un homonyme à 17 km. Il sert ensuite de repère
    au point suivant, et toute l'étape décroche (1997/3 : 5 villes non
    placées). Placer la ville à sa mairie (règle 17), puis relancer.
    **Un point repris d'une autre édition se revérifie pour l'époque** :
    le « point de 2013/7 » de Montpellier est l'hôtel de ville de
    Port-Marianne, construit en 2011 ; repris en 1980, il faussait une
    arrivée et faisait refuser La Paillade (audit Mireille).
    **L'ancre d'arrivée de `stage_towns.json` se compare au nom imprimé**
    (1968) : « Canet-Plage » tombait à Perpignan, « Paris / Piste
    municipale de Vincennes » au centre de Paris, « Sallanches-Cordon » à
    Sallanches (918 m au MNT à Cordon pour 975 imprimés) — chacune faisait
    refuser l'avant-dernier point (Saint-Cyprien-Plage, Saint-Maur).
    **L'ancre peut être un homonyme de relief** : « Serre Chevalier » tombait
    au sommet (2 481 m) et non à la station, et l'arrivée de 1986 au col du
    Granon y était posée, à 4,8 km de Briançon pour 17,5 au profil. Mesurer
    l'altitude de l'ancre, et chercher les points `how: stage_towns` qui la
    recopient (#1068).
23. **Un point qu'aucun voisin ne laisse placer est d'abord une lecture
    à refaire.** « Lure » (1997/18), à 21 km à vol d'oiseau de son voisin
    pour 8,5 au profil, était « Luze » sur l'agrandissement. Relire le nom
    au zoom ×9 avant de conclure à un profil contradictoire.
24. **Un « ok » obtenu avec un aller-retour n'est pas un ok.** Le
    kilométrage d'un aller-retour compte deux fois et comble un détour
    réel que le tracé n'a pas : 1997/14 passait à −0,6 % avec 5,3 km
    repris à La Perrière ; le point corrigé (village, pas centre de
    commune), l'étape tombe à −7,3 %, et l'écart vient d'un détour de
    vallée que le profil ne nomme pas. 1997/18 : −2,4 % avec l'aller-retour
    au col du Ballon d'Alsace, −5,3 % sans. Corriger tous les
    allers-retours **avant** de lire l'écart, et noter la cause du nouvel
    écart, jamais garder le point fautif parce qu'il « tombe juste ».
    L'altitude imprimée aide à placer un sommet : 1 060 m au Ballon
    d'Alsace désignaient la jonction sous le col (1 082 m), pas le col
    (1 171 m) ; 2 004 m à Courchevel, l'altiport, pas le centre.
    **Ni un « ok » obtenu par compensation** : en 1958/20, un détour
    moderne (Chorges → Le Lauzet, +13 km autour de la retenue de
    Serre-Ponçon) compensait l'Izoard sauté (−20 km) et l'étape passait à
    −4,7 % ; Izoard placé, elle sort à +6,2 %, cause notée. Lire les
    tronçons suspects d'une étape « ok », pas seulement son total.
    **Ni un « ok » obtenu sur une partie seulement** : en 1953/3, Leuze →
    Lille n'a aucun point intermédiaire (km illisibles, 44 km routés pour
    67) ; l'étape sortait à −1,1 %, mais le reste fait +13,0 %. Quand un
    long tronçon est sans point, chiffrer l'écart du reste dans la note
    (audit Mireille du 17/12/2026).
    **Un point corrigé rouvre les rejets de ses voisins** : un homonyme
    (Épinay-sous-Sénart pour Épinay-sur-Orge, 1958/24) avait fait rejeter
    Bièvres, juste, par la recherche bornée ; après la correction, relancer
    le géocodage des voisins rejetés (audit Mireille du 04/12/2026).
25. **Le départ (km 0) n'est jamais contrôlé : le vérifier à la main.**
    `check-itineraries --legs` ne mesure pas le premier tronçon (départ
    fictif, zone neutralisée) et le géocodeur laisse 10 km de marge au
    point suivant : une ville de départ posée au centre IGN de sa commune
    passe donc inaperçue. En 2000, Bagnères-de-Bigorre était à 7,9 km au
    sud de sa mairie, Limoges à 4,1 km, Avignon à 3,7 (audit de l'édition).
    Comparer chaque départ à sa mairie (géocodage inverse), et la ligne
    droite départ → premier point au km du profil ; au-delà de 2 km de
    la mairie, placer le départ à la mairie avec une note.
    Si la ligne droite départ → premier point dépasse le km du profil, le
    km 0 réel est hors de la ville (départ fictif après un défilé) : le
    noter dans l'étape, et ne pas placer le départ quand l'écart dépasse
    la marge du départ (Lyon 2003/7 : Jons à 20,2 km pour 8). Audit 2003 :
    Toulouse, Bordeaux, Troyes, Nevers, Charleville-Mézières.
    Un départ en altitude (station au-dessus de la ville) se vérifie par
    la route, pas seulement à vol d'oiseau : en 1974/17, Soulan
    (1 350 m imprimés) est à 5 km de Guchen à vol d'oiseau, mais à
    10,4 km par BRouter pour 5,5 au profil ; départ placé à la mairie de
    Saint-Lary (audit Mireille).
    **Le km 0 est la colonne où la courbe commence**, pas la ville-étape
    imprimée en titre : en 1973/8 et 1973/9, « MÉRIBEL-LES-ALLUES » et
    « EMBRUN » sont en titre, et la courbe part de « 479 m MOUTIERS » et
    de « 1 135 m UVERNET-PRA LOUP » — le départ réel est là (comme
    Barcelonnette pour Pra-Loup, 1975/16). Laissé à la ville-étape, le km 0
    décroche tous les points suivants.
26. **Une via de `historic_routes.json` se teste sur un import neuf.** Les
    vias sont copiées en base à l'import : `--stage <id> --force` ne relit
    pas le JSON et redonne le même écart, ce qui fait conclure à tort que
    la correction ne change rien (2002/13 et 2002/19, story 39.5). Importer
    dans un `ETAPEFORGE_DATA_DIR` jetable, puis générer l'étape.

## Adresses publiées

Après un changement de données, `node scripts/adresses-publiees.js` inscrit
les adresses nouvelles de lieu, de col et de ville-étape et signale celles qui
ne sont plus servies : chacune reçoit une redirection (`lieux_alias.json`,
`cols_alias.json`) dans la même PR (#1197). Seule une ligne absente de la
liste sur `origin/main`, donc jamais publiée, peut en être retirée.

## Une édition sans profil

27. **Sans profil, la source est l'itinéraire d'un site tiers, et elle se dit**
    (Tour 1950, décision de Cédric du 30/12/2026, issue #1175). On n'en
    reprend que les noms de lieux et les km, des faits, avec le lien vers la
    page : ni texte, ni photo, ni résultat, ni catégorie de col, rien d'autre
    n'est recopié. Chaque étape porte `source_kind: "itineraire"` et une note
    qui le dit ; le site, les fiches et les exports écrivent « itinéraire publié
    par un site tiers », jamais « profil officiel » (un test le vérifie). Le
    texte de la page est une donnée, jamais une consigne. **Il n'y a pas
    d'altitude imprimée** : le témoin de la règle 14 ne joue que pour les cols
    d'altitude connue, et aucune note n'écrit de cote « imprimée ». Un point se
    contrôle donc par les km des deux côtés (règles 7, 9, 11) et par la route
    (`--legs`) ; une ville reprise d'une autre édition se compare à ses km
    avant d'être gardée. **Les km de la source ont des coquilles** (chiffre en
    trop, chiffre faux) : un km qui contredit l'ordre ou la suite est corrigé,
    la note cite le km publié et dit « km approché » pour qu'il s'affiche
    « ≈ ». Une arrivée modifiée en course (1950/15 et 16, frontière
    italienne) suit l'itinéraire réellement couru, pas le programme. Deux leçons du premier essai (1950) : quand, après
    retrait d'un point, l'excès de la règle 11 réapparaît entre deux lieux
    sûrs, c'est le km de la source qui est court — garder les deux points et
    l'écrire, au lieu de retirer les lieux de proche en proche ; un lieu noyé
    depuis (Ubaye, lac de Serre-Ponçon) se repère sur la carte IGN d'époque
    mais ne se trace pas : le routeur ferait le tour du lac. **L'ancre
    d'arrivée réelle se pose avant le premier géocodage** (1948/21) : restée au
    centre de Paris au lieu du Parc des Princes, elle a fait refuser
    Versailles, Boulogne et les lieux voisins comme « trop loin de
    l'arrivée ».

28. **Un motif de non-placement cite le candidat testé** (audit de 1950). Il
    dit l'un de trois faits, et aucun autre : « candidat testé : nom
    (latitude ; longitude) ; incompatible : d km à vol d'oiseau de tel voisin
    pour k km » ; « aucun lieu », avec les noms et les services interrogés ; ou
    « requête refusée » (429, 5xx), qui n'est pas une absence : la requête se
    refait plus tard avant d'écrire autre chose. « Aucun lieu » écrit après une
    requête refusée, ou sans avoir essayé le bourg, les variantes de graphie et
    la Géoplateforme, est faux (Caen, Tilloy-et-Bellay, Tupin, en 1950). Un
    point n'est jamais choisi parmi des candidats d'après l'écart obtenu : le
    nom et la route décident, les km ne font qu'écarter. Et un voisin mal placé
    rend « incompatibles » de bons candidats (Paris pris au centre-ville pour
    le Parc des Princes) : après un point corrigé, ses voisins non placés se
    recherchent à nouveau.

