'use strict';
// Porte avant commit (issue #646) : l'arbre testé est celui où le commit
// s'exécute, pas la copie principale de la session.

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ANALYSEUR = path.join(__dirname, '..', '.claude', 'hooks', 'dossier-commit.js');

/** L'analyseur avec les règles de chemins `chemins` (celles de la machine,
 * ou path.win32 pour rejouer Windows sous Linux). */
function charger(chemins) {
  const module_ = { exports: {} };
  const source = fs.readFileSync(ANALYSEUR, 'utf8').replace(/^#!.*/, '');
  new Function('require', 'module', source)((n) => (n === 'path' ? chemins : require(n)), module_);
  return module_.exports;
}

/** Un chemin tel qu'on l'écrit dans une commande Bash : sans guillemets, bash
 * mange les « \\ » d'un chemin Windows (`C:\\Users\\x` devient `C:Usersx`), et
 * le hook lit la commande comme lui. Entre apostrophes, avec des « / » là où
 * « \\ » sépare les dossiers. */
function versBash(p, sep = path.sep) {
  return `'${p.split(sep).join('/').replace(/'/g, "'\\''")}'`;
}

const HOOK = path.join(__dirname, '..', '.claude', 'hooks', 'porte-avant-commit.sh').replace(/\\/g, '/');
const SANS_BASH = spawnSync('bash', ['-c', 'command -v jq && test -r "$0"', HOOK]).status !== 0
  && 'bash (Git Bash) ou jq absent';

const ENV = { HOME: '/home/moi' };

test('le délai du hook couvre la suite : expiré, il laisse passer le commit (issue #983)', () => {
  const { hooks } = require('../.claude/settings.json');
  const porte = hooks.PreToolUse.flatMap((h) => h.hooks).filter((h) => h.command.includes('porte-avant-commit.sh'));
  assert.strictEqual(porte.length, 1);
  assert.ok(porte[0].timeout >= 240, `délai de ${porte[0].timeout} s ; npm test en prenait 78 le 27/12/2026`);
});

for (const [suffixe, chemins] of [['', path], [' (chemins Windows)', path.win32]]) {
  const { dossiersCommit, Irresoluble } = charger(chemins);
  const d = (commande, cwd = '/session') => dossiersCommit(commande, cwd, ENV, () => true);
  const R = (...liste) => liste.map((p) => chemins.resolve(p));
  const cas = (titre, fn) => test(titre + suffixe, fn);
  // Existence sur le vrai disque, même avec les chemins de Windows simulés.
  const existe = chemins === path ? undefined : (p) => fs.existsSync(p.split(chemins.sep).join('/'));

  cas('sans cd, le commit se fait dans le cwd de la session', () => {
    assert.deepStrictEqual(d('git commit -m x'), R('/session'));
  });

  cas('cd absolu ou relatif avant le commit', () => {
    assert.deepStrictEqual(d('cd /tmp/wt && git commit -m x'), R('/tmp/wt'));
    assert.deepStrictEqual(d('cd ../wt; git add -A; git commit -q -m x'), R('/wt'));
    assert.deepStrictEqual(d('cd ~/wt && git commit'), R('/home/moi/wt'));
  });

  cas('variable affectée plus tôt dans la commande', () => {
    assert.deepStrictEqual(d('S=/tmp/s; cd $S/wt1961 && git commit -m x'), R('/tmp/s/wt1961'));
    assert.deepStrictEqual(d('S="/tmp/a b"; cd "${S}/wt" && git commit -m x'), R('/tmp/a b/wt'));
  });

  cas('git -C, absolu ou relatif au dossier courant', () => {
    assert.deepStrictEqual(d('git -C /tmp/wt commit -m x'), R('/tmp/wt'));
    assert.deepStrictEqual(d('cd /tmp && git -C wt -c user.name=x commit'), R('/tmp/wt'));
  });

  cas('le texte d\'un message ou d\'un here-document n\'est pas une commande', () => {
    const cmd = 'cd /tmp/wt && git commit -q -m "fix: cd /ailleurs && git commit" && cat <<\'E\'\ncd /faux\ngit commit\nE\necho fin';
    assert.deepStrictEqual(d(cmd), R('/tmp/wt'));
  });

  cas('un sous-shell compte avec son cd, qui ne persiste pas après lui', () => {
    assert.deepStrictEqual(d('(cd /tmp/wt && git commit -m x)'), R('/tmp/wt'));
    assert.deepStrictEqual(d('(cd /a); git commit'), R('/session'));
    assert.deepStrictEqual(d('cd /a && (cd /b && true); git commit'), R('/a'));
  });

  cas('--work-tree, --git-dir et options de cd', () => {
    assert.deepStrictEqual(d('git --git-dir=/w/.git --work-tree=/w commit'), R('/w'));
    assert.deepStrictEqual(d('git --work-tree /w commit'), R('/w'));
    assert.deepStrictEqual(d('git -C a -C b commit'), R('/session/a/b'));
    assert.deepStrictEqual(d('cd -- /a && git commit'), R('/a'));
    assert.deepStrictEqual(d('false && cd /a && git commit'), R('/a'));
  });

  cas('plusieurs commits dans des dossiers différents', () => {
    assert.deepStrictEqual(d('cd /a && git commit -m x && cd /b && git commit -m y'), R('/a', '/b'));
  });

  cas('un dossier qu\'on ne connaît qu\'en exécutant du code est refusé', () => {
    for (const cmd of [
      'cd $(git rev-parse --show-toplevel) && git commit',
      'cd `pwd`/wt && git commit',
      'cd $INCONNUE && git commit',
      'cd - && git commit',
      'S=$(mktemp -d); cd $S && git commit',
      'git -C "$INCONNUE" commit',
      // relecture adverse du 01/12/2026 : formes que bash lit autrement
      'bash -c "cd /w && git commit -m x"',
      'env git -C /b commit',
      'cd /a && git commit -m 1; cd /b && env git commit -m 2',
      'git --git-dir=/w/.git commit',
      'GIT_WORK_TREE=/w git commit',
      'cd ~autre/x && git commit',
      'cd /a/*/ && git commit',
      'cd /a{b,c} && git commit',
      'false && cd /a; git commit',
      'test -d /a || cd /b; git commit',
    ]) {
      assert.throws(() => d(cmd), Irresoluble, cmd);
    }
  });

  cas('un cd irrésoluble sans commit derrière ne gêne pas', () => {
    assert.deepStrictEqual(d('git commit -m x && cd $(mktemp -d)'), R('/session'));
    assert.deepStrictEqual(d('cd $INCONNUE; cd /tmp/wt && git commit'), R('/tmp/wt'));
  });

  cas('une autre sous-commande de git n\'est pas un commit', () => {
    // Le hook ne s'arme que sur « git commit » dans le texte ; une forme non
    // reconnue retombe sur le dernier dossier connu, jamais sur rien.
    assert.deepStrictEqual(d('cd /tmp/wt && git log --grep "git commit"'), R('/tmp/wt'));
  });

  cas('un dossier absent est refusé : le cd échouerait et le commit partirait ailleurs', () => {
    const absent = path.join(os.tmpdir(), 'porte-absent-' + process.pid);
    assert.throws(() => dossiersCommit(`cd ${versBash(absent)}; git commit -m x`, os.tmpdir(), ENV, existe), /introuvable/);
    assert.throws(() => dossiersCommit(`git -C ${versBash(absent)} commit`, os.tmpdir(), ENV, existe), /introuvable/);
    assert.deepStrictEqual(dossiersCommit(`cd ${versBash(os.tmpdir())} && git commit`, '/', ENV, existe), R(os.tmpdir()));
  });
}

test('chemin Windows : lu quand il est écrit comme Bash l\'attend, refusé sinon', () => {
  const { dossiersCommit } = charger(path.win32);
  const wt = 'C:\\Users\\Jean Dupré\\wt';
  const existe = (p) => p === wt;
  assert.deepStrictEqual(dossiersCommit(`cd ${versBash(wt, '\\')} && git commit`, 'C:\\s', ENV, existe), [wt]);
  assert.deepStrictEqual(dossiersCommit(`git -C "${wt}" commit`, 'C:\\s', ENV, existe), [wt]);
  // Sans guillemets, bash irait ailleurs : la porte refuse toujours.
  assert.throws(() => dossiersCommit('cd C:\\Users\\wt && git commit', 'C:\\s', ENV, existe), /introuvable/);
});

// Le hook lui-même, sur deux dépôts jetables : l'un passe ses tests,
// l'autre les échoue. Seul le dossier du commit doit compter.
let racine;
before(() => {
  if (SANS_BASH) return;
  // Une espace, et sous Linux un « \\ » dans le nom : un chemin écrit sans
  // guillemets dans la commande échoue ici comme sous Windows.
  racine = fs.mkdtempSync(path.join(os.tmpdir(), path.sep === '/' ? 'porte \\commit-' : 'porte commit-'));
  for (const [nom, code] of [['session', 0], ['worktree', 1]]) {
    const dir = path.join(racine, nom);
    fs.mkdirSync(dir);
    execFileSync('git', ['init', '-q'], { cwd: dir });
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
      scripts: {
        test: `node -e "require('fs').writeFileSync('teste', '1'); process.exit(${code})"`,
        lint: 'node -e ""',
      },
    }));
  }
});
after(() => {
  if (racine) fs.rmSync(racine, { recursive: true, force: true });
});

