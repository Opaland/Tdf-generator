'use strict';
// Tracés routés des étapes transcrites (Epic 49, issue #957) : encodage,
// simplification, localisation des lieux, découpage sur refus du routeur,
// empreinte. Aucun appel réseau : les routeurs sont injectés.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const T = require('../pipeline/traces');
const { routerEtape, tracerEtape, ecrireEdition, cacheDisque } = require('../scripts/tracer-itineraires');
const { buildItinerary } = require('../pipeline/placeSearch');
const { measuredTowns, isSuspectLeg } = require('../scripts/check-itineraries');
const { haversine } = require('../pipeline/geo');

const DOC = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'pipeline', 'data', 'stage_itineraries.json'), 'utf8'));

test('encoderEntiers / decoderEntiers : aller-retour, négatifs et grands écarts compris', () => {
  const v = [0, 1, -1, 1500, 1499, 2802, -12, 0, 0, 100000, -100000];
  assert.deepStrictEqual(T.decoderEntiers(T.encoderEntiers(v)), v);
  assert.deepStrictEqual(T.decoderEntiers(''), []);
  assert.throws(() => T.encoderEntiers([1.5]), /entier/);
});

test('encoderEntiers : caractères ASCII sûrs dans du JSON, sans échappement', () => {
  const s = T.encoderEntiers([0, 5, -300, 8848, 12, -4000]);
  assert.match(s, /^[?-~]+$/);
  assert.ok(!s.includes('"'));
});

