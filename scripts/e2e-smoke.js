#!/usr/bin/env node
'use strict';
// Test de bout en bout minimal dans un vrai navigateur (Epic 27.3, piste 3 de
// docs/TESTING.md) : démarre le serveur sur la base de la démo hors-ligne
// (`npm run demo` d'abord), ouvre chaque écran en desktop (1440 px) et en
// mobile (375 px), et échoue si :
//   - l'élément que le JS de l'écran remplit n'apparaît pas (page blanche,
//     script absent ou cassé avant rendu — trouvaille de relecture adverse :
//     sans ce contrôle, une page vide passait au vert) ;
//   - une erreur JavaScript ou une erreur console de la page elle-même, y
//     compris jusqu'à 2 s après le rendu (erreur tardive) ;
//   - une requête vers le serveur local échoue (404/500 compris) ;
//   - un débordement horizontal (scrollWidth > largeur de la fenêtre) ;
//   - une violation d'accessibilité « serious » ou « critical » (axe-core,
//     WCAG 2.2 A/AA ; story 42.3, issue #567) ;
//   - en mobile, avec le texte agrandi à 200 %, un débordement horizontal ;
//   - un nombre affiché avec plus de 2 décimales, un bouton de ligne
//     (.row-toggle) de moins de 24×24 px, et, en mobile, un tableau d'étapes
//     plus large que sa carte (issue #695).
// Les requêtes externes (tuiles IGN/OSM, CDN) sont coupées : le test reste
// déterministe, sans réseau, comme le reste de la porte bloquante.
//
// Usage : npm run demo && npm run e2e

const { spawn } = require('child_process');
const net = require('net');
const path = require('path');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');

const VIEWPORTS = [{ width: 1440, height: 900 }, { width: 375, height: 800 }];
const GRACE_MS = 2000;
// États qui n'existent qu'après une action (relecture adverse du 25/11/2026 :
// le nom de côte, devenu bouton, était illisible au survol — fond sombre du
// survol global des boutons — sans que l'analyse de l'état initial le voie).
const INTERACT = {
  // Issue #702 : bulle « ? » ouverte (audit axe avec la bulle visible).
  '/edition.html': async (page) => {
    const b = page.locator('.aide').first();
    await b.click();
    await page.waitForSelector('.aide-bulle:not([hidden])', { timeout: 3000 });
  },
  '/cols.html': async (page) => {
    const toggle = page.locator('.row-toggle').first();
    await toggle.click();
    await page.waitForSelector('.climb-expand', { state: 'attached', timeout: 5000 });
    await toggle.hover();
  },
};
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const BLOCKING = new Set(['serious', 'critical']);
// Pages publiées sur le site public : aucune violation, quelle que soit sa
// gravité (issue #709) ; l'éditeur local garde le seuil « serious ».
const LOCALES = new Set(['/diag.html', '/traces.html']);

// Élément rempli par le JS de chaque écran (vérifié sur la démo hors-ligne) :
// sa présence prouve que la page a réellement rendu ses données.
const READY = {
  '/index.html': '#challenge-text:not(:empty)',
  '/archives.html': '#editions tr',
  '/cols.html': '#cols-table tbody tr',
  '/compare.html': '#sel-a option',
  '/diag.html': '#quota-table tr',
  '/traces.html': '#suunto-box > *',
  '/stage.html': '#profile-box svg',
  '/tour.html': '#tour-stages tr',
  '/edition.html': '#stage-points tbody tr',
  '/passages.html': '#passages-results .passage-lieu',
  '/col.html': '#col-main[data-ready="1"]',
  '/methode.html': '#glossaire .glossaire-terme',
  '/villes.html': '#villes-table tbody tr',
  '/coureurs.html': '#coureurs-table tbody tr',
  '/femmes.html': '.femmes-edition tbody tr',
  '/chiffres.html': '#chiffres-series svg',
  // Rendu par le script commun : menu avec l'entrée courante (#693).
  '/explorer.html': 'header.topbar nav a[aria-current="page"]',
  // Pages d'histoire restées hors de l'e2e jusqu'à la story 50.5.
  '/departements.html': '#dep-table tr',
  '/ensemble.html': '#ens-carte[data-pret] canvas',
  '/premieres.html': '#premieres-frise li',
  '/toit.html': '#toit-table tbody tr',
  '/victoires.html': '#victoires-barres li',
};

/** Port libre attribué par l'OS : jamais de collision avec un serveur déjà lancé. */
function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitForServer(base, child) {
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error(`le serveur s'est arrêté (code ${child.exitCode}) avant d'être prêt`);
    try {
      const r = await fetch(`${base}/api/status`);
      const body = r.ok ? await r.json() : null;
      // Vérifie que c'est bien NOTRE serveur, hors-ligne — pas un autre
      // processus qui écouterait sur ce port.
      if (body && body.offline === true) return;
    } catch { /* pas encore prêt */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`serveur injoignable sur ${base}`);
}

