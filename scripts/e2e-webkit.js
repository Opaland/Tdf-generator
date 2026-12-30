#!/usr/bin/env node
'use strict';
// Pages publiques principales sous WebKit, le moteur de Safari, en iPhone de
// 375 px (issue #1135) : l'installation sur iPhone est proposée, et le reste
// de l'e2e ne lance que Chromium. Construit le site public dans un dossier
// temporaire (à partir de la base de `npm run demo`), le sert, et échoue si
// une page :
//   - ne rend pas son contenu ;
//   - lève une erreur JavaScript ou console, ou demande en vain un fichier
//     du site ;
//   - déborde horizontalement ;
// ou si l'accueil ne dit pas à l'iPhone comment installer l'application.
// Requêtes externes coupées.
//
// Usage : npm run demo && node scripts/e2e-webkit.js
// Sans WebKit installé : hors CI, rien n'est vérifié et le script le dit
// (code 0, pour ne pas arrêter `npm run porte`) ; en CI, c'est un échec.
// E2E_MOTEUR=chromium rejoue les mêmes contrôles sous Chromium, pour mettre
// le script au point : cela ne dit rien de WebKit.

const { execFileSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const playwright = require('playwright');
const { removeSync } = require('../pipeline/fsPortable');

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8' };

const LARGEUR = 375;
// Adresse, puis élément que la page ne montre qu'une fois ses données lues.
const PAGES = [
  ['/index.html', 'footer.attrib .installation'],
  ['/archives.html', '#editions tr'],
  ['/edition.html?annee=1951&etape=14', '#stage-points tbody tr'],
  ['/tour.html?id=1', '#tour-stages tr'],
  ['/stage.html?id=1', '#profile-box svg'],
  ['/passages.html?q=Galibier', '#passages-results .passage-lieu'],
  ['/cols.html', '#cols-table tbody tr'],
  ['/col.html?id=col-galibier', '#col-main[data-ready="1"]'],
  ['/villes.html', '#villes-table tbody tr'],
  ['/coureurs.html', '#coureurs-table tbody tr'],
  ['/femmes.html', '.femmes-edition tbody tr'],
  ['/chiffres.html', '#chiffres-series svg'],
  ['/departements.html', '#dep-table tr'],
  ['/ensemble.html', '#ens-carte[data-pret] canvas'],
  ['/premieres.html', '#premieres-frise li'],
  ['/toit.html', '#toit-table tbody tr'],
  ['/victoires.html', '#victoires-barres li'],
  ['/explorer.html', 'header.topbar nav a[aria-current="page"]'],
  ['/methode.html', '#glossaire .glossaire-terme'],
];

/** Serveur de fichiers minimal, borné au dossier servi. */
function servir(racine) {
  const srv = http.createServer((req, res) => {
    let rel;
    try { rel = decodeURIComponent(req.url.split(/[?#]/)[0]); } catch { rel = '/'; }
    const f = path.join(racine, rel.endsWith('/') ? `${rel}index.html` : rel);
    if (!f.startsWith(racine + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(f, (err, buf) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      res.end(buf);
    });
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

async function main() {
  const debut = Date.now();
  const moteur = process.env.E2E_MOTEUR || 'webkit';
  const type = playwright[moteur];
  if (moteur === 'webkit' && !fs.existsSync(type.executablePath())) {
    const message = 'WebKit absent (npx playwright install --with-deps webkit) : RIEN N\'EST VÉRIFIÉ sous WebKit ici.';
    if (process.env.CI) { console.error(`✗ ${message}`); process.exit(1); }
    console.warn(`⚠ ${message}`);
    return;
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-e2e-webkit-'));
  const dist = path.join(tmp, 'dist');
  let srv = null;
  let navigateur = null;
  const echecs = [];
  try {
    execFileSync(process.execPath, [path.join(__dirname, 'build-site.js')],
      { env: { ...process.env, ETAPEFORGE_DIST_DIR: dist }, stdio: ['ignore', 'ignore', 'inherit'] });
    srv = await servir(dist);
    const BASE = `http://127.0.0.1:${srv.address().port}`;
    navigateur = await type.launch(moteur === 'chromium' && process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {});
    for (const [url, pret] of PAGES) {
      const ctx = await navigateur.newContext({
        ...playwright.devices['iPhone 13 Mini'], viewport: { width: LARGEUR, height: 812 }, serviceWorkers: 'block',
      });
      const page = await ctx.newPage();
      const errs = [];
      await page.route('**/*', (r) => (r.request().url().startsWith(BASE) || r.request().url().startsWith('data:') ? r.continue() : r.abort()));
      page.on('pageerror', (e) => errs.push(`JS : ${e.message}`));
      page.on('console', (m) => {
        const src = m.location()?.url || '';
        // Les requêtes externes coupées ci-dessus ne sont pas des erreurs de
        // la page ; WebKit ne donne pas toujours leur adresse.
        if (m.type() !== 'error' || !src.startsWith(BASE) || /Failed to load resource/.test(m.text())) return;
        errs.push(`console : ${m.text()}`);
      });
      page.on('response', (r) => { if (r.url().startsWith(BASE) && r.status() >= 400) errs.push(`HTTP ${r.status()} : ${r.url().slice(BASE.length)}`); });
      await page.goto(BASE + url, { waitUntil: 'load' });
      try {
        await page.waitForSelector(pret, { state: 'attached', timeout: 15000 });
      } catch {
        errs.push(`contenu absent : « ${pret} » jamais rendu`);
      }
      await page.waitForTimeout(1000); // erreurs tardives
      // Comparé à la largeur demandée : en émulation mobile, innerWidth
      // s'élargit avec le contenu et ne voyait pas le débordement.
      // eslint-disable-next-line no-undef -- exécuté dans le navigateur
      const deborde = (await page.evaluate(() => document.documentElement.scrollWidth)) - LARGEUR;
      if (deborde > 1) errs.push(`débordement horizontal de ${deborde} px`);
      if (url === '/index.html' && !/Sur iPhone et iPad/.test(await page.textContent('footer.attrib'))) {
        errs.push('accueil sans le mode d\'emploi d\'installation sur iPhone');
      }
      console.log(`${errs.length ? '✗' : '✔'} ${moteur} 375px ${url}`);
      if (errs.length) echecs.push(`${url}\n    ${errs.join('\n    ')}`);
      await ctx.close();
    }
  } finally {
    if (navigateur) await navigateur.close();
    if (srv) await new Promise((ok) => srv.close(ok));
    removeSync(tmp);
  }
  if (echecs.length) {
    console.error(`\n✗ ${echecs.length} page(s) en échec sous ${moteur} :\n  ${echecs.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`\nE2E ${moteur} à 375 px : ${PAGES.length} pages en ${((Date.now() - debut) / 1000).toFixed(1)} s, construction du site comprise.`);
}

main().catch((err) => { console.error(err); process.exit(1); });
