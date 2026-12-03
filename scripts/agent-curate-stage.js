#!/usr/bin/env node
'use strict';
// Outil de développement (pas une fonctionnalité de l'app, voir docs/AGENT.md
// pour le raisonnement complet) : pour une étape hors tolérance, demande à
// Claude une liste de vias plausibles, puis — point central — fait rejouer
// la proposition par le VRAI pipeline (géocodage + routage + checks.js)
// avant d'afficher quoi que ce soit. Le modèle ne calcule jamais une
// distance ; il ne fait que proposer des noms de lieux, exactement le
// travail de recherche qu'un humain ferait sur cyclingstage.com/Wikipédia.
//
// N'écrit jamais dans pipeline/data/historic_routes.json : affiche une
// proposition vérifiée, à copier-coller et sourcer à la main — même
// protocole que toute curation de cette session (une PR, les tests, la
// revue adverse si le diff touche du code).
//
// Appel à Claude par la passerelle (pipeline/claude.js, AGENTS.md règle 17,
// issue #676) : SDK, délai d'abandon, reprises, accord explicite
// ETAPEFORGE_CLAUDE_REEL=1, plafond de dépense (--plafond, 1 $ par défaut),
// et vérificateur — la réponse n'est retenue que si c'est un tableau JSON de
// lieux bien formés, sinon seconde demande avec les écarts, puis rejet.
// La clé du projet ne vit que dans les secrets Actions : workflow manuel
// .github/workflows/agent-curation.yml (résultat dans le résumé du job).
// Absence de la clé = message clair et sortie non nulle, jamais de repli
// silencieux.
//
// Usage :
//   node scripts/agent-curate-stage.js --year 1992 --stage 13 --dry-run   # consigne seule, aucun appel
//   ETAPEFORGE_CLAUDE_REEL=1 ANTHROPIC_API_KEY=… node scripts/agent-curate-stage.js --year 1992 --stage 13 [--plafond 1]

const fs = require('fs');
const path = require('path');

function parseArgs(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) { flags[key] = next; i++; } else { flags[key] = true; }
    }
  }
  return flags;
}

const claude = require('../pipeline/claude');
const recits = require('../pipeline/recits');

const PLAFOND_DEFAUT = 1;
const PLAFOND_MAX = 5;
const KINDS = new Set(['via', 'col']);
const CONFIDENCES = new Set(['sourced', 'plausible', 'uncertain']);

// Le modèle répond parfois avec un bloc ```json ... ``` malgré l'instruction
// contraire — on l'accepte plutôt que de rejeter un format par ailleurs
// correct.
function parseSuggestions(raw) {
  const stripped = String(raw).replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  let parsed;
  try {
    parsed = JSON.parse(stripped);
  } catch (e) {
    throw new Error(`Réponse du modèle non-JSON, impossible de continuer :\n${raw}`, { cause: e });
  }
  if (!Array.isArray(parsed)) throw new Error('Réponse du modèle : attendu un tableau JSON.');
  return parsed;
}

/** Vérificateur de la passerelle : { ok, ecarts } — un tableau JSON non
 * vide de lieux { label, kind, confidence, rationale } bien formés. */
function verifierSuggestions(raw) {
  let list;
  try {
    list = parseSuggestions(raw);
  } catch {
    return { ok: false, ecarts: ['réponse qui n\'est pas un tableau JSON seul'] };
  }
  const ecarts = [];
  if (!list.length) ecarts.push('tableau vide');
  list.forEach((s, i) => {
    if (!s || typeof s !== 'object') { ecarts.push(`élément ${i + 1} : pas un objet`); return; }
    if (typeof s.label !== 'string' || !s.label.trim() || s.label.length > 120) ecarts.push(`élément ${i + 1} : label absent ou trop long`);
    // Texte du modèle journalisé tel quel (journal du job Actions) : aucun
    // retour à la ligne ni caractère de contrôle, sinon une ligne
    // « ::commande:: » pourrait être interprétée par le runner (relecture
    // adverse #676).
    for (const k of ['label', 'rationale']) {
      // eslint-disable-next-line no-control-regex -- détecter les caractères de contrôle est le but
      if (typeof s[k] === 'string' && /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(s[k])) ecarts.push(`élément ${i + 1} : ${k} sur une seule ligne, sans caractère de contrôle`);
    }
    if (s.rationale !== undefined && (typeof s.rationale !== 'string' || s.rationale.length > 300)) ecarts.push(`élément ${i + 1} : rationale doit être un texte de 300 caractères au plus`);
    if (!KINDS.has(s.kind)) ecarts.push(`élément ${i + 1} : kind doit valoir via ou col`);
    if (!CONFIDENCES.has(s.confidence)) ecarts.push(`élément ${i + 1} : confidence doit valoir sourced, plausible ou uncertain`);
  });
  return { ok: !ecarts.length, ecarts };
}

