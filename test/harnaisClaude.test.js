'use strict';
// Harnais global des appels à Claude et des clés (issue #689, AGENTS.md
// règle 17). S'applique d'office à tout le dépôt : un nouveau module, une
// nouvelle route ou un nouveau workflow qui appelle Claude autrement que par
// pipeline/claude.js fait échouer ce test.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const claude = require('../pipeline/claude');
const { fauxClient, reponse } = require('./helpers/fauxClaude');

const RACINE = path.join(__dirname, '..');
const PASSERELLE = 'pipeline/claude.js';
// Exceptions datées : chacune a son issue, et le test échoue si elle ne
// sert plus (l'exception se retire alors en même temps que le correctif).
const EXCEPTIONS = {};

function fichiers(dossier, filtre) {
  const out = [];
  const abs = path.join(RACINE, dossier);
  if (!fs.existsSync(abs)) return out;
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const rel = path.join(dossier, e.name);
    if (e.isDirectory()) out.push(...fichiers(rel, filtre));
    else if (filtre(rel)) out.push(rel.split(path.sep).join('/'));
  }
  return out;
}
const lire = (rel) => fs.readFileSync(path.join(RACINE, rel), 'utf8');
const sansCommentaires = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

// Ce qui n'appartient qu'à la passerelle. Le test vise les écritures
// naturelles (import dynamique, gabarit, sous-chemin, autre paquet
// @anthropic-ai, CLI `claude`, variables ANTHROPIC_*) ; un contournement
// délibéré par concaténation relève de la relecture, pas d'une regex.
const INTERDITS = [
  [/(require|import)\s*\(\s*['"`]@anthropic-ai\/|from\s+['"`]@anthropic-ai\//, 'charge un paquet @anthropic-ai'],
  [/api\.anthropic\.com/, "appelle l'hôte de l'API"],
  [/ANTHROPIC_[A-Z_]+/, 'lit une variable ANTHROPIC_*'],
  [/\.messages\s*(\.\s*(create|stream)|\[\s*['"`](create|stream)['"`]\s*\])\s*\(|\.batches\s*\.\s*create\s*\(/, "appelle l'API"],
  [/(spawn|exec|execFile|fork)(Sync)?\s*\(\s*['"`]claude['"`]/, 'lance la CLI claude'],
];
// Fichiers autorisés à charger la passerelle (consommateurs revus) ; un
// nouveau consommateur s'ajoute ici, en connaissance de cause, dans sa PR.
const CONSOMMATEURS = new Set(['pipeline/recits.js', 'scripts/generate-recits.js', 'scripts/agent-curate-stage.js', 'scripts/lire-profil.js', 'scripts/demander.js']);
// Les tests du harnais eux-mêmes, qui citent les motifs pour les contrôler.
const SOI = new Set(['test/harnaisClaude.test.js', 'test/helpers/fauxClaude.js', 'test/workflowRecits.test.js', 'test/workflowAgentCuration.test.js', 'test/workflowLectureProfil.test.js']);
const estJs = (f) => /\.(c|m)?js$/.test(f);
const CODE = [
  ...['pipeline', 'scripts', 'backend', 'frontend', 'test', '.claude/hooks'].flatMap((d) => fichiers(d, estJs)),
  ...fs.readdirSync(RACINE).filter(estJs),
];
const chargePasserelle = (src) => /(require|import)\s*\(\s*['"`][^'"`]*pipeline\/claude(\.js)?['"`]|from\s+['"`][^'"`]*pipeline\/claude(\.js)?['"`]|require\(\s*['"`]\.\/claude(\.js)?['"`]/.test(src);

test('seule la passerelle charge le SDK, lit la clé et appelle l\'API', () => {
  assert.ok(CODE.includes(PASSERELLE) && CODE.length > 100, `${CODE.length} fichiers lus`);
  const fautes = [];
  for (const f of CODE) {
    if (f === PASSERELLE || EXCEPTIONS[f] || SOI.has(f)) continue;
    const src = sansCommentaires(lire(f));
    for (const [re, quoi] of INTERDITS) if (re.test(src)) fautes.push(`${f} ${quoi}`);
  }
  assert.deepStrictEqual(fautes, [], 'passer par pipeline/claude.js (AGENTS.md règle 17)');
});

test('les motifs interdits attrapent les écritures naturelles', () => {
  const attrape = (src) => INTERDITS.some(([re]) => re.test(src));
  for (const src of [
    "require('@anthropic-ai/sdk')", 'require(`@anthropic-ai/sdk`)', "await import('@anthropic-ai/sdk')",
    "require('@anthropic-ai/claude-agent-sdk')", "import A from '@anthropic-ai/bedrock-sdk'",
    "fetch('https://api.anthropic.com/v1/messages')", 'process.env.ANTHROPIC_API_KEY', 'process.env.ANTHROPIC_BASE_URL',
    'client.messages.create({})', "client.messages['create']({})", 'c.beta.messages.stream({})', 'c.messages.batches.create({})',
    "execFileSync('claude', ['-p', 'x'])", "spawn('claude', [])",
  ]) assert.ok(attrape(src), src);
  assert.ok(!attrape("const messages = []; messages.push('x')"));
});

test('seuls les consommateurs revus chargent la passerelle', () => {
  const charge = CODE.filter((f) => f !== PASSERELLE && !SOI.has(f) && chargePasserelle(sansCommentaires(lire(f))));
  const hors = charge.filter((f) => !CONSOMMATEURS.has(f) && !f.startsWith('backend/') && !f.startsWith('test/'));
  assert.deepStrictEqual(hors, [], 'nouveau consommateur : l\'ajouter à CONSOMMATEURS après revue (règle 17)');
  assert.ok(charge.includes('pipeline/recits.js') && charge.includes('scripts/generate-recits.js'), 'détection du chargement');
  for (const v of ["require('../pipeline/claude')", "require('../pipeline/claude.js')", "require('./claude')"]) assert.ok(chargePasserelle(v), v);
});

test('chaque exception datée sert encore (sinon la retirer)', () => {
  for (const [f, issue] of Object.entries(EXCEPTIONS)) {
    const src = sansCommentaires(lire(f));
    assert.ok(INTERDITS.some(([re]) => re.test(src)), `${f} ne contourne plus la passerelle : retirer l'exception (${issue})`);
  }
});

test('rien côté navigateur ne touche la clé ni l\'API', () => {
  const pages = fichiers('frontend', (f) => /\.(js|html|json|webmanifest)$/.test(f));
  assert.ok(pages.length > 10);
  for (const f of pages) {
    const src = lire(f);
    assert.doesNotMatch(src, /ANTHROPIC|sk-ant-|api\.anthropic\.com|@anthropic-ai|pipeline\/claude/, f);
  }
});

test('toute route serveur qui peut faire rédiger Claude passe par la garde anti-abus', () => {
  for (const f of CODE.filter((x) => x.startsWith('backend/'))) {
    const src = sansCommentaires(lire(f));
    if (!chargePasserelle(src) && !/\b(writeNarrative|rediger|agir|clientReel)\s*\(/.test(src)) continue;
    assert.match(src, /new\s+(claude\.)?Garde\s*\(/, `${f} : construire une Garde`);
    const iAutorise = src.search(/\.autoriser\s*\(/);
    // L'appel direct, ou la fonction prise en référence pour être appelée.
    const iAppel = src.search(/\b(writeNarrative|rediger|agir)\s*\(|\bclaude\.(writeNarrative|rediger|agir)\b/);
    if (chargePasserelle(src)) assert.ok(iAppel >= 0 || !/\bclient\(\)/.test(src), `${f} : appel introuvable, l'ordre n'est pas contrôlé`);
    assert.ok(iAutorise >= 0 && (iAppel < 0 || iAutorise < iAppel), `${f} : garde.autoriser() avant toute demande`);
    assert.match(src, /\.debiter\s*\(/, `${f} : debiter() la dépense réelle`);
  }
});

// --- Workflows ------------------------------------------------------------

const WORKFLOWS = [
  ...fichiers('.github/workflows', (f) => /\.ya?ml$/.test(f)),
  ...fichiers('.github/actions', (f) => /\.ya?ml$/.test(f)),
];
const sansCommentairesYaml = (t) => t.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');

test('aucun workflow ne transmet tous les secrets d\'un coup', () => {
  for (const f of WORKFLOWS) assert.doesNotMatch(sansCommentairesYaml(lire(f)), /secrets:\s*inherit|toJSON\(\s*secrets\s*\)/, f);
});

test('tout workflow qui reçoit un secret Anthropic est confiné', () => {
  // Concerné : tout fichier qui lit un secret et parle d'Anthropic ou de Claude, quelle que soit la casse.
  const concernes = WORKFLOWS.filter((f) => {
    const t = sansCommentairesYaml(lire(f));
    return /\bsecrets\b/.test(t) && /anthropic|claude/i.test(t);
  });
  for (const w of ['recits.yml', 'agent-curation.yml', 'lecture-profil.yml']) assert.ok(concernes.includes(`.github/workflows/${w}`), `${w} attendu parmi les workflows concernés`);
  for (const f of concernes) {
    const wf = sansCommentairesYaml(lire(f));
    const on = wf.slice(wf.indexOf('\non:'), wf.search(/\n(permissions|concurrency|defaults|jobs|env):/));
    assert.match(on, /^ {2}workflow_dispatch:/m, `${f} : déclenchement manuel seulement`);
    assert.doesNotMatch(on, /^ {2}(?!workflow_dispatch)[A-Za-z_]+:/m, `${f} : aucun autre déclencheur`);
    const occ = wf.match(/\bsecrets\b/g) || [];
    assert.strictEqual(occ.length, 1, `${f} : le secret une seule fois`);
    const ligne = wf.split('\n').find((l) => /\bsecrets\b/.test(l));
    assert.match(ligne, /^ {10}ANTHROPIC_API_KEY: \$\{\{ secrets\.ANTHROPIC_API_KEY \}\}$/, `${f} : secret dans l'env d'une étape`);
    const avant = wf.slice(0, wf.indexOf(ligne));
    const etape = avant.split(/\n {6}- /).pop() + wf.slice(wf.indexOf(ligne)).split(/\n {6}- /)[0];
    assert.match(etape, /\n {8}if: \$\{\{[^}]*inputs\./, `${f} : étape du secret conditionnée par une entrée`);
    assert.match(etape, /\n {10}ETAPEFORGE_CLAUDE_REEL: '1'\n/, `${f} : accord explicite d'appel payant dans la même étape`);
    const job = avant.split(/\n {2}(?=[A-Za-z0-9_-]+:\n)/).pop();
    assert.match(job, /^[A-Za-z0-9_-]+:\n/, `${f} : découpe du job`);
    const perms = (job.match(/\n {4}permissions:\n((?: {6}.*\n)+)/) || [])[1];
    assert.strictEqual(perms, '      contents: read\n', `${f} : job du secret en lecture seule, sans autre permission`);
    assert.match(job, /persist-credentials: false/, `${f} : jeton non persisté`);
  }
});

// --- Passerelle ----------------------------------------------------------

test('sous node --test, aucun vrai client, même avec une clé', () => {
  assert.strictEqual(claude.sousTest(), true);
  let construit = false;
  const Sdk = function Sdk() { construit = true; };
  assert.throws(() => claude.clientReel({ env: { ...process.env, ANTHROPIC_API_KEY: 'cle-factice' }, Sdk }), (e) => e.code === 'HARNAIS');
  assert.strictEqual(construit, false);
});

test('hors test : accord explicite exigé, interrupteur, clé ; délai d\'abandon et reprises fixés', () => {
  const S = function S() {};
  const reel = { ETAPEFORGE_CLAUDE_REEL: '1', ANTHROPIC_API_KEY: 'cle-factice' };
  // Sans accord explicite : refus, même hors du lanceur de tests et avec une clé
  // (un test lancé à la main ou sans isolation ne pose pas NODE_TEST_CONTEXT).
  assert.throws(() => claude.clientReel({ env: { ANTHROPIC_API_KEY: 'cle-factice' }, enTest: false, Sdk: S }), (e) => e.code === 'HARNAIS' && /ETAPEFORGE_CLAUDE_REEL/.test(e.message));
  assert.throws(() => claude.clientReel({ env: { ...reel, ETAPEFORGE_CLAUDE_COUPE: '1' }, enTest: false, Sdk: S }), (e) => e.code === 'COUPE');
  assert.throws(() => claude.clientReel({ env: { ETAPEFORGE_CLAUDE_REEL: '1' }, enTest: false, Sdk: S }), (e) => e.code === 'SANS_CLE' && /aucune clé/.test(e.message));
  let options = null;
  const Sdk = function Sdk(o) { options = o; };
  claude.clientReel({ env: reel, enTest: false, Sdk });
  assert.deepStrictEqual(options, { timeout: claude.DELAI_MS, maxRetries: claude.REPRISES });
  assert.ok(claude.DELAI_MS > 0 && claude.DELAI_MS <= 15 * 60 * 1000);
});

test('rediger exige un vérificateur et ne rend jamais un texte refusé', async () => {
  const base = { params: { model: 'm' }, messages: [{ role: 'user', content: 'x' }], relance: (e) => e.join(',') };
  await assert.rejects(claude.rediger(fauxClient([]), base), (e) => e.code === 'HARNAIS');
  await assert.rejects(claude.rediger(fauxClient([]), { ...base, verifier: () => ({ ok: true }), relance: undefined }), (e) => e.code === 'HARNAIS');
  const c = fauxClient([reponse('faux 1'), reponse('faux 2')]);
  await assert.rejects(
    claude.rediger(c, { ...base, verifier: (t) => ({ ok: false, ecarts: [t] }) }),
    (e) => e.code === 'UNVERIFIED' && e.rejets.length === 2 && e.rejets[1][0] === 'faux 2' && e.usage.input_tokens === 2000,
  );
  // Un vérificateur qui ne rend rien vaut un refus.
  await assert.rejects(claude.rediger(fauxClient([reponse('a'), reponse('b')]), { ...base, verifier: () => undefined }), (e) => e.code === 'UNVERIFIED');
  const ok = await claude.rediger(fauxClient([reponse('faux'), reponse('bon')]), { ...base, verifier: (t) => ({ ok: t === 'bon', ecarts: [t] }) });
  assert.strictEqual(ok.text, 'bon');
  assert.deepStrictEqual(ok.rejets, [['faux']]);
});

test('Budget : refuse la demande qui dépasserait le plafond, compte la dépense, refuse un coût inconnu', async () => {
  const base = { params: { model: 'm', max_tokens: 1000 }, messages: [], relance: () => 'r', verifier: () => ({ ok: false, ecarts: ['x'] }) };
  // Coût : 0,02 $ par demande prévue au pire ; 0,01 $ réellement.
  const cout = (u) => (u.output_tokens >= 1000 ? 0.02 : 0.01);
  const budget = new claude.Budget(0.035);
  const u10 = { usage: { input_tokens: 10, output_tokens: 10 } };
  const c = fauxClient([reponse('a', u10), reponse('b', u10), reponse('c')]);
  await assert.rejects(claude.rediger(c, { ...base, cout, budget, demandes: 3 }), (e) => e.code === 'BUDGET' && e.usage.input_tokens === 20 && e.rejets.length === 2);
  assert.strictEqual(c.calls.length, 2, '3e demande non envoyée : 0,02 dépensés + 0,02 prévus > 0,035');
  assert.strictEqual(budget.depense, 0.02);
  // Une seule demande ne peut pas crever le plafond : refus avant l'envoi.
  const c2 = fauxClient([reponse('a')]);
  await assert.rejects(claude.rediger(c2, { ...base, cout, budget: new claude.Budget(0.01) }), (e) => e.code === 'BUDGET');
  assert.strictEqual(c2.calls.length, 0);
  // Coût inconnu (modèle hors tarif) : refus, jamais un budget muet.
  const c3 = fauxClient([reponse('a')]);
  await assert.rejects(claude.rediger(c3, { ...base, cout: () => null, budget: new claude.Budget(100) }), (e) => e.code === 'BUDGET' && /inconnu/.test(e.message));
  assert.strictEqual(c3.calls.length, 0);
  assert.throws(() => new claude.Budget(0), (e) => e.code === 'HARNAIS');
});

test('disponible : clé et accord explicite exigés, interrupteur et tests l’éteignent', () => {
  const ok = { ANTHROPIC_API_KEY: 'x', ETAPEFORGE_CLAUDE_REEL: '1' };
  assert.strictEqual(claude.disponible(ok), true);
  assert.strictEqual(claude.disponible({ ETAPEFORGE_CLAUDE_REEL: '1' }), false);
  assert.strictEqual(claude.disponible({ ANTHROPIC_API_KEY: 'x' }), false);
  assert.strictEqual(claude.disponible({ ...ok, ETAPEFORGE_CLAUDE_COUPE: '1' }), false);
  assert.strictEqual(claude.disponible({ ...ok, NODE_TEST_CONTEXT: 'child' }), false);
  // Sous node --test (cet environnement) : jamais disponible.
  assert.strictEqual(claude.disponible(), false);
});

// --- Garde anti-abus -------------------------------------------------------

function garde(reglages = {}, env = {}) {
  let t = Date.parse('2026-12-02T10:00:00Z');
  const g = new claude.Garde({ horloge: () => t, env, ...reglages });
  return { g, avance: (ms) => { t += ms; } };
}
const refuse = (fn, status) => assert.throws(fn, (e) => e.code === 'GARDE' && e.status === status && e.reessayerDansMs >= 0);

test('garde : limite par IP, blocage, puis blocage doublé à la récidive', () => {
  const { g, avance } = garde({ parCle: { max: 2, fenetreMs: 60000 }, blocageMs: 1000 });
  g.autoriser({ ip: '1.2.3.4' });
  g.autoriser({ ip: '1.2.3.4' });
  refuse(() => g.autoriser({ ip: '1.2.3.4' }), 429);
  g.autoriser({ ip: '5.6.7.8' }); // une autre adresse passe
  avance(999);
  refuse(() => g.autoriser({ ip: '1.2.3.4' }), 429);
  avance(60000); // blocage et fenêtre écoulés
  g.autoriser({ ip: '1.2.3.4' });
  g.autoriser({ ip: '1.2.3.4' });
  assert.throws(() => g.autoriser({ ip: '1.2.3.4' }), (e) => e.code === 'GARDE' && e.reessayerDansMs === 2000, 'récidive : blocage doublé');
});

test('garde : limite par utilisateur, même en changeant d\'adresse', () => {
  const { g } = garde({ parCle: { max: 2, fenetreMs: 60000 } });
  g.autoriser({ ip: 'a', utilisateur: 'u1' });
  g.autoriser({ ip: 'b', utilisateur: 'u1' });
  refuse(() => g.autoriser({ ip: 'c', utilisateur: 'u1' }), 429);
});

test('garde : limite horaire', () => {
  const { g, avance } = garde({ parCle: { max: 100, fenetreMs: 60000 }, parHeure: { max: 3, fenetreMs: 3600000 } });
  for (let i = 0; i < 3; i++) { g.autoriser({ ip: 'x' }); avance(120000); }
  refuse(() => g.autoriser({ ip: 'x' }), 429);
});

test('garde : disjoncteur global sur une rafale répartie sur plusieurs adresses', () => {
  // Disjoncteur plus long que la fenêtre : c'est lui, et non la fenêtre, qui refuse.
  const { g, avance } = garde({ global: { max: 3, fenetreMs: 1000 }, disjoncteurMs: 10000 });
  for (const ip of ['a', 'b', 'c']) g.autoriser({ ip });
  refuse(() => g.autoriser({ ip: 'd' }), 503);
  avance(5000); // fenêtre globale écoulée, disjoncteur encore armé
  refuse(() => g.autoriser({ ip: 'e' }), 503);
  avance(5001);
  g.autoriser({ ip: 'f' });
});

test('garde : un appelant non identifié est refusé', () => {
  const { g } = garde();
  for (const v of [{}, { ip: '' }, { ip: '  ' }, { ip: null, utilisateur: undefined }, { ip: 0 }]) refuse(() => g.autoriser(v), 400);
});

test('garde : ménage de la mémoire, récidive pardonnée après un long calme', () => {
  const { g, avance } = garde({ parCle: { max: 1, fenetreMs: 1000 }, parHeure: { max: 100, fenetreMs: 2000 }, global: { max: 1000, fenetreMs: 1000 }, blocageMs: 1000, blocageMaxMs: 4000 });
  for (let i = 0; i < 500; i++) g.autoriser({ ip: `ip${i}` });
  refuse(() => g.autoriser({ ip: 'ip0' }), 429);
  avance(10000);
  g.autoriser({ ip: 'autre' });
  assert.ok(g.appels.size <= 2, `${g.appels.size} entrées gardées`);
  assert.strictEqual(g.blocages.size, 0, 'blocage ancien oublié');
  g.autoriser({ ip: 'ip0' });
  assert.throws(() => g.autoriser({ ip: 'ip0' }), (e) => e.reessayerDansMs === 1000, 'récidive oubliée : blocage de base');
});

test('garde : la dépense prévue est réservée jusqu\'au débit', () => {
  const { g } = garde({ plafondJourUsd: 1 });
  const a = g.autoriser({ ip: 'a', prevision: 0.6 });
  refuse(() => g.autoriser({ ip: 'b', prevision: 0.6 }), 503); // 0,6 réservés + 0,6 > 1
  g.debiter(0.1, a);
  g.autoriser({ ip: 'b', prevision: 0.6 }); // 0,1 dépensé + 0,6 ≤ 1
  refuse(() => g.autoriser({ ip: 'c', prevision: NaN }), 503);
});

test('garde : interrupteur ETAPEFORGE_CLAUDE_COUPE=1', () => {
  const { g } = garde({}, { ETAPEFORGE_CLAUDE_COUPE: '1' });
  refuse(() => g.autoriser({ ip: 'a' }), 503);
});

test('garde : plafond de dépense du jour, conservé sur disque d\'un lancement à l\'autre', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'garde-'));
  const registre = path.join(dir, 'claude-depenses.json');
  let t = Date.parse('2026-12-02T10:00:00Z');
  const horloge = () => t;
  const g1 = new claude.Garde({ registre, horloge, env: {}, plafondJourUsd: 1 });
  g1.autoriser({ ip: 'a' });
  g1.debiter(0.6);
  const g2 = new claude.Garde({ registre, horloge, env: {}, plafondJourUsd: 1 }); // nouveau processus
  g2.autoriser({ ip: 'b' });
  g2.debiter(0.5);
  assert.throws(() => g2.autoriser({ ip: 'c' }), (e) => e.code === 'GARDE' && e.status === 503 && e.reessayerDansMs === 14 * 3600000);
  t += 14 * 3600000; // lendemain UTC
  g2.autoriser({ ip: 'c' });
  assert.deepStrictEqual(Object.keys(JSON.parse(fs.readFileSync(registre, 'utf8'))), ['2026-12-02']);
});

test('garde : registre partagé relu à chaque décision, fusion des jours, refus si illisible', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'garde-'));
  const registre = path.join(dir, 'claude-depenses.json');
  let t = Date.parse('2026-12-02T10:00:00Z');
  const horloge = () => t;
  const a = new claude.Garde({ registre, horloge, env: {}, plafondJourUsd: 1 });
  const b = new claude.Garde({ registre, horloge, env: {}, plafondJourUsd: 1 }); // construite avant le débit de a
  a.debiter(5);
  refuse(() => b.autoriser({ ip: 'x' }), 503);
  // Recul d'horloge : le débit d'hier s'ajoute, celui d'aujourd'hui reste.
  t -= 86400000;
  b.debiter(0.2);
  t += 86400000;
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(registre, 'utf8')), { '2026-12-01': 0.2, '2026-12-02': 5 });
  // Corrompu : refus (jamais « dépense 0 »).
  fs.writeFileSync(registre, '{tronqu');
  refuse(() => new claude.Garde({ registre, horloge, env: {} }).autoriser({ ip: 'y' }), 503);
});

test('garde : trois processus qui débitent ensemble ne plantent jamais', async () => {
  const { spawn } = require('child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'garde-'));
  const registre = path.join(dir, 'claude-depenses.json');
  const script = `const { Garde } = require(${JSON.stringify(path.join(RACINE, PASSERELLE))});
    const g = new Garde({ registre: ${JSON.stringify(registre)}, env: {} });
    for (let i = 0; i < 200; i++) g.debiter(0.01);`;
  await Promise.all([0, 1, 2].map(() => new Promise((ok, ko) => {
    const p = spawn(process.execPath, ['-e', script], { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err += d; });
    p.on('close', (code) => (code === 0 ? ok() : ko(new Error(`débit en échec : ${err}`))));
  })));
  // Le registre reste un JSON lisible, d'un seul jour, sans fichier temporaire oublié.
  const doc = JSON.parse(fs.readFileSync(registre, 'utf8'));
  assert.deepStrictEqual(Object.keys(doc).length, 1);
  assert.deepStrictEqual(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp')), []);
  // Aucun débit perdu : 3 × 200 × 0,01 $, registre et débits annexes compris.
  const total = new claude.Garde({ registre, env: {} }).depenseDuJour();
  assert.ok(Math.abs(total - 6) < 1e-6, `total ${total}`);
  assert.ok(!fs.existsSync(`${registre}.verrou`), 'verrou libéré');
});

// Windows refuse de remplacer un fichier qu'un autre processus lit : EPERM
// simulé sur le renommage du registre.
function avecRenommageRefuse(fois, fn) {
  const vrai = fs.renameSync;
  let reste = fois;
  fs.renameSync = (de, vers) => {
    if (String(vers).endsWith('claude-depenses.json') && reste-- > 0) {
      throw Object.assign(new Error('EPERM: operation not permitted, rename'), { code: 'EPERM' });
    }
    return vrai(de, vers);
  };
  try { return fn(); } finally { fs.renameSync = vrai; }
}

function registreNeuf(reglages = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'garde-'));
  const registre = path.join(dir, 'claude-depenses.json');
  const horloge = () => Date.parse('2026-12-02T10:00:00Z');
  return { dir, registre, g: new claude.Garde({ registre, horloge, env: {}, plafondJourUsd: 1, ...reglages }) };
}

test('garde : EPERM passager au renommage du registre (Windows) : réessayé', () => {
  const { dir, registre, g } = registreNeuf();
  avecRenommageRefuse(3, () => g.debiter(0.6));
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(registre, 'utf8')), { '2026-12-02': 0.6 });
  assert.deepStrictEqual(fs.readdirSync(dir), ['claude-depenses.json']);
});

test('garde : renommage toujours refusé : le débit est gardé à part et compte dans le plafond', () => {
  const { dir, g } = registreNeuf();
  avecRenommageRefuse(Infinity, () => { g.debiter(0.6); g.debiter(0.5); });
  assert.ok(Math.abs(g.depenseDuJour() - 1.1) < 1e-9);
  refuse(() => g.autoriser({ ip: 'a' }), 503);
  assert.deepStrictEqual(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp') || f.endsWith('.verrou')), []);
  // Le registre redevient écrivable : rien n'est compté deux fois.
  g.debiter(0.1);
  assert.ok(Math.abs(g.depenseDuJour() - 1.2) < 1e-9);
});

test('garde : verrou pris ou abandonné : jamais volé, débit jamais perdu', () => {
  for (const age of [0, 60]) {
    const { registre, g } = registreNeuf({ attenteVerrouMs: 50 });
    g.debiter(0.2);
    const verrou = `${registre}.verrou`;
    fs.writeFileSync(verrou, '');
    const date = new Date(Date.now() - age * 1000);
    fs.utimesSync(verrou, date, date);
    g.debiter(0.3);
    assert.ok(fs.existsSync(verrou), 'verrou d’autrui laissé en place');
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(registre, 'utf8')), { '2026-12-02': 0.2 }, 'registre non touché sans le verrou');
    assert.ok(Math.abs(g.depenseDuJour() - 0.5) < 1e-9);
  }
});

test('garde : les débits annexes sont oubliés après les jours gardés', () => {
  const { dir, registre, g } = registreNeuf({ joursGardes: 2 });
  fs.writeFileSync(`${registre}.debit_2026-11-01_0.4_1-aa`, '');
  fs.writeFileSync(`${registre}.debit_2026-12-01_0.4_1-bb`, '');
  g.debiter(0.1);
  assert.deepStrictEqual(fs.readdirSync(dir).filter((f) => f.includes('.debit_')), ['claude-depenses.json.debit_2026-12-01_0.4_1-bb']);
});

test('jetonsEstimes : une image compte IMAGE_JETONS, pas la longueur de son base64', () => {
  const image = (n) => [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'A'.repeat(n) } }, { type: 'text', text: 'lis' }] }];
  const petite = claude.jetonsEstimes({}, image(10));
  const grosse = claude.jetonsEstimes({}, image(3000000));
  assert.strictEqual(grosse, petite);
  assert.ok(petite >= claude.IMAGE_JETONS && petite < claude.IMAGE_JETONS + 100, String(petite));
  // Le texte, lui, compte toujours.
  assert.ok(claude.jetonsEstimes({ system: 'x'.repeat(3000) }, image(10)) >= petite + 1000);
});
