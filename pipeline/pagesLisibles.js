'use strict';
// De vraies pages pour les éditions et les cols (story 50.1). Le contenu
// de fond du site (76 éditions, 2 189 cols, 14 000 lieux) n'était dans
// aucun HTML servi : les pages interactives le dessinent par script, et les
// pages `partage/` n'étaient que des redirections. Ce module écrit, à la
// construction, une page complète par édition et par col — lisible sans
// JavaScript, par un moteur de recherche, un lecteur d'écran ou une
// imprimante — à partir des mêmes index que les pages interactives
// (editionPage, colsIndex) et avec les mêmes fonctions de texte
// (frontend/edition.js, frontend/col.js) : une seule vérité, deux rendus.
//
// Règle 1 d'AGENTS.md : toute donnée passe par EF.esc dans le HTML et les
// attributs, et par `jsonLd` (« < » neutralisé) dans le bloc de données
// structurées. Aucun script exécutable n'est écrit (CSP du site).
// Aucune requête réseau.

const EF = require('../frontend/common.js');
// Les fonctions de texte des pages lisent `EF` comme une globale du
// navigateur.
if (!global.EF) global.EF = EF;
const EFEdition = require('../frontend/edition.js');
const EFCol = require('../frontend/col.js');

const DOSSIER = 'partage';
const esc = EF.esc;
const base = (site) => (String(site).endsWith('/') ? String(site) : `${site}/`);

const cheminEdition = (annee) => `${DOSSIER}/edition-${encodeURIComponent(annee)}.html`;
const cheminCol = (id) => `${DOSSIER}/col-${encodeURIComponent(id)}.html`;
const CHEMIN_INDEX = `${DOSSIER}/index.html`;
/** Ancre d'une étape dans la page de son édition (« 12a » → etape-12a). */
const ancreEtape = (cle) => `etape-${String(cle).toLowerCase().replace(/[^a-z0-9]/g, '')}`;

/** Bloc JSON-LD : données, jamais exécuté ; « < » neutralisé pour qu'aucune
 * valeur ne ferme la balise (règle 1 : couche du parseur HTML). */
function jsonLd(objet) {
  const json = JSON.stringify(objet).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `<script type="application/ld+json">${json}</script>`;
}

/** Paragraphes d'un texte rédigé (récit), échappés un à un. */
function paragraphes(texte) {
  return String(texte).split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).map((x) => `<p>${esc(x)}</p>`).join('\n');
}

const CONTROLE_RECIT = 'Contrôle automatique : chaque nombre doit être un fait de même nature et chaque nom propre doit figurer dans les faits ; ';

/** Récit à jour et sa mention, ou ''. `quoi` : d'où viennent les faits. */
function recitHtml(n, titre, quoi, reserve, niveau = 2) {
  if (!n || typeof n.text !== 'string' || !n.text.trim()) return '';
  return `<section class="recit">
<h${niveau}>${esc(titre)}</h${niveau}>
${paragraphes(n.text)}
<p class="meta-line">Rédigé par Claude (${esc(n.model || 'modèle non précisé')}) à partir ${esc(quoi)}. ${CONTROLE_RECIT}${esc(reserve)}</p>
</section>`;
}

/** Gabarit commun : en-tête complet, navigation sans script, pied. */
function gabarit({ site, chemin, titre, description, corps, donnees, interactive, lienInteractif }) {
  const url = `${site}${chemin}`;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titre)} — ÉtapeForge</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="ÉtapeForge">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="${esc(titre)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(`${site}icons/icon-512.png`)}">
<meta name="twitter:card" content="summary">
<link rel="stylesheet" href="../style.css">
<link rel="icon" type="image/png" href="../icons/icon-192.png">
${donnees ? jsonLd(donnees) : ''}
</head>
<body class="page-lisible">
<header class="topbar sans-script">
  <a class="logo" href="../index.html" aria-label="ÉtapeForge, accueil">Étape<span>Forge</span></a>
  <nav aria-label="Navigation principale">
      <a href="../edition.html">Éditions</a>
      <a href="../col.html">Cols</a>
      <a href="../passages.html">Chez moi</a>
      <a href="../explorer.html">Explorer</a>
      <a href="../methode.html">Méthode</a>
  </nav>
