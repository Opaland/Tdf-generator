'use strict';
// Victoires d'étape par pays et par décennie (issue #777, story 44.4).
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-victoires-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const V = require('../pipeline/victoiresPays');
const S = require('../scripts/wikidata-victoires-pays');

global.EF = require('../frontend/common.js');
const EFVictoires = require('../frontend/victoires.js');

const E = 'http://www.wikidata.org/entity/';
const lit = (value) => ({ value });
/** Ligne de la requête des étapes. */
const etape = (annee, s, w, { nom = `Coureur ${w}`, hum = true, ttt = false, rk = 'NormalRank', cause, label } = {}) => ({
  l: lit(`${annee} Tour de France`), s: lit(E + s), sl: lit(label || `${annee} Tour de France, Stage ${s.slice(1)}`),
  w: lit(E + w), wfr: lit(nom), rk: lit(`http://wikiba.se/ontology#${rk}`),
  ...(hum ? { hum: lit('1') } : {}), ...(ttt ? { ttt: lit('1') } : {}), ...(cause ? { cause: lit(E + cause) } : {}),
});
/** Ligne d'une requête de nationalité. */
const nat = (w, c, nom, { rk = 'NormalRank', deb, fin } = {}) => ({
  w: lit(E + w), c: lit(E + c), cfr: lit(nom), rk: lit(`http://wikiba.se/ontology#${rk}`),
  ...(deb ? { deb: lit(`${deb}-01-01T00:00:00Z`) } : {}), ...(fin ? { fin: lit(`${fin}-12-31T00:00:00Z`) } : {}),
});

test("contre-la-montre par équipes gagné par une équipe : compté à part ; coureur d'une étape par équipes : compté pour son pays", () => {
  const decl = S.indexNationalites({ P1532: [], P27: [nat('Q10', 'Q142', 'France')] });
  const v = S.versVictoires([
    { ...etape(1980, 'Q1', 'Q900', { hum: false, ttt: true, nom: 'TI-Raleigh' }), tp: lit(`${E}Q29999`) },
    etape(1928, 'Q2', 'Q10', { ttt: true }),
  ], decl);
  assert.deepStrictEqual(v.equipes.annees, { 1980: 1 });
  assert.deepStrictEqual(v.equipes.pays, { Q55: { 1980: 1 } }, 'pays de l’équipe, alias compris');
  assert.deepStrictEqual(v.pays.Q142.annees, { 1928: 1 });
});

test('nationalité : pays pour le sport avant P27, rang déprécié exclu, bornes de dates, rang préféré', () => {
  const decl = S.indexNationalites({
    P1532: [nat('Q11', 'Q38', 'Italie'), nat('Q12', 'Q15180', 'Union soviétique', { fin: 1991 }), nat('Q12', 'Q159', 'Russie', { deb: 1992 })],
    P27: [nat('Q11', 'Q142', 'France'), nat('Q13', 'Q31', 'Belgique', { rk: 'DeprecatedRank' }), nat('Q13', 'Q32', 'Luxembourg'),
      nat('Q14', 'Q145', 'Royaume-Uni', { rk: 'PreferredRank' }), nat('Q14', 'Q25', 'pays de Galles')],
  });
  assert.strictEqual(S.paysDe(decl.Q11, '1950-07-10').c, 'Q38');
  // Borne à l'année près (1er janvier) : valable toute l'année 1991.
  assert.strictEqual(S.paysDe(decl.Q12, '1991-07-20').c, 'Q15180');
  assert.strictEqual(S.paysDe(decl.Q12, '1993-07-10').c, 'Q159');
  assert.strictEqual(S.paysDe(decl.Q13, '1960-07-10').c, 'Q32');
  assert.strictEqual(S.paysDe(decl.Q14, '2018-07-10').c, 'Q145');
});

