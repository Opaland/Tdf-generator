'use strict';
// Méthode et glossaire (issue #702) : chaque terme de EF.GLOSSAIRE, source
// unique des définitions, avec une ancre (#ecart, #fiets…) visée par les
// boutons « ? » des autres pages.

const EFMethode = {
  html(glossaire) {
    return glossaire.map((g) =>
      `<div class="glossaire-terme" id="${EF.esc(g.id)}"><dt>${EF.esc(g.terme)}</dt><dd>${EF.esc(g.def)}</dd></div>`).join('');
  },
  /** Section « Télécharger » (issue #775), depuis le manifeste
   * data/donnees-ouvertes.json du site public. */
  telechargerHtml(man) {
    if (!man || !Array.isArray(man.fichiers) || !man.fichiers.length) return '<p>Aucun fichier publié.</p>';
    const lien = (f) => `<a href="data/${encodeURIComponent(f.nom)}" download>${EF.esc(f.nom)}</a>`;
    const detail = (f) => `<details><summary>Licence et réserves</summary><p>${EF.esc(f.licence)}</p><p>${EF.esc(f.risques)}</p></details>`;
    const csv = man.fichiers.filter((f) => /\.csv$/.test(f.nom));
    const geo = man.fichiers.filter((f) => /\.geojson$/.test(f.nom));
    let h = '<ul class="telecharger">';
    for (const f of csv) h += `<li>${lien(f)} — ${EF.esc(f.format)}, ${EF.esc(Number(f.lignes).toLocaleString('fr-FR'))} lignes${detail(f)}</li>`;
    if (geo.length) {
      h += `<li>Points de passage placés d’une édition, en GeoJSON (un fichier par année, aucune ligne tracée entre les points) : ${geo.map((f) => `<a href="data/${encodeURIComponent(f.nom)}" download>${EF.esc(f.nom.replace(/^edition-(\d{4})\.geojson$/, '$1'))}</a>`).join(', ')}${detail(geo[0])}</li>`;
    }
    h += '</ul>';
    h += `<p class="meta-line">Généré le ${EF.esc(man.genere_le)}. Détail des colonnes : <a href="data/SCHEMA.md">data/SCHEMA.md</a> ; licences : ${/^https:\/\/[^\s"<>]+$/.test(man.notice || '') ? `<a href="${EF.esc(man.notice)}">NOTICE.md</a>` : 'NOTICE.md du dépôt'}.</p>`;
    return h;
  },
};

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', async () => {
    document.getElementById('glossaire').innerHTML = EFMethode.html(EF.GLOSSAIRE);
    // L'ancre visée existe maintenant : y aller (le navigateur l'a cherchée
    // trop tôt). Ancre mal formée (lien tronqué) : ignorée, la page reste
    // entière (relecture adverse : URIError avant initChrome, sans menu).
    try {
      if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
    } catch { /* ancre illisible */ }
    const liste = document.getElementById('telecharger-liste');
    if (window.EF_STATIC) {
      try {
        liste.innerHTML = EFMethode.telechargerHtml(await EF.api('/api/donnees-ouvertes'));
      } catch {
        liste.textContent = 'Les fichiers n’ont pas pu être lus.';
      }
    } else {
      // Éditeur local : les fichiers ne sont construits que pour le site public.
      liste.innerHTML = 'Les fichiers sont publiés sur le <a href="https://opaland.github.io/Tdf-generator/methode.html#telecharger">site public</a>.';
    }
    await EF.initChrome('methode');
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = EFMethode;