test('encoderLigne / decoderLigne : aller-retour au 1e-5 degré, exemple de référence de l\'algorithme', () => {
  // Exemple de la documentation de l'algorithme des polylignes encodées.
  const ref = [{ lat: 38.5, lon: -120.2 }, { lat: 40.7, lon: -120.95 }, { lat: 43.252, lon: -126.453 }];
  assert.strictEqual(T.encoderLigne(ref), '_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  const pts = [{ lat: 44.92854, lon: 2.44331 }, { lat: 45.00111, lon: 2.55304 }, { lat: -33.9, lon: 151.2 }, { lat: 0, lon: 0 }];
  assert.deepStrictEqual(T.decoderLigne(T.encoderLigne(pts)), pts);
});

test('simplifier : l\'écart à la ligne d\'origine ne dépasse jamais la tolérance, les lieux sont gardés', () => {
  // Route en lacets : sinusoïde de 300 m d'amplitude sur 20 km.
  const ligne = [];
  for (let i = 0; i <= 2000; i++) ligne.push({ lat: 45 + i * 0.0001, lon: 6 + 0.004 * Math.sin(i / 40) });
  const gardes = T.simplifier(ligne, 12, [777, 1234]);
  assert.ok(gardes.length < ligne.length / 3, `${gardes.length} points gardés`);
  assert.ok(gardes.includes(0) && gardes.includes(2000) && gardes.includes(777) && gardes.includes(1234));
  let pire = 0;
  for (let k = 0; k + 1 < gardes.length; k++) {
    for (let i = gardes[k] + 1; i < gardes[k + 1]; i++) pire = Math.max(pire, T.distSegmentM(ligne[i], ligne[gardes[k]], ligne[gardes[k + 1]]));
  }
  assert.ok(pire <= 12, `écart maximal ${pire} m`);
  // Une tolérance nulle garde tout ce qui n'est pas aligné.
  assert.ok(T.simplifier(ligne, 0).length > 1900);
});

test('simplifier : ligne droite réduite à ses deux bouts, lignes de 0 à 2 points intactes', () => {
  const droite = Array.from({ length: 50 }, (_, i) => ({ lat: 45, lon: 2 + i * 0.001 }));
  assert.deepStrictEqual(T.simplifier(droite), [0, 49]);
  assert.deepStrictEqual(T.simplifier([]), []);
  assert.deepStrictEqual(T.simplifier(droite.slice(0, 2)), [0, 1]);
});

test('localiserVias : chaque lieu à son premier passage, même si la route repasse au même endroit', () => {
  // Aller A → B puis retour par la même route jusqu'à C, voisin de A.
  const aller = Array.from({ length: 101 }, (_, i) => ({ lat: 45, lon: 2 + i * 0.001 }));
  const retour = Array.from({ length: 100 }, (_, i) => ({ lat: 45, lon: 2.1 - (i + 1) * 0.001 }));
  const ligne = [...aller, ...retour];
  // Lieu intermédiaire au quart de l'aller : la route y repasse au retour.
  const vias = [ligne[0], { lat: 45.00003, lon: 2.025 }, ligne[100], { lat: 45.00003, lon: 2.05 }, ligne[200]];
  assert.deepStrictEqual(T.localiserVias(ligne, vias), [0, 25, 100, 150, 200]);
});

test('localiserVias : deux lieux seulement → les deux bouts', () => {
  const ligne = [{ lat: 45, lon: 2 }, { lat: 45, lon: 2.01 }, { lat: 45, lon: 2.02 }];
  assert.deepStrictEqual(T.localiserVias(ligne, [ligne[0], ligne[2]]), [0, 2]);
});

test('serieAltitudes : pas fixe, bouts compris, une altitude absente reste absente (règle 10)', () => {
  // 1 km plein est, de 100 à 200 m, par points de ≈ 100 m.
  const dLon = 0.001275; // ≈ 100 m à 45° de latitude
  const ligne = Array.from({ length: 11 }, (_, i) => ({ lat: 45, lon: 2 + i * dLon, ele: 100 + i * 10 }));
  const { alt, trous } = T.serieAltitudes(ligne, 200);
  const total = T.cumuls(ligne)[10];
  assert.strictEqual(alt.length, Math.ceil(total / 200) + 1);
  assert.strictEqual(alt[0], 100);
  assert.strictEqual(alt[alt.length - 1], 200);
  assert.deepStrictEqual(trous, []);
  for (let k = 1; k < alt.length - 1; k++) assert.ok(Math.abs(alt[k] - alt[k - 1] - 20) <= 1, `${alt}`);

  // Tronçon sans altitude au milieu (voiture) : un trou, pas un zéro.
  const troue = ligne.map((p, i) => (i >= 4 && i <= 6 ? { ...p, ele: null } : p));
  const r = T.serieAltitudes(troue, 100);
  assert.ok(r.trous.length === 1, JSON.stringify(r.trous));
  const [a, b] = r.trous[0];
  assert.ok(a >= 3 && b <= 7 && b > a);
  for (let k = a; k <= b; k++) assert.notStrictEqual(r.alt[k], 0, 'un trou ne vaut jamais 0 m');
  assert.ok(r.alt.every(Number.isInteger));
});

test('denivelePositif : le bruit sous le seuil ne s\'additionne pas, un trou ne crée pas de montée', () => {
  assert.strictEqual(T.denivelePositif([100, 104, 100, 104, 100, 104]), 0);
  assert.strictEqual(T.denivelePositif([100, 150, 120, 220]), 150);
  // Sorti du domaine réaliste (règle 10) : profil négatif.
  assert.strictEqual(T.denivelePositif([-300, -250, -280, -180]), 150);
  // Trou entre 100 et 900 : la marche n'est pas une montée de 800 m.
  assert.strictEqual(T.denivelePositif([100, 100, 100, 900, 950], [[1, 2]]), 50);
});

test('pointsATracer : les mêmes lieux que le contrôle de distance, sur toutes les étapes réelles', () => {
  let n = 0;
  for (const [annee, ed] of Object.entries(DOC.editions)) {
    for (const [k, st] of Object.entries(ed.stages)) {
      const attendu = buildItinerary(measuredTowns(st)).points.map((p) => [p.label, p.km, p.lat, p.lon]);
      const obtenu = T.pointsATracer(st).map((p) => [p.label, p.km, p.lat, p.lon]);
      assert.deepStrictEqual(obtenu, attendu, `${annee}/${k}`);
      for (const p of T.pointsATracer(st)) assert.strictEqual(st.towns[p.i].label, p.label);
      n++;
    }
  }
  assert.ok(n > 1500);
});

test('pointsATracer : un lieu non placé marque le tronçon suivant, le circuit final est exclu', () => {
  const st = { circuit_km: 100, towns: [
    { label: 'A', km: 0, kind: 'ville', lat: 45, lon: 2 },
    { label: 'B', km: 10, kind: 'ville' },
    { label: 'Côte de C', km: 20, kind: 'côte', lat: 45.1, lon: 2.1, geocodeAs: 'C' },
    { label: 'D', km: 30, kind: 'ville', lat: 45.2, lon: 2.2 },
    { label: 'E', km: 100, kind: 'ville', lat: 45.3, lon: 2.3 },
    { label: 'F', km: 110, kind: 'ville', lat: 45.4, lon: 2.4 },
  ] };
  const pts = T.pointsATracer(st);
  assert.deepStrictEqual(pts.map((p) => [p.label, p.i, p.saute]), [['A', 0, false], ['D', 3, true], ['E', 4, false]]);
  assert.strictEqual(T.circuitCoupe(st), true);
  assert.strictEqual(T.circuitCoupe({ ...st, circuit_km: 110 }), false);
  assert.strictEqual(T.circuitCoupe({ towns: st.towns }), false);
});

test('empreinte : change avec un lieu déplacé, ajouté ou un autre profil ; pas avec un libellé', () => {
  const pts = [{ lat: 45, lon: 2, label: 'A' }, { lat: 45.1, lon: 2.1, label: 'B' }];
  const e = T.empreinte(pts);
  assert.match(e, /^[0-9a-f]{16}$/);
  assert.strictEqual(T.empreinte([{ ...pts[0], label: 'Autre' }, pts[1]]), e);
  assert.notStrictEqual(T.empreinte([{ ...pts[0], lat: 45.0001 }, pts[1]]), e);
  assert.notStrictEqual(T.empreinte([...pts, { lat: 45.2, lon: 2.2 }]), e);
  assert.notStrictEqual(T.empreinte(pts, 'shortest'), e);
  // Sous la précision du routage (1e-5 degré) : même demande, même empreinte.
  assert.strictEqual(T.empreinte([{ ...pts[0], lat: 45.000001 }, pts[1]]), e);
});

// --- Routage avec routeurs injectés ----------------------------------------

/** Faux BRouter : ligne droite échantillonnée entre les lieux, altitude =
 * 100 × latitude ; refuse tout tronçon dont un bout est dans `interdits`. */
function fauxRouteurs(interdits = [], { designe = true } = {}) {
  const appels = { brouter: [], osrm: [] };
  const droite = (a, b, ele) => Array.from({ length: 11 }, (_, i) => {
    const lat = a.lat + ((b.lat - a.lat) * i) / 10;
    return { lat, lon: a.lon + ((b.lon - a.lon) * i) / 10, ...(ele ? { ele: Math.round(lat * 100) } : {}) };
  });
  return {
    appels,
    async brouter(pts) {
      appels.brouter.push(pts.map((p) => p.label).join('>'));
      for (let k = 1; k < pts.length; k++) {
        if (interdits.includes(pts[k].label)) {
          throw Object.assign(new Error('BRouter refuse : target island detected'), { refus: true, section: designe ? k : undefined });
        }
      }
      const ligne = [];
      for (let k = 1; k < pts.length; k++) ligne.push(...droite(pts[k - 1], pts[k], true).slice(k === 1 ? 0 : 1));
      return { ligne };
    },
    async osrm(a, b) {
      appels.osrm.push(`${a.label}>${b.label}`);
      return { ligne: droite(a, b, false) };
    },
  };
}

const LIEUX = ['A', 'B', 'C', 'D', 'E'].map((label, i) => ({ label, km: i * 10, lat: 45 + i * 0.09, lon: 2, i }));

test('routerEtape : une seule requête quand BRouter accepte, un rang par lieu', async () => {
  const r = fauxRouteurs();
  const out = await routerEtape(LIEUX, r);
  assert.deepStrictEqual(r.appels.brouter, ['A>B>C>D>E']);
  assert.deepStrictEqual(out.rangs, [0, 10, 20, 30, 40]);
  assert.deepStrictEqual(out.voitures, []);
  assert.strictEqual(out.ligne.length, 41);
  for (let k = 0; k < LIEUX.length; k++) assert.ok(haversine(out.ligne[out.rangs[k]], LIEUX[k]) < 1);
});

for (const designe of [true, false]) {
  test(`routerEtape : un refus découpe jusqu'au tronçon fautif, routé en voiture (tronçon ${designe ? 'désigné' : 'non désigné'})`, async () => {
    const r = fauxRouteurs(['D'], { designe });
    const out = await routerEtape(LIEUX, r);
    assert.deepStrictEqual(r.appels.osrm, ['C>D']);
    assert.deepStrictEqual(out.voitures, [3]);
    assert.deepStrictEqual(out.rangs, [0, 10, 20, 30, 40]);
    assert.strictEqual(out.ligne.length, 41);
    // Le tronçon en voiture n'a pas d'altitude ; les autres en ont.
    assert.ok(out.ligne.slice(21, 30).every((p) => p.ele == null));
    assert.ok(out.ligne.slice(0, 20).every((p) => Number.isFinite(p.ele)));
    // La ligne est continue : pas de saut à la jointure des morceaux.
    for (let i = 1; i < out.ligne.length; i++) assert.ok(haversine(out.ligne[i - 1], out.ligne[i]) < 1100);
  });
}

test('routerEtape : une panne n\'est pas un refus — rien n\'est routé en voiture', async () => {
  const r = fauxRouteurs();
  r.brouter = async () => { throw new Error('Délai dépassé (120000 ms) sur brouter.de'); };
  await assert.rejects(routerEtape(LIEUX, r), /Délai dépassé/);
  assert.deepStrictEqual(r.appels.osrm, []);
});

test('tracerEtape : tracé complet, états des tronçons, empreinte et cache', async () => {
  const st = { towns: [
    { label: 'A', km: 0, kind: 'ville', lat: 45, lon: 2 },
    { label: 'B', km: 10, kind: 'ville', lat: 45.09, lon: 2 },
    { label: 'X', km: 15, kind: 'ville' },
    { label: 'C', km: 20, kind: 'ville', lat: 45.18, lon: 2 },
    { label: 'D', km: 30, kind: 'ville', lat: 45.27, lon: 2 },
    // 10 km à vol d'oiseau pour 2 km au profil : douteux.
    { label: 'E', km: 32, kind: 'ville', lat: 45.36, lon: 2 },
  ] };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ef-traces-'));
  const cache = cacheDisque(dir);
  const r = fauxRouteurs(['D']);
  const t = await tracerEtape(st, r, { isSuspectLeg, cache });
  assert.strictEqual(t.e, T.empreinte(T.pointsATracer(st)));
  assert.deepStrictEqual(t.lieux, [0, 1, 3, 4, 5]);
  assert.strictEqual(t.etats, `0${T.SAUTE}${T.VOITURE}${T.DOUTEUX}`);
  assert.ok(Math.abs(t.km - 40) < 0.5, `${t.km} km`);
  assert.strictEqual(t.lieux_km.length, 5);
  assert.strictEqual(t.lieux_km[0], 0);
  assert.ok(Math.abs(t.lieux_km[4] - t.km) < 0.06);
  // Ligne droite : simplifiée aux seuls lieux, chacun à son rang.
  const ligne = T.decoderLigne(t.ligne);
  assert.deepStrictEqual(t.rangs, [0, 1, 2, 3, 4]);
  t.rangs.forEach((rg, k) => assert.ok(haversine(ligne[rg], T.pointsATracer(st)[k]) < 2));
  // Altitudes : une série au pas publié, un trou sur le tronçon en voiture.
  const alt = T.decoderEntiers(t.alt);
  // Le km publié est arrondi à 100 m : un pas d'écart au plus.
  assert.ok(Math.abs(alt.length - (Math.ceil((t.km * 1000) / T.PAS_ALT_M) + 1)) <= 1);
  assert.strictEqual(t.alt_trous.length, 1);
  assert.ok(t.d_plus > 0 && t.d_plus < 40);
  assert.strictEqual(t.circuit, undefined);

  // Seconde passe : la route vient du cache, aucun appel.
  const r2 = fauxRouteurs();
  r2.brouter = async () => { throw new Error('ne doit pas être appelé'); };
  const t2 = await tracerEtape(st, r2, { isSuspectLeg, cache });
  assert.deepStrictEqual(t2, t);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('tracerEtape : moins de deux lieux placés → null ; circuit final signalé', async () => {
  const r = fauxRouteurs();
  assert.strictEqual(await tracerEtape({ towns: [{ label: 'A', km: 0, kind: 'ville', lat: 45, lon: 2 }, { label: 'B', km: 5, kind: 'ville' }] }, r, { isSuspectLeg }), null);
  const t = await tracerEtape({ circuit_km: 10, towns: [
    { label: 'A', km: 0, kind: 'ville', lat: 45, lon: 2 },
    { label: 'B', km: 10, kind: 'ville', lat: 45.09, lon: 2 },
    { label: 'C', km: 16, kind: 'ville', lat: 45.1, lon: 2.05 },
  ] }, r, { isSuspectLeg });
  assert.strictEqual(t.circuit, true);
  assert.deepStrictEqual(t.lieux, [0, 1]);
});

// --- Lecture : un tracé périmé n'est jamais servi ---------------------------

test('tracesEdition : sert les étapes à jour, écarte celles dont la transcription a changé', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ef-traces-'));
  const etape = (dLat) => ({ towns: [
    { label: 'A', km: 0, kind: 'ville', lat: 45 + dLat, lon: 2 },
    { label: 'B', km: 10, kind: 'ville', lat: 45.09, lon: 2 },
  ] });
  const editions = { 1999: { stages: { 1: etape(0), 2: etape(0.01), '3a': etape(0.02) } } };
  const r = fauxRouteurs();
  const etapes = {};
  for (const k of ['1', '2']) etapes[k] = await tracerEtape(editions[1999].stages[k], r, { isSuspectLeg });
  ecrireEdition(dir, '1999', etapes, ['1', '2', '3a']);
  // Fichier relisible, une étape par ligne.
  const brut = fs.readFileSync(path.join(dir, '1999.json'), 'utf8');
  assert.strictEqual(JSON.parse(brut).annee, 1999);
  assert.strictEqual(brut.split('\n').filter((l) => /^ {2}"\d/.test(l)).length, 2);

  const servi = T.tracesEdition(1999, { editions, dir });
  assert.deepStrictEqual(Object.keys(servi.etapes), ['1', '2']);
  assert.strictEqual(servi.profil, T.PROFIL);
  assert.strictEqual(servi.pas_alt_m, T.PAS_ALT_M);
  assert.strictEqual(servi.tolerance_m, T.TOLERANCE_M);

  // La transcription de l'étape 2 change : son tracé n'est plus servi.
  const modifie = { 1999: { stages: { ...editions[1999].stages, 2: etape(0.011) } } };
  assert.deepStrictEqual(Object.keys(T.tracesEdition(1999, { editions: modifie, dir }).etapes), ['1']);
  assert.deepStrictEqual(T.etatTraces({ editions: modifie, dir }), [{ annee: 1999, tracables: 3, a_jour: 1, perimees: ['2'], absentes: ['3a'] }]);

  // Édition sans fichier, année inconnue ou malformée : null.
  assert.strictEqual(T.tracesEdition(1998, { editions: { 1998: editions[1999] }, dir }), null);
  assert.strictEqual(T.tracesEdition(2000, { editions, dir }), null);
  assert.strictEqual(T.tracesEdition('../1999', { editions, dir }), null);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('fichiers de tracés du dépôt : format lisible, rangs cohérents, aucun lieu hors de l\'étape', () => {
  if (!fs.existsSync(T.DIR)) return;
  for (const f of fs.readdirSync(T.DIR)) {
    assert.match(f, /^\d{4}\.json$/, `fichier inattendu : ${f}`);
    const annee = f.slice(0, 4);
    const doc = JSON.parse(fs.readFileSync(path.join(T.DIR, f), 'utf8'));
    assert.strictEqual(doc.annee, Number(annee));
    assert.ok(DOC.editions[annee], `${annee} : édition non transcrite`);
    for (const [k, t] of Object.entries(doc.etapes)) {
      const ou = `${annee}/${k}`;
      assert.ok(DOC.editions[annee].stages[k], `${ou} : étape inconnue`);
      const ligne = T.decoderLigne(t.ligne);
      assert.ok(ligne.length >= 2, ou);
      assert.strictEqual(t.rangs.length, t.lieux.length, ou);
      assert.strictEqual(t.lieux_km.length, t.lieux.length, ou);
      assert.strictEqual(t.etats.length, t.lieux.length - 1, ou);
      assert.match(t.etats, /^[0-7]+$/, ou);
      assert.strictEqual(t.rangs[0], 0, ou);
      assert.strictEqual(t.rangs[t.rangs.length - 1], ligne.length - 1, ou);
      for (let i = 1; i < t.rangs.length; i++) assert.ok(t.rangs[i] >= t.rangs[i - 1] && t.lieux_km[i] >= t.lieux_km[i - 1], ou);
      const alt = T.decoderEntiers(t.alt);
      assert.ok(Math.abs(alt.length - (Math.ceil((t.km * 1000) / doc.pas_alt_m) + 1)) <= 1, ou);
      // Altitudes plausibles (toit du Tour : 2 802 m ; polders sous la mer).
      assert.ok(alt.every((a) => a > -50 && a < 3000), `${ou} : altitude hors bornes`);
    }
  }
});
