#!/usr/bin/env node
'use strict';
// Récits d'étapes rédigés par Claude (story 41.4) — génération hors serveur.
//
// Usage :
//   node scripts/generate-recits.js 1978 [1979/5 …] [--limit 10] [--plafond 2] [--dry-run] [--force]
//   node scripts/generate-recits.js --perimes [1978 …] [--dry-run] …
//
// - Une année = toutes ses étapes curées ; « année/étape » = une seule.
// - --limit N : au plus N rédactions par lancement (10 par défaut : l'échantillon
//   de l'étude, docs/ETUDE-NETATMO-SITE-TOUR.md § 4, avant tout lancement complet).
// - --dry-run : montre les faits et un coût estimé, sans aucun appel à l'API.
// - --plafond D : dépense maximale du lancement en dollars (2 par défaut, 20 au plus).
// - --force : rédige même si un récit à jour existe (faits inchangés).
// - --perimes : seulement les récits stockés dont les faits ont changé (#672) ;
//   sans cible, tous ceux du fichier. Chaque lancement finit par un bilan :
//   périmés, absents, à jour.
//
// Sans --dry-run, il faut une clé (ANTHROPIC_API_KEY, ou ANTHROPIC_AUTH_TOKEN) :
// l'appel est payant. Modèle : ETAPEFORGE_RECITS_MODEL, sinon Claude Opus 5.5.
// Le fichier pipeline/data/stage_narratives.json est réécrit après chaque
// récit vérifié ; un récit non vérifié n'y entre jamais.

const fs = require('fs');
const recits = require('../pipeline/recits');
const claude = require('../pipeline/claude');

/** Plafond de dépense d'un lancement, en dollars (harnais) : le lancement
 * s'arrête avant la demande qui le dépasserait. Indépendant de la limite
 * posée dans la console Anthropic, qui reste le dernier rempart. */
const PLAFOND_DEFAUT = 2;
const PLAFOND_MAX = 20;

function parseArgs(argv) {
  const out = { targets: [], limit: 10, dryRun: false, force: false, perimes: false, plafond: PLAFOND_DEFAUT };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--force') out.force = true;
    else if (a === '--perimes') out.perimes = true;
    else if (a === '--limit') {
      out.limit = Number(argv[++i]);
      if (!Number.isInteger(out.limit) || out.limit < 1) throw new Error('--limit attend un entier ≥ 1');
    } else if (a === '--plafond') {
      out.plafond = Number(argv[++i]);
      if (!(out.plafond > 0 && out.plafond <= PLAFOND_MAX)) throw new Error(`--plafond attend un montant en dollars, de plus de 0 à ${PLAFOND_MAX}`);
    } else if (/^\d{4}(\/\w+)?$/.test(a)) out.targets.push(a);
    else throw new Error(`argument inconnu : ${a}`);
  }
  if (!out.targets.length && !out.perimes) throw new Error('indiquer au moins une année ou année/étape (ex. 1978, 1978/14), ou --perimes');
  if (out.perimes && out.force) throw new Error('--perimes et --force sont incompatibles');
  return out;
}

function expand(targets) {
  const list = [];
  for (const t of targets) {
    const [year, key] = t.split('/');
    const keys = key ? [key] : recits.curatedKeys(year);
    if (!keys.length) console.error(`${year} : aucune étape curée`);
    for (const k of keys) list.push([year, k]);
  }
  return list;
}

/** Estimation grossière avant tout appel : ≈ 4 caractères par jeton, et la
 * sortie supposée de 500 jetons + la réflexion (non comptée ici). */
function estimate(facts, model) {
  const inputTokens = Math.round((recits.SYSTEM.length + JSON.stringify(facts, null, 1).length) / 4);
  return { inputTokens, cost: recits.costUsd(model, { input_tokens: inputTokens, output_tokens: 500 }) };
}

