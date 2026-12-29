'use strict';
// Issue #679 : « le Tour chez moi », texte par commune traversée par au
// moins 3 éditions (type « commune » du socle des textes Claude). Faits
// tirés de l'index des passages, vérification générique et formules
// d'exhaustivité refusées, stockage avec empreinte ; aucun appel réseau
// (double test/helpers/fauxClaude.js).
const os = require('os');
const fs = require('fs');
const path = require('path');
const { test } = require('node:test');
const assert = require('node:assert');
const textes = require('../pipeline/textes');
const recits = require('../pipeline/recits');
const editionPages = require('../pipeline/editionPages');
const { main } = require('../scripts/generate-recits');
const { fauxClient, reponse } = require('./helpers/fauxClaude');

const IDX = editionPages.passagesIndex();
const PAU = textes.communeFacts('pau');

test('identifiants : uniques, stables pour un nom sans homonyme, position pour les homonymes', () => {
  const { byId, ids } = textes.communes(IDX);
  assert.strictEqual(byId.size, IDX.places.length, 'un identifiant par lieu');
  for (const id of byId.keys()) assert.match(id, /^[a-z0-9][a-z0-9-]{0,99}$/, id);
  assert.strictEqual(byId.get('pau')[0], 'Pau');
  const bordeaux = IDX.places.filter((p) => p[0] === 'Bordeaux');
  if (bordeaux.length > 1) for (const p of bordeaux) assert.match(ids.get(p), /^bordeaux-\d+p\d+-m?\d+p\d+/);
});

test('faits de Pau : rôles, décennies et passages cohérents avec l’index', () => {
  const place = textes.communes(IDX).byId.get('pau');
  assert.strictEqual(PAU.nom, 'Pau');
  assert.strictEqual(PAU.etapes_avec_passage, new Set(place[4].map((x) => `${x[0]}/${x[1]}`)).size);
  assert.strictEqual(PAU.editions_avec_passage, new Set(place[4].map((x) => x[0])).size);
  for (const p of PAU.passages) assert.match(p.role, /^(ville de départ|traversée|ville d'arrivée)( puis (traversée|ville d'arrivée))*$/);
  assert.ok(PAU.ville_de_depart > 0 && PAU.ville_d_arrivee > 0);
  assert.strictEqual(PAU.passages_par_decennie.reduce((s, d) => s + d.passages, 0), PAU.etapes_avec_passage);
  // Pas de km pour un départ ou une arrivée ; ni coordonnées.
  for (const p of PAU.passages) if (p.role !== 'traversée') assert.ok(!('km' in p));
  assert.doesNotMatch(JSON.stringify(PAU), /"(lat|lon)"/);
});

// Relecture adverse : une étape qui part et arrive dans la commune est un
// seul passage.
test('une étape, un passage : départ puis arrivée dans la même commune', () => {
  const id = textes.communesEligibles().find((x) => textes.communeFacts(x).passages.some((p) => /départ puis .*arrivée/.test(p.role)));
  assert.ok(id, 'au moins une étape en boucle (Versailles 1961/1b…)');
  const f = textes.communeFacts(id);
  const cles = f.passages.map((p) => `${p.edition}/${p.etape}`);
  assert.strictEqual(new Set(cles).size, cles.length);
});

test('identifiants : suffixe ajouté au nom entier, jamais à la place d’un nombre', () => {
  const idx = { places: [['Route 7', 1, 1, 'ville', []], ['Route-7', 2, 2, 'ville', []], ['Route 7!', 3, 3, 'ville', []]] };
  assert.deepStrictEqual([...textes.communes(idx).byId.keys()], ['route-7', 'route-7-2', 'route-7-3']);
});

test('lecture des textes rapide : faits et index mémorisés', () => {
  const ids = textes.communesEligibles().slice(0, 50);
  const doc = { narratives: Object.fromEntries(ids.map((id) => [id, { text: 'x', model: 'm', generated_at: 't', facts_hash: recits.factsHash(textes.communeFacts(id)) }])) };
  const t0 = Date.now();
  assert.strictEqual(Object.keys(textes.communesAvecTexte(doc)).length, 50);
  assert.ok(Date.now() - t0 < 1500, `${Date.now() - t0} ms pour 50 textes`);
  const f = textes.communeFacts('pau');
  f.nom = 'modifié';
  assert.strictEqual(textes.communeFacts('pau').nom, 'Pau', 'copie rendue, mémoire intacte');
});

test('traversée : km seulement s’il est imprimé', () => {
  const id = textes.communesEligibles().find((x) => textes.communeFacts(x).traversees > 0);
  const f = textes.communeFacts(id);
  const place = textes.communes(IDX).byId.get(id);
  for (const p of f.passages.filter((x) => 'km' in x)) {
    const src = place[4].find((x) => x[0] === p.edition && String(x[1]) === p.etape && x[2] === p.km);
    assert.ok(src && src[3] === 1, `${id} ${p.edition}/${p.etape}`);
  }
});

test('éligibles : villes d’au moins 3 éditions, de la plus traversée ; ni col ni lieu-dit', () => {
  const e = textes.communesEligibles();
  const { byId } = textes.communes(IDX);
  const n = (id) => new Set(byId.get(id)[4].map((x) => x[0])).size;
  assert.ok(e.length > 100);
  for (const id of e) assert.strictEqual(byId.get(id)[3], 'ville', id);
  for (let i = 1; i < e.length; i++) assert.ok(n(e[i - 1]) >= n(e[i]), e[i]);
  assert.strictEqual(textes.communeFacts('col-du-tourmalet'), null, 'un col n’est pas une commune');
  assert.strictEqual(textes.communeFacts('__proto__'), null);
  const peu = IDX.places.find((p) => p[3] === 'ville' && new Set(p[4].map((x) => x[0])).size < 3);
  assert.strictEqual(textes.communeFacts(textes.communes(IDX).ids.get(peu)), null);
});