async function main() {
  const PORT = Number(process.env.E2E_PORT) || (await freePort());
  const BASE = `http://127.0.0.1:${PORT}`;
  const server = spawn(process.execPath, [path.join(__dirname, '..', 'backend', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), ETAPEFORGE_OFFLINE: '1' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => { server.kill(); process.exit(130); });
  }
  const failures = [];
  let browser;
  try {
    await waitForServer(BASE, server);
    const stages = await (await fetch(`${BASE}/api/stages`)).json();
    const editions = await (await fetch(`${BASE}/api/editions`)).json();
    const done = stages.find((s) => s.state === 'done');
    if (!done || !editions.length) throw new Error('base vide : lancer `npm run demo` avant `npm run e2e`');
    const pages = [
      '/index.html', '/archives.html', '/cols.html', '/compare.html', '/diag.html', '/traces.html',
      `/stage.html?id=${done.id}`, `/tour.html?id=${editions[0].id}`,
      '/edition.html?annee=1965&etape=11',
      // Édition tracée (story 49.2) : route, relief et bouton GPX.
      '/edition.html?annee=1951&etape=14',
      // « Placé : au village éponyme » écrasait la colonne du lieu (49.17).
      '/edition.html?annee=1963&etape=14',
      // 1967 : « 9,300000000000004 » km au profil avant l'issue #695.
      '/edition.html?annee=1967',
      '/passages.html?q=Galibier',
      '/col.html?q=galibier', '/col.html?id=col-galibier',
      // Nom long : l'étiquette permanente reste dans la carte (relecture #704).
      // Ancien identifiant d'une fiche réunie (#921) : contrôlé plus bas.
      '/col.html?id=montee-saint-nizier-moucherotte',
      '/methode.html#ecart',
      // Villes-étapes (#768) : classement, puis fiche d'une ville.
      '/villes.html', '/villes.html?id=paris-75', '/chiffres.html',
      // Vainqueurs (#781) : liste, puis fiche d'un coureur (Eddy Merckx).
      '/coureurs.html', '/coureurs.html?id=Q103756', '/femmes.html', '/femmes.html?coureuse=demi-vollering',
      // Page de regroupement du menu (#693).
      '/explorer.html',
      // Départements, premières fois, toit du Tour, victoires par pays
      // (story 50.5 : publiées, liées depuis Explorer, jamais ouvertes ici).
      '/departements.html', '/ensemble.html', '/premieres.html', '/toit.html', '/victoires.html',
      // Ancre mal formée : la page reste entière (relecture adverse #702).
      '/methode.html#%E0%A4%A',
    ];

    // E2E_CHROMIUM : navigateur déjà installé dont la version ne correspond pas
    // au paquet playwright du dépôt (ex. bac à sable cloud, /opt/pw-browsers/chromium) ;
    // en CI, `npx playwright install chromium` installe la bonne version.
    browser = await chromium.launch(process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {});
    for (const vp of VIEWPORTS) {
      for (const url of pages) {
        const ctx = await browser.newContext({ viewport: vp });
        const page = await ctx.newPage();
        const errs = [];
        await page.route('**/*', (route) => {
          const u = route.request().url();
          return u.startsWith(BASE) || u.startsWith('data:') ? route.continue() : route.abort();
        });
        page.on('pageerror', (e) => errs.push(`JS : ${e.message}`));
        page.on('console', (m) => {
          if (m.type() !== 'error') return;
          const src = m.location()?.url || '';
          // Une requête externe coupée volontairement ci-dessus produit une
          // erreur console attribuée à son URL externe : seule la page locale compte.
          if (src && !src.startsWith(BASE)) return;
          if (/Failed to load resource/.test(m.text()) && !src) return;
          errs.push(`console : ${m.text()}`);
        });
        page.on('response', (r) => {
          if (r.url().startsWith(BASE) && r.status() >= 400) errs.push(`HTTP ${r.status()} : ${r.url().slice(BASE.length)}`);
        });
        await page.goto(BASE + url, { waitUntil: 'networkidle' });
        const ready = READY[url.split(/[?#]/)[0]];
        try {
          await page.waitForSelector(ready, { state: 'attached', timeout: 5000 });
        } catch {
          errs.push(`contenu absent : « ${ready} » jamais rendu`);
        }
        // Ancien identifiant d'une fiche réunie : l'adresse devient celle
        // de la fiche, qui dit l'autre nom (issue #921).
        if (url === '/col.html?id=montee-saint-nizier-moucherotte') {
          if (!page.url().endsWith('/col.html?id=cote-saint-nizier-moucherotte')) errs.push(`ancien identifiant de col non remplacé : ${page.url()}`);
          if (!/Montée de Saint-Nizier-du-Moucherotte/.test(await page.textContent('#col-autres-noms'))) errs.push('fiche réunie : autre nom non affiché');
        }
        if (server.exitCode !== null) errs.push(`le serveur s'est arrêté (code ${server.exitCode})`);
        await page.waitForTimeout(GRACE_MS); // erreurs tardives (timers, rendus différés)
        // Lien vers une étape : son titre est dans l'écran une fois la page
        // chargée, récit compris (issue #966 ; à 1 251 px sous le haut avant).
        if (url === '/edition.html?annee=1965&etape=11') {
          // eslint-disable-next-line no-undef -- exécuté dans le navigateur (page.evaluate)
          const haut = await page.evaluate(() => Math.round(document.getElementById('stage-title').getBoundingClientRect().top));
          if (haut < 0 || haut > vp.height / 2) errs.push(`lien d'étape : titre de l'étape à ${haut} px du haut de l'écran`);
        }
        // eslint-disable-next-line no-undef -- exécuté dans le navigateur (page.evaluate)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (overflow > 1) errs.push(`débordement horizontal de ${overflow} px`);
        // Issue #928 : mesure de lecture, interlignage, hiérarchie des
        // titres, champs. Le « 0 » de la police donne la largeur de
        // référence (unité ch).
        /* eslint-disable no-undef -- exécuté dans le navigateur (page.evaluate) */
        const lecture = await page.evaluate(() => {
          const visible = (e) => e.getClientRects().length > 0;
          const zero = (el) => {
            const c = document.createElement('canvas').getContext('2d');
            const s = getComputedStyle(el);
            c.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
            return c.measureText('0').width;
          };
          const ps = [...document.querySelectorAll('main p')].filter(visible);
          const tailles = (sel) => [...document.querySelectorAll(sel)].filter(visible).map((e) => parseFloat(getComputedStyle(e).fontSize));
          const [h1, h2, h3] = ['main h1', 'main h2', 'main h3'].map(tailles);
          return {
            larges: ps.filter((p) => p.clientWidth > 72 * zero(p) + 1).length,
            // « normal » (aucune règle) est un échec : parseFloat rend NaN, et
            // NaN < 1,5 est faux (relecture adverse).
            serres: ps.filter((p) => !(parseFloat(getComputedStyle(p).lineHeight) / parseFloat(getComputedStyle(p).fontSize) >= 1.5)).length,
            titres: (h1.length && h2.length && Math.min(...h1) <= Math.max(...h2)) || (h2.length && h3.length && Math.min(...h2) <= Math.max(...h3)),
            champs: [...document.querySelectorAll('main input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=color]):not([type=hidden]), main select, main textarea')]
              .filter((e) => visible(e) && !e.closest('.wp-list'))
              .filter((e) => e.getBoundingClientRect().height < 43.5 || parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.id || e.name || e.tagName),
            // Issue #935 : sur mobile, en-têtes repliés et première colonne
            // figée ; au-dessus, pas de colonne figée.
            // Les tableaux empilés en blocs n'en sont pas (leur ::before porte
            // l'intitulé de la cellule).
            tableaux: [...document.querySelectorAll('.scrollx table.stats.aligne:not(#edition-stages):not(#edition-controle-table):not(#tour-stages):not(#stage-points):not(.carnet)')].filter(visible).filter((t) => {
              const th = t.querySelector('th'); const un = t.querySelector('th:first-child, td:first-child');
              if (!th || !un) return false;
              const replie = getComputedStyle(th).whiteSpace === 'normal'; const fige = getComputedStyle(un).position === 'sticky';
              // Au-dessus : seule la colonne figée est propre au mobile (le palmarès
              // replie ses en-têtes à toute largeur).
              return window.innerWidth <= 640 ? !(replie && fige) : fige;
            }).map((t) => t.id || t.className),
            intitules: window.innerWidth <= 640 ? [...document.querySelectorAll('#edition-stages td[data-label], #edition-controle-table td[data-label], #tour-stages td[data-label], #stage-points td[data-label], .carnet td[data-label], #cmp-table td')].filter(visible).filter((c) => getComputedStyle(c, '::before').position !== 'static' || getComputedStyle(c).position === 'sticky').length : 0,
          };
        });
        /* eslint-enable no-undef */
        if (lecture.larges) errs.push(`${lecture.larges} paragraphe(s) plus large(s) que 72 caractères « 0 »`);
        if (lecture.serres) errs.push(`${lecture.serres} paragraphe(s) à l'interlignage sous 1,5`);
        if (lecture.titres) errs.push('hiérarchie des titres : h1 > h2 > h3 non tenue');
        if (lecture.champs.length) errs.push(`champ(s) sous 44 px ou 16 px : ${lecture.champs.join(', ')}`);
        if (lecture.intitules) errs.push(`${lecture.intitules} cellule(s) empilée(s) dont l'intitulé ou la position est pris par la règle mobile (#935)`);
        if (lecture.tableaux.length) errs.push(`tableau(x) sans la règle mobile attendue (#935) : ${lecture.tableaux.join(', ')}`);
        // Issue #695 : nombres, cibles des boutons de ligne, tableaux d'étapes.
        /* eslint-disable no-undef -- exécuté dans le navigateur (page.evaluate) */
        const lisible = await page.evaluate(() => ({
          decimales: document.body.innerText.match(/\d[,.]\d{3,}/g) || [],
          petits: [...document.querySelectorAll('.row-toggle')].map((b) => b.getBoundingClientRect())
            .filter((r) => r.width > 0 && (r.width < 23.5 || r.height < 23.5)).length,
          lieuEcrase: [...document.querySelectorAll('#stage-points tbody td:nth-child(2)')].filter((c) => { const r = c.getBoundingClientRect(); return r.height > 0 && r.width < 80; }).length,
          larges: [...document.querySelectorAll('#edition-stages, #edition-controle-table, #tour-stages, #stage-points')]
            .filter((t) => t.closest('.card') && t.scrollWidth > t.closest('.card').clientWidth + 1).map((t) => t.id),
          // Issue #703 : texte des profils ≥ 11 px rendus, étiquettes sans chevauchement.
          svgPetit: [...document.querySelectorAll('#profile-box svg, #climbs svg, #overlay-box svg, svg.graph-annees')].flatMap((svg) => {
            const sc = svg.getBoundingClientRect().width / ((svg.viewBox && svg.viewBox.baseVal.width) || 1);
            return [...svg.querySelectorAll('text')].filter((t) => t.textContent.trim() && t.getBoundingClientRect().width > 0)
              .map((t) => parseFloat(getComputedStyle(t).fontSize) * sc).filter((px) => px < 10.9);
          }).length,
          // Rectangles orientés (getBBox + getCTM), test par axes séparateurs :
          // la boîte droite d'une oblique déborde sur sa voisine parallèle.
          chevauche: (() => {
            const polys = [...document.querySelectorAll('#profile-box svg text.som')].filter((t) => t.textContent.trim()).map((t) => {
              const b = t.getBBox();
              const m = t.getScreenCTM();
              return [[b.x, b.y], [b.x + b.width, b.y], [b.x + b.width, b.y + b.height], [b.x, b.y + b.height]]
                .map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
            });
            const separes = (p, q) => [p, q].some((poly) => poly.some((a, k) => {
              const b = poly[(k + 1) % poly.length];
              const n = [b[1] - a[1], a[0] - b[0]];
              const pr = (pp) => pp.map((c) => c[0] * n[0] + c[1] * n[1]);
              const [pa, qa] = [pr(p), pr(q)];
              const len = Math.hypot(n[0], n[1]) || 1;
              return Math.max(...pa) <= Math.min(...qa) + len || Math.max(...qa) <= Math.min(...pa) + len;
            }));
            let n = 0;
            for (let a = 0; a < polys.length; a++) for (let b = a + 1; b < polys.length; b++) if (!separes(polys[a], polys[b])) n++;
            return n;
          })(),
          // Issue #704 : tuiles désaturées, tracés bordés, col nommé, frise.
          tuiles: [...document.querySelectorAll('.leaflet-tile-pane > .leaflet-layer.fond-actuel')].filter((t) => !/saturate/.test(getComputedStyle(t).filter)).length
            + (document.querySelector('.leaflet-tile-pane') && !document.querySelector('.leaflet-tile-pane > .fond-actuel') ? 1 : 0),
          traces: (() => {
            const paths = [...document.querySelectorAll('.leaflet-overlay-pane path')];
            const lisere = paths.filter((x) => x.getAttribute('stroke') === '#141414').length;
            const pleins = paths.filter((x) => !x.getAttribute('stroke-dasharray') && x.getAttribute('stroke') !== '#141414').length;
            return { lisere, pleins };
          })(),
          colNomme: document.querySelector('#map .leaflet-marker-pane, #map .leaflet-overlay-pane') && document.querySelector('#col-main')
            ? (document.querySelector('.col-etiquette')?.textContent || '').trim() : null,
          colDeborde: (() => {
            const e = document.querySelector('.col-etiquette');
            const m = document.querySelector('#map');
            if (!e || !m) return false;
            const [a, b] = [e.getBoundingClientRect(), m.getBoundingClientRect()];
            return a.left < b.left - 1 || a.right > b.right + 1;
          })(),
          decennies: [...document.querySelectorAll('.frise-decade')].map((d) => Math.round(d.getBoundingClientRect().top)),
        }));
        /* eslint-enable no-undef */
        // premieres.html : « 5,775 km » est la distance imprimée du prologue
        // de 1967, citée dans un texte sourcé — pas un flottant mal arrondi.
        const decimales = lisible.decimales.filter((v) => !(url.startsWith('/premieres.html') && v === '5,775')).slice(0, 3);
        if (decimales.length) errs.push(`nombre à plus de 2 décimales : ${decimales.join(', ')}`);
        if (lisible.svgPetit) errs.push(`${lisible.svgPetit} texte(s) de profil sous 11 px rendus`);
        if (lisible.chevauche) errs.push(`${lisible.chevauche} chevauchement(s) d'étiquettes de sommet`);
        if (lisible.tuiles) errs.push('tuiles de carte non désaturées');
        if (lisible.traces.pleins && !lisible.traces.lisere) errs.push(`tracé sans liseré (${lisible.traces.pleins} tracé(s))`);
        if (lisible.colNomme === '') errs.push('pastille du col sans nom');
        if (lisible.colDeborde) errs.push('nom du col coupé par le bord de la carte');
        if (vp.width < 500 && lisible.decennies.length > 1 && new Set(lisible.decennies).size !== lisible.decennies.length) errs.push('frise : plusieurs décennies sur une même ligne');
        if (lisible.petits) errs.push(`${lisible.petits} bouton(s) de ligne de moins de 24×24 px`);
        if (lisible.lieuEcrase) errs.push(`${lisible.lieuEcrase} lieu(x) à moins de 80 px de large`);
        if (vp.width < 500 && lisible.larges.length) errs.push(`tableau plus large que sa carte : ${lisible.larges.join(', ')}`);
        // Les marqueurs de carte se chevauchent selon le zoom (cible « partiellement
        // masquée ») : la règle target-size n'y a pas de sens, la liste des villes
        // de la page en est l'équivalent accessible. Tout le reste est contrôlé.
        const audit = async (state) => {
          const axe = await new AxeBuilder({ page }).withTags(AXE_TAGS).exclude('.leaflet-marker-pane').analyze();
          const publique = !LOCALES.has(url.split(/[?#]/)[0]);
          for (const v of axe.violations.filter((x) => publique || BLOCKING.has(x.impact))) {
            const where = v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ');
            errs.push(`accessibilité${state} (${v.impact}) ${v.id} : ${v.help} — ${v.nodes.length} élément(s) : ${where}`);
          }
        };
        await audit('');
        const interact = INTERACT[url.split(/[?#]/)[0]];
        if (interact) {
          try {
            await interact(page);
            await audit(' après interaction');
          } catch (e) {
            errs.push(`interaction impossible : ${e.message.split('\n')[0]}`);
          }
        }
        if (vp.width < 500) {
          // Texte système à 200 % (WCAG 1.4.4) : rien ne doit déborder en largeur.
          await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
          await page.waitForTimeout(300);
          // eslint-disable-next-line no-undef -- exécuté dans le navigateur (page.evaluate)
          const big = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          if (big > 1) errs.push(`texte à 200 % : débordement horizontal de ${big} px`);
        }
        // Issue #692 : aucun mot coupé en deux (« Toulo/use ») dans les noms
        // d'étape et de lieu des tableaux, à toutes les largeurs.
        /* eslint-disable no-undef -- exécuté dans le navigateur (page.evaluate) */
        const coupes = await page.evaluate(() => {
          const out = [];
          for (const a of document.querySelectorAll('table.stats td a, table.stats td')) {
            const t = a.firstChild;
            if (!t || t.nodeType !== 3) continue;
            const re = /[\p{L}']{4,}/gu;
            let m;
            while ((m = re.exec(t.data)) && out.length < 3) {
              const r = document.createRange();
              r.setStart(t, m.index);
              r.setEnd(t, m.index + m[0].length);
              const lignes = new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top)));
              if (lignes.size > 1) out.push(m[0]);
            }
          }
          return out;
        });
        /* eslint-enable no-undef */
        if (coupes.length) errs.push(`mot coupé dans un tableau : ${coupes.join(', ')}`);
        const label = `${vp.width}px ${url}`;
        if (errs.length) failures.push(`${label}\n    ${errs.join('\n    ')}`);
        else console.log(`✔ ${label}`);
        await ctx.close();
      }
    }
    // Issue #692 : de 721 à 1440 px, aucun lien de nav sur deux lignes ;
    // quand ils ne tiennent pas, menu ☰ de 44×44 px relié à la nav.
    for (const width of [721, 768, 800, 1024, 1100, 1280, 1440]) {
      const ctx = await browser.newContext({ viewport: { width, height: 800 } });
      const page = await ctx.newPage();
      await page.route('**/*', (route) => (route.request().url().startsWith(BASE) ? route.continue() : route.abort()));
      await page.goto(`${BASE}/passages.html?q=Galibier`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(300);
      /* eslint-disable no-undef -- exécuté dans le navigateur (page.evaluate) */
      const nav = await page.evaluate(() => {
        const header = document.querySelector('header.topbar');
        const toggle = document.getElementById('nav-toggle');
        const r = toggle.getBoundingClientRect();
        const lignes = [...header.querySelectorAll('nav a')].filter((a) => a.getClientRects().length).map((a) => {
          const range = document.createRange();
          range.selectNodeContents(a);
          return { t: a.textContent, n: new Set([...range.getClientRects()].map((x) => Math.round(x.top))).size };
        }).filter((x) => x.n > 1).map((x) => x.t);
        return {
          lignes, compact: header.classList.contains('nav-compact'),
          toggle: { w: r.width, h: r.height, controls: toggle.getAttribute('aria-controls') },
          deborde: header.scrollWidth > header.clientWidth + 1,
        };
      });
      /* eslint-enable no-undef */
      const errs = [];
      if (nav.lignes.length) errs.push(`lien de nav sur plusieurs lignes : ${nav.lignes.join(', ')}`);
      if (nav.deborde) errs.push('en-tête qui déborde');
      if (nav.compact && (nav.toggle.w < 44 || nav.toggle.h < 44 || nav.toggle.controls !== 'site-nav')) {
        errs.push(`menu ☰ de ${Math.round(nav.toggle.w)}×${Math.round(nav.toggle.h)} px, aria-controls=${nav.toggle.controls}`);
      }
      if (errs.length) failures.push(`nav ${width}px\n    ${errs.join('\n    ')}`);
      else console.log(`✔ nav ${width}px${nav.compact ? ' (menu)' : ''}`);
      // Issue #693 : la nav publique (cinq entrées) tient sur une ligne, sans
      // menu ☰, à toutes ces largeurs. Le mode statique est posé avant les
      // scripts de la page ; la nav se construit avant tout appel de données.
      const pub = await ctx.newPage();
      await pub.route('**/*', (route) => (route.request().url().startsWith(BASE) ? route.continue() : route.abort()));
      await pub.addInitScript(() => { window.EF_STATIC = true; }); // eslint-disable-line no-undef -- navigateur
      await pub.goto(`${BASE}/explorer.html`, { waitUntil: 'networkidle' });
      await pub.waitForTimeout(300);
      /* eslint-disable no-undef -- exécuté dans le navigateur (page.evaluate) */
      const navPub = await pub.evaluate(() => {
        const header = document.querySelector('header.topbar');
        const liens = [...header.querySelectorAll('nav a')];
        return {
          libelles: liens.map((a) => a.textContent),
          compact: header.classList.contains('nav-compact'),
          hauts: new Set(liens.map((a) => Math.round(a.getBoundingClientRect().top))).size,
          deborde: header.scrollWidth > header.clientWidth + 1,
          courant: header.querySelector('nav a[aria-current="page"]')?.textContent || '',
          logo: header.querySelector('a.logo')?.getAttribute('href') || '',
        };
      });
      /* eslint-enable no-undef */
      const errsPub = [];
      if (navPub.libelles.length !== 5) errsPub.push(`${navPub.libelles.length} entrées publiques : ${navPub.libelles.join(', ')}`);
      if (navPub.compact || navPub.hauts !== 1 || navPub.deborde) errsPub.push('la nav publique ne tient pas sur une ligne');
      if (navPub.courant !== 'Explorer') errsPub.push(`entrée courante « ${navPub.courant} » au lieu de « Explorer »`);
      if (!navPub.logo) errsPub.push('logo sans lien vers l’accueil');
      if (errsPub.length) failures.push(`nav publique ${width}px\n    ${errsPub.join('\n    ')}`);
      else console.log(`✔ nav publique ${width}px`);
      await ctx.close();
    }

    // Issue #705 : catalogue de 450 côtes sans profils embarqués (comme le
    // site statique) — 200 lignes, « Afficher plus », profil lu au dépliage,
    // un filtre repart de la première tranche.
    {
      // Service worker bloqué : il servirait /api/climbs sans passer par page.route.
      const ctx = await browser.newContext({ viewport: { width: 375, height: 800 }, serviceWorkers: 'block' });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', (e) => errs.push(`JS : ${e.message}`));
      const rows = Array.from({ length: 450 }, (_, i) => ({ id: i + 1, stage_id: 9000 + (i % 5), name: `Côte ${i + 1}`, category: '4', score: 5, length_km: 2, summit_ele_m: 2000 - i, avg_gradient: 3, max_gradient: 4, stage_name: 'Étape', edition_name: 'Tour', edition_id: 1 }));
      await page.route('**/api/climbs', (r) => r.fulfill({ json: rows }));
      await page.route('**/api/climbs/stage/*', async (r) => {
        const sid = Number(r.request().url().split('/').pop());
        if (sid === 9000) await new Promise((ok) => setTimeout(ok, 700)); // profil lent
        if (sid === 9003) return r.fulfill({ status: 500, body: 'panne' });
        const out = {};
        for (const c of rows.filter((x) => x.stage_id === sid)) out[c.id] = [{ fromKm: 0, toKm: 1, gradient: 3, ele0: 100, ele1: 130 }, { fromKm: 1, toKm: 2, gradient: 3, ele0: 130, ele1: 160 }];
        return r.fulfill({ json: out });
      });
      await page.goto(BASE + '/cols.html', { waitUntil: 'networkidle' });
      /* eslint-disable no-undef -- exécuté dans le navigateur (page.evaluate) */
      const compte = () => page.evaluate(() => ({ n: document.querySelectorAll('#cols-table tr[data-i]').length, styles: document.querySelectorAll('main [style]').length, plus: !document.getElementById('cols-more-wrap').hidden, focus: document.activeElement?.closest('tr')?.dataset.i }));
      /* eslint-enable no-undef */
      let c = await compte();
      if (c.n !== 200) errs.push(`${c.n} lignes rendues au départ (200 attendues)`);
      if (c.styles >= 500) errs.push(`${c.styles} éléments à style en ligne`);
      // Profil ouvert puis « Afficher plus » : il reste ouvert (lignes ajoutées).
      await page.locator('.row-toggle').nth(1).click();
      try { await page.waitForSelector('.climb-expand svg', { state: 'attached', timeout: 5000 }); } catch { errs.push('profil non chargé au dépliage'); }
      /* eslint-disable no-undef -- exécuté dans le navigateur (page.evaluate) */
      const etat = () => page.evaluate(() => ({ exp: [...document.querySelectorAll('.climb-expand')].map((x) => x.previousElementSibling?.dataset.i), ouverts: [...document.querySelectorAll('.row-toggle[aria-expanded="true"]')].map((b) => b.closest('tr').dataset.i), msg: document.querySelector('.climb-expand')?.textContent || '' }));
      /* eslint-enable no-undef */
      await page.click('#cols-more');
      c = await compte();
      if (c.n !== 400) errs.push(`${c.n} lignes après « Afficher plus » (400 attendues)`);
      if (c.focus !== '200') errs.push(`focus après « Afficher plus » sur la ligne ${c.focus} (200 attendue)`);
      await page.click('#cols-more');
      c = await compte();
      if (c.n !== 450 || c.plus) errs.push(`fin de liste : ${c.n} lignes, bouton ${c.plus ? 'encore visible' : 'masqué'}`);
      if ((await etat()).exp.join() !== '1') errs.push('« Afficher plus » a refermé le profil ouvert');
      // Dépliages concurrents : A (lent) puis B (rapide) — B gagne, un seul bouton ouvert.
      await page.locator('.row-toggle').nth(0).click(); // ligne 0 : étape 9000, lente
      await page.locator('.row-toggle').nth(2).click(); // ligne 2 : étape 9002
      await page.waitForTimeout(1000);
      let e = await etat();
      if (e.exp.join() !== '2' || e.ouverts.join() !== '2') errs.push(`dépliages concurrents : profil ${e.exp.join() || 'aucun'}, boutons ouverts ${e.ouverts.join() || 'aucun'} (2 attendu)`);
      // Double clic sur la ligne lente : ouvrir puis refermer avant la réponse.
      await page.locator('.row-toggle').nth(0).click();
      await page.locator('.row-toggle').nth(0).click();
      await page.waitForTimeout(1000);
      e = await etat();
      if (e.exp.length || e.ouverts.length) errs.push(`double clic : ${e.exp.length} profil(s) ouvert(s), ${e.ouverts.length} bouton(s) ouvert(s)`);
      // Panne de chargement : un message, pas un clic sans effet.
      await page.locator('.row-toggle').nth(3).click();
      await page.waitForTimeout(500);
      e = await etat();
      if (!/indisponible/.test(e.msg)) errs.push('panne de chargement du profil sans message');
      // Filtre qui garde plus de 200 lignes : on repart de la première tranche.
      await page.fill('#f-search', 'Côte');
      c = await compte();
      if (c.n !== 200) errs.push(`${c.n} lignes après filtre (200 attendues : le filtre repart de la première tranche)`);
      if (errs.length) failures.push(`cols.html pagination\n    ${errs.join('\n    ')}`);
      else console.log('✔ cols.html pagination (450 côtes)');
      await ctx.close();
    }

    // Relecture adverse #703 : rotation paysage → portrait, les profils de
    // côte suivent la nouvelle largeur (texte toujours ≥ 11 px).
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      // Hors réseau comme les autres contextes : un hôte externe lent (tuiles)
      // bloquait « networkidle » jusqu'au délai de 30 s (CI du 09/12/2026).
      await page.route('**/*', (route) => (route.request().url().startsWith(BASE) || route.request().url().startsWith('data:') ? route.continue() : route.abort()));
      await page.goto(`${BASE}/stage.html?id=${done.id}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#climbs svg', { state: 'attached', timeout: 5000 }).catch(() => {});
      await page.setViewportSize({ width: 375, height: 800 });
      await page.waitForTimeout(600);
      /* eslint-disable no-undef -- exécuté dans le navigateur (page.evaluate) */
      const petit = await page.evaluate(() => [...document.querySelectorAll('#climbs svg, #profile-box svg')].flatMap((svg) => {
        const sc = svg.getBoundingClientRect().width / ((svg.viewBox && svg.viewBox.baseVal.width) || 1);
        return [...svg.querySelectorAll('text')].filter((t) => t.textContent.trim() && t.getBoundingClientRect().width > 0)
          .map((t) => parseFloat(getComputedStyle(t).fontSize) * sc).filter((px) => px < 10.9);
      }).length);
      /* eslint-enable no-undef */
      if (petit) failures.push(`stage.html rotation 1280 → 375 px\n    ${petit} texte(s) de profil sous 11 px`);
      else console.log('✔ stage.html rotation 1280 → 375 px');
      await ctx.close();
    }

    // Issue #702 : bouton « ? » au toucher et au clavier, sur téléphone.
    {
      const ctx = await browser.newContext({ viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true });
      const page = await ctx.newPage();
      // Hors réseau comme les autres contextes : un hôte externe lent (tuiles)
      // bloquait « networkidle » jusqu'au délai de 30 s (CI du 09/12/2026).
      await page.route('**/*', (route) => (route.request().url().startsWith(BASE) || route.request().url().startsWith('data:') ? route.continue() : route.abort()));
      const errs = [];
      await page.goto(`${BASE}/stage.html?id=${done.id}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.aide', { state: 'attached', timeout: 5000 }).catch(() => errs.push('aucun bouton « ? » sur la fiche d’étape'));
      const b = page.locator('.aide').first();
      if (await b.count()) {
        await b.tap();
        /* eslint-disable no-undef -- exécuté dans le navigateur (page.evaluate) */
        const etat = () => page.evaluate(() => {
          const btn = document.querySelector('.aide');
          const bulle = document.getElementById(btn.getAttribute('aria-controls'));
          const r = bulle.getBoundingClientRect();
          return { ouvert: btn.getAttribute('aria-expanded'), visible: !bulle.hidden && r.width > 0, dedans: r.left >= 0 && r.right <= innerWidth + 1, focus: document.activeElement === btn, lien: !!bulle.querySelector('a[href*="methode.html#"]') };
        });
        /* eslint-enable no-undef */
        let e = await etat();
        if (e.ouvert !== 'true' || !e.visible) errs.push('bulle non ouverte au toucher');
        if (!e.dedans) errs.push('bulle hors de l’écran');
        if (!e.lien) errs.push('bulle sans lien vers la méthode');
        await page.keyboard.press('Escape');
        e = await etat();
        if (e.ouvert !== 'false' || e.visible) errs.push('Échap ne referme pas la bulle');
        if (!e.focus) errs.push('focus non rendu au bouton après Échap');
        await b.focus();
        await page.keyboard.press('Enter');
        e = await etat();
        if (e.ouvert !== 'true') errs.push('bulle non ouverte au clavier');
      }
      if (errs.length) failures.push(`bouton « ? » (stage.html, 375 px)\n    ${errs.join('\n    ')}`);
      else console.log('✔ bouton « ? » au toucher et au clavier');
      await ctx.close();
    }

    // Recherche unique (story 44.13, issue #778) : rien n'est chargé avant
    // le clic ; champ au clavier ; axe sans violation, champ ouvert.
    for (const largeur of [1280, 375]) {
      const ctx = await browser.newContext({ viewport: { width: largeur, height: 800 } });
      const page = await ctx.newPage();
      await page.route('**/*', (route) => (route.request().url().startsWith(BASE) ? route.continue() : route.abort()));
      const vues = [];
      page.on('request', (r) => { if (/recherche/.test(r.url())) vues.push(new URL(r.url()).pathname); });
      const errs = [];
      await page.goto(`${BASE}/col.html`, { waitUntil: 'load' });
      await page.waitForSelector('#col-main[data-ready="1"]');
      if (vues.length) errs.push(`chargé avant le clic : ${vues.join(', ')}`);
      await page.click('#nav-recherche');
      await page.waitForSelector('dialog.recherche[open]');
      /* eslint-disable no-undef -- exécuté dans le navigateur */
      await page.waitForFunction(() => !document.querySelector('#recherche-resultats').textContent.includes('Chargement'));
      if (vues.join() !== '/recherche.js,/api/recherche') errs.push(`chargements inattendus : ${vues.join(', ')}`);
      await page.keyboard.type('st flour');
      const liste = await page.evaluate(() => ({
        focus: document.activeElement.id,
        liens: [...document.querySelectorAll('#recherche-resultats a')].map((a) => a.getAttribute('href')),
        annonce: document.querySelector('#recherche-annonce').textContent,
        dedans: document.querySelector('dialog.recherche').getBoundingClientRect().right <= innerWidth + 1,
      }));
      if (liste.focus !== 'recherche-q') errs.push('focus hors du champ à l’ouverture');
      if (liste.liens[0] !== '/villes.html?id=saint-flour-15') errs.push(`premier résultat : ${liste.liens[0]}`);
      if (!/^\d+ résultats$/.test(liste.annonce)) errs.push(`annonce : « ${liste.annonce} »`);
      if (!liste.dedans) errs.push('champ hors de l’écran');
      const axe = await new AxeBuilder({ page }).analyze();
      for (const v of axe.violations) errs.push(`axe ${v.id} (${v.nodes.length})`);
      await page.keyboard.press('Escape');
      const ferme = await page.evaluate(() => ({ ouvert: !!document.querySelector('dialog.recherche[open]'), focus: document.activeElement.id }));
      /* eslint-enable no-undef */
      if (ferme.ouvert) errs.push('Échap ne ferme pas la recherche');
      if (ferme.focus !== 'nav-recherche') errs.push('focus non rendu au bouton après Échap');
      await page.click('#nav-recherche');
      await page.keyboard.press('Enter');
      await page.waitForURL(/villes\.html\?id=saint-flour-15/, { timeout: 5000 }).catch(() => errs.push('Entrée n’ouvre pas le premier résultat'));
      if (errs.length) failures.push(`recherche unique (${largeur} px)\n    ${errs.join('\n    ')}`);
      else console.log(`✔ recherche unique à ${largeur} px : à la demande, clavier, axe`);
      await ctx.close();
    }

    // Communes traversées (story 49.8) : une commune qu'aucun profil
    // n'imprime répond par son nom ; une autre, jamais traversée, renvoie à
    // la plus proche.
    {
      const d = require('../pipeline/communesTraversees').lire();
      const noms = new Map();
      for (const c of d.communes) noms.set(c[1], (noms.get(c[1]) || 0) + 1);
      const seule = (f) => d.communes.find((c) => noms.get(c[1]) === 1 && f(c));
      const passee = seule((c) => c[4].length === 1 && !c[5]);
      const jamais = seule((c) => !c[4].length && !c[5]);
      const page = await (await browser.newContext({ viewport: { width: 375, height: 800 } })).newPage();
      const errs = [];
      for (const [c, attendu] of [[passee, /1 étape tracée/], [jamais, /Aucune des \d+ étapes tracées n'y passe\. Commune traversée la plus proche/]]) {
        await page.goto(`${BASE}/passages.html?q=${encodeURIComponent(c[1])}`, { waitUntil: 'load' });
        await page.waitForSelector('#communes-liste h3', { timeout: 15000 }).catch(() => errs.push(`${c[1]} : pas de réponse`));
        const texte = await page.textContent('#communes');
        if (!attendu.test(texte)) errs.push(`${c[1]} : ${texte.replace(/\s+/g, ' ').slice(-200)}`);
        // eslint-disable-next-line no-undef -- exécuté dans le navigateur
        const trop = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (trop > 1) errs.push(`débordement horizontal de ${trop} px`);
      }
      if (errs.length) failures.push(`communes traversées\n    ${errs.join('\n    ')}`);
      else console.log(`✔ communes traversées : ${passee[1]} trouvée, ${jamais[1]} renvoyée à la plus proche`);
      await page.context().close();
    }

    // Adresse inconnue (story 49.18) : dite, pas remplacée en silence.
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      await page.route((u) => !u.href.startsWith(BASE), (route) => route.abort());
      const errs = [];
      for (const [url, ou, attendu] of [
        ['/col.html?id=col-inconnu', '#col-status', /« col-inconnu ».*\d+ cols ou côtes/],
        ['/edition.html?annee=2010&etape=99', '#etape-absente', /L'étape 99 .* 2010 : la page montre l'étape 1\./],
        ['/edition.html?annee=1915', '#annee-absente', /pas eu de Tour de France en 1915/],
      ]) {
        await page.goto(`${BASE}${url}`, { waitUntil: 'load' });
        const texte = await page.waitForFunction((sel) => {
          // eslint-disable-next-line no-undef -- exécuté dans le navigateur
          const e = document.querySelector(sel);
          return e && e.offsetHeight > 0 && e.textContent.trim();
        }, ou, { timeout: 8000 }).then((h) => h.jsonValue()).catch(() => '');
        if (!attendu.test(texte)) errs.push(`${url} : « ${texte} »`);
      }
      if (errs.length) failures.push(`adresse inconnue\n    ${errs.join('\n    ')}`);
      else console.log('✔ adresse inconnue : col, étape et année sans Tour le disent');
      await ctx.close();
    }

    // Montées d'un col (story 49.7) : un profil par versant, à la largeur de
    // la page, sans débordement.
    for (const largeur of [1280, 375]) {
      const ctx = await browser.newContext({ viewport: { width: largeur, height: 800 } });
      const page = await ctx.newPage();
      await page.route((u) => !u.href.startsWith(BASE), (route) => route.abort());
      const errs = [];
      await page.goto(`${BASE}/col.html?id=col-tourmalet`, { waitUntil: 'load' });
      await page.waitForSelector('#col-montees .versant-profil svg', { timeout: 8000 }).catch(() => errs.push('aucun profil de montée'));
      /* eslint-disable no-undef -- exécuté dans le navigateur */
      const etat = await page.evaluate(() => ({
        versants: document.querySelectorAll('#col-montees .versant').length,
        dessins: [...document.querySelectorAll('.versant-profil')].map((b) => [b.clientWidth, Number((b.querySelector('svg') || { getAttribute: () => '' }).getAttribute('viewBox').split(' ')[2])]),
        texte: document.getElementById('col-montees').textContent,
        // Premier au sommet (issue #1010) : après l'étape, noms sous leur
        // en-tête, et visible sans faire défiler le tableau.
        entetes: [...document.querySelectorAll('#col-passages thead th')].map((t) => t.textContent.trim()),
        premiers: [...document.querySelectorAll('#col-passages td[data-label="Premier au sommet"]')].filter((t) => t.querySelector('a')).map((t) => t.getBoundingClientRect().right),
        cadre: document.getElementById('col-passages').parentElement.getBoundingClientRect().right,
        deborde: document.documentElement.scrollWidth - window.innerWidth,
      }));
      /* eslint-enable no-undef */
      if (etat.versants < 2) errs.push(`${etat.versants} versant(s) du Tourmalet`);
      if (etat.entetes[2] !== 'Premier au sommet') errs.push(`colonnes des passages : ${etat.entetes.join(', ')}`);
      if (!etat.premiers.length || etat.premiers.some((r) => r > etat.cadre)) errs.push(`premier au sommet hors du cadre ou sous un autre en-tête (${etat.premiers.length} noms)`);
      if (etat.dessins.some(([boite, vb]) => Math.abs(vb - Math.min(1000, boite)) > 2)) errs.push(`dessins hors largeur : ${JSON.stringify(etat.dessins)}`);
      if (!/Depuis Luz/.test(etat.texte) || !/pas un relevé d'époque/.test(etat.texte)) errs.push('texte des montées incomplet');
      if (etat.deborde > 1) errs.push(`débordement horizontal de ${etat.deborde} px`);
      if (errs.length) failures.push(`montées de col (${largeur} px)\n    ${errs.join('\n    ')}`);
      else console.log(`✔ montées de col à ${largeur} px : ${etat.versants} versants, dessinés à la largeur`);
      await ctx.close();
    }

    // Liste des étapes d'une édition (issue #1002) : choisir ne déplace pas
    // la page, le lien voisin nomme l'étape et mène à son détail.
    for (const largeur of [1280, 390]) {
      const ctx = await browser.newContext({ viewport: { width: largeur, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const page = await ctx.newPage();
      await page.route((u) => !u.href.startsWith(BASE), (route) => route.abort());
      const errs = [];
      await page.goto(`${BASE}/edition.html?annee=1951`, { waitUntil: 'load' });
      await page.waitForSelector('#voir-etape:not([hidden])', { timeout: 8000 }).catch(() => errs.push('lien absent'));
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.selectOption('#sel-stage', '14');
      /* eslint-disable no-undef -- exécuté dans le navigateur */
      const avant = await page.evaluate(() => ({
        texte: document.getElementById('voir-etape').textContent,
        y: window.scrollY,
        bas: document.getElementById('voir-etape').getBoundingClientRect().bottom,
        deborde: document.documentElement.scrollWidth - window.innerWidth,
      }));
      await page.focus('#sel-stage');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      const arrive = await page.waitForFunction(() => {
        const r = document.getElementById('stage-title').getBoundingClientRect();
        return r.top >= 0 && r.top < window.innerHeight / 2 && document.activeElement.id === 'stage-title';
      }, null, { timeout: 5000 }).then(() => true, () => false);
      const titre = await page.evaluate(() => document.getElementById('stage-title').textContent);
      /* eslint-enable no-undef */
      if (!/étape 14\b/.test(avant.texte)) errs.push(`texte du lien : ${avant.texte}`);
      if (avant.y !== 0) errs.push(`la page a défilé de ${avant.y} px au choix`);
      if (avant.bas > 800) errs.push('lien hors de l\'écran');
      if (avant.deborde > 1) errs.push(`débordement horizontal de ${avant.deborde} px`);
      if (!arrive || !/^Étape 14 /.test(titre)) errs.push(`le lien ne mène pas à l'étape (${titre})`);
      // Édition en erreur : le lien de l'ancienne année ne reste pas.
      await page.route((u) => u.href.startsWith(BASE) && /1975/.test(u.href), (route) => route.fulfill({ status: 500, body: '{}' }));
      await page.selectOption('#sel-year', '1975');
      await page.waitForSelector('#edition-erreur:not([hidden])', { timeout: 15000 }).catch(() => errs.push('erreur non affichée'));
      if (await page.isVisible('#voir-etape')) errs.push('lien périmé à côté d\'une édition en erreur');
      if (errs.length) failures.push(`liste des étapes (${largeur} px)\n    ${errs.join('\n    ')}`);
      else console.log(`✔ liste des étapes à ${largeur} px : le lien nomme l'étape et y mène`);
      await ctx.close();
    }

    // Onglets (#1127) : année, étape ou édition dans le titre.
    for (const [url, attendu, sel] of [
      [`/stage.html?id=${done.id}`, /(19|20)\d\d, (étape|prologue)/, '#st-name:not(:empty)'],
      ['/edition.html?annee=1978&etape=12a', /^Tour de France 1978, étape 12a : /, '#stage-title:not(:empty)'],
      ['/edition.html?annee=1978', /^Tour de France 1978 — parcours/, '#stage-title:not(:empty)'],
      [`/tour.html?edition=${editions[0].id}`, new RegExp(`Carte globale, ${editions[0].name}`), '#tour-stages tbody tr'],
    ]) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      await page.route((u) => !u.href.startsWith(BASE), (route) => route.abort());
      const errs = [];
      await page.goto(BASE + url, { waitUntil: 'load' });
      await page.waitForSelector(sel, { state: 'attached', timeout: 8000 }).catch(() => errs.push('contenu absent'));
      const titre = await page.title();
      if (!attendu.test(titre)) errs.push(`titre : ${titre}`);
      if (errs.length) failures.push(`titre de ${url}\n    ${errs.join('\n    ')}`);
      else console.log(`✔ titre de ${url} : ${titre}`);
      await ctx.close();
    }

    // Signaler une erreur (#1133) : le lien suit l'adresse affichée.
    for (const url of ['/passages.html?q=Galibier', '/col.html?id=col-galibier', '/edition.html?annee=1978&etape=12a', `/stage.html?id=${done.id}`]) {
      const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
      const page = await ctx.newPage();
      await page.route((u) => !u.href.startsWith(BASE), (route) => route.abort());
      await page.goto(BASE + url, { waitUntil: 'load' });
      const lien = page.locator('a[data-signaler]');
      await lien.waitFor({ timeout: 8000 }).catch(() => {});
      await lien.focus().catch(() => {});
      const href = await lien.getAttribute('href', { timeout: 2000 }).catch(() => null);
      const corps = href ? new URL(href).searchParams.get('body') || '' : '';
      const adresse = new URL(page.url());
      if (!corps.includes(`Page : ${adresse.pathname}${adresse.search}\n`)) failures.push(`signaler, ${url}\n    lien : ${href}`);
      else console.log(`✔ signaler une erreur depuis ${url}`);
      await ctx.close();
    }

    // Impression (#1121) : le numéro d'étape et le nom de la côte sont des
    // boutons, qui doivent rester sur le papier.
    for (const [url, sel] of [['/edition.html?annee=1978', '#edition-stages .row-toggle'], ['/cols.html', '#cols-table .row-toggle']]) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      await page.route((u) => !u.href.startsWith(BASE), (route) => route.abort());
      const errs = [];
      await page.goto(BASE + url, { waitUntil: 'load' });
      await page.waitForSelector(sel, { timeout: 8000 }).catch(() => errs.push('aucune ligne rendue'));
      await page.emulateMedia({ media: 'print' });
      const cache = await page.locator(sel).evaluateAll((l) => l.filter((b) => !b.getClientRects().length || !b.textContent.trim()).length);
      if (cache) errs.push(`${cache} libellé(s) absent(s) à l'impression`);
      if (errs.length) failures.push(`impression ${url}\n    ${errs.join('\n    ')}`);
      else console.log(`✔ impression ${url} : libellés des lignes conservés`);
      await ctx.close();
    }

    // Tracé routé (story 49.2) : sur une étape tracée, la carte porte la
    // route, le relief est dessiné à la largeur de la page, et le bouton
    // GPX rend un fichier ; sur un téléphone, rien ne déborde.
    for (const largeur of [1280, 375]) {
      const ctx = await browser.newContext({ viewport: { width: largeur, height: 800 }, acceptDownloads: true });
      const page = await ctx.newPage();
      await page.route((u) => !u.href.startsWith(BASE), (route) => route.abort());
      const errs = [];
      await page.goto(`${BASE}/edition.html?annee=1951&etape=14`, { waitUntil: 'load' });
      await page.waitForSelector('#stage-profile svg.trace-profil', { timeout: 8000 }).catch(() => errs.push('profil du tracé absent'));
      /* eslint-disable no-undef -- exécuté dans le navigateur */
      const etat = await page.evaluate(() => ({
        legende: document.getElementById('stage-map-legende').textContent,
        legendeEdition: document.getElementById('edition-map-legende').textContent,
        vb: (document.querySelector('#stage-profile svg') || { getAttribute: () => '' }).getAttribute('viewBox'),
        boite: document.getElementById('stage-profile').clientWidth,
        police: parseFloat(getComputedStyle(document.querySelector('#stage-profile .trace-axe') || document.body).fontSize),
        gpxCache: document.getElementById('stage-gpx').hidden,
        chemins: document.querySelectorAll('#map path[fill="none"]').length,
        deborde: document.documentElement.scrollWidth - window.innerWidth,
      }));
      /* eslint-enable no-undef */
      if (!/routes d'aujourd'hui/.test(etat.legende) || !/pas le tracé officiel/.test(etat.legende)) errs.push(`légende de l'étape : ${etat.legende.slice(0, 80)}`);
      if (!/étapes? tracées? sur les routes d'aujourd'hui/.test(etat.legendeEdition)) errs.push(`légende de l'édition : ${etat.legendeEdition.slice(0, 80)}`);
      if (Math.abs(Number((etat.vb || '').split(' ')[2]) - etat.boite) > 2) errs.push(`profil dessiné à ${etat.vb} pour une boîte de ${etat.boite} px`);
      if (etat.gpxCache) errs.push('bouton GPX masqué');
      // Carnet de route (41.11t-bis) : une étape tracée a ses tronçons.
      if (!(await page.locator('#stage-carnet tbody tr').count())) errs.push('carnet de route vide sur une étape tracée');
      if (!(etat.chemins >= 2)) errs.push(`${etat.chemins} ligne(s) sur la carte`);
      if (etat.deborde > 1) errs.push(`débordement horizontal de ${etat.deborde} px`);
      if (!etat.gpxCache) {
        const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.click('#stage-gpx')]);
        if (!dl) errs.push('aucun téléchargement au clic sur le bouton GPX');
        else {
          if (dl.suggestedFilename() !== 'tour-de-france-1951-etape-14.gpx') errs.push(`nom du fichier : ${dl.suggestedFilename()}`);
          const gpx = require('fs').readFileSync(await dl.path(), 'utf8');
          if (!/^<\?xml/.test(gpx) || (gpx.match(/<trkpt /g) || []).length < 100 || !/OpenStreetMap/.test(gpx)) errs.push('GPX incomplet');
        }
      }
      // Fichier de tracés en panne : retour aux lignes droites, et le
      // bouton GPX disparaît vraiment (visibilité, pas l'attribut seul).
      await page.route('**/data/trace-1951.json', (route) => route.fulfill({ status: 404, body: '' }));
      await page.reload({ waitUntil: 'load' });
      /* eslint-disable no-undef -- exécuté dans le navigateur */
      await page.waitForFunction(() => document.getElementById('stage-map-legende').textContent.length > 0, null, { timeout: 8000 }).catch(() => {});
      const sans = await page.evaluate(() => ({
        legende: document.getElementById('stage-map-legende').textContent,
        gpxVisible: document.getElementById('stage-gpx').getClientRects().length > 0,
        svg: !!document.querySelector('#stage-profile svg.trace-profil'),
      }));
      /* eslint-enable no-undef */
      if (sans.gpxVisible) errs.push('sans tracé : bouton GPX encore visible');
      if (sans.svg || /routes d'aujourd'hui/.test(sans.legende)) errs.push(`sans tracé : la page parle encore d'un tracé (${sans.legende.slice(0, 60)})`);
      if (errs.length) failures.push(`tracé routé (${largeur} px)\n    ${errs.join('\n    ')}`);
      else console.log(`✔ tracé routé à ${largeur} px : route, relief à la largeur, GPX téléchargé`);
      await ctx.close();
    }

    // Données ouvertes (story 44.11) : la section de la page Méthode liste
    // les fichiers du manifeste, et chacun répond.
    {
      const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
      const page = await ctx.newPage();
      await page.route((u) => !u.href.startsWith(BASE), (route) => route.abort());
      const errs = [];
      await page.goto(`${BASE}/methode.html#telecharger`, { waitUntil: 'load' });
      await page.waitForSelector('#telecharger:not([hidden])', { timeout: 5000 }).catch(() => errs.push('section absente'));
      /* eslint-disable no-undef -- exécuté dans le navigateur */
      const liens = await page.evaluate(() => [...document.querySelectorAll('#telecharger-liste a[download]')].map((a) => a.href));
      const deborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      /* eslint-enable no-undef */
      // Autant que le manifeste, et jamais moins que les six d'origine.
      const attendus = (await (await fetch(`${BASE}/api/telecharger`)).json()).fichiers.length;
      if (attendus < 6 || liens.length !== attendus) errs.push(`${liens.length} fichiers listés au lieu de ${attendus}`);
      if (deborde > 1) errs.push(`débordement horizontal de ${deborde} px`);
      for (const l of liens) {
        const r = await fetch(l);
        const t = await r.text();
        if (r.status !== 200 || t.length < 500) errs.push(`${l} : ${r.status}, ${t.length} octets`);
      }
      if (errs.length) failures.push(`données ouvertes\n    ${errs.join('\n    ')}`);
      else console.log('✔ données ouvertes : 6 fichiers listés et servis');
      await ctx.close();
    }

    // Index en panne une fois : le message reste à la frappe, et rouvrir
    // la recherche relit l'index (relecture adverse de la story 44.13).
    {
      // Sans service worker : ses requêtes échappent à page.route.
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
      const page = await ctx.newPage();
      let pannes = 1;
      await page.route('**/*', (route) => {
        const u = route.request().url();
        if (!u.startsWith(BASE)) return route.abort();
        if (u.endsWith('/api/recherche') && pannes-- > 0) return route.abort();
        return route.continue();
      });
      const errs = [];
      await page.goto(`${BASE}/col.html`, { waitUntil: 'load' });
      await page.click('#nav-recherche');
      await page.waitForSelector('#recherche-resultats .error');
      await page.keyboard.type('pau');
      /* eslint-disable no-undef -- exécuté dans le navigateur */
      if (!(await page.evaluate(() => !!document.querySelector('#recherche-resultats .error')))) errs.push('le message d’erreur disparaît à la frappe');
      await page.keyboard.press('Escape');
      await page.click('#nav-recherche');
      await page.waitForFunction(() => document.querySelectorAll('#recherche-resultats a').length > 0, null, { timeout: 5000 }).catch(() => errs.push('rouvrir ne relit pas l’index'));
      /* eslint-enable no-undef */
      if (errs.length) failures.push(`recherche unique, index en panne\n    ${errs.join('\n    ')}`);
      else console.log('✔ recherche unique : index en panne puis relu à la réouverture');
      await ctx.close();
    }
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
  if (failures.length) {
    console.error(`\n✗ ${failures.length} écran(s) en échec :\n  ${failures.join('\n  ')}`);
    process.exit(1);
  }
  console.log('\nE2E : tous les écrans chargent sans erreur ni débordement.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
