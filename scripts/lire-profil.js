#!/usr/bin/env node
'use strict';
// Double lecture indépendante d'un profil d'étape par Claude (issue #759,
// stories 43.3 et 43.4) : « le LLM propose, le pipeline vérifie ».
//
// Deux demandes séparées lisent la même image et rendent chacune la liste des
// noms imprimés sous le profil (libellé tel qu'imprimé, km imprimé ou null,
// altitude imprimée ou null, nature). Le script compare les deux lectures nom
// par nom et rend leurs désaccords ; quand l'étape est déjà curée dans
// pipeline/data/stage_itineraries.json, il confronte aussi chaque lecture à la
// transcription existante, pour mesurer ce que la double lecture aurait
// rattrapé (critère de 43.4).
//
// N'écrit jamais dans pipeline/data/ : le résultat (un JSON par étape) va dans
// --sortie, poussé par le workflow sur une branche de travail, jamais sur
// main. Toute lecture reste une proposition à vérifier sur l'image, puis par
// le pipeline réel (géocodage, contrôle BRouter, audit Mireille).
//
// Appel par la passerelle (pipeline/claude.js, AGENTS.md règle 17) : accord
// explicite ETAPEFORGE_CLAUDE_REEL=1, plafond (--plafond, 2 $ par défaut, 20
// au plus), vérificateur obligatoire (JSON valide, km croissants) ;
// --dry-run n'appelle rien et affiche la consigne.
//
// Usage : node scripts/lire-profil.js --year <année> --stage <clé> --image <fichier>
//           [--sortie dossier] [--plafond 2] [--dry-run]

const fs = require('fs');
const path = require('path');
const claude = require('../pipeline/claude');
const recits = require('../pipeline/recits');

const PLAFOND_DEFAUT = 2;
const PLAFOND_MAX = 20;
const NATURES = new Set(['ville', 'col', 'côte', 'lieu-dit', 'autre']);
const ECART_KM = 0.5;
const ECART_ALT_M = 10;
const MAX_JETONS = 8000;

const CONSIGNE = `Tu lis le profil officiel d'une étape du Tour de France (image jointe).
Transcris, de gauche à droite, CHAQUE nom imprimé le long du profil, sans en omettre ni en inventer :
- "label" : le nom exactement tel qu'imprimé (accents rétablis seulement s'ils sont évidents) ;
- "km" : le kilomètre IMPRIMÉ sous ce nom, ou null s'il n'y en a pas (ne jamais déduire un km de l'échelle) ;
- "alt" : l'altitude imprimée en mètres, ou null ;
- "kind" : "ville", "col", "côte", "lieu-dit" ou "autre".
Ajoute "total_km" : la longueur totale imprimée, ou null.
Si un chiffre est illisible, mets null et ajoute le nom à "doutes" avec la raison.
Réponds UNIQUEMENT avec un objet JSON : {"total_km": …, "points": [{"label": …, "km": …, "alt": …, "kind": …}], "doutes": ["…"]}.`;

// Seconde lecture : même consigne, ordre de travail différent, pour que les
// deux lectures ne recopient pas le même chemin d'erreur.
const CONSIGNE_B = `${CONSIGNE}
Méthode imposée pour cette lecture : relève d'abord toutes les altitudes et tous les km de la rangée des chiffres, puis rattache chaque nom à sa colonne ; rends la liste dans l'ordre des km.`;

function fold(s) {
  // Préfixe « col de la », « côte du »… retiré en entier, jamais au milieu
  // d'un nom (« Col de Larche » → « larche », pas « rche »). Une côte peut
  // alors s'apparier à la ville du même nom : l'ordre des noms départage.
  // Abréviations des profils dépliées (« ST-MAURICE », « N.-D.-DE-COURSON »,
  // « Car. N117/D120 ») et numéros de route collés (« N 117 » = « N117 ») :
  // mesure de 1958 (issue #759), une centaine de « manqués » n'étaient que ça.
  const t = ` ${String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/^(col|cote)\s+(de\s+la\s+|de\s+l'|du\s+|des\s+|de\s+|d')?/, '')
    .replace(/[^a-z0-9]+/g, ' ').trim()} `;
  return t.replace(/ n d /g, ' notre dame ').replace(/ ste /g, ' sainte ').replace(/ st /g, ' saint ')
    .replace(/ (car|carr) /g, ' carrefour ').replace(/ ([nd]) (\d)/g, ' $1$2').trim();
}

