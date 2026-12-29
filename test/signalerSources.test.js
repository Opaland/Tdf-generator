'use strict';
// Issue ouverte par les sondes planifiées (story 41.3d) : `gh` est injecté,
// aucun appel réseau.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { signaler, titre, ROBOT } = require('../scripts/signaler-sources');

const base = { sonde: 'Démo en ligne', fichier: 'demo-online.yml', depot: 'o/d', url: 'https://github.com/o/d/actions/runs/1' };
function api(issues) {
  const appels = [];
  const f = (args, corps) => {
    if (args.length === 1) return issues;
    appels.push([args[1], args[2], corps]);
    return {};
  };
  return Object.assign(f, { appels });
}
const issue = (extra = {}) => ({ number: 7, title: titre(base.sonde), user: { login: ROBOT }, ...extra });

test('échec sans issue ouverte : une issue, avec le lien du lancement et une taille', () => {
  const a = api([issue({ title: titre('Autre sonde') })]);
  signaler({ ...base, resultat: 'failure' }, a);
  assert.strictEqual(a.appels.length, 1);
  const [verbe, chemin, corps] = a.appels[0];
  assert.deepStrictEqual([verbe, chemin, corps.title, corps.labels], ['POST', 'repos/o/d/issues', titre(base.sonde), ['taille:S']]);
  assert.ok(corps.body.includes(base.url));
});

test('échec qui dure : rien de plus qu\'une issue', () => {
  const a = api([issue()]);
  assert.strictEqual(signaler({ ...base, resultat: 'failure' }, a).action, 'rien');
  assert.deepStrictEqual(a.appels, []);
});

test('retour au vert : l\'issue du robot est commentée puis fermée', () => {
  const a = api([issue()]);
  signaler({ ...base, resultat: 'success' }, a);
  assert.deepStrictEqual(a.appels.map((x) => x.slice(0, 2)), [['POST', 'repos/o/d/issues/7/comments'], ['PATCH', 'repos/o/d/issues/7']]);
  assert.strictEqual(a.appels[1][2].state, 'closed');
});

test('une issue de même titre écrite par quelqu\'un d\'autre n\'est ni fermée ni prise pour la nôtre', () => {
  const autre = issue({ user: { login: 'quelquun' } });
  const vert = api([autre]);
  signaler({ ...base, resultat: 'success' }, vert);
  assert.deepStrictEqual(vert.appels, []);
  const rouge = api([autre]);
  assert.strictEqual(signaler({ ...base, resultat: 'failure' }, rouge).action, 'ouvrir');
});

test('lancement annulé ou sauté : aucune conclusion', () => {
  for (const resultat of ['cancelled', 'skipped']) {
    const a = api([issue()]);
    assert.strictEqual(signaler({ ...base, resultat }, a).action, 'rien');
    assert.deepStrictEqual(a.appels, []);
  }
});

test('les deux sondes planifiées signalent, avec le droit d\'écrire dans ce seul job', () => {
  for (const [fichier, sonde] of [['demo-online.yml', 'demo-online'], ['sonde-etranger.yml', 'sonde-etranger']]) {
    const yml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', fichier), 'utf8');
    assert.match(yml, /^permissions:\n {2}contents: read\n/m);
    assert.strictEqual(yml.match(/issues: write/g).length, 1);
    const job = yml.slice(yml.indexOf('\n  signaler:'));
    assert.match(job, new RegExp(`needs: ${sonde}\\n`));
    assert.match(job, /if: \$\{\{ !cancelled\(\) && github\.ref == 'refs\/heads\/main' \}\}/);
    assert.ok(job.indexOf('issues: write') > 0);
    assert.ok(job.includes(`RESULTAT: \${{ needs.${sonde}.result }}`));
    assert.ok(job.includes(`signaler-sources.js "$RESULTAT" ${fichier} `));
  }
});
