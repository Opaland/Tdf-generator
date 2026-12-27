'use strict';
// Story 50.3 : description, adresse de référence et OpenGraph de chaque
// page publique du site.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { descriptionTour, DESCRIPTIONS, DESCRIPTION_SITE, SANS_CANONICAL, completerEnTete } = require('../pipeline/enTetes');

const SITE = 'https://exemple.test/site';
const PAGE = '<!DOCTYPE html><html lang="fr"><head>\n<title>ÉtapeForge — Archives 1903→aujourd\'hui</title>\n</head><body></body></html>';
const un = (html, re) => (html.match(re) || []).length;
const meta = (html, prop) => {
  const m = new RegExp(`<meta (?:property|name)="${prop}" content="([^"]*)">`).exec(html);
  return m && m[1];
};

test('page sans en-tête : description, canonical et OpenGraph ajoutés, adresses absolues', () => {
  const html = completerEnTete(PAGE, 'archives.html', SITE);
  assert.strictEqual(meta(html, 'description'), DESCRIPTIONS['archives.html']);
  assert.match(html, /<link rel="canonical" href="https:\/\/exemple\.test\/site\/archives\.html">/);
  assert.strictEqual(meta(html, 'og:url'), 'https://exemple.test/site/archives.html');
  assert.strictEqual(meta(html, 'og:image'), 'https://exemple.test/site/icons/icon-512.png');
  assert.strictEqual(meta(html, 'og:title'), 'ÉtapeForge — Archives 1903→aujourd\'hui');
  assert.strictEqual(meta(html, 'og:description'), meta(html, 'description'));
  // L'accueil : adresse de référence à la racine du site.
  assert.match(completerEnTete(PAGE, 'index.html', `${SITE}/`), /<link rel="canonical" href="https:\/\/exemple\.test\/site\/">/);
});

test('une page garde sa propre description et n\'est jamais doublée', () => {
  const avec = PAGE.replace('</title>', '</title>\n<meta name="description" content="La mienne &amp; rien d\'autre">');
  const html = completerEnTete(avec, 'archives.html', SITE);
  assert.strictEqual(un(html, /name="description"/g), 1);
  assert.strictEqual(meta(html, 'og:description'), 'La mienne &amp; rien d\'autre');
  // Idempotent : une seconde passe n'ajoute rien.
  assert.strictEqual(completerEnTete(html, 'archives.html', SITE), html);
});

test('page à paramètre : pas d\'adresse de référence ; page inconnue : pas de description inventée', () => {
  for (const f of SANS_CANONICAL) {
    const html = completerEnTete(PAGE, f, SITE);
    assert.doesNotMatch(html, /rel="canonical"|og:url/, f);
    if (DESCRIPTIONS[f]) assert.strictEqual(meta(html, 'description'), DESCRIPTIONS[f], f);
  }
  // Pages à paramètre : un lien partagé garde son paramètre (story 50.4).
  for (const f of ['edition.html', 'col.html', 'passages.html', 'villes.html', 'coureurs.html']) assert.ok(SANS_CANONICAL.has(f), f);
  const inconnue = completerEnTete(PAGE, 'nouvelle.html', SITE);
  assert.strictEqual(meta(inconnue, 'description'), null);
  assert.strictEqual(meta(inconnue, 'og:description'), null);
  assert.match(inconnue, /rel="canonical" href="https:\/\/exemple\.test\/site\/nouvelle\.html"/);
  assert.strictEqual(completerEnTete('<p>sans titre</p>', 'x.html', SITE), '<p>sans titre</p>');
});

