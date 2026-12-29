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

// Renvois de travail des notes d'étape : règles de docs/CURATION-REGLES.md,
// issues, relecteurs, champs de données. Les mesures et les réserves restent.
const JOUR = '(?:\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?)';
const REGLE = "règles? \\d+(?:\\.\\d+)?(?:(?:, | et )\\d+(?:\\.\\d+)?(?![\\d,.]*\\s*(?:km|m|%)))*(?: précisées?)?(?: rejouées?)?";
const REFERENCE = new RegExp(`^(?:(?:l'|une )?(?:exception|limite) (?:de|à) (?:la )?)?(?:${REGLE}|(?:voir |reprise |issue |PR )*#\\d+(?: et #\\d+)?|audit Mireille(?: du ${JOUR})?|33\\.\\d+|audit|choix par défaut d'Henri et de Mireille|car_legs|circuit_km|length_km|ancre stage_towns|stage_towns(?:\\.json)?)$`);
const HORS_PARENTHESES = [
  // Phrases où le renvoi porte le sens : réécrites avant le cas général.
  [/ \(exception de mesure à la règle \d+\)/g, ''],
  [/\(règle \d+ du projet, /g, '('],
  [/dans la règle 11/g, 'dans la tolérance'],
  [/sans circuit_km/g, 'sans circuit délimité'],
  [/(pas de|aucun) circuit_km/gi, '$1 circuit délimité'],
  [/d'où circuit_km (\d)/g, "d'où un circuit compté à partir du km $1"],
  [/la reprise #\d+/g, 'la relecture'],
  [/Reprise #\d+/g, 'Relecture'],
  [/(après|avant|depuis) (?:le tri )?33\.\d+/g, '$1 la relecture'],
  [/le tri 33\.\d+/g, 'la relecture'],
  [/ajoutés en 33\.\d+/g, 'ajoutés depuis'],
  [new RegExp(`(?: — \\d+\\.\\d+)?, ${REGLE}`, 'g'), ''],
  [/le test d'invariant de test\/[\w.-]+\.js/g, 'un contrôle automatique'],
  [new RegExp(`(?:le |la )?(?:rejeu|reprise) de la ${REGLE}`, 'g'), 'la relecture'],
  [new RegExp(`(?:Rejeu|Reprise) de la ${REGLE}`, 'g'), 'Relecture'],
  [new RegExp(`(?:de |à )?la limite de la ${REGLE}`, 'g'), 'à la limite de la tolérance'],
  [new RegExp(`(avant|après|depuis|selon|par|de) la ${REGLE}`, 'g'), '$1 la relecture'],
  [new RegExp(`la ${REGLE}`, 'g'), 'la méthode de transcription'],
  [new RegExp(REGLE, 'g'), 'méthode de transcription'],
  [/(?:l'|l’)audit Mireille/g, 'la relecture'],
  [/audit Mireille/g, 'relecture'],
  [/ selon scripts\/[\w-]+\.js/g, ''],
  [/ancre stage_towns/g, 'ancre de la liste des étapes'],
  [/stage_towns(?:\.json)?/g, 'la liste des étapes'],
  [/circuit_km (à|au)/g, 'circuit compté $1'],
  [/circuit_km/g, "km d'entrée du circuit"],
  [/de historic_routes(?:\.json)?/g, 'du parcours reconstitué'],
  [/historic_routes(?:\.json)?/g, 'le parcours reconstitué'],
  [/ \(Epic [\d.]+\)/g, ''],
  [/length_km/g, 'longueur mesurée'],
  [/(?:issue |reprise |PR )?#\d+/g, ''],
];

/** Note d'une étape telle que le visiteur la lit : sans renvoi interne
 * (« règle 25 », « issue #12 »). La donnée curée n'est pas modifiée. */
function noteEtapePublique(note) {
  if (typeof note !== 'string') return note;
  let t = note.replace(/ ?\(([^()]*)\)/g, (tout, dedans) => {
    // Séparateurs gardés : une virgule décimale n'en est pas un.
    const bouts = dedans.replace(/règles \d+(?:(?:, | et )\d+)+/g, 'règles 1').split(/( ; |, | : )/);
    const gardes = [];
    for (let i = 0; i < bouts.length; i += 2) {
      const source = /^stage_towns/.test(bouts[i]) && bouts[i + 1] === ' : ';
      if (!source && REFERENCE.test(bouts[i].trim())) continue;
      gardes.push((gardes.length ? bouts[i - 1] || '' : '') + bouts[i]);
    }
    return gardes.length === (bouts.length + 1) / 2 ? tout : gardes.length ? ` (${gardes.join('')})` : '';
  });
  for (const [re, par] of HORS_PARENTHESES) t = t.replace(re, par);
  return t.replace(/ ?\(\s*\)/g, '').replace(/ {2,}/g, ' ').replace(/ ([.,])(?!\d)/g, '$1').trim();
}

module.exports = { notesPubliques, editionPublique, noteEtapePublique };
