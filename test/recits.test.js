'use strict';
// Récits d'étapes rédigés par Claude (story 41.4) : faits assemblés par le
// code, vérification des nombres et des noms, seconde demande, refus, stockage
// et route en lecture seule. Le client Claude est un double injecté : aucun
// appel réseau, aucun mock de fetch global (CLAUDE.md règle 6).

const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-recits-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const recits = require('../pipeline/recits');
const { main, parseArgs, estimate, CALIBRATION } = require('../scripts/generate-recits');

const { fauxClient: fakeClient } = require('./helpers/fauxClaude');
const reply = (text, extra = {}) => ({
  model: 'claude-opus-5-5',
  stop_reason: 'end_turn',
  content: [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'text', text }],
  usage: { input_tokens: 1000, output_tokens: 300 },
  ...extra,
});

const GOOD_14 = "Le 14 juillet 1978, le contre-la-montre part de Besse-et-Saint-Anastaise.\n\n"
  + 'Après Murol et La Garandie, il monte au Puy de Dôme, à 1 415 m, col de 1re catégorie, au bout de 52,5 km. '
  + 'Joop Zoetemelk remporte l\'étape.';

test('stageFacts : faits structurés de 1978/14, sans les notes de curation', () => {
  const f = recits.stageFacts(1978, '14');
  assert.strictEqual(f.depart, 'Besse-et-Saint-Anastaise');
  assert.strictEqual(f.arrivee, 'Puy de Dôme');
  assert.strictEqual(f.date_texte, '14 juillet 1978');
  assert.strictEqual(f.contre_la_montre, true);
  assert.strictEqual(f.distance_profil_km, 52.5);
  const pdd = f.points[f.points.length - 1];
  assert.deepStrictEqual([pdd.altitude_m, pdd.categorie], [1415, '1re catégorie']);
  assert.ok(!JSON.stringify(f).includes('règle'), 'aucune note de curation dans les faits');
  assert.strictEqual(recits.stageFacts(1978, '99'), null);
});

test('stageFacts : une altitude imprimée « peu lisible » n\'est pas donnée comme un fait', () => {
  const f = recits.stageFacts(1978, '13');
  const sb = f.points.find((p) => p.nom === 'Super-Besse');
  assert.ok(sb, 'Super-Besse dans les faits');
  assert.strictEqual(sb.altitude_m, undefined);
});

test('curatedKeys : ordre des étapes (1a, 1b, 2 … 12a, 12b …), pas celui des clés JS', () => {
  const keys = recits.curatedKeys(1978);
  assert.deepStrictEqual(keys.slice(0, 3), ['1a', '1b', '2']);
  assert.ok(keys.indexOf('12a') > keys.indexOf('11') && keys.indexOf('12b') < keys.indexOf('13'));
});

test('numbersIn : espaces des milliers et virgule décimale du français', () => {
  assert.deepStrictEqual(recits.numbersIn('1 415 m, 1\u202f473 m, 135,5 km, en 1978'), [1415, 1473, 135.5, 1978]);
});

test('verifyNarrative : un texte fidèle aux faits passe', () => {
  const v = recits.verifyNarrative(GOOD_14, recits.stageFacts(1978, '14'));
  assert.deepStrictEqual(v, { ok: true, nombres: [], noms: [] });
});

test('verifyNarrative : un nombre, un nom inventés, et les chiffres de l\'URL source sont refusés', () => {
  const f = recits.stageFacts(1978, '14');
  const v = recits.verifyNarrative(`${GOOD_14} Bernard Hinault y gagne sur 53 km ; le Dico date de 1977.`, f);
  assert.strictEqual(v.ok, false);
  assert.deepStrictEqual(v.nombres.sort(), ['1977', '53 (km)']);
  assert.ok(v.noms.includes('Bernard') && v.noms.includes('Hinault') && v.noms.includes('Dico'), v.noms.join());
});

test('verifyNarrative : un nombre doit être un fait de même nature (relecture adverse)', () => {
  const f3 = recits.stageFacts(1978, '3');
  const f14 = recits.stageFacts(1978, '14');
  // 7 est le km d'un point de 1978/3 (et le mois de sa date ISO) : sans
  // unité, seuls l'année, le jour (2) et le numéro d'étape (3) passent.
  assert.deepStrictEqual(recits.verifyNarrative('7 échappés, 5 sprints.', f3).nombres, ['7', '5']);
  assert.ok(recits.verifyNarrative('Étape 3, le 2 juillet 1978.', f3).ok);
  // Un km n'autorise pas une altitude, et inversement.
  assert.deepStrictEqual(recits.verifyNarrative('Au km 1 415, à 52,5 m.', f14).nombres, ['1 415 (km)', '52,5 (alt)']);
  assert.ok(recits.verifyNarrative('Au km 52,5, à 1 415 mètres, col de 1re catégorie.', f14).ok);
  assert.deepStrictEqual(recits.verifyNarrative('Une pente de 7 %.', f14).nombres, ['7 (pct)']);
  // Nombres en lettres : refusés, la consigne les interdit.
  assert.deepStrictEqual(recits.verifyNarrative('douze kilomètres de plaine', f14).nombres, ['douze']);
});

