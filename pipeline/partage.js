'use strict';
// URL partageables du site public (story 44.8, issue #779). Les pages
// interactives lisent leur sujet dans l'adresse (`edition.html?annee=`,
// `col.html?id=`) : un lien partagé n'avait aucun aperçu. Une page de
// partage par édition et par col, écrite à la construction, porte les
// balises OpenGraph tirées des données, puis renvoie à la page interactive.
// `sitemap.xml` liste les pages publiques et ces pages de partage.
// Aucune requête réseau : tout vient des index déjà construits.

const { esc } = require('../backend/exports');
const { balisesImage } = require('./imagePartage');
const { SITE } = require('./siteDocs');
const EF = require('../frontend/common.js');

const DOSSIER = 'partage';

/** Adresse de base du site, toujours terminée par « / ». */
const base = (site) => (String(site).endsWith('/') ? String(site) : `${site}/`);

/** Nombre à la française (espace fine insécable des milliers). */
const nb = (n) => Number(n).toLocaleString('fr-FR');

/** Description d'une édition, sans rien affirmer que l'index ne dit pas. */
function descriptionEdition(e) {
  const pts = `${nb(e.points)} points de passage, dont ${nb(e.placed)} placés sur la carte`;
  const controle = e.checked > 0
    ? `${nb(e.within)} des ${nb(e.checked)} étapes contrôlées par routage sont dans la tolérance`
    : 'aucune étape n’est encore contrôlée par routage';
  return `Tour de France ${e.year} : ${nb(e.stages)} étape${e.stages > 1 ? 's' : ''} transcrite${e.stages > 1 ? 's' : ''} village par village depuis les profils publiés, ${pts} ; ${controle}.`;
}

/** Description d'un col : passages et années des éditions transcrites. */
function descriptionCol(c) {
  const arrivees = Array.isArray(c.arrivees) ? c.arrivees : [];
  const annees = [...new Set([...c.passages, ...arrivees].map((p) => p.year))].sort((a, b) => a - b);
  const a = arrivees.length + c.passages.filter((p) => p.arrivee).length;
  const n = c.passages.length + arrivees.length - a;
  // Une seule venue : son étape, qui distingue deux « Côte de Mane » de 2008
  // (issue #1109).
  const [seule] = n + a === 1 ? [...c.passages, ...arrivees] : [];
  const quand = annees.length > 1 ? `de ${annees[0]} à ${annees[annees.length - 1]}` : `en ${annees[0]}${seule && seule.stage != null ? ` (${EF.etapeBas(seule.stage)})` : ''}`;
  // Arrivées d'étape dites à part des passages (issue #919).
  return `${c.name} : ${[n || !a ? `${nb(n)} passage${n > 1 ? 's' : ''}` : '', a ? `${nb(a)} arrivée${a > 1 ? 's' : ''} d’étape` : ''].filter(Boolean).join(' et ')} du Tour de France ${quand}, dans les éditions transcrites village par village depuis les profils publiés${annees.some((y) => EF.ANNEES_ITINERAIRE.includes(Number(y))) ? ` (${EF.listeAnnees(EF.ANNEES_ITINERAIRE)} : d’un itinéraire publié par un site tiers)` : ''}.`;
}

/** Page de partage : balises OpenGraph, lien visible et redirection vers la
 * page interactive. `cible` est relative à la racine du site. */
function pagePartage({ site, chemin, titre, description, cible, lien }) {
  const url = `${site}${chemin}`;
  const vers = `../${cible}`;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titre)} — ÉtapeForge</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="ÉtapeForge">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="${esc(titre)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
${balisesImage(site).join('\n')}
<meta http-equiv="refresh" content="0; url=${esc(vers)}">
<link rel="stylesheet" href="../style.css">
<link rel="icon" type="image/png" href="../icons/icon-192.png">
</head>
<body>
<main id="contenu">
  <h1>${esc(titre)}</h1>
  <p>${esc(description)}</p>
  <p><a class="btn" href="${esc(vers)}">${esc(lien)}</a></p>
