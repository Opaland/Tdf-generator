'use strict';
// Protocole de l'Epic 20 (docs/UI-UX-REVIEW.md), outillé pour l'issue #706 :
// relève les styles calculés et la boîte de chaque élément visible de
// quelques écrans, à deux largeurs, sur deux sites servis (avant / après), et
// liste les différences. Une refonte de CSS « sans changement visuel » se
// prouve par « 0 différence », pas par un coup d'œil.
//
//   node scripts/compare-styles.js http://localhost:8001 http://localhost:8002
//
// Les deux adresses servent le même jeu de données (même base, même build).
// E2E_CHROMIUM : navigateur déjà installé (comme scripts/e2e-smoke.js).
const { chromium } = require('playwright');

const PAGES = (process.env.PAGES || 'index.html,stage.html?id=1,tour.html?id=1,cols.html,compare.html,archives.html,edition.html?annee=1965,passages.html?q=Galibier,col.html?id=col-galibier').split(',');
const WIDTHS = [1280, 375];
const PROPS = ['color', 'background-color', 'background-image', 'font-size', 'font-weight', 'font-family', 'line-height', 'text-align', 'display',
  'position', 'top', 'right', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'padding-top', 'padding-right', 'padding-bottom',
  'padding-left', 'border-top-width', 'border-top-style', 'border-top-color', 'border-radius', 'width', 'height', 'vertical-align',
  'cursor', 'box-shadow', 'opacity', 'filter'];

async function releve(browser, base) {
  const out = {};
  for (const w of WIDTHS) {
    for (const url of PAGES) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, serviceWorkers: 'block' });
      const page = await ctx.newPage();
      await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
      await page.goto(`${base}/${url}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      /* eslint-disable no-undef -- exécuté dans le navigateur (page.evaluate) */
      out[`${w} ${url}`] = await page.evaluate((props) => {
        const chemin = (el) => {
          const p = [];
          for (let e = el; e && e !== document.body; e = e.parentElement) p.unshift(`${e.tagName.toLowerCase()}:${[...e.parentElement.children].indexOf(e)}`);
          return p.join('/');
        };
        const res = {};
        for (const el of document.body.querySelectorAll('*')) {
          if (el.closest('svg, .leaflet-container')) continue;
          const r = el.getBoundingClientRect();
          if (!r.width && !r.height) continue;
          const cs = getComputedStyle(el);
          res[chemin(el)] = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), ...props.map((k) => cs.getPropertyValue(k))].join('|');
        }
        return res;
      }, PROPS);
      /* eslint-enable no-undef */
      await ctx.close();
    }
  }
  return out;
}

(async () => {
  const [a, b] = process.argv.slice(2);
  if (!a || !b) { console.error('usage : node scripts/compare-styles.js <avant> <après>'); process.exit(2); }
  const browser = await chromium.launch(process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {});
  try {
    const [ra, rb] = [await releve(browser, a), await releve(browser, b)];
    let total = 0;
    for (const k of Object.keys(ra)) {
      const [x, y] = [ra[k], rb[k] || {}];
      const diffs = [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((p) => x[p] !== y[p]);
      total += diffs.length;
      console.log(`${diffs.length ? '✗' : '✔'} ${k} : ${Object.keys(x).length} éléments, ${diffs.length} différence(s)`);
      for (const p of diffs.slice(0, 5)) console.log(`    ${p}\n      avant ${x[p] || '(absent)'}\n      après ${y[p] || '(absent)'}`);
    }
    console.log(total ? `\n${total} différence(s).` : '\nAucune différence de style calculé ni de boîte.');
    process.exitCode = total ? 1 : 0;
  } finally {
    await browser.close();
  }
})();
