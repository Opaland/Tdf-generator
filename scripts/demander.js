#!/usr/bin/env node
'use strict';
// « Interroger le Tour » en ligne de commande (story 52.1) : la même boucle
// d'agent que l'éditeur local, par la passerelle (règle 17).
//
//   npm run demander -- "Quand le Tour est-il passé par Bressuire ?" --dry-run
//   ETAPEFORGE_CLAUDE_REEL=1 ANTHROPIC_API_KEY=… npm run demander -- "…" [--plafond 0.5]

const claude = require('../pipeline/claude');
const recits = require('../pipeline/recits');
const { requeteDemander, questionValide, QUESTION_MAX } = require('../pipeline/demanderTour');

const PLAFOND_DEFAUT = 0.5;
const PLAFOND_MAX = 5;
const usage = (m) => Object.assign(new Error(m), { code: 'USAGE' });

function lireArguments(argv) {
  const mots = [];
  let plafond = PLAFOND_DEFAUT;
  let dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dry-run') dryRun = true;
    else if (argv[i] === '--plafond') plafond = Number(argv[++i]);
    else if (argv[i].startsWith('--')) throw usage(`option inconnue : ${argv[i]}`);
    else mots.push(argv[i]);
  }
  const question = mots.join(' ').trim();
  if (!questionValide(question)) throw usage(`Usage : npm run demander -- "question de 3 à ${QUESTION_MAX} caractères" [--plafond 0.5] [--dry-run]`);
  if (!(plafond > 0 && plafond <= PLAFOND_MAX)) throw usage(`--plafond attend un montant en dollars, de plus de 0 à ${PLAFOND_MAX}`);
  return { question, plafond, dryRun };
}

async function main(argv = process.argv.slice(2), { client, ecrire = console.log, env = process.env } = {}) {
  const { question, plafond, dryRun } = lireArguments(argv);
  const model = env.ETAPEFORGE_AGENT_MODEL || recits.DEFAULT_MODEL;
  if (recits.costUsd(model, { input_tokens: 0, output_tokens: 0 }) == null) throw usage(`modèle sans tarif connu : ${model}`);
  const demande = requeteDemander(question, { model });
  if (dryRun) {
    ecrire(`Essai à blanc, aucun appel.\nModèle : ${model}\nOutils : ${demande.outils.map((o) => o.name).join(', ')}\nQuestion : ${question}`);
    return null;
  }
  const r = await claude.agir(client || claude.clientReel({ env }), {
    ...demande, cout: (u) => recits.costUsd(model, u), budget: new claude.Budget(plafond),
  });
  ecrire(r.text);
  const lus = r.appels.map((a) => `${a.name} ${JSON.stringify(a.input)}${a.erreur ? ' (refusé)' : ''}`);
  ecrire(`\nOutils appelés : ${lus.join(' ; ')}\nDemandes : ${r.attempts} · ${r.usage.input_tokens} jetons lus, ${r.usage.output_tokens} écrits · ${r.cost_usd} $`);
  return r;
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e.message);
    if (e.usage) console.error(`Jetons consommés : ${e.usage.input_tokens} lus, ${e.usage.output_tokens} écrits.`);
    process.exit(e.code === 'USAGE' ? 2 : 1);
  });
}

module.exports = { main, lireArguments };
