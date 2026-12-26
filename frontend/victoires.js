'use strict';
// Victoires d'étape par pays et par décennie (issue #777, story 44.4) :
// GET /api/victoires-pays en local, data/victoires-pays.json sur le site
// statique (pipeline/victoiresPays.js). Nationalité lue dans Wikidata,
// jamais complétée ; une victoire ambiguë est listée, pas attribuée.

const EFVictoires = {
  BARRES: 12,
  CAUSES: {
    ambigue: 'nationalité ambiguë dans Wikidata (victoire listée plus haut, non attribuée)',
    'clm-equipes': "contre-la-montre par équipes gagné par une équipe de ce pays : compté à part ici, attribué par Wikipédia au pays de l'équipe, vraisemblablement",
    'ex-aequo': 'arrivée ex aequo : chaque vainqueur compte ici, un seul vraisemblablement chez Wikipédia',
  },
  /** « 2026-12-11 » → « 11/12/2026 ». */
  dateFr: (d) => String(d || '').split('-').reverse().join('/'),
  nb: (n) => Number(n).toLocaleString('fr-FR'),
  pluriel: (n, s, p) => `${EFVictoires.nb(n)} ${n > 1 ? p : s}`,
  lien: (qid, texte) => `<a href="https://www.wikidata.org/wiki/${EF.esc(qid)}">${EF.esc(texte)}</a>`,

  sourceHtml(v) {
    return `${EFVictoires.pluriel(v.total, "victoire d'étape", "victoires d'étape")} de ${EFVictoires.nb(v.pays.length)} pays ou États tels que Wikidata les nomme, `
      + 'États disparus compris (Union soviétique, Reich allemand…, non fusionnés avec leurs successeurs), '
      + `éditions masculines depuis 1903. Nationalité : celle que donne Wikidata (CC0), lue le ${EF.esc(EFVictoires.dateFr(v.lu))} `
      + '— « pays pour le sport », sinon nationalité, à la date de la victoire.';
  },

  /** Barres horizontales des premiers pays : valeur écrite à côté de chaque barre. */
  barresHtml(v) {
    const top = v.pays.slice(0, EFVictoires.BARRES);
    const max = top.length ? top[0].total : 1;
    return top.map((p) => `<li><span class="barre-nom">${EF.esc(p.nom)}</span>`
      + `<span class="barre-piste"><span class="barre" style="width:${Math.max(1, Math.round((p.total / max) * 100))}%"></span></span>`
      + `<span class="barre-val">${EFVictoires.nb(p.total)}</span></li>`).join('');
  },

  /** Tableau pays × décennie ; case teintée selon la part du maximum. */
  tableHtml(v) {
    const max = Math.max(1, ...v.pays.flatMap((p) => Object.values(p.decennies)));
    const cellule = (n) => (n
      ? `<td class="num" style="background:color-mix(in srgb, var(--jaune) ${Math.round(Math.sqrt(n / max) * 85)}%, var(--carte))">${EFVictoires.nb(n)}</td>`
      : '<td class="num vide">·</td>');
    const tete = `<thead><tr><th scope="col">Pays</th>${v.decennies.map((d) => `<th scope="col" class="num">${d}</th>`).join('')}<th scope="col" class="num">Total</th></tr></thead>`;
    const lignes = v.pays.map((p) => `<tr><th scope="row">${EFVictoires.lien(p.qid, p.nom)}</th>${v.decennies.map((d) => cellule(p.decennies[d] || 0)).join('')}<td class="num"><b>${EFVictoires.nb(p.total)}</b></td></tr>`).join('');
    const equipes = `<tr class="equipes"><th scope="row">Contre-la-montre par équipes</th>${v.decennies.map((d) => `<td class="num">${v.equipes.decennies[d] ? EFVictoires.nb(v.equipes.decennies[d]) : '·'}</td>`).join('')}<td class="num"><b>${EFVictoires.nb(v.equipes.total)}</b></td></tr>`;
    return `${tete}<tbody>${lignes}</tbody><tfoot>${equipes}</tfoot>`;
  },

  /** Victoires ambiguës et exclues, nommément. */
  aPartHtml(v) {
    const etape = (x) => `${x.annee}, ${EF.esc(x.etape)}`;
    const amb = v.ambigues.map((x) => `<li>${etape(x)} : ${EFVictoires.lien(x.coureur.qid, x.coureur.nom)} — ${x.pays.map((p) => EF.esc(p.nom)).join(' ou ')}</li>`).join('');
    const dechues = v.exclues.filter((x) => x.motif === 'dechue');
    const sans = v.exclues.filter((x) => x.motif === 'sans-vainqueur');
    return `<p class="meta-line">${EFVictoires.pluriel(v.ambigues.length, 'victoire', 'victoires')} à la nationalité ambiguë dans Wikidata (plusieurs pays à la même date) : `
      + 'non attribuées, jamais choisies au hasard.</p>'
      + (amb ? `<details><summary>Voir les ${EFVictoires.nb(v.ambigues.length)} victoires</summary><ul>${amb}</ul></details>` : '')
      + `<p class="meta-line">${EFVictoires.pluriel(dechues.length, 'victoire déchue', 'victoires déchues')} (déclassement inscrit dans Wikidata) `
      + `et ${EFVictoires.pluriel(sans.length, 'étape annulée ou neutralisée', 'étapes annulées ou neutralisées')} : non comptées.</p>`
      + (v.exclues.length ? `<details><summary>Voir la liste</summary><ul>${v.exclues.map((x) => `<li>${etape(x)} : ${x.motif === 'dechue'
        ? `${x.coureur ? EFVictoires.lien(x.coureur.qid, x.coureur.nom) : 'vainqueur'} déchu` : 'sans vainqueur'}</li>`).join('')}</ul></details>` : '');
  },

  /** Écarts avec le tableau de Wikipédia, année par année, cause écrite. */
  recoupementHtml(r) {
    if (!r) return '<p class="meta-line">Pas de recoupement disponible.</p>';
    const pays = r.pays.map((p) => {
      const lignes = p.annees.map((a) => `<tr><td>${a.annee}</td><td class="num">${EFVictoires.nb(a.wikipedia)}</td><td class="num">${EFVictoires.nb(a.wikidata)}</td>`
        + `<td>${a.cause ? EF.esc(EFVictoires.CAUSES[a.cause]) : '<b>écart non expliqué</b>'}</td></tr>`).join('');
      return `<details><summary>${EF.esc(p.nom)} : ${EFVictoires.nb(p.wikipedia)} chez Wikipédia, ${EFVictoires.nb(p.wikidata)} ici `
        + `(${EFVictoires.pluriel(p.annees.length, "année d'écart", "années d'écart")})</summary>`
        + (lignes ? `<div class="card scrollx" tabindex="0" role="region" aria-label="Écarts ${EF.esc(p.nom)} (tableau défilant)"><table class="stats aligne"><thead><tr><th scope="col">Année</th><th scope="col" class="num">Wikipédia</th><th scope="col" class="num">Ici</th><th scope="col">Cause vraisemblable</th></tr></thead><tbody>${lignes}</tbody></table></div>` : '')
        + '</details>';
    }).join('');
    return `<p class="meta-line">Tableau « Stage wins per country » de la <a href="${EF.href(r.source)}">Wikipédia anglaise</a> (CC BY-SA, révision lue le ${EF.esc(EFVictoires.dateFr(r.lu))}), `
      + 'comparé année par année pour quelques pays. La cause indiquée est déduite de nos seules données.</p>' + pays;
  },
};

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', async () => {
    const src = document.getElementById('victoires-source');
    try {
      const v = await EF.api('/api/victoires-pays');
      src.textContent = '';
      src.innerHTML = EFVictoires.sourceHtml(v);
      document.getElementById('victoires-barres').innerHTML = EFVictoires.barresHtml(v);
      document.getElementById('victoires-table').innerHTML = EFVictoires.tableHtml(v);
      document.getElementById('victoires-a-part').innerHTML = EFVictoires.aPartHtml(v);
      document.getElementById('victoires-recoupement').innerHTML = EFVictoires.recoupementHtml(v.recoupement);
      for (const id of ['victoires-podium', 'victoires-decennies', 'victoires-ecarts']) document.getElementById(id).hidden = false;
    } catch (e) {
      src.textContent = e.status === 404 ? 'Données des victoires absentes.' : `Erreur : ${e.message}`;
    }
    await EF.initChrome('victoires');
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = EFVictoires;
