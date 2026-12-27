'use strict';
// Porte avant commit (issue #646) : l'arbre testé est celui où le commit
// s'exécute, pas la copie principale de la session.

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { dossiersCommit, Irresoluble } = require('../.claude/hooks/dossier-commit');

const HOOK = path.join(__dirname, '..', '.claude', 'hooks', 'porte-avant-commit.sh').replace(/\\/g, '/');
const SANS_BASH = spawnSync('bash', ['-c', 'command -v jq && test -r "$0"', HOOK]).status !== 0
  && 'bash (Git Bash) ou jq absent';

const ENV = { HOME: '/home/moi' };
const d = (commande, cwd = '/session') => dossiersCommit(commande, cwd, ENV, () => true);

test('le délai du hook couvre la suite : expiré, il laisse passer le commit (issue #983)', () => {
  const { hooks } = require('../.claude/settings.json');
  const porte = hooks.PreToolUse.flatMap((h) => h.hooks).filter((h) => h.command.includes('porte-avant-commit.sh'));
  assert.strictEqual(porte.length, 1);
  assert.ok(porte[0].timeout >= 240, `délai de ${porte[0].timeout} s ; npm test en prenait 78 le 27/12/2026`);
});

test('sans cd, le commit se fait dans le cwd de la session', () => {
  assert.deepStrictEqual(d('git commit -m x'), ['/session']);
});

test('cd absolu ou relatif avant le commit', () => {
  assert.deepStrictEqual(d('cd /tmp/wt && git commit -m x'), ['/tmp/wt']);
  assert.deepStrictEqual(d('cd ../wt; git add -A; git commit -q -m x'), ['/wt']);
  assert.deepStrictEqual(d('cd ~/wt && git commit'), ['/home/moi/wt']);
});

test('variable affectée plus tôt dans la commande', () => {
  assert.deepStrictEqual(d('S=/tmp/s; cd $S/wt1961 && git commit -m x'), ['/tmp/s/wt1961']);
  assert.deepStrictEqual(d('S="/tmp/a b"; cd "${S}/wt" && git commit -m x'), ['/tmp/a b/wt']);
});

test('git -C, absolu ou relatif au dossier courant', () => {
  assert.deepStrictEqual(d('git -C /tmp/wt commit -m x'), ['/tmp/wt']);
  assert.deepStrictEqual(d('cd /tmp && git -C wt -c user.name=x commit'), ['/tmp/wt']);
});

test('le texte d\'un message ou d\'un here-document n\'est pas une commande', () => {
  const cmd = 'cd /tmp/wt && git commit -q -m "fix: cd /ailleurs && git commit" && cat <<\'E\'\ncd /faux\ngit commit\nE\necho fin';
  assert.deepStrictEqual(d(cmd), ['/tmp/wt']);
});

test('un sous-shell compte avec son cd, qui ne persiste pas après lui', () => {
  assert.deepStrictEqual(d('(cd /tmp/wt && git commit -m x)'), ['/tmp/wt']);
  assert.deepStrictEqual(d('(cd /a); git commit'), ['/session']);
  assert.deepStrictEqual(d('cd /a && (cd /b && true); git commit'), ['/a']);
});

test('--work-tree, --git-dir et options de cd', () => {
  assert.deepStrictEqual(d('git --git-dir=/w/.git --work-tree=/w commit'), ['/w']);
  assert.deepStrictEqual(d('git --work-tree /w commit'), ['/w']);
  assert.deepStrictEqual(d('git -C a -C b commit'), ['/session/a/b']);
  assert.deepStrictEqual(d('cd -- /a && git commit'), ['/a']);
  assert.deepStrictEqual(d('false && cd /a && git commit'), ['/a']);
});

test('plusieurs commits dans des dossiers différents', () => {
  assert.deepStrictEqual(d('cd /a && git commit -m x && cd /b && git commit -m y'), ['/a', '/b']);
});

test('un dossier qu\'on ne connaît qu\'en exécutant du code est refusé', () => {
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

test('un cd irrésoluble sans commit derrière ne gêne pas', () => {
  assert.deepStrictEqual(d('git commit -m x && cd $(mktemp -d)'), ['/session']);
  assert.deepStrictEqual(d('cd $INCONNUE; cd /tmp/wt && git commit'), ['/tmp/wt']);
});

test('une autre sous-commande de git n\'est pas un commit', () => {
  // Le hook ne s'arme que sur « git commit » dans le texte ; une forme non
  // reconnue retombe sur le dernier dossier connu, jamais sur rien.
  assert.deepStrictEqual(d('cd /tmp/wt && git log --grep "git commit"'), ['/tmp/wt']);
});

test('un dossier absent est refusé : le cd échouerait et le commit partirait ailleurs', () => {
  const absent = path.join(os.tmpdir(), 'porte-absent-' + process.pid);
  assert.throws(() => dossiersCommit(`cd ${absent}; git commit -m x`, os.tmpdir(), ENV), /introuvable/);
  assert.throws(() => dossiersCommit(`git -C ${absent} commit`, os.tmpdir(), ENV), /introuvable/);
  assert.deepStrictEqual(dossiersCommit(`cd ${os.tmpdir()} && git commit`, '/', ENV), [os.tmpdir()]);
});

// Le hook lui-même, sur deux dépôts jetables : l'un passe ses tests,
// l'autre les échoue. Seul le dossier du commit doit compter.
let racine;
before(() => {
  if (SANS_BASH) return;
  racine = fs.mkdtempSync(path.join(os.tmpdir(), 'porte-commit-'));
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
  const r = hook(`cd ${wt} && git commit -m x`);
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
  hook(`cd ${wt} && git commit -m x`);
  assert.ok(fs.existsSync(path.join(wt, 'data', 'base.sqlite')), 'data/ d\'un autre dépôt préservé');
});

test('le hook refuse un dossier irrésoluble, avec la raison', { skip: SANS_BASH }, () => {
  const r = hook('cd $(mktemp -d) && git commit -m x');
  assert.strictEqual(r.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(r.hookSpecificOutput.permissionDecisionReason, /substitution de commande/);
});
