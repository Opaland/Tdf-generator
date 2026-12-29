'use strict';
// Tracé routé sur la page d'édition (story 49.2, issue #957) : lecture des
// fichiers de tracés côté navigateur, morceaux dessinés, légende, profil du
// relief, GPX, route locale et publication statique.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const EF = require('../frontend/common.js');

global.EF = EF;
const EFTrace = require('../frontend/trace.js');
/** Les deux parties de la légende à la suite, comme la page les affiche. */
const legende = (t, s) => Object.values(EFTrace.legendeParties(t, s)).join(' ');
const EFEdition = require('../frontend/edition.js');
const T = require('../pipeline/traces');
const { editionPage } = require('../pipeline/editionPages');

const ligneDroite = (n) => Array.from({ length: n }, (_, i) => ({ lat: 45 + i * 0.01, lon: 2, ele: 100 + i * 20 }));

/** Tracé synthétique de quatre lieux : tronçons sûr, en voiture, douteux. */
function exemple() {
  const ligne = ligneDroite(31).map((p, i) => (i > 10 && i < 20 ? { ...p, ele: null } : p));
  const pts = [
    { i: 0, km: 0, lat: 45, lon: 2, etat: 0 },
    { i: 1, km: 11, lat: 45.1, lon: 2, etat: 0 },
    { i: 3, km: 22, lat: 45.2, lon: 2, etat: T.VOITURE | T.SAUTE },
    { i: 4, km: 25, lat: 45.3, lon: 2, etat: T.DOUTEUX },
  ];
  const t = T.construireTrace(pts, ligne, [0, 10, 20, 30]);
  const s = { key: '7a', depart: 'Départ <A>', arrivee: 'Arrivée & B', distance_km: 40, points: [
    { label: 'Départ <A>', km: 0, kind: 'ville', altitude_m: 100, placed: true, lat: 45, lon: 2 },
    { label: 'Bourg', km: 11, kind: 'ville', altitude_m: 310, altitude_doubtful: true, placed: true, lat: 45.1, lon: 2 },
    { label: 'Hameau', km: 15, kind: 'lieu-dit', altitude_m: null, placed: false },
    { label: 'Col du "Test"', km: 22, kind: 'col', altitude_m: 505, placed: true, lat: 45.2, lon: 2 },
    { label: 'Arrivée & B', km: 25, kind: 'ville', altitude_m: 700, placed: true, lat: 45.3, lon: 2 },
    { label: 'Après', km: 40, kind: 'ville', altitude_m: null, placed: false },
  ] };
  return { t, s };
}

test('EFTrace.ligne et EFTrace.entiers relisent ce que pipeline/traces.js écrit', () => {
  const pts = [{ lat: 44.92854, lon: 2.44331 }, { lat: 45.00111, lon: 2.55304 }, { lat: -33.9, lon: 151.2 }];
  assert.deepStrictEqual(EFTrace.ligne(T.encoderLigne(pts)), pts.map((p) => [p.lat, p.lon]));
  const v = [0, 300, 2802, -12, 5];
  assert.deepStrictEqual(EFTrace.entiers(T.encoderEntiers(v)), v);
  // Chaîne tronquée (copie abîmée) : pas de boucle sans fin.
  assert.ok(Array.isArray(EFTrace.ligne(T.encoderLigne(pts).slice(0, -1))));
  assert.ok(Array.isArray(EFTrace.entiers('\u007f')));
});

test('EFTrace.valide : refuse un tracé incomplet ou incohérent', () => {
  const { t } = exemple();
  assert.strictEqual(EFTrace.valide(t), true);
  assert.strictEqual(EFTrace.valide(null), false);
  assert.strictEqual(EFTrace.valide({ ...t, etats: '0' }), false);
  assert.strictEqual(EFTrace.valide({ ...t, rangs: [0, 1] }), false);
  assert.strictEqual(EFTrace.valide({ ...t, ligne: 12 }), false);
  assert.strictEqual(EFTrace.valide({ ...t, km: 'x' }), false);
});