function hook(commande) {
  const sortie = execFileSync('bash', [HOOK], {
    cwd: path.join(racine, 'session'),
    input: JSON.stringify({ cwd: path.join(racine, 'session'), tool_input: { command: commande } }),
    encoding: 'utf8',
  });
  return sortie.trim() ? JSON.parse(sortie) : {};
}

test('le hook teste le worktree où le commit s\'exécute, pas la session', { skip: SANS_BASH }, () => {
  const wt = path.join(racine, 'worktree');
  fs.rmSync(path.join(racine, 'session', 'teste'), { force: true });
  const r = hook(`cd ${versBash(wt)} && git commit -m x`);
  assert.strictEqual(r.hookSpecificOutput && r.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(r.hookSpecificOutput.permissionDecisionReason, /npm test en échec/);
  assert.ok(fs.existsSync(path.join(wt, 'teste')), 'les tests du worktree ont tourné');
  assert.ok(!fs.existsSync(path.join(racine, 'session', 'teste')), 'la session n\'a pas été testée');
});

test('le hook laisse passer un commit dans la session verte', { skip: SANS_BASH }, () => {
  const r = hook('git commit -m x');
  assert.match(r.systemMessage, /au vert/);
});

test('le hook ne vide data/ que dans un dépôt ÉtapeForge où data/ est ignoré', { skip: SANS_BASH }, () => {
  const wt = path.join(racine, 'worktree');
  fs.mkdirSync(path.join(wt, 'data'), { recursive: true });
  fs.writeFileSync(path.join(wt, 'data', 'base.sqlite'), 'x');
  hook(`cd ${versBash(wt)} && git commit -m x`);
  assert.ok(fs.existsSync(path.join(wt, 'data', 'base.sqlite')), 'data/ d\'un autre dépôt préservé');
});

test('le hook refuse un dossier irrésoluble, avec la raison', { skip: SANS_BASH }, () => {
  const r = hook('cd $(mktemp -d) && git commit -m x');
  assert.strictEqual(r.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(r.hookSpecificOutput.permissionDecisionReason, /substitution de commande/);
});
