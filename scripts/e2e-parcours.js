#!/usr/bin/env node
'use strict';
// Les trois parcours principaux de l'application dans un vrai navigateur
// (issue #1134), à 1440 et 375 px, hors ligne :
//   1. créer une étape dans l'éditeur, puis voir sa fiche ;
//   2. importer un GPX depuis « Mes traces », puis voir sa fiche ;
//   3. en mode public (ETAPEFORGE_PUBLIC=1) : créer un compte, se
//      déconnecter, se reconnecter.
// Chaque étape passe par le bouton que l'utilisateur touche : un bouton
// cassé met le parcours au rouge. Données dans un dossier temporaire (la
// base de la démo et celle de l'utilisateur ne sont pas touchées) ; requêtes
// externes coupées.
//
// Usage : node scripts/e2e-parcours.js
//   (E2E_CHROMIUM : navigateur déjà installé)

const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const { removeSync } = require('../pipeline/fsPortable');
const { demarrerServeur } = require('./e2e-commun');

const LARGEURS = [1440, 375];
const ATTENTE = 15000;

/** Trace de 12 km entre Pau et Lourdes, avec une bosse : assez de points
 * pour un profil. */
function gpx(nom) {
  const pts = Array.from({ length: 121 }, (_, i) =>
    `<trkpt lat="${(43.3 - i * 0.0009).toFixed(5)}" lon="${(-0.37 + i * 0.001).toFixed(5)}">`
    + `<ele>${Math.round(200 + 250 * Math.sin((i / 120) * Math.PI))}</ele></trkpt>`).join('');
  return `<?xml version="1.0"?><gpx version="1.1" creator="e2e"><trk><name>${nom}</name><trkseg>${pts}</trkseg></trk></gpx>`;
}

/** La fiche ouverte porte le nom attendu et un profil dessiné. */
async function verifierFiche(page, nom) {
  await page.waitForURL(/\/stage\.html\?id=\d+/, { timeout: ATTENTE });
  await page.waitForSelector('#profile-box svg', { state: 'visible', timeout: 60000 });
  await page.getByRole('heading', { name: nom }).first().waitFor({ timeout: 5000 });
}

async function creerEtape(page, base, { largeur }) {
  const nom = `Étape e2e ${largeur}`;
  await page.goto(`${base}/index.html`, { waitUntil: 'networkidle' });
  const lieux = page.locator('#wp-list input.label');
  await lieux.nth(0).fill('Pau');
  await lieux.nth(1).fill('Hautacam');
  await page.fill('#f-name', nom);
  await page.click('#btn-generate');
  await verifierFiche(page, nom);
}

async function importerGpx(page, base, { largeur, dossier }) {
  const nom = `trace-e2e-${largeur}`;
  const fichier = path.join(dossier, `${nom}.gpx`);
  fs.writeFileSync(fichier, gpx(nom));
  await page.goto(`${base}/traces.html`, { waitUntil: 'networkidle' });
  const [choix] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 5000 }),
    page.click('#dropzone'),
  ]);
  await choix.setFiles(fichier);
  await page.click('#gpx-msg a[href^="/stage.html?id="]', { timeout: ATTENTE });
  await verifierFiche(page, nom);
}

/** Clique « déconnexion », derrière le menu ☰ sur petit écran s'il le faut. */
async function deconnecter(page) {
  await page.waitForSelector('#logout-link', { state: 'attached', timeout: ATTENTE });
  if (!(await page.locator('#logout-link').isVisible())) await page.click('#nav-toggle');
  await page.click('#logout-link', { timeout: 5000 });
  await page.waitForURL(/\/login\.html/, { timeout: ATTENTE });
  const code = await page.evaluate(async () => (await fetch('/api/stages')).status);
  if (code !== 401) throw new Error(`après déconnexion, /api/stages répond ${code} (401 attendu)`);
}

async function remplir(page, email) {
  await page.fill('#f-email', email);
  await page.fill('#f-password', 'mot-de-passe-e2e');
  await page.click('#f-submit');
  await page.waitForURL(/\/index\.html$/, { timeout: ATTENTE });
}

async function comptes(page, base, { largeur }) {
  const email = `e2e-${largeur}@example.org`;
  await page.goto(`${base}/index.html`);
  await page.waitForURL(/\/login\.html\?next=/, { timeout: ATTENTE });
  await page.click('#tab-register');
  await remplir(page, email);
  await deconnecter(page);
  // Connexion : retour à la page demandée, onglet choisi explicitement.
  await page.goto(`${base}/index.html`);
  await page.waitForURL(/\/login\.html\?next=/, { timeout: ATTENTE });
  await page.click('#tab-register');
  await page.click('#tab-login');
  await remplir(page, email);
  await deconnecter(page);
}

async function main() {
  const debut = Date.now();
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-e2e-parcours-'));
  const serveurs = [];
  let navigateur = null;
  const echecs = [];
  try {
    const local = await demarrerServeur({ ETAPEFORGE_DATA_DIR: path.join(dossier, 'local'), ETAPEFORGE_PUBLIC: '' });
    serveurs.push(local);
    const publicS = await demarrerServeur({
      ETAPEFORGE_DATA_DIR: path.join(dossier, 'public'), ETAPEFORGE_PUBLIC: '1', ETAPEFORGE_ADMIN_EMAILS: '',
    });
    serveurs.push(publicS);
    navigateur = await chromium.launch(process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {});
    for (const largeur of LARGEURS) {
      for (const [titre, parcours, { base }] of [
        ['étape créée puis fiche affichée', creerEtape, local],
        ['GPX importé puis visible', importerGpx, local],
        ['inscription, déconnexion, connexion', comptes, publicS],
      ]) {
        const ctx = await navigateur.newContext({ viewport: { width: largeur, height: 800 }, serviceWorkers: 'block' });
        const page = await ctx.newPage();
        const errs = [];
        await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
        page.on('pageerror', (e) => errs.push(`JS : ${e.message}`));
        page.on('response', (r) => { if (r.url().startsWith(base) && r.status() >= 500) errs.push(`HTTP ${r.status()} ${r.url().slice(base.length)}`); });
        const t = Date.now();
        try {
          await parcours(page, base, { largeur, dossier });
        } catch (e) {
          errs.push(e.message.split('\n')[0]);
        }
        const duree = `${((Date.now() - t) / 1000).toFixed(1)} s`;
        if (errs.length) echecs.push(`${largeur}px ${titre}\n    ${errs.join('\n    ')}`);
        console.log(`${errs.length ? '✗' : '✔'} ${largeur}px ${titre} (${duree})`);
        await ctx.close();
      }
    }
  } finally {
    if (navigateur) await navigateur.close();
    for (const s of serveurs) await s.arreter();
    removeSync(dossier);
  }
  if (echecs.length) {
    console.error(`\n✗ ${echecs.length} parcours en échec :\n  ${echecs.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`\nE2E parcours : ${LARGEURS.length * 3} parcours en ${((Date.now() - debut) / 1000).toFixed(1)} s.`);
}

main().catch((err) => { console.error(err); process.exit(1); });
