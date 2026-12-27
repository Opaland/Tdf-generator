'use strict';
// Méthode et glossaire (issue #702) : chaque terme de EF.GLOSSAIRE, source
// unique des définitions, avec une ancre (#ecart, #fiets…) visée par les
// boutons « ? » des autres pages.

const EFMethode = {
  html(glossaire) {
    return glossaire.map((g) =>
      `<div class="glossaire-terme" id="${EF.esc(g.id)}"><dt>${EF.esc(g.terme)}</dt><dd>${EF.esc(g.def)}</dd></div>`).join('');
  },

  /** Taille lisible d'un fichier. */
  taille(octets) {
    return octets >= 1e6 ? `${(octets / 1e6).toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(octets / 1000))} ko`;
  },

  dateFr(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
  },

  /** Liste « Télécharger » (issue #775) ; `base` : dossier des fichiers
   * (API locale ou data/ du site statique). Une liste, pas un tableau : cinq
   * colonnes débordaient de 176 px à 375 px. */
  telechargerHtml(fichiers, base) {
    return fichiers.map((f) =>
      `<li><a href="${EF.esc(base + encodeURIComponent(f.nom))}" download>${EF.esc(f.nom)}</a> `
      + `<span class="meta-line">${EF.esc(EFMethode.taille(f.octets))}, ${EF.esc(Number(f.lignes).toLocaleString('fr-FR'))} ${/\.geojson$/.test(f.nom) ? 'points' : 'lignes'}</span>`
      + `<br>${EF.esc(f.titre)}.${f.note ? ` ${EF.esc(f.note)}` : ''}`
      + `<br><span class="meta-line">Licence : ${EF.esc(f.licence)}. Source : ${EF.esc(f.source)}${EFMethode.dateFr(f.date) ? `, lue le ${EF.esc(EFMethode.dateFr(f.date))}` : ''}.${EFMethode.liensHtml(f.liens)}</span></li>`).join('');
  },

  /** Textes des licences et pages des sources (issue #965) : liens https
   * seulement, texte échappé ; '' sans lien valable. */
  liensHtml(liens) {
    const ok = (Array.isArray(liens) ? liens : []).filter((l) => l && typeof l.texte === 'string' && typeof l.url === 'string' && /^https:\/\/[a-z0-9.-]+\//.test(l.url));
    return ok.length ? ` Textes des licences et sources : ${ok.map((l) => `<a href="${EF.esc(l.url)}" rel="noopener">${EF.esc(l.texte)}</a>`).join(', ')}.` : '';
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
    await EF.initChrome('methode');
    // Données ouvertes : section montrée seulement si le manifeste répond.
    try {
      const m = await EF.api('/api/telecharger');
      document.getElementById('telecharger-liste').innerHTML = EFMethode.telechargerHtml(m.fichiers, window.EF_STATIC ? 'data/' : '/api/telecharger/');
      document.getElementById('telecharger-exclus').textContent = m.exclus;
      document.getElementById('telecharger').hidden = false;
      if (location.hash === '#telecharger') document.getElementById('telecharger').scrollIntoView();
    } catch { /* la méthode reste lisible sans les téléchargements */ }
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = EFMethode;
