'use strict';
// Victoires d'étape par pays et par décennie (issue #777, story 44.4) : lu
// dans pipeline/data/victoires_pays.json (Wikidata, CC0 ; recoupement
// Wikipédia, CC BY-SA), construit par scripts/wikidata-victoires-pays.js.
// Nationalité : celle de Wikidata à la date de lecture du fichier, jamais
// complétée ; une victoire dont la nationalité reste ambiguë est listée
// nommément, jamais attribuée. Les contre-la-montre par équipes gagnés par
// une équipe sont comptés à part.

const fs = require('fs');
const path = require('path');
const { QID, NOM } = require('./palmares');

const FILE = path.join(__dirname, 'data', 'victoires_pays.json');
const ANNEE = /^(19|20)\d\d$/;
const DATE = /^\d{4}-\d\d-\d\d$/;
// Libellé d'étape : « étape 13 », « étape 17b », « prologue »…
const ETAPE = /^[\p{L}\d .'’-]{1,40}$/u;
const CODE = /^[A-Z]{3}$/;
// Cause vraisemblable d'un écart de recoupement (scripts/wikidata-victoires-pays.js).
const CAUSES = ['ambigue', 'clm-equipes', 'ex-aequo'];

let cache = null;
function lire() {
  if (!cache) cache = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : null;
  return cache;
}

/** Décennie d'une année : 1903 → 1900, 2026 → 2020. */
const decennie = (annee) => Math.floor(Number(annee) / 10) * 10;

/** { "1903": 5, … } valide → { 1900: n, … } ; une clé ou valeur malformée est ignorée. */
function parDecennie(annees) {
  const out = {};
  for (const [a, n] of Object.entries(annees || {})) {
    if (!ANNEE.test(a) || !Number.isInteger(n) || n < 1) continue;
    out[decennie(a)] = (out[decennie(a)] || 0) + n;
  }
  return out;
}

const somme = (o) => Object.values(o).reduce((t, n) => t + n, 0);
const coureur = (c) => (c && QID.test(c.qid || '') && NOM.test(c.nom || '') ? { qid: c.qid, nom: c.nom } : null);

/** Vue publiée (GET /api/victoires-pays, data/victoires-pays.json), ou null
 * sans fichier. Toute entrée malformée est omise, jamais réparée. */
function victoiresPays(doc = lire()) {
  if (!doc || !doc.pays || !DATE.test(doc.generatedAt || '')) return null;
  const pays = [];
  for (const [qid, p] of Object.entries(doc.pays)) {
    if (!QID.test(qid) || !p || !NOM.test(p.nom || '')) continue;
    const dec = parDecennie(p.annees);
    const total = somme(dec);
    if (total) pays.push({ qid, nom: p.nom, total, decennies: dec });
  }
  pays.sort((a, b) => b.total - a.total || a.nom.localeCompare(b.nom, 'fr'));
  const equipes = parDecennie(doc.equipes && doc.equipes.annees);
  const decennies = [...new Set([...pays.flatMap((p) => Object.keys(p.decennies)), ...Object.keys(equipes)].map(Number))].sort((a, b) => a - b);
  const ambigues = (doc.ambigues || []).flatMap((v) => {
    const c = coureur(v && v.coureur);
    const candidats = ((v && v.pays) || []).filter((p) => QID.test((p && p.qid) || '') && NOM.test((p && p.nom) || ''));
    return c && ANNEE.test(String(v.annee)) && ETAPE.test(v.etape || '') && candidats.length > 1
      ? [{ annee: Number(v.annee), etape: v.etape, coureur: c, pays: candidats.map((p) => ({ qid: p.qid, nom: p.nom })) }] : [];
  });
  const exclues = (doc.exclues || []).flatMap((v) => (v && ANNEE.test(String(v.annee)) && ETAPE.test(v.etape || '')
    && ['dechue', 'sans-vainqueur'].includes(v.motif)
    ? [{ annee: Number(v.annee), etape: v.etape, motif: v.motif, coureur: coureur(v.coureur) }] : []));
  const r = doc.recoupement;
  const recoupement = r && /^https:\/\/en\.wikipedia\.org\/w\/index\.php\?oldid=\d+$/.test(r.source || '') && DATE.test(r.lu || '')
    ? {
      source: r.source,
      lu: r.lu,
      pays: (r.pays || []).filter((p) => p && CODE.test(p.code || '') && QID.test(p.qid || '') && NOM.test(p.nom || '')
        && Number.isInteger(p.wikipedia) && Number.isInteger(p.wikidata))
        .map((p) => ({
          code: p.code, qid: p.qid, nom: p.nom, wikipedia: p.wikipedia, wikidata: p.wikidata,
          annees: (p.annees || []).filter((a) => a && ANNEE.test(String(a.annee)) && Number.isInteger(a.wikipedia) && Number.isInteger(a.wikidata))
            .map((a) => ({ annee: Number(a.annee), wikipedia: a.wikipedia, wikidata: a.wikidata, cause: CAUSES.includes(a.cause) ? a.cause : null })),
        })),
    }
    : null;
  return {
    source: 'Wikidata (CC0), query.wikidata.org',
    lu: doc.generatedAt,
    decennies,
    pays,
    total: somme(Object.fromEntries(pays.map((p) => [p.qid, p.total]))),
    equipes: { total: somme(equipes), decennies: equipes },
    ambigues,
    exclues,
    recoupement,
  };
}

module.exports = { FILE, CAUSES, decennie, parDecennie, victoiresPays, _resetCache: () => { cache = null; } };
