#!/usr/bin/env node
'use strict';
// Construit dans dist/ la **démo interactive statique** pour GitHub Pages :
// l'application frontend complète (fiches avec profil 3D, carte globale, cols,
// comparateur…) branchée sur des JSON pré-générés (data/) au lieu de l'API —
// aucune écriture possible, un bandeau l'explique. Les chemins sont réécrits en
// relatif pour fonctionner sous un sous-chemin (opaland.github.io/Tdf-generator/).
// Prérequis : `npm run demo` (données générées en mode hors-ligne).

const fs = require('fs');
const path = require('path');
const EF = require('../frontend/common.js'); // années sans profil (règle 27)
// La correction des tunnels vaut pour le site construit, pas pour la base :
// lancé en script, le build travaille sur une copie, sans verrou sur
// l'originale (le serveur local peut tourner). Avant tout chargement de
// backend/db, qui fige son chemin au premier require.
if (require.main === module) {
  const os = require('os');
  const source = process.env.ETAPEFORGE_DB
    || path.join(process.env.ETAPEFORGE_DATA_DIR || path.join(__dirname, '..', 'data'), 'etapeforge.sqlite');
  if (fs.existsSync(source)) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-build-'));
    // Windows ne supprime pas un fichier ouvert (EBUSY) : fermer la copie avant.
    process.on('exit', () => {
      require('../backend/db').closeDb();
      require('../pipeline/fsPortable').removeSync(tmp);
    });
    const Database = require('better-sqlite3');
    const base = new Database(source, { readonly: true });
    base.prepare('VACUUM INTO ?').run(path.join(tmp, 'etapeforge.sqlite'));
    base.close();
    process.env.ETAPEFORGE_DB = path.join(tmp, 'etapeforge.sqlite');
  }
}
const { getDb } = require('../backend/db');
// esc() de backend/exports.js : la copie locale n'échappait pas « " »
// (revue globale du 19/10/2026), alors qu'elle sert dans un attribut alt.
const { esc, tourToStandaloneHtml, stagePayload, ATTRIBUTIONS, loadExportable, stageToGpx, couperCarte } = require('../backend/exports');
const { sqlCourue } = require('../pipeline/parcoursAnnonces');
const { stageWithoutHr, fullWithoutHr } = require('../pipeline/heartRate');
const { corrigerTunnels } = require('../pipeline/correctionsProfil');
// fs.cpSync et fs.rmSync échouent sous Windows dans un chemin non ASCII
// (Epic 36.1, 36.2) : copie et suppression à la main.
const { copyDir, removeSync } = require('../pipeline/fsPortable');
// Racine du site publié (issue #712, page 404 servie à toute profondeur).
const SITE_BASE = process.env.ETAPEFORGE_SITE_BASE || '/Tdf-generator/';
const EFCommon = require('../frontend/common.js');
const { versionPubliee, FICHIER: FICHIER_VERSION } = require('../pipeline/versionPubliee');
const { compacterFiche, alertePoids } = require('../pipeline/ficheCompacte');
const { ORDRE_ETAPES, etapesDuTour } = require('../pipeline/ordreEtapes');
const { CSP, withCspMeta } = require('../backend/csp');
const { editionIndex, editionPage, passagesIndex, colsIndex, readEditions, NO_TOUR } = require('../pipeline/editionPages');
const { tracesEdition } = require('../pipeline/traces');
const { victoiresPays } = require('../pipeline/victoiresPays');
const { pagesPartage, pagesLieuxAnciennes, cheminsSitemap, sitemapXml } = require('../pipeline/partage');
const { pageEdition, pageCol, pageIndex, pageLieu, pagesLieux, communesParLieu, villeEtapeDe, lieuxAvecPage, liensLieux, DOSSIER: DOSSIER_LISIBLE } = require('../pipeline/pagesLisibles');
const { completerEnTete, descriptionTour, DESCRIPTION_SITE } = require('../pipeline/enTetes');
const { SITE: SITE_URL } = require('../pipeline/siteDocs');
// Pages publiques qui ont un sens sans paramètre d'adresse (sitemap, #779).
const PAGES_SITEMAP = ['index.html', 'edition.html', 'passages.html', 'cols.html', 'archives.html', 'methode.html', 'toit.html', 'victoires.html', 'premieres.html', 'villes.html', 'coureurs.html', 'femmes.html', 'chiffres.html', 'departements.html', 'ensemble.html', 'explorer.html'];
const { premieres } = require('../pipeline/premieres');
// Tolérance de simplification des GPX publiés (issue #684), en mètres.
const GPX_SIMPLIFIER_M = 10;

/** Index du catalogue des côtes (issue #705), en colonnes : chaque ligne
 * est un tableau dans l'ordre de `colonnes` ; les noms d'étape et d'édition,
 * répétés sur chaque côte, sont dans des dictionnaires par id. Relu par
 * EF.climbsIndex (frontend/common.js). */
const CLIMB_INDEX_COLS = ['id', 'stage_id', 'name', 'category', 'score', 'length_km', 'summit_ele_m', 'avg_gradient', 'max_gradient', 'edition_id'];
function climbsIndex(climbs) {
  const etapes = {};
  const editions = {};
  const lignes = climbs.map((c) => {
    etapes[c.stage_id] = c.stage_name ?? null;
    if (c.edition_id != null) editions[c.edition_id] = c.edition_name ?? null;
    return CLIMB_INDEX_COLS.map((k) => c[k] ?? null);
  });
  return { colonnes: CLIMB_INDEX_COLS, lignes, etapes, editions };
}
const { jsonPublic } = require('../pipeline/textePublic');
const { itineraireDe, cleEtape, avecTypes, reconstitutions, recitsEtEdition, recitCol, recitCommune } = require('../backend/routes/recits');
const { etapeAffichee, ligneAffichee } = require('../pipeline/affichage');
const { colsEligibles, communesAvecTexte } = require('../pipeline/textes');
const { currentNarrative } = require('../pipeline/recits');
const { listEditions } = require('../backend/routes/editions');

