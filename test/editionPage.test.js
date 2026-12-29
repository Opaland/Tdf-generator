'use strict';
// Page « Parcours par édition » (story 41.6, issue #631) : formatage sans
// navigateur — km non imprimé, altitude douteuse, écart toujours rendu,
// lignes coupées aux points non placés, profil échappé.
const { test } = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');
global.EF = EF;
const E = require('../frontend/edition.js');

test('km « ≈ » quand il n’est pas imprimé, altitude « ? » quand douteuse', () => {
  assert.strictEqual(E.kmText({ km: 41.5, km_printed: true }), '41,5');
  assert.strictEqual(E.kmText({ km: 41.5, km_printed: false }), '≈ 41,5');
  assert.strictEqual(E.altText({ altitude_m: 1449, altitude_doubtful: true }), '1449 m ?');
  assert.strictEqual(E.altText({ altitude_m: 220, altitude_doubtful: false }), '220 m');
  assert.strictEqual(E.altText({ altitude_m: null }), '—');
  assert.strictEqual(E.kindText({ kind: 'col', category: '1' }), 'col (1re cat.)');
  assert.strictEqual(E.kindText({ kind: 'côte', category: 'HC' }), 'côte (HC)');
  assert.strictEqual(E.placedText({ placed: false, at_village: true }), 'au village éponyme');
  // Story 49.17 : une valeur absente est marquée pour la vue téléphone.
  assert.strictEqual(E.vide('199,5'), '');
  assert.strictEqual(E.vide('—'), ' class="vide"');
});

test('écart affiché dans et hors tolérance, « non contrôlée » sans contrôle', () => {
  const hors = { routed_km: 44.1, profile_km: 41.5, delta_pct: 6.3, tolerance_pct: 5, coverage_pct: 92, within: false };
  assert.strictEqual(E.checkText(hors), '44,1 km routés pour 41,5 km au profil sur 92 % de l\'étape : +6,3 % (hors la tolérance de ±5 %)');
  assert.strictEqual(E.deltaText(hors), '+6,3 % (hors tolérance)');
  assert.strictEqual(E.deltaText({ ...hors, delta_pct: -0.7, within: true }), '−0,7 %');
  assert.strictEqual(E.checkText(null), 'non contrôlée');
  assert.strictEqual(E.deltaText(null), 'non contrôlée');
});

test('lignes droites seulement entre voisins placés', () => {
  const P = (placed, lat) => (placed ? { placed, lat, lon: 0 } : { placed });
  assert.deepStrictEqual(E.runs([P(true, 1), P(true, 2), P(false), P(true, 3), P(true, 4), P(true, 5), P(false), P(true, 6)]),
    [[[1, 0], [2, 0]], [[3, 0], [4, 0], [5, 0]]]);
});

test('profil : noms échappés, moins de deux altitudes → message', () => {
  const svg = E.profileSvg([
    { label: '<b>A</b>', km: 0, km_printed: true, altitude_m: 100 },
    { label: 'B', km: 10, km_printed: false, altitude_m: 400, altitude_doubtful: true },
  ]);
  assert.match(svg, /^<svg /);
  assert.ok(svg.includes('&lt;b&gt;A&lt;/b&gt;'));
  assert.ok(!svg.includes('<b>A'));
  assert.match(svg, /≈ 10, 400 m \?/);
  assert.match(E.profileSvg([{ label: 'A', km: 0, altitude_m: 100 }]), /pas de profil/);
});


// Trous relevés par la vérification des tests (mutations restées vertes).
test('profil : points sans altitude ou sans km écartés, altitude douteuse colorée, profil plat sans NaN', () => {
  const svg = E.profileSvg([
    { label: 'A', km: 0, km_printed: true, altitude_m: 100 },
    { label: 'B', km: 5, km_printed: true, altitude_m: null },
    { label: 'C', km: null, km_printed: true, altitude_m: 300 },
    { label: 'D', km: 10, km_printed: true, altitude_m: 250, altitude_doubtful: true },
  ]);
  assert.strictEqual((svg.match(/<circle /g) || []).length, 2);
  assert.ok(svg.includes('#a15818'));
  assert.ok(!svg.includes('NaN'));
  const flat = E.profileSvg([{ label: 'A', km: 0, altitude_m: 50 }, { label: 'B', km: 8, altitude_m: 50 }]);
  assert.ok(!/NaN|Infinity/.test(flat));
});

