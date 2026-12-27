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

const { getDb } = require('../backend/db');
const { generateStage } = require('../pipeline/generate');
const { etapesAReprendre, reprendre } = require('../pipeline/extremites');
const { etapesARetracer } = require('../pipeline/parcoursTranscrit');
const { detecterTunnels } = require('../pipeline/tunnels');

const CONCURRENCE = 4;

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

/** Rend { reprises, restent, echecs }. `generer` : injectable. */
async function reprendreTout(db, { generer = generateStage, log = console.log } = {}) {
  const liste = aReprendre(db);
  log(`${liste.length} étape(s) à reprendre.`);
  const echecs = [];
  let i = 0;
  await Promise.all(Array.from({ length: CONCURRENCE }, async () => {
    while (i < liste.length) {
      const s = liste[i++];
      try {
        await reprendre(db, s.id, generer, { oublier: s.oublier });
        log(`✔ ${s.year} ${s.name} (${s.motif})`);
      } catch (err) {
        echecs.push(s.id);
        log(`✘ ${s.year} ${s.name} (${s.motif}) : ${String((err && err.message) || err)} — ancien tracé gardé`);
      }
    }
  }));
  const restent = aReprendre(db).length;
  log(`Terminé : ${liste.length - echecs.length} reprise(s), ${echecs.length} échec(s), ${restent} encore à reprendre.`);
  return { reprises: liste.length - echecs.length, restent, echecs };
}

if (require.main === module) {
  if (process.argv.includes('--lister')) {
    const l = aReprendre(getDb());
    for (const s of l) console.log(`${s.year} ${s.name} : ${s.motif}`);
    console.log(`${l.length} étape(s) à reprendre.`);
  } else {
    // Des échecs isolés n'annulent pas les reprises réussies : rien de repris du tout, si.
    reprendreTout(getDb()).then((r) => process.exit(r.echecs.length && !r.reprises ? 1 : 0), (err) => { console.error(err); process.exit(1); });
  }
}

module.exports = { reprendreTout, aReprendre };
