'use strict';
// Noms et types d'étape tels qu'ils s'affichent (#1046). L'import écrit en
// base les libellés de la Wikipédia anglaise et le site publié vient d'une
// base en cache : la traduction se fait à la lecture, comme assainirChecks
// (pipeline/checks.js). Seules les étapes importées de Wikipédia sont
// traduites, jamais un nom ni un type saisis à la main.

const EF = require('../frontend/common.js');

/** Villes et lieux que la source nomme en anglais (ou en langue locale
 * quand le français a son nom). Libellé entier : « Geneva » seul, jamais un
 * morceau d'un autre nom. */
const LIEUX = {
  's-Hertogenbosch': 'Bois-le-Duc', Andorra: 'Andorre', 'Andorra Arcalis': 'Andorre Arcalis',
  'Andorra la Vella': 'Andorre-la-Vieille', 'Pal, Andorra': 'Pal (Andorre)', Antwerp: 'Anvers', Aosta: 'Aoste',
  Barcelona: 'Barcelone', Basel: 'Bâle', 'Beringen, Belgium': 'Beringen (Belgique)', Bern: 'Berne',
  Bologna: 'Bologne', Brussels: 'Bruxelles', 'Brussels-Atomium': 'Bruxelles (Atomium)',
  'Brussels-Royal Palace of Brussels': 'Bruxelles (palais royal)', Canterbury: 'Cantorbéry',
  Copenhagen: 'Copenhague', Cuneo: 'Coni', Dover: 'Douvres', Dunkirk: 'Dunkerque', 'Forest, Belgium': 'Forest (Belgique)',
  Frankfurt: 'Francfort', 'Freiburg im Breisgau': 'Fribourg-en-Brisgau', Geneva: 'Genève',
  'Geneva, Switzerland': 'Genève', Ghent: 'Gand', Girona: 'Gérone', Ivrea: 'Ivrée', Koblenz: 'Coblence',
  Leiden: 'Leyde', Leuven: 'Louvain', London: 'Londres', 'Luxembourg City': 'Luxembourg',
  'Mons, Belgium': 'Mons (Belgique)', 'Montjuïc circuit': 'circuit de Montjuïc', Mülhausen: 'Mulhouse',
  Pamplona: 'Pampelune', 'Paris: Eiffel Tower': 'Paris (tour Eiffel)', Piacenza: 'Plaisance', Pinerolo: 'Pignerol',
  'Rochefort, Belgium': 'Rochefort (Belgique)', 'Saint-Vincent, Aosta Valley': 'Saint-Vincent (Vallée d’Aoste)',
  'San Sebastián': 'Saint-Sébastien', Saarbrücken: 'Sarrebruck', Saarlouis: 'Sarrelouis', Sanremo: 'San Remo',
  Sestriere: 'Sestrières', 'Spa, Belgium': 'Spa (Belgique)', Tarragona: 'Tarragone', 'The Hague': 'La Haye',
  'Waterloo, Belgium': 'Waterloo (Belgique)', 'West Berlin': 'Berlin-Ouest', Zeeland: 'Zélande', Zürich: 'Zurich',
};

/** Un lieu en français ; « , France » ajouté par la source retiré. */
function nomLieu(label) {
  if (typeof label !== 'string') return label;
  const nom = label.replace(/,\s*France$/, '');
  return Object.hasOwn(LIEUX, nom) ? LIEUX[nom] : nom;
}

/** « Étape 3 : Dunkirk → Ghent » ; un nom d'une autre forme est inchangé. */
function nomEtape(name) {
  const m = typeof name === 'string' && name.match(/^(Étape \S+|Prologue) : (.*?)( \(circuit\))?$/);
  if (!m) return name;
  return `${m[1]} : ${m[2].split(' → ').map(nomLieu).join(' → ')}${m[3] || ''}`;
}

/** L'étape vient-elle de l'import Wikipédia ? `source` : objet ou JSON. */
function deWikipedia(source) {
  let s = source;
  if (typeof s === 'string') {
    try { s = JSON.parse(s); } catch { return false; }
  }
  return !!s && typeof s.villes === 'string' && s.villes.startsWith('wikipedia');
}

/** Copie d'une ligne d'étape (`name` ou `stage_name`, `stage_type`) telle
 * qu'elle s'affiche. */
function etapeAffichee(row, source = row && row.source) {
  if (!row || !deWikipedia(source)) return row;
  const out = { ...row };
  if (out.name !== undefined) out.name = nomEtape(out.name);
  if (out.stage_name !== undefined) out.stage_name = nomEtape(out.stage_name);
  if (out.stage_type !== undefined) out.stage_type = EF.typeEtape(out.stage_type);
  return out;
}

/** Ligne de requête portant `etape_source`, rendue affichable sans lui. */
function ligneAffichee({ etape_source: source, ...row }) {
  return etapeAffichee(row, source);
}

module.exports = { nomLieu, nomEtape, deWikipedia, etapeAffichee, ligneAffichee };
