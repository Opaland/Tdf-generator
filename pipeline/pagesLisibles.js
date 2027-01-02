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
const { balisesImage } = require('./imagePartage');
// Les fonctions de texte des pages lisent `EF` comme une globale du
// navigateur.
if (!global.EF) global.EF = EF;
const EFEdition = require('../frontend/edition.js');
const EFCol = require('../frontend/col.js');
const EFTrace = require('../frontend/trace.js');
const { distKm } = require('./editionPages');
const { cleNom } = require('./villesEtapes');
const { version: VERSION } = require('../package.json');
const NOTES_VERSION = require('../frontend/release-notes.json');

const DOSSIER = 'partage';
const esc = EF.esc;
const base = (site) => (String(site).endsWith('/') ? String(site) : `${site}/`);

const cheminEdition = (annee) => `${DOSSIER}/edition-${encodeURIComponent(annee)}.html`;
const cheminCol = (id) => `${DOSSIER}/col-${encodeURIComponent(id)}.html`;
const CHEMIN_INDEX = `${DOSSIER}/index.html`;
const cheminLieu = (id) => `${DOSSIER}/lieu-${encodeURIComponent(id)}.html`;
const CHEMIN_LIEUX = `${DOSSIER}/lieux.html`;
/** Étapes minimum pour qu'un lieu ait sa page (story 50.8) : une seule
 * étape tient en une ligne de la page de son édition. */
const PASSAGES_MIN_LIEU = 2;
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

/** Récit à jour et sa mention, ou ''. */
function recitHtml(n, titre, niveau = 2) {
  if (!n || typeof n.text !== 'string' || !n.text.trim()) return '';
  return `<section class="recit">
<h${niveau}>${esc(titre)}</h${niveau}>
${paragraphes(n.text)}
<p class="meta-line">Rédigé avec de l'IA</p>
</section>`;
}

/** Le numéro de version et ses 3 points, sans script. */
function versionHtml(notes = NOTES_VERSION, version = VERSION) {
  // Sans le titre « Version x » : le résumé cliquable le dit déjà.
  const points = EF.resumeVersionHtml(notes, version).replace(/^<p>.*?<\/p>/, '');
  return points ? `<details class="version-notes"><summary>version ${esc(version)}</summary>${points}</details>` : `version ${esc(version)}`;
}

/** Gabarit commun : en-tête complet, navigation sans script, pied. */
function gabarit({ site, chemin, titre, description, corps, donnees, interactive, lienInteractif, tiers }) {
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
${balisesImage(site).join('\n')}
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
<p>Une erreur sur cette page ? <a href="${esc(EF.lienSignaler(url))}" rel="noopener">La signaler sur GitHub</a> (il faut un compte GitHub).</p>
</main>
<footer class="attrib">${tiers ? 'Parcours transcrit d\'un itinéraire publié par un site tiers (memoireducyclisme.fr), cité par lien, lieux et kilomètres seuls repris' : 'Parcours transcrits des profils officiels publiés par le Dico du Tour (ledicodutour.com), cités par lien, images non reprises ; 1947, 1948, 1949 et 1950 : itinéraire publié par un site tiers (memoireducyclisme.fr)'} · Dates et vainqueurs d'étape : Wikipédia (en), CC BY-SA · Palmarès : Wikidata (CC0) · Positions : © IGN/Géoplateforme, © OpenStreetMap contributors · <a href="../methode.html">Méthode et sources</a> · Site indépendant, non affilié à ASO ni au Tour de France. ${versionHtml()}</footer>
</body>
</html>
`;
}

/** Clé d'un passage dans `liensLieux` : l'étape, le libellé et le km. */
const clePassage = (annee, etape, label, km) => `${annee}/${etape}/${label}/${km}`;

/** Passages des lieux qui ont une page → identifiant du lieu, pour que la
 * page d'une édition y mène. `lieux` : [{ id, place }] (lieuxAvecPage). */
function liensLieux(lieux) {
  const m = new Map();
  for (const { id, place, sources } of lieux || []) {
    for (const [label, passages] of sources || [[place[0], place[4]]]) for (const [annee, etape, km] of passages) m.set(clePassage(annee, etape, label, km), id);
  }
  return m;
}

/** Nom d'un point d'une étape ; un col ou une côte mène à sa page, une
 * ville ou un lieu-dit à la sienne s'il en a une (`lien` : identifiant). */
function lieuHtml(p, lien = null) {
  let nom = esc(p.label);
  if ((p.kind === 'col' || p.kind === 'côte') && typeof p.col_id === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(p.col_id)) {
    nom = `<a href="${esc(`col-${encodeURIComponent(p.col_id)}.html`)}">${esc(p.label)}</a>`;
  } else if (typeof lien === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(lien)) {
    nom = `<a href="${esc(`lieu-${encodeURIComponent(lien)}.html`)}">${esc(p.label)}</a>`;
  }
  const details = [];
  if (p.kind && p.kind !== 'ville') details.push(esc(EFEdition.kindText(p)));
  if (p.altitude_m != null) details.push(esc(EFEdition.altText(p)));
  return `<li><span class="km">km ${esc(EFEdition.kmText(p))}</span> ${nom}${details.length ? ` <span class="meta-line">${details.join(', ')}</span>` : ''}</li>`;
}

const titreEtape = (s) => `${EF.etapeNom(s.key)} — ${s.depart || '?'} → ${s.arrivee || '?'}`;

/** « Premières fois » (pipeline/premieres.js) d'une étape ou, sans étape,
 * d'une édition : titre, phrase et source lue. */
function premieresHtml(entrees) {
  return entrees.map((e) => `<p class="premiere"><strong>Première :</strong> ${esc(e.titre)}. ${esc(e.texte)} <a href="${esc(e.source)}">Source</a> · <a href="../premieres.html">Toutes les premières</a></p>`).join('\n');
}

/** Vainqueur d'étape : le lien de fiche part de la racine du serveur local,
 * ces pages sont dans partage/. */
const vainqueur = (v) => EFEdition.vainqueurHtml(v).replace(/href="\//g, 'href="../');

/** Une étape dans la page de son édition : en-tête, contrôle, récit, lieux. */
function etapeHtml(page, s, recit, lieux, premieres = []) {
  const jour = EFEdition.dateText(s.date, true);
  const gagne = s.vainqueur ? `<p><strong>Vainqueur de l'étape :</strong> ${vainqueur(s.vainqueur)}</p>` : '';
  const circuit = s.circuit_km != null ? ` Circuit final à partir du km ${esc(EF.dec(s.circuit_km))}.` : '';
  const partiel = s.partial ? ' <span class="badge">profil partiel</span>' : '';
  const interactif = `../edition.html?annee=${encodeURIComponent(page.year)}&etape=${encodeURIComponent(s.key)}`;
  return `<section class="etape-lisible" id="${esc(ancreEtape(s.key))}">
<h3>${esc(titreEtape(s))}${jour ? `, ${esc(jour)}` : ''}${partiel}</h3>
${premieres.length ? `${premieresHtml(premieres)}\n` : ''}${gagne}<p><strong>Distance ${esc(EF.motSource(s).du)} :</strong> ${esc(s.distance_km == null ? '—' : EF.dec(s.distance_km))} km. <strong>Contrôle par la route :</strong> ${esc(EFEdition.checkText(s.check, s))}.${circuit}${EFEdition.sourceHtml(s.source_url, s)} <a href="${esc(interactif)}">Carte et profil de l'étape</a>.</p>
${typeof s.note === 'string' && s.note.trim() ? `<details class="note-transcription"><summary>Note de transcription</summary><p class="meta-line">${esc(s.note)}</p></details>\n` : ''}${recitHtml(recit, 'Récit de l\'étape', 4)}
<ol class="lieux">
${s.points.map((p) => lieuHtml(p, lieux ? lieux.get(clePassage(page.year, s.key, p.label, p.km)) : null)).join('\n')}
</ol>
</section>`;
}