</header>
<main id="contenu">
${corps}
${interactive ? `<p><a class="btn" href="${esc(`../${interactive}`)}">${esc(lienInteractif)}</a> <a class="btn secondary" href="index.html">Toutes les éditions et tous les cols</a></p>` : ''}
</main>
<footer class="attrib">Parcours transcrits des profils officiels publiés par le Dico du Tour (ledicodutour.com), cités par lien, images non reprises · Dates et vainqueurs d'étape : Wikipédia (en), CC BY-SA · Palmarès : Wikidata (CC0) · Positions : © IGN/Géoplateforme, © OpenStreetMap contributors · <a href="../methode.html">Méthode et sources</a> · Site indépendant, non affilié à ASO ni au Tour de France.</footer>
</body>
</html>
`;
}

/** Nom d'un point d'une étape ; un col ou une côte mène à sa page. */
function lieuHtml(p) {
  const nom = (p.kind === 'col' || p.kind === 'côte') && typeof p.col_id === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(p.col_id)
    ? `<a href="${esc(`col-${encodeURIComponent(p.col_id)}.html`)}">${esc(p.label)}</a>`
    : esc(p.label);
  const details = [];
  if (p.kind && p.kind !== 'ville') details.push(esc(EFEdition.kindText(p)));
  if (p.altitude_m != null) details.push(esc(EFEdition.altText(p)));
  return `<li><span class="km">km ${esc(EFEdition.kmText(p))}</span> ${nom}${details.length ? ` <span class="meta-line">${details.join(', ')}</span>` : ''}</li>`;
}

const titreEtape = (s) => `Étape ${s.key} — ${s.depart || '?'} → ${s.arrivee || '?'}`;

/** Une étape dans la page de son édition : en-tête, contrôle, récit, lieux. */
function etapeHtml(page, s, recit) {
  const jour = EFEdition.dateText(s.date, true);
  const gagne = s.vainqueur ? `<p><strong>Vainqueur de l'étape :</strong> ${EFEdition.vainqueurHtml(s.vainqueur)}</p>` : '';
  const circuit = s.circuit_km != null ? ` Circuit final à partir du km ${esc(EF.dec(s.circuit_km))}.` : '';
  const partiel = s.partial ? ' <span class="badge">profil partiel</span>' : '';
  const interactif = `../edition.html?annee=${encodeURIComponent(page.year)}&etape=${encodeURIComponent(s.key)}`;
  return `<section class="etape-lisible" id="${esc(ancreEtape(s.key))}">
<h3>${esc(titreEtape(s))}${jour ? `, ${esc(jour)}` : ''}${partiel}</h3>
${gagne}<p><strong>Distance du profil :</strong> ${esc(s.distance_km == null ? '—' : EF.dec(s.distance_km))} km. <strong>Contrôle par la route :</strong> ${esc(EFEdition.checkText(s.check))}.${circuit}${EFEdition.sourceHtml(s.source_url)} <a href="${esc(interactif)}">Carte et profil de l'étape</a>.</p>
${typeof s.note === 'string' && s.note.trim() ? `<p class="meta-line note-transcription"><strong>Note de transcription :</strong> ${esc(s.note)}</p>\n` : ''}${recitHtml(recit, 'Récit de l\'étape', 'des faits du profil de l\'étape', 'un nombre peut toutefois être rattaché au mauvais lieu.', 4)}
<ol class="lieux">
${s.points.map(lieuHtml).join('\n')}
</ol>
</section>`;
}

/** Description d'une édition, sans rien affirmer que la page ne montre pas. */
function descriptionEdition(page) {
  const points = page.stages.reduce((n, s) => n + s.points.length, 0);
  return `Tour de France ${page.year} : ${EFEdition.resumeText(page).replace(/\.$/, '')} — ${points.toLocaleString('fr-FR')} lieux de passage, cols et côtes compris, avec les kilomètres et les altitudes que le profil imprime.`;
}

/**
 * Page d'une édition. `page` : editionPage(année) ; `textes` : { recits:
 * { clé: récit }, edition: récit | null } (récits à jour seulement).
 */
