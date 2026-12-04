'use strict';
// Workflow de lecture des profils (issue #759) : manuel, essai à blanc par
// défaut, secret confiné au lancement réel (contrôlé aussi par le harnais),
// job de lecture en lecture seule, entrées validées et jamais interpolées
// dans un script, poussée sur une branche de travail seulement.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const WF = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'lecture-profil.yml'), 'utf8');
const CODE = WF.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
// Étapes de chaque job, découpées job par job : la dernière étape d'un job ne
// doit pas emporter l'en-tête du suivant.
const jobs = CODE.slice(CODE.indexOf('\njobs:')).split(/\n {2}(?=[a-z_-]+:\n)/).slice(1);
const etapes = jobs.flatMap((j) => j.split(/\n {6}- /).slice(1));
const etape = (nom) => {
  const e = etapes.find((t) => t.startsWith(`name: ${nom}`));
  assert.ok(e, `étape « ${nom} » absente`);
  return e;
};
const script = (nom) => etape(nom).split(/\n {8}run: \|\n/)[1].replace(/^ {10}/gm, '');

test('essai à blanc par défaut, sans secret ; poussée sur lectures/…, jamais sur main', () => {
  assert.match(CODE, /essai_a_blanc:\n(?: {8}.*\n)*? {8}default: true/);
  assert.match(etape('Essai à blanc'), /--dry-run/);
  assert.doesNotMatch(etape('Essai à blanc'), /secrets/);
  const pousser = script('Pousser les lectures sur une branche de travail');
  assert.match(pousser, /branche="lectures\/lancement-/);
  assert.doesNotMatch(pousser, /\bmain\b/);
});

test('aucune entrée interpolée dans un script', () => {
  for (const e of etapes) {
    const run = e.split(/\n {8}run: /)[1];
    if (run) assert.doesNotMatch(run, /\$\{\{/, e.split('\n')[0]);
  }
});

test('validation : année, étapes, modèle d\'URL des profils, plafond de 0 à 20 $ ; elle précède tout téléchargement', () => {
  const noms = etapes.map((e) => (e.match(/^name: (.*)/) || [])[1]);
  const v = noms.indexOf('Valider les entrées');
  assert.ok(v >= 0 && v < noms.indexOf('Télécharger et agrandir les images'));
  const s = script('Valider les entrées');
  const essai = (ANNEE, ETAPES = '', MODELE_URL = '', PLAFOND = '2') => {
    try {
      execFileSync('bash', ['-e', '-c', s], { env: { PATH: process.env.PATH, ANNEE, ETAPES, MODELE_URL, PLAFOND }, stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  };
  assert.strictEqual(essai('1958'), true);
  assert.strictEqual(essai('1958', '1 2 10a'), true);
  assert.strictEqual(essai('1957', '3', 'https://www.ledicodutour.com/images/cartes_etapes/1957_1966/1957/57_{n}.jpg', '20'), true);
  assert.strictEqual(essai('58'), false);
  assert.strictEqual(essai('1958', '1;id'), false);
  assert.strictEqual(essai('1958', '1  2'), false);
  assert.strictEqual(essai('1958', '', 'https://exemple.org/57_{n}.jpg'), false);
  assert.strictEqual(essai('1958', '', 'https://www.ledicodutour.com/x/57.jpg'), false);
  assert.strictEqual(essai('1958', '', 'https://www.ledicodutour.com/$(id)/57_{n}.jpg'), false);
  assert.strictEqual(essai('1958', '', '', '20.01'), false);
  assert.strictEqual(essai('1958', '', '', '0'), false);
});

test('le lancement réel garde la boucle hors d\'un tube : un échec de lecture fait échouer l\'étape', () => {
  const s = script('Lancement réel (payant)');
  assert.match(s, /exec > >\(tee journal\.txt\) 2>&1/);
  assert.match(s, /exit "\$echec"/);
  assert.doesNotMatch(s, /done < sources\.txt[^\n]*\|/);
});

test('le résumé neutralise une clôture de bloc venue du modèle', () => {
  const s = script('Résumé');
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'lecture-resume-'));
  try {
    fs.writeFileSync(path.join(dir, 'journal.txt'), 'avant\n```\n# injecté\n');
    const sortie = path.join(dir, 'resume.md');
    execFileSync('bash', ['-c', s], { cwd: dir, env: { PATH: process.env.PATH, GITHUB_STEP_SUMMARY: sortie } });
    assert.strictEqual((fs.readFileSync(sortie, 'utf8').match(/```/g) || []).length, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