</main>
<footer class="attrib">Site indépendant, non affilié à ASO ni au Tour de France.</footer>
</body>
</html>
`;
}

/** Pages de partage : [{ chemin, html }] pour chaque édition et chaque col. */
function pagesPartage({ editions, cols, site = SITE }) {
  site = base(site);
  const pages = [];
  for (const e of editions) {
    const chemin = `${DOSSIER}/edition-${encodeURIComponent(e.year)}.html`;
    pages.push({
      chemin,
      html: pagePartage({ site, chemin, titre: `Tour de France ${e.year}, village par village`, description: descriptionEdition(e), cible: `edition.html?annee=${encodeURIComponent(e.year)}`, lien: `Voir le parcours de ${e.year}` }),
    });
  }
  for (const c of cols) {
    const chemin = `${DOSSIER}/col-${encodeURIComponent(c.id)}.html`;
    pages.push({
      chemin,
      html: pagePartage({ site, chemin, titre: `${c.name} dans l’histoire du Tour`, description: descriptionCol(c), cible: `col.html?id=${encodeURIComponent(c.id)}`, lien: `Voir les passages : ${c.name}` }),
    });
    // Anciennes adresses des fiches réunies (issue #921) : un lien déjà
    // partagé mène à la fiche réunie ; `ancienne` les tient hors du sitemap.
    for (const a of c.alias || []) {
      pages.push({
        chemin: `${DOSSIER}/col-${encodeURIComponent(a)}.html`,
        ancienne: true,
        // Vers la page complète (story 50.1), lisible sans script, plutôt
        // que vers la vue interactive ; `cible` est relative à la racine.
        html: pagePartage({ site, chemin, titre: `${c.name} dans l’histoire du Tour`, description: descriptionCol(c), cible: chemin, lien: `Voir les passages : ${c.name}` }),
      });
    }
  }
  return pages;
}

/** Redirections des anciennes adresses de pages de lieu
 * (data/lieux_alias.json) vers la page actuelle, qui existe : page de lieu
 * (`anciens`) ou fiche de ville-étape (`versVille`). `lieux` : les pages de
 * lieuxAvecPage ; `villes` : celles de villesEtapes. */
function pagesLieuxAnciennes({ lieux, villes = [], anciens = require('./data/lieux_alias.json').anciens, versVille = require('./data/lieux_alias.json').vers_ville, site = SITE }) {
  site = base(site);
  const parId = new Map(lieux.map((l) => [l.id, l]));
  const ville = new Map(villes.map((v) => [v.id, v]));
  const vers = (ancien, cible, nom, description) => ({
    chemin: `${DOSSIER}/lieu-${encodeURIComponent(ancien)}.html`,
    ancienne: true,
    html: pagePartage({ site, chemin: cible, titre: `Le Tour de France à ${nom}`, description, cible, lien: `Voir les passages : ${nom}` }),
  });
  return [
    ...Object.entries(anciens).filter(([ancien, actuel]) => !parId.has(ancien) && parId.has(actuel))
      .map(([ancien, actuel]) => {
        const nom = parId.get(actuel).place[0];
        return vers(ancien, `${DOSSIER}/lieu-${encodeURIComponent(actuel)}.html`, nom, `Les passages du Tour de France relevés à ${nom}.`);
      }),
    ...Object.entries(versVille).filter(([ancien, id]) => !parId.has(ancien) && ville.has(id))
      .map(([ancien, id]) => {
        const { nom } = ville.get(id);
        return vers(ancien, `villes.html?id=${encodeURIComponent(id)}`, nom, `Les départs et arrivées du Tour de France à ${nom}.`);
      }),
  ];
}

/** Chemins des pages de partage à inscrire au sitemap : pas les anciennes
 * adresses des fiches réunies, qui ne font que rediriger. */
function cheminsSitemap(pages) {
  return pages.filter((pg) => !pg.ancienne).map((pg) => pg.chemin);
}

/** sitemap.xml (protocole sitemaps.org 0.9) : URL absolues échappées. */
function sitemapXml(chemins, site = SITE) {
  site = base(site);
  const lignes = chemins.map((c) => `  <url><loc>${esc(`${site}${c}`)}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${lignes.join('\n')}
</urlset>
`;
}

module.exports = { DOSSIER, descriptionEdition, descriptionCol, pagePartage, pagesPartage, pagesLieuxAnciennes, cheminsSitemap, sitemapXml };
