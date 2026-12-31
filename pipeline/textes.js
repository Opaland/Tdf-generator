'use strict';
// Textes rédigés par Claude, par type (issue #677, socle des usages A de la
// décision du 02/12/2026). Chaque type fournit ses FAITS, assemblés par le
// code seul, sa consigne et sa vérification ; le stockage garde l'empreinte
// des faits (un texte périmé n'est plus affiché). Même passerelle et même
// harnais que les récits d'étape (pipeline/claude.js, règle 17) ; le serveur
// et le site ne font que lire les fichiers.
//
// Types : « etape » (pipeline/recits.js, inchangé), « edition » (récit de
// l'édition en tête de edition.html) et « col » (histoire d'un col sur
// col.html, #678) et « commune » (« le Tour chez moi » sur passages.html,
// #679). Le type « comparaison » (#680) s'ajoute ici.

const fs = require('fs');
const path = require('path');
const recits = require('./recits');
const { ANNEES_ITINERAIRE } = require('../frontend/common.js');
const { stageLabels } = require('./placeSearch');
const editionPages = require('./editionPages');

const { numberKind, NUMBER_WORDS, COMMON, fold, dateText, printedAltitude, printedCategory } = recits;

// --- Vérification générique ---------------------------------------------

/** Nature d'un nombre des faits d'après sa clé : km (…_km), altitude
 * (altitude_m), sinon nombre simple (année, numéro, compte). */
function natureCle(cle) {
  if (/_km$/.test(cle) || cle === 'km') return 'km';
  if (/altitude/.test(cle)) return 'alt';
  // Numéro d'étape : nature à part (relecture adverse : « le 14 juillet »
  // passait grâce au numéro d'une étape).
  if (cle === 'etape') return 'etape';
  return 'plain';
}

/** Nature d'un nombre du texte : celle de recits.numberKind, plus
 * « étape » (« 11e étape », « étape 11 ») et une catégorie énumérée
 * (« 1re et 2e catégories »). */
function natureTexte(avant, apres) {
  const a = fold(apres);
  // Ordinal (« 11e étape ») ou « étape 11 » : un numéro. « 22 étapes » est
  // un compte (nombre simple).
  if (/^\s*(re|e|er|eme|ere|ᵉ)\s*etape\b/.test(a) || /\betape\s*(n°\s*)?$/.test(fold(avant))) return 'etape';
  if (/^\s*(re|e|er|eme|ere)\b[^.;]{0,25}\bcategor/.test(a)) return 'cat';
  return numberKind(avant, apres);
}

/** Corpus des faits, parcourus récursivement : nombres rangés par nature,
 * mots des chaînes (noms propres), nombres écrits dans les chaînes (dates)
 * comme nombres simples, catégories imprimées. */
function corpus(facts) {
  const c = { km: new Set(), alt: new Set(), cat: new Set(), plain: new Set(), etape: new Set(), pct: new Set(), words: new Set() };
  const mots = (v) => { for (const w of fold(v).split(/[^\p{L}\p{N}]+/u)) if (w) c.words.add(w); };
  const visite = (v, cle) => {
    if (v == null) return;
    if (Array.isArray(v)) { for (const x of v) visite(x, cle); return; }
    if (typeof v === 'object') { for (const [k, x] of Object.entries(v)) visite(x, k); return; }
    if (typeof v === 'number') { if (Number.isFinite(v)) c[natureCle(cle || '')].add(v); return; }
    if (typeof v === 'string') {
      mots(v);
      if (cle === 'etape') { for (const n of recits.numbersIn(v)) c.etape.add(n); return; }
      for (const n of recits.numbersIn(v)) (cle === 'categorie' ? c.cat : c.plain).add(n);
      if (cle === 'categorie' && v === 'hors catégorie') c.words.add('hc');
    }
  };
  visite(facts, '');
  return c;
}

/** Mots à majuscule propres aux textes d'édition, tolérés hors des faits. */
// Mots qui ouvrent couramment une phrase de présentation (relecture
// adverse : sept textes plausibles sur huit rejetés pour « Parmi »,
// « Chaque », « Seules »…). Les noms géographiques (massifs, pays) n'y sont
// pas : ils ne sont pas dans les faits, la consigne les interdit.
const COMMUN_EDITION = new Set(('edition editions grand boucle nouvelles nouveaux nouveautes precedente '
  + 'annee etapes chemin programme menu juillet juin aout wikipedia '
  + 'parmi chaque seules seuls seule seul plusieurs voici certains certaines quelques autour meme memes pendant durant '
  + 'aucun aucune neanmoins toutefois cependant selon autres autre comme chez malgre pourtant dont aussi egalement '
  + 'surtout aujourd hui transcrit transcrits transcrite transcrites donnees prologue cote sommets cette ces lui '
  + 'au-dela outre premiers premieres derniers dernieres demi-etapes demi-etape troisieme deuxieme second seconde '
  + 'via ainsi trace traces paris-roubaix '
  // Textes de col (#678).
  + 'col cols sommet altitude altitudes categorie categories passage passages decennie decennies annees '
  + 'apparition apparitions entre sur depuis classe classee franchi franchie situe situee '
  // Ouvreurs de phrase rejetés à tort (relecture adverse #678).
  + 'culmine figure apparait revient reste souvent toujours parfois rarement regulierement ailleurs finalement '
  + 'imprimee imprime imprimees imprimes profil profils passe mention mentions releve releves constat variation '
  + 'variations ecart evolution frequence present presente absent absente chacun chacune nous notons '
  // Textes de commune (#679).
  + 'ville villes commune depart departs arrivee arrivees traversee traversees accueille accueilli '
  + 'kilometre kilometres sert servi voit vu passe '
  // Textes de comparaison (#680).
  + 'compare comparee compares comparees desormais contrairement beaucoup hormis autrement transcription transcriptions partielle partielles '
  // Explication des écarts d'une trace (#681).
  + 'vous votre vos sortie sorties seuil ecart ecarts suit suivi suivie quitte quittez rejoint rejoignez enregistree enregistre denivele').split(' '));

/** Vérifie un texte contre ses faits : mêmes garanties et limites que
 * recits.verifyNarrative (nombre de même nature qu'un fait, aucun nombre en
 * lettres, chaque nom propre tiré des faits). */