test('verifyNarrative : pas de faux refus sur les mots qui ouvrent un récit', () => {
  const f = recits.stageFacts(1978, '14');
  const v = recits.verifyNarrative("Départ de Besse-et-Saint-Anastaise. Arrivée au Puy de Dôme. Au-delà de Murol, là-haut. Lorsque le peloton passe. Distance : 52,5 kilomètres.", f);
  assert.deepStrictEqual(v, { ok: true, nombres: [], noms: [] });
});

test('stageFacts : un km mesuré à l\'échelle ou mal lu n\'est pas un fait (règle 4)', () => {
  const f = recits.stageFacts(1978, '2');
  const berchem = f.points.find((p) => p.nom === 'Berchem');
  assert.ok(berchem && berchem.km === undefined, 'Berchem : aucun km imprimé, km omis');
  const enclus = f.points.find((p) => p.nom === "Mont de l'Enclus");
  assert.ok(enclus && enclus.km === undefined, 'km peu lisible : omis');
  assert.ok(!('date' in f), 'pas de date ISO, dont les chiffres autoriseraient des nombres');
});

test('writeNarrative : un texte fautif est redemandé une fois, avec les écarts et la réponse entière', async () => {
  const facts = recits.stageFacts(1978, '14');
  const client = fakeClient([reply(`${GOOD_14} Il fait 53 km.`), reply(GOOD_14)]);
  const r = await recits.writeNarrative(client, facts);
  assert.strictEqual(r.attempts, 2);
  assert.strictEqual(r.text, GOOD_14);
  assert.deepStrictEqual(r.usage, { input_tokens: 2000, output_tokens: 600 });
  assert.strictEqual(r.cost_usd, (2000 * 4 + 600 * 20) / 1e6);
  const first = client.calls[0];
  assert.strictEqual(first.model, 'claude-opus-5-5');
  assert.strictEqual(first.fallbacks, 'default');
  assert.deepStrictEqual(first.betas, ['server-side-fallback-2026-07-01']);
  assert.strictEqual(first.thinking, undefined, 'pas de réglage de réflexion interdit sur Opus 5.5');
  const second = client.calls[1].messages;
  assert.strictEqual(second.length, 3);
  assert.strictEqual(second[1].role, 'assistant');
  assert.strictEqual(second[1].content[0].type, 'thinking', 'blocs de réflexion renvoyés tels quels');
  assert.match(second[2].content, /53/);
});

test('writeNarrative : deux textes fautifs → UNVERIFIED, rien n\'est rendu', async () => {
  const facts = recits.stageFacts(1978, '14');
  const client = fakeClient([reply('Bernard Hinault gagne.'), reply('Bernard Hinault gagne encore.')]);
  await assert.rejects(recits.writeNarrative(client, facts), (e) => e.code === 'UNVERIFIED' && e.usage.input_tokens === 2000);
});

test('writeNarrative : un refus du modèle → REFUSAL, sans seconde demande', async () => {
  const client = fakeClient([reply('', { stop_reason: 'refusal', stop_details: { category: 'cyber' } })]);
  await assert.rejects(recits.writeNarrative(client, recits.stageFacts(1978, '14')), (e) => e.code === 'REFUSAL');
  assert.strictEqual(client.calls.length, 1);
});

test('writeNarrative : un texte tronqué (max_tokens) n\'est jamais accepté tel quel', async () => {
  const client = fakeClient([reply(GOOD_14, { stop_reason: 'max_tokens' }), reply(GOOD_14)]);
  const r = await recits.writeNarrative(client, recits.stageFacts(1978, '14'));
  assert.strictEqual(r.attempts, 2);
});

test('script : --dry-run n\'appelle rien et n\'écrit rien ; sous les tests, aucun vrai client', async () => {
  const file = path.join(os.tmpdir(), `recits-dry-${process.pid}.json`);
  const logs = [];
  const r = await main(['1978/14', '--dry-run'], { file, log: (l) => logs.push(l) });
  assert.strictEqual(r.done, 1);
  assert.ok(!fs.existsSync(file));
  // Sans double injecté, le script demande un vrai client : la passerelle
  // le refuse sous node --test, clé présente ou non (harnais, #689).
  await assert.rejects(main(['1978/14'], { file, log: () => {} }), (e) => e.code === 'HARNAIS');
});