/** Extrait l'objet JSON d'une réponse (tolère un bloc ```json). */
function extraire(texte) {
  const m = String(texte || '').match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

/** Vérificateur de rediger() : forme, types, km imprimés croissants. */
function verifierLecture(texte) {
  const j = extraire(texte);
  if (!j || !Array.isArray(j.points)) return { ok: false, ecarts: ['objet JSON {"points": [...]} attendu'] };
  const ecarts = [];
  if (!j.points.length) ecarts.push('aucun point lu');
  let dernier = -Infinity;
  j.points.forEach((p, i) => {
    if (!p || typeof p.label !== 'string' || !p.label.trim()) ecarts.push(`point ${i + 1} : label manquant`);
    // Un saut de ligne dans un libellé ferait passer du texte du modèle pour
    // une commande du journal des Actions (« ::error:: »).
    else if ([...p.label].some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127)) ecarts.push(`point ${i + 1} : caractère de contrôle dans le label`);
    if (p && p.km !== null && !(typeof p.km === 'number' && p.km >= 0)) ecarts.push(`point ${i + 1} : km nombre ≥ 0 ou null`);
    if (p && p.alt !== null && p.alt !== undefined && !(typeof p.alt === 'number')) ecarts.push(`point ${i + 1} : alt nombre ou null`);
    if (p && !NATURES.has(p.kind)) ecarts.push(`point ${i + 1} : kind parmi ${[...NATURES].join(', ')}`);
    if (p && typeof p.km === 'number') {
      if (p.km < dernier) ecarts.push(`point ${i + 1} (${p.label}) : km ${p.km} après ${dernier}, ordre non croissant`);
      dernier = Math.max(dernier, p.km);
    }
  });
  if (j.total_km !== null && j.total_km !== undefined && typeof j.total_km !== 'number') ecarts.push('total_km nombre ou null');
  return { ok: ecarts.length === 0, ecarts };
}

/** Appariement de deux listes de libellés dans l'ordre (plus longue
 * sous-suite commune sur les libellés repliés). Rend [[i, j], …]. */