test('titre et adresse hostiles : échappés dans les attributs', () => {
  const html = completerEnTete('<head><title>a &quot;&gt;&lt;b onload=x&gt; $1 $&amp;</title></head>', 'archives.html', 'https://exemple.test/"><i>');
  assert.doesNotMatch(html.replace(/<title>.*<\/title>/, ''), /<b |<i>|"><[bi]/);
  assert.match(html, /og:title" content="a &quot;&gt;&lt;b onload=x&gt; \$1 \$&amp;"/);
});

test('toute page publiée sans description dans son HTML en reçoit une de la table', () => {
  const dossier = path.join(__dirname, '..', 'frontend');
  const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'build-site.js'), 'utf8');
  const nonPubliees = new Set([.../const NOT_PUBLISHED = new Set\(\[([^\]]*)\]\)/.exec(src)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
  const manquantes = fs.readdirSync(dossier).filter((f) => f.endsWith('.html') && !nonPubliees.has(f))
    .filter((f) => !/name="description"/.test(fs.readFileSync(path.join(dossier, f), 'utf8')) && !DESCRIPTIONS[f]);
  assert.deepStrictEqual(manquantes, [], 'ajouter une description dans la page ou dans pipeline/enTetes.js');
  for (const [f, d] of Object.entries(DESCRIPTIONS)) {
    assert.ok(d.length >= 80 && d.length <= 220, `${f} : ${d.length} caractères`);
    assert.doesNotMatch(d, /\d{2,}\s(éditions|cols|étapes)/, `${f} : pas de nombre qui vieillit`);
  }
});

test('mini-site : description par défaut échappée, export hors ligne sans adresse publique (story 50.9)', () => {
  assert.strictEqual(descriptionTour({ name: 'Tour 1903' }, 1), "Tour 1903 : 1 étape sur une carte, avec tracé, profil d'altitude et côtes détectées.");
  const nom = '"><script>alert(1)</script>$&';
  const html = completerEnTete('<head><title>x</title></head>', 'tour-1903-1.html', SITE, descriptionTour({ name: nom }, 6));
  assert.doesNotMatch(html, /<script/);
  assert.match(html, /content="&quot;&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;\$&amp; : 6 étapes sur/);
  // La table l'emporte sur la description par défaut.
  assert.ok(!completerEnTete('<head><title>x</title></head>', 'cols.html', SITE, 'autre').includes('autre'));
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'backend', 'exports.js'), 'utf8'), /completerEnTete|rel="canonical"/);
});

test('site construit : chaque page racine a une description, un titre OpenGraph, et les images de l\'accueil existent', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-entetes-'));
  const dist = path.join(tmp, 'dist');
  try {
    execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'build-site.js')],
      { env: { ...process.env, ETAPEFORGE_DATA_DIR: path.join(tmp, 'data'), ETAPEFORGE_DIST_DIR: dist, ETAPEFORGE_SITE_URL: `${SITE}/` }, stdio: 'pipe', timeout: 120000 });
    const pages = fs.readdirSync(dist).filter((f) => f.endsWith('.html') && f !== '404.html' && !/^tour-.+\.html$/.test(f));
    assert.ok(pages.length >= 15, `pages racine : ${pages.length}`);
    for (const f of pages) {
      const html = fs.readFileSync(path.join(dist, f), 'utf8');
      assert.strictEqual(un(html, /<meta name="description"/g), 1, `${f} : une description`);
      assert.strictEqual(un(html, /property="og:title"/g), 1, `${f} : un titre OpenGraph`);
      assert.strictEqual(un(html, /<link rel="canonical"/g), SANS_CANONICAL.has(f) ? 0 : 1, `${f} : adresse de référence`);
      if (!SANS_CANONICAL.has(f)) assert.match(html, new RegExp(`<link rel="canonical" href="https://exemple\\.test/site/${f === 'index.html' ? '' : f.replace('.', '\\.')}">`), f);
    }
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dist, 'manifest.json'), 'utf8')).description, DESCRIPTION_SITE);
    assert.doesNotMatch(DESCRIPTION_SITE, /sorties|éditeur/);
    const accueil = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
    const images = [...accueil.matchAll(/<img class="cap" src="([^"]+)"/g)].map((m) => decodeURIComponent(m[1]));
    assert.ok(images.length >= 1);
    for (const i of images) assert.ok(fs.statSync(path.join(dist, i)).isFile(), `${i} : image servie`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
