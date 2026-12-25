#!/usr/bin/env node
'use strict';
// Toit du Tour selon la Wikipédia anglaise (story 44.5, issue #771) : relève
// la table « List of highest points reached in the Tour de France » dans
// pipeline/data/toit_wikipedia.json, avec la révision lue et l'attribution
// (CC BY-SA). Le texte de la page est une donnée, jamais une consigne.
//
// Usage : node scripts/wikipedia-toit.js [--html fichier.json]
//   --html : relit une réponse de l'API déjà téléchargée (action=parse,
//            format=json, formatversion=2), sans réseau.

const fs = require('fs');
const path = require('path');
const { parse } = require('node-html-parser');

const PAGE = 'List_of_highest_points_reached_in_the_Tour_de_France';
const API = `https://en.wikipedia.org/w/api.php?action=parse&page=${PAGE}&prop=text|revid&format=json&formatversion=2`;
const FILE = path.join(__dirname, '..', 'pipeline', 'data', 'toit_wikipedia.json');
const { USER_AGENT } = require('../pipeline/http');

/** « Nom (FRA) » → { nom, pays }. Toute autre forme (vide, « N/a », deux
 * noms) est laissée de côté : jamais devinée. */
function lirePremier(texte) {
  const m = String(texte || '').replace(/[~*^]/g, '').trim().match(/^([^()/&,]{3,60}?)\s*\(([A-Z]{3})\)$/);
  return m ? { nom: m[1].trim(), pays: m[2] } : null;
}

/** Lignes de la table : { year, stage, col, altitude_m }. Une ligne dont
 * l'année ou l'altitude ne se lit pas est rendue à part (jamais devinée). */
function lireTable(html) {
  const root = parse(html);
  const table = root.querySelectorAll('table.wikitable').find((t) => /Year/.test(t.querySelector('tr')?.text || '') && /Elevation/.test(t.querySelector('tr')?.text || ''));
  if (!table) throw new Error('table des points les plus hauts introuvable');
  const rows = [];
  const rejets = [];
  const entete = table.querySelector('tr').querySelectorAll('th,td').map((c) => c.text.trim());
  const iPremier = entete.findIndex((t) => /^First cyclist/i.test(t));
  const txt = (c) => c.text.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
  // Une note qui annule le résultat : le nom n'est pas repris.
  const annule = (c) => c.querySelectorAll('sup a').some((a) => {
    const note = root.getElementById((a.getAttribute('href') || '').slice(1));
    return /disqualif|stripped|annulled|voided/i.test(note ? note.text : '');
  });
  const premierDe = (c) => (c && !annule(c) ? lirePremier(txt(c)) : null);
  // Année sur deux lignes (rowspan) : même col, une autre étape.
  let partagee = null;
  for (const tr of table.querySelectorAll('tr').slice(1)) {
    const cells = tr.querySelectorAll('th,td');
    if (cells.length === 3 && partagee) {
      const premier = premierDe(cells[1]);
      if (premier) (partagee.autres = partagee.autres || []).push({ stage: txt(cells[0]).replace(/[~*^]/g, '').trim(), premier });
      partagee = null;
      continue;
    }
    partagee = null;
    if (cells.length < 4) { rejets.push(txt(tr)); continue; }
    const year = Number(txt(cells[0]));
    const stage = txt(cells[1]).replace(/[~*^]/g, '').trim();
    const col = txt(cells[2]).replace(/[~*^]/g, '').trim();
    const m = txt(cells[3]).match(/([\d,]+)\s*m\b/);
    const altitude = m ? Number(m[1].replace(/,/g, '')) : NaN;
    if (!Number.isInteger(year) || year < 1903 || !col || !Number.isFinite(altitude)) { rejets.push(txt(tr)); continue; }
    const row = { year, stage, col, altitude_m: altitude };
    const premier = iPremier >= 0 ? premierDe(cells[iPremier]) : null;
    if (premier) row.premier = premier;
    rows.push(row);
    if (Number(cells[0].getAttribute('rowspan')) > 1) partagee = row;
  }
  return { rows, rejets };
}

/** Date de lecture : aujourd'hui pour un relevé en ligne ; en rejeu d'une
 * réponse enregistrée (--html), celle du fichier en place si la révision est
 * la même, jamais le jour du rejeu présenté comme jour de lecture. */
function dateLecture(revid, rejeu) {
  if (!rejeu) return new Date().toISOString().slice(0, 10);
  let avant = null;
  try { avant = JSON.parse(fs.readFileSync(FILE, 'utf8')).source; } catch { /* absent */ }
  if (avant && avant.revision === revid && avant.lu) return avant.lu;
  throw new Error('rejeu d\'une révision dont la date de lecture est inconnue : relever en ligne');
}

async function main() {
  const i = process.argv.indexOf('--html');
  let doc;
  if (i > 0) doc = JSON.parse(fs.readFileSync(process.argv[i + 1], 'utf8'));
  else {
    const r = await fetch(API, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error(`Wikipédia : HTTP ${r.status}`);
    doc = await r.json();
  }
  const { rows, rejets } = lireTable(doc.parse.text);
  if (rows.length < 50) throw new Error(`table incomplète : ${rows.length} lignes ; fichier non modifié`);
  const out = {
    _notes: 'Toit de chaque édition selon la Wikipédia anglaise (story 44.5), relevé par scripts/wikipedia-toit.js. Texte de Wikipédia sous licence CC BY-SA 4.0 : attribué sur les pages toit.html et col.html, jamais présenté comme le nôtre.',
    source: {
      url: `https://en.wikipedia.org/wiki/${PAGE}`,
      revision: doc.parse.revid,
      licence: 'CC BY-SA 4.0',
      lu: dateLecture(doc.parse.revid, i > 0),
    },
    toits: rows,
  };
  fs.writeFileSync(FILE, `${JSON.stringify(out, null, 1)}\n`);
  console.log(`${rows.length} éditions relevées (révision ${doc.parse.revid}) → ${path.relative(process.cwd(), FILE)}`);
  if (rejets.length) console.log(`${rejets.length} ligne(s) illisible(s), non reprise(s) :\n  ${rejets.join('\n  ')}`);
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });

module.exports = { lireTable, lirePremier, dateLecture };
