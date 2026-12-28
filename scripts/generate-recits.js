#!/usr/bin/env node
'use strict';
// Récits d'étapes rédigés par Claude (story 41.4) — génération hors serveur.
//
// Usage :
//   node scripts/generate-recits.js 1978 [1979/5 …] [--limit 10] [--plafond 2] [--dry-run] [--force]
//   node scripts/generate-recits.js --perimes [1978 …] [--dry-run] …
//   node scripts/generate-recits.js 1978 --batch [--limit 50] …
//   node scripts/generate-recits.js --type edition 1978 1977 [--dry-run] …
//   node scripts/generate-recits.js --type col cols [--limit 10] [--dry-run] …
//   node scripts/generate-recits.js --type commune communes [--limit 10] [--dry-run] …
//   node scripts/generate-recits.js --type comparaison 1979 1980 [--dry-run] …
//
// - --type : « etape » (par défaut) ou « edition » (récit d'une édition en
//   tête de edition.html, issue #677 ; fichier edition_narratives.json) ou
//   « col » (histoire d'un col sur col.html, issue #678 ; fichier
//   col_narratives.json ; cible : identifiant de fiche, ex. col-galibier,
//   ou « cols » : tous les cols d'au moins 3 passages, du plus franchi au
//   moins franchi), « commune » (« le Tour chez moi » sur passages.html,
//   issue #679 ; fichier commune_narratives.json ; cible : identifiant, ex.
//   pau, ou « communes » : toutes les villes traversées par au moins 3
//   éditions, de la plus traversée à la moins traversée) ou « comparaison »
//   (ce qui change par rapport à l'édition précédente, sur edition.html,
//   issue #680 ; fichier comparison_narratives.json ; cible : année).
// - Une année = toutes ses étapes curées ; « année/étape » = une seule.
// - --limit N : au plus N rédactions par lancement (10 par défaut : l'échantillon
//   de l'étude, docs/ETUDE-NETATMO-SITE-TOUR.md § 4, avant tout lancement complet).
// - --dry-run : montre les faits et un coût estimé, sans aucun appel à l'API.
// - --plafond D : dépense maximale du lancement en dollars (2 par défaut, 20 au plus).
// - --force : rédige même si un récit à jour existe (faits inchangés).
// - Récit d'étape écrit avant le vainqueur (#688) : toujours affiché, mais
//   réécrit dès que son année ou son étape est visée ; --perimes l'ignore.
// - --batch : un lot de l'API Message Batches (#674), à moitié prix ; même
//   vérification, un texte rejeté repart dans un second lot ; le lancement
//   attend la fin des lots (5 h au plus au total, souvent moins d'une heure ;
//   au-delà, annulation et lecture de ce qui est déjà rédigé). Le plafond est
//   vérifié sur le coût maximal du lot (max_tokens par demande) : relever
//   --plafond pour un gros lot.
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
const textes = require('../pipeline/textes');
const claude = require('../pipeline/claude');

/** Plafond de dépense d'un lancement, en dollars (harnais) : le lancement
 * s'arrête avant la demande qui le dépasserait. Indépendant de la limite
 * posée dans la console Anthropic, qui reste le dernier rempart. */
const PLAFOND_DEFAUT = 2;
const PLAFOND_MAX = 20;

