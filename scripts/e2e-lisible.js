#!/usr/bin/env node
'use strict';
// Pages à lire dans un vrai navigateur, JavaScript désactivé (story 50.7).
// Les pages `partage/` (story 50.1) n'existent que sur le site construit :
// `npm run e2e` ouvre le serveur local et ne les voit jamais. Ce script
// construit le site dans un dossier temporaire, le sert, et échoue si, à
// 1440 ou 375 px, sans script :
//   - le contenu attendu n'est pas dans la page (titre, étapes, lieux,
//     passages) — c'est la promesse de ces pages ;
//   - une ressource locale échoue (feuille de style, icône) ;
//   - la page déborde horizontalement ;
//   - un lien interne mène à une page absente ou à une ancre absente, ou
//     si un lien attendu manque (vers les lieux, vers les étapes) ;
// puis, scripts actifs (axe en a besoin, la page n'en charge aucun), si une
// violation WCAG 2.2 A/AA est relevée, quelle que soit sa gravité.
// Sans réseau : toute requête hors du serveur local est coupée.
//
// Usage : npm run e2e:lisible   (E2E_CHROMIUM : navigateur déjà installé)

const { execFileSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { removeSync } = require('../pipeline/fsPortable');

const LARGEURS = [1440, 375];
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8' };

/** Serveur de fichiers minimal, borné au dossier servi. */
function servir(racine) {
  const srv = http.createServer((req, res) => {
    let rel;
    try { rel = decodeURIComponent(req.url.split(/[?#]/)[0]); } catch { rel = '/'; }
    let f = path.join(racine, rel);
    if (f !== racine && !f.startsWith(racine + path.sep)) { res.writeHead(403); return res.end(); }
    if (rel.endsWith('/')) f = path.join(f, 'index.html');
    fs.readFile(f, (err, buf) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      res.end(buf);
    });
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-e2e-lisible-'));
  const dist = path.join(tmp, 'dist');
  let srv = null;
  let navigateur = null;
  const echecs = [];
  try {
    // Base vide dans le dossier temporaire : les pages à lire ne dépendent
    // que des itinéraires transcrits du dépôt, pas de la base locale.
    execFileSync(process.execPath, [path.join(__dirname, 'build-site.js')],
      { env: { ...process.env, ETAPEFORGE_DB: '', ETAPEFORGE_DATA_DIR: path.join(tmp, 'data'), ETAPEFORGE_DIST_DIR: dist }, stdio: ['ignore', 'ignore', 'inherit'] });
    srv = await servir(dist);
    const BASE = `http://127.0.0.1:${srv.address().port}`;

    // Échantillon tiré du site construit : la plus ancienne et la plus
    // récente édition, le col le plus visité (premier du sommaire), le
    // sommaire, et une page interactive pour son bandeau <noscript>.
    const sommaire = fs.readFileSync(path.join(dist, 'partage', 'index.html'), 'utf8');
    const editions = [...sommaire.matchAll(/href="(edition-\d{4}\.html)"/g)].map((m) => m[1]).sort();
    const col = /href="(col-[^"]+\.html)"/.exec(sommaire);
    const lieu = /href="(lieu-[^"]+\.html)"/.exec(fs.readFileSync(path.join(dist, 'partage', 'lieux.html'), 'utf8'));
    if (!editions.length || !col || !lieu) throw new Error('sommaire sans édition, sans col ou sans lieu : le site construit est vide');
    const pages = [
      // `liens` : sélecteur dont la page doit porter au moins un lien.
      { url: `/partage/${editions[0]}`, pret: '.etape-lisible ol.lieux li', min: 20, liens: 'a[href^="lieu-"]' },
      { url: `/partage/${editions[editions.length - 1]}`, pret: '.etape-lisible ol.lieux li', min: 20, liens: 'a[href^="lieu-"]' },
      { url: `/partage/${col[1]}`, pret: 'table.stats tbody tr', min: 2 },
      { url: '/partage/index.html', pret: 'ul.sommaire-cols li a', min: 100, liens: 'a[href="lieux.html"]' },
      // Pages de lieu (story 50.8) : le sommaire et son premier lieu.
      { url: '/partage/lieux.html', pret: 'ul.sommaire-cols li a', min: 20, liens: 'a[href="lieux-s.html"]' },
      { url: '/partage/lieux-s.html', pret: 'ul.sommaire-cols li a', min: 100 },
      { url: `/partage/${lieu[1]}`, pret: 'table.stats tbody tr', min: 2, liens: 'a[href^="edition-"]' },
      { url: '/edition.html', pret: 'noscript', min: 1 },
    ];

    const ancres = new Map(); // fichier → identifiants d'ancre, ou null s'il n'existe pas
    navigateur = await chromium.launch(process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {});
    for (const largeur of LARGEURS) {
      const ctx = await navigateur.newContext({ viewport: { width: largeur, height: 900 }, javaScriptEnabled: false });
      for (const p of pages) {
        const page = await ctx.newPage();
        const errs = [];
        await page.route('**/*', (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
        page.on('response', (r) => { if (r.url().startsWith(BASE) && r.status() >= 400) errs.push(`${r.status()} ${r.url().slice(BASE.length)}`); });
        await page.goto(`${BASE}${p.url}`, { waitUntil: 'load' });
        const n = await page.locator(p.pret).count();
        if (n < p.min) errs.push(`contenu absent sans script : ${n} « ${p.pret} » (attendu au moins ${p.min})`);
        if (!(await page.locator('h1').first().innerText()).trim()) errs.push('titre h1 vide');
        // Sans script, page.evaluate reste disponible (protocole du navigateur).
        const deborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); // eslint-disable-line no-undef
        if (deborde > 0) errs.push(`débordement horizontal de ${deborde} px`);
        if (p.liens && !(await page.locator(p.liens).count())) errs.push(`aucun lien « ${p.liens} »`);
        // Liens internes : chacun mène à une page servie, et son ancre y existe.
        const liens = await page.evaluate(() => [...new Set([...document.querySelectorAll('main a[href]')].map((a) => a.href))]); // eslint-disable-line no-undef
        let morts = 0;
        for (const l of liens.filter((x) => x.startsWith(BASE))) {
          const u = new URL(l);
          const f = path.join(dist, decodeURIComponent(u.pathname));
          if (!ancres.has(f)) ancres.set(f, fs.existsSync(f) ? new Set([...fs.readFileSync(f, 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])) : null);
          const ids = ancres.get(f);
          const mort = !ids ? 'lien mort' : (u.hash && f.endsWith('.html') && !ids.has(decodeURIComponent(u.hash.slice(1))) ? 'ancre absente' : null);
          if (mort && morts++ < 5) errs.push(`${mort} : ${l.slice(BASE.length)}`);
        }
        if (morts > 5) errs.push(`… et ${morts - 5} autre(s) lien(s) en échec`);
        console.log(`${errs.length ? '✗' : '✔'} ${largeur}px sans script ${p.url}`);
        if (errs.length) echecs.push({ ou: `${largeur}px ${p.url}`, errs });
        await page.close();
      }
      await ctx.close();
    }
    // Accessibilité : axe injecte un script, donc contexte ordinaire.
    const ctx = await navigateur.newContext({ viewport: { width: 375, height: 900 } });
    for (const p of pages.filter((x) => x.url.startsWith('/partage/'))) {
      const page = await ctx.newPage();
      await page.route('**/*', (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
      await page.goto(`${BASE}${p.url}`, { waitUntil: 'load' });
      const res = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
      const errs = res.violations.map((v) => `axe ${v.id} (${v.impact}) : ${v.nodes.length} élément(s), ex. ${String(v.nodes[0].html).slice(0, 160)}`);
      console.log(`${errs.length ? '✗' : '✔'} axe ${p.url}`);
      if (errs.length) echecs.push({ ou: `axe ${p.url}`, errs });
      await page.close();
    }
    await ctx.close();
  } finally {
    if (navigateur) await navigateur.close();
    if (srv) await new Promise((ok) => srv.close(ok));
    removeSync(tmp);
  }
  if (echecs.length) {
    console.error(`\n✗ ${echecs.length} page(s) à lire en échec :`);
    for (const e of echecs) { console.error(`  ${e.ou}`); for (const x of e.errs) console.error(`    ${x}`); }
    process.exit(1);
  }
  console.log('\nE2E pages à lire : contenu présent sans script, sans débordement ni violation.');
}

main().catch((err) => { console.error(err); process.exit(1); });