/** Frise des éditions de l'accueil (issue #923) : de 1903 à la dernière
 * édition, par décennie, dans le HTML (lisible sans JavaScript). Une année
 * transcrite est un lien vers sa page ; les autres sont écrites sans lien,
 * et leur état est dit en texte, pas seulement par la couleur. Décennies
 * de la plus récente à la plus ancienne. */
function friseAccueil(annees, { premiere = 1903, sansTour = NO_TOUR } = {}) {
  const transcrites = new Set(annees.map(Number).filter(Number.isInteger));
  if (!transcrites.size) return '';
  const absentes = new Set(sansTour);
  const derniere = Math.max(...transcrites);
  const decennies = new Map();
  for (let y = premiere; y <= derniere; y++) {
    const d = Math.floor(y / 10) * 10;
    if (!decennies.has(d)) decennies.set(d, []);
    decennies.get(d).push(y);
  }
  const cellule = (y) => {
    if (transcrites.has(y)) return `<li><a href="edition.html?annee=${y}">${y}</a></li>`;
    if (absentes.has(y)) return `<li class="sans-tour"><span aria-hidden="true">${y}</span><span class="sr-only">${y} : pas de Tour</span></li>`;
    return `<li class="a-venir"><span aria-hidden="true">${y}</span><span class="sr-only">${y} : pas encore transcrite</span></li>`;
  };
  // Légende avant la frise, et tirée des mêmes ensembles : un exemple par
  // état réellement présent, jamais une année écrite en dur (relecture
  // adverse : « 1925 pas encore transcrite » aurait survécu à sa
  // transcription). « En tout ou partie » : une édition liée peut n'avoir
  // qu'une partie de ses étapes transcrites.
  const toutes = [...decennies.values()].flat();
  const exemple = (test) => toutes.filter(test).pop();
  const aVenir = exemple((y) => !transcrites.has(y) && !absentes.has(y));
  const sans = exemple((y) => !transcrites.has(y) && absentes.has(y));
  const legende = `<p class="annees-legende"><span class="ok">${derniere}</span> parcours transcrit village par village, en tout ou partie`
    + (aVenir ? ` · <span>${aVenir}</span> pas encore transcrite` : '')
    + (sans ? ` · <span class="non">${sans}</span> pas de Tour` : '') + '.</p>';
  // La décennie la plus récente d'abord : les éditions transcrites sont en
  // tête, pas sous cinquante années sans lien.
  return `${legende}
  <ol class="annees">${[...decennies].reverse().map(([d, ys]) =>
    `<li class="annees-decennie"><span class="annees-label">Années ${d}</span><ol>${ys.map(cellule).join('')}</ol></li>`).join('\n    ')}</ol>`;
}

/** Accroche de l'accueil : ce que le site couvre vraiment, années lues dans
 * les éditions transcrites (issue #915). */
function accrocheAccueil(annees) {
  const tours = 'Villes de départ et d’arrivée de toutes les éditions depuis 1903.';
  if (!annees.length) return `Le Tour de France, étape par étape. ${tours}`;
  const n = annees.length;
  const sans = annees.filter((y) => EF.ANNEES_ITINERAIRE.includes(Number(y)));
  const tiers = sans.length ? ` (${EF.listeAnnees(sans)} : d’un itinéraire publié par un site tiers)` : '';
  return `Le parcours du Tour de France village par village, transcrit des profils officiels${tiers} : ${n} édition${n > 1 ? 's' : ''}, `
    + `de ${Math.min(...annees)} à ${Math.max(...annees)}, et leurs cols. ${tours}`;
}

const ROOT = path.join(__dirname, '..');
// ETAPEFORGE_DIST_DIR : sortie ailleurs que dist/ (tests).
const DIST = process.env.ETAPEFORGE_DIST_DIR || path.join(ROOT, 'dist');
const FRONTEND = path.join(ROOT, 'frontend');

const write = (rel, content) => {
  const p = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
};
// Textes stockés nettoyés à la publication (issue #694, pipeline/textePublic.js).
const writeJson = (rel, obj) => write(rel, jsonPublic(obj));