/** Demande la proposition par la passerelle. Rend { suggestions, usage,
 * cost_usd, attempts, rejets } ; lève UNVERIFIED, REFUSAL ou BUDGET. */
async function proposer(client, prompt, { model = recits.DEFAULT_MODEL, budget = null } = {}) {
  const r = await claude.rediger(client, {
    params: {
      model,
      max_tokens: 8000,
      output_config: { effort: 'medium' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    },
    messages: [{ role: 'user', content: prompt }],
    verifier: verifierSuggestions,
    relance: (ecarts) => `Réponse refusée : ${ecarts.join(' ; ')}. Réponds UNIQUEMENT avec le tableau JSON demandé, au format indiqué.`,
    cout: (usage) => recits.costUsd(model, usage),
    budget,
  });
  return { ...r, suggestions: parseSuggestions(r.text) };
}

function parsePlafond(v) {
  if (v === undefined) return PLAFOND_DEFAUT;
  const n = Number(v);
  if (!(n > 0 && n <= PLAFOND_MAX)) throw Object.assign(new Error(`--plafond attend un montant en dollars, de plus de 0 à ${PLAFOND_MAX}`), { code: 'USAGE' });
  return n;
}

async function main(argv = process.argv.slice(2), { client: injected } = {}) {
  const flags = parseArgs(argv);
  const year = flags.year;
  const stageNumber = flags.stage;
  if (!/^\d{4}$/.test(String(year || '')) || !/^\d{1,2}[a-z]?$/.test(String(stageNumber || ''))) {
    throw Object.assign(new Error('Usage : node scripts/agent-curate-stage.js --year <année> --stage <numéro> [--plafond 1] [--dry-run]'), { code: 'USAGE' });
  }
  const plafond = parsePlafond(flags.plafond);
  const dryRun = flags['dry-run'] === true;
  const model = process.env.ETAPEFORGE_AGENT_MODEL || recits.DEFAULT_MODEL;
  if (!dryRun && recits.costUsd(model, { input_tokens: 0, output_tokens: 0 }) == null) {
    throw new Error(`modèle ${model} absent de la table des tarifs : plafond de dépense impossible à tenir`);
  }
  // Client obtenu avant tout import ou appel réseau : sans accord explicite,
  // sans clé ou sous les tests, la passerelle refuse tout de suite.
  const client = dryRun ? null : (injected || claude.clientReel());

  // Base de données isolée — ne touche jamais la base réelle ni
  // pipeline/data/historic_routes.json (mutation en mémoire seulement, même
  // principe que scripts/calibrate-gpx-stage.js).
  const dataDir = path.join(require('os').tmpdir(), `etapeforge-agent-${Date.now()}`);
  process.env.ETAPEFORGE_DATA_DIR = dataDir;
  fs.mkdirSync(dataDir, { recursive: true });

  const { getDb } = require('../backend/db');
  const { importEdition } = require('../pipeline/importer');
  const { generateStage } = require('../pipeline/generate');
  const { geocode, geocodeCol, isColQuery } = require('../pipeline/geocode');
  const { DIST_TOLERANCE_PCT } = require('../pipeline/checks');
  const wp = require('../pipeline/wikipedia');

  const db = getDb();

  console.log(`Import de ${year} (état actuel, non modifié)...`);
  const { stages } = await importEdition(parseInt(year, 10), { category: flags.category || 'hommes' });
  const stage = stages.find((s) => s.number === parseInt(stageNumber, 10));
  if (!stage) throw new Error(`Étape ${stageNumber} introuvable pour ${year}`);
  await generateStage(stage.id);

  const before = db.prepare('SELECT official_distance_km, generated_distance_km, name FROM stages WHERE id = ?').get(stage.id);
  const beforeErr = before.generated_distance_km != null && before.official_distance_km
    ? ((before.generated_distance_km - before.official_distance_km) / before.official_distance_km) * 100
    : null;

  console.log(`Étape : ${before.name}`);
  console.log(`Officiel : ${before.official_distance_km} km`);
  console.log(`Reconstruit actuel : ${before.generated_distance_km != null ? before.generated_distance_km.toFixed(1) + ' km' : 'n/a'}`);
  if (beforeErr != null) console.log(`Écart actuel : ${beforeErr.toFixed(1)} %`);

  if (beforeErr != null && Math.abs(beforeErr) <= DIST_TOLERANCE_PCT) {
    console.log(`Déjà dans la tolérance ±${DIST_TOLERANCE_PCT}% — rien à proposer.`);
    return;
  }

  const existing = (wp.HISTORIC_ROUTES[year] && wp.HISTORIC_ROUTES[year].stages[stageNumber]) || {};
  const startLabel = typeof existing.start === 'string' ? existing.start : (existing.start && existing.start.label) || '';
  const finishLabel = typeof existing.finish === 'string' ? existing.finish : (existing.finish && existing.finish.label) || '';

  const prompt = `Tu travailles sur ÉtapeForge, un outil de reconstitution de parcours historiques du Tour de France. L'étape ${stageNumber} du Tour ${year} va de "${startLabel}" à "${finishLabel}", distance officielle ${before.official_distance_km} km. La reconstitution automatique actuelle (routage réel entre les points connus) donne ${before.generated_distance_km != null ? before.generated_distance_km.toFixed(1) : 'n/a'} km, soit un écart de ${beforeErr != null ? beforeErr.toFixed(1) : 'n/a'} % — hors de la tolérance ±${DIST_TOLERANCE_PCT}%, signe que des villes ou cols intermédiaires réels du parcours manquent.

Propose une liste ordonnée (dans l'ordre géographique du départ vers l'arrivée) de villes ou cols par lesquels cette étape est réellement passée, d'après ce que tu sais de l'histoire du Tour de France. Ne propose QUE des lieux dont tu es raisonnablement confiant — un lieu incertain doit être marqué "confidence":"uncertain", jamais présenté avec la même assurance qu'un lieu que tu sais sourcé.

Réponds UNIQUEMENT avec un tableau JSON, sans texte autour, format :
[{"label": "Nom du lieu", "kind": "via"|"col", "confidence": "sourced"|"plausible"|"uncertain", "rationale": "pourquoi ce lieu"}]`;

  if (dryRun) {
    console.log('\nEssai à blanc : consigne qui serait envoyée, aucun appel.\n');
    console.log(prompt);
    return;
  }
  console.log(`\nAppel au modèle (${model}, plafond ${plafond} $)...`);
  const r = await proposer(client, prompt, { model, budget: new claude.Budget(plafond) });
  const { suggestions } = r;
  console.log(`${suggestions.length} lieu(x) suggéré(s) — ${r.attempts} demande(s), ${r.cost_usd == null ? 'coût inconnu' : `${r.cost_usd.toFixed(4)} $`}${r.rejets.length ? `, rejets : ${r.rejets.map((x) => `[${x.join(', ')}]`).join(' puis ')}` : ''}.`);

  const resolvedVias = [];
  for (const s of suggestions) {
    const label = s.label;
    if (!label) continue;
    let res;
    try {
      res = s.kind === 'col' || isColQuery(label) ? await geocodeCol(label, {}) : await geocode(label, {});
    } catch (e) {
      console.log(`  ✗ ${label} : géocodage échoué (${e.message}) — ignoré`);
      continue;
    }
    if (!res || res.lat == null) {
      console.log(`  ✗ ${label} : pas de résultat de géocodage — ignoré`);
      continue;
    }
    console.log(`  ✓ ${label} [${s.confidence || 'n/a'}] -> ${res.lat.toFixed(4)},${res.lon.toFixed(4)} (${s.rationale || ''})`);
    resolvedVias.push({ label, kind: s.kind === 'col' ? 'col' : 'via', lat: res.lat, lon: res.lon });
  }

  if (!resolvedVias.length) {
    console.log('\nAucun lieu suggéré n\'a pu être géocodé — rien à vérifier.');
    return;
  }

  console.log('\nRejoue le pipeline réel avec ces vias (remplace les vias existants)...');
  wp.HISTORIC_ROUTES[year].stages[stageNumber] = { ...existing, vias: resolvedVias };
  const { stages: stages2 } = await importEdition(parseInt(year, 10), { category: flags.category || 'hommes' });
  const stage2 = stages2.find((s) => s.number === parseInt(stageNumber, 10));
  await generateStage(stage2.id);
  const after = db.prepare('SELECT official_distance_km, generated_distance_km FROM stages WHERE id = ?').get(stage2.id);
  const afterErr = ((after.generated_distance_km - after.official_distance_km) / after.official_distance_km) * 100;
  const ok = Math.abs(afterErr) <= DIST_TOLERANCE_PCT;

  console.log(`\nRésultat VÉRIFIÉ (pipeline réel, pas une estimation du modèle) :`);
  console.log(`  avant : ${before.generated_distance_km != null ? before.generated_distance_km.toFixed(1) : 'n/a'} km (${beforeErr != null ? beforeErr.toFixed(1) : 'n/a'} %)`);
  console.log(`  après : ${after.generated_distance_km.toFixed(1)} km (${afterErr.toFixed(1)} %) ${ok ? 'OK' : '*** TOUJOURS HORS TOLÉRANCE ***'}`);
  console.log(`\nÀ vérifier/sourcer à la main avant de coller dans pipeline/data/historic_routes.json :`);
  console.log(JSON.stringify({ start: existing.start, finish: existing.finish, vias: resolvedVias }, null, 2));
}

if (require.main === module) {
  main().catch((e) => {
    console.error(['SANS_CLE', 'HARNAIS', 'USAGE'].includes(e.code) ? e.message : (e.stack || e.message));
    process.exit(1);
  });
}

module.exports = { main, parseArgs, parseSuggestions, verifierSuggestions, proposer, parsePlafond };