test('EFTrace.altitudes : une plage sans mesure rend null, jamais 0 (règle 10)', () => {
  const { t } = exemple();
  const serie = EFTrace.altitudes(t, T.PAS_ALT_M);
  assert.ok(serie.some((p) => p.alt == null));
  assert.ok(serie.filter((p) => p.alt != null).every((p) => p.alt >= 100));
  assert.strictEqual(serie[0].km, 0);
  assert.strictEqual(serie[serie.length - 1].km, t.km);
});

test('EFTrace.morceaux : pointillé pour la voiture et le douteux, plein sinon ; la ligne reste continue', () => {
  const { t } = exemple();
  const { s } = exemple();
  const m = EFTrace.morceaux(t, s.points);
  assert.deepStrictEqual(m.map((x) => x.sur), [true, false]);
  assert.deepStrictEqual(m[0].points[m[0].points.length - 1], m[1].points[0]);
  // Un tronçon qui enjambe un village non placé reste plein…
  const t2 = { ...t, etats: `0${T.SAUTE}0` };
  assert.deepStrictEqual(EFTrace.morceaux(t2, s.points).map((x) => x.sur), [true]);
  // … mais pas s'il enjambe un col ou une côte : rien ne dit que la route y monte.
  for (const kind of ['col', 'côte']) {
    const pts = s.points.map((p, i) => (i === 2 ? { ...p, kind, label: 'Ballon' } : p));
    assert.deepStrictEqual(EFTrace.morceaux(t2, pts).map((x) => x.sur), [true, false, true]);
    assert.match(legende(t2, { ...s, points: pts }), /1 tronçon incertain sur 3 \(\d+ km ; 1 enjambe un col ou une côte non placé\)/);
  }
});