test('tableau : part contrôlée avec sa couverture', () => {
  assert.strictEqual(E.coverageText({ routed_km: 197.2, profile_km: 190.5, coverage_pct: 95 }), '197,2 pour 190,5 km (95 %)');
  assert.strictEqual(E.coverageText(null), '—');
});

// Issue #695 : jamais plus de 2 décimales à l'écran (« 9,300000000000004 »
// sur 1967), ni dans les données publiées.
test('EF.dec arrondit au-delà de 2 décimales, garde la forme sinon', () => {
  assert.strictEqual(EF.dec(9.300000000000004), '9,3');
  assert.strictEqual(EF.dec('124.89999999999999'), '124,9');
  assert.strictEqual(EF.dec(12.345), '12,35');
  assert.strictEqual(EF.dec('12.0'), '12,0', 'un toFixed reste tel quel');
  assert.strictEqual(EF.dec(-0.125), '-0,13');
  assert.strictEqual(EF.dec(null), null);
  assert.strictEqual(EF.dec('—'), '—');
});

test('textes d’écart et de couverture sans décimales parasites', () => {
  const c = { routed_km: 124.89999999999999, profile_km: 9.300000000000004, delta_pct: 1.2345, coverage_pct: 80, within: true, tolerance_pct: 5 };
  for (const t of [E.checkText(c), E.coverageText(c), E.deltaText(c), E.kmText({ km: 41.500000001, km_printed: true })]) {
    assert.doesNotMatch(t, /\d[,.]\d{3,}/, t);
  }
});

test('données publiées : km du contrôle arrondis au dixième', () => {
  const ep = require('../pipeline/editionPages');
  for (const year of ep.editionIndex().map((e) => e.year)) {
    for (const s of ep.editionPage(year).stages) {
      if (!s.check) continue;
      for (const k of ['routed_km', 'profile_km']) {
        assert.strictEqual(s.check[k], Math.round(s.check[k] * 10) / 10, `${year}/${s.key} ${k} = ${s.check[k]}`);
      }
    }
  }
});

test('EF.labelCells : intitulé de colonne sur chaque cellule, colspan compris (#695)', () => {
  const td = (colSpan = 1) => ({ colSpan, dataset: {} });
  const row1 = [td(), td(), td()];
  const row2 = [td(2), td()];
  const table = {
    querySelectorAll: (sel) => (sel === 'thead th'
      ? ['#', 'Étape', 'Km'].map((t) => ({ textContent: ` ${t} ` }))
      : [{ children: row1 }, { children: row2 }]),
  };
  EF.labelCells(table);
  assert.deepStrictEqual(row1.map((c) => c.dataset.label), ['#', 'Étape', 'Km']);
  assert.deepStrictEqual(row2.map((c) => c.dataset.label), [undefined, 'Km']);
});

test('EF.dec : arrondi exact (1,005 → 1,01) ; coordonnées gardées à 6 décimales (relecture adverse #695)', () => {
  assert.strictEqual(EF.dec(1.005), '1,01');
  assert.strictEqual(EF.dec(-0.004), '0');
  assert.strictEqual(EF.dec(48.856614, 6), '48,856614');
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'frontend', 'traces.js'), 'utf8');
  assert.match(src, /EF\.dec\(z\.lat, 6\)/);
  assert.match(src, /EF\.dec\(z\.lon, 6\)/);
});

// Story 46.3 (issue #917) : la page d'édition s'ouvre sur l'édition — dates,
// vainqueurs d'étape, éditions voisines — avant la matière de curation.
test('#917 dates : lues dans la chaîne ISO, jamais par Date', () => {
  assert.strictEqual(E.dateText('2004-07-04'), '4 juillet');
  assert.strictEqual(E.dateText('1978-07-01', true), '1er juillet 1978');
  assert.strictEqual(E.dateText('2004-13-04'), '');
  assert.strictEqual(E.dateText('4 July'), '');
  assert.strictEqual(E.dateText(null), '');
  assert.strictEqual(E.datesText([{ date: '2004-07-25' }, { date: '2004-07-04' }, {}]), 'du 4 au 25 juillet 2004');
  assert.strictEqual(E.datesText([{ date: '1978-06-29' }, { date: '1978-07-23' }]), 'du 29 juin au 23 juillet 1978');
  assert.strictEqual(E.datesText([{ date: '1978-06-29' }]), 'le 29 juin 1978');
  assert.strictEqual(E.datesText([{}, { date: 'x' }]), '');
});

