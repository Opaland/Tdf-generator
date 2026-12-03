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

/** Client de l'API Message Batches (#674) : `tours[i]` donne, pour le lot
 * i, la réponse de chaque custom_id — une réponse du SDK (succeeded) ou
 * { type: 'errored' | 'expired' | 'canceled' }. Un lot est « in_progress »
 * au premier suivi, puis « ended ». Garde les lots créés et les annulations. */
function fauxClientLot(tours) {
  const lots = [];
  const annules = [];
  const suivis = {};
  return {
    lots,
    annules,
    messages: {
      batches: {
        create: async ({ requests }) => {
          lots.push(JSON.parse(JSON.stringify(requests)));
          if (!tours[lots.length - 1]) throw new Error('lot inattendu au double Claude');
          return { id: `lot_${lots.length}`, processing_status: 'in_progress' };
        },
        retrieve: async (id) => {
          suivis[id] = (suivis[id] || 0) + 1;
          return { id, processing_status: suivis[id] > 1 ? 'ended' : 'in_progress' };
        },
        cancel: async (id) => { annules.push(id); return { id, processing_status: 'canceling' }; },
        results: async (id) => {
          const n = Number(id.slice(4)) - 1;
          const tour = tours[n];
          const out = lots[n].filter((r) => r.custom_id in tour).map((r) => {
            const v = tour[r.custom_id];
            return v.type && !v.content ? { custom_id: r.custom_id, result: { type: v.type } } : { custom_id: r.custom_id, result: { type: 'succeeded', message: v } };
          });
          return (async function* lire() { yield* out; })();
        },
      },
    },
  };
}

module.exports = { fauxClient, fauxClientLot, reponse };