test('EFTrace.legendeParties : la légende dit ce que le tracé est, ses tronçons incertains et ses bouts manquants', () => {
  const { t, s } = exemple();
  const l = legende(t, s);
  assert.match(l, /routes d'aujourd'hui/);
  assert.match(l, /pas le tracé officiel/);
  assert.match(l, /OpenStreetMap/);
  assert.match(l, /2 tronçons incertains sur 3/);
  assert.match(l, /1 routé en voiture/);
  assert.match(l, /1 contredit le km imprimé/);
  assert.match(l, /1 lieu du profil n'a pas pu être placé, et rien ne dit que le tracé y passe : Hameau\./);
  assert.match(l, /Il s'arrête à Arrivée & B \(km 25 du profil\)/);
  // L'écart au km imprimé entre le premier et le dernier lieu reliés (25 km) est toujours dit.
  assert.match(l, /Tracé de 33,4 km sur les routes d'aujourd'hui ; hors premier tronçon \([^)]*\), 22,3 km pour 14 km imprimés \(\+59,[0-9] %\)/);
  assert.strictEqual(EFTrace.pourcent(-0.0204), '−2 %');
  // Légende repliée : l'écart et « pas le tracé officiel » restent hors du repli (règle 12).
  const { resume, limites } = EFTrace.legendeParties(t, s);
  assert.match(resume, /\(\+59,[0-9] %\)\. Ce n'est pas le tracé officiel de l'époque\. Il s'arrête à Arrivée & B/);
  assert.doesNotMatch(resume, /pointillé|rien ne dit que le tracé y passe/);
  assert.match(limites, /OpenStreetMap.*2 tronçons incertains.*rien ne dit que le tracé y passe/);
  assert.match(EFTrace.legendeParties({ ...t, circuit: true }, { ...s, circuit_km: 25 }).resume, /circuit final \(à partir du km 25\) n'est pas tracé/);
  // Tronçon pris au profil voiture de BRouter (état 8, chiffre hexadécimal) : dit, jamais en pointillé.
  const la = legende({ ...t, etats: '8c0' }, s);
  assert.match(la, /2 tronçons suivent la route des voitures, hors autoroute et voie express/);
  assert.match(la, /1 tronçon incertain sur 3/);
  assert.deepStrictEqual(EFTrace.morceaux({ ...t, etats: '8c0' }, s.points).map((x) => x.sur), [true, false, true]);
  // Long trajet sans lieu placé (dès 40 km) : dit ; ici les trois font ~11 km.
  assert.doesNotMatch(l, /plus long trajet/);
  assert.doesNotMatch(legende({ ...t, km: 80, lieux_km: [0, 20, 59.9, 80] }, s), /plus long trajet/);
  assert.match(legende({ ...t, km: 80, lieux_km: [0, 20, 60, 80] }, s), /placé fait 40 km/);
  assert.match(legende({ ...t, km: 80, lieux_km: [0, 11, 62.4, 80] }, s), /Le plus long trajet sans lieu placé fait 51 km/);
  // Circuit final : dit, et la fin manquante ne l'est pas deux fois.
  const lc = legende({ ...t, circuit: true }, { ...s, circuit_km: 25 });
  assert.match(lc, /circuit final \(à partir du km 25\) n'est pas tracé/);
  assert.doesNotMatch(lc, /Il s'arrête/);
  // Lieu non atteint par la route.
  assert.match(legende({ ...t, ecarts: { 2: 916 } }, s), /passe à 920 m de Col du "Test", sans l'atteindre/);
  // Départ non placé.
  const sd = { ...s, points: [{ label: 'Vrai départ', km: 0, placed: false }, ...s.points] };
  assert.match(legende({ ...t, lieux: t.lieux.map((i) => i + 1) }, sd), /Il commence à Départ <A>/);
  // Tracé sans rien à signaler : pas de phrase de trop.
  const net = legende({ ...t, etats: '000', lieux: [0, 1, 3, 5] }, s);
  assert.doesNotMatch(net, /pointillé|pas pu être placé|Il s'arrête/);
});

test('EFTrace.profilSvg : courbe coupée aux trous, altitudes imprimées en repère, libellés échappés', () => {
  const { t, s } = exemple();
  const svg = EFTrace.profilSvg(t, T.PAS_ALT_M, s.points, 900);
  assert.match(svg, /^<svg class="trace-profil" viewBox="0 0 900 260" role="img" aria-label="Relief le long du tracé/);
  // Deux suites d'altitudes (avant et après le tronçon en voiture).
  assert.strictEqual((svg.match(/class="trace-relief"/g) || []).length, 2);
  // Quatre altitudes imprimées, dont une peu lisible.
  assert.strictEqual((svg.match(/class="trace-imprime/g) || []).length, 4);
  assert.strictEqual((svg.match(/trace-imprime douteux/g) || []).length, 1);
  assert.match(svg, /Col du &quot;Test&quot;/);
  assert.doesNotMatch(svg, /<A>|"Test"/);
  // Un lieu non placé qui porte une altitude imprimée reste sur le profil,
  // posé d'après son km imprimé et marqué comme estimé (km 15 entre 11 et 22).
  assert.doesNotMatch(svg, /estime/);
  const pe = s.points.map((p, i) => (i === 2 ? { ...p, kind: 'col', label: 'Col caché', altitude_m: 420 } : p));
  const svge = EFTrace.profilSvg(t, T.PAS_ALT_M, pe, 900);
  assert.strictEqual((svge.match(/class="trace-imprime/g) || []).length, 5);
  assert.match(svge, /class="trace-imprime estime"[^>]*><title>Col caché — km 1[4-6][^<]*420 m imprimés ; lieu non placé/);
  assert.match(svge, />≈ Col caché</);
  // Largeur d'un téléphone : le viewBox suit, le texte reste à sa taille.
  assert.match(EFTrace.profilSvg(t, T.PAS_ALT_M, s.points, 335), /viewBox="0 0 335 220"/);
  // Aucune altitude : pas de profil inventé.
  const tv = { ...t, alt_trous: [[0, 1000]] };
  assert.match(EFTrace.profilSvg(tv, T.PAS_ALT_M, s.points), /Relief indisponible/);
});

test('dénivelé par étape et par édition : arrondi, relief incomplet dit, étapes sans tracé comptées à part', () => {
  const plat = (x) => x.replace(/[\u202f\u00a0]/g, ' ');
  const e = (d_plus, alt_trous) => ({ d_plus, ...(alt_trous ? { alt_trous } : {}) });
  assert.strictEqual(plat(EFTrace.dPlusTexte(e(3912))), '≈ 3 900');
  assert.strictEqual(plat(EFTrace.dPlusTexte(e(3912, [[1, 2]]))), 'plus de 3 900');
  assert.strictEqual(plat(EFTrace.dPlusTexte(e(2598, [[1, 2]]))), 'plus de 2 550'); // jamais plus que mesuré
  // Circuit final non tracé (Paris 2025), ou bout de l'étape sans route : le
  // dénivelé en oublie, « plus de ».
  const complet = { ...e(1070), km: 191, lieux: [0, 2, 3] };
  const points = [{}, {}, {}, {}];
  assert.strictEqual(plat(EFTrace.dPlusTexte(complet, { points })), '≈ 1 050');
  assert.strictEqual(plat(EFTrace.dPlusTexte({ ...complet, lieux: [1, 2, 3] }, { points })), 'plus de 1 050');
  assert.strictEqual(plat(EFTrace.dPlusTexte({ ...complet, lieux: [0, 2] }, { points })), 'plus de 1 050');
  assert.strictEqual(plat(EFTrace.dPlusTexte({ ...complet, circuit: true }, { points })), 'plus de 1 050');
  // Bologne 2024 : le profil s'arrête à l'entrée du circuit, aucun lieu n'est écarté.
  assert.strictEqual(plat(EFTrace.dPlusTexte(complet, { points, circuit_km: 191 })), 'plus de 1 050');
  // Une route plus courte que le km imprimé n'est pas un minimum.
  assert.strictEqual(plat(EFTrace.dPlusTexte(complet, { points, distance_km: 220 })), '≈ 1 050');
  const relief = { ...complet, alt: T.encoderEntiers([100, 200]), alt_trous: [], lieux_km: [0, 0.1, 0.2], ecarts: {} };
  assert.match(EFTrace.chiffresTexte(relief, T.PAS_ALT_M, { circuit_km: 191 }), /m de dénivelé positif sur la partie tracée seulement/);
  assert.match(plat(EFTrace.dPlusEdition([['1', complet, { points }], ['2', { ...complet, lieux: [0, 2] }, { points }]], 2)), /plus de 2 100 m/);
  for (const t of [null, undefined, e(null)]) assert.strictEqual(EFTrace.dPlusTexte(t), '—');
  assert.match(plat(EFTrace.dPlusEdition([['1', e(500)], ['2', e(4100)], ['3', e(1000)]], 3)), /environ 5 600 m sur les 3 étapes ; la plus montagneuse est l'étape 2 \(≈ 4 100 m\)/);
  assert.match(plat(EFTrace.dPlusEdition([['1', e(500)], ['2', null], ['3', e(900, [[0, 1]])]], 3)), /plus de 1 400 m sur 2 des 3 étapes, celles dont le relief est connu/);
  assert.doesNotMatch(EFTrace.dPlusEdition([['1', e(500)], ['2', e(900)]], 21), /montagneuse/);
  assert.strictEqual(EFTrace.dPlusEdition([['1', e(500)], ['2', null]], 2), '');
  // Autant de cellules que d'en-têtes : une colonne ôtée décalerait les autres.
  const lire = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'frontend', f), 'utf8');
  const entetes = /id="edition-stages">[\s\S]*?<\/thead>/.exec(lire('edition.html'))[0].match(/<th[ >]/g).length;
  const cellules = /#edition-stages tbody'\)[\s\S]*?<\/tr>`/.exec(lire('edition.js'))[0].match(/<td[$>]/g).length;
  assert.strictEqual(cellules, entetes);
});

test('EFTrace.chiffresTexte : dénivelé arrondi à 50 m, dit partiel quand un tronçon n\'a pas de relief', () => {
  const { t } = exemple();
  const c = EFTrace.chiffresTexte(t, T.PAS_ALT_M);
  assert.match(c, /point haut 700 m · point bas 100 m/);
  assert.match(c, /environ \d+ m de dénivelé positif \(relief incomplet : une partie du tracé est sans altitude\)/);
  assert.strictEqual(EFTrace.arrondi(2598), 2600);
  // Dénivelé inconnu (null) : pas de « 0 m ».
  assert.doesNotMatch(EFTrace.chiffresTexte({ ...t, d_plus: null }, T.PAS_ALT_M), /dénivelé/);
});

test('EFTrace.gpx : XML bien formé, trace et points de passage, avertissement et attribution', () => {
  const { t, s } = exemple();
  const g = EFTrace.gpx(1975, s, t, T.PAS_ALT_M);
  assert.match(g, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<gpx version="1.1"/);
  assert.match(g, /Tour de France 1975, étape 7a : Départ &lt;A&gt; – Arrivée &amp; B/);
  assert.match(g, /Ce n&apos;est pas le tracé officiel/);
  assert.match(g, /OpenStreetMap/);
  assert.match(g, /opendatacommons\.org\/licenses\/odbl/);
  assert.doesNotMatch(g, /<A>|& B/);
  const trkpts = g.match(/<trkpt [^>]*>.*?<\/trkpt>/g);
  assert.strictEqual(trkpts.length, EFTrace.ligne(t.ligne).length);
  // Altitude là où elle est connue seulement : aucun <ele>0</ele> inventé.
  assert.ok(trkpts.some((x) => /<ele>\d+<\/ele>/.test(x)));
  assert.ok(trkpts.some((x) => !/<ele>/.test(x)));
  assert.doesNotMatch(g, /<ele>0<\/ele>|<ele>NaN/);
  // Points de passage : les lieux placés reliés ; altitude imprimée sauf peu lisible.
  const wpts = g.match(/<wpt [^>]*>.*?<\/wpt>/g);
  assert.strictEqual(wpts.length, 4);
  assert.match(wpts[0], /<ele>100<\/ele>/);
  assert.doesNotMatch(wpts[1], /<ele>/);
  // Un lieu relié sans être « placé » (côte rattachée à son village) reste
  // un point de passage : il est sur le tracé.
  const sv = { ...s, points: s.points.map((p, i) => (i === 1 ? { ...p, placed: false, at_village: true } : p)) };
  assert.strictEqual(EFTrace.gpx(1975, sv, t, T.PAS_ALT_M).match(/<wpt /g).length, wpts.length);
  // Balises équilibrées.
  for (const b of ['gpx', 'metadata', 'trk', 'trkseg', 'name', 'desc']) {
    assert.strictEqual((g.match(new RegExp(`<${b}[ >]`, 'g')) || []).length, (g.match(new RegExp(`</${b}>`, 'g')) || []).length, b);
  }
  assert.strictEqual(EFTrace.nomFichier(1975, '7a'), 'tour-de-france-1975-etape-7a.gpx');
  assert.strictEqual(EFTrace.nomFichier('19/75', '../x'), 'tour-de-france-1975-etape-x.gpx');
});

test('EFEdition.legendeCarteEdition : dit combien d\'étapes sont tracées et combien restent en lignes droites', () => {
  assert.match(EFEdition.legendeCarteEdition(21, 0), /reliés en ligne droite.*pas le\s+tracé de la route/s);
  const tout = EFEdition.legendeCarteEdition(21, 21);
  assert.match(tout, /21 étapes tracées sur les routes d'aujourd'hui/);
  assert.match(tout, /pas le tracé officiel/);
  assert.doesNotMatch(tout, /lignes droites/);
  assert.match(EFEdition.legendeCarteEdition(21, 19), /2 autres étapes sont en lignes droites/);
  assert.match(EFEdition.legendeCarteEdition(2, 1), /Une étape tracée.*Une autre étape est en lignes droites/s);
});

test('tracés réels : chaque tracé servi se lit, se dessine et s\'exporte avec la page de son édition', () => {
  if (!fs.existsSync(T.DIR)) return;
  let n = 0;
  for (const f of fs.readdirSync(T.DIR)) {
    const annee = f.slice(0, 4);
    const tr = T.tracesEdition(annee);
    if (!tr) continue;
    const page = editionPage(annee);
    for (const [k, t] of Object.entries(tr.etapes)) {
      const s = page.stages.find((x) => x.key === k);
      const ou = `${annee}/${k}`;
      assert.ok(s, ou);
      assert.ok(EFTrace.valide(t), ou);
      // Chaque lieu relié existe dans la page, à son rang (une ville placée
      // au village éponyme est reliée sans être « placée » sur la page).
      for (const i of t.lieux) assert.ok(s.points[i] && (s.points[i].placed || s.points[i].at_village), `${ou} : lieu ${i}`);
      assert.match(EFTrace.gpx(annee, s, t, tr.pas_alt_m), /<trkseg>/, ou);
      const m = EFTrace.morceaux(t);
      assert.ok(m.length >= 1 && m.every((x) => x.points.length >= 2), ou);
      assert.match(EFTrace.profilSvg(t, tr.pas_alt_m, s.points), /^<(svg|p) /, ou);
      assert.ok(legende(t, s).length > 80, ou);
      n++;
    }
  }
  assert.ok(n > 0);
});

test('GET /api/traces/:annee et data/trace-<année>.json : même vue, 404 sans tracé', async () => {
  const express = require('express');
  const app = express();
  require('../backend/routes/itineraries')(app);
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const avec = fs.existsSync(T.DIR) ? fs.readdirSync(T.DIR).map((f) => f.slice(0, 4)).find((y) => T.tracesEdition(y)) : null;
    if (avec) {
      const r = await fetch(`${base}/api/traces/${avec}`);
      assert.strictEqual(r.status, 200);
      assert.deepStrictEqual(await r.json(), JSON.parse(JSON.stringify(T.tracesEdition(avec))));
    }
    for (const mauvais of ['1903', 'abcd', '19750', '..%2F1975']) {
      const r = await fetch(`${base}/api/traces/${mauvais}`);
      assert.strictEqual(r.status, 404, mauvais);
    }
  } finally {
    srv.close();
  }
});

test('page d\'édition : trace.js chargé avant edition.js, repères de légende et bouton GPX présents', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'edition.html'), 'utf8');
  assert.ok(html.indexOf('src="/trace.js"') > 0 && html.indexOf('src="/trace.js"') < html.indexOf('src="/edition.js"'));
  for (const id of ['edition-map-legende', 'stage-map-legende', 'stage-map-limites', 'stage-map-limites-bloc', 'stage-profile-titre', 'stage-profile-note', 'stage-gpx', 'stage-gpx-note']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  // Sans JavaScript ni tracé, la légende par défaut reste celle des lignes droites.
  assert.match(html, /Ce n'est pas le\s+tracé de la route/);
  assert.ok(EF.glossaire('trace'));
});

test('editionPage : `traces` vrai seulement pour une édition qui a un tracé à servir', () => {
  const { editionIndex } = require('../pipeline/editionPages');
  let avec = 0;
  for (const e of editionIndex()) {
    const attendu = !!T.tracesEdition(e.year);
    assert.strictEqual(editionPage(e.year).traces === true, attendu, String(e.year));
    if (attendu) avec++;
  }
  assert.ok(avec > 0);
  // La page ne demande le fichier que sur ce drapeau (pas de 404 en console).
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'frontend', 'edition.js'), 'utf8'), /reponse\.traces === true\s*\?\s*await EF\.api\(`\/api\/traces\//);
});

test('EFTrace : pas de fonction que seuls les tests appellent (legendeTexte)', () => {
  assert.strictEqual(EFTrace.legendeTexte, undefined);
});

test('GPX : un lieu non placé n’est nommé qu’une fois dans la description (#1166)', () => {
  const EFTrace = require('../frontend/trace.js');
  const points = [{ label: 'Aa', km: 0 }, { label: 'Bb', km: 5, placed: false }, { label: 'Cc', km: 10 }, { label: 'Zz', km: 20, placed: false }];
  const t = { etats: '1', rangs: [0, 1], lieux: [0, 2], lieux_km: [0, 10], km: 10 };
  const texte = EFTrace.reserves(t, { points });
  for (const nom of ['Bb', 'Zz']) assert.strictEqual(texte.split(nom).length - 1, 1, `${nom} : ${texte}`);
  assert.match(texte, /Autres lieux du profil non placés : Zz\./);
});
