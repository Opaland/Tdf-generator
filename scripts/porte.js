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
// local est déjà installé) et tout job qui appelle docker (dit à l'écran).
//
// Le lecteur ne connaît que les formes simples de ci.yml. Tout ce qui
// changerait le sens d'une commande en CI (if, env, working-directory,
// shell, continue-on-error, guillemets, commentaire, ${{ … }}, run:
// multiligne) est refusé avec une erreur plutôt que lu de travers.
//
// Les commandes tournent avec un ETAPEFORGE_DATA_DIR temporaire : un état
// propre, comme en CI, sans jamais toucher la base de l'utilisateur
// (data/, ou ETAPEFORGE_DATA_DIR / ETAPEFORGE_DB s'il les a posés).

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { removeSync } = require('../pipeline/fsPortable');

const RACINE = path.join(__dirname, '..');
const CI = path.join(RACINE, '.github', 'workflows', 'ci.yml');

const INSTALLATION = [/^npm ci$/, /^npx playwright install\b/];
const CLES_REFUSEES = ['if', 'env', 'working-directory', 'shell', 'continue-on-error', 'defaults', 'container', 'services'];

class FormeInconnue extends Error {}

const sansCommentaire = (l) => l.replace(/\s+#.*$/, '');
const indentation = (l) => /^ */.exec(l)[0].length;

/** Découpe ci.yml en jobs : { nom, lignes }. */
function jobsCi(yml) {
  const lignes = yml.replace(/\r\n?/g, '\n').split('\n');
  const debut = lignes.findIndex((l) => sansCommentaire(l).trimEnd() === 'jobs:');
  if (debut < 0) throw new FormeInconnue('ci.yml sans « jobs: »');
  const jobs = [];
  let niveau = null;
  for (const l of lignes.slice(debut + 1)) {
    if (!l.trim() || /^\s*#/.test(l)) continue;
    if (/^\S/.test(l)) break;
    const n = indentation(l);
    if (niveau === null) niveau = n;
    if (n === niveau) {
      const m = /^ *([A-Za-z0-9_-]+):\s*$/.exec(sansCommentaire(l));
      if (!m) throw new FormeInconnue(`clé de job illisible : « ${l.trim()} »`);
      jobs.push({ nom: m[1], lignes: [] });
    } else if (n < niveau) {
      throw new FormeInconnue(`indentation incohérente : « ${l.trim()} »`);
    } else {
      jobs[jobs.length - 1].lignes.push(l);
    }
  }
  return jobs;
}

/**
 * Commandes `run:` des jobs de ci.yml, dans l'ordre, sans doublon.
 * Retourne aussi les jobs sautés (ceux qui appellent docker).
 */
function commandesCi(yml) {
  const commandes = [];
  const sautes = [];
  for (const job of jobsCi(yml)) {
    if (job.lignes.some((l) => /\bdocker\b/.test(sansCommentaire(l)))) {
      sautes.push(job.nom);
      continue;
    }
    // Clés du job lui-même (niveau le plus à gauche de ses lignes).
    const niveauJob = Math.min(...job.lignes.map(indentation));
    let niveauEtape = null;
    for (const l of job.lignes) {
      const brut = l.trimEnd();
      const n = indentation(brut);
      const cle = /^ *(?:- )?([A-Za-z0-9_-]+):/.exec(brut);
      if (n === niveauJob && cle && CLES_REFUSEES.includes(cle[1])) {
        throw new FormeInconnue(`job « ${job.nom} » : « ${cle[1]}: » au niveau du job, que la porte ne sait pas appliquer`);
      }
      const item = /^( *)- /.exec(brut);
      if (item && niveauEtape === null && n > niveauJob) niveauEtape = n;
      if (!cle) continue;
      // Une clé d'étape : « - clé: » au niveau des étapes, ou « clé: » juste
      // en dessous. Plus profond (with:, matrix:…), ce n'en est pas une.
      const estEtape = niveauEtape !== null && ((item && n === niveauEtape) || (!item && n === niveauEtape + 2));
      if (!estEtape) {
        if (cle[1] === 'run') throw new FormeInconnue(`job « ${job.nom} » : « run: » hors d'une étape : « ${brut.trim()} »`);
        continue;
      }
      if (CLES_REFUSEES.includes(cle[1])) {
        throw new FormeInconnue(`job « ${job.nom} » : « ${cle[1]}: » sur une étape, que la porte ne sait pas appliquer`);
      }
      if (cle[1] !== 'run') continue;
      const cmd = brut.slice(brut.indexOf('run:') + 4).trim();
      if (cmd === '' || /^[|>][-+]?\s*(#.*)?$/.test(cmd)) {
        throw new FormeInconnue(`job « ${job.nom} » : run: multiligne, à écrire sur une ligne ou à sortir dans un script`);
      }
      if (/(^|\s)#/.test(cmd) || /^["']/.test(cmd) || cmd.includes('${{')) {
        throw new FormeInconnue(`job « ${job.nom} » : « ${cmd} » (commentaire, guillemets ou \${{ }}) : forme non lue`);
      }
      if (INSTALLATION.some((re) => re.test(cmd))) continue;
      if (!commandes.includes(cmd)) commandes.push(cmd);
    }
  }
  if (!commandes.length) throw new FormeInconnue('aucune commande lue dans ci.yml');
  return { commandes, sautes };
}

function principal(args) {
  let lu;
  try {
    lu = commandesCi(fs.readFileSync(CI, 'utf8'));
  } catch (e) {
    if (!(e instanceof FormeInconnue)) throw e;
    console.error(`porte : ${e.message}`);
    return 2;
  }
  const { commandes, sautes } = lu;
  if (args.includes('--liste')) {
    for (const c of commandes) console.log(c);
    return 0;
  }
  const donnees = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-porte-'));
  const env = { ...process.env, ETAPEFORGE_DATA_DIR: donnees };
  delete env.ETAPEFORGE_DB;
  console.log(`porte : données dans ${donnees} (base de l'utilisateur non touchée)`);
  try {
    for (const c of commandes) {
      console.log(`\n═══ porte : ${c}`);
      const r = spawnSync(c, { cwd: RACINE, shell: true, stdio: 'inherit', env });
      if (r.error || r.status !== 0) {
        const cause = r.error ? `erreur ${r.error.message}`
          : r.signal ? `interrompu par ${r.signal}` : `code ${r.status}`;
        console.error(`\n═══ porte : ÉCHEC de « ${c} » (${cause})`);
        return r.status || 1;
      }
    }
  } finally {
    removeSync(donnees);
  }
  console.log(`\n═══ porte : ${commandes.length} commandes de ci.yml au vert` +
    (sautes.length ? ` (non lancé ici : job ${sautes.join(', ')}, qui demande Docker)` : ''));
  return 0;
}

module.exports = { commandesCi, FormeInconnue };

if (require.main === module) process.exit(principal(process.argv.slice(2)));