test('script : récit vérifié stocké avec son empreinte ; écarté sinon ; --limit respecté ; à jour ignoré', async () => {
  const file = path.join(os.tmpdir(), `recits-gen-${process.pid}.json`);
  try {
    const client = fakeClient([reply(GOOD_14), reply('Bernard Hinault.'), reply('Bernard Hinault.')]);
    const r = await main(['1978/14', '1978/13', '1978/12a', '--limit', '2'], { file, client, log: () => {} });
    assert.strictEqual(r.done, 2);
    assert.strictEqual(client.calls.length, 3, '12a non traitée : limite atteinte');
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepStrictEqual(Object.keys(doc.narratives['1978']), ['14'], '13 écartée, jamais stockée');
    const n = doc.narratives['1978']['14'];
    assert.strictEqual(n.facts_hash, recits.factsHash(recits.stageFacts(1978, '14')));
    assert.deepStrictEqual(recits.currentNarrative(1978, '14', doc), { text: GOOD_14, model: n.model, generated_at: n.generated_at });
    // Relance : faits inchangés → aucun appel.
    const again = fakeClient([]);
    await main(['1978/14'], { file, client: again, log: () => {} });
    assert.strictEqual(again.calls.length, 0);
    // Faits changés depuis la rédaction → plus affiché.
    doc.narratives['1978']['14'].facts_hash = 'ancien';
    assert.strictEqual(recits.currentNarrative(1978, '14', doc), null);
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('fichier des récits du dépôt : tout récit affiché passe la vérification contre ses faits actuels', () => {
  const doc = recits.readNarratives();
  let verifies = 0;
  for (const [year, stages] of Object.entries(doc.narratives)) {
    for (const [key, n] of Object.entries(stages)) {
      const facts = recits.factsDuRecit(year, key, n.facts_hash);
      if (!facts) continue; // périmé : non affiché
      verifies++;
      const v = recits.verifyNarrative(n.text, facts);
      assert.ok(v.ok, `${year}/${key} : ${[...v.nombres, ...v.noms].join(', ')}`);
    }
  }
  // Sans ce compte, un changement des faits ferait passer le test à vide.
  assert.ok(verifies > 1000, `${verifies} récits vérifiés seulement`);
});

test('fiche d\'étape : le récit est inséré en texte seul, jamais par innerHTML', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'stage.js'), 'utf8');
  const body = src.slice(src.indexOf('async function loadRecit'), src.indexOf('async function loadSimilarStages'));
  assert.ok(body.includes('textContent'));
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(body));
});

