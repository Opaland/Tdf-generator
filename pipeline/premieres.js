'use strict';
// Frise des « premières fois » du Tour (issue #776, story 44.2) : lue dans
// pipeline/data/premieres.json, curée à la main. Chaque entrée a sa source
// lue (`source_url`, `lu`) ; le titre et la phrase sont rédigés par nous,
// jamais repris du Dico du Tour (AGENTS.md règle 9 : aucune « première »
// sans source). Un lien n'est publié que s'il mène à une page existante :
// édition curée (et étape présente), fiche de col. Liens relatifs : le site
// public est servi sous un sous-chemin, et les fichiers data/ ne sont pas
// réécrits par scripts/build-site.js (relecture adverse #776).

const fs = require('fs');
const path = require('path');
const { editionIndex, editionPage, colsIndex } = require('./editionPages');

const FILE = path.join(__dirname, 'data', 'premieres.json');
const ANNEE = /^(19|20)\d\d$/;
const DATE = /^\d{4}-\d\d-\d\d$/;
const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const ETAPE = /^[0-9]{1,2}[a-c]?$|^P$/;
const TEXTE = /^[^<>]{3,400}$/;
// Sources admises : https seulement, hôtes connus.
const HOTES = ['fr.wikipedia.org', 'en.wikipedia.org', 'www.wikidata.org', 'www.letour.fr', 'gallica.bnf.fr', 'www.retronews.fr'];

let cache = null;
function lire() {
  if (!cache) cache = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : null;
  return cache;
}

/** URL de source admise : https et hôte de la liste ; sinon null. */
function sourceAdmise(u) {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && HOTES.includes(url.hostname) && !url.username && !url.password && !url.port
      && !/[<>"\s]/.test(u) ? url.href : null;
  } catch { return null; }
}

/** Liens d'une entrée vers des pages existantes du site, chacun vérifié. */
function liensExistants(e, idx = {}) {
  const annees = idx.annees || new Set(editionIndex().map((x) => x.year));
  const cols = idx.cols || new Set(colsIndex().cols.map((c) => c.id));
  const out = [];
  if (annees.has(Number(e.annee))) {
    const page = editionPage(e.annee);
    const etape = e.etape && page && page.stages.some((s) => s.key === e.etape) ? e.etape : null;
    out.push({ libelle: etape ? `Étape ${etape === 'P' ? 'prologue' : etape} de ${e.annee}` : `Édition ${e.annee}`,
      href: `edition.html?annee=${e.annee}${etape ? `&etape=${encodeURIComponent(etape)}` : ''}` });
  }
  for (const c of e.cols || []) {
    if (ID.test(c.id || '') && cols.has(c.id) && TEXTE.test(c.nom || '')) out.push({ libelle: c.nom, href: `col.html?id=${encodeURIComponent(c.id)}` });
  }
  return out;
}

/** Frise publiée (GET /api/premieres, data/premieres.json) : entrées
 * valides triées par année ; une entrée sans source admise est omise. */
function premieres(doc = lire(), idx) {
  if (!doc || !Array.isArray(doc.entrees)) return null;
  const vus = new Set();
  const entrees = doc.entrees.flatMap((e, rang) => {
    const source = e && sourceAdmise(e.source_url);
    if (!source || !ID.test(e.id || '') || vus.has(e.id) || !ANNEE.test(String(e.annee)) || !DATE.test(e.lu || '')
      || !TEXTE.test(e.titre || '') || !TEXTE.test(e.texte || '') || (e.etape != null && !ETAPE.test(e.etape))) return [];
    vus.add(e.id);
    return [{ rang, id: e.id, annee: Number(e.annee), etape: e.etape || null, titre: e.titre, texte: e.texte, source, lu: e.lu, liens: liensExistants(e, idx) }];
  });
  // Par année, puis dans l'ordre du fichier (chronologie à l'intérieur d'une année).
  entrees.sort((a, b) => a.annee - b.annee || a.rang - b.rang);
  for (const e of entrees) delete e.rang;
  return { entrees };
}

module.exports = { FILE, HOTES, sourceAdmise, liensExistants, premieres, _resetCache: () => { cache = null; } };
