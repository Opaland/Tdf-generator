'use strict';
// Story 33.40 (#1175), règle 27 : une étape tirée de l'itinéraire d'un site
// tiers ne se présente jamais comme un profil officiel.
const { test } = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');
const EFEdition = require('../frontend/edition.js');
const EFTrace = require('../frontend/trace.js');
const { nearResultsHtml } = require('../frontend/archives.js');
const ep = require('../pipeline/editionPages');
const { pageEdition, resumeLieu } = require('../pipeline/pagesLisibles');

const URL1 = 'https://memoireducyclisme.fr/eta_tdf_1950_1959/tdf1950_1.html';
const OFFICIEL = /profils? officiels?/i;

test('les années tirées d\'un itinéraire sont celles que la donnée marque', () => {
  const editions = ep.readEditions();
  const annees = Object.keys(editions).filter((y) => Object.values(editions[y].stages).some((s) => s.source_kind === 'itineraire'));
  assert.deepStrictEqual(annees.map(Number), EF.ANNEES_ITINERAIRE);
});

test('la page d\'édition garde l\'origine de chaque étape', () => {
  const page = ep.editionPage(1950, { 1950: { stages: { 1: { source_url: URL1, source_kind: 'itineraire', towns: [{ label: 'A', km: 0, kind: 'ville' }] } } } });
  assert.strictEqual(page.stages[0].source_kind, 'itineraire');
  assert.strictEqual(ep.editionPage(1950).stages.every((s) => s.source_kind === 'itineraire'), true);
  assert.strictEqual('source_kind' in ep.editionPage(1951).stages[0], false);
});

test('page lisible de 1950 : itinéraire d\'un site tiers, jamais « profil officiel »', () => {
  const page = ep.editionPage(1950);
  const { html } = pageEdition({ page, site: 'https://exemple.test', traces: require('../pipeline/traces').tracesEdition(1950) });
  assert.doesNotMatch(html, OFFICIEL);
  assert.match(html, /itinéraire publié par un site tiers/i);
  assert.match(html, /href="https:\/\/memoireducyclisme\.fr\/eta_tdf_1950_1959\/tdf1950_1\.html"/);
  assert.doesNotMatch(html, /Distance du profil|km au profil|Source du profil|Dico du Tour/);
  // Une édition lue sur ses profils garde sa mention.
  assert.match(pageEdition({ page: ep.editionPage(1951), site: 'https://exemple.test' }).html, /profil officiel/);
});

