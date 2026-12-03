'use strict';
// Workflow des récits Claude (story 41.9a, issue #668) : manuel, essai à
// blanc par défaut, secret confiné au lancement réel, job de rédaction en
// lecture seule, entrées jamais interpolées dans un script, résultat poussé
// sur une branche de travail — jamais main.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const WF = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'recits.yml'), 'utf8');
// Sans les commentaires (« # » en début de contenu de ligne).
const CODE = WF.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');

const job = (nom) => {
  const debut = CODE.indexOf(`\n  ${nom}:\n`);
  assert.ok(debut >= 0, `job « ${nom} » absent`);
  const suite = CODE.slice(debut + 1).search(/\n {2}[a-z_-]+:\n/);
  return suite < 0 ? CODE.slice(debut) : CODE.slice(debut, debut + 1 + suite);
};
const etapes = (j) => j.slice(j.indexOf('    steps:')).split(/\n {6}- /).slice(1).map((t) => `- ${t}`);
const etape = (j, nom) => {
  const e = etapes(j).find((t) => t.startsWith(`- name: ${nom}`));
  assert.ok(e, `étape « ${nom} » absente`);
  return e;
};

/** Corps de tous les `run:` (en ligne ou en bloc `|`), quel que soit le retrait. */
function scripts() {
  const out = [];
  const lignes = CODE.split('\n');
  for (let i = 0; i < lignes.length; i++) {
    const m = lignes[i].match(/^(\s*)(?:- )?run:\s*(.*)$/);
    if (!m) continue;
    if (!/^[|>]/.test(m[2])) {
      out.push(m[2]);
      continue;
    }
    const corps = [];
    while (i + 1 < lignes.length && (lignes[i + 1].trim() === '' || lignes[i + 1].search(/\S/) > m[1].length + (m[0].includes('- run') ? 2 : 0))) {
      corps.push(lignes[++i]);
    }
    out.push(corps.join('\n'));
  }
  return out;
}

test('déclenché seulement à la main', () => {
  const on = CODE.slice(CODE.indexOf('\non:'), CODE.indexOf('\npermissions:'));
  assert.match(on, /^ {2}workflow_dispatch:/m);
  assert.doesNotMatch(on, /^ {2}(push|pull_request\w*|schedule|workflow_run|issue\w*|repository_dispatch):/m);
});

test('essai à blanc par défaut, et il passe bien --dry-run', () => {
  assert.match(WF, /essai_a_blanc:\n(?: {8}.*\n)*? {8}type: boolean\n(?: {8}.*\n)*? {8}default: true\n/);
  const e = etape(job('rediger'), 'Essai à blanc');
  assert.match(e, /if: \$\{\{ inputs\.essai_a_blanc \}\}/);
  assert.match(e, /generate-recits\.js [^\n]*--dry-run/);
});

test('le secret n\'entre que dans l\'étape du lancement réel', () => {
  // Toute forme : secrets.X, secrets['X'], secrets: inherit, toJSON(secrets).
  assert.strictEqual(CODE.match(/\bsecrets\b/g).length, 1);
  const r = etape(job('rediger'), 'Lancement réel');
  assert.match(r, /ANTHROPIC_API_KEY: \$\{\{ secrets\.ANTHROPIC_API_KEY \}\}/);
  assert.match(r, /if: \$\{\{ !inputs\.essai_a_blanc \}\}/);
  assert.doesNotMatch(r, /--dry-run/);
});

test('permissions : rédaction en lecture seule sans jeton persisté, seul « pousser » écrit', () => {
  const perms = (t) => [...t.matchAll(/^ +([a-z-]+): (read|write|none)$/gm)].map((m) => `${m[1]}:${m[2]}`);
  assert.deepStrictEqual(perms(CODE), ['contents:read', 'contents:read', 'contents:write']);
  assert.deepStrictEqual(perms(job('rediger')), ['contents:read']);
  assert.deepStrictEqual(perms(job('pousser')), ['contents:write']);
  assert.match(job('rediger'), /actions\/checkout@\S+\n {8}with:\n {10}persist-credentials: false\n/);
  assert.doesNotMatch(job('pousser'), /npm (ci|install)|generate-recits/);
});

test('bash explicite (pipefail) : « | tee » ne masque pas un échec', () => {
  assert.match(CODE, /\ndefaults:\n {2}run:\n {4}shell: bash\n/);
  assert.doesNotMatch(CODE, /shell: (sh|bash -e \{0\})/);
});

