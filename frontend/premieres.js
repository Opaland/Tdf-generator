'use strict';
// Frise des « premières fois » (issue #776, story 44.2) : GET /api/premieres
// en local, data/premieres.json sur le site statique (pipeline/premieres.js).
// Chaque entrée affiche sa source ; les liens internes mènent à des pages
// qui existent (vérifié à la construction).

const EFPremieres = {
  dateFr: (d) => String(d || '').split('-').reverse().join('/'),

  entreeHtml(e) {
    const liens = (e.liens || []).map((l) => `<a href="${EF.href(l.href)}">${EF.esc(l.libelle)}</a>`).join(' · ');
    return `<li class="frise-entree" id="${EF.esc(e.id)}"><span class="frise-annee">${EF.esc(String(e.annee))}</span>`
      + `<div class="frise-corps"><h2 class="frise-titre">${EF.esc(e.titre)}</h2><p>${EF.esc(e.texte)}</p>`
      + `<p class="meta-line">${liens ? `${liens} · ` : ''}<a href="${EF.href(e.source)}">source</a> (lue le ${EF.esc(EFPremieres.dateFr(e.lu))})</p></div></li>`;
  },

  html(d) {
    return (d && d.entrees ? d.entrees : []).map(EFPremieres.entreeHtml).join('');
  },
};

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', async () => {
    const intro = document.getElementById('premieres-intro');
    try {
      const d = await EF.api('/api/premieres');
      document.getElementById('premieres-frise').innerHTML = EFPremieres.html(d);
      if (!d.entrees.length) throw Object.assign(new Error('frise vide'), { status: 404 });
      intro.textContent = `${d.entrees.length} premières, de ${d.entrees[0].annee} à ${d.entrees[d.entrees.length - 1].annee}. `
        + 'Chacune renvoie à la source lue qui l’affirme ; les textes sont les nôtres.';
    } catch (e) {
      intro.textContent = e.status === 404 ? 'Frise absente.' : `Erreur : ${e.message}`;
    }
    await EF.initChrome('premieres');
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = EFPremieres;
