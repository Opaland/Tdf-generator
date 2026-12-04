#!/usr/bin/env node
'use strict';
// Audit mécanique des itinéraires curés (issue #761) contre les règles de
// docs/CURATION-REGLES.md, sur une plage d'années. Lecture seule : rien n'est
// écrit dans pipeline/data/. Le script trie, Mireille juge : chaque point
// signalé reste à vérifier sur le profil avant toute correction.
//
// Contrôles hors ligne (sur le fichier tel quel) :
//   voiture      règle 16 : route_check compté avec des tronçons en voiture
//   okAllerRetour règle 24 : étape « ok » avec un aller-retour stocké
//   allerRetour  règle 9  : étape hors tolérance avec un aller-retour stocké
//   horsSansNote règle 13 : étape hors tolérance sans cause écrite
//   ligneDroite  règle 11 : ligne droite plus longue que le km du profil
//                           + marge (10 km depuis le départ)
//   sansMotif    règle 21 : point non placé sans « non placé : … »
//   ancre        règle 22 : départ ou arrivée loin de l'ancre stage_towns,
//                           sans note de départ réel (règle 25)
//   sansControle           : étape sans route_check
// Contrôle réseau (option --alti, France seulement) :
//   altitude     règle 14 : MNT de la Géoplateforme au point contre l'altitude
//                           imprimée (« N m imprimés »), écart > 100 m. Un
//                           point à la fois : l'appel par lots a donné des
//                           valeurs fausses (Calvi à −737 m, 04/12/2026).
//
// Usage : node scripts/audit-curation.js <année min> [année max] [--alti] [--json]

const fs = require('fs');
const path = require('path');
const { haversine } = require('../pipeline/geo');
const { townsStageFor } = require('../pipeline/placeSearch');

const DATA = path.join(__dirname, '..', 'pipeline', 'data');
const ALTI_ECART_M = 100;
const ANCRE_KM = 3;
const UA = 'EtapeForge-curation/1.0 (https://github.com/Opaland/Tdf-generator)';

const placed = (t) => Number.isFinite(t.lat) && Number.isFinite(t.lon);
const distKm = (a, b) => haversine(a, b) / 1000;

/** Altitude imprimée lue dans la note (« 1569 m imprimés »), sinon null. */
function altitudeImprimee(note) {
  const m = String(note || '').match(/(?:^|; )(\d[\d   ]*) m imprimés/);
  if (!m) return null;
  const v = Number(m[1].replace(/[   ]/g, ''));
  return Number.isFinite(v) ? v : null;
}

/** Étape de stage_towns.json pour une clé d'itinéraire (« 7 », « 1a »). */
function ancreEtape(stageTowns, annee, cle) {
  const ed = stageTowns && stageTowns.editions && stageTowns.editions[annee];
  return townsStageFor((ed && ed.stages) || [], cle) || null;
}

/**
 * Contrôles hors ligne d'une plage d'années. Rend { compte, constats } où
 * constats est une liste { regle, etape, message }.
 */
function auditer(itineraires, stageTowns, de, a, { margeLigne = 1 } = {}) {
  const constats = [];
  const ajoute = (regle, etape, message) => constats.push({ regle, etape, message });
  for (const annee of Object.keys(itineraires.editions || {}).sort()) {
    if (annee < String(de) || annee > String(a)) continue;
    for (const [cle, etape] of Object.entries(itineraires.editions[annee].stages || {})) {
      const id = `${annee}/${cle}`;
      const towns = etape.towns || [];
      const c = etape.route_check;
      if (!c) ajoute('sansControle', id, 'aucun route_check');
      else {
        const ok = Math.abs(c.delta_pct) <= c.tolerance_pct;
        if (c.car_legs > 0) ajoute('voiture', id, `${c.car_legs} tronçon(s) en voiture, ${c.delta_pct} %`);
        if (c.backtracks > 0) ajoute(ok ? 'okAllerRetour' : 'allerRetour', id, `${c.backtracks} aller-retour, ${c.delta_pct} %`);
        if (!ok && !/tolérance|écart|%/.test(etape.note || '')) ajoute('horsSansNote', id, `${c.delta_pct} %`);
      }
      let prec = null;
      for (const t of towns) {
        if (!placed(t)) {
          if (!/non placé :/.test(t.note || '')) ajoute('sansMotif', id, `km ${t.km} ${t.label}`);
          continue;
        }
        if (prec) {
          const d = distKm(prec, t);
          const dk = t.km - prec.km;
          const marge = prec.km === 0 ? 10 : margeLigne;
          if (d > dk + marge) ajoute('ligneDroite', id, `${prec.label} (${prec.km}) → ${t.label} (${t.km}) : ${d.toFixed(1)} km à vol d'oiseau pour ${dk.toFixed(1)}`);
        }
        prec = t;
      }
      const ancre = ancreEtape(stageTowns, annee, cle);
      if (ancre) {
        const bouts = [['départ', towns[0], ancre.start], ['arrivée', towns[towns.length - 1], ancre.finish]];
        for (const [role, t, ref] of bouts) {
          if (!t || !placed(t) || !ref || !placed(ref)) continue;
          if (/règle 2[25]|départ réel|départ fictif|circuit/i.test(`${t.note || ''} ${t.label}`)) continue;
          // Lieu imprimé plus précis que la ville de l'ancre (« Paris
          // Champs-Élysées », « Mende (aérodrome) ») : l'écart est attendu.
          if (t.label !== ref.label && t.label.includes(ref.label)) continue;
          const d = distKm(t, ref);
          if (d > ANCRE_KM) ajoute('ancre', id, `${role} ${t.label} à ${d.toFixed(1)} km de l'ancre stage_towns (${ref.label})`);
        }
      }
    }
  }
  const compte = {};
  for (const x of constats) compte[x.regle] = (compte[x.regle] || 0) + 1;
  return { compte, constats };
}