// Réécriture des URL absolues en relatives (l'app est servie sous un sous-chemin).
// Le site public n'a pas l'éditeur (story 41.5, décision 41.2) : un renvoi à
// la racine mène à l'accueil du site.
const TOKENS = [
  ["location.href = '/'", "location.href = 'index.html'"],
  ['href="/"', 'href="index.html"'],
  ['/index.html', 'index.html'],
  ['/api/', 'api/'],
  ['/stage.html', 'stage.html'],
  ['/tour.html', 'tour.html'],
  ['/cols.html', 'cols.html'],
  ['/compare.html', 'compare.html'],
  ['/archives.html', 'archives.html'],
  ['/edition.html', 'edition.html'],
  ['/passages.html', 'passages.html'],
  ['/col.html', 'col.html'],
  ['/methode.html', 'methode.html'],
  ['/victoires.html', 'victoires.html'],
  ['/departements.html', 'departements.html'],
  ['/ensemble.html', 'ensemble.html'],
  ['/premieres.html', 'premieres.html'],
  ['/toit.html', 'toit.html'],
  ['/villes.html', 'villes.html'],
  ['/coureurs.html', 'coureurs.html'],
  ['/femmes.html', 'femmes.html'],
  ['/chiffres.html', 'chiffres.html'],
  ['/explorer.html', 'explorer.html'],
  ['/traces.html', 'traces.html'],
  ['/diag.html', 'diag.html'],
];
function rewrite(content, { html = false, fichier = null } = {}) {
  let out = content;
  for (const [from, to] of TOKENS) out = out.split(from).join(to);
  if (html) {
    out = out.replace(/(href|src)="\//g, '$1="'); // /style.css, /vendor/…, /common.js…
    // active le mode statique avant tout script applicatif ; par un fichier,
    // pas un script en ligne, que la CSP du site refuserait (story 42.4)
    out = out.replace(/<script src="(\.\/)?common\.js">/,
      '<script src="static.js"></script>\n<script src="common.js">');
    // Sans JavaScript, les pages interactives sont vides : elles renvoient
    // aux pages à lire (story 50.1).
    out = out.replace(/(<main\b[^>]*>)/, `$1\n<noscript><p class="note">Cette page a besoin de JavaScript pour dessiner ses cartes et ses tableaux. Sans script, chaque édition et chaque col se lit sur sa page complète : <a href="${DOSSIER_LISIBLE}/index.html">toutes les éditions et tous les cols</a>.</p></noscript>`);
    // Description, adresse de référence et OpenGraph (story 50.3).
    if (fichier) out = completerEnTete(out, fichier, process.env.ETAPEFORGE_SITE_URL || SITE_URL);
    // Pas d'en-têtes HTTP sur GitHub Pages : la CSP de l'application voyage
    // dans une balise <meta> (story 42.4, issue #566).
    out = withCspMeta(out, CSP);
  }
  return out;
}

// Outils locaux, jamais publiés sur le site public (story 41.5, décision
// 41.2) : l'éditeur (index.html de l'application), « Mes traces », la
// connexion et le diagnostic des API, avec leurs scripts. L'accueil du site
// (index.html, plus bas) est la page d'entrée publique.
const NOT_PUBLISHED = new Set([
  'index.html', 'traces.html', 'login.html', 'diag.html',
  'editor.js', 'traces.js', 'login.js', 'diag.js', 'onboarding.js', 'decris.js', 'demander.js',
]);

function main() {
  const { editionPublique } = require('../pipeline/notesPubliques');
  const { assainirChecks } = require('../pipeline/checks');
  removeSync(DIST);
  fs.mkdirSync(DIST, { recursive: true });
  const db = getDb();
  // Base en cache : altitudes de tunnel corrigées avant publication (#700).
  const tunnels = corrigerTunnels(db);
  if (tunnels) console.log(`✔ ${tunnels} étape(s) au profil corrigé (tunnels)`);
  // Étape telle qu'elle peut sortir de l'application (zones de
  // confidentialité), calculée une fois par étape pour tout le site.
  const exportable = new Map();
  const exportOf = (id) => {
    if (!exportable.has(id)) exportable.set(id, loadExportable(id));
    return exportable.get(id);
  };
  const hintsOf = (id) => {
    const st = exportOf(id)?.stage || {};
    return { city_hint: st.city_hint ?? null, region_hint: st.region_hint ?? null, country_hint: st.country_hint ?? null };
  };
  const exportableClimbIds = (id) => new Set((exportOf(id)?.climbs || []).map((c) => c.id));

  // Données réelles (APIs IGN/OSRM) ou simulées (mode hors-ligne) ?
  const simulated = db
    .prepare(`SELECT checks FROM stages WHERE state = 'done'`)
    .all()
    .some((r) => {
      try { return !!JSON.parse(r.checks || '{}').offline; } catch { return false; }
    });

  // --- 1. Données pré-générées (miroir des endpoints GET) ----------------------
  writeJson('data/status.json', {
    offline: simulated,
    static: true,
    version: require('../package.json').version,
    counts: {},
    attributions: ATTRIBUTIONS,
  });
  // Données lisibles par les assistants (issue #686) : llms.txt et schéma.
  const { llmsTxt, schemaMd } = require('../pipeline/siteDocs');
  // Années transcrites lues dans les données (pas « depuis 1903 » : la
  // transcription village par village commence plus tard).
  const transcrites = editionIndex().map((e) => e.year);
  write('llms.txt', llmsTxt(ATTRIBUTIONS, { premiere: Math.min(...transcrites), derniere: Math.max(...transcrites), site: process.env.ETAPEFORGE_SITE_URL || undefined }));
  write('data/SCHEMA.md', schemaMd());

  const stages = db
    .prepare(
      `SELECT s.id, s.name, s.date, s.stage_type, s.status, s.state, s.stage_order,
              s.official_distance_km, s.generated_distance_km, s.total_ascent_m,
              CASE WHEN EXISTS (SELECT 1 FROM tracks t WHERE t.stage_id = s.id AND t.router = 'trace') THEN NULL ELSE (SELECT w.lat FROM waypoints w WHERE w.stage_id = s.id AND w.lat IS NOT NULL AND w.lon IS NOT NULL ORDER BY w.idx LIMIT 1) END AS start_lat,
              CASE WHEN EXISTS (SELECT 1 FROM tracks t WHERE t.stage_id = s.id AND t.router = 'trace') THEN NULL ELSE (SELECT w.lon FROM waypoints w WHERE w.stage_id = s.id AND w.lat IS NOT NULL AND w.lon IS NOT NULL ORDER BY w.idx LIMIT 1) END AS start_lon,
              CASE WHEN EXISTS (SELECT 1 FROM tracks t WHERE t.stage_id = s.id AND t.router = 'trace') THEN NULL ELSE (SELECT w.lat FROM waypoints w WHERE w.stage_id = s.id AND w.lat IS NOT NULL AND w.lon IS NOT NULL ORDER BY w.idx DESC LIMIT 1) END AS end_lat,
              CASE WHEN EXISTS (SELECT 1 FROM tracks t WHERE t.stage_id = s.id AND t.router = 'trace') THEN NULL ELSE (SELECT w.lon FROM waypoints w WHERE w.stage_id = s.id AND w.lat IS NOT NULL AND w.lon IS NOT NULL ORDER BY w.idx DESC LIMIT 1) END AS end_lon,
              s.edition_id, s.is_transfer, e.name AS edition_name, e.year AS edition_year, s.source AS etape_source
       FROM stages s LEFT JOIN editions e ON e.id = s.edition_id
       WHERE s.state = 'done'
       ORDER BY COALESCE(e.year, 9999), ${ORDRE_ETAPES}`
    )
    .all()
    .map(ligneAffichee);
  writeJson('data/stages.json', stages);
  // Fiche de reconstitution de chaque étape curée (issue #698) : la page
  // d'édition y renvoie.
  writeJson('data/reconstitutions.json', reconstitutions(db));
  // Site publié : jamais de fréquence cardiaque (donnée de santé, Epic 30).
  // loadExportable : une trace importée publiée sur le site statique passe par
  // les zones de confidentialité, comme ses exports (relecture adverse).
  // Récit rédigé par Claude (#671) : seulement pour une étape historique
  // curée dont le récit est à jour (mêmes conditions que la route
  // /api/stages/:id/recit), dans son propre fichier data/recit-<id>.json :
  // l'« Export JSON » de la fiche (data/stage-<id>.json) reste sans récit,
  // donc jamais sans l'avertissement qui l'accompagne à l'écran. Sans récit,
  // pas de fichier, et la fiche ne le demande pas (`recit`, #1052).
  for (const s of stages) {
    const k = itineraireDe(db, s.id);
    // Itinéraire curé de l'étape (issue #697) : la fiche y renvoie.
    const fiche = fullWithoutHr(exportOf(s.id));
    if (k && fiche) fiche.itineraire = { year: k.year, key: k.key };
    const cle = cleEtape(db, s.id);
    if (cle != null && fiche) fiche.cle_etape = cle;
    const narrative = k ? currentNarrative(k.year, k.key) : null;
    // La fiche annonce son récit : sans lui, la page ne le demande pas (#1052).
    if (narrative && fiche) fiche.recit = true;
    writeJson(`data/stage-${s.id}.json`, compacterFiche(couperCarte(fiche)));
    // GPX téléchargeable (issue #684) : même export masqué (zones de
    // confidentialité), tracé simplifié à 10 m, écart écrit dans le fichier.
    // Aucun pour une étape sans parcours reconstitué (issue #982).
    if (fiche && Array.isArray(fiche.samples) && fiche.samples.length && !EFCommon.sansParcours(fiche.stage)) {
      write(`data/etape-${s.id}.gpx`, stageToGpx(fiche, { simplifierM: GPX_SIMPLIFIER_M }));
    }
    if (narrative) writeJson(`data/recit-${s.id}.json`, { narrative });
  }

  // Même liste que GET /api/editions (issue #915), réduite aux éditions qui
  // ont au moins une étape reconstituée.
  const editions = listEditions(db).filter((e) => e.done_count > 0);
  writeJson('data/editions.json', editions);

  const sitelinks = {};
  for (const e of editions) {
    // Commune, région et pays de départ masqués comme dans les exports
    // (zones de confidentialité, seconde relecture adverse).
    const full = db.prepare(etapesDuTour('s.*')).all(e.id)
      .map((s) => ({ ...s, ...hintsOf(s.id) }))
      .map(stageWithoutHr)
      .map((s) => etapeAffichee(s))
      .map((s) => ({ ...s, checks: assainirChecks(s.checks ? JSON.parse(s.checks) : null), progress: null, source: s.source ? JSON.parse(s.source) : null }));
    writeJson(`data/edition-${e.id}.json`, { ...editionPublique(e), stages: full });
    const ids = full.filter((s) => s.state === 'done').map((s) => s.id);
    writeJson(`data/mapdata-${e.id}.json`, {
      edition: editionPublique(e),
      stages: ids.map((id) => stagePayload(exportOf(id), { maxSamples: 200, maxTrack: 500 })),
    });
    const file = `tour-${e.year || 'perso'}-${e.id}.html`;
    // Story 50.9 : description, adresse de référence et OpenGraph ; l'export
    // hors ligne du même mini-site, lui, n'a pas d'adresse publique.
    write(file, completerEnTete(tourToStandaloneHtml(e.id), file, process.env.ETAPEFORGE_SITE_URL || SITE_URL, descriptionTour(e, ids.length)));
    sitelinks[e.id] = file;
    console.log(`✔ ${file} + data édition ${e.id} (${ids.length} étapes)`);
  }
  writeJson('data/sitelinks.json', sitelinks);

  const climbs = db
    .prepare(
      `SELECT c.*, s.name AS stage_name, s.date AS stage_date, s.state AS stage_state,
              e.name AS edition_name, e.year AS edition_year, e.id AS edition_id, s.source AS etape_source
       FROM climbs c JOIN stages s ON s.id = c.stage_id
       LEFT JOIN editions e ON e.id = s.edition_id
       WHERE s.state = 'done' AND ${sqlCourue('e')} ORDER BY c.summit_ele_m DESC`
    )
    .all()
    // Seulement les côtes que l'export de leur étape garde.
    .filter((c) => exportableClimbIds(c.stage_id).has(c.id))
    .map(ligneAffichee);
  // Issue #705 : l'index ne garde que les colonnes du catalogue (4,5 Mo de
  // JSON avec les profils) ; les profils (km_blocks) vont dans un fichier par
  // étape, lu au dépliage d'une ligne.
  const profils = new Map();
  for (const c of climbs) {
    if (!profils.has(c.stage_id)) profils.set(c.stage_id, {});
    let b = [];
    try { b = c.km_blocks ? JSON.parse(c.km_blocks) : []; } catch { /* profil corrompu : vide */ }
    profils.get(c.stage_id)[c.id] = Array.isArray(b) ? b : [];
  }
  for (const [stageId, parId] of profils) writeJson(`data/climbs-stage-${stageId}.json`, parId);
  writeJson('data/climbs.json', climbsIndex(climbs));

  // Itinéraires curés village par village (story 41.6) : lus dans
  // pipeline/data/stage_itineraries.json, jamais réécrits.
  const itineraries = editionIndex();
  writeJson('data/itineraries.json', itineraries);
  for (const e of itineraries) writeJson(`data/itinerary-${e.year}.json`, avecTypes(db, editionPage(e.year)));
  // Tracés routés (Epic 49) : lus dans pipeline/data/traces/, jamais
  // calculés ici (la construction reste hors ligne) ; une étape dont la
  // transcription a changé depuis son tracé n'est pas publiée.
  let etapesTracees = 0;
  for (const e of itineraries) {
    const t = tracesEdition(e.year);
    if (!t) continue;
    writeJson(`data/trace-${e.year}.json`, t);
    etapesTracees += Object.keys(t.etapes).length;
  }
  // Récits à jour par édition (issue #712) : un fichier par édition curée,
  // vide sans récit, lu par le détail d'étape d'edition.html.
  // Récits d'étape et récit de l'édition (#677), à jour seulement.
  for (const e of itineraries) writeJson(`data/recits-${e.year}.json`, recitsEtEdition(e.year));
  // Victoires d'étape par pays (#777) : fichier versionné, sans réseau.
  const victoires = victoiresPays();
  if (victoires) writeJson('data/victoires-pays.json', victoires);
  // Carte des départements (issue #769).
  const departements = require('../pipeline/departementsTour').departementsTour();
  if (departements) writeJson('data/departements.json', departements);
  // Lieux de passage cumulés (#772), chargés à la demande par la même page.
  const lieuxDep = require('../pipeline/departementsTour').lieuxDepartements();
  if (lieuxDep) writeJson('data/departements-lieux.json', lieuxDep);
  // Tous les tracés superposés (#1169), simplifiés.
  writeJson('data/vue-ensemble.json', require('../pipeline/vueEnsemble').vueEnsemble());
  // Frise des premières fois (#776) : liens vérifiés contre les pages publiées.
  const frise = premieres();
  if (frise) writeJson('data/premieres.json', frise);
  // Toit du Tour par édition (issue #771).
  const toitTour = require('../pipeline/toitDuTour').toit();
  if (toitTour) writeJson('data/toit.json', toitTour);
  const villes = require('../pipeline/villesEtapes').villesEtapes();
  if (villes) writeJson('data/villes-etapes.json', villes);
  // Coureurs du palmarès et des victoires d'étape (issue #781).
  const lesCoureurs = require('../pipeline/coureurs').coureurs();
  if (lesCoureurs) writeJson('data/coureurs.json', lesCoureurs);
  // Le Tour de France Femmes (issue #976).
  const leTourFemmes = require('../pipeline/femmes').femmes();
  if (leTourFemmes) writeJson('data/femmes.json', leTourFemmes);
  const lesChiffres = require('../pipeline/chiffres').chiffres();
  if (lesChiffres) writeJson('data/chiffres.json', lesChiffres);
  const passages = passagesIndex();
  // Story 50.10 : un lieu qui a sa page à lire en porte l'identifiant en
  // 6e colonne ; passages.html en fait un lien. L'index partagé n'est pas touché.
  const lieuxPages = lieuxAvecPage(passages, require('../pipeline/textes').communes(passages).ids, villes && villes.villes);
  const pageDuLieu = new Map(lieuxPages.flatMap((l) => l.sources.map(([, ps]) => [ps, l.id])));
  writeJson('data/passages.json', { ...passages, places: passages.places.map((p) => (pageDuLieu.has(p[4]) ? [...p, pageDuLieu.get(p[4])] : p)) });
  writeJson('data/communes-traversees.json', require('../pipeline/communesTraversees').lire());
  // Données ouvertes (story 44.11) : manifeste et fichiers à télécharger.
  const ouvertes = require('../pipeline/donneesOuvertes');
  writeJson('data/telecharger.json', ouvertes.manifeste());
  for (const f of ouvertes.fichiers()) write(`data/${f.nom}`, f.contenu);
  // Recherche unique de l'en-tête (story 44.13).
  writeJson('data/recherche.json', require('../pipeline/recherche').rechercheIndex());
  // Fiches de cols et frise (story 41.8).
  const colsHistory = colsIndex();
  // Montées tirées des tracés (story 49.7) : un fichier par col qui en a.
  const { monteesDuDepot, avecMontees } = require('../pipeline/montees');
  const montees = monteesDuDepot();
  writeJson('data/cols-history.json', avecMontees(require('../pipeline/toitDuTour').colsAvecPremiers(colsHistory), montees));
  for (const [id, versants] of Object.entries(montees)) writeJson(`data/montees-${id}.json`, { id, versants });
  // Histoire de chaque col d'au moins 3 passages (#678), à jour seulement :
  // un fichier par col, { recit: null } sans texte.
  for (const id of colsEligibles(colsHistory)) writeJson(`data/recit-col-${id}.json`, recitCol(id));
  // « Le Tour chez moi » (#679) : index des communes qui ont un texte à
  // jour, et un fichier par texte (rien pour les autres communes).
  const communesTextes = communesAvecTexte(undefined, passages);
  writeJson('data/recits-communes.json', communesTextes);
  for (const id of Object.keys(communesTextes)) writeJson(`data/recit-commune-${id}.json`, recitCommune(id));
  console.log(`✔ itinéraires curés : ${itineraries.length} éditions, ${passages.places.length} lieux de passage, ${colsHistory.cols.length} cols (${Object.keys(montees).length} avec leur montée), ${etapesTracees} étapes tracées`);

  // --- 2. Frontend copié avec chemins réécrits ---------------------------------
  // `withFileTypes` : sans ça, un sous-dossier (ex. icons/, PWA) fait planter
  // le readFileSync ci-dessous (EISDIR, « illegal operation on a directory »)
  // — copié récursivement tel quel à la place, jamais réécrit (que des
  // binaires, aucune URL absolue à corriger dedans).
  for (const f of fs.readdirSync(FRONTEND, { withFileTypes: true })) {
    if (NOT_PUBLISHED.has(f.name)) continue;
    if (f.isDirectory()) {
      copyDir(path.join(FRONTEND, f.name), path.join(DIST, f.name));
      continue;
    }
    const srcPath = path.join(FRONTEND, f.name);
    if (f.name.endsWith('.html')) write(f.name, rewrite(fs.readFileSync(srcPath, 'utf8'), { html: true, fichier: f.name }));
    else if (f.name.endsWith('.js')) write(f.name, rewrite(fs.readFileSync(srcPath, 'utf8')));
    else if (f.name === 'manifest.json') {
      // PWA (backlog utilisateur, 18/09/2026) : start_url/scope et les
      // chemins d'icônes sont absolus (corrects pour le serveur Express, qui
      // sert tout depuis la racine) — la démo GitHub Pages, elle, est servie
      // sous un sous-chemin (opaland.github.io/Tdf-generator/), d'où ce
      // réécrivage dédié plutôt que la simple copie du else ci-dessous.
      const manifest = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
      // Le site public n'est pas l'application locale (« suivi de sorties
      // réelles ») : il a sa propre description (story 50.3).
      manifest.description = DESCRIPTION_SITE;
      manifest.start_url = '.';
      manifest.scope = './';
      // Identité de l'application installée, stable même si start_url change.
      manifest.id = SITE_BASE;
      for (const icon of manifest.icons) icon.src = icon.src.replace(/^\//, '');
      write(f.name, JSON.stringify(manifest));
    } else {
      // Binaire (icônes PNG…) ou texte non HTML/JS sans URL absolue à
      // réécrire (style.css) : lu et réécrit en Buffer brut, jamais décodé
      // en utf8 — un décodage texte corromprait tout contenu binaire
      // (trouvaille anticipée en ajoutant les icônes PWA, ce dépôt n'avait
      // jamais eu de fichier binaire sous frontend/ jusqu'ici).
      write(f.name, fs.readFileSync(srcPath));
    }
  }
  // Leaflet vendorisé.
  const leafletSrc = path.join(ROOT, 'node_modules', 'leaflet', 'dist');
  for (const f of ['leaflet.js', 'leaflet.css']) {
    write(path.join('vendor', 'leaflet', f), fs.readFileSync(path.join(leafletSrc, f)));
  }
  copyDir(path.join(leafletSrc, 'images'), path.join(DIST, 'vendor', 'leaflet', 'images'));
  // Captures.
  copyDir(path.join(ROOT, 'docs', 'captures'), path.join(DIST, 'captures'));

  // --- 3. Page d'accueil (hub de la démo) --------------------------------------
  // Seulement les images de la racine : les sous-dossiers (captures de
  // revue par story) donnaient trois images cassées sur l'accueil.
  const captures = fs.readdirSync(path.join(DIST, 'captures'), { withFileTypes: true })
    .filter((f) => f.isFile() && /\.(png|jpe?g|webp)$/i.test(f.name)).map((f) => f.name).sort();
  // Amorces en fichiers, pas en scripts en ligne : la CSP du site les
  // refuserait (story 42.4).
  // ef-static : masque les blocs .outil-local du site public (issue #694).
  // Accroche (issue #915) : les années réellement transcrites, lues dans
  // les données — pas « depuis 1903 » pour le village par village.
  const accroche = accrocheAccueil(itineraries.map((e) => e.year));
  const friseAnnees = friseAccueil(itineraries.map((e) => e.year));
  write('static.js', "window.EF_STATIC = true;\ndocument.documentElement.classList.add('ef-static');\n");
  write('hub.js', "document.addEventListener('DOMContentLoaded', () => EF.initChrome('accueil'));\n");
  write(
    'index.html',
    withCspMeta(completerEnTete(`<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="manifest" href="manifest.json">
<meta name="theme-color" content="#16243a">
<link rel="icon" type="image/png" href="icons/icon-192.png">
<link rel="apple-touch-icon" href="icons/icon-192.png">
<title>ÉtapeForge — le Tour de France, étape par étape</title>
<meta name="description" content="${esc(accroche)} Site indépendant, non affilié à ASO.">
<link rel="stylesheet" href="style.css">
<style>
  .accroche { font-size: 1.05em; margin: 6px 0 4px; }
  .independance { font-size: var(--fs-sm); color: var(--texte2); margin: 0 0 14px; }
  .chez-moi { display: flex; flex-wrap: wrap; gap: 8px; align-items: flex-end; background: var(--carte);
              border: 1px solid var(--bord); border-radius: 10px; padding: 14px; margin: 10px 0 18px; }
  .chez-moi label { flex: 1 1 220px; min-width: 0; font-weight: 700; display: flex; flex-direction: column; gap: 6px; }
  .chez-moi input { font: inherit; padding: 10px; min-height: 44px; box-sizing: border-box; width: 100%; }
  .chez-moi button { min-height: 44px; }
  .annees, .annees ol { list-style: none; padding: 0; margin: 0; }
  .annees { margin: 8px 0 6px; }
  .annees-decennie { display: grid; grid-template-columns: 7.5em 1fr; align-items: center; gap: 8px; padding: 2px 0; }
  .annees-label { font-size: var(--fs-sm); color: var(--texte2); }
  .annees ol { display: flex; flex-wrap: wrap; gap: 4px; }
  .annees ol li { min-width: 3.4em; min-height: 44px; display: flex; align-items: center; justify-content: center;
                  box-sizing: border-box; border: 1px solid var(--bord); border-radius: var(--radius-md); font-variant-numeric: tabular-nums; }
  .annees ol li a { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 44px;
                    background: var(--carte); color: var(--texte); font-weight: 700; text-decoration: none; border-radius: var(--radius-md);
                    border-bottom: 3px solid var(--jaune); font-family: var(--titres); }
  .annees ol li a:hover, .annees ol li a:focus-visible { text-decoration: underline; }
  .annees .a-venir { color: var(--texte2); background: transparent; }
  .annees .sans-tour { color: var(--texte2); border-style: dashed; text-decoration: line-through; }
  .annees-legende { font-size: var(--fs-sm); color: var(--texte2); margin: 6px 0 12px; }
  .annees-legende span { display: inline-block; padding: 1px 8px; border: 1px solid var(--bord); border-radius: var(--radius-md); margin-right: 4px; }
  .annees-legende .ok { background: var(--carte); color: var(--texte); font-weight: 700; border-bottom: 3px solid var(--jaune); }
  .annees-legende .non { border-style: dashed; text-decoration: line-through; }
  @media (max-width: 640px) { .annees-decennie { grid-template-columns: 1fr; gap: 2px; padding: 6px 0; } }
  #creer-ses-etapes { margin-top: 28px; }
  #creer-ses-etapes code { display: block; overflow-wrap: anywhere; margin: 8px 0; }
  img.cap { max-width: 100%; border: 1px solid var(--bord); border-radius: 10px; margin: 8px 0; }
</style>
</head>
<body>
<main>
  <h1>Le Tour de France, étape par étape</h1>
  <p class="accroche">${esc(accroche)}</p>
  <p class="independance">Site indépendant, non affilié à ASO ni au Tour de France.</p>
  <form class="chez-moi" action="passages.html" method="get" role="search">
    <label>Le Tour est-il passé chez vous ?
      <input name="q" minlength="2" maxlength="100" placeholder="Votre commune, ex. Saint-Gervais" autocomplete="off" required>
    </label>
    <button type="submit">Chercher</button>
  </form>
  <div class="entrees tiles">
    <a class="tile accent" href="edition.html"><div class="t">Parcours par édition</div>
      <div class="d">Chaque étape d'une édition, ville par ville, sur la carte et en profil</div></a>
    <a class="tile accent" href="col.html"><div class="t">Cols dans l'histoire</div>
      <div class="d">Les montées du Tour, leurs passages et leurs altitudes, édition après édition</div></a>
    <a class="tile accent" href="passages.html"><div class="t">Passé chez moi ?</div>
      <div class="d">Les étapes passées par une commune, ou autour de votre position</div></a>
  </div>
  <h2 id="annees-titre">Une édition, une page</h2>
  ${friseAnnees}
  <p class="annees-legende">Villes de départ et d'arrivée de toutes les éditions : <a href="archives.html">Archives</a>.
    Chaque édition et chaque col a aussi sa page complète, à lire ou à imprimer, sans carte ni script :
    <a href="partage/index.html">toutes les éditions et tous les cols</a>.</p>
  <p><a href="explorer.html">Explorer l'histoire du Tour</a> : premières fois, départements, villes-étapes,
    victoires par pays, toit du Tour, et les tracés reconstitués.</p>
  <section class="card" id="creer-ses-etapes" aria-labelledby="creer-titre">
    <h2 id="creer-titre" style="margin-top:0">Créer ses étapes (version locale)</h2>
    <p class="meta-line">L'éditeur d'étapes est un outil à installer chez soi, open source : ${simulated
      ? 'les données de ce site sont simulées (tracés synthétiques, clairement étiquetés).'
      : 'itinéraires sur OpenStreetMap et altimétrie IGN, comme sur ce site.'}</p>
    <code>git clone https://github.com/Opaland/Tdf-generator &amp;&amp; npm install &amp;&amp; npm run demo &amp;&amp; npm start</code>
    <details>
      <summary>Captures de la version locale</summary>
      ${captures.map((c) => `<img class="cap" src="captures/${encodeURIComponent(c)}" alt="${esc(c)}" loading="lazy">`).join('\n      ')}
    </details>
  </section>
</main>
<script src="static.js"></script>
<script src="common.js"></script>
<script src="hub.js"></script>
</body>
</html>`, 'index.html', process.env.ETAPEFORGE_SITE_URL || SITE_URL), CSP)
  );

  // --- 3 bis. Pages de partage et sitemap (story 44.8, issue #779) -----------
  // Une page par édition transcrite et par col, avec ses balises OpenGraph,
  // puis sitemap.xml : pages publiques lisibles sans paramètre, mini-sites
  // d'édition autonomes et pages de partage. Aucune requête réseau.
  const site = process.env.ETAPEFORGE_SITE_URL || SITE_URL;
  // Story 50.1 : chaque édition et chaque col a une vraie page, lisible
  // sans JavaScript (pipeline/pagesLisibles.js), à l'adresse de son
  // ancienne page de partage ; seules les anciennes adresses des fiches
  // réunies restent des redirections.
  const colsAvecPremier = require('../pipeline/toitDuTour').colsAvecPremiers(colsHistory);
  const versLieux = liensLieux(lieuxPages);
  // Story 50.15 : communes que la route calculée traverse.
  const traversees = require('../pipeline/communesTraversees').lire();
  const communeDe = communesParLieu(traversees, passages, readEditions());
  const partages = [
    ...itineraries.map((e) => pageEdition({ page: avecTypes(db, editionPage(e.year)), traces: tracesEdition(e.year), textes: recitsEtEdition(e.year), lieux: versLieux, premieres: frise ? frise.entrees : [], site })),
    ...colsAvecPremier.cols.map((c) => pageCol({ col: c, idx: colsAvecPremier, recit: recitCol(c.id).recit, montees: montees[c.id], site })),
    pageIndex({ editions: itineraries, cols: colsAvecPremier.cols, site }),
    // Story 50.8 : « Le Tour de France à <commune> », une page par ville
    // ou lieu-dit traversé au moins deux fois, et leur sommaire.
    ...lieuxPages.map((l) => pageLieu({ ...l, noms: passages.stage_names, annees: passages.years, recit: recitCommune(l.id).recit, ville: villeEtapeDe(l.place, villes && villes.villes), commune: communeDe(l), traversees, site })),
    ...pagesLieux({ lieux: lieuxPages, site }),
    ...pagesLieuxAnciennes({ lieux: lieuxPages, villes: villes ? villes.villes : [], site }),
    ...pagesPartage({ editions: [], cols: colsHistory.cols, site }).filter((pg) => pg.ancienne),
  ];
  for (const pg of partages) write(pg.chemin, withCspMeta(pg.html, CSP));
  const racine = fs.readdirSync(DIST).filter((f) => PAGES_SITEMAP.includes(f) || /^tour-.+\.html$/.test(f)).sort();
  write('sitemap.xml', sitemapXml([...racine.map((f) => (f === 'index.html' ? '' : f)), ...cheminsSitemap(partages)], site));
  console.log(`✔ partage : ${partages.length} pages, sitemap de ${racine.length + cheminsSitemap(partages).length} adresses`);

  // --- 4. Page 404 propre au site (issue #712) ----------------------------------
  // GitHub Pages la sert pour toute adresse inconnue, à n'importe quelle
  // profondeur : <base> vers la racine du site, navigation sans script (CSP).
  const nav404 = EFCommon.navLinks(true)
    .map((l) => `<a href="${esc(l.href.replace(/^\//, ''))}">${esc(l.label)}</a>`).join('\n      ');
  write(
    '404.html',
    withCspMeta(`<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<base href="${SITE_BASE}">
<title>Page introuvable — ÉtapeForge</title>
<link rel="stylesheet" href="style.css">
<link rel="icon" type="image/png" href="icons/icon-192.png">
</head>
<body>
<header class="topbar sans-script">
  <a class="logo" href="index.html" aria-label="ÉtapeForge, accueil">Étape<span>Forge</span></a>
  <nav aria-label="Navigation principale">
      ${nav404}
  </nav>
</header>
<main id="contenu">
  <h1>Page introuvable</h1>
  <p>Cette adresse ne correspond à aucune page du site. Le site a pu changer : les parcours, les cols et la
    recherche par commune restent accessibles depuis l'accueil.</p>
  <p class="actions"><a class="btn" href="index.html">Retour à l'accueil</a> <a class="btn secondary" href="passages.html">Le Tour est-il passé chez moi ?</a></p>
</main>
<footer class="attrib">Site indépendant, non affilié à ASO ni au Tour de France.</footer>
</body>
</html>`, CSP)
  );

  // Empreinte du contenu publié (story 52.3), écrite en dernier : les pages
  // ouvertes la relisent pour proposer de recharger.
  write(FICHIER_VERSION, JSON.stringify(versionPubliee(DIST)));

  // Poids du site (issue #998) : dit à chaque construction ; `::warning::`
  // remonte dans le résumé du workflow.
  const octets = fs.readdirSync(DIST, { recursive: true, withFileTypes: true })
    .reduce((t, f) => t + (f.isFile() ? fs.statSync(path.join(f.parentPath || f.path, f.name)).size : 0), 0);
  const alerte = alertePoids(octets);
  if (alerte) console.log(`${process.env.GITHUB_ACTIONS ? '::warning::' : '⚠ '}${alerte}`);
  console.log(`✔ poids : ${(octets / 1e6).toFixed(0)} Mo`);
  console.log(`✔ dist/ : app statique (${stages.length} étapes, ${editions.length} tours, ${climbs.length} côtes, ${captures.length} captures)`);
}

if (require.main === module) main();

module.exports = { accrocheAccueil, friseAccueil };

