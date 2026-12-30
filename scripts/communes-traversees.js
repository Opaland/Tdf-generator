#!/usr/bin/env node
'use strict';
// Communes traversées par les étapes tracées (story 49.8) : télécharge les
// contours officiels (geo.api.gouv.fr, un fichier par département de
// métropole), les croise avec les tracés du dépôt et écrit
// pipeline/data/communes_traversees.json. À relancer après tout changement
// de pipeline/data/traces/ — un test échoue sinon.
//
//   node scripts/communes-traversees.js [--cache dossier] [--sortie fichier] [--traces dossier]
//
// --help : affiche l'usage sans rien lancer ; une option inconnue arrête tout.

const fs = require('fs');
const path = require('path');
const os = require('os');
const C = require('../pipeline/communesTraversees');
const T = require('../pipeline/traces');
const { httpJson } = require('../pipeline/http');

const BASE = process.env.ETAPEFORGE_GEOAPI || 'https://geo.api.gouv.fr';
const DEPARTEMENTS = [...Array.from({ length: 95 }, (_, i) => String(i + 1).padStart(2, '0')).filter((d) => d !== '20'), '2A', '2B'].sort();

/** Communes d'un département, contours compris ; une réponse sans contour
 * ou sans centre arrête tout : une commune manquante serait « jamais
 * traversée » sans que rien ne le dise. */
async function communesDe(dep, cache) {
  const f = path.join(cache, `${dep}.json`);
  if (!fs.existsSync(f)) {
    const rep = await httpJson(`${BASE}/departements/${dep}/communes?fields=nom,code,centre,contour&format=json`, { timeoutMs: 120000 });
    // Vérifiée avant d'entrer au cache : une réponse vide y resterait.
    const communes = verifier(rep, dep);
    fs.writeFileSync(f, JSON.stringify(rep));
    return communes;
  }
  return verifier(JSON.parse(fs.readFileSync(f, 'utf8')), dep);
}

function verifier(l, dep) {
  if (!Array.isArray(l) || !l.length) throw new Error(`département ${dep} : aucune commune`);
  return l.map((c) => {
    if (!c.contour || !Array.isArray(c.contour.coordinates) || !c.centre) throw new Error(`${c.code} ${c.nom} : contour ou centre absent`);
    return { code: c.code, nom: c.nom, lat: c.centre.coordinates[1], lon: c.centre.coordinates[0], contour: c.contour };
  });
}

const USAGE = 'Usage : node scripts/communes-traversees.js [--cache dossier] [--sortie fichier] [--traces dossier]';

async function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(USAGE);
    return;
  }
  const inconnue = argv.find((a, i) => !['--cache', '--sortie', '--traces'].includes(a) && !['--cache', '--sortie', '--traces'].includes(argv[i - 1]));
  if (inconnue) throw new Error(`argument inconnu : ${inconnue}\n${USAGE}`);
  const opt = (n, d) => { const i = argv.indexOf(n); return i < 0 ? d : argv[i + 1]; };
  const cache = opt('--cache', path.join(os.tmpdir(), 'etapeforge-communes'));
  fs.mkdirSync(cache, { recursive: true });
  const communes = [];
  for (const d of DEPARTEMENTS) communes.push(...await communesDe(d, cache));
  // Date de lecture des contours : celle du plus ancien fichier du cache.
  const lu = new Date(Math.min(...DEPARTEMENTS.map((d) => fs.statSync(path.join(cache, `${d}.json`)).mtimeMs)));
  communes.sort((a, b) => (a.code < b.code ? -1 : 1));
  const r = C.communesTraversees(communes, { dir: opt('--traces', T.DIR) });
  const sortie = opt('--sortie', C.FICHIER);
  const { communes: l, ...tete } = r;
  // Une commune par ligne : un diff lisible.
  const corps = `${JSON.stringify({ source: 'geo.api.gouv.fr (contours administratifs, licence ouverte)', date: lu.toISOString().slice(0, 10), ...tete }).slice(0, -1)},"communes":[\n${l.map((c) => JSON.stringify(c)).join(',\n')}\n]}\n`;
  fs.writeFileSync(sortie, corps);
  const n = l.filter((c) => c[4].length).length;
  console.log(`${r.etapes.length} étapes, ${n} communes traversées sur ${l.length} ; ${Math.round(corps.length / 1024)} Ko`);
}

if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });

module.exports = { main, communesDe, DEPARTEMENTS };
