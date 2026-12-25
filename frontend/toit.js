'use strict';
// Toit du Tour par édition (issue #771, story 44.5) : GET /api/toit en local,
// data/toit.json sur le site statique (pipeline/toitDuTour.js). Le relevé de
// Wikipédia est attribué (CC BY-SA) ; nos chiffres disent leur source.

const EFToit = {
  /** Lien relatif vers la fiche du col (site public servi sous un sous-chemin). */
  notreHtml(n) {
    if (!n) return '—';
    const nom = n.col_id ? `<a href="col.html?id=${encodeURIComponent(n.col_id)}">${EF.esc(n.col)}</a>` : EF.esc(n.col);
    const src = n.source === 'profil' ? 'altitude imprimée sur le profil' : 'altitude du référentiel des cols';
    return `${nom}, ${EF.esc(String(n.altitude_m))} m <span class="meta-line">(étape ${EF.esc(n.etape)}, ${src})</span>`;
  },

  wikiHtml(w) {
    return w ? `${EF.esc(w.col)}, ${EF.esc(String(w.altitude_m))} m <span class="meta-line">(étape ${EF.esc(w.etape)})</span>` : '—';
  },

  ligneHtml(a) {
    const cls = a.statut === 'accord' ? 'ok' : a.statut === 'non transcrite' ? '' : 'warn';
    const lien = a.statut === 'non transcrite' ? EF.esc(String(a.annee)) : `<a href="edition.html?annee=${a.annee}">${a.annee}</a>`;
    return `<tr${cls ? ` class="${cls}"` : ''}><td>${lien}</td><td>${EFToit.notreHtml(a.notre)}</td><td>${EFToit.wikiHtml(a.wikipedia)}</td><td>${EF.esc(a.statut)}</td></tr>`;
  },

  html(d) {
    return (d && d.annees ? d.annees : []).map(EFToit.ligneHtml).join('');
  },
};

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', async () => {
    const intro = document.getElementById('toit-intro');
    try {
      const d = await EF.api('/api/toit');
      document.querySelector('#toit-table tbody').innerHTML = EFToit.html(d);
      if (!d.annees || !d.annees.length) { intro.textContent = 'Aucune édition dans le relevé.'; return; }
      const c = d.compte || {};
      intro.textContent = `${d.annees.length} éditions de ${d.annees[0].annee} à ${d.annees[d.annees.length - 1].annee} : `
        + `${c.accord || 0} en accord avec Wikipédia, ${(c['col différent'] || 0) + (c['altitude différente'] || 0)} en désaccord `
        + `(col différent, ou plus de ${d.ecart_m} m d'écart), ${c['non transcrite'] || 0} pas encore transcrites`
        + (c['sans altitude'] ? `, ${c['sans altitude']} transcrites sans aucune altitude` : '')
        + (c['absent de Wikipédia'] ? `, ${c['absent de Wikipédia']} absentes de la liste de Wikipédia` : '') + '.';
      const s = d.source || {};
      const src = document.getElementById('toit-source');
      src.textContent = 'Colonne « Selon Wikipédia » : ';
      const a = document.createElement('a');
      if (/^https:\/\//.test(s.url || '')) a.href = s.url;
      a.textContent = 'List of highest points reached in the Tour de France';
      src.appendChild(a);
      src.append(` (Wikipédia en anglais, révision ${s.revision}, lue le ${String(s.lu || '').split('-').reverse().join('/')}), sous licence ${s.licence}.`);
    } catch (e) {
      intro.textContent = e.status === 404 ? 'Relevé absent.' : `Erreur : ${e.message}`;
    }
    await EF.initChrome('toit');
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = EFToit;
