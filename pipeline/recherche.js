'use strict';
// Index de la recherche unique du site (story 44.13, issue #778) : un seul
// fichier compact, construit des index déjà publiés — éditions transcrites,
// étapes, villes-étapes, cols et côtes, coureurs, lieux traversés. La recherche se
// fait dans le navigateur (frontend/recherche.js), ici comme sur le site
// statique (data/recherche.json).

const { editionIndex, passagesIndex, colsIndex, readEditions, colKey } = require('./editionPages');
const { villesEtapes } = require('./villesEtapes');
const { coureurs: lesCoureurs } = require('./coureurs');
const { femmes: leTourFemmes } = require('./femmes');

/** Types de lieu de passages.json qui ont déjà leur fiche de col. */
const TYPES_COL = new Set(['col', 'côte']);

function rechercheIndex() {
  const editions = editionIndex().map((e) => e.year).sort((a, b) => a - b);
  const p = passagesIndex();
  const etapes = Object.entries(p.stage_names).map(([cle, nom]) => [cle, nom]);
  const v = villesEtapes();
  // Autres noms sous lesquels la fiche se cherche déjà (villes.html,
  // col.html) : anciens noms, graphies étrangères, libellés des passages.
  const autres = (nom, liste) => [...new Set(liste.filter((n) => n && n !== nom))];
  const villes = (v ? v.villes : []).map((x) => [x.id, x.nom, x.dep || '', x.accueils, autres(x.nom, x.noms || [])]);
  // Passages et arrivées d'étape (issue #1047 : l'Alpe d'Huez, 4 au lieu de
  // 33), puis la part des arrivées en dernière colonne.
  const cols = colsIndex().cols.map((c) => [c.id, c.name, c.kind, c.passages.length + (c.arrivees || []).length,
    autres(c.name, [...(c.autres_noms || []), ...c.passages.map((q) => q.label)]),
    // « Galibier 1952 » (story 50.11) : étapes où le col est passé, et
    // celles qui y arrivent (Sestrières 1952, l'Alpe d'Huez 1984).
    [...new Set([...c.passages, ...(c.arrivees || [])].map((q) => `${q.year}/${q.stage}`))].join(' '),
    (c.arrivees || []).length + c.passages.filter((q) => q.arrivee).length]);
  const nomsDeCol = new Set(cols.flatMap((c) => [c[1], ...c[4]]));
  // Le même nom à l'article ou au trait d'union près (« Le Mont Ventoux »,
  // « Mont-Ventoux », issue #1129) : la fiche, si elle porte toutes les
  // étapes de ce lieu — sinon c'est un homonyme, qui reste un lieu.
  const parCle = new Map();
  for (const c of cols) {
    for (const cle of new Set([c[1], ...c[4]].map(colKey))) parCle.set(cle, [...(parCle.get(cle) || []), c]);
  }
  const ficheDe = (nom, passages) => (parCle.get(colKey(nom)) || []).find((c) => {
    const etapesFiche = new Set(c[5].split(' '));
    return passages.every(([y, k]) => etapesFiche.has(`${y}/${k}`));
  });
  // Un nom de lieu mène à « Chez moi », qui montre tous ses homonymes : un
  // seul résultat par nom, passages additionnés.
  const parNom = new Map();
  for (const [nom, , , type, passages] of p.places) {
    // Un col ou une côte a sa fiche ; celui qu'aucune fiche ne nomme
    // ainsi reste trouvable comme lieu (relecture adverse : 96 noms perdus).
    if (TYPES_COL.has(type)) {
      if (nomsDeCol.has(nom)) continue;
      const fiche = ficheDe(nom, passages);
      if (fiche) { if (!fiche[4].includes(nom) && fiche[1] !== nom) fiche[4].push(nom); continue; }
    }
    parNom.set(nom, (parNom.get(nom) || 0) + passages.length);
  }
  const lieux = [...parNom].sort((a, b) => a[0].localeCompare(b[0], 'fr'));
  // Coureurs du palmarès et vainqueurs d'étape (issue #781).
  const c = lesCoureurs();
  const coureurs = (c ? c.coureurs : []).map((x) => (x.autres ? [x.id, x.nom, x.victoires, x.tours, x.autres] : [x.id, x.nom, x.victoires, x.tours]));
  // Tour de France Femmes (issue #976) : éditions et coureuses.
  const f = leTourFemmes();
  const femmes = (f ? f.editions : []).map((e) => e.annee).sort((a, b) => a - b);
  const coureuses = (f ? f.coureuses : []).map((x) => (x.autres ? [x.id, x.nom, x.victoires, x.tours, x.autres] : [x.id, x.nom, x.victoires, x.tours]));
  return {
    compte: { editions: editions.length, etapes: etapes.length, villes: villes.length, cols: cols.length, coureurs: coureurs.length, femmes: femmes.length, coureuses: coureuses.length, lieux: lieux.length },
    editions, etapes, villes, cols, coureurs, femmes, coureuses, lieux,
  };
}

let cache = null;
/** L'index ne change qu'avec les fichiers de données : calculé une fois par
 * jeu d'index sources (mêmes objets tant que leurs caches tiennent). */
function rechercheIndexCache() {
  // editionIndex() rend un tableau neuf à chaque appel : sa source,
  // readEditions(), est la même tant que le fichier n'a pas changé.
  const cles = [readEditions(), passagesIndex(), colsIndex(), villesEtapes(), lesCoureurs(), leTourFemmes()];
  if (!cache || cache.cles.some((k, i) => k !== cles[i])) cache = { cles, index: rechercheIndex() };
  return cache.index;
}

module.exports = { rechercheIndex: rechercheIndexCache, TYPES_COL };
