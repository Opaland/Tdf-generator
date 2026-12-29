'use strict';
// Issue #1136 : sans `timeout-minutes`, un job bloqué court 6 h (défaut de
// GitHub). Tous les workflows sont lus : un nouveau fichier est couvert.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const DOSSIER = path.join(__dirname, '..', '.github', 'workflows');

/** [nom, texte] de chaque job, commentaires retirés. */
function jobs(fichier) {
  const yml = fs.readFileSync(path.join(DOSSIER, fichier), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
  return yml.slice(yml.indexOf('\njobs:\n') + 7).split(/\n(?= {2}[\w-]+:)/)
    .map((t) => [/^\s*([\w-]+):/.exec(t)[1], t]);
}

test('chaque job de chaque workflow a un délai maximal', () => {
  const fichiers = fs.readdirSync(DOSSIER).filter((f) => /\.ya?ml$/.test(f));
  assert.ok(fichiers.length >= 8, fichiers.join());
  const sans = [];
  for (const f of fichiers) {
    const liste = jobs(f);
    assert.strictEqual(liste.length, fs.readFileSync(path.join(DOSSIER, f), 'utf8').match(/^ {4}runs-on:/gm).length, `${f} : jobs mal découpés`);
    for (const [nom, texte] of liste) {
      const t = Number((/\n {4}timeout-minutes: (\d+)(?=\n|$)/.exec(texte) || [])[1]);
      if (!(t > 0 && t <= 360)) sans.push(`${f} : ${nom}`);
    }
  }
  assert.deepStrictEqual(sans, []);
});

// Une sonde dont le job expire ne se signale pas (issue #1136) : le délai du
// job doit dépasser celui de son étape longue.
test('sondes : le délai du job dépasse celui de l\'étape', () => {
  for (const f of ['demo-online.yml', 'sonde-etranger.yml']) {
    const sonde = jobs(f)[0][1];
    const job = Number(/\n {4}timeout-minutes: (\d+)/.exec(sonde)[1]);
    const etape = Number(/\n {8}timeout-minutes: (\d+)/.exec(sonde)[1]);
    assert.ok(job >= etape + 10, `${f} : job ${job}, étape ${etape}`);
  }
});
