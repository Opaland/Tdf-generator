'use strict';
// Double commun du client Claude (harnais, issue #689) : tout test qui touche
// un appel à Claude l'injecte, jamais un vrai client (pipeline/claude.js le
// refuse sous node --test). Aucun réseau, aucun mock de global (règle 6).

/** Client qui rend les réponses données dans l'ordre et garde une copie des
 * paramètres de chaque appel. Une réponse peut être une Error (levée). */
function fauxClient(reponses) {
  const calls = [];
  return {
    calls,
    beta: {
      messages: {
        create: async (params) => {
          calls.push(JSON.parse(JSON.stringify(params)));
          const r = reponses[calls.length - 1];
          if (!r) throw new Error('appel inattendu au double Claude');
          if (r instanceof Error) throw r;
          return r;
        },
      },
    },
  };
}

/** Réponse du SDK : bloc de réflexion puis texte. */
const reponse = (text, extra = {}) => ({
  model: 'modele-de-test',
  stop_reason: 'end_turn',
  content: [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'text', text }],
  usage: { input_tokens: 1000, output_tokens: 200 },
  ...extra,
});

module.exports = { fauxClient, reponse };
