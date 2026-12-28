'use strict';
// Source d'édition publiable (issue #1041). Les notes de historic_routes.json
// sont des notes de curation : celles qui mêlent l'histoire et le travail de
// développement ont ici un texte public, tiré des mêmes faits. Un filtre
// phrase par phrase gardait des remarques de travail et retirait des faits
// (relecture adverse du 28/12).

const tracesCyclingstage = (etapes) => `Liste des étapes d'après Wikipédia (CC BY-SA). ${etapes} : tracé d'après cyclingstage.com.`;

const TEXTES = {
  '1992': "Points de passage d'après bikeraceinfo.com, recoupé avec les fiches IGN des cols. Tracé reconstitué sur le réseau routier actuel : les écarts de distance sont affichés, jamais masqués.",
  '2002': "Cols et côtes d'après bikeraceinfo.com ; calendrier et distances officielles d'après Wikipédia et ledicodutour.com. L'étape 9 (Lanester → Lorient) était un contre-la-montre individuel, remporté par Santiago Botero devant Armstrong (11 s). Certains tronçons restent sans point de passage sourcé.",
  '2015': tracesCyclingstage('Étape 1 (contre-la-montre à Utrecht)'),
  '2017': tracesCyclingstage('Étapes 1 (Düsseldorf) et 20 (Marseille)'),
  '2018': tracesCyclingstage('Étape 3 (contre-la-montre par équipes près de Cholet)'),
  '2019': tracesCyclingstage('Étapes 1 (Bruxelles), 13 (Pau) et 16 (Nîmes)'),
  '2025': "Grand Départ de Lille. Liste des étapes d'après Wikipédia (CC BY-SA). Points de passage des étapes reines recoupés sur olympics.com, mon-sejour-en-montagne.com, pyrenees31.com et cyclingstage.com.",
  '2026': "Édition courue et terminée (Grand Départ à Barcelone le 4 juillet, arrivée à Paris le 26 juillet 2026, 3 321,2 km). Victoire finale de Tadej Pogačar (UAE Team Emirates XRG), 5ᵉ sacre égalant le record d'Anquetil, Merckx, Hinault et Indurain, devant Remco Evenepoel et Isaac del Toro ; Paul Seixas 4ᵉ et maillot blanc. Points de passage recoupés sur breizh-info.com, cyclingnews.com, franceletour.com, redbull.com et ledicodutour.com.",
  '2022-femmes': "Première édition moderne du Tour de France Femmes, arrivée décisive à la Super Planche des Belles Filles. Étapes 2 à 8 : points de passage d'après le roadbook ASO de chaque étape (reproduit par dimensionsvelo.com).",
};

function notesPubliques(notes, year, category) {
  if (typeof notes !== 'string') return null;
  const texte = TEXTES[category === 'femmes' ? `${year}-femmes` : String(year)];
  if (texte) return texte;
  return notes.replace(/\s*Import de la liste[^.]*en ligne(?: \(Wikipédia\))?\./g, '').trim() || null;
}

/** La ligne d'édition, avec sa source (texte JSON ou objet) publiable. */
function editionPublique(e) {
  if (!e || !e.source) return e;
  const texte = typeof e.source === 'string';
  let src;
  try {
    src = { ...(texte ? JSON.parse(e.source) : e.source) };
  } catch {
    return { ...e, source: null }; // source illisible : rien à publier
  }
  if ('notes' in src) src.notes = notesPubliques(src.notes, e.year, e.category);
  if (typeof src.points_de_passage === 'string') src.points_de_passage = src.points_de_passage.replace(' (historic_routes.json)', '').replace('parcours curés', 'parcours transcrits');
  if (typeof src.liste_etapes === 'string') src.liste_etapes = src.liste_etapes.replace('fixture locale', 'copie locale').replace(' — mode hors-ligne', '');
  return { ...e, source: texte ? JSON.stringify(src) : src };
}

module.exports = { notesPubliques, editionPublique };