function apparier(a, b, cle = (x) => fold(x.label)) {
  const n = a.length; const m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      L[i][j] = cle(a[i]) && cle(a[i]) === cle(b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    }
  }
  const paires = [];
  let i = 0; let j = 0;
  while (i < n && j < m) {
    if (cle(a[i]) && cle(a[i]) === cle(b[j])) { paires.push([i, j]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  return paires;
}

const diffNombre = (x, y, seuil) => {
  const nx = x == null ? null : Number(x); const ny = y == null ? null : Number(y);
  if (nx === null && ny === null) return false;
  if (nx === null || ny === null) return true;
  return Math.abs(nx - ny) > seuil;
};

/** Désaccords entre deux lectures : nom absent d'une lecture, km ou altitude
 * différents. */
function comparer(A, B) {
  const paires = apparier(A.points, B.points);
  const vusA = new Set(paires.map((p) => p[0]));
  const vusB = new Set(paires.map((p) => p[1]));
  const d = [];
  A.points.forEach((p, i) => { if (!vusA.has(i)) d.push({ type: 'absent de B', label: p.label, a: p }); });
  B.points.forEach((p, j) => { if (!vusB.has(j)) d.push({ type: 'absent de A', label: p.label, b: p }); });
  for (const [i, j] of paires) {
    const a = A.points[i]; const b = B.points[j];
    if (diffNombre(a.km, b.km, ECART_KM)) d.push({ type: 'km', label: a.label, a: a.km, b: b.km });
    if (diffNombre(a.alt, b.alt, ECART_ALT_M)) d.push({ type: 'altitude', label: a.label, a: a.alt, b: b.alt });
  }
  if (diffNombre(A.total_km, B.total_km, ECART_KM)) d.push({ type: 'total', a: A.total_km, b: B.total_km });
  return { accords: paires.length, desaccords: d };
}

/** Altitude imprimée d'une note curée (« 1569 m imprimés »). */
const altNote = (note) => {
  const m = String(note || '').match(/(?:^|; )(\d[\d   ]*) m imprimés/);
  return m ? Number(m[1].replace(/[   ]/g, '')) : null;
};

/** Confronte une lecture à la transcription curée (towns) : noms trouvés,
 * manqués, en trop, km et altitudes différents. Les km de graduation de la
 * règle 4 (note « km de la graduation ») ne sont pas imprimés : ignorés. */
function confronter(lecture, towns) {
  const ref = towns.map((t) => ({ label: t.label, km: /km de la graduation|aucun km imprimé|aucun km propre/.test(t.note || '') ? null : t.km, alt: altNote(t.note) }));
  const paires = apparier(ref, lecture.points);
  const vusR = new Set(paires.map((p) => p[0]));
  const vusL = new Set(paires.map((p) => p[1]));
  const kmDiff = []; const altDiff = [];
  for (const [i, j] of paires) {
    const r = ref[i]; const l = lecture.points[j];
    if (r.km !== null && diffNombre(r.km, l.km, ECART_KM)) kmDiff.push({ label: r.label, cure: r.km, lu: l.km });
    if (r.alt !== null && diffNombre(r.alt, l.alt, ECART_ALT_M)) altDiff.push({ label: r.label, cure: r.alt, lu: l.alt });
  }
  return {
    trouves: paires.length,
    manques: ref.filter((_, i) => !vusR.has(i)).map((r) => r.label),
    enTrop: lecture.points.filter((_, j) => !vusL.has(j)).map((p) => p.label),
    kmDiff,
    altDiff,
  };
}

const HOTE_SOURCE = 'www.ledicodutour.com';

/** Images à lire pour une édition : la source_url de chaque étape curée, ou
 * un modèle d'URL où {n} devient la clé d'étape (édition pas encore
 * transcrite). Seul l'hôte des profils est accepté (le workflow télécharge
 * ces URL). Rend [{ cle, url }]. */
function sources(D, annee, cles, modele = null) {
  const ed = D.editions && D.editions[annee];
  const liste = cles.length ? cles : Object.keys((ed && ed.stages) || {});
  return liste.map((cle) => {
    // La clé devient un nom de fichier dans le workflow (img/<clé>.png).
    if (!/^\d{1,2}[a-z]?$/.test(cle)) throw Object.assign(new Error(`clé d'étape invalide : ${JSON.stringify(cle)}`), { code: 'USAGE' });
    const url = modele ? modele.replace('{n}', cle) : ed && ed.stages && ed.stages[cle] && ed.stages[cle].source_url;
    if (!url) throw Object.assign(new Error(`${annee}/${cle} : aucune source (étape non curée : donner un modèle d'URL)`), { code: 'USAGE' });
    let u;
    try { u = new URL(url); } catch { throw Object.assign(new Error(`${annee}/${cle} : URL invalide`), { code: 'USAGE' }); }
    if (u.protocol !== 'https:' || u.hostname !== HOTE_SOURCE || !/\.(jpe?g|png|webp)$/i.test(u.pathname)) {
      throw Object.assign(new Error(`${annee}/${cle} : seule une image https de ${HOTE_SOURCE} est acceptée`), { code: 'USAGE' });
    }
    return { cle, url: u.href };
  });
}

function typeImage(fichier) {
  const ext = path.extname(fichier).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  throw Object.assign(new Error(`image ${fichier} : PNG, JPEG ou WebP attendu`), { code: 'USAGE' });
}

/** Une lecture vérifiée par la passerelle. */
async function lire(client, image, consigne, { model, budget }) {
  const r = await claude.rediger(client, {
    // 8 000 jetons de sortie, réflexion comprise : une lecture de 40 noms en
    // demande moins de 3 000 ; le plafond prévu par demande reste ≈ 0,17 $.
    params: { model, max_tokens: MAX_JETONS, output_config: { effort: 'high' } },
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: image.type, data: image.data } },
        { type: 'text', text: consigne },
      ],
    }],
    verifier: verifierLecture,
    relance: (ecarts) => `Lecture refusée : ${ecarts.join(' ; ')}. Relis l'image et réponds UNIQUEMENT avec l'objet JSON demandé.`,
    cout: (usage) => recits.costUsd(model, usage),
    budget,
  });
  return { lecture: extraire(r.text), usage: r.usage, cost_usd: r.cost_usd, attempts: r.attempts, rejets: r.rejets };
}

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const k = a.slice(2);
    if (k === 'dry-run') o[k] = true;
    else o[k] = argv[++i];
  }
  return o;
}

function parsePlafond(v) {
  if (v === undefined) return PLAFOND_DEFAUT;
  const n = Number(v);
  if (!(n > 0 && n <= PLAFOND_MAX)) throw Object.assign(new Error(`--plafond attend un montant en dollars, de plus de 0 à ${PLAFOND_MAX}`), { code: 'USAGE' });
  return n;
}