test('bornes à la date près : Tour de juillet 1991 avant la fin de l’URSS (24/12/1991), sinon ambiguë', () => {
  const decl = S.indexNationalites({ P1532: [], P27: [nat('Q15', 'Q15180', 'Union soviétique'), nat('Q15', 'Q159', 'Russie')] });
  decl.Q15[0].fin = '1991-12-24';
  decl.Q15[1].deb = '1991-12-25';
  assert.strictEqual(S.paysDe(decl.Q15, '1991-07-20').c, 'Q15180');
  assert.strictEqual(S.paysDe(decl.Q15, '1992-07-20').c, 'Q159');
  // Mêmes bornes à l'année seule : les deux pays couvrent 1991, victoire ambiguë.
  decl.Q15[0].fin = '1991-12-31';
  decl.Q15[1].deb = '1991-01-01';
  assert.deepStrictEqual(S.paysDe(decl.Q15, '1991-07-20').ambigu.map((p) => p.c), ['Q15180', 'Q159']);
  // Date de l'étape (P585) lue dans la ligne SPARQL.
  const v = S.versVictoires([{ ...etape(1991, 'Q9', 'Q16', { nom: 'Djamolidine Abdoujaparov' }), d: lit('1991-07-20T00:00:00Z') }],
    S.indexNationalites({ P1532: [], P27: [nat('Q16', 'Q15180', 'Union soviétique', { fin: 1991 }), nat('Q16', 'Q265', 'Ouzbékistan', { deb: 1991 })] }));
  assert.strictEqual(v.ambigues.length, 1, 'bornes à l’année près des deux côtés : ambiguë');
});

test('plusieurs pays possibles : victoire ambiguë, listée, jamais attribuée', () => {
  const decl = S.indexNationalites({ P1532: [], P27: [nat('Q20', 'Q32', 'Luxembourg'), nat('Q20', 'Q142', 'France')] });
  const v = S.versVictoires([etape(1909, 'Q3', 'Q20', { nom: 'François Faber' })], decl);
  assert.deepStrictEqual(v.pays, {});
  assert.strictEqual(v.ambigues.length, 1);
  assert.deepStrictEqual(v.ambigues[0].pays.map((p) => p.qid).sort(), ['Q142', 'Q32']);
  assert.strictEqual(v.ambigues[0].etape, 'étape 3');
});

test('victoire déchue (rang déprécié ou cause de fin) et étape sans vainqueur : exclues et listées', () => {
  const decl = S.indexNationalites({ P1532: [], P27: [nat('Q30', 'Q30', 'États-Unis')] });
  const v = S.versVictoires([
    etape(2004, 'Q4', 'Q30', { rk: 'DeprecatedRank', nom: 'Lance Armstrong' }),
    etape(2001, 'Q5', 'Q30', { cause: 'Q1229261', nom: 'Lance Armstrong' }),
    etape(2019, 'Q6', 'Q901', { hum: false, nom: 'stage neutralised' }),
  ], decl);
  assert.deepStrictEqual(v.pays, {});
  assert.deepStrictEqual(v.exclues.map((x) => [x.annee, x.motif]), [[2001, 'dechue'], [2004, 'dechue'], [2019, 'sans-vainqueur']]);
});

test('ex aequo : chaque vainqueur compte et l’étape est listée ; Royaume des Pays-Bas compté avec les Pays-Bas', () => {
  const decl = S.indexNationalites({ P1532: [], P27: [nat('Q40', 'Q142', 'France'), nat('Q41', 'Q142', 'France'), nat('Q42', 'Q29999', 'Royaume des Pays-Bas')] });
  const v = S.versVictoires([etape(1938, 'Q7', 'Q40'), etape(1938, 'Q7', 'Q41'), etape(1938, 'Q7', 'Q41'), etape(1980, 'Q8', 'Q42')], decl);
  assert.deepStrictEqual(v.pays.Q142.annees, { 1938: 2 }, 'doublon de ligne ignoré, ex aequo compté deux fois');
  assert.strictEqual(v.exAequo.length, 1);
  assert.deepStrictEqual(v.pays.Q55, { nom: 'Pays-Bas', annees: { 1980: 1 } });
  assert.strictEqual(v.pays.Q29999, undefined);
});

test('libellé d’étape : formes anglaises de Wikidata', () => {
  assert.strictEqual(S.libelleEtape('2004 Tour de France, Stage 17b', 2004), 'étape 17b');
  assert.strictEqual(S.libelleEtape('Tour de France 2024, stage 6', 2024), 'étape 6');
  assert.strictEqual(S.libelleEtape('prologue of the Tour de France 2006', 2006), 'prologue');
});

