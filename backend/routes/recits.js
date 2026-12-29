'use strict';
// Récit d'une étape historique rédigé par Claude (story 41.4) : lecture seule
// de pipeline/data/stage_narratives.json. Le serveur n'appelle jamais l'API
// Claude (génération par scripts/generate-recits.js) ; un récit dont les faits
// ont changé depuis la rédaction n'est pas rendu.

const { getDb } = require('../db');
const EF = require('../../frontend/common.js');
const { ID_URL_RE } = require('../apiHelpers');
const { stageLabels } = require('../../pipeline/placeSearch');
const { currentNarrative, stageDate, curatedKeys } = require('../../pipeline/recits');
const { texteCourant, communesAvecTexte, comparaison } = require('../../pipeline/textes');

/** Identifiant de fiche de col (col.html?id=…) ou de commune : lettres,
 * chiffres, tirets. */
const COL_ID_RE = /^[a-z0-9][a-z0-9-]{0,99}$/;

/** Libellé (« 14 », « 12a ») d'une étape parmi les étapes de son édition.
 * Les étapes personnelles (créées à la main, traces) n'en ont pas et ne
 * comptent pas dans les demi-étapes : une étape créée avec le numéro d'une
 * vraie étape lui ferait perdre son libellé (#1166). */
function libelle(db, st) {
  if (st.stage_order == null || EF.etapePersonnelle(st.source)) return null;
  const list = db.prepare('SELECT id, stage_order, source FROM stages WHERE edition_id = ? ORDER BY stage_order, id').all(st.edition_id)
    .filter((r) => !EF.etapePersonnelle(r.source));
  return stageLabels(list.map((r) => r.stage_order))[list.findIndex((r) => r.id === st.id)];
}

/** Année et libellé d'une étape historique importée d'une édition masculine,
 * ou null. Une édition créée à la main (sans `source`, même numérotée comme
 * une année du Tour) n'en a pas ; et la date de l'étape doit être celle des
 * faits, pour qu'une étape réordonnée (stage_order modifié) ne reçoive pas le
 * récit d'une autre (relecture adverse). */
function stageKey(db, id) {
  const st = db.prepare('SELECT id, edition_id, date, stage_order, source FROM stages WHERE id = ?').get(id);
  if (!st || st.edition_id == null) return null;
  const ed = db.prepare('SELECT year, is_custom, category, source FROM editions WHERE id = ?').get(st.edition_id);
  if (!ed || ed.is_custom || ed.year == null || !ed.source || (ed.category && ed.category !== 'hommes')) return null;
  const key = libelle(db, st);
  const expected = key && stageDate(ed.year, key);
  if (!expected || st.date !== expected) return null;
  return { year: ed.year, key };
}

/** Clé publique (« 12a ») d'une étape d'une édition du Tour, femmes
 * comprises, ou null (tour personnel, étape personnelle ou sans numéro).
 * Sert au nom des fichiers : sans le contrôle de date de stageKey, qui
 * protège les récits. */
function cleEtape(db, id) {
  const st = db.prepare('SELECT id, edition_id, stage_order, source FROM stages WHERE id = ?').get(id);
  if (!st || st.edition_id == null) return null;
  const ed = db.prepare('SELECT year, is_custom FROM editions WHERE id = ?').get(st.edition_id);
  if (!ed || ed.is_custom || ed.year == null) return null;
  return libelle(db, st);
}

/** Itinéraire transcrit d'une étape de la base, ou null : stageKey, et la
 * clé doit exister dans l'itinéraire de l'année (un prologue non transcrit
 * donnait un lien vers « étape 0 », qui retombait sur la première étape). */
function itineraireDe(db, id) {
  const k = stageKey(db, id);
  return k && curatedKeys(k.year).includes(k.key) ? k : null;
}

/** Fiche de reconstitution de chaque étape transcrite reconnue par
 * stageKey : `{ "1978": { "16": <id> } }` (issue #698). Seulement une étape
 * générée (`state = 'done'`) : le site statique n'écrit pas la fiche des
 * autres, et en local ouvrir un brouillon lancerait sa génération
 * (relecture adverse). Deux fiches pour la même étape : la plus ancienne. */