test('#917 vainqueur d’étape : échappé, équipe, arrivée partagée, victoire retirée dite', () => {
  assert.strictEqual(E.vainqueurHtml(null), '—');
  assert.strictEqual(E.vainqueurHtml({ coureurs: [] }), '—');
  assert.strictEqual(E.vainqueurHtml({ coureurs: [{ nom: '<b>X</b>', pays: 'FRA' }] }), '&lt;b&gt;X&lt;/b&gt; <abbr class="pays">FRA</abbr>');
  assert.match(E.vainqueurHtml({ coureurs: [{ nom: 'A', pays: 'BEL' }, { nom: 'B', pays: 'NED' }] }), /^A .*BEL.* et B .*NED/);
  assert.doesNotMatch(E.vainqueurHtml({ coureurs: [{ nom: 'A', pays: '"><i>' }] }), /<i>/);
  assert.match(E.vainqueurHtml({ equipe: 'TI–Raleigh' }), /^TI–Raleigh .*par équipes/);
  const r = E.vainqueurHtml({ coureurs: [{ nom: 'Lance Armstrong', pays: 'USA' }], retiree: true });
  assert.match(r, /<s>Lance Armstrong/);
  assert.match(r, /victoire retirée depuis/);
});

test('#917 résumé : dates des étapes transcrites, vainqueur du palmarès, place vacante dite', () => {
  const stages = [{ date: '2004-07-04' }, { date: '2004-07-25' }];
  const coureur = { lignes: [{ cle: 'deuxieme', coureur: { nom: 'Autre' } }, { cle: 'vainqueur', coureur: { nom: 'Gino Bartali' } }] };
  assert.strictEqual(E.resumeText({ stages, palmares: coureur }),
    'Étapes transcrites courues du 4 au 25 juillet 2004 · 2 étapes transcrites village par village · vainqueur : Gino Bartali.');
  assert.match(E.resumeText({ stages, palmares: { lignes: [{ cle: 'vainqueur', vacant: true }] } }), /victoire finale déclarée vacante\.$/);
  // Sans date ni palmarès : rien d'inventé.
  assert.strictEqual(E.resumeText({ stages: [{}], palmares: null }), '1 étape transcrite village par village.');
});

test('#917 éditions voisines et source : liens construits d’entiers et d’une URL vérifiée', () => {
  assert.strictEqual(E.voisinesHtml({ precedente: 1977, suivante: 1979 }),
    '<a href="edition.html?annee=1977" rel="prev">← 1977</a> <a href="edition.html?annee=1979" rel="next">1979 →</a>');
  assert.strictEqual(E.voisinesHtml({ precedente: null, suivante: 1952 }), '<a href="edition.html?annee=1952" rel="next">1952 →</a>');
  assert.strictEqual(E.voisinesHtml({ precedente: '"><script>', suivante: null }), '');
  assert.match(E.sourceEtapesHtml('https://en.wikipedia.org/wiki/1978_Tour_de_France'), /Wikipédia \(en\)<\/a>, CC BY-SA/);
  assert.strictEqual(E.sourceEtapesHtml('https://evil.example/wiki/1978_Tour_de_France'), '');
  assert.strictEqual(E.sourceEtapesHtml('javascript:alert(1)'), '');
  assert.strictEqual(E.sourceEtapesHtml(undefined), '');
});