test('vérification : texte fidèle accepté ; nom, nombre ou formule d’exhaustivité rejetés', () => {
  const ok = `Dans les éditions transcrites, Pau compte ${PAU.etapes_avec_passage} passages répartis sur ${PAU.editions_avec_passage} éditions. `
    + `La ville a été ${PAU.ville_de_depart} fois ville de départ et ${PAU.ville_d_arrivee} fois ville d'arrivée.`;
  assert.deepStrictEqual(textes.verifierCommune(ok, PAU), { ok: true, nombres: [], noms: [], formules: [] });
  const v = textes.verifierCommune('Pau accueille pour la première fois le Tour, en Béarn, avec Merckx.', PAU);
  assert.ok(!v.ok && v.noms.includes('Béarn') && v.noms.includes('Merckx') && v.formules.length);
  assert.ok(!textes.verifierCommune('Le Tour ne l’a jamais oubliée.', PAU).ok);
  for (const t of ['Pau est toujours ville d’étape.', 'Le Tour y passe à chaque édition.', 'Toutes les éditions y passent.', 'La dernière fois transcrite, en 2026.', 'Un record.']) {
    assert.ok(!textes.verifierCommune(t, PAU).ok, t);
  }
  assert.ok(!textes.verifierCommune('Au km 12 de l’étape.', PAU).ok);
  assert.match(textes.SYSTEM_COMMUNE, /80 à 150 mots/);
  assert.match(textes.SYSTEM_COMMUNE, /éditions transcrites/);
});

test('script --type commune : vérifié puis stocké ; écarté sinon ; index des textes à jour', async () => {
  const file = path.join(os.tmpdir(), `recits-commune-${process.pid}.json`);
  try {
    const logs = [];
    const r0 = await main(['--type', 'commune', 'communes', '--dry-run', '--limit', '2'], { file, log: (l) => logs.push(l) });
    assert.strictEqual(r0.done, 2);
    assert.match(logs.join('\n'), /^pau : \d+ étapes, \d+ éditions/m);
    assert.ok(!fs.existsSync(file));
    const bon = `Dans les éditions transcrites, Pau compte ${PAU.etapes_avec_passage} passages.`;
    const client = fauxClient([reponse(bon), reponse('Merckx.'), reponse('Merckx.')]);
    await main(['--type', 'commune', 'pau', 'sainte-marie-de-campan'], { file, client, log: () => {} });
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepStrictEqual(Object.keys(doc.narratives), ['pau']);
    assert.strictEqual(doc.narratives.pau.facts_hash, recits.factsHash(PAU));
    assert.match(client.calls[0].system, /le Tour chez moi/);
    const place = textes.communes(IDX).byId.get('pau');
    assert.deepStrictEqual(textes.communesAvecTexte(doc), { pau: [place[0], place[1], place[2]] });
    doc.narratives.pau.facts_hash = 'autre';
    assert.deepStrictEqual(textes.communesAvecTexte(doc), {}, 'texte périmé non annoncé');
    await assert.rejects(main(['--type', 'commune', '1978', '--dry-run'], { log: () => {} }), /identifiants de commune/);
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('lecture : identifiant validé ; mode statique', async () => {
  const { recitCommune } = require('../backend/routes/recits');
  assert.deepStrictEqual(recitCommune('../x'), { recit: null });
  assert.deepStrictEqual(recitCommune('commune-inexistante'), { recit: null });
  const EF = require('../frontend/common.js');
  const asked = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { asked.push(String(url)); return { ok: true, json: async () => ({}) }; };
  try {
    await EF.staticApi('/api/passages/recits');
    await EF.staticApi('/api/passages/recit/pau');
    await assert.rejects(EF.staticApi('/api/passages/recit/..%2Fx'));
  } finally { globalThis.fetch = realFetch; }
  assert.deepStrictEqual(asked, ['data/recits-communes.json', 'data/recit-commune-pau.json']);
});

test('affichage : texte seul, avertissement ; lieu retrouvé par nom et position', () => {
  global.EF = require('../frontend/common.js');
  const EFP = require('../frontend/passages.js');
  const el = () => ({ textContent: '', className: '', children: [], replaceChildren(...c) { this.children = c; } });
  const doc = { createElement: el };
  const n = EFP.recitNode(doc, 'Pau', { text: '<img src=x onerror=1>\n\nb', model: 'm' });
  assert.deepStrictEqual(n.children.map((c) => c.textContent).slice(0, 3), ['Le Tour à Pau', '<img src=x onerror=1>', 'b']);
  assert.strictEqual(n.children[3].textContent, 'Rédigé avec de l\'IA');
  assert.strictEqual(EFP.recitNode(doc, 'Pau', null), null);
  const place = textes.communes(IDX).byId.get('pau');
  const ids = EFP.recitIds({ pau: [place[0], place[1], place[2]], x: 'invalide' });
  assert.strictEqual(ids.get(EFP.cleLieu(place)), 'pau');
  assert.strictEqual(ids.size, 1);
});