function parseArgs(argv) {
  const out = { type: 'etape', targets: [], limit: 10, dryRun: false, force: false, perimes: false, batch: false, plafond: PLAFOND_DEFAUT };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--force') out.force = true;
    else if (a === '--perimes') out.perimes = true;
    else if (a === '--batch') out.batch = true;
    else if (a === '--type') {
      out.type = argv[++i];
      if (!Object.prototype.hasOwnProperty.call(textes.TYPES, out.type)) throw new Error(`--type attend ${Object.keys(textes.TYPES).join(' ou ')}`);
    }
    else if (a === '--limit') {
      out.limit = Number(argv[++i]);
      if (!Number.isInteger(out.limit) || out.limit < 1) throw new Error('--limit attend un entier ≥ 1');
    } else if (a === '--plafond') {
      out.plafond = Number(argv[++i]);
      if (!(out.plafond > 0 && out.plafond <= PLAFOND_MAX)) throw new Error(`--plafond attend un montant en dollars, de plus de 0 à ${PLAFOND_MAX}`);
    } else if (/^\d{4}(\/\w+)?$/.test(a) || /^[a-z0-9][a-z0-9-]{0,79}$/.test(a)) out.targets.push(a);
    else throw new Error(`argument inconnu : ${a}`);
  }
  if (!out.targets.length && !out.perimes) throw new Error('indiquer au moins une année ou année/étape (ex. 1978, 1978/14), un col (ex. col-galibier, ou cols), ou --perimes');
  if ((out.type === 'edition' || out.type === 'comparaison') && out.targets.some((t) => !/^\d{4}$/.test(t))) throw new Error(`--type ${out.type} attend des années (ex. 1978)`);
  if (out.type === 'etape' && out.targets.some((t) => !/^\d{4}(\/\w+)?$/.test(t))) throw new Error('--type etape attend des années ou année/étape (ex. 1978, 1978/14)');
  if (out.type === 'col' && out.targets.some((t) => /^\d{4}(\/\w+)?$/.test(t))) throw new Error('--type col attend des identifiants de col (ex. col-galibier) ou « cols »');
  if (out.type === 'commune' && out.targets.some((t) => /^\d{4}(\/\w+)?$/.test(t))) throw new Error('--type commune attend des identifiants de commune (ex. pau) ou « communes »');
  if (out.perimes && out.force) throw new Error('--perimes et --force sont incompatibles');
  return out;
}

/** Clés des textes visés : « année/étape » ou « année » selon le type. */
function expand(targets, type = 'etape') {
  const list = [];
  for (const t of targets) {
    const keys = textes.TYPES[type].cles(t);
    if (!keys.length) {
      console.error(type === 'col' ? `${t} : col absent de l'index ou de moins de ${textes.PASSAGES_MIN_COL} passages`
        : type === 'commune' ? `${t} : commune absente de l'index ou traversée par moins de ${textes.EDITIONS_MIN_COMMUNE} éditions`
          : `${t} : aucune étape curée`);
    }
    list.push(...keys);
  }
  return list;
}

/** Calibration de l'estimation (#673), mesurée sur les récits de 1978
 * stockés dans pipeline/data/stage_narratives.json (9 récits vérifiés,
 * 15 demandes) — test/recits.test.js recalcule chaque constante sur ce
 * fichier et échoue si elle s'en écarte :
 * - entrée : ≈ 1,9 caractère par jeton (1,86 à 2,03 sur les récits rédigés
 *   en une demande ; l'ancienne hypothèse de 4 sous-estimait l'entrée de
 *   moitié) ;
 * - sortie : ≈ 970 jetons par demande, réflexion comprise ;
 * - seconde demande (texte rejeté par la vérification) : 6 récits sur 9 ;
 *   son entrée vaut ≈ 1,6 fois la première (1,53 à 1,84 : texte rejeté et
 *   écarts joints).
 * Petit échantillon, et les mêmes récits servent à calibrer et à tester :
 * l'estimation reste une fourchette, pas une promesse. */
const CALIBRATION = { caracteresParJeton: 1.9, sortieParDemande: 970, tauxSeconde: 0.67, entreeSeconde: 1.6 };

/** Estimation avant tout appel : { inputTokens, bas, attendu, haut } en
 * dollars — bas : une seule demande ; haut : deux demandes ; attendu :
 * pondéré par le taux de seconde demande mesuré. */
function estimate(facts, model) {
  const c = CALIBRATION;
  const inputTokens = Math.round((recits.SYSTEM.length + JSON.stringify(facts, null, 1).length) / c.caracteresParJeton);
  const cout = (inp, out) => recits.costUsd(model, { input_tokens: Math.round(inp), output_tokens: out });
  const bas = cout(inputTokens, c.sortieParDemande);
  const haut = cout(inputTokens * (1 + c.entreeSeconde), 2 * c.sortieParDemande);
  if (bas == null || haut == null) return { inputTokens, bas: null, attendu: null, haut: null };
  return { inputTokens, bas, attendu: bas + c.tauxSeconde * (haut - bas), haut };
}