test('aucune entrée interpolée dans un script', () => {
  const s = scripts();
  assert.ok(s.length >= 6, `${s.length} scripts trouvés`);
  for (const corps of s) assert.doesNotMatch(corps, /\$\{\{/, corps.split('\n')[0]);
});

test('la validation des entrées précède tout lancement', () => {
  const noms = etapes(job('rediger')).map((e) => (e.match(/^- name: (.*)/) || [])[1]).filter(Boolean);
  const v = noms.indexOf('Valider les entrées');
  assert.ok(v >= 0 && v < noms.indexOf('Essai à blanc') && v < noms.indexOf('Lancement réel (payant)'));
});

test('validation : refuse ce qui n\'est pas année ou année/étape, limite de 1 à 50, plafond de 0 à 20 $', () => {
  const script = etape(job('rediger'), 'Valider les entrées').split(/\n {8}run: \|\n/)[1].replace(/^ {10}/gm, '');
  const essai = (CIBLES, LIMITE, PLAFOND = '2', TYPE = 'etape') => {
    try {
      execFileSync('bash', ['-e', '-c', script], { env: { PATH: process.env.PATH, CIBLES, LIMITE, PLAFOND, TYPE }, stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  };
  assert.strictEqual(essai('1978', '10'), true);
  // Type de texte (#677, #678) : etape, edition ou col, rien d'autre.
  assert.strictEqual(essai('1978', '10', '2', 'edition'), true);
  assert.strictEqual(essai('1978', '10', '2', 'edition;id'), false);
  // Col (#678) : identifiants de fiche ou « cols », jamais une année.
  assert.strictEqual(essai('col-galibier cols', '10', '2', 'col'), true);
  assert.strictEqual(essai('17-tournants', '10', '2', 'col'), true, 'identifiant qui commence par un chiffre');
  assert.strictEqual(essai('col-galibier;id', '10', '2', 'col'), false);
  assert.strictEqual(essai('col-galibier\nid', '10', '2', 'col'), false);
  assert.strictEqual(essai('Col', '10', '2', 'col'), false);
  assert.strictEqual(essai('col-galibier', '10', '2', 'etape'), false);
  // Commune (#679) : même motif que les cols.
  assert.strictEqual(essai('pau communes bordeaux-44p84-m0p58', '10', '2', 'commune'), true);
  assert.strictEqual(essai('pau;id', '10', '2', 'commune'), false);
  // Comparaison (#680) : des années.
  assert.strictEqual(essai('1979 1980', '10', '2', 'comparaison'), true);
  assert.strictEqual(essai('col-galibier', '10', '2', 'comparaison'), false);
  assert.strictEqual(essai('1978/1a 1979/22', '50'), true);
  // Récits périmés (#672) : le mot seul, rien d'autre.
  assert.strictEqual(essai('perimes', '10'), true);
  assert.strictEqual(essai('perimes 1978', '10'), false);
  assert.strictEqual(essai('perimes;id', '10'), false);
  assert.strictEqual(essai('perimes\nid', '10'), false);
  assert.strictEqual(essai('1978\necho x', '10'), false, 'seconde ligne');
  assert.strictEqual(essai('1978;id', '10'), false);
  assert.strictEqual(essai('*', '10'), false);
  assert.strictEqual(essai('1978', '51'), false);
  assert.strictEqual(essai('1978', '0'), false);
  assert.strictEqual(essai('1978', 'a[$(id)]'), false, 'évaluation arithmétique');
  // Plafond de dépense (harnais, #689).
  assert.strictEqual(essai('1978', '10', '0.5'), true);
  assert.strictEqual(essai('1978', '10', '20'), true);
  assert.strictEqual(essai('1978', '10', '20.01'), false);
  assert.strictEqual(essai('1978', '10', '0'), false);
  assert.strictEqual(essai('1978', '10', '2;id'), false);
  assert.strictEqual(essai('1978', '10', '2\n3'), false);
});

test('cible « perimes » traduite en --perimes, les autres passées telles quelles, dans les deux lancements (#672)', () => {
  for (const nom of ['Essai à blanc', 'Lancement réel (payant)']) {
    const run = etape(job('rediger'), nom).split(/\n {8}run: \|\n/)[1].replace(/^ {10}/gm, '');
    // Le type (#677) passe en premier, par l'environnement validé.
    assert.match(run, /node scripts\/generate-recits\.js --type "\$TYPE" "\$@"/, nom);
    const cmd = run.replace(/node scripts\/generate-recits\.js --type "\$TYPE" "\$@"[^\n]*/, 'printf "%s|" "$@"');
    const out = (CIBLES, LOT = 'false') => execFileSync('bash', ['-c', cmd], { env: { PATH: process.env.PATH, CIBLES, LOT }, encoding: 'utf8' });
    assert.strictEqual(out('perimes'), '--perimes|', nom);
    assert.strictEqual(out('1978 1979/5'), '1978|1979/5|', nom);
    // Lot (#674) : --batch seulement si la case est cochée.
    assert.strictEqual(out('1978', 'true'), '1978|--batch|', nom);
    assert.strictEqual(out('perimes', 'true'), '--perimes|--batch|', nom);
    assert.strictEqual(out('1978', 'vrai'), '1978|', nom);
  }
});

test('lot : case à cocher, décochée par défaut, passée par l’environnement (#674)', () => {
  assert.match(CODE, /\n {6}lot:\n {8}description: [^\n]*\n {8}type: boolean\n {8}default: false\n/);
  assert.match(job('rediger'), /\n {6}LOT: \$\{\{ inputs\.lot \}\}\n/);
  // Délai du job au-delà de l'attente maximale de la passerelle (5 h).
  const t = Number((job('rediger').match(/\n {4}timeout-minutes: (\d+)\n/) || [])[1]);
  assert.ok(t > 300 && t < 360, `timeout-minutes ${t}`);
});

test('le plafond de dépense est passé aux deux lancements', () => {
  for (const nom of ['Essai à blanc', 'Lancement réel']) assert.match(etape(job('rediger'), nom), /--plafond "\$PLAFOND"/);
});

test('récits payés conservés même sur échec, puis poussés sur une branche de travail', () => {
  const garde = etape(job('rediger'), 'Conserver les récits');
  assert.match(garde, /if: \$\{\{ always\(\) && !inputs\.essai_a_blanc \}\}/);
  assert.match(garde, /stage_narratives\.json/);
  assert.match(job('pousser'), /needs: rediger\n/);
  assert.match(job('pousser'), /if: \$\{\{ !cancelled\(\) && !inputs\.essai_a_blanc \}\}/);
  const p = etape(job('pousser'), 'Pousser les récits');
  assert.match(p, /branche="recits\/lancement-\$\{GITHUB_RUN_ID\}-\$\{GITHUB_RUN_ATTEMPT\}"/);
  // Un fichier par type de texte (#677), seuls ceux qui ont changé.
  assert.match(p, /for f in stage_narratives\.json edition_narratives\.json col_narratives\.json commune_narratives\.json comparison_narratives\.json; do/);
  assert.match(p, /\n {10}git add "\$\{changes\[@\]\}"\n/);
  assert.match(garde, /edition_narratives\.json/);
  assert.match(garde, /col_narratives\.json/);
  assert.match(garde, /commune_narratives\.json/);
  assert.match(garde, /comparison_narratives\.json/);
  assert.match(p, /\n {10}git push origin "\$branche"\n/);
  assert.strictEqual(CODE.match(/git (add|push)/g).length, 2, 'un seul add, un seul push');
  assert.doesNotMatch(CODE, /--force|\+refs|\bmain\b/);
});

// #677 : l'étape « pousser », exécutée dans un dépôt temporaire — un fichier
// de récits modifié et un nouveau (edition_narratives.json, jamais suivi)
// sont tous deux ajoutés ; rien si rien n'a changé.
test('pousser : chaque fichier de récits changé, nouveau compris', () => {
  const os = require('os');
  const fs = require('fs');
  const path = require('path');
  const p = etape(job('pousser'), 'Pousser les récits').split(/\n {8}run: \|\n/)[1].replace(/^ {10}/gm, '')
    .replace('git push origin "$branche"', 'git show --stat --format= HEAD > poussé.txt');
  const essai = (prepare) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ef-pousser-'));
    const git = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'pipe' });
    fs.mkdirSync(path.join(dir, 'pipeline/data'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'pipeline/data/stage_narratives.json'), '{"narratives":{}}\n');
    git('init', '-q'); git('-c', 'user.name=t', '-c', 'user.email=t@t', 'add', '.'); git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'base');
    fs.mkdirSync(path.join(dir, 'artefact/pipeline/data'), { recursive: true });
    prepare(path.join(dir, 'artefact/pipeline/data'));
    const out = execFileSync('bash', ['-e', '-c', p], { cwd: dir, env: { PATH: process.env.PATH, GITHUB_RUN_ID: '1', GITHUB_RUN_ATTEMPT: '1', GITHUB_STEP_SUMMARY: path.join(dir, 'resume.md'), TYPE: 'edition', CIBLES: '1978', LIMITE: '1' }, encoding: 'utf8' });
    const pousse = fs.existsSync(path.join(dir, 'poussé.txt')) ? fs.readFileSync(path.join(dir, 'poussé.txt'), 'utf8') : '';
    fs.rmSync(dir, { recursive: true, force: true });
    return { out, pousse };
  };
  const deux = essai((a) => {
    fs.writeFileSync(path.join(a, 'stage_narratives.json'), '{"narratives":{"1978":{}}}\n');
    fs.writeFileSync(path.join(a, 'edition_narratives.json'), '{"narratives":{"1978":{}}}\n');
  });
  assert.match(deux.pousse, /stage_narratives\.json/);
  assert.match(deux.pousse, /edition_narratives\.json/);
  const rien = essai((a) => fs.writeFileSync(path.join(a, 'stage_narratives.json'), '{"narratives":{}}\n'));
  assert.match(rien.out, /Aucun récit nouveau/);
  assert.strictEqual(rien.pousse, '');
});
