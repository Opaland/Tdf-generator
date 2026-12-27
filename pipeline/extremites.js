'use strict';
// Départ et arrivée vérifiés d'une étape (issue #977, story 44.21) : les
// positions de pipeline/data/stage_towns.json (confiance « ok » ou
// « verifie »), comparées aux bouts du tracé reconstitué. La reconstruction
// géocodait le seul nom de la ville : 142 extrémités publiées à plus de
// 20 km du bon endroit (relevé du 27/12/2026).

const fs = require('fs');
const path = require('path');
const { haversine, inLatLonBounds } = require('./geo');
const { foldName } = require('./editionPages');

const FILE = path.join(__dirname, 'data', 'stage_towns.json');
/** Au-delà, l'extrémité est dite mal placée. En dessous, l'écart tient
 * souvent au point retenu dans la commune ou à une station voisine. */
const SEUIL_KM = 10;
/** La reprise corrige dès cet écart : 5 km suffisent, à Chamonix, pour partir
 * du Brévent à 2 269 m. */
const SEUIL_REPRISE_KM = 4;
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

/** Même ville, à la précision près (« Nancy, France », « Paris: Eiffel Tower »). */
function memeLieu(a, b) {
  const n = (x) => foldName(String(x || '').split(/[,(:]/)[0]);
  return !!n(a) && n(a) === n(b);
}

/**
 * { depart, arrivee } : { lieu, lat, lon } ou null. Position fiable, et
 * seulement si le point de l'étape (`depart`, `arrivee` : ses libellés)
 * porte le nom de la ville : la curation part parfois d'ailleurs (Montgeron
 * et non Paris en 1903, col de Portet et non Saint-Lary-Soulan en 2021), et
 * l'éditeur peut changer un point.
 */
function positionsVerifiees(etape, toutes) {
  const s = etapeRelevee(etape, toutes);
  const p = (x, libelle) => (x && FIABLES.has(x.confidence) && inLatLonBounds(x.lat, x.lon) && memeLieu(x.label, libelle) ? { lieu: x.label, lat: x.lat, lon: x.lon } : null);
  return { depart: s ? p(s.start, etape.depart) : null, arrivee: s ? p(s.finish, etape.arrivee) : null };
}

/** Description d'une étape en base pour les fonctions ci-dessus. */
function decrire(edition, stage, waypoints) {
  return { annee: edition.year, categorie: edition.category, date: stage.date, nom: stage.name,
    depart: waypoints.length ? waypoints[0].label : null, arrivee: waypoints.length ? waypoints[waypoints.length - 1].label : null };
}

/** Extrémités du tracé à plus de SEUIL_KM de leur position vérifiée :
 * [{ role: 'départ' | 'arrivée', lieu, km }]. */
function extremitesMalPlacees(etape, debut, fin, toutes, seuilKm = SEUIL_KM) {
  const v = positionsVerifiees(etape, toutes);
  const out = [];
  for (const [role, vrai, trace] of [['départ', v.depart, debut], ['arrivée', v.arrivee, fin]]) {
    if (!vrai || !trace || !inLatLonBounds(trace.lat, trace.lon)) continue;
    const km = haversine(vrai, trace) / 1000;
    if (km > seuilKm) out.push({ role, lieu: vrai.lieu, km: Math.round(km) });
  }
  return out;
}

const geocodage = (w) => { try { return JSON.parse(w.geocode); } catch { return null; } };

/**
 * Étapes du Tour faites, dont un bout est mal placé (SEUIL_REPRISE_KM) par
 * la faute du géocodeur : [{ id, name, year, mal }]. Un bout posé à la main (sans
 * géocodage) ou déjà placé d'ici n'est pas repris : relancer ne tourne pas
 * en rond.
 */
function etapesAReprendre(db, toutes) {
  const etapes = db.prepare(`SELECT s.id, s.name, s.date, e.year, e.category FROM stages s JOIN editions e ON e.id = s.edition_id
    WHERE s.state = 'done' AND e.is_custom = 0
      AND NOT EXISTS (SELECT 1 FROM tracks t WHERE t.stage_id = s.id AND t.router = 'itineraire') ORDER BY s.id`).all();
  const bout = (ordre) => db.prepare(`SELECT lat, lon FROM elevation_samples WHERE stage_id = ? ORDER BY idx ${ordre} LIMIT 1`);
  const debut = bout('ASC');
  const fin = bout('DESC');
  const lire = db.prepare('SELECT label, geocode FROM waypoints WHERE stage_id = ? ORDER BY idx');
  const out = [];
  for (const s of etapes) {
    const w = lire.all(s.id);
    const mal = extremitesMalPlacees(decrire(s, s, w), debut.get(s.id), fin.get(s.id), toutes, SEUIL_REPRISE_KM);
    const fautif = mal.some((m) => { const g = geocodage(m.role === 'départ' ? w[0] : w[w.length - 1]); return g && g.source !== SOURCE; });
    if (fautif) out.push({ id: s.id, name: s.name, year: s.year, mal });
  }
  return out;
}

/**
 * Regénère une étape en oubliant ses positions géocodées (chaque point
 * l'était près du précédent) ; une position posée à la main reste. Si la
 * génération échoue, l'étape retrouve ses points et son état : l'ancien
 * tracé, toujours en base, reste publié avec son avis. `oublier: false` :
 * mêmes points, nouveau calcul (profil d'un tunnel).
 */
async function reprendre(db, id, generer, { oublier = true } = {}) {
  const points = db.prepare('SELECT id, lat, lon, kind, altitude_hint_m, geocode FROM waypoints WHERE stage_id = ?').all(id);
  const stage = db.prepare('SELECT state, progress, error FROM stages WHERE id = ?').get(id);
  const poser = db.prepare('UPDATE waypoints SET lat = ?, lon = ?, kind = ?, altitude_hint_m = ?, geocode = ? WHERE id = ?');
  db.transaction(() => {
    for (const w of points) {
      const g = geocodage(w);
      if (g && oublier) poser.run(null, null, w.kind, w.altitude_hint_m === g.ele ? null : w.altitude_hint_m, null, w.id);
    }
  })();
  try {
    await generer(id);
  } catch (err) {
    db.transaction(() => {
      for (const w of points) poser.run(w.lat, w.lon, w.kind, w.altitude_hint_m, w.geocode, w.id);
      db.prepare('UPDATE stages SET state = ?, progress = ?, error = ? WHERE id = ?').run(stage.state, stage.progress, stage.error, id);
    })();
    throw err;
  }
}

module.exports = { SOURCE, SEUIL_KM, etapeRelevee, memeLieu, positionsVerifiees, decrire, extremitesMalPlacees, etapesAReprendre, reprendre };
