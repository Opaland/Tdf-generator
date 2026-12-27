#!/usr/bin/env node
'use strict';
// Regénère les seules étapes du Tour dont le tracé part ou arrive à plus de
// 10 km de sa ville (issue #977, story 44.22) : quelques minutes au lieu des
// 2 à 3 heures du catalogue complet. Une étape qui échoue garde son ancien
// tracé. Mêmes services publics et même courtoisie que le reste du pipeline.
//
// Usage : node scripts/reprendre-mal-placees.js            (réseau requis)
//         node scripts/reprendre-mal-placees.js --lister   (sans rien changer)

const { getDb } = require('../backend/db');
const { generateStage } = require('../pipeline/generate');
const { etapesAReprendre, reprendre } = require('../pipeline/extremites');

const CONCURRENCE = 4;

/** Rend { reprises, restent, echecs }. `generer` : injectable. */
async function reprendreTout(db, { generer = generateStage, log = console.log } = {}) {
  const liste = etapesAReprendre(db);
  log(`${liste.length} étape(s) à reprendre.`);
  const echecs = [];
  let i = 0;
  await Promise.all(Array.from({ length: CONCURRENCE }, async () => {
    while (i < liste.length) {
      const s = liste[i++];
      const avant = s.mal.map((m) => `${m.role} à ${m.km} km de ${m.lieu}`).join(', ');
      try {
        await reprendre(db, s.id, generer);
        log(`✔ ${s.year} ${s.name} (${avant})`);
      } catch (err) {
        echecs.push(s.id);
        log(`✘ ${s.year} ${s.name} (${avant}) : ${String((err && err.message) || err)} — ancien tracé gardé`);
      }
    }
  }));
  const restent = etapesAReprendre(db).length;
  log(`Terminé : ${liste.length - echecs.length} reprise(s), ${echecs.length} échec(s), ${restent} encore à reprendre.`);
  return { reprises: liste.length - echecs.length, restent, echecs };
}

if (require.main === module) {
  if (process.argv.includes('--lister')) {
    const l = etapesAReprendre(getDb());
    for (const s of l) console.log(`${s.year} ${s.name} : ${s.mal.map((m) => `${m.role} à ${m.km} km de ${m.lieu}`).join(', ')}`);
    console.log(`${l.length} étape(s) à reprendre.`);
  } else {
    // Des échecs isolés n'annulent pas les reprises réussies : rien de repris du tout, si.
    reprendreTout(getDb()).then((r) => process.exit(r.echecs.length && !r.reprises ? 1 : 0), (err) => { console.error(err); process.exit(1); });
  }
}

module.exports = { reprendreTout };