test('tableau Wikipédia : lignes « || » et lignes à une cellule par ligne ; cause des écarts', () => {
  const wt = `=== Detailed table ===
{| class="wikitable"
! Year
! {{flagicon|FRA|size=18px}}
! {{flagicon|LUX|size=18px}}
! {{flagicon|NED|size=18px}}
|-
| [[1909 Tour de France|1909]]||7||6||-
|-
|[[1980 Tour de France|1980]]
| 4
| -
| [[Lien|11]]
|- class="sortbottom"
|'''TOTAL'''||'''11'''||'''6'''||'''11'''
|}`;
  const t = S.lireTableauWikipedia(wt);
  assert.deepStrictEqual(t, { FRA: { 1909: 7, 1980: 4 }, LUX: { 1909: 6 }, NED: { 1980: 11 } });
  const v = {
    pays: { Q142: { nom: 'France', annees: { 1909: 7, 1980: 3 } }, Q55: { nom: 'Pays-Bas', annees: { 1980: 9 } } },
    equipes: { annees: { 1980: 3 }, pays: { Q55: { 1980: 2 }, Q31: { 1980: 1 } } },
    ambigues: Array.from({ length: 6 }, () => ({ annee: 1909, pays: [{ qid: 'Q32', nom: 'Luxembourg' }, { qid: 'Q142', nom: 'France' }] })),
    exAequo: [],
  };
  const r = Object.fromEntries(S.recouper(t, v).map((p) => [p.code, p]));
  assert.deepStrictEqual(r.LUX.annees, [{ annee: 1909, wikipedia: 6, wikidata: 0, cause: 'ambigue' }]);
  assert.deepStrictEqual(r.NED.annees, [{ annee: 1980, wikipedia: 11, wikidata: 9, cause: 'clm-equipes' }]);
  assert.strictEqual(r.LUX.nom, 'Luxembourg');
  // Écart plus grand que les contre-la-montre gagnés par une équipe du pays : non expliqué.
  assert.strictEqual(S.causeEcart('Q55', 1980, 3, v), null);
  // Contre-la-montre gagné par une équipe d'un autre pays : n'explique rien.
  assert.strictEqual(S.causeEcart('Q142', 1980, 1, v), null);
  assert.strictEqual(S.causeEcart('Q142', 1938, -1, { ...v, exAequo: [{ annee: 1938, vainqueurs: [{ pays: 'Q142' }, { pays: 'Q142' }] }] }), 'ex-aequo');
});

test('garde : une réponse vide ou nettement plus courte ne remplace jamais le fichier', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'victoires-'));
  const f = path.join(dir, 'v.json');
  const doc = (n) => ({ pays: { Q142: { nom: 'France', annees: { 1903: n } } } });
  assert.strictEqual(S.ecrireSansRecul(f, doc(100)), 100);
  assert.throws(() => S.ecrireSansRecul(f, doc(80)), /incomplète/);
  assert.throws(() => S.ecrireSansRecul(f, { pays: {} }), /incomplète/);
  assert.strictEqual(JSON.parse(fs.readFileSync(f, 'utf8')).pays.Q142.annees[1903], 100);
  assert.strictEqual(S.ecrireSansRecul(f, doc(95)), 95);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('vue publiée : décennies, tri, entrées malformées omises', () => {
  const v = V.victoiresPays({
    generatedAt: '2026-12-11',
    pays: {
      Q142: { nom: 'France', annees: { 1903: 5, 1909: 2, 1910: 1, abcd: 9 } },
      Q31: { nom: 'Belgique', annees: { 1912: 9 } },
      'Q1<x': { nom: 'Pirate', annees: { 1950: 3 } },
      Q99: { nom: '<b>x</b>', annees: { 1950: 3 } },
    },
    equipes: { annees: { 1954: 1 } },
    ambigues: [{ annee: 1909, etape: 'étape 3', coureur: { qid: 'Q20', nom: 'François Faber' }, pays: [{ qid: 'Q32', nom: 'Luxembourg' }] }],
    exclues: [{ annee: 2004, etape: 'étape 13', motif: 'autre' }],
    recoupement: { source: 'https://evil.example/', lu: '2026-12-11', pays: [] },
  });
  assert.deepStrictEqual(v.pays.map((p) => [p.nom, p.total, p.decennies]), [['Belgique', 9, { 1910: 9 }], ['France', 8, { 1900: 7, 1910: 1 }]]);
  assert.deepStrictEqual(v.decennies, [1900, 1910, 1950]);
  assert.strictEqual(v.total, 17);
  assert.deepStrictEqual(v.equipes, { total: 1, decennies: { 1950: 1 } });
  assert.deepStrictEqual(v.ambigues, [], 'un seul pays candidat : pas une ambiguïté');
  assert.deepStrictEqual(v.exclues, []);
  assert.strictEqual(v.recoupement, null);
  assert.strictEqual(V.victoiresPays({ pays: {} }), null, 'sans date de lecture : rien');
});

