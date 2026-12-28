'use strict';
// Notes d'édition publiables (issue #1041) : les notes de curation de
// historic_routes.json mêlent l'histoire de l'édition et des remarques de
// développement. Les phrases de développement ne sont pas publiées.
const JARGON = /fixture|hors[- ]ligne|simulateur|certifié|historic_routes|pipeline|npm |curé|curation|BRouter|géocod|issue #|#\d{2,}/i;

function notesPubliques(notes) {
  if (typeof notes !== 'string') return null;
  const gardees = notes.split(/(?<=[.!?])\s+/).filter((p) => !JARGON.test(p)).join(' ').trim();
  return gardees || null;
}

module.exports = { notesPubliques };
