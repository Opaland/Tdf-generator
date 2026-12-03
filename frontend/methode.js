'use strict';
// Méthode et glossaire (issue #702) : chaque terme de EF.GLOSSAIRE, source
// unique des définitions, avec une ancre (#ecart, #fiets…) visée par les
// boutons « ? » des autres pages.

const EFMethode = {
  html(glossaire) {
    return glossaire.map((g) =>
      `<div class="glossaire-terme" id="${EF.esc(g.id)}"><dt>${EF.esc(g.terme)}</dt><dd>${EF.esc(g.def)}</dd></div>`).join('');
  },
};

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', async () => {
    document.getElementById('glossaire').innerHTML = EFMethode.html(EF.GLOSSAIRE);
    // L'ancre visée existe maintenant : y aller (le navigateur l'a cherchée trop tôt).
    if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
    await EF.initChrome('methode');
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = EFMethode;