let appServer;
let base;
before(async () => {
  const { app } = require('../backend/server');
  await new Promise((r) => (appServer = app.listen(0, '127.0.0.1', r)));
  base = `http://127.0.0.1:${appServer.address().port}`;
});
after(() => {
  appServer?.close();
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

test('GET /api/stages/:id/recit : identifiant invalide → 400 ; étape sans récit → narrative null', async () => {
  const { getDb } = require('../backend/db');
  const db = getDb();
  const ed = db.prepare("INSERT INTO editions (year, name, category, source) VALUES (1978, 'Tour 1978', 'hommes', '{}')").run().lastInsertRowid;
  const ids = [[1, '1a'], [1, '1b'], [2, '2']].map(([o, k], i) => db.prepare("INSERT INTO stages (edition_id, stage_order, name, date, source) VALUES (?, ?, ?, ?, '{}')").run(ed, o, `É${i}`, recits.stageDate(1978, k)).lastInsertRowid);
  assert.strictEqual((await fetch(`${base}/api/stages/abc/recit`)).status, 400);
  const custom = db.prepare("INSERT INTO stages (name) VALUES ('perso')").run().lastInsertRowid;
  const res = await fetch(`${base}/api/stages/${custom}/recit`);
  assert.strictEqual(res.status, 200);
  assert.deepStrictEqual(await res.json(), { narrative: null });
  const { stageKey } = require('../backend/routes/recits');
  assert.deepStrictEqual(stageKey(db, ids[1]), { year: 1978, key: '1b' });
  assert.deepStrictEqual(stageKey(db, ids[2]), { year: 1978, key: '2' });
  assert.strictEqual(stageKey(db, custom), null);
});

test('stageKey : seulement l\'étape historique importée, à la date des faits (relecture adverse)', () => {
  const { getDb } = require('../backend/db');
  const db = getDb();
  const { stageKey } = require('../backend/routes/recits');
  const mk = (source) => db.prepare("INSERT INTO editions (year, name, category, source) VALUES (1978, 'T', 'hommes', ?)").run(source).lastInsertRowid;
  const add = (ed, order, date, source = '{}') => db.prepare('INSERT INTO stages (edition_id, stage_order, name, date, source) VALUES (?, ?, ?, ?, ?)').run(ed, order, 'É', date, source).lastInsertRowid;
  const imported = mk('{"liste_etapes":"wikipedia"}');
  const s1 = add(imported, 1, recits.stageDate(1978, '1a'));
  add(imported, 1, recits.stageDate(1978, '1b'));
  const s2 = add(imported, 2, recits.stageDate(1978, '2'));
  assert.deepStrictEqual(stageKey(db, s1), { year: 1978, key: '1a' });
  assert.deepStrictEqual(stageKey(db, s2), { year: 1978, key: '2' });
  // Étape créée à la main avec le numéro d'une vraie étape (#1166) : ni
  // récit pour elle, ni demi-étape pour l'autre.
  const perso = add(imported, 2, recits.stageDate(1978, '2'), null);
  assert.deepStrictEqual(stageKey(db, s2), { year: 1978, key: '2' });
  assert.strictEqual(stageKey(db, perso), null);
  db.prepare('DELETE FROM stages WHERE id = ?').run(perso);
  // Réordonnée : la date n'est plus celle de l'étape à cette place.
  db.prepare('UPDATE stages SET stage_order = 9 WHERE id = ?').run(s2);
  db.prepare('UPDATE stages SET stage_order = 2 WHERE id = ?').run(s1);
  assert.strictEqual(stageKey(db, s1), null);
  // Édition créée à la main, numérotée 1978 : jamais de récit historique.
  const manual = mk(null);
  assert.strictEqual(stageKey(db, add(manual, 2, recits.stageDate(1978, '2'))), null);
});

// Story 41.6 : même règle « km imprimé » que la page par édition — un km
// illisible ou porté par une graduation n'entre pas dans les faits.
test('faits : km imprimé illisible ou de graduation omis', () => {
  const ep = require('../pipeline/editionPages');
  const raw = ep.readEditions()['1965'].stages['20'].towns;
  const facts = recits.stageFacts(1965, '20');
  assert.strictEqual(facts.points.length, raw.length);
  raw.forEach((t, i) => {
    if (/km imprimé illisible|km de la graduation/.test(t.note || '')) assert.strictEqual(facts.points[i].km, undefined, t.label);
  });
  assert.ok(raw.some((t) => /km imprimé illisible/.test(t.note || '')));
});

// Issue #672 : repérage et régénération des récits périmés.
test('narrativeState / staleNarratives : absent, à jour, périmé, étape plus curée (#672)', () => {
  const facts14 = recits.stageFacts(1978, '14');
  const doc = { narratives: { 1978: {
    14: { text: 'x', facts_hash: recits.factsHash(facts14) },
    13: { text: 'x', facts_hash: 'ancien' },
    99: { text: 'x', facts_hash: 'ancien' },
  } } };
  assert.strictEqual(recits.narrativeState(1978, '14', doc), 'a_jour');
  assert.strictEqual(recits.narrativeState(1978, '13', doc), 'perime');
  assert.strictEqual(recits.narrativeState(1978, '12a', doc), 'absent');
  assert.strictEqual(recits.narrativeState(1978, '99', doc), 'non_curee');
  assert.deepStrictEqual(recits.staleNarratives(doc), [['1978', '13']], 'seuls les périmés régénérables');
});

test('script : --perimes ne rédige que les récits périmés ; le bilan sépare périmés, absents, à jour (#672)', async () => {
  const file = path.join(os.tmpdir(), `recits-perimes-${process.pid}.json`);
  try {
    const facts14 = recits.stageFacts(1978, '14');
    fs.writeFileSync(file, JSON.stringify({ narratives: { 1978: {
      14: { text: GOOD_14, facts_hash: 'ancien' },
      13: { text: 'x', facts_hash: recits.factsHash(recits.stageFacts(1978, '13')) },
    } } }));
    // Essai à blanc sur toute l'année : bilan par état.
    const logs = [];
    await main(['1978', '--dry-run', '--limit', '50'], { file, log: (l) => logs.push(l) });
    const total = recits.curatedKeys(1978).length;
    const attendu = `Bilan avant lancement : 1 périmé(s), ${total - 2} absent(s), 1 à jour.`;
    assert.ok(logs.includes(attendu), logs.slice(-2).join(' | '));
    // --perimes sans cible : même bilan, sur les années du fichier (relecture adverse).
    const logs2 = [];
    await main(['--perimes', '--dry-run'], { file, log: (l) => logs2.push(l) });
    assert.ok(logs2.includes(attendu), logs2.slice(-2).join(' | '));
    assert.throws(() => parseArgs(['--perimes', '--force']), /incompatibles/);
    // --perimes sans cible : seul 1978/14 est rédigé.
    const client = fakeClient([reply(GOOD_14)]);
    const r = await main(['--perimes'], { file, client, log: () => {} });
    assert.strictEqual(r.done, 1);
    assert.strictEqual(client.calls.length, 1);
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.strictEqual(doc.narratives['1978']['14'].facts_hash, recits.factsHash(facts14));
    // --perimes avec une cible : les absents de la cible ne sont pas rédigés.
    const none = fakeClient([]);
    assert.strictEqual((await main(['1978', '--perimes'], { file, client: none, log: () => {} })).done, 0);
    assert.strictEqual(none.calls.length, 0);
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('fichier des récits du dépôt : nombre de récits périmés rapporté (#672)', (t) => {
  const stale = recits.staleNarratives();
  t.diagnostic(`récits périmés : ${stale.length}${stale.length ? ` (${stale.map((s) => s.join('/')).join(', ')})` : ''}`);
  assert.ok(Array.isArray(stale));
});

// Issue #673 : estimation calibrée sur l'échantillon mesuré (1978), rendue
// en fourchette ; motifs de rejet journalisés.
test('estimation : chaque constante de calibration correspond aux récits mesurés du dépôt (#673)', () => {
  // Mesures recalculées sur le fichier : une constante qui s'en écarte (ou
  // l'ancienne hypothèse de 4 caractères par jeton, 500 jetons de sortie,
  // une seule demande) fait échouer le test (relecture adverse).
  const doc = recits.readNarratives();
  const C = CALIBRATION;
  // Chaque récit est mesuré avec la demande qui l'a produit : avant le
  // vainqueur (#688), faits sans lui et consigne de 1 155 caractères.
  const caracteres = (facts) => (facts.vainqueur ? recits.SYSTEM.length : 1155) + JSON.stringify(facts, null, 1).length;
  const unique = []; const seconde = []; let demandes = 0; let sortie = 0; let n = 0; let reel = 0; let attendu = 0;
  for (const [key, s] of Object.entries(doc.narratives['1978'] || {})) {
    const facts = recits.factsDuRecit(1978, key, s.facts_hash);
    // Les récits rédigés par lot (moitié prix) ne servent pas à calibrer
    // l'estimation au tarif plein.
    if (!facts || !s.usage || !(s.cost_usd > 0) || s.lot) continue;
    n++; demandes += s.attempts; sortie += s.usage.output_tokens;
    if (s.attempts === 1) unique.push(caracteres(facts) / s.usage.input_tokens);
    else seconde.push(s.usage.input_tokens / (caracteres(facts) / C.caracteresParJeton) - 1);
    const e = estimate(facts, s.model);
    assert.ok(e.bas <= e.attendu && e.attendu <= e.haut, key);
    reel += s.cost_usd; attendu += e.attendu;
  }
  const moy = (xs) => xs.reduce((x, y) => x + y, 0) / xs.length;
  assert.ok(n >= 5 && unique.length >= 2 && seconde.length >= 2, `échantillon trop petit (${n})`);
  const proche = (mesure, constante, tol, nom) => assert.ok(Math.abs(mesure - constante) / constante <= tol, `${nom} : mesuré ${mesure.toFixed(3)}, constante ${constante}`);
  proche(moy(unique), C.caracteresParJeton, 0.1, 'caractères par jeton');
  proche(sortie / demandes, C.sortieParDemande, 0.1, 'sortie par demande');
  proche(moy(seconde), C.entreeSeconde, 0.15, 'entrée de la seconde demande');
  assert.ok(Math.abs((demandes - n) / n - C.tauxSeconde) <= 0.1, `taux de seconde demande : mesuré ${((demandes - n) / n).toFixed(2)}`);
  proche(attendu, reel, 0.15, 'dépense attendue de l’échantillon');
});

test('estimation : modèle sans tarif → total « ? », jamais 0 $ (#673)', async () => {
  const avant = process.env.ETAPEFORGE_RECITS_MODEL;
  process.env.ETAPEFORGE_RECITS_MODEL = 'modele-sans-tarif';
  try {
    const logs = [];
    await main(['1978/14', '--dry-run'], { file: path.join(os.tmpdir(), `recits-inconnu-${process.pid}.json`), log: (l) => logs.push(l) });
    assert.match(logs[logs.length - 1], /^Estimation : \? \$ \(modèle modele-sans-tarif absent/);
  } finally {
    if (avant === undefined) delete process.env.ETAPEFORGE_RECITS_MODEL; else process.env.ETAPEFORGE_RECITS_MODEL = avant;
  }
});

test('script : motifs de rejet journalisés, récit retenu ou écarté (#673)', async () => {
  const file = path.join(os.tmpdir(), `recits-rejets-${process.pid}.json`);
  try {
    const logs = [];
    const client = fakeClient([reply(`${GOOD_14} Bernard Hinault.`), reply(GOOD_14), reply('Paul Wellens bat Bernard Hinault.'), reply('Paul Wellens bat Eddy Merckx.')]);
    await main(['1978/14', '1978/13'], { file, client, log: (l) => logs.push(l) });
    assert.ok(logs.some((l) => /^1978\/14 : récit vérifié .*rejets : \[Bernard, Hinault\]/.test(l)), logs.join(' | '));
    assert.ok(logs.some((l) => /^1978\/13 : écarté .*rejets : \[Bernard, Hinault\] puis \[Eddy, Merckx\]/.test(l)), logs.join(' | '));
  } finally {
    fs.rmSync(file, { force: true });
  }
});

// Issue #675 : le premier jour du mois s'écrit « 1er », dans les faits comme
// dans le récit, et la vérification l'accepte (le 1 est un fait de date).
test('stageFacts : « 1er juillet » pour un premier du mois, accepté par la vérification (#675)', () => {
  const f = recits.stageFacts(1978, '2');
  assert.strictEqual(f.date_texte, '1er juillet 1978');
  assert.strictEqual(recits.stageFacts(1978, '14').date_texte, '14 juillet 1978', 'autres jours inchangés');
  const v = recits.verifyNarrative(`Le 1er juillet 1978, l'étape part de ${f.depart}.`, f);
  assert.deepStrictEqual(v.nombres, []);
  assert.ok(v.ok, JSON.stringify(v));
});

// Issue #674 : --batch passe par l'API Message Batches (passerelle), avec la
// même vérification ; coût à moitié prix ; aucune attente réelle (attente
// injectée, aucun mock de global — règle 6).
test('script : --batch rédige par lot, vérifie, renvoie le rejet dans un second lot, stocke à moitié prix (#674)', async () => {
  const { fauxClientLot } = require('./helpers/fauxClaude');
  const claude = require('../pipeline/claude');
  const file = path.join(os.tmpdir(), `recits-lot-${process.pid}.json`);
  try {
    const client = fauxClientLot([
      { r0: reply(`${GOOD_14} Bernard Hinault.`), r1: reply('Eddy Merckx.') },
      { r0: reply(GOOD_14), r1: reply('Eddy Merckx.') },
    ]);
    const logs = [];
    const r = await main(['1978/14', '1978/13', '--batch'], { file, client, log: (l) => logs.push(l), attendre: async () => {} });
    assert.strictEqual(r.done, 2);
    assert.strictEqual(client.lots.length, 2);
    assert.ok(!('fallbacks' in client.lots[0][0].params), 'pas de fallbacks dans un lot');
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    const n = doc.narratives['1978']['14'];
    assert.strictEqual(n.text, GOOD_14);
    assert.strictEqual(n.lot, true);
    assert.strictEqual(n.attempts, 2);
    assert.strictEqual(n.cost_usd, Math.round(recits.costUsd(n.model, n.usage) * claude.REMISE_LOT * 1e5) / 1e5);
    assert.ok(!doc.narratives['1978']['13'], 'rejeté deux fois : jamais stocké');
    assert.ok(logs.some((l) => /^1978\/13 : écarté — UNVERIFIED/.test(l)), logs.join(' | '));
    // La dépense des rejetés compte dans le total (relecture adverse).
    const n13 = 2 * Math.round(recits.costUsd(n.model, { input_tokens: 1000, output_tokens: 300 }) * claude.REMISE_LOT * 1e5) / 1e5;
    assert.strictEqual(r.spent.toFixed(5), (n.cost_usd + n13).toFixed(5));
    // Essai à blanc : estimation au tarif des lots, moitié de l'appel direct.
    const est = async (extra) => {
      const l = [];
      await main(['1978/9', '--dry-run', ...extra], { file: `${file}.vide`, log: (x) => l.push(x) });
      return Number(l[l.length - 1].match(/≈ ([\d.]+) \$/)[1]);
    };
    const direct = await est([]);
    assert.ok(Math.abs((await est(['--batch'])) - direct / 2) <= 0.011, 'moitié prix');
  } finally {
    fs.rmSync(file, { force: true });
  }
});

// Issue #712 : récits d'une édition pour edition.html.
test('GET /api/recits/:year : année invalide → 400 ; récits à jour seulement', async () => {
  assert.strictEqual((await fetch(`${base}/api/recits/abcd`)).status, 400);
  assert.strictEqual((await fetch(`${base}/api/recits/19788`)).status, 400);
  const res = await fetch(`${base}/api/recits/1978`);
  assert.strictEqual(res.status, 200);
  const { recits: r } = await res.json();
  for (const [k, n] of Object.entries(r)) assert.deepStrictEqual(n, recits.currentNarrative(1978, k));
  // Récit de l'édition (#677) : null sans récit à jour.
  assert.deepStrictEqual((await (await fetch(`${base}/api/recits/1903`)).json()), { recits: {}, edition: null, comparaison: null, comparaison_texte: null });
});

// Story 41.9s : faux rejets relevés dans les journaux du lot complet.
test('verifyNarrative : un mot courant à majuscule n\'est pas un nom propre, un nom inventé reste refusé (41.9s)', () => {
  const f = recits.stageFacts(1978, '14');
  for (const mot of ['Vient', 'Peu', 'Viennent', 'Commence', 'Passé', 'Parti', 'Juste', "L'itinéraire", 'Suivent', 'Classée', "L'approche", 'Celui-ci', 'Jusque-là']) {
    assert.deepStrictEqual(recits.verifyNarrative(`${mot} la route.`, f).noms, [], mot);
  }
  assert.ok(recits.verifyNarrative('Puis la route monte. Aucun col ne suit.', f).ok);
  for (const faux of ['La course traverse Aucun puis monte.', 'Les coureurs passent à Aucun.', 'Aucun, puis la route.']) {
    assert.deepStrictEqual(recits.verifyNarrative(faux, f).noms, ['Aucun'], faux);
  }
  assert.deepStrictEqual(recits.verifyNarrative('Vient Merckx, puis les Pyrénées.', f).noms, ['Merckx', 'Pyrénées']);
  assert.deepStrictEqual(recits.verifyNarrative('Viennent deux côtes.', f).nombres, ['deux']);
});

test('verifyNarrative : un nom en « œ » ou « æ » présent dans les faits est reconnu (41.9s)', () => {
  const facts = { edition: 1978, points: [{ nom: 'Crèvecœur-le-Grand' }, { nom: 'Rœulx' }, { nom: 'Læken' }] };
  for (const t of ['Crèvecœur-le-Grand', 'Rœulx', 'Roeulx', 'Læken']) {
    assert.deepStrictEqual(recits.verifyNarrative(t, facts).noms, [], t);
  }
  assert.deepStrictEqual(recits.verifyNarrative('Jœuf', facts).noms, ['Jœuf']);
});

test('verifyNarrative : « Wikipédia » seulement si les faits portent sa distance (41.9s)', () => {
  assert.ok(recits.verifyNarrative('Selon Wikipédia.', { edition: 1978, distance_wikipedia_km: 200, points: [] }).ok);
  assert.deepStrictEqual(recits.verifyNarrative('Selon Wikipédia.', { edition: 1978, points: [] }).noms, ['Wikipédia']);
});

test('stageFacts : une étape de moins de deux points n\'a pas de faits (41.9s)', () => {
  assert.strictEqual(recits.stageFacts(1986, '0'), null);
  assert.strictEqual(recits.stageFacts(2026, '21'), null);
  assert.ok(recits.stageFacts(1952, '23'), 'deux points suffisent');
});

test('stageFacts : un profil qui ne couvre qu\'une partie de l\'étape n\'a pas de faits (revue du 26/12)', () => {
  for (const [y, k] of [[1982, '1'], [2007, '20'], [1962, '2b'], [1964, '3b'], [1963, '2b']]) {
    assert.strictEqual(recits.stageFacts(y, k), null, `${y}/${k}`);
  }
  // Circuits dont l'arrivée a été ajoutée après le 1er passage (#1142) :
  // arrivée et distance justes, donc des faits.
  for (const [y, k, km] of [[2025, '21', 132.3], [1983, '22', 195], [1985, '2', 242], [2026, '2', 168.5]]) {
    assert.strictEqual(recits.stageFacts(y, k).distance_profil_km, km, `${y}/${k}`);
  }
  // Profil plus long que Wikipédia : fidèle à sa source, gardé.
  assert.ok(recits.stageFacts(1971, '16b'));
  assert.ok(recits.stageFacts(1976, '18a'));
});

test('narrativesLues : une lecture tant que le fichier ne change pas, relu dès qu\'il change (story 50.2)', () => {
  const file = path.join(os.tmpdir(), `etapeforge-recits-cache-${process.pid}.json`);
  const ecrire = (texte) => fs.writeFileSync(file, JSON.stringify({ narratives: { 1978: { 14: { text: texte } } } }));
  try {
    ecrire('premier');
    const a = recits.narrativesLues(file);
    assert.strictEqual(a.narratives[1978][14].text, 'premier');
    // Même fichier, inchangé : le même objet, pas une seconde lecture.
    assert.strictEqual(recits.narrativesLues(file), a);
    // Modifié (taille différente) : relu.
    ecrire('second, plus long');
    assert.strictEqual(recits.narrativesLues(file).narratives[1978][14].text, 'second, plus long');
    // Même taille, date de modification différente : relu aussi.
    ecrire('SECOND, PLUS LONG');
    fs.utimesSync(file, new Date(), new Date(Date.now() + 5000));
    assert.strictEqual(recits.narrativesLues(file).narratives[1978][14].text, 'SECOND, PLUS LONG');
    // readNarratives ne rend jamais l'objet gardé : une écriture ne peut pas
    // modifier ce que l'affichage lit.
    assert.notStrictEqual(recits.readNarratives(file), recits.narrativesLues(file));
    fs.rmSync(file);
    assert.deepStrictEqual(recits.narrativesLues(file), { narratives: {} });
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('story 50.2 : currentNarrative ne relit pas le fichier des récits à chaque appel', () => {
  const fsr = require('node:fs');
  const { currentNarrative } = require('../pipeline/recits');
  currentNarrative(1978, '16'); // amorce le cache
  const vrai = fsr.readFileSync;
  let lectures = 0;
  fsr.readFileSync = function compte(f, ...r) { if (/stage_narratives\.json$/.test(String(f))) lectures++; return vrai.call(this, f, ...r); };
  try {
    for (let i = 0; i < 50; i++) currentNarrative(1978, '16');
  } finally {
    fsr.readFileSync = vrai;
  }
  assert.strictEqual(lectures, 0, 'le fichier ne change pas : aucune relecture');
});

// Issue #688 : le vainqueur dans les faits des récits.
test('stageFacts : le vainqueur d\'un seul coureur « Nom (PAYS) », avec sa source (#688)', () => {
  const f = recits.stageFacts(1978, '2');
  assert.strictEqual(f.vainqueur, 'Jacques Esclassan');
  assert.strictEqual(f.source_vainqueur, 'https://en.wikipedia.org/wiki/1978_Tour_de_France');
  assert.strictEqual(recits.stageFacts(1978, '1a').vainqueur, 'Jan Raas');
  assert.strictEqual(recits.stageFacts(1978, '1b').vainqueur, 'Walter Planckaert');
});

test('stageFacts : ni équipe, ni « no winner », ni victoire retirée (#688)', () => {
  const ep = require('../pipeline/editionPages');
  const vus = { equipe: 0, rien: 0, retiree: 0 };
  for (const year of Object.keys(recits.sources().itineraries)) {
    for (const key of recits.curatedKeys(year)) {
      const facts = recits.stageFacts(year, key);
      if (!facts) continue;
      const v = ep.etapeWikipedia(year, key).vainqueur;
      const cas = !v ? 'rien' : v.equipe ? 'equipe' : v.retiree ? 'retiree' : null;
      if (!cas) continue;
      vus[cas]++;
      assert.ok(!('vainqueur' in facts) && !('source_vainqueur' in facts), `${year}/${key} (${cas}) : ${facts.vainqueur}`);
    }
  }
  for (const [cas, n] of Object.entries(vus)) assert.ok(n > 0, `aucun cas « ${cas} » éprouvé`);
});

test('récit : la vérification exige le vainqueur des faits et refuse tout autre coureur (#688)', () => {
  const facts = recits.stageFacts(1978, '14');
  const { verifier } = recits.narrativeRequest(facts);
  assert.deepStrictEqual(verifier(GOOD_14), { ok: true, ecarts: [] });
  const autre = verifier(GOOD_14.replace('Joop Zoetemelk', 'Bernard Hinault'));
  assert.strictEqual(autre.ok, false);
  assert.ok(autre.ecarts.includes('Bernard') && autre.ecarts.includes('Hinault'), autre.ecarts.join(' | '));
  const sans = verifier(GOOD_14.replace(' Joop Zoetemelk remporte l\'étape.', ''));
  assert.deepStrictEqual(sans, { ok: false, ecarts: ['vainqueur non cité : Joop Zoetemelk'] });
  assert.match(recits.SYSTEM, /champ vainqueur/);
  assert.doesNotMatch(recits.SYSTEM, /Ne cite ni vainqueur/);
});

test('récit écrit avant le vainqueur : affiché, réécrit s\'il est visé, pas par --perimes (#688)', async () => {
  const file = path.join(os.tmpdir(), `recits-ancien-${process.pid}.json`);
  const { vainqueur, source_vainqueur, ...avant } = recits.stageFacts(1978, '14');
  assert.ok(vainqueur && source_vainqueur);
  const ancien = { text: 'Ancien récit.', model: 'm', generated_at: 't', facts_hash: recits.factsHash(avant) };
  try {
    fs.writeFileSync(file, JSON.stringify({ narratives: { 1978: { 14: ancien } } }));
    const doc = recits.readNarratives(file);
    assert.strictEqual(recits.currentNarrative(1978, '14', doc).text, 'Ancien récit.');
    assert.strictEqual(recits.narrativeState(1978, '14', doc), 'a_jour');
    assert.strictEqual(require('../pipeline/textes').etat('etape', '1978/14', doc), 'a_jour');
    const aucun = fakeClient([]);
    assert.strictEqual((await main(['--perimes'], { file, client: aucun, log: () => {} })).done, 0);
    const logs = [];
    const client = fakeClient([reply(GOOD_14)]);
    assert.strictEqual((await main(['1978/14'], { file, client, log: (l) => logs.push(l) })).done, 1);
    assert.ok(logs.includes('1 récit(s) sans le vainqueur parmi les cibles : réécrit(s).'), logs.join(' | '));
    const n = JSON.parse(fs.readFileSync(file, 'utf8')).narratives['1978']['14'];
    assert.strictEqual(n.text, GOOD_14);
    // Réécrit : à jour, plus redemandé.
    assert.strictEqual((await main(['1978/14'], { file, client: aucun, log: () => {} })).done, 0);
    // Le vainqueur cité n'est plus celui des faits : périmé.
    const autre = { ...recits.stageFacts(1978, '14'), vainqueur: 'Autre Coureur' };
    assert.strictEqual(recits.factsDuRecit(1978, '14', recits.factsHash(autre)), null);
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('#688 une équipe n’est pas un vainqueur, et l’apostrophe courbe reste le même nom', () => {
  for (const [an, n] of [[2003, '4'], [2004, '4']]) {
    assert.strictEqual(recits.stageFacts(an, n).vainqueur, undefined);
  }
  const f = recits.stageFacts(2004, '5');
  const { verifier } = recits.narrativeRequest(f);
  const texte = `${f.vainqueur.replace("'", '’')} gagne.`;
  assert.ok(!verifier(texte).ecarts.some((e) => e.startsWith('vainqueur non cité')));
});
