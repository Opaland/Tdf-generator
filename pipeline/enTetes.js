'use strict';
// En-têtes des pages publiques du site (story 50.3). Dix pages n'avaient
// aucune description et aucune n'avait d'adresse de référence ni de balises
// OpenGraph : un lien partagé vers l'accueil ou les archives n'avait pas
// d'aperçu, et un moteur de recherche composait seul son extrait. Le build
// complète l'en-tête de chaque page à partir de cette table ; la page
// locale n'est pas touchée (elle n'a pas d'adresse publique).
//
// Une description ne dit que ce que la page montre (règle 9 d'AGENTS.md) :
// pas de nombre qui vieillirait, pas de « toutes les éditions ».

const { esc } = require('../backend/exports');
const { balisesImage } = require('./imagePartage');

/** Description des pages qui n'en portent pas dans leur HTML. Une page qui
 * en porte une la garde : elle est écrite près de son contenu. */
const DESCRIPTIONS = {
  'edition.html': 'Le parcours du Tour de France, édition par édition : les étapes transcrites village par village, avec les kilomètres et altitudes du profil (1947, 1948, 1949 et 1950 : d\u2019un site tiers), carte et contrôle par la route.',
  'col.html': 'Les cols et les côtes du Tour de France dans l’histoire : passages et arrivées d’étape année par année, altitudes et catégories telles que les profils officiels les impriment (aucune en 1947, 1948, 1949 ni 1950).',
  'passages.html': 'Le Tour de France est-il passé chez vous ? Cherchez une commune ou utilisez votre position : les étapes passées, année par année, d’après les profils transcrits (1947, 1948, 1949 et 1950 : un itinéraire de site tiers).',
  'cols.html': 'Catalogue des côtes détectées sur les étapes reconstituées du Tour de France : sommet, longueur, pentes moyenne et maximale calculés sur le tracé routé, à trier et à filtrer.',
  'archives.html': 'Les éditions du Tour de France depuis 1903 : villes de départ et d’arrivée, distance officielle de chaque étape et, pour les étapes reconstituées, tracé sur le réseau routier d’aujourd’hui avec l’écart entre les deux.',
  'compare.html': 'Comparer deux étapes reconstituées du Tour de France : distances, dénivelés, côtes et profils d’altitude côte à côte.',
  'stage.html': 'Fiche d’une étape reconstituée du Tour de France : tracé routé sur le réseau d’aujourd’hui, profil d’altitude, côtes détectées et écart avec la distance officielle.',
  'tour.html': 'Carte globale d’une édition reconstituée du Tour de France : toutes les étapes sur une seule carte, leurs distances et leurs côtes.',
};

/** Description du site public, pour son manifeste (celui du dépôt décrit
 * l'application locale et le suivi de sorties). */
const DESCRIPTION_SITE = 'Les parcours du Tour de France transcrits village par village depuis les profils officiels (1947, 1948, 1949 et 1950 : depuis un itinéraire publié par un site tiers), les cols édition après édition, et les étapes passées par votre commune.';

/** Pages dont le contenu dépend d'un paramètre d'adresse (`?id=`,
 * `?annee=`, `?q=`) : ni adresse de référence ni `og:url` fixes. Un lien
 * partagé vers `passages.html?q=Briançon` serait ramené à la page nue, et
 * `edition.html` et `col.html` reçoivent leur adresse de référence du
 * script (`EF.pageLisible`, story 50.1), sans concurrente dans le HTML. */
const SANS_CANONICAL = new Set(['stage.html', 'tour.html', 'compare.html', 'edition.html', 'col.html', 'passages.html', 'villes.html', 'coureurs.html']);

const base = (site) => (String(site).endsWith('/') ? String(site) : `${site}/`);

/** Contenu d'une balise ou d'un attribut déjà échappé → texte. */
const texte = (s) => String(s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '\'');

/**
 * En-tête complété d'une page publique : description (si la page n'en a
 * pas et que la table en donne une), adresse de référence, OpenGraph.
 * N'ajoute jamais une balise que la page porte déjà. `fichier` : nom à la
 * racine du site (« edition.html ») ; `parDefaut` : description d'une page
 * que la table ne connaît pas (mini-site d'un tour).
 */
function completerEnTete(html, fichier, site, parDefaut = null) {
  const t = /<title>([^<]*)<\/title>/.exec(html);
  if (!t) return html;
  const url = `${base(site)}${fichier === 'index.html' ? '' : fichier}`;
  const titre = texte(t[1]).trim();
  const dejaDesc = /<meta\s+name="description"\s+content="([^"]*)"/.exec(html);
  const description = dejaDesc ? texte(dejaDesc[1]) : DESCRIPTIONS[fichier] || parDefaut || null;
  const l = [];
  if (!dejaDesc && description) l.push(`<meta name="description" content="${esc(description)}">`);
  if (!/<link\s+rel="canonical"/.test(html) && !SANS_CANONICAL.has(fichier)) l.push(`<link rel="canonical" href="${esc(url)}">`);
  if (!/property="og:title"/.test(html)) {
    l.push('<meta property="og:type" content="website">', '<meta property="og:site_name" content="ÉtapeForge">', '<meta property="og:locale" content="fr_FR">',
      `<meta property="og:title" content="${esc(titre)}">`);
    if (description) l.push(`<meta property="og:description" content="${esc(description)}">`);
    if (!SANS_CANONICAL.has(fichier)) l.push(`<meta property="og:url" content="${esc(url)}">`);
    l.push(...balisesImage(base(site)));
  }
  if (!l.length) return html;
  // Fonction de remplacement : un « $ » d'une description ne doit pas être
  // lu comme un motif de remplacement.
  return html.replace(t[0], () => `${t[0]}\n${l.join('\n')}`);
}

/** Description du mini-site d'un tour (story 50.9) : son nom et le nombre
 * d'étapes générées qu'il contient. */
function descriptionTour(edition, etapes) {
  const n = Number(etapes) || 0;
  return `${edition.name} : ${n} étape${n > 1 ? 's' : ''} sur une carte, avec tracé, profil d'altitude et côtes détectées.`;
}

module.exports = { descriptionTour, DESCRIPTIONS, DESCRIPTION_SITE, SANS_CANONICAL, completerEnTete };