async function main(argv = process.argv.slice(2), { client: injecte, donnees } = {}) {
  const o = parseArgs(argv);
  const lireDonnees = () => donnees || JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'pipeline', 'data', 'stage_itineraries.json'), 'utf8'));
  if (o.lister) {
    // Mode du workflow : « clé URL » par ligne, rien d'autre.
    if (!/^\d{4}$/.test(String(o.lister))) throw Object.assign(new Error('--lister <année>'), { code: 'USAGE' });
    const cles = String(o.etapes || '').split(/\s+/).filter(Boolean);
    if (cles.some((c) => !/^\d{1,2}[a-z]?$/.test(c))) throw Object.assign(new Error('--etapes : clés comme « 13 » ou « 1a »'), { code: 'USAGE' });
    const l = sources(lireDonnees(), String(o.lister), cles, o.modele || null);
    if (!l.length) throw Object.assign(new Error(`${o.lister} : aucune étape à lire`), { code: 'USAGE' });
    for (const x of l) console.log(`${x.cle} ${x.url}`);
    return l;
  }
  if (!/^\d{4}$/.test(String(o.year || '')) || !/^\d{1,2}[a-z]?$/.test(String(o.stage || '')) || !o.image) {
    throw Object.assign(new Error('Usage : node scripts/lire-profil.js --year <année> --stage <clé> --image <fichier> [--sortie dossier] [--plafond 2] [--dry-run]'), { code: 'USAGE' });
  }
  const plafond = parsePlafond(o.plafond);
  const model = process.env.ETAPEFORGE_LECTURE_MODEL || recits.DEFAULT_MODEL;
  if (recits.costUsd(model, { input_tokens: 0, output_tokens: 0 }) == null) {
    throw new Error(`modèle ${model} absent de la table des tarifs : plafond de dépense impossible à tenir`);
  }
  const image = { type: typeImage(o.image), data: fs.readFileSync(o.image).toString('base64') };
  if (o['dry-run']) {
    console.log(`Essai à blanc ${o.year}/${o.stage} : image ${o.image} (${Math.round(image.data.length * 0.75 / 1024)} Kio), modèle ${model}, plafond ${plafond} $, deux lectures.`);
    console.log('--- Consigne A ---');
    console.log(CONSIGNE);
    return null;
  }
  // Client obtenu avant tout appel : sans accord explicite, sans clé ou sous
  // les tests, la passerelle refuse tout de suite.
  const client = injecte || claude.clientReel();
  const budget = new claude.Budget(plafond);
  const coutErreur = (e) => (e && e.usage ? recits.costUsd(model, e.usage) || 0 : 0);
  const ecrire = (res) => {
    if (!o.sortie) return;
    fs.mkdirSync(o.sortie, { recursive: true });
    fs.writeFileSync(path.join(o.sortie, `${o.year}-${o.stage}.json`), `${JSON.stringify(res, null, 1)}\n`);
  };
  let A;
  try {
    A = await lire(client, image, CONSIGNE, { model, budget });
  } catch (e) {
    console.error(`lecture A refusée : ${e.message} (${coutErreur(e).toFixed(4)} $ dépensés)`);
    throw e;
  }
  let B;
  try {
    B = await lire(client, image, CONSIGNE_B, { model, budget });
  } catch (e) {
    // La lecture A est payée : elle est gardée, avec la cause de l'échec de B.
    const cout = Math.round(((A.cost_usd || 0) + coutErreur(e)) * 1e4) / 1e4;
    ecrire({ year: o.year, stage: o.stage, model, cost_usd: cout, lectures: [A.lecture, null], erreur_b: { code: e.code || null, message: e.message } });
    console.error(`lecture B refusée : ${e.message} ; lecture A gardée (${cout} $ dépensés)`);
    throw e;
  }
  const res = {
    year: o.year,
    stage: o.stage,
    model,
    cost_usd: Math.round(((A.cost_usd || 0) + (B.cost_usd || 0)) * 1e4) / 1e4,
    lectures: [A.lecture, B.lecture],
    comparaison: comparer(A.lecture, B.lecture),
  };
  const D = lireDonnees();
  const cure = D.editions && D.editions[o.year] && D.editions[o.year].stages && D.editions[o.year].stages[o.stage];
  if (cure) res.confrontation = [confronter(A.lecture, cure.towns || []), confronter(B.lecture, cure.towns || [])];
  ecrire(res);
  const c = res.comparaison;
  console.log(`${o.year}/${o.stage} : ${A.lecture.points.length} et ${B.lecture.points.length} noms lus, ${c.accords} en accord, ${c.desaccords.length} désaccord(s), ${res.cost_usd} $.`);
  // Libellés en JSON : du texte venu du modèle ne s'imprime jamais brut.
  for (const x of c.desaccords) console.log(`  ${x.type} : ${JSON.stringify(x.label || '')} ${JSON.stringify(x.a ?? null)} / ${JSON.stringify(x.b ?? null)}`);
  if (res.confrontation) {
    res.confrontation.forEach((f, i) => console.log(`  lecture ${i ? 'B' : 'A'} contre la curation : ${f.trouves} trouvés, ${f.manques.length} manqués, ${f.enTrop.length} en trop, ${f.kmDiff.length} km et ${f.altDiff.length} altitudes différents`));
  }
  return res;
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`Erreur${err.code ? ` (${err.code})` : ''} : ${err.message}`);
    process.exit(err.code === 'USAGE' ? 2 : 1);
  });
}

module.exports = { main, sources, MAX_JETONS, verifierLecture, comparer, confronter, apparier, extraire, fold, parsePlafond, CONSIGNE };
