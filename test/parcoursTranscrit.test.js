'use strict';
// Parcours transcrit suivi par la génération (issue #984, story 44.27).
const os = require('os');
const fs = require('fs');
const path = require('path');
const { test, after } = require('node:test');
const assert = require('node:assert');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-transcrit-'));
process.env.ETAPEFORGE_DATA_DIR = dir;
process.env.ETAPEFORGE_OFFLINE = '1';
// Base fermée avant : Windows ne supprime pas un fichier ouvert (EPERM).
after(() => {
  require('../backend/db').closeDb();
  require('../pipeline/fsPortable').removeSync(dir);
});

const { getDb } = require('../backend/db');
const { stageDate } = require('../pipeline/recits');
const T = require('../pipeline/traces');
const { complet, parcoursTranscrit, etapesARetracer, ROUTEUR } = require('../pipeline/parcoursTranscrit');
const { aReprendre } = require('../scripts/reprendre-mal-placees');

const db = getDb();
const lieu = (label, km, lat, kind = 'ville', extra = {}) => ({ label, km, kind, lat, lon: 6, ...extra });
const etape = () => ({ towns: [
  lieu('Départ', 0, 45), lieu('Village', 10, 45.1),
  { label: 'Col perdu', km: 15, kind: 'col' },
  lieu('Col du Test', 20, 45.2, 'col', { note: '1415 m imprimés ; 1re catégorie' }),
  lieu('Côte du Bout', 25, 45.25, 'côte'), lieu('Arrivée', 30, 45.3),
] });
function tracer(e, etats = []) {
  const pts = T.pointsATracer(e).map((p, i) => ({ ...p, etat: etats[i] || (p.saute ? T.SAUTE : 0) }));
  const ligne = [];
  const rangs = pts.map((p, i) => {
    if (i) ligne.push({ lat: (pts[i - 1].lat + p.lat) / 2, lon: 6.02, ele: 500 });
    ligne.push({ lat: p.lat, lon: p.lon, ele: 500 });
    return ligne.length - 1;
  });
  return T.construireTrace(pts, ligne, rangs, { circuit: T.circuitCoupe(e) });
}
const lireDe = (e, trace) => (an) => (an === 1952 ? { etapes: { 9: trace }, stages: { 9: e } } : null);

function creer({ custom = 0, vias = 0, depart = {}, router = 'brouter' } = {}) {
  const ed = db.prepare("INSERT INTO editions (year, name, is_custom, source) VALUES (1952, 'Tour de France 1952', ?, '{}')").run(custom).lastInsertRowid;
  // Neuf étapes, pour que l'étape 9 soit la neuvième de son édition.
  const ins = db.prepare("INSERT INTO stages (edition_id, stage_order, name, date, state, source) VALUES (?, 9, 'Étape 9 : Départ → Arrivée', ?, 'done', '{}')");
  const id = ins.run(ed, stageDate(1952, '9')).lastInsertRowid;
  const w = db.prepare('INSERT INTO waypoints (stage_id, idx, label, kind, lat, lon, geocode, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  w.run(id, 0, 'Départ', 'start', depart.lat ?? 45, 6, depart.geocode ?? null, depart.source ?? 'wikipedia');
  for (let i = 0; i < vias; i++) w.run(id, i + 1, `Via ${i}`, 'via', 45.1, 6, null, 'wikipedia');
  w.run(id, vias + 1, 'Arrivée', 'finish', 45.3, 6, null, 'wikipedia');
  db.prepare("INSERT INTO tracks (stage_id, geojson, distance_m, router) VALUES (?, '{}', 1000, ?)").run(id, router);
  return id;
}
const points = (id) => db.prepare('SELECT * FROM waypoints WHERE stage_id = ? ORDER BY idx').all(id);
const suivre = (id, lire) => parcoursTranscrit(db, id, points(id), lire);

test('le tracé remplace le routage : lieux, cols nommés, tronçons incertains', () => {
  const e = etape();
  const r = suivre(creer(), lireDe(e, tracer(e, [0, 0, T.SAUTE | T.DOUTEUX, T.VOITURE, 0])));
  assert.strictEqual(r.router, ROUTEUR);
  assert.deepStrictEqual(r.waypointsOnTrack.map((w) => [w.label, w.kind, w.altitude_hint_m]), [
    ['Départ', 'start', null], ['Village', 'via', null], ['Col du Test', 'col', 1415], ['Côte du Bout', 'col', null], ['Arrivée', 'finish', null]]);
  assert.deepStrictEqual([r.points[0].lat, r.points.at(-1).lat], [45, 45.3]);
  assert.ok(Math.abs(r.waypointsOnTrack.at(-1).alongM - r.distanceM) < 1 && r.distanceM > 33000, `${r.distanceM}`);
  assert.deepStrictEqual(r.legs.map((l) => l.router), ['brouter', 'brouter', 'osrm', 'brouter']);
  assert.deepStrictEqual(r.approxSegments.map((s) => s.reason), [
    'Village → Col du Test : longueur loin du km imprimé, Col perdu non placé sur la carte',
    'Col du Test → Côte du Bout : routé en voiture, faute de route pour le vélo']);
});

test('routage ordinaire : étape curée, modifiée, à soi, sans tracé, ou tracé auquel il manque un bout', () => {
  const e = etape();
  const lire = lireDe(e, tracer(e));
  assert.ok(suivre(creer(), lire), 'témoin');
  assert.strictEqual(suivre(creer({ vias: 1 }), lire), null, 'points de passage curés');
  assert.strictEqual(suivre(creer({ depart: { lat: 46 } }), lire), null, 'départ posé à la main, ailleurs');
  assert.ok(suivre(creer({ depart: { lat: 46, geocode: '{"source":"stage_towns"}' } }), lire), 'départ réel hors de la ville-étape (1951/5)');
  assert.strictEqual(suivre(creer({ depart: { geocode: '{"source":"nominatim"}', source: 'éditeur' } }), lire), null, 'point retapé dans l’éditeur');
  assert.ok(suivre(creer({ depart: { lat: 46, geocode: '{"source":"nominatim"}' } }), lire), 'homonyme du géocodeur : le tracé a raison');
  assert.strictEqual(suivre(creer({ custom: 1 }), lire), null, 'édition personnelle');
  assert.strictEqual(suivre(creer(), () => null), null, 'édition sans tracé');
  const sansFin = etape();
  delete sansFin.towns[5].lat;
  assert.strictEqual(suivre(creer(), lireDe(sansFin, tracer(sansFin))), null, 'arrivée non placée');
  // Circuit : le tracé arrêté au km 10 sur 29 ne tient pas l'étape (#1166).
  const court = { ...etape(), circuit_km: 29 };
  for (const i of [3, 4]) delete court.towns[i].lat;
  assert.strictEqual(complet({ trace: tracer(court), etape: court }), false, 'moins de la moitié avant le circuit');
  const circuit = { ...etape(), circuit_km: 26 };
  const r = suivre(creer(), lireDe(circuit, tracer(circuit)));
  assert.deepStrictEqual(r.circuitNonTrace, { depuisKm: 26, km: 4 }, 'circuit final non tracé : suivi, et dit');
  const { items } = require('../pipeline/checks').runChecks({ stage: { official_distance_km: 30 }, ...r, climbs: [], samples: [], transcrit: true });
  assert.match(items.find((i) => i.id === 'circuit').detail, /km 26 du profil\) : il manque 4 km/);
  assert.ok(!items.some((i) => i.id.startsWith('via-gap')), 'pas d’avis « points espacés »');
  // Entrée du circuit non placée, loin du dernier lieu relié (#1166).
  const coupe = { ...etape(), circuit_km: 29 };
  const loin = suivre(creer(), lireDe(coupe, tracer(coupe)));
  assert.deepStrictEqual(loin.circuitNonTrace, { depuisKm: 29, km: 5, arret: { lieu: 'Côte du Bout', km: 25 } });
  const avis = require('../pipeline/checks').runChecks({ stage: { official_distance_km: 30 }, ...loin, climbs: [], samples: [], transcrit: true }).items;
  assert.match(avis.find((i) => i.id === 'circuit').detail, /s'arrête à Côte du Bout \(km 25 du profil\), avant l'entrée du circuit final \(km 29\) : il manque 5 km/);
});