function writeDoc(doc, file) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(doc, null, 1)}\n`);
  fs.renameSync(tmp, file);
}

async function main(argv = process.argv.slice(2), { client: injected, log = console.log, file = recits.NARRATIVES_FILE } = {}) {
  const args = parseArgs(argv);
  const model = process.env.ETAPEFORGE_RECITS_MODEL || recits.DEFAULT_MODEL;
  const doc = recits.readNarratives(file);
  if (!doc._notes) {
    doc._notes = "Récits d'étapes rédigés par Claude à partir des faits curés (pipeline/recits.js) ; chaque nombre et chaque nom propre vérifié contre les faits ; facts_hash : empreinte des faits au moment de la rédaction (un récit dont les faits ont changé n'est plus affiché).";
  }
  let client = injected;
  // Passerelle unique (harnais, AGENTS.md règle 17) : clé, SDK, délai
  // d'abandon et refus sous node --test sont dans pipeline/claude.js.
  if (!args.dryRun && recits.costUsd(model, { input_tokens: 0, output_tokens: 0 }) == null) {
    throw new Error(`modèle ${model} absent de la table des tarifs : plafond de dépense impossible à tenir`);
  }
  if (!args.dryRun && !client) client = claude.clientReel();
  const budget = new claude.Budget(args.plafond);
  let done = 0;
  let spent = 0;
  let estimated = 0;
  // Bilan (#672), établi avant toute rédaction, sur l'ensemble des cibles ;
  // sans cible (--perimes seul), sur toutes les étapes curées des années du
  // fichier — sinon absents et à jour seraient nuls par construction
  // (relecture adverse).
  const all = args.targets.length ? expand(args.targets) : expand(Object.keys(doc.narratives).filter((y) => /^\d{4}$/.test(y)));
  const states = all.map(([year, key]) => recits.narrativeState(year, key, doc));
  const count = (st) => states.filter((x) => x === st).length;
  const bilan = `Bilan avant lancement : ${count('perime')} périmé(s), ${count('absent')} absent(s), ${count('a_jour')} à jour.`;
  const list = args.perimes ? all.filter((_, i) => states[i] === 'perime') : all;
  for (const [year, key] of list) {
    if (done >= args.limit) {
      log(`--limit ${args.limit} atteint : arrêt.`);
      break;
    }
    const facts = recits.stageFacts(year, key);
    if (!facts) {
      log(`${year}/${key} : étape non curée, ignorée`);
      continue;
    }
    const hash = recits.factsHash(facts);
    const prev = doc.narratives[year] && doc.narratives[year][key];
    if (prev && prev.facts_hash === hash && !args.force) {
      log(`${year}/${key} : récit à jour, ignoré`);
      continue;
    }
    if (args.dryRun) {
      const e = estimate(facts, model);
      estimated += e.cost || 0;
      log(`${year}/${key} : ${facts.points.length} points, ≈ ${e.inputTokens} jetons en entrée, ≈ ${e.cost == null ? '?' : e.cost.toFixed(3)} $ (hors réflexion)`);
      done++;
      continue;
    }
    try {
      const r = await recits.writeNarrative(client, facts, { model, budget });
      (doc.narratives[year] ||= {})[key] = {
        text: r.text,
        model: r.model,
        generated_at: new Date().toISOString(),
        facts_hash: hash,
        usage: r.usage,
        cost_usd: r.cost_usd,
        attempts: r.attempts,
        rejets: r.rejets,
      };
      writeDoc(doc, file);
      spent += r.cost_usd || 0;
      log(`${year}/${key} : récit vérifié (${r.attempts} demande${r.attempts > 1 ? 's' : ''}, ${r.cost_usd == null ? 'coût inconnu' : `${r.cost_usd.toFixed(4)} $`})`);
    } catch (err) {
      if (err.code === 'BUDGET') {
        if (err.usage) spent += recits.costUsd(model, err.usage) || 0;
        log(`${year}/${key} : ${err.message} — arrêt.`);
        break;
      }
      if (err.code === 'UNVERIFIED' || err.code === 'REFUSAL') {
        if (err.usage) spent += recits.costUsd(model, err.usage) || 0;
        log(`${year}/${key} : écarté — ${err.message}`);
      } else {
        throw err;
      }
    }
    done++;
  }
  log(bilan);
  log(args.dryRun ? `Estimation : ≈ ${estimated.toFixed(2)} $ pour ${done} étape(s), sans la réflexion.` : `Dépense : ${spent.toFixed(4)} $ pour ${done} étape(s).`);
  return { done, spent };
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`Erreur : ${err.message}`);
    process.exitCode = 1;
  });
}

module.exports = { main, parseArgs };