/** Motifs de rejet, demande par demande : « [A, B] puis [C] ». */
const motifs = (rejets) => (rejets || []).map((r) => `[${r.join(', ')}]`).join(' puis ');

function writeDoc(doc, file) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(doc, null, 1)}\n`);
  fs.renameSync(tmp, file);
}

async function main(argv = process.argv.slice(2), { client: injected, log = console.log, file: fichier, attendre } = {}) {
  const args = parseArgs(argv);
  const T = textes.TYPES[args.type];
  const file = fichier || textes.FICHIERS[args.type];
  const model = process.env.ETAPEFORGE_RECITS_MODEL || recits.DEFAULT_MODEL;
  const doc = textes.lireDoc(args.type, file);
  if (!doc._notes) {
    doc._notes = `Textes (${T.nom}) rédigés par Claude à partir des faits curés (pipeline/textes.js) ; chaque nombre et chaque nom propre vérifié contre les faits ; facts_hash : empreinte des faits au moment de la rédaction (un texte dont les faits ont changé n'est plus affiché).`;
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
  const estimated = { bas: 0, attendu: 0, haut: 0, inconnu: false };
  // Bilan (#672), établi avant toute rédaction, sur l'ensemble des cibles ;
  // sans cible (--perimes seul), sur toutes les étapes curées des années du
  // fichier — sinon absents et à jour seraient nuls par construction
  // (relecture adverse).
  const all = args.targets.length ? expand(args.targets, args.type) : expand(T.annees(doc), args.type);
  const states = all.map((cle) => textes.etat(args.type, cle, doc));
  const count = (st) => states.filter((x) => x === st).length;
  const bilan = `Bilan avant lancement : ${count('perime')} périmé(s), ${count('absent')} absent(s), ${count('a_jour')} à jour.`;
  const list = args.perimes ? all.filter((_, i) => states[i] === 'perime') : all;
  // Récits d'étape à jour mais d'avant le vainqueur (#688) : réécrits ici
  // (empreinte des faits complets), dits avant tout appel payant.
  const sansVainqueur = args.type !== 'etape' || args.perimes ? 0 : all.filter((cle, i) => states[i] === 'a_jour'
    && T.lire(doc, cle).facts_hash !== recits.factsHash(T.faits(cle))).length;
  if (sansVainqueur) log(`${sansVainqueur} récit(s) sans le vainqueur parmi les cibles : réécrit(s).`);
  const lot = [];
  const remise = args.batch ? claude.REMISE_LOT : 1;
  const stocker = (cle, hash, r) => {
    T.ecrire(doc, cle, {
      text: r.text,
      model: r.model,
      generated_at: new Date().toISOString(),
      facts_hash: hash,
      usage: r.usage,
      cost_usd: r.cost_usd,
      attempts: r.attempts,
      rejets: r.rejets,
      ...(args.batch ? { lot: true } : {}),
    });
    writeDoc(doc, file);
    spent += r.cost_usd || 0;
    log(`${cle} : récit vérifié (${r.attempts} demande${r.attempts > 1 ? 's' : ''}, ${r.cost_usd == null ? 'coût inconnu' : `${r.cost_usd.toFixed(4)} $`})${r.rejets && r.rejets.length ? ` — rejets : ${motifs(r.rejets)}` : ''}`);
  };
  for (const cle of list) {
    if (done >= args.limit) {
      log(`--limit ${args.limit} atteint : arrêt.`);
      break;
    }
    const facts = T.faits(cle);
    if (!facts) {
      log(`${cle} : non curée ou profil insuffisant, ignorée`);
      continue;
    }
    const hash = recits.factsHash(facts);
    const prev = T.lire(doc, cle);
    if (prev && prev.facts_hash === hash && !args.force) {
      log(`${cle} : récit à jour, ignoré`);
      continue;
    }
    if (args.dryRun) {
      const e = estimate(facts, model);
      for (const k of ['bas', 'attendu', 'haut']) if (e[k] != null) e[k] *= remise;
      if (e.attendu == null) estimated.inconnu = true;
      for (const k of ['bas', 'attendu', 'haut']) estimated[k] += e[k] || 0;
      log(`${cle} : ${T.resume(facts)}, ≈ ${e.inputTokens} jetons en entrée, ≈ ${e.attendu == null ? '?' : `${e.attendu.toFixed(3)} $ (de ${e.bas.toFixed(3)} à ${e.haut.toFixed(3)} $)`}`);
      done++;
      continue;
    }
    if (args.batch) {
      lot.push({ cle, hash, facts });
      done++;
      continue;
    }
    try {
      const d = T.requete(facts, { model });
      const r = await claude.rediger(client, { ...d, cout: (usage) => recits.costUsd(model, usage), budget });
      stocker(cle, hash, r);
    } catch (err) {
      if (err.code === 'BUDGET') {
        if (err.usage) spent += recits.costUsd(model, err.usage) || 0;
        log(`${cle} : ${err.message} — arrêt.`);
        break;
      }
      if (err.code === 'UNVERIFIED' || err.code === 'REFUSAL') {
        if (err.usage) spent += recits.costUsd(model, err.usage) || 0;
        log(`${cle} : écarté — ${err.message.replace('texte non vérifié', 'récit non vérifié')}${err.rejets && err.rejets.length ? ` — rejets : ${motifs(err.rejets)}` : ''}`);
      } else {
        throw err;
      }
    }
    done++;
  }
  if (lot.length) {
    // Un seul lot (puis un second pour les rejets), par la passerelle.
    log(`Lot de ${lot.length} demande(s) soumis à l'API Message Batches (moitié prix) ; attente de la fin du lot…`);
    const demandes = lot.map((x) => {
      const d = T.requete(x.facts, { model });
      return { id: x.cle, messages: d.messages, verifier: d.verifier, x, d };
    });
    const res = await claude.redigerLot(client, {
      demandes,
      params: demandes[0].d.params,
      relance: demandes[0].d.relance,
      cout: (usage) => recits.costUsd(model, usage),
      budget,
      ...(attendre ? { attendre } : {}),
    });
    for (const dm of demandes) {
      const r = res[dm.id];
      if (r.ok) {
        stocker(dm.x.cle, dm.x.hash, r);
      } else {
        spent += r.cost_usd || 0;
        log(`${dm.id} : écarté — ${r.code} : ${r.motif}${r.rejets && r.rejets.length ? ` — rejets : ${motifs(r.rejets)}` : ''}`);
      }
    }
  }
  log(bilan);
  // Modèle sans tarif : pas de total trompeur à 0 $ (relecture adverse).
  const total = estimated.inconnu
    ? `? $ (modèle ${model} absent de la table des tarifs)`
    : `≈ ${estimated.attendu.toFixed(2)} $ (de ${estimated.bas.toFixed(2)} à ${estimated.haut.toFixed(2)} $)`;
  // Type autre qu'« etape » : l'estimation reste calibrée sur les récits
  // d'étape de 1978, le dire (relecture adverse #677).
  const unite = args.type === 'etape' ? 'étape(s)' : 'texte(s)';
  const calib = args.type === 'etape' ? 'calibrée sur les récits de 1978' : 'calibrée sur les récits d’étape de 1978, pas sur ce type de texte';
  log(args.dryRun ? `Estimation : ${total} pour ${done} ${unite} à rédiger, réflexion et secondes demandes comprises (${calib})${args.batch ? ', au tarif des lots (moitié prix)' : ''}.` : `Dépense : ${spent.toFixed(4)} $ pour ${done} ${unite}.`);
  return { done, spent };
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`Erreur : ${err.message}`);
    process.exitCode = 1;
  });
}

module.exports = { main, parseArgs, estimate, CALIBRATION };