/** Description d'une édition, sans rien affirmer que la page ne montre pas. */
/** Édition dont aucune étape n'a de profil : toutes viennent d'un itinéraire
 * publié par un site tiers. */
const sansProfil = (page) => page.stages.length > 0 && page.stages.every((s) => EF.motSource(s).tiers);

function descriptionEdition(page) {
  const points = page.stages.reduce((n, s) => n + s.points.length, 0);
  return `Tour de France ${page.year} : ${EFEdition.resumeText(page).replace(/\.$/, '')} — ${points.toLocaleString('fr-FR')} lieux de passage, cols et côtes compris, ${sansProfil(page) ? 'avec les kilomètres d\'un itinéraire publié par un site tiers' : 'avec les kilomètres et les altitudes que le profil imprime'}.`;
}

/**
 * Page d'une édition. `page` : editionPage(année) ; `textes` : { recits:
 * { clé: récit }, edition: récit | null } (récits à jour seulement) ;
 * `lieux` : Map de liensLieux, ou null (aucun lien de lieu) ; `premieres` :
 * entrées de premieres.json, toutes années (celles de l'édition sont gardées).
 */
function pageEdition({ page, textes = {}, lieux = null, premieres = [], site, traces = null }) {
  const trace = (s) => (traces && traces.etapes ? traces.etapes[s.key] || null : null);
  site = base(site);
  const chemin = cheminEdition(page.year);
  const titre = `Tour de France ${page.year} : le parcours village par village`;
  const premieresIci = premieres.filter((e) => e.annee === page.year);
  // Sans étape, ou d'une étape que la page n'a pas : dite pour l'édition.
  const premieresEdition = premieresIci.filter((e) => !page.stages.some((s) => s.key === e.etape));
  const an = (y) => (Number.isInteger(y) ? y : null);
  const voisines = [an(page.precedente) ? `<a href="edition-${an(page.precedente)}.html" rel="prev">← ${an(page.precedente)}</a>` : '',
    an(page.suivante) ? `<a href="edition-${an(page.suivante)}.html" rel="next">${an(page.suivante)} →</a>` : ''].filter(Boolean).join(' · ');
  const lignes = page.stages.map((s) => `<tr>
<td><a href="#${esc(ancreEtape(s.key))}">${s.key === '0' ? 'Prologue' : esc(s.key)}</a></td>
<td>${esc(EFEdition.dateText(s.date) || '—')}</td>
<td>${esc(s.depart || '?')} → ${esc(s.arrivee || '?')}${EFEdition.typeHtml(s.type)}${s.partial ? ' <span class="badge">partielle</span>' : ''}</td>
<td class="num">${esc(s.distance_km == null ? '—' : EF.dec(s.distance_km))}</td>
<td class="num">${esc(EFTrace.dPlusTexte(trace(s), s))}</td>
<td>${vainqueur(s.vainqueur)}</td>
<td class="num">${esc(EFEdition.deltaText(s.check))}</td>
</tr>`).join('\n');
  // Ses liens de coureurs partent de la racine du serveur local ; ici la page
  // est dans partage/, sous l'adresse du site (421 liens morts le 27/12).
  const palmares = EFEdition.palmaresHtml(page.palmares).replace(/href="\//g, 'href="../');
  const sourceEtapes = EFEdition.sourceEtapesHtml(page.source_etapes, page.stages.some((s) => s.type));
  const recits = textes.recits || {};
  const corps = `<p class="fil"><a href="../index.html">Accueil</a> › <a href="index.html">Éditions et cols</a></p>
<h1>Tour de France ${esc(page.year)}</h1>
<p class="chapo">${esc(EFEdition.resumeText(page))}</p>
${voisines ? `<p class="voisines">${voisines}</p>` : ''}
${premieresEdition.length ? premieresHtml(premieresEdition) : ''}
<p><a class="btn" href="${esc(`../edition.html?annee=${encodeURIComponent(page.year)}`)}">Carte et profils interactifs de ${esc(page.year)}</a></p>
${recitHtml(textes.edition, 'L\'édition en quelques lignes')}
<h2>Les étapes</h2>
<div class="card scrollx" tabindex="0" role="region" aria-label="Étapes de l'édition (tableau défilant)">
<table class="stats aligne">
<thead><tr><th>Étape</th><th>Date</th><th>Départ → arrivée</th><th class="num">${sansProfil(page) ? 'Itinéraire' : 'Profil'} (km)</th><th class="num">Dénivelé (m)</th><th>Vainqueur</th><th class="num">Écart</th></tr></thead>
<tbody>
${lignes}
</tbody>
</table>
</div>
<p class="meta-line">${esc(EFTrace.dPlusEdition(page.stages.map((s) => [s.key, trace(s), s]), page.stages.length))}</p>
<p class="meta-line">Écart : la route calculée entre les lieux placés de l'étape, comparée aux kilomètres ${sansProfil(page) ? 'de l\'itinéraire' : 'du profil'} — affiché tel quel, hors tolérance compris. ${page.stages.some((s) => s.partial) ? `« partielle » : une partie seulement ${sansProfil(page) ? 'de l\'itinéraire' : 'du profil'} a pu être transcrite. ` : ''}${sourceEtapes}</p>
${palmares ? `<h2>Palmarès</h2>\n${palmares}` : ''}
<h2>Village par village</h2>
<p class="meta-line">${sansProfil(page) ? 'Lieux et kilomètres tels que l\'itinéraire publié par un site tiers les donne ; aucune altitude ; « ≈ » : kilomètre corrigé ou non publié.' : 'Lieux, kilomètres et altitudes tels que le profil officiel les imprime ; « ≈ » : kilomètre mesuré sur le profil, non imprimé sous le nom ; « ? » : altitude douteuse.'}</p>
${page.stages.map((s) => etapeHtml(page, s, recits[s.key], lieux, premieresIci.filter((e) => e.etape === s.key))).join('\n')}`;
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
  return { chemin, html: gabarit({ site, chemin, titre, description: descriptionEdition(page), corps, donnees, tiers: sansProfil(page) }) };
}

/** « étape 9 », « étape 9, prologue » : étapes des venues d'un col. */
function etapesVenues(c) {
  return [...new Set([...c.passages, ...EFCol.arrivees(c)].map((p) => EF.etapeBas(p.stage)))].join(', ');
}

/** Description d'un col : venues et années des éditions transcrites. */
function descriptionCol(c) {
  const ys = EFCol.annees(c);
  const [de, a] = [Math.min(...ys), Math.max(...ys)];
  const quand = de === a ? `en ${de}${ys.length === 1 ? ` (${etapesVenues(c)})` : ''}` : `de ${de} à ${a}`;
  return `${c.name} dans le Tour de France : ${EFCol.comptesText(c)} ${quand}, dans les éditions transcrites village par village.`;
}

/** « 1955 » ou « 1955–1970 » : années des venues d'un col. */
function periode(c) {
  const ys = EFCol.annees(c);
  if (!ys.length) return '';
  const [a, b] = [Math.min(...ys), Math.max(...ys)];
  return a === b ? String(a) : `${a}–${b}`;
}

/** Noms portés par plusieurs fiches (trois « Col de l'Ange ») : leur titre
 * et leur ligne du sommaire disent les années, pour les distinguer. Rend
 * les noms, et les « nom, années » encore partagés. */
const HOMONYMES = new WeakMap();
function homonymes(cols) {
  if (HOMONYMES.has(cols)) return HOMONYMES.get(cols);
  const n = new Map();
  for (const c of cols || []) for (const k of [c.name, `${c.name}, ${periode(c)}`]) n.set(k, (n.get(k) || 0) + 1);
  const s = new Set([...n].filter(([, k]) => k > 1).map(([nom]) => nom));
  HOMONYMES.set(cols, s);
  return s;
}

/** Années d'un col ; avec l'étape quand un homonyme a les mêmes (deux
 * « Côte de Mane » en 2008, issue #1109). */
function periodeDistincte(c, cols) {
  const p = periode(c);
  return /^\d+$/.test(p) && homonymes(cols).has(`${c.name}, ${p}`) ? `${p}, ${etapesVenues(c)}` : p;
}

/** Ligne d'un passage ou d'une arrivée, liée à l'étape de la page d'édition. */
function ligneCol(p, arrivee, avecPremier, sansProfil) {
  const href = `edition-${encodeURIComponent(p.year)}.html#${ancreEtape(p.stage)}`;
  const sous = !arrivee && p.label ? ` <span class="meta-line col-sous">« ${esc(p.label)} »</span>` : '';
  return `<tr><td>${esc(p.year)}</td><td><a href="${esc(href)}">${esc(EF.etapeNom(p.stage))}</a>${sous}</td>${avecPremier ? `<td>${arrivee ? '—' : EFCol.premierHtml(p)}</td>` : ''}` +
    `<td>${arrivee || p.arrivee ? 'arrivée de l\'étape' : `km ${esc(EFCol.kmText(p))}`}</td>` +
    (sansProfil ? '</tr>' : `<td class="num">${p.altitude_m != null ? `${esc(p.altitude_m)} m` : '—'}</td><td>${p.category ? esc(EFCol.catText(p.category)) : '—'}</td></tr>`);
}

/** Sous le tableau des passages : d'où viennent ses colonnes. */
function noteColonnes(col, sansProfil) {
  const tiers = [...new Set(col.passages.map((p) => Number(p.year)).filter((y) => EF.ANNEES_ITINERAIRE.includes(y)))].sort();
  const note = `${EF.listeAnnees(tiers)} : kilomètre d'un itinéraire publié par un site tiers, sans altitude ni catégorie.`;
  if (sansProfil) return `${note} « ≈ » : kilomètre corrigé ou non publié.`;
  return `Kilomètre, altitude et catégorie tels que le profil de l'étape les imprime ; « ≈ » : kilomètre mesuré, non imprimé.${tiers.length ? ` ${note}` : ''}`;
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
  const titre = `${col.name}${double ? ` (${periodeDistincte(col, idx.cols)})` : ''} dans l'histoire du Tour de France`;
  // Colonne « Premier au sommet » seulement si une valeur sourcée existe,
  // avec la réserve et la licence de col.html.
  const avecPremier = col.passages.some((p) => p.premier_au_sommet);
  const sansProfil = EFCol.sansProfil(col);
  const ordre = (k) => { const m = String(k).match(/^(\d+)(.*)$/); return m ? [Number(m[1]), m[2]] : [1e9, String(k)]; };
  const lignes = [...col.passages.map((p) => ({ p, a: false })), ...EFCol.arrivees(col).map((p) => ({ p, a: true }))]
    .sort((x, y) => x.p.year - y.p.year || ordre(x.p.stage)[0] - ordre(y.p.stage)[0] || (ordre(x.p.stage)[1] < ordre(y.p.stage)[1] ? -1 : 1))
    .map((x) => ligneCol(x.p, x.a, avecPremier, sansProfil)).join('\n');
  const alt = EFCol.altitudes(col);
  // Altitude principale : le référentiel, sinon la dernière imprimée.
  const ref = col.altitude_ref_m;
  const altitude = EFCol.altitude(col);
  const autres = EFCol.autresNomsText(col);
  const place = typeof col.lat === 'number' && typeof col.lon === 'number';
  const corps = `<p class="fil"><a href="../index.html">Accueil</a> › <a href="index.html">Éditions et cols</a></p>
<h1>${esc(col.name)}</h1>
<p class="chapo">${esc(EFCol.comptesText(col))}.${ref != null && ref !== alt[0] ? ` Altitude : ${esc(ref)} m (référentiel des cols).` : ''}${alt.length ? ` Altitude imprimée sur les profils : ${alt.map((a) => `${esc(a)} m`).join(', ')}.` : ''}</p>
${autres ? `<p>${esc(autres)}</p>` : ''}
<p class="meta-line">${esc(EFCol.summary(col, idx))}</p>
<p><a class="btn" href="${esc(`../col.html?id=${encodeURIComponent(col.id)}`)}">Frise et carte interactives</a></p>
${recitHtml(recit, 'Histoire du col')}
${monteesHtml(montees)}
<h2>Passages et arrivées, édition par édition</h2>
<div class="card scrollx" tabindex="0" role="region" aria-label="Passages du col (tableau défilant)">
<table class="stats aligne">
<thead><tr><th>Année</th><th>Étape</th>${avecPremier ? '<th>Premier au sommet</th>' : ''}<th>Kilomètre</th>${sansProfil ? '' : '<th class="num">Altitude imprimée</th><th>Catégorie</th>'}</tr></thead>
<tbody>
${lignes}
</tbody>
</table>
</div>
<p class="meta-line">${esc(noteColonnes(col, sansProfil))}</p>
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
      ...(place ? { geo: { '@type': 'GeoCoordinates', latitude: col.lat, longitude: col.lon, ...(alt.length ? { elevation: altitude } : {}) } } : {}),
    },
  };
  return { chemin, html: gabarit({ site, chemin, titre, description: descriptionCol(col), corps, donnees }) };
}

/** Rayon dans lequel deux points de même nom sont la même ville : l'index
 * des passages sépare un nom à plus de 1 km (Bordeaux : quatre points,
 * centre, lac, vélodrome…), ce qui convient à une recherche qui les montre
 * ensemble, pas à une page qui annonce un compte par ville. */
const RAYON_VILLE_KM = 8;
const RAYON_LIEU_DIT_KM = 1;
const ID_LIEU_RE = /^[a-z0-9][a-z0-9-]{0,99}$/;

/** Étapes distinctes d'un lieu : un circuit ou un départ-arrivée le même
 * jour donne plusieurs points pour une seule étape. */
const etapesLieu = (p) => new Set(p[4].map((x) => `${x[0]}/${x[1]}`)).size;
const anneesLieu = (p) => [...new Set(p[4].map((x) => x[0]))].sort((a, b) => a - b);

/** Précision de circuit ajoutée au nom par la transcription, pas par le
 * lieu : « L'Alpe d'Huez (1er passage) », « Troyes (arrivée) ». */
const PRECISION_RE = /\s*\((?:\d+(?:er|e|ère|ème) passage|départ|arrivée)\)$/;
const nomLieu = (label) => String(label).replace(PRECISION_RE, '');
/** Noms qu'aucune règle ne rapproche et qui sont le même lieu, au même
 * point dans l'index : l'avenue avec ou sans sa ville ; Juan-les-Pins,
 * quartier de la commune d'Antibes. */
const ALIAS_LIEU = new Map([['champs elysees', 'paris champs elysees'], ['antibes juan les pins', 'antibes']]);
/** Clé d'un lieu : sans accents, article, traits d'union ni précision, et
 * nom étranger ramené au français (« Le Bourg-d'Oisans » = « Bourg d'Oisans »). */
const cleLieuPage = (label) => {
  const cle = cleNom(nomLieu(label)) || String(label);
  return ALIAS_LIEU.get(cle) || cle;
};

/** Fiches de villes-étapes par clé de nom (tous leurs noms), lues une fois. */
const fichesMemo = new WeakMap();
function fichesParCle(villes) {
  if (!villes) return new Map();
  if (fichesMemo.has(villes)) return fichesMemo.get(villes);
  const m = new Map();
  for (const v of villes) {
    if (v.ambigu || !Number.isFinite(v.lat) || !Number.isFinite(v.lon)) continue;
    for (const cle of new Set([v.nom, ...(v.noms || [])].map(cleNom))) {
      if (!m.has(cle)) m.set(cle, []);
      m.get(cle).push(v);
    }
  }
  fichesMemo.set(villes, m);
  return m;
}

/** Ville-étape (pipeline/villesEtapes.js) qui est ce lieu : un de ses noms,
 * à moins de RAYON_VILLE_KM, une seule, non signalée ambiguë ; sinon null —
 * un homonyme ne reçoit pas les chiffres d'un autre. */
function villeEtapeDe(place, villes) {
  const v = (fichesParCle(villes).get(cleLieuPage(place[0])) || []).filter((x) => distKm(x.lat, x.lon, place[1], place[2]) <= RAYON_VILLE_KM);
  return v.length === 1 ? v[0] : null;
}

/** Phrase des accueils d'une ville-étape. Comptes et années du seul Tour
 * masculin : `premiere` et `derniere` de la fiche couvrent aussi le Tour
 * Femmes (relecture adverse : « Genève, 10 accueils, de 1913 à 2026 »). */
function accueilsHtml(ville) {
  if (!ville || !(ville.accueils > 0)) return '';
  const ys = (ville.etapes || []).filter((e) => !e.femmes).map((e) => e.annee);
  if (!ys.length) return '';
  const [a, b] = [Math.min(...ys), Math.max(...ys)];
  const pl = (n, mot) => `${esc(n)} ${mot}${n > 1 ? 's' : ''}`;
  return `<p>Ville-étape : <b>${pl(ville.accueils, 'accueil')}</b> du Tour masculin${a === b ? `, en ${esc(a)}` : `, de ${esc(a)} à ${esc(b)}`} (${pl(ville.departs, 'départ')}, ${pl(ville.arrivees, 'arrivée')}). <a href="${esc(`../villes.html?id=${encodeURIComponent(ville.id)}`)}">Voir chaque départ et arrivée depuis 1903</a></p>\n`;
}

/**
 * Lieux qui ont une page : villes et lieux-dits (un col ou une côte a déjà
 * la sienne) relevés dans au moins PASSAGES_MIN_LIEU étapes. Les points
 * d'une ville de même clé (`cleLieuPage`) à moins de RAYON_VILLE_KM, de
 * proche en proche, font une seule page, sous le nom et l'identifiant du
 * point le plus relevé. `villes` (fiches de villesEtapes.js) réunit aussi les
 * noms d'une même ville-étape : Luchon et Bagnères-de-Luchon, Brive et
 * Brive-la-Gaillarde. `ids` : Map lieu → identifiant (pipeline/textes.js,
 * `communes`). Rend [{ id, place, points, sources, graphies, homonymes }] :
 * `points`, nombre de points de l'index réunis ; `sources`, [[libellé,
 * passages], …] tels que dans l'index ; `graphies`, autres noms imprimés ;
 * `homonymes`, [{ id, lat, lon }] des autres pages de même clé.
 */
function lieuxAvecPage(idx, ids, villes = null) {
  // Les villes d'abord : un lieu-dit rejoint la ville de même clé (« Nice
  // (arrivée) », « La Plagne » : transcrits tantôt l'un, tantôt l'autre).
  // Entre lieux-dits, 1 km : deux « Le Pont » voisins sont deux ponts.
  const parCle = new Map();
  const lieux = idx.places.filter((p) => p[3] === 'ville' || p[3] === 'lieu-dit');
  for (const p of [...lieux.filter((x) => x[3] === 'ville'), ...lieux.filter((x) => x[3] !== 'ville')]) {
    const fiche = villeEtapeDe(p, villes);
    const cle = fiche ? `@${fiche.id}` : cleLieuPage(p[0]);
    if (!parCle.has(cle)) parCle.set(cle, []);
    const groupes = parCle.get(cle);
    const rayon = (q) => (p[3] === 'ville' || q[3] === 'ville' ? RAYON_VILLE_KM : RAYON_LIEU_DIT_KM);
    const proches = groupes.filter((g) => g.some((q) => distKm(q[1], q[2], p[1], p[2]) <= rayon(q)));
    if (!proches.length) { groupes.push([p]); continue; }
    // Un lieu-dit rejoint un groupe, il n'en relie pas deux.
    proches[0].push(p);
    if (p[3] !== 'ville') continue;
    for (const g of proches.slice(1)) { proches[0].push(...g); groupes.splice(groupes.indexOf(g), 1); }
  }
  const pages = [];
  for (const groupes of parCle.values()) {
    for (const g of groupes) {
      const principal = g.reduce((a, b) => (b[4].length > a[4].length ? b : a));
      const id = ids.get(principal);
      const nom = nomLieu(principal[0]);
      const type = g.some((q) => q[3] === 'ville') ? 'ville' : principal[3];
      const place = [nom, principal[1], principal[2], type, g.flatMap((q) => q[4])];
      if (typeof id !== 'string' || !ID_LIEU_RE.test(id) || etapesLieu(place) < PASSAGES_MIN_LIEU) continue;
      const graphies = [...new Set(g.map((q) => nomLieu(q[0])))].filter((n) => n !== nom).sort();
      pages.push({ id, place, points: g.length, sources: g.map((q) => [q[0], q[4]]), graphies });
    }
  }
  // Homonymes : les autres pages de même nom, graphies comprises.
  const parNom = new Map();
  for (const pg of pages) {
    const cle = cleLieuPage(pg.place[0]);
    if (!parNom.has(cle)) parNom.set(cle, []);
    parNom.get(cle).push(pg);
  }
  return pages.map((pg) => ({ ...pg, homonymes: parNom.get(cleLieuPage(pg.place[0])).filter((x) => x !== pg).map((x) => ({ id: x.id, lat: x.place[1], lon: x.place[2] })) }));
}

/** « 45,12° N 0,51° O » : ce qui distingue deux lieux de même nom. */
const position = (lat, lon) => `${EF.dec(Math.abs(lat).toFixed(2))}° ${lat < 0 ? 'S' : 'N'} ${EF.dec(Math.abs(lon).toFixed(2))}° ${lon < 0 ? 'O' : 'E'}`;

/** Libellé qui commence par un nom commun : « à Station des Rousses » serait
 * fautif. Suivi d'une espace ou seul : « Château-Thierry » n'en est pas un. */
const NOM_COMMUN_RE = /^(Station|Lac|Domaine|Futuroscope|Parc|Stade|Vélodrome|Autodrome|Circuit|Carrefour|Aéroport|Château|Barrage|Plateau|Pont|Pas|Gare|Champs-Élysées)(?= |$)/;

/** Titre d'un lieu : « à Metz », « au Mans », « aux Sables-d'Olonne » ; un
 * lieu-dit ou un libellé annoté (« Autodrome (Albi) », « Carrefour N 41 »)
 * n'entre pas dans une phrase : « Le Tour de France : <nom> ». */
function titreLieu(nom, type) {
  if (type !== 'ville' || /[()\d]/.test(nom) || NOM_COMMUN_RE.test(nom)) return `Le Tour de France : ${nom}`;
  if (/^Les /.test(nom)) return `Le Tour de France aux ${nom.slice(4)}`;
  if (/^Le /.test(nom)) return `Le Tour de France au ${nom.slice(3)}`;
  return `Le Tour de France à ${nom}`;
}

/** Phrase de tête d'un lieu : étapes et années, bornées aux éditions transcrites. */
function resumeLieu(p) {
  const ys = anneesLieu(p);
  const n = etapesLieu(p);
  const quand = ys.length > 1 ? `de ${ys[0]} à ${ys[ys.length - 1]}` : `en ${ys[0]}`;
  const tiers = ys.filter((y) => EF.ANNEES_ITINERAIRE.includes(Number(y)));
  const source = !tiers.length ? 'le profil officiel' : tiers.length === ys.length ? 'l\'itinéraire publié par un site tiers'
    : `le profil officiel (${EF.listeAnnees(tiers)} : itinéraire publié par un site tiers)`;
  return `Relevé sur ${source} de ${n} étape${n > 1 ? 's' : ''}, ${quand}, dans ${ys.length} édition${ys.length > 1 ? 's' : ''} transcrite${ys.length > 1 ? 's' : ''}`;
}

/** Un lieu imprimé qui porte le nom de la commune, jusqu'à cette distance de
 * son centre, la cite (« Marseille (La Barasse) », à une dizaine de km). */
const RAYON_IMPRIME_KM = 20;

/**
 * Commune (pipeline/communesTraversees.js) de chaque lieu : même nom, ou une
 * graphie du lieu, à moins de RAYON_VILLE_KM, et une seule ; sinon null.
 * Seulement pour une ville : un lieu-dit n'est pas la commune entière. Rend
 * { ligne, imprimees } : `imprimees`, les étapes dont un lieu imprimé tout
 * près porte le nom de la commune (`idx` : passagesIndex) ; `nonPlacees` :
 * celles dont le profil l'imprime sans que sa position ait été établie
 * (`editions` : readEditions).
 */
function communesParLieu(traversees, idx = null, editions = {}) {
  // Points imprimés mais jamais placés : l'index des passages les écarte
  // (relecture adverse : « Toulon n'est pas relevé » quand le profil l'imprime).
  const nonPlaces = new Map();
  for (const [y, ed] of Object.entries(editions)) {
    for (const [k, st] of Object.entries(ed.stages || {})) {
      for (const t of st.towns || []) {
        if (t.kind !== 'ville' || (Number.isFinite(t.lat) && Number.isFinite(t.lon))) continue;
        const cle = cleLieuPage(t.label.replace(/\s*\([^)]*\)/g, '')); // « Soissons (centre) »
        if (!nonPlaces.has(cle)) nonPlaces.set(cle, new Set());
        nonPlaces.get(cle).add(`${y}/${k}`);
      }
    }
  }
  // Lieux imprimés par mot de leur nom : « Pau (circuit) » ou « Entrée de
  // Troyes » citent la commune sous un autre libellé que celui de la page.
  const parMot = new Map();
  for (const p of (idx && idx.places) || []) {
    for (const m of new Set(cleNom(p[0]).split(' '))) {
      if (!parMot.has(m)) parMot.set(m, []);
      parMot.get(m).push(p);
    }
  }
  const imprimees = (c) => {
    const cle = cleNom(c[1]);
    const rare = cle.split(' ').map((m) => parMot.get(m) || []).sort((a, b) => a.length - b.length)[0] || [];
    return new Set(rare.filter((p) => ` ${cleNom(p[0])} `.includes(` ${cle} `) && distKm(c[2], c[3], p[1], p[2]) <= RAYON_IMPRIME_KM)
      .flatMap((p) => p[4].map(([y, k]) => `${y}/${k}`)));
  };
  const parCle = new Map();
  for (const c of (traversees && traversees.communes) || []) {
    const cle = cleNom(c[1]);
    if (!parCle.has(cle)) parCle.set(cle, []);
    parCle.get(cle).push(c);
  }
  return ({ place, graphies = [] }) => {
    if (place[3] !== 'ville') return null;
    for (const nom of [place[0], ...graphies]) {
      const v = (parCle.get(cleLieuPage(nom)) || []).filter((c) => distKm(c[2], c[3], place[1], place[2]) <= RAYON_VILLE_KM);
      if (v.length) return v.length === 1 ? { ligne: v[0], imprimees: imprimees(v[0]), nonPlacees: nonPlaces.get(cleLieuPage(v[0][1])) } : null;
    }
    return null;
  };
}

/** « 1951 à 1982, 1986, 2021 à 2026 » : jamais un trou caché. */
function anneesParIntervalles(annees) {
  const ys = [...new Set(annees)].sort((a, b) => a - b);
  const out = [];
  for (const y of ys) {
    const d = out[out.length - 1];
    if (d && d[1] === y - 1) d[1] = y; else out.push([y, y]);
  }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a} à ${b}`)).join(', ');
}

