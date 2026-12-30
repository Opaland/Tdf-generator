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

/** Journal des notes de vérification (fiche d'étape, #1116) : les renvois y
 * portent souvent la phrase (« voir issue #243 (…) », « dépend de PR #305 »).
 * Réécritures propres à ce journal, avant le traitement commun. */
const JOURNAL = [
  [/Voir issue de suivi pour une éventuelle option de profil de routage par étape\./g, 'Un profil de routage par étape reste une option.'],
  [/voir issue #243 \(profil de routage par étape\/terrain\)/g, 'piste d’un profil de routage par étape/terrain'],
  [/que l'issue #243 \(/g, 'que d’autres étapes ('],
  [/cités dans l'issue #\d+/g, 'cités auparavant'],
  [/qu'issue #248 \(Lautaret\)/g, 'que Lautaret'],
  [/(^|[.!?] )issue #\d+ : (\p{Ll})/giu, (_, avant, lettre) => avant + lettre.toUpperCase()],
  [/(^|[.!?] )issue #\d+ et /giu, '$1Et '],
  // Branches et PR non fusionnées au moment d'écrire.
  [/, qui dépend de PR #\d+ \([^()]*\)/g, ''],
  [/ — branche rebasée (?:de|dessus)[^.]*(?=\.)/g, ''],
  [/la branche rebasée sur origin\/[\w/-]+ \(PR #\d+\)/g, 'le correctif du code'],
  [/ \(base = branche de PR #\d+\)/g, ''],
  [/après rebase sur PR #\d+/g, 'après correctif du code'],
  [/le correctif de PR #\d+/g, 'un correctif du code'],
  [/Dépend de PR #\d+/g, 'Dépend d’un correctif du code'],
  [/dépend de PR #\d+/g, 'dépend d’un correctif du code'],
  [/ — issues? #\d+\)/g, ')'],
  [/tant que la PR #\d+ (\([^()]*\)) n'est pas mergée/g, 'tant que son correctif $1 n’est pas livré'],
  [/, PR #\d+\)/g, ')'],
  [/\(PR #\d+, /g, '('],
  [/ ?\(PR #\d+\)/g, ''],
  [/ ?PR #\d+/g, ''],
  [/(du )?périmètre d'une PR de données/g, '$1périmètre d’une correction de données'],
  [/de cette PR de données|de cette PR\b/g, 'de cette curation'],
  [/dans cette PR\b/g, 'dans cette curation'],
  [/\(PR séparée\)/g, '(correctif séparé)'],
  [/\(test via script, pas par PR — voir historique de session\)/g, '(test par script)'],
  // Fichier cité entre accents graves : ni son nom, ni les accents (#1160).
  [/de tout `historic_routes(?:\.json)?`/g, 'de tous les parcours reconstitués'],
  [/de `historic_routes(?:\.json)?`/g, 'du parcours reconstitué'],
  [/`historic_routes(?:\.json)?`/g, 'le parcours reconstitué'],
  [/biais `near`\/proximité/g, 'biais de proximité'],
  [/pinnant directement `finish`/g, 'épinglant directement l’arrivée'],
  [/Pinner `finish`/g, 'Épingler l’arrivée'],
  [/`finish` épinglé/g, 'Arrivée épinglée'],
  [/un `finish:\\?"Courchevel\\?"`/g, 'une arrivée à Courchevel'],
  [/développés par `laps`/g, 'développés en tours répétés'],
  [/par le départage de `pickFeature\(\)`/g, 'au départage des candidats'],
  [/le champ `finish` lui-même/g, 'le champ d’arrivée lui-même'],
  [/le `finish` lui-même, géocodé/g, 'l’arrivée elle-même, géocodée'],
  [/un `finish` curé n'a jamais ses coordonnées lues/g, 'les coordonnées d’une arrivée curée ne sont jamais lues'],
  [/une fois le `finish` corrigé/g, 'une fois l’arrivée corrigée'],
  [/d'un `finish` objet/g, 'd’une arrivée'],
  [/un tableau `vias` sourcé/g, 'des points de passage sourcés'],
  [/via `countrycodes=lu`/g, 'par `countrycodes=lu`'],
  [/la restriction pays `countrycodes=lu` \(`country_hint: \\?"luxembourg\\?"`\)/g, 'la recherche limitée au Luxembourg'],
  [/le garde-fou de `scripts\/calibrate-gpx-stage\.js`/g, 'le garde-fou du calibrage sur la trace GPX'],
  [/(^|[.!?] )`scripts\/calibrate-gpx-stage\.js/g, '$1`Calibrage'],
  [/`Calibrage([^`]*)`/g, 'Calibrage sur la trace GPX$1'],
  // Identifiants de code entre accents graves (#1149, lot 6) : les tournures
  // qui portent le sens d'abord, puis les mots seuls ; `sansAccentsGraves`
  // nettoie le reste.
  [/l'absence d'un mécanisme de répétition de boucle \(`laps`\)/g, 'l’absence d’un mécanisme de répétition de boucle'],
  [/développée? par `laps`/g, 'développé en tours répétés'],
  [/(mécanisme|Avant) `laps`/g, (_, mot) => `${mot} de répétition des tours`],
  [/`routing_profile`/g, 'profil de routage'],
  [/`kind: ?\\?"col\\?"`|`kind:'col'`/g, '« col »'],
  [/`status: \\?"(ok|fail)\\?"`|`status: (ok)`/g, (_, a, b) => `« ${a || b} »`],
  [/`(ok|warn|fail)`/g, '« $1 »'],
  [/`checks(?:\.ok|\.distance\.status)`/g, 'le résultat du contrôle'],
  [/dans `checks\.items`/g, 'dans la liste des contrôles'],
  [/`checks\.items`/g, 'la liste des contrôles'],
  [/`checks\.js`/g, 'le contrôle de qualité'],
  [/`backtrack-\*`/g, 'd’aller-retour'],
  [/`via-gap(?:-\*)?`/g, 'd’écart entre points de passage'],
  [/avec `near`=/g, 'avec une recherche près de '],
  [/(un|sans|aucun) biais `near`/gi, '$1 biais de proximité'],
  [/biais `near`/g, 'biais de proximité'],
  [/(avec|plusieurs|du|le) `near`( réel)?/g, (_, mot, reel) => `${mot === 'plusieurs' ? 'plusieurs points de proximité' : `${mot === 'avec' ? 'avec un' : mot} point de proximité`}${reel || ''}`],
  [/`near`/g, 'point de proximité'],
  [/(aucun) `approximated`/gi, '$1 point placé par approximation'],
  [/`approximated`/g, 'placé par approximation'],
  [/`vias`/g, 'points de passage'],
  [/`via`/g, 'point de passage'],
  [/`stages`/g, 'les étapes'],
  [/sa propre entrée `confidence`/g, 'ses propres notes de vérification'],
  [/entrée `confidence`/g, 'note de vérification'],
  [/la `confidence`/g, 'les notes de vérification'],
  [/`confidence`/g, 'notes de vérification'],
  [/`note`/g, 'note d’étape'],
  [/`finish`/g, 'arrivée'],
  [/`start`/g, 'départ'],
  [/`km`/g, 'le km'],
  [/`ele`/g, 'altitude'],
  // Noms de fonctions, de fichiers et de champs.
  [/`importEdition` \+ `generateStage`/g, 'import puis génération de l’étape'],
  [/en relançant `generateStage`/g, 'en relançant la génération'],
  [/(reclassement automatique [^`]*?) par `generateStage`/g, '$1 à la génération'],
  [/`importEdition`/g, 'l’import de l’édition'],
  [/`generateStage`/g, 'la génération de l’étape'],
  [/`detectBacktrackZones`/g, 'la détection d’aller-retour'],
  [/(détection automatique du profil) \(`detectClimbs`\)/g, '$1'],
  [/de `nameClimbs\(\)`/g, 'du nommage des côtes'],
  [/`offTrackM`/g, 'écart au tracé :'],
  [/`routeLeg(?:\(\))?`/g, 'calcul de route'],
  [/`resolveViaCoords\(curated\?\.finish, null\)`/g, 'la lecture de l’arrivée curée'],
  [/`resolveViaCoords(?:\(\))?`/g, 'la lecture des points curés'],
  [/`geocodeOptsFor\(\)`/g, 'le géocodeur'],
  [/`pickFeature\(\)`/g, 'le choix du candidat'],
  [/`isColQuery\(\)`/g, 'la reconnaissance des noms de col'],
  [/`geocode\("La Plagne", \{\}\)`/g, 'géocodage de « La Plagne »'],
  [/`geocode\(\)`/g, 'géocodage'],
  [/`kind: isColQuery\(finishLabel\) \? 'col' : 'finish'`/g, 'le type « col » d’après le seul nom'],
  [/(son|un|le|ce) `kind`/g, '$1 type de point'],
  [/`kind`/g, 'le type de point'],
  [/`kind:'via'`/g, '« point de passage »'],
  [/`'(col|finish)'`/g, '« $1 »'],
  [/`type: street`/g, 'une simple rue'],
  [/`countrycodes=lu` \(`country_hint: \\?"luxembourg\\?"`\)/g, 'recherche limitée au Luxembourg'],
  [/`country_hint`|`countryHint`/g, 'restriction par pays'],
  [/`distance`/g, '« distance »'],
  [/`cols`\/`approx`\/`profil`/g, 'cols, approximations, profil'],
  [/`\.label`/g, 'le nom'],
  [/`altitude_hint_m`/g, 'd’altitude attendue'],
  [/`ETAPEFORGE_DATA_DIR` fraîche/g, 'base neuve'],
  [/`DIST_TOLERANCE_PCT`/g, 'la tolérance de distance'],
  [/`fastbike`/g, 'vélo rapide'],
  [/`console\.warn`/g, 'simple message technique'],
  [/`grep -c \\?"tolérance ±10\\?"`/g, 'recherche de « tolérance ±10 »'],
  [/`scripts\/calibrate-gpx-stage\.js([^`]*)`/g, 'le calibrage sur la trace GPX$1'],
  [/`(?:pipeline\/(?:data\/)?)?known_cols\.json`/g, 'la liste des cols connus'],
  [/`(?:pipeline\/)?checks\.js`/g, 'le contrôle de qualité'],
  [/`test\/[\w.]+\.js`/g, 'un contrôle automatique'],
  [/`(?:pipeline\/)?[\w-]+\.js(?::\d+)?`/g, 'le code'],
  // Contractions, devant les seuls noms mis à la place d'un identifiant
  // (« de le vérifier » reste).
  [/(?<!\p{L})de le (code|choix|calibrage|contrôle|résultat)(?!\p{L})/gu, 'du $1'],
  [/(?<!\p{L})à le (code|choix|calibrage|contrôle|résultat)(?!\p{L})/gu, 'au $1'],
  // Tout autre texte cité reste, sans les accents.
  [/`([^`]*)`/g, '$1'],
  // « Session » et « branche » : mots de l'atelier, pas du lecteur.
  [/ sur cette branche(?: rebasée)?/g, ''],
  [/une curation antérieure de cette session/g, 'une version antérieure de cette curation'],
  [/\(même session\)/g, '(même curation)'],
  [/de la session\b/g, 'de la curation'],
  [/pour une session future/g, 'pour plus tard'],
  [/(de|avant|après|depuis|pendant|par) cette (même )?session/gi, '$1 cette $2curation'],
  [/(^|[.!?] )Cette session : /g, '$1Dans cette curation : '],
  [/Cette session/g, 'Cette curation'],
  [/cette (même )?session/g, 'lors de cette $1curation'],
  // CLAUDE.md, epics, stories, tâches.
  [/ ?\((?:règle )?CLAUDE\.md(?:,? (?:règle \d+|#\d+))?\)/g, ''],
  [/voir CLAUDE\.md, /g, ''],
  [/ — esprit CLAUDE\.md règle \d+/g, ''],
  [/CLAUDE\.md règle \d+ : /g, ''],
  [/interdiction CLAUDE\.md de/g, 'interdiction de'],
  [/ ?\(voir task #\d+, docs\/SPRINT-STATUS\.md Epic [\d.]+\)/g, ''],
  [/, voir task #\d+/g, ''],
  [/ — backlog #\d+ section \w, chantier '[^']*'/g, ''],
  [/, Epic [\d.]+\)/g, ')'],
  [/ ?\((?:story [\d.]+|correctif issue #\d+)\)/g, ''],
  // Numéros d'issue restants.
  [/voir issue #\d+, /g, ''],
  [/\(issues? #\d+(?:\/#\d+)*, /g, '('],
  [/,? issues? #\d+(?:\/#\d+)*/g, ''],
];

/** Note de vérification telle que le visiteur la lit (#1116). */
function noteVerificationPublique(note) {
  if (typeof note !== 'string') return note;
  // « pickFeature() » : parenthèses vides d'un appel, à ne pas prendre pour
  // celles qu'un renvoi retiré laisse derrière lui.
  const t = JOURNAL.reduce((x, [re, par]) => x.replace(re, par), note).replace(/(?<=\w)\(\)/g, '§§');
  return noteEtapePublique(t).replace(/§§/g, '()');
}

module.exports = { notesPubliques, editionPublique, noteEtapePublique, noteVerificationPublique };
