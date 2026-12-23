'use strict';
// Carte des départements (issue #769, story 44.9) : GET /api/departements en
// local, data/departements.json sur le site statique
// (pipeline/departementsTour.js). Deux couches jamais additionnées ; une
// édition non détaillée n'est jamais comptée comme une absence.

const EFDepartements = {
  /** Nombre de crans de la teinte, hors « aucune ». */
  CRANS: 5,
  esc: (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`),
  pluriel: (n, s, p) => `${Number(n).toLocaleString('fr-FR')} ${n > 1 ? p : s}`,

  /** Années d'une couche dans la période. */
  compte(d, couche, de, a) {
    return d[couche].filter((x) => x >= de && x <= a).length;
  },

  /** Lignes { code, nom, chemin, n }, triées par nombre puis par nom. */
  lignes(v, couche, de, a) {
    return v.departements.map((d) => ({ code: d.code, nom: d.nom, chemin: d.chemin, n: EFDepartements.compte(d, couche, de, a) }))
      .sort((x, y) => y.n - x.n || x.nom.localeCompare(y.nom, 'fr'));
  },

  cran(n, max) {
    return n && max ? Math.ceil((n / max) * EFDepartements.CRANS) : 0;
  },

  /** Le dénominateur, toujours écrit. */
  couverture(v, couche, de, a) {
    const disputees = v.editions.filter((x) => x >= de && x <= a).length;
    if (couche === 'villes') return `${EFDepartements.pluriel(disputees, 'édition disputée', 'éditions disputées')} de ${de} à ${a}.`;
    const det = v.detaillees.filter((x) => x >= de && x <= a).length;
    const part = (v.partielles || []).filter((x) => x >= de && x <= a).length;
    return `${EFDepartements.pluriel(det, 'édition détaillée', 'éditions détaillées')} sur ${EFDepartements.pluriel(disputees, 'disputée', 'disputées')} de ${de} à ${a}`
      + `${part ? `, dont ${part} en partie seulement` : ''}. Seuls les lieux imprimés sur les profils et situés sur la carte comptent : `
      + 'un département sans passage relevé a pu être traversé entre deux de ces lieux, ou par une étape non transcrite.';
  },

  svg(v, lignes, couche) {
    const max = lignes.length ? lignes[0].n : 0;
    const quoi = couche === 'villes' ? 'comme ville-étape' : 'traversé';
    const formes = lignes.filter((l) => l.chemin).map((l) => `<path class="cran-${EFDepartements.cran(l.n, max)}" d="${l.chemin}" fill-rule="evenodd">`
      + `<title>${EFDepartements.esc(l.nom)} (${l.code}) : ${EFDepartements.pluriel(l.n, 'édition', 'éditions')} ${quoi}</title></path>`).join('');
    return `<svg viewBox="0 0 ${v.dessin.largeur} ${v.dessin.hauteur}" role="img" aria-label="Carte de la métropole : nombre d’éditions par département ; le tableau ci-dessous donne les mêmes chiffres.">${formes}</svg>`;
  },

  legende(lignes) {
    const max = lignes.length ? lignes[0].n : 0;
    if (!max) return 'Aucun département compté sur cette période.';
    const crans = [`<span class="dep-cle cran-0"></span> aucune`];
    let bas = 1;
    for (let c = 1; c <= EFDepartements.CRANS; c++) {
      const haut = Math.floor((c * max) / EFDepartements.CRANS);
      if (haut < bas) continue;
      crans.push(`<span class="dep-cle cran-${c}"></span> ${bas === haut ? bas : `${bas} à ${haut}`}`);
      bas = haut + 1;
    }
    return `Éditions : ${crans.join(' · ')}`;
  },

  table(lignes, couche) {
    const titre = couche === 'villes' ? 'Éditions avec un départ ou une arrivée' : 'Éditions détaillées qui le traversent';
    return `<thead><tr><th scope="col">Département</th><th scope="col" class="num">Code</th><th scope="col" class="num">${titre}</th></tr></thead>`
      + `<tbody>${lignes.map((l) => `<tr><th scope="row">${EFDepartements.esc(l.nom)}</th><td class="num">${l.code}</td><td class="num">${l.n || '·'}</td></tr>`).join('')}</tbody>`;
  },

  sourceHtml(v) {
    const s = v.source;
    return `Contours : <a href="${EFDepartements.esc(s.url)}">${EFDepartements.esc(s.titre)}</a>, ${EFDepartements.esc(s.licence)}, simplifiés (un lieu de côte, de pont ou de col frontière à moins de 300 m hors des contours est compté au département voisin). `
      + `Villes-étapes : Wikipédia (CC BY-SA) ; ${EFDepartements.pluriel(v.lieux_douteux || 0, 'lieu au point incertain', 'lieux au point incertain')} et ${EFDepartements.pluriel(v.villes_sans_position, 'ville sans position', 'villes sans position')} ne sont pas comptés. ` + 'Traversées : itinéraires transcrits des profils. Le Tour Femmes n’est pas compté.';
  },
};

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', async () => {
    const intro = document.getElementById('dep-intro');
    try {
      const v = await EF.api('/api/departements');
      const form = document.getElementById('dep-form');
      const de = document.getElementById('dep-de');
      const a = document.getElementById('dep-a');
      const options = v.editions.map((x) => `<option value="${x}">${x}</option>`).join('');
      de.innerHTML = options;
      a.innerHTML = options;
      de.value = v.editions[0];
      a.value = v.editions[v.editions.length - 1];
      const dessiner = () => {
        const couche = form.elements.couche.value;
        // Bornes inversées : lues dans l'ordre.
        const [x, y] = [Number(de.value), Number(a.value)].sort((p, q) => p - q);
        const lignes = EFDepartements.lignes(v, couche, x, y);
        document.getElementById('dep-couverture').textContent = EFDepartements.couverture(v, couche, x, y);
        document.getElementById('dep-carte').innerHTML = EFDepartements.svg(v, lignes, couche);
        document.getElementById('dep-legende').innerHTML = EFDepartements.legende(lignes);
        document.getElementById('dep-table').innerHTML = EFDepartements.table(lignes, couche);
      };
      form.addEventListener('change', dessiner);
      form.addEventListener('submit', (e) => e.preventDefault());
      intro.textContent = 'Le nombre d’éditions où chaque département a accueilli le Tour, ou l’a vu passer. Les deux comptes ne s’additionnent pas.';
      document.getElementById('dep-source').innerHTML = EFDepartements.sourceHtml(v);
      form.hidden = false;
      dessiner();
    } catch (e) {
      intro.textContent = e.status === 404 ? 'Données des départements absentes.' : `Erreur : ${e.message}`;
    }
    await EF.initChrome('departements');
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = EFDepartements;
