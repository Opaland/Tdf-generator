#!/usr/bin/env node
'use strict';
// Porte locale lue dans ci.yml (story 41.3c, issue #660 ; reprise n° 4 de
// l'étude Netatmo). Les commandes `run:` des jobs de la CI sont la seule
// liste de ce qui doit passer avant une PR : on les relit ici au lieu de
// les recopier dans le skill /porte, où elles avaient divergé (npm run e2e
// manquait).
//
//   npm run porte            lance les commandes, s'arrête au premier échec
//   npm run porte -- --liste affiche les commandes sans les lancer
//
// Sautés : l'installation (npm ci, playwright install — l'environnement
// local est déjà installé) et le job docker (il demande Docker ; dit comme
// tel à l'écran).

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { removeSync } = require('../pipeline/fsPortable');

const RACINE = path.join(__dirname, '..');
const CI = path.join(RACINE, '.github', 'workflows', 'ci.yml');

const JOBS_SAUTES = new Set(['docker']);
const INSTALLATION = [/^npm ci$/, /^npx playwright install\b/];

/**
 * Commandes `run:` des jobs de ci.yml, dans l'ordre, sans doublon.
 * Un `run:` multiligne (`|` ou `>`) dans un job lu est refusé plutôt que
 * mal lu.
 */
function commandesCi(yml) {
  const lignes = yml.split('\n');
  const debut = lignes.indexOf('jobs:');
  if (debut < 0) throw new Error('ci.yml sans « jobs: »');
  const commandes = [];
  const sautes = [];
  let job = null;
  for (const l of lignes.slice(debut + 1)) {
    if (/^\S/.test(l)) break;
    const j = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(l);
    if (j) {
      job = j[1];
      if (JOBS_SAUTES.has(job)) sautes.push(job);
      continue;
    }
    const r = /^\s+(?:- )?run:\s*(.*?)\s*$/.exec(l);
    if (!r || !job || JOBS_SAUTES.has(job)) continue;
    const cmd = r[1];
    if (cmd === '' || /^[|>][-+]?$/.test(cmd)) {
      throw new Error(`run: multiligne dans le job « ${job} » : à écrire sur une ligne ou à sortir dans un script`);
    }
    if (INSTALLATION.some((re) => re.test(cmd))) continue;
    if (!commandes.includes(cmd)) commandes.push(cmd);
  }
  if (!commandes.length) throw new Error('aucune commande lue dans ci.yml');
  return { commandes, sautes };
}

function principal(args) {
  const { commandes, sautes } = commandesCi(fs.readFileSync(CI, 'utf8'));
  if (args.includes('--liste')) {
    for (const c of commandes) console.log(c);
    return 0;
  }
  // Une base laissée par une session précédente peut fausser un test qui
  // suppose un état initial (voir /porte).
  removeSync(path.join(RACINE, 'data'));
  for (const c of commandes) {
    console.log(`\n═══ porte : ${c}`);
    const r = spawnSync(c, { cwd: RACINE, shell: true, stdio: 'inherit' });
    const code = r.status === null ? 1 : r.status;
    if (code !== 0) {
      console.error(`\n═══ porte : ÉCHEC de « ${c} » (code ${code})`);
      return code;
    }
  }
  console.log(`\n═══ porte : ${commandes.length} commandes de ci.yml au vert` +
    (sautes.length ? ` (non lancé ici : job ${sautes.join(', ')})` : ''));
  return 0;
}

module.exports = { commandesCi };

if (require.main === module) process.exit(principal(process.argv.slice(2)));