test('#917 données : vainqueur lu d’une cellule Wikipédia, rien quand elle n’est pas sûre', () => {
  const { vainqueurEtape, editionPage } = require('../pipeline/editionPages');
  assert.deepStrictEqual(vainqueurEtape('Jan Raas (NED)'), { coureurs: [{ nom: 'Jan Raas', pays: 'NED' }] });
  assert.deepStrictEqual(vainqueurEtape('A B (FRA) C D (BEL)'), { coureurs: [{ nom: 'A B', pays: 'FRA' }, { nom: 'C D', pays: 'BEL' }] });
  assert.deepStrictEqual(vainqueurEtape('TI–Raleigh–McGregor'), { equipe: 'TI–Raleigh–McGregor' });
  assert.deepStrictEqual(vainqueurEtape('Lance Armstrong (USA)', 'Lance Armstrong'), { coureurs: [{ nom: 'Lance Armstrong', pays: 'USA' }], retiree: true });
  // Relecture adverse : la cellule nomme le reclassé — pas de mention ;
  // cellule vide : le déchu est dit ; étape annulée : rien.
  assert.deepStrictEqual(vainqueurEtape('Carlos Sastre (ESP)', 'Floyd Landis'), { coureurs: [{ nom: 'Carlos Sastre', pays: 'ESP' }] });
  assert.deepStrictEqual(vainqueurEtape('no winner', 'Joaquim Agostinho'), { coureurs: [{ nom: 'Joaquim Agostinho' }], retiree: true });
  assert.strictEqual(vainqueurEtape('Cancelled', 'X'), null);
  assert.deepStrictEqual(vainqueurEtape('Team Jumbo–Visma (NED)'), { equipe: 'Team Jumbo–Visma' });
  for (const vide of ['', '—', 'no winner', 'Cancelled', null, 'X (USA) puis du texte', 'Nom (texte libre)']) assert.strictEqual(vainqueurEtape(vide), null, String(vide));
  // Données réelles : étape annulée sans vainqueur, victoire retirée dite,
  // voisines et source présentes, date ISO.
  const p78 = editionPage(1978);
  assert.strictEqual(p78.precedente, 1977);
  assert.strictEqual(p78.suivante, 1979);
  assert.strictEqual(p78.source_etapes, 'https://en.wikipedia.org/wiki/1978_Tour_de_France');
  assert.ok(p78.stages.every((s) => /^\d{4}-\d{2}-\d{2}$/.test(s.date)), 'chaque étape transcrite de 1978 est datée');
  assert.strictEqual(p78.stages.find((s) => s.key === '12a').vainqueur, undefined);
  assert.deepStrictEqual(p78.stages.find((s) => s.key === '4').vainqueur, { equipe: 'TI–Raleigh–McGregor' });
  assert.strictEqual(editionPage(2004).stages.find((s) => s.key === '13').vainqueur.retiree, true);
  // Les sept reclassés que la première version barrait à tort.
  for (const [y, k, nom] of [[2006, '17', 'Carlos Sastre'], [2007, '13', 'Cadel Evans'], [2008, '4', 'Kim Kirchen'], [2008, '6', 'Alejandro Valverde'], [2008, '9', 'Vladimir Efimkin'], [2008, '10', 'Juan José Cobo'], [2009, '16', 'Sandy Casar']]) {
    assert.deepStrictEqual(editionPage(y).stages.find((s) => s.key === k).vainqueur.coureurs.map((c) => c.nom), [nom], `${y}/${k}`);
    assert.strictEqual(editionPage(y).stages.find((s) => s.key === k).vainqueur.retiree, undefined, `${y}/${k} n'est pas une victoire retirée`);
  }
  assert.deepStrictEqual(editionPage(1977).stages.find((s) => s.key === '18').vainqueur, { coureurs: [{ nom: 'Joaquim Agostinho' }], retiree: true });
  assert.deepStrictEqual(editionPage(2019).stages.find((s) => s.key === '2').vainqueur, { equipe: 'Team Jumbo–Visma' });
});

test('#917 page : l’édition avant la curation, écart toujours dans le tableau des étapes', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '../frontend/edition.html'), 'utf8');
  const ordre = ['id="edition-titre"', 'id="edition-map"', 'id="edition-palmares"', 'id="edition-stages"', 'id="stage-detail"', 'id="edition-qualite"', 'id="edition-comparaison"'].map((x) => html.indexOf(x));
  assert.ok(ordre.every((i) => i > 0), 'tous les blocs présents');
  assert.deepStrictEqual([...ordre].sort((a, b) => a - b), ordre, 'ordre de lecture');
  const tete = html.slice(html.indexOf('id="edition-stages"'), html.indexOf('</thead>', html.indexOf('id="edition-stages"')));
  assert.match(tete, /Vainqueur/);
  assert.match(tete, /Écart/, 'règle 12 : l’écart reste visible sans rien déplier');
  assert.match(html, /Ce n'est pas le\s+tracé de la route/);
});

