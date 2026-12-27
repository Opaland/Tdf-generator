'use strict';
// Départ et arrivée vérifiés d'une étape (issue #977, story 44.21) : les
// positions de pipeline/data/stage_towns.json (confiance « ok » ou
// « verifie »), comparées aux bouts du tracé reconstitué. La reconstruction
// géocodait le seul nom de la ville : 142 extrémités publiées à plus de
// 20 km du bon endroit (relevé du 27/12/2026).

const fs = require('fs');
const path = require('path');
const { haversine, inLatLonBounds } = require('./geo');

const FILE = path.join(__dirname, 'data', 'stage_towns.json');
/** Au-delà, l'extrémité est dite mal placée. En dessous, l'écart tient
 * souvent au point retenu dans la commune ou à une station voisine. */
const SEUIL_KM = 10;
/** Valeur de `source` dans le géocodage d'un waypoint posé d'ici. */
const SOURCE = 'stage_towns';
const FIABLES = new Set(['ok', 'verifie']);

let cache = null;
function editions() {
  if (!cache) {
    try { cache = JSON.parse(fs.readFileSync(FILE, 'utf8')).editions || {}; } catch { cache = {}; }
  }
  return cache;
}

/**
 * Étape de stage_towns.json qui correspond à une étape importée : même
 * édition, même date, et un nom qui porte les deux villes (« Départ →
 * Arrivée » d'abord : le même jour, un circuit « Pau → Pau » et « Pau →
 * Luchon » contiennent tous deux « Pau »). Null si rien ne correspond, ou
 * plusieurs. Une étape créée à la main à la même date n'est pas celle du Tour.
 */
function etapeRelevee({ annee, categorie, date, nom }, toutes = editions()) {
  const e = toutes[categorie === 'femmes' ? `${annee}-femmes` : String(annee)];
  if (!e || !date) return null;
  const jour = (e.stages || []).filter((s) => s.date === date);
  const texte = String(nom || '');
  const deux = jour.filter((s) => s.start && s.start.label && s.finish && s.finish.label);
  const exact = deux.filter((s) => texte.endsWith(`${s.start.label} → ${s.finish.label}`));
  const l = exact.length ? exact : deux.filter((s) => texte.includes(s.start.label) && texte.includes(s.finish.label));
  return l.length === 1 ? l[0] : null;
}

/** { depart, arrivee } : { lieu, lat, lon } ou null, positions fiables seulement. */
function positionsVerifiees(etape, toutes) {
  const s = etapeRelevee(etape, toutes);
  const p = (x) => (x && FIABLES.has(x.confidence) && inLatLonBounds(x.lat, x.lon) ? { lieu: x.label, lat: x.lat, lon: x.lon } : null);
  return { depart: s ? p(s.start) : null, arrivee: s ? p(s.finish) : null };
}

/** Extrémités du tracé à plus de SEUIL_KM de leur position vérifiée :
 * [{ role: 'départ' | 'arrivée', lieu, km }]. */
function extremitesMalPlacees(etape, debut, fin, toutes) {
  const v = positionsVerifiees(etape, toutes);
  const out = [];
  for (const [role, vrai, trace] of [['départ', v.depart, debut], ['arrivée', v.arrivee, fin]]) {
    if (!vrai || !trace || !inLatLonBounds(trace.lat, trace.lon)) continue;
    const km = haversine(vrai, trace) / 1000;
    if (km > SEUIL_KM) out.push({ role, lieu: vrai.lieu, km: Math.round(km) });
  }
  return out;
}

/**
 * Remet en génération les étapes du Tour dont le tracé part ou arrive au
 * mauvais endroit : tous leurs points géocodés sont à chercher de nouveau
 * (chacun l'était près du précédent). Une position posée par la curation ou
 * l'éditeur (sans géocodage) reste, et une étape dont l'extrémité fautive
 * n'a pas été géocodée, ou l'a déjà été d'ici, n'est pas reprise : la
 * relance ne tourne pas en rond. Rend les identifiants repris.
 */
function reprendreMalPlacees(db, toutes) {
  const etapes = db.prepare(`SELECT s.id, s.name, s.date, e.year, e.category FROM stages s JOIN editions e ON e.id = s.edition_id
    WHERE s.state = 'done' AND COALESCE(e.is_custom, 0) = 0 ORDER BY s.id`).all();
  const bout = (ordre) => db.prepare(`SELECT lat, lon FROM elevation_samples WHERE stage_id = ? ORDER BY idx ${ordre} LIMIT 1`);
  const debut = bout('ASC');
  const fin = bout('DESC');
  const lire = db.prepare('SELECT id, altitude_hint_m, geocode FROM waypoints WHERE stage_id = ? ORDER BY idx');
  const vider = db.prepare('UPDATE waypoints SET lat = NULL, lon = NULL, geocode = NULL, altitude_hint_m = ? WHERE id = ?');
  const brouillon = db.prepare("UPDATE stages SET state = 'draft' WHERE id = ?");
  const reprises = [];
  db.transaction(() => {
    for (const s of etapes) {
      const mal = extremitesMalPlacees({ annee: s.year, categorie: s.category, date: s.date, nom: s.name }, debut.get(s.id), fin.get(s.id), toutes);
      if (!mal.length) continue;
      const points = lire.all(s.id).map((w) => { let g = null; try { g = JSON.parse(w.geocode); } catch { /* illisible : comme absent */ } return { ...w, g }; });
      const bouts = mal.map((m) => (m.role === 'départ' ? points[0] : points[points.length - 1]));
      if (!bouts.some((w) => w && w.g && w.g.source !== SOURCE)) continue;
      for (const w of points) if (w.g) vider.run(w.altitude_hint_m === w.g.ele ? null : w.altitude_hint_m, w.id);
      brouillon.run(s.id);
      reprises.push(s.id);
    }
  })();
  return reprises;
}

module.exports = { SOURCE, reprendreMalPlacees, SEUIL_KM, etapeRelevee, positionsVerifiees, extremitesMalPlacees };
