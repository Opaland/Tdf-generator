'use strict';
// « Interroger le Tour » (story 52.1) : une question en français, un agent qui
// lit les itinéraires transcrits avec les outils du serveur MCP, et une
// réponse qui n'est rendue que si ses nombres viennent de ces lectures. La
// boucle, le budget et la garde sont ceux de la passerelle (règle 17).

const { OUTILS } = require('./outilsTour');

const QUESTION_MIN = 3;
const QUESTION_MAX = 500;
/** Comptes que le modèle peut faire lui-même (« 3 passages »). */
const COMPTE_MAX = 20;

const SYSTEM = [
  'Tu réponds en français à une question sur les parcours du Tour de France, à partir des seuls résultats des outils.',
  'Appelle toujours un outil avant de répondre ; ne réponds jamais de mémoire.',
  'Chaque nombre écrit (année, km, altitude, étape) doit se trouver dans un résultat d’outil ou dans la question : ne calcule ni total ni moyenne.',
  'Seules certaines éditions sont transcrites : une absence ne prouve pas que le Tour n’est jamais passé, dis-le.',
  'Si les outils ne disent rien, dis-le. Réponds en quelques phrases ou une courte liste, sans titre ni tableau.',
].join('\n');

const questionValide = (q) => typeof q === 'string' && q.trim().length >= QUESTION_MIN && q.length <= QUESTION_MAX;

/** Nombres d'un texte, virgule ou point, milliers séparés d'une espace. */
function nombres(texte) {
  return (String(texte).replace(/(\d)[\u00a0\u202f ](?=\d{3}(?!\d))/g, '$1').match(/\d+(?:[.,]\d+)?/g) || [])
    .map((n) => n.replace(',', '.'));
}

/** Une année écrite dans la question (« 2000 m » est une altitude). */
const ANNEE = /\b(?:19|20)\d{2}\b(?!\s*(?:m|km|mètres)(?![a-z]))/g;
/** La liste des éditions transcrites accompagne chaque recherche : elle ne
 * prouve aucun passage, ses années ne comptent pas. */
const LISTE_EDITIONS = /"editions_transcrites":\[[\d,\s]*\]?/g;

/** Vérificateur d'une réponse : au moins un outil lu, et chaque nombre lu
 * (tel quel ou arrondi), repris de la question (hors années), ou petit compte
 * entier. Il contrôle la présence d'un nombre, pas ce à quoi la réponse
 * l'attache, ni les nombres écrits en lettres. */
function verificateur(question) {
  return (texte, resultats) => {
    if (!resultats.length) return { ok: false, ecarts: ['aucun outil consulté'] };
    const donnees = resultats.map((r) => (typeof r === 'string' ? r : JSON.stringify(r))).join(' ');
    const lus = nombres(donnees.replace(LISTE_EDITIONS, ''));
    const connus = new Set([...lus.map(Number), ...nombres(String(question).replace(ANNEE, '')).map(Number)]);
    const admis = (n) => {
      const v = Number(n);
      if (connus.has(v) || (Number.isInteger(v) && v <= COMPTE_MAX)) return true;
      const decimales = (n.split('.')[1] || '').length;
      return lus.some((l) => Number(Number(l).toFixed(decimales)) === v);
    };
    const absents = [...new Set(nombres(texte).filter((n) => !admis(n)))];
    return { ok: absents.length === 0, ecarts: absents.map((n) => `nombre absent des données lues : ${n}`) };
  };
}

/** Demande complète pour claude.agir(). */
function requeteDemander(question, { model, effort = 'medium' } = {}) {
  return {
    params: {
      ...(model ? { model } : {}),
      max_tokens: 4000,
      system: SYSTEM,
      output_config: { effort },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    },
    messages: [{ role: 'user', content: question }],
    outils: OUTILS,
    verifier: verificateur(question),
    relance: (ecarts) => `Réponse refusée : ${ecarts.join(' ; ')}. Réécris-la avec les seuls nombres lus dans les outils.`,
  };
}

module.exports = { requeteDemander, verificateur, questionValide, nombres, QUESTION_MAX, SYSTEM };
