'use strict';
// Notes d'une version pour la release GitHub : ses 3 points de
// frontend/release-notes.json. Usage : node scripts/notes-version.js 2.1.0
const notesDeVersion = (notes, version) => {
  const n = notes.find((x) => x.version === version);
  return n && Array.isArray(n.resume) && n.resume.length ? n.resume.map((p) => `- ${p}`).join('\n') + '\n' : null;
};

if (require.main === module) {
  const texte = notesDeVersion(require('../frontend/release-notes.json'), process.argv[2]);
  if (!texte) { console.error(`release-notes.json : rien pour ${process.argv[2]}`); process.exit(1); }
  process.stdout.write(texte);
}

module.exports = { notesDeVersion };