test('reprise : une étape routée de bout en bout y passe, une étape déjà retracée non', () => {
  db.prepare('DELETE FROM stages').run();
  const e = etape();
  const lire = lireDe(e, tracer(e));
  const a = creer();
  creer({ router: ROUTEUR });
  creer({ vias: 1 });
  assert.deepStrictEqual(etapesARetracer(db, lire).map((s) => s.id), [a]);
});

test('generateStage : un tracé du dépôt donne la fiche, sans un appel au routeur', async () => {
  // La première étape tracée du dépôt : celle dont on parle peut changer.
  const [an, k] = [1951, 1952, 1975].flatMap((y) => Object.keys(T.tracesEdition(y)?.etapes || {}).filter((x) => /^\d+$/.test(x)).map((x) => [y, x]))[0];
  const { trace, st } = { trace: T.tracesEdition(an).etapes[k], st: require('../pipeline/data/stage_itineraries.json').editions[an].stages[k] };
  const ed = db.prepare("INSERT INTO editions (year, name, source) VALUES (?, 'Tour', '{}')").run(an).lastInsertRowid;
  const id = db.prepare("INSERT INTO stages (edition_id, stage_order, name, date, state, source) VALUES (?, ?, 'Étape', ?, 'draft', '{}')").run(ed, Number(k), stageDate(an, k)).lastInsertRowid;
  const w = db.prepare('INSERT INTO waypoints (stage_id, idx, label, kind, lat, lon) VALUES (?, ?, ?, ?, ?, ?)');
  const [d, f] = [st.towns[trace.lieux[0]], st.towns[trace.lieux.at(-1)]];
  w.run(id, 0, d.label, 'start', d.lat, d.lon);
  w.run(id, 1, f.label, 'finish', f.lat, f.lon);
  const http = require('../pipeline/http');
  const vrai = global.fetch;
  const hotes = new Set();
  global.fetch = async (url) => {
    const u = new URL(String(url));
    hotes.add(u.hostname);
    if (u.hostname !== 'data.geopf.fr' || !u.searchParams.get('lon')) return new Response('{}', { status: 404 });
    return Response.json({ elevations: u.searchParams.get('lon').split('|').map(() => ({ z: 100 })) });
  };
  http.setOffline(false);
  try {
    const fiche = await require('../pipeline/generate').generateStage(id);
    assert.strictEqual(fiche.track.router, ROUTEUR);
    assert.ok(Math.abs(fiche.stage.generated_distance_km / trace.km - 1) < 0.03, `${fiche.stage.generated_distance_km} km pour ${trace.km}`);
    assert.strictEqual(fiche.track.surfaces, null, 'revêtement non connu : section masquée');
    assert.deepStrictEqual([...hotes].filter((h) => /brouter|osrm/.test(h)), []);
  } finally {
    http.setOffline(true);
    global.fetch = vrai;
  }
  assert.deepStrictEqual(aReprendre(db), [], 'déjà retracée : rien à reprendre');
  db.prepare('UPDATE tracks SET router = ? WHERE stage_id = ?').run('brouter', id);
  assert.deepStrictEqual(aReprendre(db).map((s) => [s.id, s.motif]), [[id, 'tracé village par village disponible']]);
});
