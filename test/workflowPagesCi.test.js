'use strict';
// pages.yml et ci.yml (#1112) : le site publié n'est jamais plus ancien que
// main, la CI est en lecture seule et chaque job a un délai.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

// Sans les commentaires (« # » en début de contenu de ligne).
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', f), 'utf8')
  .split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
const PAGES = lire('pages.yml');
const CI = lire('ci.yml');

const jobs = (yml) => Object.fromEntries(yml.slice(yml.indexOf('\njobs:\n') + 7).split(/\n(?= {2}[\w-]+:\n)/)
  .map((t) => [/^\s*([\w-]+):/.exec(t)[1], t]));
const etapes = (j) => j.slice(j.indexOf('    steps:')).split(/\n {6}- /).slice(1);
const rang = (j, motif) => {
  const i = etapes(j).findIndex((e) => motif.test(e));
  assert.ok(i >= 0, `étape ${motif} absente`);
  return i;
};
const script = (e) => e.split(/\n {8}run: \|\n/)[1].replace(/^ {10}/gm, '');

test('run long : tête de main reprise après la sauvegarde du cache, avant la construction', () => {
  const { build } = jobs(PAGES);
  const reprise = rang(build, /^name: Reprendre la tête de main/);
  assert.ok(rang(build, /actions\/cache\/save@/) < reprise);
  assert.ok(reprise < rang(build, /^name: Noter le commit construit/));
  assert.ok(rang(build, /^name: Noter le commit construit/) < rang(build, /build:site/));
  const e = etapes(build)[reprise];
  assert.match(e, /if: \$\{\{ github\.event_name == 'workflow_dispatch' && \(inputs\.full \|\| inputs\.reprise\) \}\}/);
  assert.match(e, /npm ci/);
  assert.match(build, /\n {4}outputs:\n {6}sha: \$\{\{ steps\.construit\.outputs\.sha \}\}/);
});

test('run long : le code avance à la tête de main, data/ ne bouge pas', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ef-pages-'));
  const amont = path.join(dir, 'amont');
  const copie = path.join(dir, 'copie');
  const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
  try {
    fs.mkdirSync(amont);
    git(amont, 'init', '-q', '-b', 'main');
    const poser = (v) => {
      fs.writeFileSync(path.join(amont, 'code.txt'), v);
      fs.writeFileSync(path.join(amont, '.gitignore'), '/data/\n');
      git(amont, 'add', '-A');
      git(amont, 'commit', '-qm', v);
      return git(amont, 'rev-parse', 'HEAD');
    };
    poser('ancien');
    git(dir, 'clone', '-q', '--depth=1', `file://${amont}`, copie);
    fs.mkdirSync(path.join(copie, 'data'));
    fs.writeFileSync(path.join(copie, 'data', 'base'), 'calculé');
    const tete = poser('récent');
    const { build } = jobs(PAGES);
    const corps = script(etapes(build)[rang(build, /^name: Reprendre la tête de main/)]).replace('npm ci', ':');
    execFileSync('bash', ['-e', '-c', corps], { cwd: copie, stdio: 'pipe' });
    assert.strictEqual(git(copie, 'rev-parse', 'HEAD'), tete);
    assert.strictEqual(fs.readFileSync(path.join(copie, 'code.txt'), 'utf8'), 'récent');
    assert.strictEqual(fs.readFileSync(path.join(copie, 'data', 'base'), 'utf8'), 'calculé');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('déploiement : un groupe commun à tous les modes, sans annulation', () => {
  const { deploy } = jobs(PAGES);
  assert.match(deploy, /\n {4}concurrency:\n {6}group: pages-deploiement\n {6}cancel-in-progress: false\n/);
});

test('déploiement : seulement si le commit construit est la tête de main', () => {
  const { deploy } = jobs(PAGES);
  const garde = rang(deploy, /^name: Vérifier que le site construit/);
  const publie = rang(deploy, /actions\/deploy-pages@/);
  assert.ok(garde < publie);
  assert.match(etapes(deploy)[publie], /if: \$\{\{ steps\.tete\.outputs\.publier == 'true' \}\}/);
  assert.match(etapes(deploy)[garde], /CONSTRUIT: \$\{\{ needs\.build\.outputs\.sha \}\}/);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ef-tete-'));
  try {
    // Faux `gh` : rend la tête de main, ou échoue.
    fs.writeFileSync(path.join(dir, 'gh'), '#!/bin/sh\n[ -n "$TETE" ] || exit 1\necho "$TETE"\n', { mode: 0o755 });
    const essai = (TETE) => {
      const sortie = path.join(dir, 'sortie');
      fs.writeFileSync(sortie, '');
      execFileSync('bash', ['-e', '-c', script(etapes(deploy)[garde])], {
        env: { PATH: `${dir}:${process.env.PATH}`, TETE, CONSTRUIT: 'aaa', DEPOT: 'x/y', GITHUB_OUTPUT: sortie }, stdio: 'pipe',
      });
      return fs.readFileSync(sortie, 'utf8').trim();
    };
    assert.strictEqual(essai('aaa'), 'publier=true');
    assert.strictEqual(essai('bbb'), 'publier=false');
    assert.throws(() => essai(''), 'tête illisible : échec, pas une publication');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('pages.yml : ni permission ni déclencheur ajoutés', () => {
  assert.deepStrictEqual([...PAGES.matchAll(/^ +([a-z-]+): (read|write|none)$/gm)].map((m) => `${m[1]}:${m[2]}`),
    ['contents:read', 'pages:write', 'id-token:write']);
  const on = PAGES.slice(PAGES.indexOf('\non:'), PAGES.indexOf('\npermissions:'));
  assert.deepStrictEqual([...on.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]), ['push', 'workflow_dispatch']);
  assert.doesNotMatch(PAGES, /git push/);
});

test('ci.yml : lecture seule, un délai par job, noms des contrôles requis inchangés', () => {
  assert.match(CI, /\npermissions:\n {2}contents: read\n/);
  assert.strictEqual(CI.match(/permissions:/g).length, 1);
  const j = jobs(CI);
  assert.deepStrictEqual(Object.keys(j), ['test', 'lint', 'e2e', 'docker']);
  for (const [nom, corps] of Object.entries(j)) {
    const t = Number((/\n {4}timeout-minutes: (\d+)\n/.exec(corps) || [])[1]);
    assert.ok(t >= 10 && t <= 60, `${nom} : ${t}`);
    assert.doesNotMatch(corps, /\n {4}name:/, `${nom} : un nom changerait le contrôle requis`);
  }
});