function pageEdition({ page, textes = {}, site }) {
  site = base(site);
  const chemin = cheminEdition(page.year);
  const titre = `Tour de France ${page.year} : le parcours village par village`;
  const an = (y) => (Number.isInteger(y) ? y : null);
  const voisines = [an(page.precedente) ? `<a href="edition-${an(page.precedente)}.html" rel="prev">← ${an(page.precedente)}</a>` : '',
    an(page.suivante) ? `<a href="edition-${an(page.suivante)}.html" rel="next">${an(page.suivante)} →</a>` : ''].filter(Boolean).join(' · ');
  const lignes = page.stages.map((s) => `<tr>
<td><a href="#${esc(ancreEtape(s.key))}">${esc(s.key)}</a></td>
<td>${esc(EFEdition.dateText(s.date) || '—')}</td>
<td>${esc(s.depart || '?')} → ${esc(s.arrivee || '?')}${s.partial ? ' <span class="badge">partielle</span>' : ''}</td>
<td class="num">${esc(s.distance_km == null ? '—' : EF.dec(s.distance_km))}</td>
<td>${EFEdition.vainqueurHtml(s.vainqueur)}</td>
<td class="num">${esc(EFEdition.deltaText(s.check))}</td>
</tr>`).join('\n');
  const palmares = EFEdition.palmaresHtml(page.palmares);
  const sourceEtapes = EFEdition.sourceEtapesHtml(page.source_etapes);
  const recits = textes.recits || {};
  const corps = `<p class="fil"><a href="../index.html">Accueil</a> › <a href="index.html">Éditions et cols</a></p>
<h1>Tour de France ${esc(page.year)}</h1>
<p class="chapo">${esc(EFEdition.resumeText(page))}</p>
${voisines ? `<p class="voisines">${voisines}</p>` : ''}
<p><a class="btn" href="${esc(`../edition.html?annee=${encodeURIComponent(page.year)}`)}">Carte et profils interactifs de ${esc(page.year)}</a></p>
${recitHtml(textes.edition, 'L\'édition en quelques lignes', 'des seuls faits transcrits de l\'édition (villes-étapes, cols imprimés, dates du programme)', 'un nombre peut toutefois être rattaché au mauvais lieu.')}
<h2>Les étapes</h2>
<div class="card scrollx" tabindex="0" role="region" aria-label="Étapes de l'édition (tableau défilant)">
<table class="stats aligne">
<thead><tr><th>Étape</th><th>Date</th><th>Départ → arrivée</th><th class="num">Profil (km)</th><th>Vainqueur</th><th class="num">Écart du contrôle</th></tr></thead>
<tbody>
${lignes}
</tbody>
</table>
</div>
<p class="meta-line">Écart du contrôle : les lieux placés de l'étape, reliés par la route, comparés aux kilomètres du profil — affiché tel quel, hors tolérance compris. ${sourceEtapes}</p>
${palmares ? `<h2>Palmarès</h2>\n${palmares}` : ''}
<h2>Village par village</h2>
<p class="meta-line">Lieux, kilomètres et altitudes tels que le profil officiel les imprime ; « ≈ » : kilomètre mesuré sur le profil, non imprimé sous le nom ; « ? » : altitude douteuse.</p>
${page.stages.map((s) => etapeHtml(page, s, recits[s.key])).join('\n')}`;
  // Pas de dates dans les données structurées : celles des étapes
  // transcrites ne sont pas celles de l'épreuve quand un prologue ou une
  // dernière étape manque (relecture adverse : 24 éditions fausses).
  const donnees = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: titre,
    inLanguage: 'fr',
    url: `${site}${chemin}`,
    isAccessibleForFree: true,
    about: { '@type': 'SportsEvent', name: `Tour de France ${page.year}`, sport: 'Cyclisme sur route' },
  };
  return { chemin, html: gabarit({ site, chemin, titre, description: descriptionEdition(page), corps, donnees }) };
}

/** Description d'un col : venues et années des éditions transcrites. */
function descriptionCol(c) {
  const ys = EFCol.annees(c);
  const quand = ys.length > 1 ? `de ${Math.min(...ys)} à ${Math.max(...ys)}` : `en ${ys[0]}`;
  return `${c.name} dans le Tour de France : ${EFCol.comptesText(c)} ${quand}, dans les éditions transcrites village par village depuis les profils officiels.`;
}

/** « 1955 » ou « 1955–1970 » : années des venues d'un col. */
function periode(c) {
  const ys = EFCol.annees(c);
  if (!ys.length) return '';
  const [a, b] = [Math.min(...ys), Math.max(...ys)];
  return a === b ? String(a) : `${a}–${b}`;
}