test('titre d’une édition : surtitre et millésime, texte du h1 inchangé (issue #707)', () => {
  const h = E.titreHtml(1975);
  assert.strictEqual(h, '<span class="surtitre">Tour de France</span> <span class="millesime">1975</span>');
  // Texte lu : « Tour de France 1975 », l'espace entre les deux éléments compris.
  assert.strictEqual(h.replace(/<[^>]+>/g, ''), 'Tour de France 1975');
  assert.doesNotMatch(E.titreHtml('<b>'), /<b>/);
  const fs = require('node:fs');
  const path = require('node:path');
  const css = fs.readFileSync(path.join(__dirname, '../frontend/style.css'), 'utf8');
  // Le millésime domine : au moins 2,5 fois le h2 (1,3 rem) à toute largeur.
  const mill = /#edition-titre \.millesime \{[^}]*font-size: clamp\(([\d.]+)rem/.exec(css);
  const h2 = /\nh2 \{ font-size: ([\d.]+)rem/.exec(css);
  assert.ok(mill && h2 && Number(mill[1]) >= 2.5 * Number(h2[1]), `${mill && mill[1]} / ${h2 && h2[1]}`);
  assert.match(css, /#edition-titre \.millesime \{[^}]*tabular-nums/);
  // Surtitre : 4,5:1 au moins sur le fond de page.
  const jeton = (n) => new RegExp(`\\n  --${n}: (#[0-9a-f]{6});`).exec(css)[1];
  const lum = (x) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const [a, b] = [lum(jeton('texte2')), lum(jeton('fond'))].sort((x, y) => y - x);
  assert.match(css, /#edition-titre \.surtitre \{[^}]*color: var\(--texte2\)/);
  assert.ok((a + 0.05) / (b + 0.05) >= 4.5, `surtitre : ${((a + 0.05) / (b + 0.05)).toFixed(2)}`);
  // La page pose ce titre par titreHtml, et l'erreur garde un titre simple.
  const js = fs.readFileSync(path.join(__dirname, '../frontend/edition.js'), 'utf8');
  assert.match(js, /getElementById\('edition-titre'\)\.innerHTML = EFEdition\.titreHtml\(p\.year\)/);
  assert.match(js, /getElementById\('edition-titre'\)\.textContent = year \? `Tour de France \$\{year\}`/, 'erreur : titre en texte simple');
  assert.strictEqual(js.split("getElementById('edition-titre')").length - 1, 2, 'deux écritures du titre, pas plus');
});

test('lien vers une étape : saut direct, recalage une fois sauf défilement du visiteur (issue #966)', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const js = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'edition.js'), 'utf8');
  assert.match(js, /scrollIntoView\(\{ behavior: scroll === 'direct' \? 'auto' : 'smooth' \}\)/);
  assert.match(js, /showStage\(sel\.value, lien \? 'direct' : false\);\s+if \(lien\) suivreArrivee\(\);/);
  // Le recalage suit le chargement du récit, et ne se fait pas si le visiteur a bougé.
  assert.match(js, /afficherComparaison\(recits\.comparaison, recits\.comparaisonTexte\);\s+recaler\(\);/);
  assert.match(js, /if \(!etat\.bouge\) document\.getElementById\('stage-detail'\)\.scrollIntoView\(\);/);
  // Retour arrière ou rechargement : le navigateur rend sa position au visiteur.
  assert.strictEqual(E.arriveeParLien('navigate'), true);
  assert.strictEqual(E.arriveeParLien('back_forward'), false);
  assert.strictEqual(E.arriveeParLien('reload'), false);
  assert.match(js, /EFEdition\.arriveeParLien\(premierChargement && nav \? nav\.type : 'navigate'\)/);
  // Défilement sans molette ni touche : le titre a bougé, la page non.
  assert.strictEqual(E.aDefile({ hauteur: 9000, haut: 12 }, { hauteur: 9000, haut: -300 }), true);
  assert.strictEqual(E.aDefile({ hauteur: 9000, haut: 12 }, { hauteur: 10250, haut: 1262 }), false, 'bloc chargé au-dessus');
  assert.strictEqual(E.aDefile({ hauteur: 9000, haut: 12 }, { hauteur: 9000, haut: 13 }), false);
  assert.match(js, /for \(const ev of \['wheel', 'touchmove', 'keydown', 'pointerdown'\]\)/);
  const css = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'style.css'), 'utf8');
  assert.match(css, /#stage-detail \{ scroll-margin-top: 12px; \}/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'frontend', 'stage.js'), 'utf8'), /Itinéraire transcrit de l'étape, village par village/);
});
