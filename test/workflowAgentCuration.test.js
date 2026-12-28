'use strict';
// Workflow de l'agent de curation (issue #676) : manuel, essai à blanc par
// défaut, secret confiné au lancement réel (contrôlé aussi par le harnais),
// job en lecture seule, entrées validées et jamais interpolées dans un
// script, aucune écriture dans le dépôt.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const WF = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'agent-curation.yml'), 'utf8');
const CODE = WF.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
const etapes = CODE.slice(CODE.indexOf('    steps:')).split(/\n {6}- /).slice(1);
const etape = (nom) => {
  const e = etapes.find((t) => t.startsWith(`name: ${nom}`));
  assert.ok(e, `étape « ${nom} » absente`);
  return e;
};

test('essai à blanc par défaut, aucun droit d’écriture, aucun push', () => {
  assert.match(CODE, /essai_a_blanc:\n(?: {8}.*\n)*? {8}default: true/);
  assert.doesNotMatch(CODE, /contents: write|git push|pull-requests:/);
  assert.match(etape('Essai à blanc'), /--dry-run/);
  assert.doesNotMatch(etape('Essai à blanc'), /secrets/);
});

test('aucune entrée interpolée dans un script', () => {
  for (const e of etapes) {
    const run = e.split(/\n {8}run: /)[1];
    if (run) assert.doesNotMatch(run, /\$\{\{/, e.split('\n')[0]);
  }
});

test('validation : année, étape, plafond de 0 à 5 $ ; elle précède tout lancement', () => {
  const noms = etapes.map((e) => (e.match(/^name: (.*)/) || [])[1]);
  const v = noms.indexOf('Valider les entrées');
  assert.ok(v >= 0 && v < noms.indexOf('Essai à blanc') && v < noms.indexOf('Lancement réel (payant)'));
  const script = etape('Valider les entrées').split(/\n {8}run: \|\n/)[1].replace(/^ {10}/gm, '');
  const essai = (ANNEE, ETAPE, PLAFOND = '1', QUESTION = '') => {
    try {
      execFileSync('bash', ['-e', '-c', script], { env: { PATH: process.env.PATH, ANNEE, ETAPE, PLAFOND, QUESTION }, stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  };
  assert.strictEqual(essai('1992', '13'), true);
  assert.strictEqual(essai('1978', '1a', '0.5'), true);
  assert.strictEqual(essai('92', '13'), false);
  assert.strictEqual(essai('1992\nid', '13'), false);
  assert.strictEqual(essai('1992', '13;id'), false);
  assert.strictEqual(essai('1992', '$(id)'), false);
  assert.strictEqual(essai('1992', '13', '5.01'), false);
  assert.strictEqual(essai('1992', '13', '0'), false);
  assert.strictEqual(essai('1992', '13', '1;id'), false);
  // Une question dispense de l'année et de l'étape, pas du plafond.
  assert.strictEqual(essai('', '', '0.5', 'Le Tour à Pau ?'), true);
  assert.strictEqual(essai('', '', '9', 'Le Tour à Pau ?'), false);
  assert.strictEqual(essai('', '', '1', 'x'.repeat(501)), false);
  assert.strictEqual(essai('', ''), false);
});

test('le résumé neutralise une clôture de bloc venue du modèle', () => {
  const script = etape('Résumé').split(/\n {8}run: \|\n/)[1].replace(/^ {10}/gm, '');
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'agent-resume-'));
  try {
    fs.writeFileSync(path.join(dir, 'journal.txt'), 'avant\n```\n# injecté\n');
    const sortie = path.join(dir, 'resume.md');
    execFileSync('bash', ['-c', script], { cwd: dir, env: { PATH: process.env.PATH, GITHUB_STEP_SUMMARY: sortie } });
    const md = fs.readFileSync(sortie, 'utf8');
    assert.strictEqual((md.match(/```/g) || []).length, 2, md);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('la question ne part que par l’environnement, au même script que la commande', () => {
  for (const nom of ['Essai à blanc', 'Lancement réel (payant)']) {
    assert.match(etape(nom), /node scripts\/demander\.js "\$QUESTION" --plafond "\$PLAFOND"/);
  }
});