/** Noms portés par plusieurs fiches (trois « Col de l'Ange ») : leur titre
 * et leur ligne du sommaire disent les années, pour les distinguer. */
const HOMONYMES = new WeakMap();
function homonymes(cols) {
  if (HOMONYMES.has(cols)) return HOMONYMES.get(cols);
  const n = new Map();
  for (const c of cols || []) n.set(c.name, (n.get(c.name) || 0) + 1);
  const s = new Set([...n].filter(([, k]) => k > 1).map(([nom]) => nom));
  HOMONYMES.set(cols, s);
  return s;
}

/** Ligne d'un passage ou d'une arrivée, liée à l'étape de la page d'édition. */
function ligneCol(p, arrivee, avecPremier) {
  const href = `edition-${encodeURIComponent(p.year)}.html#${ancreEtape(p.stage)}`;
  const sous = !arrivee && p.label ? ` <span class="meta-line col-sous">« ${esc(p.label)} »</span>` : '';
  return `<tr><td>${esc(p.year)}</td><td><a href="${esc(href)}">Étape ${esc(p.stage)}</a>${sous}</td>` +
    `<td>${arrivee ? 'arrivée de l\'étape' : `km ${esc(EFCol.kmText(p))}`}</td><td class="num">${p.altitude_m != null ? `${esc(p.altitude_m)} m` : '—'}</td>` +
    `<td>${p.category ? esc(EFCol.catText(p.category)) : '—'}</td>${avecPremier ? `<td>${arrivee ? '—' : EFCol.premierHtml(p)}</td>` : ''}</tr>`;
}

/** Montées du col (story 49.7), un versant par ligne ; vide sans tracé. */
function monteesHtml(versants) {
  if (!Array.isArray(versants) || !versants.length) return '';
  return `<h2>${versants.length > 1 ? 'Les montées' : 'La montée'}</h2>
<ul>
${versants.map((v) => `<li><strong>${esc(EFCol.versantTitre(v, versants.length))}</strong> : ${esc(EFCol.versantTexte(v))}</li>`).join('\n')}
</ul>
<p class="meta-line">Relief lu sur les routes d'aujourd'hui (modèle de terrain SRTM), le long du tracé calculé des étapes : pas un relevé d'époque.</p>`;
}

/** Page d'un col. `col` : fiche de colsIndex ; `idx` : l'index (années
 * transcrites) ; `recit` : histoire du col à jour, ou null. */
function pageCol({ col, idx, recit = null, montees = null, site }) {
  site = base(site);
  const chemin = cheminCol(col.id);
  const double = idx && Array.isArray(idx.cols) && homonymes(idx.cols).has(col.name) && periode(col);
  const titre = `${col.name}${double ? ` (${periode(col)})` : ''} dans l'histoire du Tour de France`;
  // Colonne « Premier au sommet » seulement si une valeur sourcée existe,
  // avec la réserve et la licence de col.html.
  const avecPremier = col.passages.some((p) => p.premier_au_sommet);
  const ordre = (k) => { const m = String(k).match(/^(\d+)(.*)$/); return m ? [Number(m[1]), m[2]] : [1e9, String(k)]; };
  const lignes = [...col.passages.map((p) => ({ p, a: false })), ...EFCol.arrivees(col).map((p) => ({ p, a: true }))]
    .sort((x, y) => x.p.year - y.p.year || ordre(x.p.stage)[0] - ordre(y.p.stage)[0] || (ordre(x.p.stage)[1] < ordre(y.p.stage)[1] ? -1 : 1))
    .map((x) => ligneCol(x.p, x.a, avecPremier)).join('\n');
  const alt = EFCol.altitudes(col);
  const autres = EFCol.autresNomsText(col);
  const place = typeof col.lat === 'number' && typeof col.lon === 'number';
  const corps = `<p class="fil"><a href="../index.html">Accueil</a> › <a href="index.html">Éditions et cols</a></p>
<h1>${esc(col.name)}</h1>
<p class="chapo">${esc(EFCol.comptesText(col))}.${alt.length ? ` Altitude imprimée sur les profils : ${alt.map((a) => `${esc(a)} m`).join(', ')}.` : ''}</p>
${autres ? `<p>${esc(autres)}</p>` : ''}
<p class="meta-line">${esc(EFCol.summary(col, idx))}</p>
<p><a class="btn" href="${esc(`../col.html?id=${encodeURIComponent(col.id)}`)}">Frise et carte interactives</a></p>
${recitHtml(recit, 'Histoire du col', 'des seuls passages transcrits du col (éditions, étapes, altitudes et catégories imprimées)', 'un nombre peut toutefois être rattaché au mauvais passage.')}
${monteesHtml(montees)}
<h2>Passages et arrivées, édition par édition</h2>
<div class="card scrollx" tabindex="0" role="region" aria-label="Passages du col (tableau défilant)">
<table class="stats aligne">
<thead><tr><th>Année</th><th>Étape</th><th>Kilomètre</th><th class="num">Altitude imprimée</th><th>Catégorie</th>${avecPremier ? '<th>Premier au sommet</th>' : ''}</tr></thead>
<tbody>
${lignes}
</tbody>
</table>
</div>
<p class="meta-line">Kilomètre, altitude et catégorie tels que le profil de l'étape les imprime ; « ≈ » : kilomètre mesuré, non imprimé.</p>
${avecPremier ? '<p class="meta-line">Premier au sommet : connu seulement pour les passages qui furent le point le plus haut de leur édition, d\'après la <a href="https://en.wikipedia.org/wiki/List_of_highest_points_reached_in_the_Tour_de_France">Wikipédia anglaise</a> (CC BY-SA 4.0). « — » ne veut pas dire que personne n\'est passé en tête.</p>' : ''}`;
  const donnees = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: titre,
    inLanguage: 'fr',
    url: `${site}${chemin}`,
    isAccessibleForFree: true,
    about: {
      '@type': col.kind === 'col' ? 'Mountain' : 'Place',
      name: col.name,
      ...(place ? { geo: { '@type': 'GeoCoordinates', latitude: col.lat, longitude: col.lon, ...(alt.length ? { elevation: alt[0] } : {}) } } : {}),
    },
  };
  return { chemin, html: gabarit({ site, chemin, titre, description: descriptionCol(col), corps, donnees }) };
}