/** Points placés portant une altitude imprimée, dans la plage. */
function pointsAvecAltitude(itineraires, de, a) {
  const pts = [];
  for (const annee of Object.keys(itineraires.editions || {}).sort()) {
    if (annee < String(de) || annee > String(a)) continue;
    for (const [cle, etape] of Object.entries(itineraires.editions[annee].stages || {})) {
      for (const t of etape.towns || []) {
        const imp = altitudeImprimee(t.note);
        if (placed(t) && imp != null) pts.push({ etape: `${annee}/${cle}`, label: t.label, km: t.km, lat: t.lat, lon: t.lon, imp, note: t.note || '' });
      }
    }
  }
  return pts;
}

/**
 * Témoin d'altitude (règle 14). `mnt(point)` rend l'altitude au point ou
 * null (hors couverture) ; injecté en test. Un point déjà tranché par sa note
 * (MNT, relief, source qui dévie) n'est pas resignalé.
 */
async function auditerAltitudes(points, mnt) {
  const constats = [];
  for (const p of points) {
    const z = await mnt(p);
    if (z == null) continue;
    const ecart = Math.round(z - p.imp);
    if (Math.abs(ecart) <= ALTI_ECART_M) continue;
    if (/MNT|relief|source dévie|au-dessus/.test(p.note)) continue;
    constats.push({ regle: 'altitude', etape: p.etape, message: `km ${p.km} ${p.label} : ${p.imp} m imprimés, ${Math.round(z)} m au MNT (${ecart > 0 ? '+' : ''}${ecart})` });
  }
  return constats;
}

/** Valeur du MNT IGN exploitable : hors de la couverture (Luxembourg, mer),
 * la réponse vaut 0 exact ou une sentinelle très négative (04/12/2026). */
function altitudeValide(z) {
  return Number.isFinite(z) && z > -1000 && z !== 0 ? z : null;
}

/** MNT de la Géoplateforme, un point par requête. */
function mntGeoplateforme({ pauseMs = 300 } = {}) {
  return async (p) => {
    await new Promise((r) => setTimeout(r, pauseMs));
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const url = `https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?lon=${p.lon}&lat=${p.lat}&resource=ign_rge_alti_wld&zonly=true`;
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctl.signal });
      if (!r.ok) return null;
      const z = ((await r.json()).elevations || [])[0];
      return altitudeValide(z);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };
}

async function main() {
  const args = process.argv.slice(2);
  const annees = args.filter((x) => /^\d{4}$/.test(x));
  if (!annees.length) {
    console.error('Usage : node scripts/audit-curation.js <année min> [année max] [--alti] [--json]');
    process.exit(2);
  }
  const [de, a = annees[0]] = annees;
  const itineraires = JSON.parse(fs.readFileSync(path.join(DATA, 'stage_itineraries.json'), 'utf8'));
  const stageTowns = JSON.parse(fs.readFileSync(path.join(DATA, 'stage_towns.json'), 'utf8'));
  const res = auditer(itineraires, stageTowns, de, a);
  if (args.includes('--alti')) {
    const alt = await auditerAltitudes(pointsAvecAltitude(itineraires, de, a), mntGeoplateforme());
    res.constats.push(...alt);
    res.compte.altitude = alt.length;
  }
  if (args.includes('--json')) {
    console.log(JSON.stringify(res, null, 1));
    return;
  }
  console.log(`Audit de curation ${de}-${a} : ${JSON.stringify(res.compte)}`);
  for (const x of res.constats) console.log(`${x.regle}\t${x.etape}\t${x.message}`);
}

if (require.main === module) main().catch((err) => { console.error(err); process.exit(1); });

module.exports = { altitudeValide, auditer, auditerAltitudes, pointsAvecAltitude, altitudeImprimee, ancreEtape, ALTI_ECART_M };
