'use strict';
// Page 404 de l'application locale (issue #1053), à la place du « Cannot GET »
// d'Express. Sans script : la navigation est écrite dans la page. Adresses
// absolues, l'adresse inconnue pouvant être à n'importe quelle profondeur.
// Le site publié a la sienne (scripts/build-site.js).

const EF = require('../frontend/common.js');

const nav = EF.navLinks(false)
  .map((l) => `<a href="${EF.esc(l.href)}">${EF.esc(l.label)}</a>`).join('\n    ');

module.exports = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page introuvable — ÉtapeForge</title>
<link rel="stylesheet" href="/style.css">
<link rel="icon" type="image/png" href="/icons/icon-192.png">
</head>
<body>
<header class="topbar sans-script">
  <a class="logo" href="/" aria-label="ÉtapeForge, accueil">Étape<span>Forge</span></a>
  <nav aria-label="Navigation principale">
    ${nav}
  </nav>
</header>
<main id="contenu">
  <h1>Page introuvable</h1>
  <p>Cette adresse ne correspond à aucune page d'ÉtapeForge.</p>
  <p class="actions"><a class="btn" href="/">Retour à l'accueil</a></p>
</main>
</body>
</html>
`;