function reconstitutions(db) {
  const out = {};
  for (const { id } of db.prepare("SELECT id FROM stages WHERE edition_id IS NOT NULL AND state = 'done' ORDER BY id").all()) {
    const k = itineraireDe(db, id);
    if (!k) continue;
    const an = out[k.year] || (out[k.year] = {});
    if (!(k.key in an)) an[k.key] = id;
  }
  return out;
}

/** Page d'édition avec le type de ses étapes (#1023), lu en base pour les
 * seules étapes que stageKey reconnaît : la transcription n'en porte aucun.
 * Sans import, la page reste sans type. */
function avecTypes(db, page) {
  const types = {};
  const rows = db.prepare(
    'SELECT s.id, s.stage_type FROM stages s JOIN editions e ON e.id = s.edition_id WHERE e.year = ? ORDER BY s.id'
  ).all(page.year);
  for (const { id, stage_type: type } of rows) {
    if (!type) continue;
    const k = itineraireDe(db, id);
    if (k && !(k.key in types)) types[k.key] = EF.typeEtape(type);
  }
  return { ...page, stages: page.stages.map((s) => (types[s.key] ? { ...s, type: types[s.key] } : s)) };
}

/** Récits à jour d'une édition curée, par clé d'étape (issue #712) — pour
 * le détail d'étape d'edition.html. Un récit périmé n'est pas rendu. */
function recitsDeLAnnee(year) {
  const out = {};
  for (const key of curatedKeys(year)) {
    const n = currentNarrative(year, key);
    if (n) out[key] = n;
  }
  return out;
}

/** Récits d'étape de l'année et récit de l'édition (issue #677), à jour
 * seulement — la forme lue par edition.html, en local comme en statique. */
function recitsEtEdition(year) {
  // Différences calculées avec l'édition précédente curée (issue #680).
  // Texte rédigé à partir de ces seules différences (#680, partie 2).
  return {
    recits: recitsDeLAnnee(year), edition: texteCourant('edition', String(year)),
    comparaison: comparaison(year), comparaison_texte: texteCourant('comparaison', String(year)),
  };
}

/** Histoire d'un col (issue #678), à jour seulement — la forme lue par
 * col.html, en local comme en statique. */
function recitCol(id) {
  return { recit: COL_ID_RE.test(String(id)) ? texteCourant('col', String(id)) : null };
}

/** « Le Tour chez moi » d'une commune (issue #679), à jour seulement. */
function recitCommune(id) {
  return { recit: COL_ID_RE.test(String(id)) ? texteCourant('commune', String(id)) : null };
}

module.exports = function registerRecits(app) {
  // Communes qui ont un texte à jour (#679) : { id: [nom, lat, lon] }, pour
  // que passages.html ne demande que les textes qui existent.
  app.get('/api/passages/recits', (req, res) => {
    res.json(communesAvecTexte());
  });
  app.get('/api/passages/recit/:id', (req, res) => {
    if (!COL_ID_RE.test(req.params.id)) return res.status(400).json({ error: 'identifiant de commune invalide' });
    res.json(recitCommune(req.params.id));
  });
  app.get('/api/cols-history/:id/recit', (req, res) => {
    if (!COL_ID_RE.test(req.params.id)) return res.status(400).json({ error: 'identifiant de col invalide' });
    res.json(recitCol(req.params.id));
  });
  app.get('/api/reconstitutions', (req, res) => {
    res.json(reconstitutions(getDb()));
  });
  app.get('/api/recits/:year', (req, res) => {
    if (!/^\d{4}$/.test(req.params.year)) return res.status(400).json({ error: 'année invalide' });
    res.json(recitsEtEdition(Number(req.params.year)));
  });
  app.get('/api/stages/:id/recit', (req, res) => {
    if (!ID_URL_RE.test(req.params.id)) return res.status(400).json({ error: 'identifiant d\'étape invalide' });
    const id = Number(req.params.id);
    const k = stageKey(getDb(), id);
    res.json({ narrative: k ? currentNarrative(k.year, k.key) : null });
  });
};

module.exports.stageKey = stageKey;
module.exports.reconstitutions = reconstitutions;
module.exports.itineraireDe = itineraireDe;
module.exports.cleEtape = cleEtape;
module.exports.avecTypes = avecTypes;
module.exports.recitsDeLAnnee = recitsDeLAnnee;
module.exports.recitsEtEdition = recitsEtEdition;
module.exports.recitCol = recitCol;
module.exports.recitCommune = recitCommune;