/** Étapes dont la route calculée traverse la commune et que le tableau des
 * passages imprimés ne donne pas (story 50.15) ; tronçons incertains à part. */
function routeCalculeeHtml(commune, traversees, passages, noms) {
  if (!commune) return '';
  const { ligne, imprimees = new Set(), nonPlacees = new Set() } = commune;
  const vus = new Set([...imprimees, ...passages.map(([y, k]) => `${y}/${k}`)]);
  const cles = (rangs) => (rangs || []).map((r) => traversees.etapes[r]).filter((e) => e && !vus.has(e))
    .sort((a, b) => Number(b.split('/')[0]) - Number(a.split('/')[0]) || a.split('/')[1].localeCompare(b.split('/')[1], 'fr', { numeric: true }));
  const lien = (e, texte) => { const [y, k] = e.split('/'); return `<a href="${esc(`edition-${encodeURIComponent(y)}.html#${ancreEtape(k)}`)}">${esc(texte(y, k))}</a>`; };
  const surs = cles(ligne[4]);
  const doutes = cles(ligne[5]);
  if (!surs.length && !doutes.length) return '';
  const ys = traversees.etapes.map((e) => Number(e.split('/')[0]));
  // 1947, 1948, 1949 et 1950 : pas de profil, la commune n'est citée que par un itinéraire publié.
  const source = (e) => (EF.ANNEES_ITINERAIRE.includes(Number(e.split('/')[0])) ? 'cité par l\'itinéraire publié' : 'imprimé sur le profil');
  const imprime = (e) => (nonPlacees.has(e) ? ` <span class="meta-line">(${source(e)}, position non établie)</span>` : '');
  const doutesHtml = doutes.map((e) => `${lien(e, (y, k) => `${y}, ${EF.etapeBas(k)}`)}${imprime(e)}`).join(' · ');
  return `<h2>${surs.length ? 'Aussi traversé' : 'Peut-être aussi traversé'}, d'après la route calculée</h2>
<p class="meta-line">Étapes absentes du tableau ci-dessus. La route est recalculée entre les lieux placés, sur le réseau d'aujourd'hui : une reconstitution, pas une preuve. Le profil ou l'itinéraire publié peut aussi citer la commune sous un autre nom. Étapes tracées à ce jour : ${traversees.etapes.length} (${anneesParIntervalles(ys)}).</p>
${surs.length ? `<p>${surs.length} étape${surs.length > 1 ? 's' : ''} dont la route passe dans la commune (${esc(ligne[1])}) :</p>
<ul>
${surs.map((e) => `<li>${lien(e, (y, k) => `${y}, ${EF.etapeBas(k)}`)}${noms[e] ? ` <span class="meta-line">${esc(noms[e])}</span>` : ''}${imprime(e)}</li>`).join('\n')}
</ul>
` : ''}${doutes.length ? `<p class="meta-line">${surs.length ? 'Peut-être aussi, par' : 'Par'} un tronçon incertain : ${doutesHtml}.</p>
` : ''}`;
}

/**
 * Page d'un lieu (story 50.8) : « Le Tour de France à Metz ». `place` :
 * ligne de l'index des passages [nom, lat, lon, type, [[année, étape, km,
 * imprimé], …]] ; `noms` : index.stage_names ; `annees` : éditions
 * transcrites ; `recit` : texte de la commune à jour, ou null ; `points` et
 * `homonymes` : voir lieuxAvecPage. Les faits du texte d'une commune portent
 * sur un seul point de l'index : une page qui en réunit plusieurs ne le
 * reprend pas, ses comptes contrediraient les siens. `ville` : sa fiche de
 * ville-étape (villeEtapeDe), qui couvre les départs et arrivées depuis 1903.
 * `commune` : ce que rend communesParLieu, avec
 * `traversees`, l'index entier.
 */
function pageLieu({ id, place, noms = {}, annees = [], recit = null, points = 1, homonymes = [], graphies = [], ville = null, commune = null, traversees = null, site }) {
  site = base(site);
  const chemin = cheminLieu(id);
  const [nom, lat, lon, type, passages] = place;
  // Deux pages du même nom (homonymes éloignés) : la position les distingue.
  const titre = `${titreLieu(nom, type)}${homonymes.length ? ` (${position(lat, lon)})` : ''}`;
  const tries = [...passages].sort((a, b) => b[0] - a[0] || String(a[1]).localeCompare(String(b[1]), 'fr', { numeric: true }));
  const lignes = tries.map(([year, stage, km, imprime]) => {
    const route = noms[`${year}/${stage}`];
    return `<tr><td>${esc(year)}</td><td><a href="${esc(`edition-${encodeURIComponent(year)}.html#${ancreEtape(stage)}`)}">${esc(EF.etapeNom(stage))}</a>` +
      `${route ? ` <span class="meta-line">${esc(route)}</span>` : ''}</td><td class="num">${imprime ? '' : '≈ '}${esc(EF.dec(km))}</td></tr>`;
  }).join('\n');
  const ys = annees.map(Number).filter(Number.isFinite);
  const couverture = ys.length ? ` Les éditions transcrites vont de ${Math.min(...ys)} à ${Math.max(...ys)} (${ys.length} éditions)` : '';
  const description = `${titre}. ${resumeLieu(place)}, avec l'étape et le kilomètre de chaque passage.`;
  const corps = `<p class="fil"><a href="../index.html">Accueil</a> › <a href="lieux.html">Villes et lieux traversés</a></p>
<h1>${esc(titre)}</h1>
<p class="chapo">${esc(resumeLieu(place))}.${type !== 'ville' ? ` <span class="meta-line">(${esc(type)})</span>` : ''}</p>
<p class="meta-line">Ce n'est pas la liste de tous les passages du Tour : seuls les lieux imprimés sur les profils officiels sont relevés (en ${EF.listeAnnees(EF.ANNEES_ITINERAIRE)} : ceux d'un itinéraire publié par un site tiers).${esc(couverture)} ; les autres éditions ne sont pas couvertes.</p>
${accueilsHtml(ville)}${graphies.length ? `<p class="meta-line">Aussi imprimé : ${graphies.map(esc).join(', ')}.</p>\n` : ''}${points > 1 ? `<p class="meta-line">${points} points relevés pour ce lieu, chacun à moins de ${RAYON_VILLE_KM} km d'un autre (centre, départ ou arrivée hors du centre) sont réunis ici.</p>\n` : ''}${homonymes.length ? `<p class="meta-line">Autres lieux du même nom : ${homonymes.map((h) => `<a href="lieu-${encodeURIComponent(h.id)}.html">${esc(position(h.lat, h.lon))}</a>`).join(', ')}.</p>\n` : ''}<p><a class="btn" href="${esc(`../passages.html?q=${encodeURIComponent(nom)}`)}">Chercher « ${esc(nom)} » parmi tous les lieux relevés</a></p>
${recitHtml(points > 1 ? null : recit, titreLieu(nom, type).replace('Le Tour de France', 'Le Tour'))}
<h2>Passages, du plus récent au plus ancien</h2>
<div class="card scrollx" tabindex="0" role="region" aria-label="Passages du Tour dans ce lieu (tableau défilant)">
<table class="stats aligne">
<thead><tr><th>Année</th><th>Étape</th><th class="num">Kilomètre de l'étape</th></tr></thead>
<tbody>
${lignes}
</tbody>
</table>
</div>
<p class="meta-line">Une ligne par point relevé : une étape qui part et arrive dans le lieu, ou y repasse, en a plusieurs. Kilomètre tel que le profil de l'étape (ou, en ${EF.listeAnnees(EF.ANNEES_ITINERAIRE)}, l'itinéraire) le donne ; « ≈ » : kilomètre mesuré, corrigé ou non imprimé sous le nom. Km 0 : ville de départ.</p>
${routeCalculeeHtml(commune, traversees, passages, noms)}`;
  const donnees = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: titre,
    inLanguage: 'fr',
    url: `${site}${chemin}`,
    isAccessibleForFree: true,
    about: {
      '@type': 'Place',
      name: nom,
      ...(typeof lat === 'number' && typeof lon === 'number' ? { geo: { '@type': 'GeoCoordinates', latitude: lat, longitude: lon } } : {}),
    },
  };
  return { chemin, html: gabarit({ site, chemin, titre, description, corps, donnees }) };
}

const LIEUX_EN_TETE = 40;
const cleTri = (nom) => String(nom).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

/**
 * Sommaire des lieux : une page d'entrée (les plus relevés, puis les
 * lettres) et une page par initiale — 4 500 liens sur une seule page
 * faisaient 215 écrans de téléphone. `lieux` : lieuxAvecPage. Rend la
 * liste des pages.
 */
function pagesLieux({ lieux, site }) {
  site = base(site);
  const tries = [...lieux].sort((a, b) => cleTri(a.place[0]).localeCompare(cleTri(b.place[0]), 'fr') || (a.id < b.id ? -1 : 1));
  const parLettre = new Map();
  for (const l of tries) {
    const c = /^[A-Z]/.test(cleTri(l.place[0])) ? cleTri(l.place[0])[0].toLowerCase() : 'autres';
    if (!parLettre.has(c)) parLettre.set(c, []);
    parLettre.get(c).push(l);
  }
  const nomLettre = (c) => (c === 'autres' ? 'Autres' : c.toUpperCase());
  const fichier = (c) => `lieux-${c}.html`;
  const ligne = (l) => {
    const n = etapesLieu(l.place);
    const ys = anneesLieu(l.place);
    // Homonymes : la position, au centième de degré, les distingue.
    const ou = (l.homonymes || []).length ? `, ${esc(position(l.place[1], l.place[2]))}` : '';
    return `<li><a href="lieu-${encodeURIComponent(l.id)}.html">${esc(l.place[0])}</a> <span class="meta-line">${n} étapes, ${esc(ys.length > 1 ? `${ys[0]}–${ys[ys.length - 1]}` : ys[0])}${ou}</span></li>`;
  };
  const lettres = (active) => `<nav aria-label="Lieux par initiale"><p>${[...parLettre.keys()].map((c) => (c === active
    ? `<b aria-current="page">${esc(nomLettre(c))}</b>` : `<a href="${esc(fichier(c))}">${esc(nomLettre(c))}</a>`)).join(' · ')}</p></nav>`;
  const titre = 'Le Tour de France, ville par ville : les lieux traversés';
  const description = `${lieux.length.toLocaleString('fr-FR')} villes et lieux-dits relevés dans au moins ${PASSAGES_MIN_LIEU} étapes du Tour de France dans les éditions transcrites village par village, chacun avec la liste de ses passages.`;
  const premiers = [...tries].sort((a, b) => etapesLieu(b.place) - etapesLieu(a.place)).slice(0, LIEUX_EN_TETE);
  const corps = `<p class="fil"><a href="../index.html">Accueil</a> › <a href="index.html">Éditions et cols</a></p>
<h1>Villes et lieux traversés</h1>
<p class="chapo">${esc(description)}</p>
<p class="meta-line">Relevés sur les profils officiels (en ${EF.listeAnnees(EF.ANNEES_ITINERAIRE)} : sur un itinéraire publié par un site tiers).</p>
<p class="meta-line">Un lieu relevé dans une seule étape se lit dans la page de son édition ; la <a href="../passages.html">recherche par commune</a> les trouve tous. Les cols et les côtes ont leurs pages dans le <a href="index.html">sommaire des éditions et des cols</a>.</p>
<h2>Par initiale</h2>
${lettres(null)}
<h2>Les plus relevés</h2>
<ul class="sommaire-cols">
${premiers.map(ligne).join('\n')}
</ul>`;
  const out = [{ chemin: CHEMIN_LIEUX, html: gabarit({ site, chemin: CHEMIN_LIEUX, titre, description, corps }) }];
  for (const [c, ls] of parLettre) {
    const chemin = `${DOSSIER}/${fichier(c)}`;
    const t = c === 'autres' ? 'Lieux traversés par le Tour de France : autres initiales' : `Lieux traversés par le Tour de France : ${nomLettre(c)}`;
    out.push({ chemin, html: gabarit({ site, chemin, titre: t,
      description: `${ls.length > 1 ? `${ls.length} lieux par ordre alphabétique (premier : ${ls[0].place[0]} ; dernier : ${ls[ls.length - 1].place[0]})` : `Un lieu : ${ls[0].place[0]}`}, avec le nombre d'étapes et les années où le Tour de France y est passé dans les éditions transcrites.`,
      corps: `<p class="fil"><a href="../index.html">Accueil</a> › <a href="lieux.html">Villes et lieux traversés</a></p>
<h1>${esc(t)}</h1>
${lettres(c)}
<ul class="sommaire-cols">
${ls.map(ligne).join('\n')}
</ul>` }) });
  }
  return out;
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
    return `<li><a href="col-${encodeURIComponent(c.id)}.html">${esc(c.name)}</a> <span class="meta-line">${n} venue${n > 1 ? 's' : ''}${periode(c) ? `, ${esc(periodeDistincte(c, cols))}` : ''}</span></li>`;
  }).join('\n');
  const titre = 'Toutes les éditions et tous les cols du Tour de France, en pages à lire';
  const description = `${editions.length} éditions du Tour de France transcrites village par village et ${cols.length.toLocaleString('fr-FR')} cols et côtes, chacun sur une page complète : étapes, lieux traversés, kilomètres et altitudes imprimés, passages année par année.`;
  const corps = `<p class="fil"><a href="../index.html">Accueil</a></p>
<h1>Éditions et cols, en pages à lire</h1>
<p class="chapo">${esc(description)}</p>
<p><a class="btn secondary" href="lieux.html">Villes et lieux traversés, par ordre alphabétique</a></p>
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

module.exports = { versionHtml, titreLieu, RAYON_VILLE_KM, liensLieux, CHEMIN_LIEUX, PASSAGES_MIN_LIEU, cheminLieu, lieuxAvecPage, pageLieu, pagesLieux, villeEtapeDe, communesParLieu, resumeLieu, DOSSIER, CHEMIN_INDEX, cheminEdition, cheminCol, ancreEtape, jsonLd, pageEdition, pageCol, pageIndex, descriptionEdition, descriptionCol };