test('fichier versionné : France en tête, Faber ambigu, Armstrong 1999-2005 exclu, quatre pays recoupés', () => {
  V._resetCache();
  const v = V.victoiresPays();
  assert.ok(v, 'pipeline/data/victoires_pays.json présent et lisible');
  assert.strictEqual(v.pays[0].nom, 'France');
  assert.ok(v.total > 2000);
  assert.ok(v.ambigues.some((x) => x.coureur.nom === 'François Faber'));
  const armstrong = v.exclues.filter((x) => x.coureur && x.coureur.nom === 'Lance Armstrong');
  assert.ok(armstrong.length >= 20 && armstrong.every((x) => x.annee >= 1999 && x.annee <= 2005));
  assert.deepStrictEqual(v.recoupement.pays.map((p) => p.code), ['FRA', 'BEL', 'NED', 'LUX']);
  for (const p of v.recoupement.pays) {
    const wd = v.pays.find((x) => x.qid === p.qid);
    assert.strictEqual(p.wikidata, wd ? wd.total : 0, `${p.code} : total recoupé = total publié`);
  }
  assert.strictEqual(v.total, v.pays.reduce((t, p) => t + p.total, 0));
  assert.ok(v.equipes.total > 0);
  // Tour de juillet 1990-1991 : plus aucune victoire soviétique ou est-allemande ambiguë.
  assert.ok(!v.ambigues.some((x) => x.annee === 1990 || x.annee === 1991));
});

test('page : noms échappés, valeur écrite à côté de chaque barre, cause ou « non expliqué » par écart', () => {
  const v = {
    total: 3, lu: '2026-12-11', decennies: [1900],
    pays: [{ qid: 'Q1', nom: '<img src=x onerror=alert(1)>', total: 3, decennies: { 1900: 3 } }],
    equipes: { total: 0, decennies: {} },
    ambigues: [{ annee: 1909, etape: 'étape 3', coureur: { qid: 'Q2', nom: '<script>x</script>' }, pays: [{ qid: 'Q3', nom: 'A' }, { qid: 'Q4', nom: 'B' }] }],
    exclues: [{ annee: 2004, etape: '<i>13</i>', motif: 'dechue', coureur: { qid: 'Q5', nom: 'A' } }],
    recoupement: { source: 'https://en.wikipedia.org/w/index.php?oldid=1', lu: '2026-12-11', pays: [{ code: 'FRA', qid: 'Q142', nom: '<svg onload=x>', wikipedia: 4, wikidata: 3,
      annees: [{ annee: 1937, wikipedia: 2, wikidata: 1, cause: null }, { annee: 1957, wikipedia: 2, wikidata: 2, cause: 'clm-equipes' }] }] },
  };
  const html = EFVictoires.barresHtml(v) + EFVictoires.tableHtml(v) + EFVictoires.aPartHtml(v) + EFVictoires.recoupementHtml(v.recoupement);
  assert.ok(!html.includes('<img') && !html.includes('<script>') && !html.includes('<svg') && !html.includes('<i>'));
  assert.match(EFVictoires.barresHtml(v), /barre-val">3</);
  assert.match(EFVictoires.recoupementHtml(v.recoupement), /écart non expliqué/);
  assert.match(EFVictoires.recoupementHtml(v.recoupement), /contre-la-montre par équipes/);
});

let server;
let base;
before(async () => {
  const { app } = require('../backend/server');
  await new Promise((r) => (server = app.listen(0, '127.0.0.1', r)));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server?.close();
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

test('GET /api/victoires-pays : même vue que data/victoires-pays.json', async () => {
  const res = await fetch(`${base}/api/victoires-pays`);
  assert.strictEqual(res.status, 200);
  V._resetCache();
  assert.deepStrictEqual(await res.json(), V.victoiresPays());
});