/** Sommaire : toutes les éditions transcrites et tous les cols, en liens. */
function pageIndex({ editions, cols, site }) {
  site = base(site);
  const parDecennie = new Map();
  for (const e of [...editions].sort((a, b) => b.year - a.year)) {
    const d = Math.floor(e.year / 10) * 10;
    if (!parDecennie.has(d)) parDecennie.set(d, []);
    parDecennie.get(d).push(e);
  }
  const frise = [...parDecennie.entries()].map(([d, es]) =>
    `<li><span class="meta-line">Années ${esc(d)}</span> ${es.map((e) => `<a href="edition-${encodeURIComponent(e.year)}.html">${esc(e.year)}</a>`).join(' · ')}</li>`).join('\n');
  const tries = [...cols].sort((a, b) => EFCol.venues(b) - EFCol.venues(a) || String(a.name).localeCompare(String(b.name), 'fr'));
  const liste = tries.map((c) => {
    const n = EFCol.venues(c);
    return `<li><a href="col-${encodeURIComponent(c.id)}.html">${esc(c.name)}</a> <span class="meta-line">${n} venue${n > 1 ? 's' : ''}${periode(c) ? `, ${esc(periode(c))}` : ''}</span></li>`;
  }).join('\n');
  const titre = 'Toutes les éditions et tous les cols du Tour de France, en pages à lire';
  const description = `${editions.length} éditions du Tour de France transcrites village par village et ${cols.length.toLocaleString('fr-FR')} cols et côtes, chacun sur une page complète : étapes, lieux traversés, kilomètres et altitudes imprimés, passages année par année.`;
  const corps = `<p class="fil"><a href="../index.html">Accueil</a></p>
<h1>Éditions et cols, en pages à lire</h1>
<p class="chapo">${esc(description)}</p>
<h2>Les éditions transcrites</h2>
<ul class="sommaire-editions">
${frise}
</ul>
<h2>Les cols et côtes, du plus visité au moins visité</h2>
<ul class="sommaire-cols">
${liste}
</ul>`;
  return { chemin: CHEMIN_INDEX, html: gabarit({ site, chemin: CHEMIN_INDEX, titre, description, corps }) };
}

module.exports = { DOSSIER, CHEMIN_INDEX, cheminEdition, cheminCol, ancreEtape, jsonLd, pageEdition, pageCol, pageIndex, descriptionEdition, descriptionCol };