function verifier(text, facts) {
  const c = corpus(facts);
  const nombres = [];
  const re = /\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:,\d+)?|\d+(?:[,.]\d+)?/g;
  let m;
  while ((m = re.exec(text))) {
    const n = Number(m[0].replace(/[ \u00a0\u202f]/g, '').replace(',', '.'));
    const kind = natureTexte(text.slice(Math.max(0, m.index - 10), m.index), text.slice(re.lastIndex, re.lastIndex + 30));
    if (!c[kind].has(n)) nombres.push(kind === 'plain' ? m[0] : `${m[0]} (${kind})`);
  }
  const w = NUMBER_WORDS.exec(text);
  if (w) nombres.push(w[0]);
  const noms = new Set();
  const nameRe = /\p{Lu}[\p{L}'’-]*/gu;
  while ((m = nameRe.exec(text))) {
    for (const part of fold(m[0]).split(/['’-]/)) {
      if (part.length < 2 || COMMON.has(part) || COMMUN_EDITION.has(part) || c.words.has(part)) continue;
      noms.add(m[0]);
    }
  }
  return { ok: !nombres.length && !noms.size, nombres: [...new Set(nombres)], noms: [...noms] };
}

// --- Type « edition » -----------------------------------------------------

const KIND_COLS = new Set(['col', 'côte']);

/** Villes-étapes d'une édition curée (départs et arrivées), dans l'ordre. */
function villesEtapes(year) {
  const ed = recits.sources().itineraries[String(year)];
  const out = [];
  for (const k of recits.curatedKeys(year)) {
    const pts = ed.stages[k].towns || [];
    for (const v of [pts[0], pts[pts.length - 1]]) if (v && !out.some((o) => base(o) === base(v.label))) out.push(v.label);
  }
  return out;
}

// Éditions sans profil (CURATION-REGLES, règle 27) : signalées dans les faits
// et dans la consigne. Les faits qui ne les touchent pas sont inchangés.
const sansProfil = (y) => ANNEES_ITINERAIRE.includes(Number(y));
const NATURE_ITINERAIRE = 'itinéraire publié par un site tiers, faute de profil : ni altitude ni catégorie';
const REGLE_SANS_PROFIL = '\n- editions_sans_profil ou nature_source : ces éditions n\'ont pas de profil, leurs lieux et leurs km viennent d\'un itinéraire publié par un site tiers. Ne dis jamais qu\'un nom, un km, une altitude ou une catégorie de ces éditions est imprimé sur un profil ; elles n\'ont ni altitude ni catégorie. Si tu les compares avec une édition lue sur ses profils, dis que les sources diffèrent.';
const consigne = (system, facts) => (facts.editions_sans_profil || facts.nature_source || (facts.par_rapport_a && facts.par_rapport_a.nature_source)
  ? system + REGLE_SANS_PROFIL : system);

/** Cols et côtes imprimés d'une édition curée : [{ nom, etape, altitude_m?, categorie? }]. */
function colsEdition(year) {
  const ed = recits.sources().itineraries[String(year)];
  const out = [];
  for (const k of recits.curatedKeys(year)) {
    for (const t of ed.stages[k].towns || []) {
      if (!KIND_COLS.has(t.kind)) continue;
      const p = { nom: t.label, etape: k };
      const alt = /altitude peu lisible/.test(t.note || '') ? null : printedAltitude(t.note);
      if (alt != null) p.altitude_m = alt;
      const cat = printedCategory(t.note);
      if (cat) p.categorie = cat;
      out.push(p);
    }
  }
  return out;
}

const RANG_CAT = { 'hors catégorie': 5, '1re catégorie': 4, '2e catégorie': 3, '3e catégorie': 2, '4e catégorie': 1 };

/** Libellé sans précision entre parenthèses (« Bruxelles (Heysel) » →
 * « Bruxelles ») : pour dédoublonner et comparer, jamais pour afficher. */
const base = (v) => fold(String(v).replace(/\s*\(.*?\)\s*/g, ' ').trim());

/** Étapes numérotées du programme Wikipédia (demi-étapes comptées une
 * fois, prologue à part) et de la transcription. */
function decompte(year) {
  const towns = (recits.sources().towns[String(year)] || {}).stages || [];
  const num = new Set(towns.map((t) => t.number).filter((n) => Number(n) > 0));
  const trans = new Set(recits.curatedKeys(year).map((k) => parseInt(k, 10)).filter((n) => n > 0));
  return { programme: num.size, prologue: towns.some((t) => Number(t.number) === 0), transcrites: trans.size, towns };
}

/** Faits d'une édition curée, assemblés par le code seul ; null si aucune
 * étape de l'édition n'est curée. Rien des notes de curation (texte libre :
 * un contre-la-montre « de l'après-midi » cité dans la note d'une autre
 * étape était compté, relecture adverse). */
function editionFacts(year) {
  const y = String(year);
  const keys = recits.curatedKeys(y);
  if (!keys.length) return null;
  const ed = recits.sources().itineraries[y];
  const d = decompte(y);
  const labels = stageLabels(d.towns.map((t) => t.number));
  const dates = d.towns.map((t) => t.date).filter(Boolean).sort();
  // Première et dernière villes seulement si la première et la dernière
  // étapes du programme sont transcrites (1975 : la 22 manquait, et
  // « Senlis » passait pour l'arrivée finale).
  const premierProg = labels[0] === '0' ? labels[1] : labels[0];
  const dernierProg = labels[labels.length - 1];
  const vus = new Set();
  const cols = colsEdition(y)
    .sort((a, b) => (RANG_CAT[b.categorie] || 0) - (RANG_CAT[a.categorie] || 0) || (b.altitude_m || 0) - (a.altitude_m || 0))
    .filter((c) => (vus.has(base(c.nom)) ? false : vus.add(base(c.nom))))
    .slice(0, 8);
  const facts = {
    edition: Number(y),
    etapes_numerotees_au_programme: d.programme || null,
    prologue_au_programme: d.prologue || undefined,
    etapes_numerotees_transcrites: d.transcrites,
    date_debut_texte: dateText(dates[0]),
    date_fin_texte: dateText(dates[dates.length - 1]),
    depart_premiere_etape: keys[0] === premierProg ? ((ed.stages[keys[0]].towns || [])[0] || {}).label : undefined,
    arrivee_derniere_etape: keys[keys.length - 1] === dernierProg ? ((ed.stages[dernierProg].towns || []).slice(-1)[0] || {}).label : undefined,
    villes_etapes: villesEtapes(y),
    cols_marquants: cols,
  };
  // Comparaison factuelle avec l'édition précédente, si elle est curée : ce
  // qui n'était pas dans SA transcription, dont l'étendue est donnée.
  // Même « édition précédente » que la comparaison (années sans Tour
  // sautées ; revue de fin de routine du 03/12).
  const prec = String(editionPrecedente(y));
  if (recits.curatedKeys(prec).length) {
    const dp = decompte(prec);
    const avant = new Set(villesEtapes(prec).map(base));
    const colsAvant = new Set(colsEdition(prec).map((c) => base(c.nom)));
    facts.par_rapport_a = {
      edition: Number(prec),
      etapes_numerotees_transcrites: dp.transcrites,
      etapes_numerotees_au_programme: dp.programme,
      villes_etapes_absentes_de_sa_transcription: facts.villes_etapes.filter((v) => !avant.has(base(v))).slice(0, 8),
      cols_absents_de_sa_transcription: [...new Set(colsEdition(y).map((c) => c.nom))].filter((n) => !colsAvant.has(base(n))).slice(0, 6),
    };
  }
  for (const k of Object.keys(facts)) if (facts[k] == null) delete facts[k];
  if (sansProfil(y)) facts.nature_source = NATURE_ITINERAIRE;
  if (facts.par_rapport_a && sansProfil(prec)) facts.par_rapport_a.nature_source = NATURE_ITINERAIRE;
  return facts;
}

// --- Comparaison avec l'édition précédente (#680, partie 1 : sans LLM) ----

/** Édition du Tour qui précède `year` (les années sans Tour sautées). */
function editionPrecedente(year) {
  let y = Number(year) - 1;
  while (editionPagesNoTour.has(y)) y--;
  return y;
}
const editionPagesNoTour = new Set(require('./editionPages').NO_TOUR);

/** Clé de comparaison d'un lieu : celle de `base`, ponctuation en espaces,
 * articles et prépositions ignorés (relecture adverse : « Col du Soulor »
 * et « Col de Soulor », « Alpe d'Huez » et « L'Alpe d'Huez » passaient pour
 * deux lieux). `base` reste inchangée : elle entre dans les faits hachés
 * des récits d'édition. */
const MOTS_VIDES_LIEU = new Set(['de', 'du', 'des', 'd', 'la', 'le', 'les', 'l']);
const cleLieu = (v) => base(v).split(/[^a-z0-9]+/).filter((w) => w && !MOTS_VIDES_LIEU.has(w)).join(' ');

/** Différences calculées entre une édition curée et la précédente, si elle
 * est curée aussi : villes-étapes et cols (noms sans précision entre
 * parenthèses), décomptes. Chaque côté porte l'étendue de sa transcription
 * (étapes transcrites sur étapes au programme) : une ville « absente » peut
 * être dans une étape non transcrite. null sinon. */
function comparaison(year) {
  const y = String(year);
  const prec = String(editionPrecedente(y));
  if (!recits.curatedKeys(y).length || !recits.curatedKeys(prec).length) return null;
  const cote = (yy) => {
    const d = decompte(yy);
    const villes = [...new Map(villesEtapes(yy).reverse().map((v) => [cleLieu(v), v])).values()].reverse();
    const cols = [...new Map(colsEdition(yy).reverse().map((c) => [cleLieu(c.nom), c.nom])).values()].reverse();
    return {
      edition: Number(yy),
      etapes_numerotees_transcrites: d.transcrites,
      etapes_numerotees_au_programme: d.programme || null,
      transcription_complete: !!d.programme && d.transcrites >= d.programme,
      villes, cols,
    };
  };
  const a = cote(prec);
  const b = cote(y);
  const moins = (x, ySet) => { const s = new Set(ySet.map(cleLieu)); return x.filter((v) => !s.has(cleLieu(v))); };
  return {
    edition: b.edition,
    precedente: a.edition,
    transcriptions: {
      [a.edition]: { etapes_numerotees_transcrites: a.etapes_numerotees_transcrites, etapes_numerotees_au_programme: a.etapes_numerotees_au_programme, complete: a.transcription_complete },
      [b.edition]: { etapes_numerotees_transcrites: b.etapes_numerotees_transcrites, etapes_numerotees_au_programme: b.etapes_numerotees_au_programme, complete: b.transcription_complete },
    },
    villes_etapes: { nombre: b.villes.length, nombre_precedente: a.villes.length, nouvelles: moins(b.villes, a.villes), absentes: moins(a.villes, b.villes), communes: b.villes.length - moins(b.villes, a.villes).length },
    cols: { nombre: b.cols.length, nombre_precedente: a.cols.length, nouveaux: moins(b.cols, a.cols), absents: moins(a.cols, b.cols), communs: b.cols.length - moins(b.cols, a.cols).length },
  };
}

// --- Type « comparaison » (#680, partie 2) ---------------------------------

/** Lieux cités au plus par liste dans les faits d'une comparaison. */
const MAX_LIEUX_COMPARAISON = 10;

/** Faits d'une comparaison : les différences calculées par comparaison(),
 * listes tronquées (les nombres totaux restent), étendue des deux
 * transcriptions. null sans comparaison. */
function comparaisonFacts(year) {
  const c = comparaison(year);
  if (!c) return null;
  const t = (xs) => xs.slice(0, MAX_LIEUX_COMPARAISON);
  const tr = (y) => {
    const x = c.transcriptions[y];
    return { edition: Number(y), etapes_numerotees_transcrites: x.etapes_numerotees_transcrites, etapes_numerotees_au_programme: x.etapes_numerotees_au_programme, transcription_complete: x.complete };
  };
  const v = c.villes_etapes;
  const k = c.cols;
  const tiers = [c.precedente, c.edition].filter(sansProfil);
  return {
    edition: c.edition,
    precedente: c.precedente,
    ...(tiers.length ? { editions_sans_profil: tiers } : {}),
    transcription_edition: tr(c.edition),
    transcription_precedente: tr(c.precedente),
    villes_etapes: { nombre: v.nombre, nombre_precedente: v.nombre_precedente, communes_aux_deux: v.communes, nouvelles_nombre: v.nouvelles.length, nouvelles: t(v.nouvelles), absentes_nombre: v.absentes.length, absentes: t(v.absentes) },
    cols: { nombre: k.nombre, nombre_precedente: k.nombre_precedente, communs_aux_deux: k.communs, nouveaux_nombre: k.nouveaux.length, nouveaux: t(k.nouveaux), absents_nombre: k.absents.length, absents: t(k.absents) },
  };
}

const SYSTEM_COMPARAISON = `Tu rédiges, en français, ce qui change d'une édition du Tour de France à la précédente, pour un site d'histoire du Tour.
Tu reçois les FAITS en JSON : les différences calculées entre les deux parcours transcrits. Ce sont les seules informations dont tu disposes.
Règles strictes :
- N'écris aucun nom de lieu, de personne ou d'équipe qui ne figure pas dans les faits. N'écris aucun nom de massif, de région ni de pays.
- N'écris aucun nombre qui ne figure pas dans les faits, et recopie-le tel quel. Ne calcule rien (ni différence, ni pourcentage), n'écris aucun nombre en lettres.
- Ne cite ni vainqueur, ni coureur, ni distance totale, ni contre-la-montre, ni sens de la boucle, ni raison d'un changement : tu ne les connais pas par les faits.
- Les listes de lieux sont tronquées : utilise les nombres (nouvelles_nombre, absentes_nombre…) pour les totaux et ne présente pas une liste comme complète.
- Si transcription_complete est faux pour l'une des deux éditions, dis que la comparaison porte sur des transcriptions partielles : un lieu « nouveau » ou « absent » peut figurer dans une étape non transcrite.
- 100 à 180 mots, un ou deux paragraphes séparés par une ligne vide, texte brut sans titre, sans liste ni mise en forme.`;

const FORMULES_COMPARAISON = /\b(pour la premi[eè]re fois|jamais|in[ée]dite?s?|record)\b/i;
/** Différence calculée (relecture adverse : « 4 de moins » passait quand 4
 * était un autre nombre des faits) : un nombre suivi de « de plus/de
 * moins », ou précédé d'« écart », « hausse », « baisse »… */
const CALCUL_COMPARAISON = /\d[\d\s,.]*\s*(?:\p{L}+[\s-]+){0,2}?(de plus|de moins|en plus|en moins)\b|(?<!\p{L})(écart|hausse|baisse|diminution|augmentation|perte|gain|soit)\s+(de\s+|d'\s*)?\d/iu;

/** « Les deux éditions » : seul nombre en lettres légitime d'une
 * comparaison (échantillon réel : 8 textes sur 10 rejetés pour lui). */
const DEUX_EDITIONS = /\b(les|des|aux|ces)\s+deux\s+(éditions?|parcours|transcriptions?|années|tours|côtés)\b/gi;

function verifierComparaison(text, facts) {
  const v = verifier(text.replace(DEUX_EDITIONS, '$1 $2'), facts);
  const formules = [];
  const m = FORMULES_COMPARAISON.exec(text);
  if (m) formules.push(m[0]);
  const c = CALCUL_COMPARAISON.exec(text);
  if (c) formules.push(`calcul : ${c[0].trim()}`);
  // Transcription partielle d'un côté : le texte doit le dire (relecture
  // adverse : « Le Tour 1979 compte 31 villes-étapes » passait, 31 étant
  // le compte de la transcription).
  const partielle = [facts.transcription_edition, facts.transcription_precedente].some((t) => t && !t.transcription_complete);
  if (partielle && !/partiel|transcri/i.test(text)) formules.push('transcription partielle non signalée');
  return { ...v, ok: v.ok && !formules.length, formules };
}

function requeteComparaison(facts, { model = recits.DEFAULT_MODEL, effort = 'medium' } = {}) {
  return {
    params: {
      model, max_tokens: 16000, system: consigne(SYSTEM_COMPARAISON, facts), output_config: { effort },
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    },
    messages: [{ role: 'user', content: `FAITS :\n${JSON.stringify(facts, null, 1)}` }],
    verifier: (text) => {
      const v = verifierComparaison(text, facts);
      return { ok: v.ok, ecarts: [...v.nombres, ...v.noms, ...v.formules] };
    },
    relance: (ecarts) => `Ce texte contient des éléments absents des faits : ${ecarts.join(', ')}. Réécris le texte entier sans eux, en respectant toutes les règles.`,
  };
}

const SYSTEM_EDITION = `Tu rédiges, en français, la présentation d'une édition du Tour de France pour un site d'histoire du Tour.
Tu reçois les FAITS de l'édition en JSON : ce sont les seules informations dont tu disposes.
Règles strictes :
- N'écris aucun nom de lieu, de personne ou d'équipe qui ne figure pas dans les faits.
- N'écris aucun nombre (km, altitude, date, catégorie, nombre d'étapes) qui ne figure pas dans les faits, et recopie-le tel quel. N'arrondis pas, ne calcule rien, n'écris aucun nombre en lettres.
- Ne cite ni vainqueur, ni coureur, ni météo, ni anecdote, ni enjeu sportif, ni le sens de la boucle : tu ne les connais pas par les faits.
- N'écris aucun nom de massif, de région ni de pays : ils ne sont pas dans les faits.
- Seules les étapes « transcrites » sont détaillées : si etapes_numerotees_transcrites est inférieur à etapes_numerotees_au_programme, ne présente pas la liste des villes ou des cols comme complète. Les demi-étapes comptent pour une étape numérotée ; le prologue est à part.
- depart_premiere_etape (première étape numérotée, après un éventuel prologue) et arrivee_derniere_etape ne sont données que si ces étapes sont transcrites : sinon, ne nomme ni départ ni arrivée. date_debut_texte et date_fin_texte sont les premier et dernier jours du programme, prologue compris.
- Ne donne aucune distance totale ni aucun nombre de contre-la-montre : ils ne sont pas dans les faits.
- cols_marquants : cols et côtes classés par catégorie imprimée puis par altitude, quand elles sont connues ; ne dis pas qu'ils sont « les plus difficiles ».
- par_rapport_a (s'il existe) liste ce qui ne figurait pas dans la transcription de l'édition précédente, elle-même partielle si ses étapes transcrites sont moins nombreuses que celles de son programme : présente-le comme tel, sans conclure au-delà.
- 150 à 250 mots, deux ou trois paragraphes séparés par une ligne vide, texte brut sans titre, sans liste ni mise en forme.`;

function requeteEdition(facts, { model = recits.DEFAULT_MODEL, effort = 'medium' } = {}) {
  return {
    params: {
      model, max_tokens: 16000, system: consigne(SYSTEM_EDITION, facts), output_config: { effort },
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    },
    messages: [{ role: 'user', content: `FAITS :\n${JSON.stringify(facts, null, 1)}` }],
    verifier: (text) => {
      const v = verifier(text, facts);
      return { ok: v.ok, ecarts: [...v.nombres, ...v.noms] };
    },
    relance: (ecarts) => `Ce texte contient des éléments absents des faits : ${ecarts.join(', ')}. Réécris la présentation entière sans eux, en respectant toutes les règles.`,
  };
}

// --- Type « col » (#678) ---------------------------------------------------

/** Passages curés minimum pour qu'un col ait un texte (issue #678). */
const PASSAGES_MIN_COL = 3;

/** Catégorie de l'index des cols (« 1 », « HC ») en toutes lettres. */
function categorieCol(c) {
  if (c === 'HC') return 'hors catégorie';
  return /^[1-4]$/.test(String(c)) ? `${c}${c === '1' || c === 1 ? 're' : 'e'} catégorie` : null;
}

/** Faits d'un col de l'index des itinéraires curés (story 41.8), assemblés
 * par le code seul : passages (édition, étape, altitude et catégorie
 * imprimées), premier et dernier passages transcrits, décompte par
 * décennie, altitudes et catégories imprimées. Les éditions transcrites ne
 * sont pas toutes les éditions ; leur étendue n'est pas dans les faits
 * (relecture adverse : chaque édition transcrite aurait périmé tous les
 * textes de col), la consigne et la vérification interdisent « première
 * apparition ». null sous
 * PASSAGES_MIN_COL passages. */
function colFacts(id, idx = editionPages.colsIndex()) {
  const col = idx.cols.find((c) => c.id === id);
  if (!col || col.passages.length < PASSAGES_MIN_COL) return null;
  const P = [...col.passages].sort((a, b) => a.year - b.year);
  const passage = (p) => {
    const o = { edition: p.year, etape: String(p.stage) };
    if (Number.isFinite(p.altitude_m)) o.altitude_m = p.altitude_m;
    const cat = categorieCol(p.category);
    if (cat) o.categorie = cat;
    return o;
  };
  const decennies = new Map();
  for (const p of P) { const d = Math.floor(p.year / 10) * 10; decennies.set(d, (decennies.get(d) || 0) + 1); }
  const altitudes = new Map();
  for (const p of P) {
    if (!Number.isFinite(p.altitude_m)) continue;
    const a = altitudes.get(p.altitude_m) || { altitude_m: p.altitude_m, premiere_edition: p.year, derniere_edition: p.year, passages: 0 };
    a.derniere_edition = p.year;
    a.passages++;
    altitudes.set(p.altitude_m, a);
  }
  const cats = new Map();
  for (const p of P) {
    const c = categorieCol(p.category);
    if (!c) continue;
    const x = cats.get(c) || { categorie: c, premiere_edition: p.year, derniere_edition: p.year, passages: 0 };
    x.derniere_edition = p.year;
    x.passages++;
    cats.set(c, x);
  }
  const tiers = [...new Set(P.map((p) => p.year).filter(sansProfil))];
  return {
    ...(tiers.length ? { editions_sans_profil: tiers } : {}),
    nom: col.name,
    nature: col.kind === 'côte' ? 'côte' : 'col',
    passages_transcrits: P.length,
    editions_avec_passage: new Set(P.map((p) => p.year)).size,
    premier_passage_transcrit: passage(P[0]),
    dernier_passage_transcrit: passage(P[P.length - 1]),
    passages_par_decennie: [...decennies].map(([d, n]) => ({ decennie: d, passages: n })),
    altitudes_imprimees: [...altitudes.values()],
    passages_sans_altitude_imprimee: P.filter((p) => !Number.isFinite(p.altitude_m)).length,
    categories_imprimees: [...cats.values()],
    passages_sans_categorie_imprimee: P.filter((p) => !categorieCol(p.category)).length,
    passages: P.map(passage),
  };
}

/** Cols qui ont un texte : PASSAGES_MIN_COL passages ou plus, du plus
 * franchi au moins franchi (l'échantillon de 10 prend les plus franchis). */
function colsEligibles(idx = editionPages.colsIndex()) {
  return idx.cols.filter((c) => c.passages.length >= PASSAGES_MIN_COL)
    .sort((a, b) => b.passages.length - a.passages.length || (a.id < b.id ? -1 : 1))
    .map((c) => c.id);
}

const SYSTEM_COL = `Tu rédiges, en français, l'histoire d'un col ou d'une côte du Tour de France pour sa fiche sur un site d'histoire du Tour.
Tu reçois les FAITS du col en JSON : ce sont les seules informations dont tu disposes.
Règles strictes :
- N'écris aucun nom de lieu, de personne ou d'équipe qui ne figure pas dans les faits. N'écris aucun nom de massif, de région ni de pays.
- N'écris aucun nombre (année, numéro d'étape, altitude, catégorie, nombre de passages) qui ne figure pas dans les faits, et recopie-le tel quel. N'arrondis pas, ne calcule rien (ni écart entre deux années, ni moyenne), n'écris aucun nombre en lettres.
- Ne cite ni vainqueur, ni coureur, ni anecdote, ni pente, ni longueur de montée, ni météo : tu ne les connais pas par les faits.
- Les faits ne couvrent que les éditions transcrites, pas toutes les éditions du Tour : écris « dans les éditions transcrites », jamais « première apparition dans le Tour » ni « absent de telle année à telle année ».
- Si les altitudes ou catégories imprimées diffèrent d'un passage à l'autre, dis-le sans l'expliquer. Un passage sans altitude ou sans catégorie imprimée n'en a pas sur le profil : n'en déduis rien.
- 100 à 200 mots, un ou deux paragraphes séparés par une ligne vide, texte brut sans titre, sans liste ni mise en forme.`;

/** Formules qu'un texte de col ne peut pas tenir : les faits ne couvrent
 * que les éditions transcrites (relecture adverse #678). */
const FORMULES_COL = /premi[eè]re (apparition|fois)|fait son apparition|appara[iî]t pour la premi|jamais (franchi|emprunt)|depuis sa cr[ée]ation|sans interruption/i;

function verifierCol(text, facts) {
  const v = verifier(text, facts);
  const m = FORMULES_COL.exec(text);
  const formules = m ? [m[0]] : [];
  return { ...v, ok: v.ok && !formules.length, formules };
}

function requeteCol(facts, { model = recits.DEFAULT_MODEL, effort = 'medium' } = {}) {
  return {
    params: {
      model, max_tokens: 16000, system: consigne(SYSTEM_COL, facts), output_config: { effort },
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    },
    messages: [{ role: 'user', content: `FAITS :\n${JSON.stringify(facts, null, 1)}` }],
    verifier: (text) => {
      const v = verifierCol(text, facts);
      return { ok: v.ok, ecarts: [...v.nombres, ...v.noms, ...v.formules] };
    },
    relance: (ecarts) => `Ce texte contient des éléments absents des faits : ${ecarts.join(', ')}. Réécris l'histoire du col entière sans eux, en respectant toutes les règles.`,
  };
}

// --- Type « commune » (#679) -------------------------------------------------

/** Éditions minimum où une commune est traversée pour qu'elle ait un texte. */
const EDITIONS_MIN_COMMUNE = 3;
/** Rayon des cols « proches » cités dans les faits d'une commune. */
const RAYON_COLS_KM = 10;

const communesMemo = new WeakMap();
/** Identifiants des lieux de l'index des passages (story 41.7) : le nom en
 * ASCII (« pau ») ; s'il a des homonymes, suivi de la position au
 * centième de degré (« saint-pierre-45p12-m0p51 »). */
function communes(idx = editionPages.passagesIndex()) {
  if (communesMemo.has(idx)) return communesMemo.get(idx);
  const parLibelle = new Map();
  for (const p of idx.places) parLibelle.set(p[0], (parLibelle.get(p[0]) || 0) + 1);
  const coord = (x) => x.toFixed(2).replace('-', 'm').replace('.', 'p');
  const byId = new Map();
  const ids = new Map();
  for (const p of idx.places) {
    let id = editionPages.colSlug(p[0]);
    if (parLibelle.get(p[0]) > 1) id += `-${coord(p[1])}-${coord(p[2])}`;
    // Suffixe ajouté au nom de base (relecture adverse : « route-7 » perdait
    // son 7 en devenant « route-2 »).
    const racine = id;
    for (let n = 2; byId.has(id); n++) id = `${racine}-${n}`;
    byId.set(id, p);
    ids.set(p, id);
  }
  const built = { byId, ids };
  communesMemo.set(idx, built);
  return built;
}

const nbEditions = (p) => new Set(p[4].map((x) => x[0])).size;

/** Communes qui ont un texte : villes (pas les cols, côtes ni lieux-dits)
 * traversées par au moins EDITIONS_MIN_COMMUNE éditions, de la plus
 * traversée à la moins traversée. */
function communesEligibles(idx = editionPages.passagesIndex()) {
  const { ids } = communes(idx);
  return idx.places.filter((p) => p[3] === 'ville' && nbEditions(p) >= EDITIONS_MIN_COMMUNE)
    .sort((a, b) => nbEditions(b) - nbEditions(a) || b[4].length - a[4].length || (ids.get(a) < ids.get(b) ? -1 : 1))
    .map((p) => ids.get(p));
}

/** Rôle d'un passage d'après sa place dans l'étape : premier point (ville
 * de départ), dernier (ville d'arrivée), sinon traversée. */
function rolePassage(editions, label, year, stage, km) {
  const towns = ((editions[String(year)] || {}).stages || {})[stage]?.towns || [];
  const i = towns.findIndex((t) => t.label === label && t.km === km);
  if (i === 0) return 'ville de départ';
  if (i >= 0 && i === towns.length - 1) return 'ville d\'arrivée';
  return 'traversée';
}

/** Faits d'une commune, assemblés par le code seul depuis l'index des
 * passages : éditions et étapes, rôle de chaque passage, km imprimé d'une
 * traversée, décennies, cols curés à moins de RAYON_COLS_KM. null sous
 * EDITIONS_MIN_COMMUNE éditions, ou pour un lieu qui n'est pas une ville. */
const communeFactsMemo = new WeakMap();
function communeFacts(id, idx = editionPages.passagesIndex(), editions = editionPages.readEditions()) {
  // Faits mémorisés par index (relecture adverse #679 : ~60 ms par texte à
  // chaque lecture du serveur) ; copie rendue, l'appelant peut la modifier.
  if (!communeFactsMemo.has(idx)) communeFactsMemo.set(idx, new Map());
  const memo = communeFactsMemo.get(idx);
  const k = String(id);
  if (!memo.has(k)) memo.set(k, communeFactsCalcul(k, idx, editions));
  const f = memo.get(k);
  return f ? JSON.parse(JSON.stringify(f)) : null;
}

function communeFactsCalcul(id, idx, editions) {
  const p = communes(idx).byId.get(String(id)) || null;
  if (!p || p[3] !== 'ville' || nbEditions(p) < EDITIONS_MIN_COMMUNE) return null;
  const P = [...p[4]].sort((a, b) => a[0] - b[0] || String(a[1]).localeCompare(String(b[1]), 'fr', { numeric: true }));
  // Un passage par étape : une étape qui part et arrive dans la commune
  // (Versailles 1961/1b) ou la traverse deux fois n'est pas deux passages
  // (relecture adverse).
  const parEtape = new Map();
  for (const [year, stage, km, printed] of P) {
    const cle = `${year}/${stage}`;
    const role = rolePassage(editions, p[0], year, stage, km);
    const o = parEtape.get(cle) || { edition: year, etape: String(stage), roles: new Set() };
    o.roles.add(role);
    if (role === 'traversée' && printed && Number.isFinite(km) && !('km' in o)) o.km = km;
    parEtape.set(cle, o);
  }
  const ORDRE = ['ville de départ', 'traversée', 'ville d\'arrivée'];
  const passages = [...parEtape.values()].map(({ edition, etape, roles, km }) => {
    const o = { edition, etape, role: ORDRE.filter((r) => roles.has(r)).join(' puis ') };
    if (km != null) o.km = km;
    return o;
  });
  const compte = (r) => passages.filter((x) => x.role.includes(r)).length;
  const decennies = new Map();
  for (const x of passages) { const d = Math.floor(x.edition / 10) * 10; decennies.set(d, (decennies.get(d) || 0) + 1); }
  const cols = editionPages.colsIndex(editions).cols
    .filter((c) => c.lat != null && editionPages.distKm(p[1], p[2], c.lat, c.lon) <= RAYON_COLS_KM)
    .sort((a, b) => b.passages.length - a.passages.length || (a.name < b.name ? -1 : 1))
    .slice(0, 5).map((c) => c.name);
  const facts = {
    nom: p[0],
    etapes_avec_passage: passages.length,
    editions_avec_passage: nbEditions(p),
    ville_de_depart: compte('ville de départ'),
    ville_d_arrivee: compte('ville d\'arrivée'),
    traversees: compte('traversée'),
    premier_passage_transcrit: passages[0],
    dernier_passage_transcrit: passages[passages.length - 1],
    passages_par_decennie: [...decennies].map(([d, n]) => ({ decennie: d, passages: n })),
    passages,
  };
  const tiers = [...new Set(passages.map((x) => x.edition).filter(sansProfil))];
  if (tiers.length) facts.editions_sans_profil = tiers;
  if (cols.length) { facts.rayon_cols_km = RAYON_COLS_KM; facts.cols_et_cotes_proches = cols; }
  return facts;
}

const SYSTEM_COMMUNE = `Tu rédiges, en français, « le Tour chez moi » : l'histoire des passages du Tour de France dans une commune, pour un site d'histoire du Tour.
Tu reçois les FAITS de la commune en JSON : ce sont les seules informations dont tu disposes.
Règles strictes :
- N'écris aucun nom de lieu, de personne ou d'équipe qui ne figure pas dans les faits. N'écris aucun nom de département, de région, de massif ni de pays.
- N'écris aucun nombre (année, numéro d'étape, km, nombre de passages) qui ne figure pas dans les faits, et recopie-le tel quel. N'arrondis pas, ne calcule rien, n'écris aucun nombre en lettres.
- Ne cite ni vainqueur, ni coureur, ni anecdote, ni monument, ni spécialité locale, ni météo : tu ne les connais pas par les faits.
- Les faits ne couvrent que les éditions transcrites, pas toutes les éditions du Tour : écris « dans les éditions transcrites », jamais « première fois », « jamais » ni « depuis toujours ».
- etapes_avec_passage compte les étapes, pas les éditions : une étape qui part et arrive dans la commune n'est qu'une étape (rôle « ville de départ puis ville d'arrivée »).
- km : le kilomètre de l'étape où le Tour traverse la commune, tel qu'imprimé sur le profil ; il n'est donné que pour une traversée. Une ville de départ ou d'arrivée n'a pas de km.
- cols_et_cotes_proches : cols et côtes transcrits à moins de rayon_cols_km km de la commune, à vol d'oiseau ; ne dis pas qu'ils ont été franchis le même jour que le passage dans la commune.
- Ne déduis aucun délai entre deux passages (« le lendemain ») ; c'est le peloton qui passe, pas la caravane.
- Écris les décimales avec une virgule (« km 106,3 »).
- 80 à 150 mots, un ou deux paragraphes séparés par une ligne vide, texte brut sans titre, sans liste ni mise en forme.`;

/** Formules qu'un texte de commune ne peut pas tenir (faits partiels). */
const FORMULES_COMMUNE = /premi[eè]re fois|pour la premi[eè]re|derni[eè]re fois|jamais|toujours|sans interruption|chaque (ann[ée]e|[ée]dition)|toutes les [ée]ditions|syst[ée]matique|record|seule ville|unique/i;

function verifierCommune(text, facts) {
  const v = verifier(text, facts);
  const m = FORMULES_COMMUNE.exec(text);
  const formules = m ? [m[0]] : [];
  return { ...v, ok: v.ok && !formules.length, formules };
}

function requeteCommune(facts, { model = recits.DEFAULT_MODEL, effort = 'medium' } = {}) {
  return {
    params: {
      model, max_tokens: 16000, system: consigne(SYSTEM_COMMUNE, facts), output_config: { effort },
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    },
    messages: [{ role: 'user', content: `FAITS :\n${JSON.stringify(facts, null, 1)}` }],
    verifier: (text) => {
      const v = verifierCommune(text, facts);
      return { ok: v.ok, ecarts: [...v.nombres, ...v.noms, ...v.formules] };
    },
    relance: (ecarts) => `Ce texte contient des éléments absents des faits : ${ecarts.join(', ')}. Réécris le texte entier sans eux, en respectant toutes les règles.`,
  };
}

/** Textes de commune à jour, par identifiant, avec le nom et la position
 * du lieu (pour le retrouver dans l'index des passages) : ce que lit
 * passages.html avant de demander un texte. */
function communesAvecTexte(doc = lireDoc('commune'), idx = editionPages.passagesIndex()) {
  const out = {};
  const { byId } = communes(idx);
  for (const id of Object.keys(doc.narratives).sort()) {
    const p = byId.get(id);
    if (p && texteCourant('commune', id, doc)) out[id] = [p[0], p[1], p[2]];
  }
  return out;
}

// --- Registre et stockage --------------------------------------------------

const FICHIERS = {
  etape: recits.NARRATIVES_FILE,
  edition: path.join(recits.DATA_DIR, 'edition_narratives.json'),
  col: path.join(recits.DATA_DIR, 'col_narratives.json'),
  commune: path.join(recits.DATA_DIR, 'commune_narratives.json'),
  comparaison: path.join(recits.DATA_DIR, 'comparison_narratives.json'),
};

/** Un type de texte : cibles (clés), faits, requête, libellé. Clé d'une
 * étape : « année/étape » ; d'une édition : « année ». */
const TYPES = {
  etape: {
    nom: 'récit d\'étape',
    cles(cible) {
      const [year, key] = String(cible).split('/');
      return (key ? [key] : recits.curatedKeys(year)).map((k) => `${year}/${k}`);
    },
    faits(cle) { const [y, k] = cle.split('/'); return recits.stageFacts(y, k); },
    requete: (facts, o) => recits.narrativeRequest(facts, o),
    resume: (facts) => `${facts.points.length} points`,
    lire: (doc, cle) => { const [y, k] = cle.split('/'); return doc.narratives[y] && doc.narratives[y][k]; },
    ecrire: (doc, cle, v) => { const [y, k] = cle.split('/'); (doc.narratives[y] ||= {})[k] = v; },
    clesStockees: (doc) => Object.entries(doc.narratives).flatMap(([y, st]) => Object.keys(st || {}).map((k) => `${y}/${k}`)),
    annees: (doc) => Object.keys(doc.narratives).filter((y) => /^\d{4}$/.test(y)),
  },
  edition: {
    nom: 'récit d\'édition',
    cles: (cible) => (/^\d{4}$/.test(String(cible)) ? [String(cible)] : []),
    faits: (cle) => editionFacts(cle),
    requete: requeteEdition,
    resume: (facts) => `${facts.etapes_numerotees_transcrites} étapes transcrites, ${facts.cols_marquants.length} cols marquants`,
    lire: (doc, cle) => doc.narratives[cle],
    ecrire: (doc, cle, v) => { doc.narratives[cle] = v; },
    clesStockees: (doc) => Object.keys(doc.narratives).filter((y) => /^\d{4}$/.test(y)),
    annees: (doc) => Object.keys(doc.narratives).filter((y) => /^\d{4}$/.test(y)),
  },
  // Clé d'un col : son identifiant de fiche (col.html?id=…). Cible :
  // l'identifiant, ou « cols » pour tous les cols éligibles, du plus franchi
  // au moins franchi.
  col: {
    nom: 'histoire de col',
    cles: (cible) => (cible === 'cols' ? colsEligibles() : (colFacts(String(cible)) ? [String(cible)] : [])),
    faits: (cle) => colFacts(cle),
    requete: requeteCol,
    resume: (facts) => `${facts.passages_transcrits} passages`,
    lire: (doc, cle) => (Object.prototype.hasOwnProperty.call(doc.narratives, cle) ? doc.narratives[cle] : undefined),
    ecrire: (doc, cle, v) => { doc.narratives[cle] = v; },
    clesStockees: (doc) => Object.keys(doc.narratives),
    annees: (doc) => Object.keys(doc.narratives),
  },
  // Clé d'une commune : son identifiant (communes()). Cible : l'identifiant,
  // ou « communes » pour toutes les communes éligibles, de la plus traversée
  // à la moins traversée.
  commune: {
    nom: 'le Tour chez moi',
    cles: (cible) => (cible === 'communes' ? communesEligibles() : (communeFacts(String(cible)) ? [String(cible)] : [])),
    faits: (cle) => communeFacts(cle),
    requete: requeteCommune,
    resume: (facts) => `${facts.etapes_avec_passage} étapes, ${facts.editions_avec_passage} éditions`,
    lire: (doc, cle) => (Object.prototype.hasOwnProperty.call(doc.narratives, cle) ? doc.narratives[cle] : undefined),
    ecrire: (doc, cle, v) => { doc.narratives[cle] = v; },
    clesStockees: (doc) => Object.keys(doc.narratives),
    annees: (doc) => Object.keys(doc.narratives),
  },
  // Clé d'une comparaison : l'année de l'édition (comparée à la précédente).
  comparaison: {
    nom: 'comparaison avec l\'édition précédente',
    cles: (cible) => (/^\d{4}$/.test(String(cible)) && comparaison(cible) ? [String(cible)] : []),
    faits: (cle) => comparaisonFacts(cle),
    requete: requeteComparaison,
    resume: (facts) => `${facts.precedente} → ${facts.edition}, ${facts.villes_etapes.nouvelles_nombre} villes-étapes nouvelles, ${facts.cols.nouveaux_nombre} cols nouveaux`,
    lire: (doc, cle) => doc.narratives[cle],
    ecrire: (doc, cle, v) => { doc.narratives[cle] = v; },
    clesStockees: (doc) => Object.keys(doc.narratives).filter((y) => /^\d{4}$/.test(y)),
    annees: (doc) => Object.keys(doc.narratives).filter((y) => /^\d{4}$/.test(y)),
  },
};

function lireDoc(type, file = FICHIERS[type]) {
  try {
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    return doc && typeof doc === 'object' && doc.narratives ? doc : { narratives: {} };
  } catch {
    return { narratives: {} };
  }
}

/** État d'un texte : 'absent', 'a_jour', 'perime' ou 'sans_faits'. */
function etat(type, cle, doc = lireDoc(type)) {
  const T = TYPES[type];
  const n = T.lire(doc, cle);
  const facts = T.faits(cle);
  if (!facts) return 'sans_faits';
  if (!n || typeof n.text !== 'string') return 'absent';
  // Récit d'étape d'avant le vainqueur (#688) : encore à jour.
  if (type === 'etape') return recits.narrativeState(...cle.split('/'), doc);
  return recits.factsHash(facts) === n.facts_hash ? 'a_jour' : 'perime';
}

/** Texte affichable : seulement si ses faits n'ont pas changé. */
function texteCourant(type, cle, doc = lireDoc(type)) {
  const n = TYPES[type].lire(doc, cle);
  if (!n || typeof n.text !== 'string' || etat(type, cle, doc) !== 'a_jour') return null;
  return { text: n.text, model: n.model, generated_at: n.generated_at };
}

module.exports = { decompte, comparaisonFacts, verifierComparaison, requeteComparaison, SYSTEM_COMPARAISON, comparaison, editionPrecedente, cleLieu, communes, communesEligibles, communeFacts, communesAvecTexte, requeteCommune, verifierCommune, SYSTEM_COMMUNE, EDITIONS_MIN_COMMUNE, TYPES, FICHIERS, SYSTEM_EDITION, SYSTEM_COL, PASSAGES_MIN_COL, editionFacts, colFacts, colsEligibles, requeteCol, verifierCol, requeteEdition, verifier, corpus, lireDoc, etat, texteCourant };
