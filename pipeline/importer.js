'use strict';
// Import d'une édition historique : liste des étapes depuis Wikipédia →
// tables editions / stages / waypoints. La reconstruction (routage/altimétrie)
// est faite ensuite par le pipeline standard (generateStage), étape par étape.

const { getDb } = require('../backend/db');
const {
  fetchEditionHtml,
  parseStagesFromHtml,
  reconstructionWaypoints,
  curatedRoutingProfile,
  editionNotes,
  stageCurationKey,
} = require('./wikipedia');
const { correctStage, editionKey } = require('./officialCorrections');
const { isOffline } = require('./http');
const parcoursAnnonces = require('./parcoursAnnonces');

const CATEGORIES = ['hommes', 'femmes'];

/**
 * Importe (ou ré-importe) l'édition d'une année et d'une catégorie (hommes
 * par défaut). Écrase l'édition existante de la même année **et catégorie**
 * — la clé d'édition est le couple (year, category), pas l'année seule :
 * importer Femmes et Hommes la même année n'écrase plus l'un des deux
 * (Chantier L, Tour de France Femmes — collision documentée dans
 * docs/PRESENTATION.md avant d'être corrigée ici). Retourne
 * { edition, stages: [{id, ...}] }.
 */
async function importEdition(year, { category = 'hommes', onProgress, refuseIfGenerated = false } = {}) {
  year = typeof year === 'string' && /^\d+$/.test(year.trim()) ? Number(year) : year;
  if (!Number.isInteger(year) || year < 1903 || year > 2100) {
    // .status : consommé par wrap() (backend/server.js) pour renvoyer 400
    // plutôt que 500 — erreur de validation d'entrée, pas une panne serveur
    // (trouvaille de sprint dédié : cette garde manquait ici alors qu'elle
    // était déjà posée juste en dessous sur la catégorie).
    throw Object.assign(new Error(`Année invalide : ${year} (attendu : un entier de 1903 à 2100)`), { status: 400 });
  }
  if (!CATEGORIES.includes(category)) {
    // .status : consommé par wrap() (backend/server.js) pour renvoyer 400
    // plutôt que 500 — erreur de validation d'entrée, pas une panne serveur.
    throw Object.assign(new Error(`Catégorie invalide : ${category} (attendu : ${CATEGORIES.join(' ou ')})`), { status: 400 });
  }
  const label = category === 'femmes' ? `Tour de France Femmes ${year}` : `Tour de France ${year}`;
  if (onProgress) onProgress({ step: 'import', detail: `Récupération de la liste des étapes ${label}`, percent: 5 });

  const db = getDb();
  // Un tour personnalisé (is_custom = 1) n'est jamais l'édition Wikipédia de
  // son année : sans ce filtre, réimporter 1903 supprimait un « Mon tour 1903 »
  // et toutes ses étapes (revue globale du 19/10/2026).
  const existingSql = 'SELECT id FROM editions WHERE year = ? AND category = ? AND is_custom = 0';
  // Réimporter remplace l'édition et toutes ses étapes : une étape déjà
  // générée (parfois de longues minutes de routage) serait perdue, et son id
  // avec elle (favoris, liens de comparaison). L'API refuse donc par défaut
  // (refuseIfGenerated) ; l'utilisateur confirme explicitement. Contrôlé
  // avant l'appel Wikipédia (pas de réseau pour rien) ET de nouveau dans la
  // transaction qui supprime : une génération lancée pendant l'appel réseau
  // serait sinon effacée (relecture adverse).
  const refuseIfStagesGenerated = () => {
    if (!refuseIfGenerated) return;
    const prev = db.prepare(existingSql).get(year, category);
    const generated = prev
      ? db.prepare("SELECT COUNT(*) AS n FROM stages WHERE edition_id = ? AND state IN ('done', 'generating') AND id NOT IN (SELECT stage_id FROM tracks WHERE router = 'trace')").get(prev.id).n
      : 0;
    if (generated > 0) {
      const s = generated > 1 ? 's' : '';
      throw Object.assign(
        new Error(`${label} déjà importé avec ${generated} étape${s} générée${s} ou en cours de génération : le réimporter les effacerait`),
        { status: 409, editionId: prev.id, generated }
      );
    }
  };
  refuseIfStagesGenerated();

  // Édition pas encore courue : son parcours annoncé, lu dans le dépôt
  // (#1120), jamais Wikipédia — ni réseau, ni vainqueur.
  const annonce = parcoursAnnonces.annonce(year, category);
  const parsed = annonce
    ? parcoursAnnonces.etapesAnnoncees(annonce)
    : parseStagesFromHtml(await fetchEditionHtml(year, category), year);
  if (onProgress) onProgress({ step: 'import', detail: `${parsed.length} étapes trouvées`, percent: 40 });

  const notes = editionNotes(year, category);
  const sourceInfo = annonce ? parcoursAnnonces.sourceEdition(annonce) : {
    liste_etapes: isOffline()
      ? `fixture locale (structure Wikipédia « ${label} », CC BY-SA) — mode hors-ligne`
      : `en.wikipedia.org — « ${label} » (CC BY-SA)`,
    points_de_passage: 'parcours curés (historic_routes.json), d\'après Wikipédia / bikeraceinfo.com',
    notes,
  };

  const result = db.transaction(() => {
    refuseIfStagesGenerated();
    const existing = db.prepare(existingSql).get(year, category);
    if (existing) {
      // Une trace GPX rangée dans cette édition ne se recalcule pas : elle
      // sort de l'édition au lieu d'être effacée (#985).
      db.prepare("UPDATE stages SET edition_id = NULL WHERE edition_id = ? AND id IN (SELECT stage_id FROM tracks WHERE router = 'trace')").run(existing.id);
      db.prepare('DELETE FROM stages WHERE edition_id = ?').run(existing.id);
      db.prepare('DELETE FROM editions WHERE id = ?').run(existing.id);
    }
    const ed = db
      .prepare('INSERT INTO editions (year, name, is_custom, category, source) VALUES (?, ?, 0, ?, ?)')
      .run(year, label, category, JSON.stringify(sourceInfo));
    const editionId = ed.lastInsertRowid;

    const insStage = db.prepare(
      `INSERT INTO stages (edition_id, stage_order, name, date, stage_type, status,
         official_distance_km, state, source, routing_profile)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)`
    );
    const insWp = db.prepare(
      `INSERT INTO waypoints (stage_id, idx, label, kind, lat, lon, altitude_hint_m, bonus_sec, source, country_hint, region_hint)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    // Occurrences par numéro officiel : la quasi-totalité des numéros
    // n'apparaissent qu'une fois, mais une étape scindée en deux journées
    // (ex. 1934 étape 21) partage le même numéro Wikipédia entre deux étapes
    // distinctes — stageCurationKey() (pipeline/wikipedia.js) a besoin de
    // savoir combien d'occurrences existent et laquelle celle-ci est pour
    // choisir la bonne entrée curée (suffixe 'a'/'b'/…) sans jamais appliquer
    // la même curation aux deux à la fois.
    const numberOccurrenceCounts = new Map();
    for (const s of parsed) numberOccurrenceCounts.set(s.number, (numberOccurrenceCounts.get(s.number) || 0) + 1);
    const numberOccurrenceSeen = new Map();

    const stages = [];
    for (const raw of parsed) {
      const occurrenceCount = numberOccurrenceCounts.get(raw.number);
      const occurrenceIndex = numberOccurrenceSeen.get(raw.number) || 0;
      numberOccurrenceSeen.set(raw.number, occurrenceIndex + 1);
      // Corrections sourcées (Epic 33.19, pipeline/data/official_corrections.json) :
      // la valeur Wikipédia d'origine reste dans la source de l'étape.
      const { stage: s, applied } = correctStage(raw, `${editionKey(year, category)}/${stageCurationKey(raw.number, occurrenceIndex, occurrenceCount)}`);
      const corrected = (f) => applied.some((a) => a.field === f);
      // Prologue (numéroté 0, voir wikipedia.js) : jamais « Étape 0 », son
      // propre libellé. Un circuit non-Prologue (contre-la-montre par
      // équipes en boucle, départ = arrivée) garde son numéro mais évite la
      // flèche redondante vers la même ville (voir parseCircuitCourse()).
      const name = s.isPrologue
        ? `Prologue : ${s.start}`
        : s.start === s.finish
          ? `Étape ${s.number} : ${s.start} (circuit)`
          : `Étape ${s.number} : ${s.start} → ${s.finish}`;
      const lu = (...champs) => (annonce ? s.sourceUrl : champs.some(corrected) ? 'wikipedia, corrigé (source citée)' : 'wikipedia');
      const stageSource = {
        villes: lu('start', 'finish'),
        distance_officielle: lu('distanceKm'),
        date: lu('dateIso'),
        type: annonce ? s.sourceUrl : 'wikipedia',
        vainqueur: s.winner || null,
        ligne_source: s.sourceRow,
        ...(applied.length ? { corrections: applied } : {}),
      };
      const r = insStage.run(
        editionId, s.number, name, s.dateIso || s.dateText, s.type || null,
        annonce ? parcoursAnnonces.STATUT : 'historique', s.distanceKm, JSON.stringify(stageSource),
        curatedRoutingProfile(year, s, category, occurrenceIndex, occurrenceCount)
      );
      const stageId = r.lastInsertRowid;
      const wps = reconstructionWaypoints(year, s, category, occurrenceIndex, occurrenceCount);
      // Arrivée annoncée que son nom seul placerait ailleurs (#1120).
      if (s.finishPosition) Object.assign(wps[wps.length - 1], { lat: s.finishPosition.lat, lon: s.finishPosition.lon });
      wps.forEach((wp, i) => {
        insWp.run(stageId, i, wp.label, wp.kind, wp.lat ?? null, wp.lon ?? null, wp.altitude_hint_m ?? null, wp.bonus_sec ? JSON.stringify(wp.bonus_sec) : null, annonce ? 'parcours annoncé' : wp.source, wp.country_hint ?? null, wp.region_hint ?? null);
      });
      stages.push({ id: stageId, number: s.number, name, distanceKm: s.distanceKm });
    }
    return { editionId, stages };
  })();

  if (onProgress) onProgress({ step: 'import', detail: `Édition ${label} importée (${result.stages.length} étapes)`, percent: 100 });
  const edition = db.prepare('SELECT * FROM editions WHERE id = ?').get(result.editionId);
  return { edition, stages: result.stages };
}

// Le Tour de France ne s'est pas couru pendant les deux guerres mondiales
// (1915-1918, 1940-1946) — fait structurel bien établi, indépendant de toute
// donnée de parcours (ville, col, distance) que ce dépôt exige normalement
// sourcée (CLAUDE.md règle 9) : sert uniquement à borner la plage d'années
// tentées ci-dessous, jamais à affirmer un fait de course. Une erreur sur ces
// bornes ne casserait rien silencieusement — l'année en trop échouerait
// simplement (pas de fixture/donnée Wikipédia), une année manquante ne
// serait juste pas tentée.
const WAR_GAP_YEARS = new Set([1915, 1916, 1917, 1918, 1940, 1941, 1942, 1943, 1944, 1945, 1946]);
// Dernière édition déjà courue : borne de l'import en masse et des chiffres
// historiques. Les éditions seulement annoncées (parcoursAnnonces.js) vont
// au-delà et s'importent une par une (#1120).
const LAST_KNOWN_YEAR = 2026;

/** Liste des années de Tour de France valides, 1903 à LAST_KNOWN_YEAR, hors
 * les deux guerres mondiales. */
function allTdfYears() {
  const years = [];
  for (let y = 1903; y <= LAST_KNOWN_YEAR; y++) {
    if (!WAR_GAP_YEARS.has(y)) years.push(y);
  }
  return years;
}

/**
 * Importe toutes les éditions du Tour de France Hommes (1903 → LAST_KNOWN_YEAR,
 * hors guerres mondiales) via `importEdition()`, une par une. Volontairement
 * limité à `category: 'hommes'` : le Tour de France Femmes n'a pas
 * d'équivalent « toutes les années disponibles » établi ici (Chantier L —
 * import Femmes une édition à la fois via `importEdition(year, { category:
 * 'femmes' })`, mêmes garanties anti-collision). Une édition qui échoue
 * (pas de fixture locale en mode hors-ligne, page Wikipédia introuvable ou
 * mal formée, etc.) n'interrompt pas les suivantes — chaque échec est
 * collecté avec sa raison plutôt que masqué (pas de troncature silencieuse).
 * @returns { total, imported: [{year, editionId, stagesCount}], failed: [{year, error}] }
 */
async function importAllEditions({ onProgress, refuseIfGenerated = false } = {}) {
  const years = allTdfYears();
  const imported = [];
  const failed = [];
  const skipped = [];
  for (let i = 0; i < years.length; i++) {
    const year = years[i];
    if (onProgress) {
      onProgress({ year, index: i + 1, total: years.length, imported: imported.length, failed: failed.length });
    }
    try {
      const { edition, stages } = await importEdition(year, { refuseIfGenerated });
      imported.push({ year, editionId: edition.id, stagesCount: stages.length });
    } catch (err) {
      // 409 (refuseIfGenerated) : édition déjà générée, laissée intacte —
      // pas un échec. Le bouton « Importer toutes les éditions » le demande ;
      // scripts/import-all-and-generate.js (catalogue complet, pages.yml) et
      // la démo gardent le remplacement intégral, pour qu'une curation
      // modifiée dans historic_routes.json soit toujours reprise.
      if (err.status === 409) skipped.push({ year, editionId: err.editionId, generated: err.generated });
      else failed.push({ year, error: String(err.message || err) });
    }
  }
  return { total: years.length, imported, failed, skipped };
}

module.exports = { importEdition, importAllEditions, allTdfYears, CATEGORIES, LAST_KNOWN_YEAR };
