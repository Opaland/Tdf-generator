#!/usr/bin/env node
'use strict';
// Regénère les seules étapes du Tour dont le tracé part ou arrive loin de sa
// ville (issue #977, story 44.22), ou dont le profil passe par-dessus la
// montagne au lieu du tunnel (issue #729, story 44.23), ou qui a depuis un
// tracé village par village à suivre (issue #984), sans refaire le
// catalogue complet (2 à 3 heures). Une étape qui échoue garde son ancien
// tracé. Mêmes services publics et même courtoisie que le reste du pipeline.
//
// Usage : node scripts/reprendre-mal-placees.js            (réseau requis)
//         node scripts/reprendre-mal-placees.js --lister   (sans rien changer)
//         … --minutes 240   (ne commence plus d'étape après 240 min : relancer continue)

const { getDb } = require('../backend/db');
const { generateStage } = require('../pipeline/generate');
const { etapesAReprendre, reprendre } = require('../pipeline/extremites');
const { etapesARetracer } = require('../pipeline/parcoursTranscrit');
const { detecterTunnels } = require('../pipeline/tunnels');

const CONCURRENCE = 4;
/** Temps laissé, passé --minutes, aux étapes déjà commencées : un service qui
 * ne répond plus peut en retenir une plus d'une heure. */
const GRACE_MIN = 20;

/** Étapes du Tour faites avant le contrôle des tunnels, et qui en traversent
 * un : [{ id, name, year, tunnels }]. Une étape déjà contrôlée ne revient pas. */
function etapesAuTunnel(db) {
  const lire = db.prepare('SELECT dist_m AS dist, ele_raw_m AS ele FROM elevation_samples WHERE stage_id = ? ORDER BY idx');
  return db.prepare(`SELECT s.id, s.name, s.checks, e.year FROM stages s JOIN editions e ON e.id = s.edition_id
    WHERE s.state = 'done' AND e.is_custom = 0 ORDER BY s.id`).all()
    .filter((s) => !/"id":"tunnels"/.test(s.checks || ''))
    .map((s) => ({ id: s.id, name: s.name, year: s.year, tunnels: detecterTunnels(lire.all(s.id)).length }))
    .filter((s) => s.tunnels);
}

/** Une ligne par étape à reprendre ; une étape mal placée ne compte qu'une fois. */
function aReprendre(db) {
  const mal = etapesAReprendre(db).map((s) => ({ ...s, oublier: true, motif: s.mal.map((m) => `${m.role} à ${m.km} km de ${m.lieu}`).join(', ') }));
  const out = [...mal,
    ...etapesARetracer(db).map((s) => ({ ...s, oublier: false, motif: 'tracé village par village disponible' })),
    ...etapesAuTunnel(db).map((s) => ({ ...s, oublier: false, motif: `${s.tunnels} tunnel(s) au profil faux` }))];
  const vues = new Set();
  return out.filter((s) => !vues.has(s.id) && vues.add(s.id));
}

/** Rend { reprises, restent, echecs }. `generer` et `maintenant` : injectables.
 * Passé `minutes`, plus aucune étape ne commence : coupée par le délai du job,
 * la reprise perdrait tout, le cache n'étant sauvé qu'en cas de succès (issue #996). */
async function reprendreTout(db, { generer = generateStage, log = console.log, minutes = Infinity, grace = GRACE_MIN, maintenant = Date.now } = {}) {
  const fin = maintenant() + minutes * 60000;
  let minuteur = null;
  // Une seule échéance pour toutes : elles expirent ensemble, l'ancien tracé
  // est rendu, et le processus s'arrête avant qu'un calcul abandonné n'écrive.
  const echeance = minutes === Infinity ? null : new Promise((_, rejeter) => {
    minuteur = setTimeout(() => rejeter(new Error('trop longue, abandonnée')), (minutes + grace) * 60000);
  });
  if (echeance) echeance.catch(() => {});
  const borne = echeance ? (id) => Promise.race([generer(id), echeance]) : generer;
  const liste = aReprendre(db);
  log(`${liste.length} étape(s) à reprendre.`);
  const echecs = [];
  let i = 0;
  let reprises = 0;
  let refus = null; // BRouter refuse toujours (#1197) : plus d'étape entamée
  await Promise.all(Array.from({ length: CONCURRENCE }, async () => {
    while (!refus && i < liste.length && maintenant() < fin) {
      const s = liste[i++];
      try {
        await reprendre(db, s.id, borne, { oublier: s.oublier });
        reprises++;
        log(`✔ ${s.year} ${s.name} (${s.motif})`);
      } catch (err) {
        echecs.push(s.id);
        if (err && err.refusPersistant) refus = err;
        log(`✘ ${s.year} ${s.name} (${s.motif}) : ${String((err && err.message) || err)} — ancien tracé gardé`);
      }
    }
  }));
  clearTimeout(minuteur);
  const restent = aReprendre(db).length;
  if (refus) log(`::warning::Reprise du site arrêtée : BRouter refuse (${refus.message}). ${liste.length - i} étape(s) non commencée(s).`);
  else if (i < liste.length) log(`::warning::Reprise du site : arrêt après ${minutes} min : ${liste.length - i} étape(s) non commencée(s), relancer pour continuer.`);
  log(`Terminé : ${reprises} reprise(s), ${echecs.length} échec(s), ${restent} encore à reprendre.`);
  return { reprises, restent, echecs };
}

/** { lister, minutes } ; tout argument inconnu ou illisible lève. */
function lireArguments(args) {
  const o = { lister: false, minutes: Infinity };
  for (let k = 0; k < args.length; k++) {
    if (args[k] === '--lister') o.lister = true;
    else if (args[k] === '--minutes') {
      o.minutes = Number(args[++k]);
      if (!(o.minutes > 0)) throw new Error(`--minutes attend un nombre positif, reçu « ${args[k]} »`);
    } else throw new Error(`Argument inconnu : ${args[k]}`);
  }
  return o;
}

/** Rend le code de sortie. `reprise` : injectable. */
async function principal(args, { reprise = reprendreTout } = {}) {
  const { lister, minutes } = lireArguments(args);
  if (lister) {
    const l = aReprendre(getDb());
    for (const s of l) console.log(`${s.year} ${s.name} : ${s.motif}`);
    console.log(`${l.length} étape(s) à reprendre.`);
    return 0;
  }
  const r = await reprise(getDb(), { minutes });
  // Des échecs isolés n'annulent pas les reprises réussies : rien de repris du tout, si.
  return r.echecs.length && !r.reprises ? 1 : 0;
}

if (require.main === module) {
  principal(process.argv.slice(2)).then((code) => process.exit(code), (err) => { console.error(err); process.exit(1); });
}

module.exports = { reprendreTout, aReprendre, lireArguments, principal, GRACE_MIN };