test('détail d\'étape : source, contrôle et référence', () => {
  const s = { source_kind: 'itineraire' };
  assert.match(EFEdition.sourceHtml(URL1, s), /itinéraire publié par un site tiers/);
  assert.doesNotMatch(EFEdition.sourceHtml(URL1, s), /profil\b.*:/);
  assert.match(EFEdition.checkText({ routed_km: 10, profile_km: 10, delta_pct: 0, tolerance_pct: 5, within: true }, s), /à l'itinéraire/);
  assert.match(EFEdition.referenceHtml(1950, '1', 3, s), /site tiers/);
  assert.doesNotMatch(EFEdition.referenceHtml(1950, '1', 3, s), /profil publié/);
  assert.match(EFEdition.referenceHtml(1951, '1', 3, {}), /profil publié/);
});

test('GPX et chiffres du tracé : jamais « profil officiel »', () => {
  const page = ep.editionPage(1950);
  const t = require('../pipeline/traces').tracesEdition(1950);
  const e = page.stages[0];
  for (const texte of [EFTrace.gpx(1950, e, t.etapes['1'], t.pas_alt_m), EFTrace.chiffresTexte(t.etapes['1'], t.pas_alt_m, e), EFTrace.legendeParties(t.etapes['1'], e).resume, EFTrace.legendeParties(t.etapes['1'], e).limites]) {
    assert.doesNotMatch(texte, OFFICIEL);
    assert.doesNotMatch(texte, /(du|au) profil/);
  }
  assert.match(EFTrace.gpx(1950, e, t.etapes['1'], t.pas_alt_m), /itinéraire publié par un site tiers/);
});

test('recherche par lieu : le lien dit d\'où vient l\'étape', () => {
  const html = nearResultsHtml({ place: { label: 'x', lat: 0, lon: 0 }, radiusKm: 5,
    coverage: { trackedStages: 0, waypointStages: 0, itineraryStages: 1, curatedStages: 0 },
    results: [{ year: 1950, stage: '1', category: 'hommes', distanceM: 10, basis: 'itinerary-point', nearestLabel: 'A', sourceUrl: URL1, sourceKind: 'itineraire' }] });
  assert.match(html, />itinéraire publié par un site tiers<\/a>/);
  assert.doesNotMatch(html, OFFICIEL);
});

test('page d\'un lieu : le compte dit l\'origine selon les années', () => {
  assert.doesNotMatch(resumeLieu(['A', 0, 0, 'ville', [[1950, '1', 3, 1]]]), OFFICIEL);
  assert.match(resumeLieu(['A', 0, 0, 'ville', [[1950, '1', 3, 1]]]), /itinéraire publié par un site tiers/);
  assert.match(resumeLieu(['A', 0, 0, 'ville', [[1950, '1', 3, 1], [1951, '1', 3, 1]]]), /profil officiel.*site tiers/);
  assert.doesNotMatch(resumeLieu(['A', 0, 0, 'ville', [[1951, '1', 3, 1]]]), /site tiers/);
});

test('textes d\'ensemble : ils nomment l\'exception', () => {
  const textes = [
    ...EF.GLOSSAIRE.filter((g) => ['sources', 'itineraire', 'approx', 'categorie-imprimee', 'ecart'].includes(g.id)).map((g) => g.def),
    require('../pipeline/outilsTour').SOURCE,
  ];
  for (const x of textes.filter((v) => OFFICIEL.test(v))) assert.match(x, /site tiers/);
  assert.match(EF.GLOSSAIRE.find((g) => g.id === 'sources').def, /site tiers/);
});

test('recherche par lieu : l\'origine de l\'étape suit le résultat', () => {
  const { searchNear, stageItineraries } = require('../pipeline/placeSearch');
  const its = stageItineraries();
  assert.strictEqual(its.filter((i) => i.year === 1950).length, 22);
  assert.ok(its.filter((i) => i.year === 1950).every((i) => i.sourceKind === 'itineraire'));
  const it = its.find((i) => i.year === 1950);
  const p = it.points[0];
  const { results } = searchNear({ lat: p.lat, lon: p.lon }, 2000, { tracked: [], waypointed: [] }, [], [], [it]);
  assert.strictEqual(results[0].sourceKind, 'itineraire');
});

test('fiche d\'étape : les mots de la source', () => {
  global.EF = Object.assign(Object.create(EF), { qs: () => null });
  global.location = { search: '' };
  const { motsSource } = require('../frontend/stage.js');
  assert.match(motsSource(1950).transcrit, /site tiers/);
  assert.match(motsSource(1950).villages, /site tiers/);
  assert.match(motsSource(1951).transcrit, /profil publié/);
  assert.match(motsSource(1951).villages, /profil officiel/);
});

test('outils du Tour : nature de la source', () => {
  const { OUTILS } = require('../pipeline/outilsTour');
  const outil = (n) => OUTILS.find((o) => o.name === n);
  const etapes = outil('etapes_edition').run({ annee: 1950 }).etapes;
  assert.ok(etapes.every((e) => /site tiers/.test(e.nature_de_la_source)));
  assert.ok(outil('etapes_edition').run({ annee: 1951 }).etapes.every((e) => !('nature_de_la_source' in e)));
  const nom = OUTILS.find((o) => o.inputSchema.required && o.inputSchema.required.join() === 'annee,etape').name;
  assert.match(outil(nom).run({ annee: 1950, etape: '1' }).nature_de_la_source, /site tiers/);
  assert.ok(!('nature_de_la_source' in outil(nom).run({ annee: 1951, etape: '1' })));
});

test('en-têtes des pages et accroche du site : 1950 est dit', () => {
  const { DESCRIPTIONS, DESCRIPTION_SITE } = require('../pipeline/enTetes');
  for (const f of ['edition.html', 'col.html', 'passages.html']) assert.match(DESCRIPTIONS[f], /1950/, f);
  assert.match(DESCRIPTION_SITE, /site tiers/);
  const { accrocheAccueil } = require('../scripts/build-site');
  assert.match(accrocheAccueil([1950, 1951]), /1950 : d’un itinéraire publié par un site tiers/);
  assert.doesNotMatch(accrocheAccueil([1951, 1952]), /site tiers/);
});

test('pages de col : la note et la description disent l\'exception', () => {
  global.EF = EF;
  const C = require('../frontend/col.js');
  const { pageCol } = require('../pipeline/pagesLisibles');
  const { descriptionCol } = require('../pipeline/partage');
  const col = (year) => ({ id: 'x', name: 'Col X', kind: 'col', passages: [{ year, stage: '1', km: 10, km_printed: true, altitude_m: null, category: null }] });
  const page = (c) => pageCol({ col: c, idx: { cols: [c], years: [1950, 1951], no_tour: [] }, site: 'https://exemple.test' }).html;
  assert.match(page(col(1950)), /1950 : kilomètre d'un itinéraire publié par un site tiers/);
  assert.doesNotMatch(page(col(1951)), /site tiers : |itinéraire publié par un site tiers, sans/);
  assert.match(descriptionCol(col(1950)), /site tiers/);
  assert.doesNotMatch(descriptionCol(col(1951)), /site tiers/);
  assert.match(C.altitudesText(col(1950)), /aucun profil/);
  assert.match(C.altitudesText(col(1951)), /sur les profils : non imprimée/);
  assert.match(C.nonPlaceText(col(1950)), /site tiers/);
  assert.doesNotMatch(C.nonPlaceText(col(1951)), /site tiers/);
  assert.match(C.autresNomsText({ ...col(1950), autres_noms: ['Y'] }), /^Aussi écrit/);
  assert.match(C.couvertureText({ years: [1950, 1951], cols: [] }), /en 1950, faute de profils/);
  assert.doesNotMatch(C.couvertureText({ years: [1951], cols: [] }), /site tiers/);
});

test('page statique d\'un col connu des seules éditions sans profil : ni profil, ni colonnes altitude et catégorie', () => {
  const { pageCol } = require('../pipeline/pagesLisibles');
  const passage = (year) => ({ year, stage: '1', km: 10, km_printed: true, altitude_m: null, category: null });
  const html = (passages) => {
    const c = { id: 'x', name: 'Col X', kind: 'col', passages };
    return pageCol({ col: c, idx: { cols: [c], years: [1949, 1950, 1951], no_tour: [] }, site: 'https://exemple.test' }).html.split('<h2>Passages')[1].split('</main>')[0];
  };
  const sans = html([passage(1949), passage(1950)]);
  assert.doesNotMatch(sans, /Altitude imprimée|Catégorie<\/th>|le profil de l'étape/);
  assert.match(sans, /1949 et 1950 : kilomètre d'un itinéraire publié par un site tiers/);
  assert.strictEqual((sans.match(/<td/g) || []).length, 2 * 3, 'année, étape, kilomètre');
  const mixte = html([passage(1949), passage(1950), passage(1951)]);
  assert.match(mixte, /Altitude imprimée/);
  assert.match(mixte, /1949 et 1950 : kilomètre d'un itinéraire/);
});

test('page d\'édition interactive : en-têtes, altitude, comparaison', () => {
  const lib = (y) => EFEdition.libellesSource(ep.editionPage(y).stages);
  assert.strictEqual(lib(1950).colonneKm, 'Itinéraire (km)');
  assert.doesNotMatch(Object.values(lib(1950)).join(' '), /profil officiel|Profil \(km\)/);
  assert.strictEqual(lib(1951).colonneKm, 'Profil (km)');
  assert.match(EFEdition.profileSvg([], { source_kind: 'itineraire' }), /ne donne pas d.+altitude/);
  assert.match(EFEdition.profileSvg([], {}), /pas de profil/);
  for (const [a, b] of [[1950, 1951], [1951, 1947]]) assert.match(EFEdition.sourcesDifferentesText(a, b), /sources diffèrent/);
  // Deux éditions de même nature : rien à dire.
  assert.strictEqual(EFEdition.sourcesDifferentesText(1949, 1950), '');
  assert.strictEqual(EFEdition.sourcesDifferentesText(1948, 1949), '');
  assert.strictEqual(EFEdition.sourcesDifferentesText(1947, 1948), '');
  assert.strictEqual(EFEdition.sourcesDifferentesText(1951, 1952), '');
  const c = { precedente: 1950, edition: 1951, transcriptions: {}, villes_etapes: { nouvelles: [], absentes: [] }, cols: { nouveaux: [], absents: [] } };
  assert.match(EFEdition.comparaisonHtml(c), /sources diffèrent/);
});

test('légende du tracé : « km de l\'itinéraire », jamais « km imprimés »', () => {
  const t = require('../pipeline/traces').tracesEdition(1950);
  for (const s of ep.editionPage(1950).stages) {
    const l = EFTrace.legendeParties(t.etapes[s.key], s);
    assert.doesNotMatch(`${l.resume} ${l.limites}`, /km imprimés?/, `étape ${s.key}`);
  }
});

test('faits donnés à la rédaction : la nature de la source, sans toucher aux autres éditions', () => {
  const recits = require('../pipeline/recits');
  const textes = require('../pipeline/textes');
  const f = recits.stageFacts(1950, '1');
  assert.match(f.nature_source, /faute de profil/);
  assert.ok(!('distance_profil_km' in f) && Number.isFinite(f.distance_itineraire_km));
  assert.match(recits.narrativeRequest(f).params.system, /n'a pas de profil/);
  assert.doesNotMatch(recits.narrativeRequest(f).params.system, /imprimée sur le profil/);
  const autre = recits.stageFacts(1951, '1');
  assert.ok(!('nature_source' in autre) && Number.isFinite(autre.distance_profil_km));
  assert.match(recits.narrativeRequest(autre).params.system, /imprimée sur le profil/);
  assert.match(textes.editionFacts('1950').nature_source, /faute de profil/);
  assert.deepStrictEqual(textes.comparaisonFacts(1951).editions_sans_profil, [1950]);
  assert.match(textes.TYPES.comparaison.requete(textes.comparaisonFacts(1951)).params.system, /sources diffèrent/);
  assert.ok(!('editions_sans_profil' in textes.comparaisonFacts(1953)));
  assert.doesNotMatch(textes.TYPES.comparaison.requete(textes.comparaisonFacts(1953)).params.system, /editions_sans_profil/);
  const avecColDe1950 = textes.colsEligibles().map((id) => textes.colFacts(id)).find((x) => x.editions_sans_profil);
  assert.match(textes.requeteCol(avecColDe1950).params.system, /editions_sans_profil/);
  const commune = textes.communesEligibles().map((id) => textes.communeFacts(id)).find((x) => x.editions_sans_profil);
  assert.match(textes.requeteCommune(commune).params.system, /editions_sans_profil/);
});

test('consigne de rédaction d\'une édition : 1950 et la comparaison de 1951', () => {
  const textes = require('../pipeline/textes');
  const consigne = (y) => textes.requeteEdition(textes.editionFacts(y)).params.system;
  assert.match(consigne('1950'), /editions_sans_profil ou nature_source/);
  assert.match(textes.editionFacts('1951').par_rapport_a.nature_source, /faute de profil/);
  assert.match(consigne('1951'), /editions_sans_profil ou nature_source/);
  assert.ok(!('nature_source' in textes.editionFacts('1953').par_rapport_a));
  assert.doesNotMatch(consigne('1953'), /editions_sans_profil/);
});

/** Document réduit aux éléments demandés par leur identifiant. */
function fauxElement() {
  const classes = new Set();
  return { textContent: '', classes, classList: { toggle: (c, oui) => (oui ? classes.add(c) : classes.delete(c)) } };
}

test('page d\'édition : en-têtes et colonne d\'altitude suivent la source', () => {
  const els = { 'col-km': fauxElement(), 'col-controle': fauxElement(), 'stage-points': fauxElement() };
  const doc = { getElementById: (id) => els[id] };
  EFEdition.appliquerSource(doc, ep.editionPage(1950).stages);
  assert.strictEqual(els['col-km'].textContent, 'Itinéraire (km)');
  assert.match(els['col-controle'].textContent, /itinéraire/);
  assert.ok(els['stage-points'].classes.has('sans-altitude'));
  EFEdition.appliquerSource(doc, ep.editionPage(1951).stages);
  assert.strictEqual(els['col-km'].textContent, 'Profil (km)');
  assert.ok(!els['stage-points'].classes.has('sans-altitude'));
  const lire = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'frontend', f), 'utf8');
  for (const id of ['col-km', 'col-controle', 'stage-points']) assert.ok(lire('edition.html').includes(`id="${id}"`), id);
  // La colonne masquée est bien celle de l'altitude.
  const entetes = lire('edition.html').split('id="stage-points">')[1].split('</thead>')[0].match(/<th(?: [^>]*)?>[^<]*/g);
  assert.match(entetes[3], /Altitude/);
  assert.match(lire('style.css'), /#stage-points\.sans-altitude th:nth-child\(4\), #stage-points\.sans-altitude td:nth-child\(4\) \{ display: none; \}/);
});

test('page d\'un col connu par 1950 seul : ni altitude ni catégorie en colonnes', () => {
  global.EF = EF;
  const C = require('../frontend/col.js');
  const table = fauxElement();
  const col = (year) => ({ passages: [{ year }] });
  C.appliquerSource(table, col(1950));
  assert.ok(table.classes.has('sans-altitude'));
  C.appliquerSource(table, col(1951));
  assert.ok(!table.classes.has('sans-altitude'));
  const lire = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'frontend', f), 'utf8');
  assert.match(lire('col.html'), /id="col-passages">\s*<thead><tr>.*<th class="num">Altitude imprimée<\/th><th>Catégorie<\/th><\/tr><\/thead>/);
  assert.match(lire('style.css'), /#col-passages\.sans-altitude th:nth-last-child\(-n\+2\), #col-passages\.sans-altitude td:nth-last-child\(-n\+2\) \{ display: none; \}/);
  assert.match(lire('col.js'), /EFCol\.appliquerSource\(document\.getElementById\('col-passages'\), col\)/);
});

test('les textes fixes qui nomment l\'exception nomment toutes les années', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const fichiers = ['frontend/common.js', 'frontend/passages.js', 'frontend/departements.js', 'frontend/departements.html', 'frontend/edition.html',
    'frontend/ensemble.html', 'pipeline/siteDocs.js', 'pipeline/enTetes.js', 'pipeline/pagesLisibles.js', 'pipeline/outilsTour.js',
    'pipeline/donneesOuvertes.js', 'backend/exports.js', 'README.md', 'NOTICE.md'];
  const fautes = [];
  for (const f of fichiers) {
    // Par paragraphe : les textes longs passent à la ligne.
    const texte = fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
      .replace(/1950-1965|SCAN[ -]?50[^'\s]*|Carte 1950|-?\d+\.1950/g, '');
    for (const m of texte.matchAll(/\b1950\b/g)) {
      const avant = texte.slice(Math.max(0, m.index - 120), m.index);
      if (!['1947', '1948', '1949'].every((a) => new RegExp(`\\b${a}\\b`).test(avant))) fautes.push(`${f} : …${texte.slice(Math.max(0, m.index - 60), m.index + 20)}…`);
    }
  }
  assert.deepStrictEqual(fautes, []);
});

test('comparaison de 1948 à 1949 : les deux éditions sont sans profil', () => {
  const textes = require('../pipeline/textes');
  assert.deepStrictEqual(textes.comparaisonFacts(1949).editions_sans_profil, [1948, 1949]);
});

test('comparaison de 1947 à 1948 : les deux éditions sont sans profil', () => {
  const textes = require('../pipeline/textes');
  assert.deepStrictEqual(textes.comparaisonFacts(1948).editions_sans_profil, [1947, 1948]);
});

test('comparaison de 1949 à 1950 : la consigne ne dit les sources différentes que face à un profil', () => {
  const textes = require('../pipeline/textes');
  const f = textes.comparaisonFacts(1950);
  assert.deepStrictEqual(f.editions_sans_profil, [1949, 1950]);
  assert.match(textes.TYPES.comparaison.requete(f).params.system, /avec une édition lue sur ses profils/);
});

// Story 33.45 (#1197).
test('page d\'un lieu : les années du lieu, puis toutes les années, dites partout où l\'exception est nommée', () => {
  const { pageLieu } = require('../pipeline/pagesLisibles');
  const place = ['Metz', 49.1197, 6.1764, 'ville', [[1949, '1', 0, 1], [1950, '2', 10, 1], [1951, '1', 5, 1]]];
  const { html } = pageLieu({ id: 'metz', place, annees: [1949, 1950, 1951], site: 'https://exemple.test' });
  assert.match(html, /Relevé sur le profil officiel \(1949 et 1950 : itinéraire publié par un site tiers\) de 3 étapes/);
  assert.match(html, /profils officiels sont relevés \(en 1947, 1948, 1949 et 1950 : ceux d'un itinéraire publié par un site tiers\)/);
  assert.match(html, /Kilomètre tel que le profil de l'étape \(ou, en 1947, 1948, 1949 et 1950, l'itinéraire\) le donne/);
});

test('note sous les passages d\'un col : les seules années du col tirées d\'un itinéraire, une fois, dans l\'ordre', () => {
  const { pageCol } = require('../pipeline/pagesLisibles');
  const note = (...years) => {
    const c = { id: 'x', name: 'Col X', kind: 'col', passages: years.map((year) => ({ year, stage: '1', km: 10, km_printed: true, altitude_m: null, category: null })) };
    return pageCol({ col: c, idx: { cols: [c], years: [1949, 1950, 1951], no_tour: [] }, site: 'https://exemple.test' })
      .html.split('<h2>Passages')[1].split('</main>')[0];
  };
  const PHRASE = /(\d{4}(?:, \d{4})*(?: et \d{4})?) : kilomètre d'un itinéraire/;
  const annees = (...years) => (PHRASE.exec(note(...years)) || [])[1];
  assert.strictEqual(annees(1949, 1951), '1949');
  assert.strictEqual(annees(1950, 1951), '1950');
  assert.strictEqual(annees(1950, 1949, 1950), '1949 et 1950');
  assert.strictEqual(annees(1950, 1948, 1949), '1948, 1949 et 1950');
  assert.strictEqual(annees(1950, 1947, 1948, 1949), '1947, 1948, 1949 et 1950');
  assert.strictEqual(annees(1951), undefined);
});
