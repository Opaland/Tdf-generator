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
  couverture(v, quoi, de, a) {
    const couche = quoi === 'lieux' ? 'traverse' : quoi;
    const disputees = v.editions.filter((x) => x >= de && x <= a).length;
    if (couche === 'villes') return `${EFDepartements.pluriel(disputees, 'édition disputée', 'éditions disputées')} de ${de} à ${a}.`;
    const det = v.detaillees.filter((x) => x >= de && x <= a).length;
    const part = (v.partielles || []).filter((x) => x >= de && x <= a).length;
    return `${EFDepartements.pluriel(det, 'édition détaillée', 'éditions détaillées')} sur ${EFDepartements.pluriel(disputees, 'disputée', 'disputées')} de ${de} à ${a}`
      + `${part ? `, dont ${part} en partie seulement` : ''}. Seuls les lieux relevés sur les profils (en 1947, 1948, 1949 et 1950 : dans un itinéraire publié par un site tiers) et situés sur la carte comptent : `
      + (quoi === 'lieux'
        ? 'une zone sans point a pu être traversée entre deux de ces lieux, ou par une étape non transcrite.'
        : 'un département sans passage relevé a pu être traversé entre deux de ces lieux, ou par une étape non transcrite.');
  },

  svg(v, lignes, couche) {
    const max = lignes.length ? lignes[0].n : 0;
    const quoi = couche === 'villes' ? 'comme ville-étape' : 'traversé';
    const formes = lignes.filter((l) => l.chemin).map((l) => `<path class="cran-${EFDepartements.cran(l.n, max)}" d="${l.chemin}" fill-rule="evenodd">`
      + `<title>${EFDepartements.esc(l.nom)} (${l.code}) : ${EFDepartements.pluriel(l.n, 'édition', 'éditions')} ${quoi}</title></path>`).join('');
    return `<svg viewBox="0 0 ${v.dessin.largeur} ${v.dessin.hauteur}" role="img" aria-label="Carte de la métropole : nombre d’éditions par département ; le tableau ci-dessous donne les mêmes chiffres.">${formes}</svg>`;
  },

  /** Crans des points, non linéaires : la plupart des cases comptent peu. */
  SEUILS: [1, 2, 4, 10, 25],

  cranPoint(n) {
    return EFDepartements.SEUILS.filter((s) => n >= s).length;
  },

  /** Ce que comptent les couches tirées des profils (issue #1109). */
  LEGENDE_PROFILS: 'Éditions dont un profil imprime un lieu ici',

  legendeLieux(cases) {
    if (!cases.length) return 'Aucun lieu de passage relevé sur cette période.';
    const max = cases[0].n;
    const s = EFDepartements.SEUILS;
    const crans = s.map((bas, i) => {
      if (bas > max) return '';
      const haut = i + 1 < s.length ? s[i + 1] - 1 : null;
      const texte = haut === null ? `${bas} et plus` : bas === haut ? `${bas}` : `${bas} à ${haut}`;
      return `<span class="dep-cle pt-${i + 1}"></span> ${texte}`;
    }).filter(Boolean);
    return `${EFDepartements.LEGENDE_PROFILS} : ${crans.join(' · ')} · blanc : aucun lieu relevé`;
  },

  /** Cases comptées sur la période, les plus visitées d'abord. */
  casesComptees(l, de, a) {
    return l.cases.map(([x, y, nom, annees]) => {
      const periode = annees.filter((v) => v >= de && v <= a);
      return { x, y, nom, annees: periode, n: periode.length };
    })
      .filter((c) => c.n).sort((p, q) => q.n - p.n || p.nom.localeCompare(q.nom, 'fr'));
  },

  /** Fond des départements et un point par case : aucune ligne entre eux. */
  svgLieux(v, l, cases) {
    const fond = v.departements.filter((d) => d.chemin).map((d) => `<path class="cran-0" d="${d.chemin}" fill-rule="evenodd"/>`).join('');
    // Les plus visités dessinés en dernier, donc par-dessus.
    const points = [...cases].reverse().map((c) => `<circle class="pt-${EFDepartements.cranPoint(c.n)}" cx="${c.x}" cy="${c.y}" r="${l.dessin.case * 0.7}">`
      + `<title>Vers ${EFDepartements.esc(c.nom)} : ${EFDepartements.pluriel(c.n, 'édition', 'éditions')}</title></circle>`).join('');
    return `<svg viewBox="0 0 ${v.dessin.largeur} ${v.dessin.hauteur}" role="img" aria-label="Carte de la métropole : un point par lieu de passage, plus foncé quand plus d’éditions y sont venues ; le tableau ci-dessous liste les lieux les plus visités.">${fond}${points}</svg>`;
  },

  /** Une ville à cheval sur la grille : cases voisines de même nom réunies. */
  regroupees(cases, l) {
    const lieux = [];
    for (const c of cases) {
      const voisin = lieux.find((p) => p.nom === c.nom && p.points.some((q) => Math.abs(q[0] - c.x) <= l.dessin.case && Math.abs(q[1] - c.y) <= l.dessin.case));
      if (voisin) {
        voisin.points.push([c.x, c.y]);
        for (const a of c.annees) voisin.annees.add(a);
      } else lieux.push({ nom: c.nom, points: [[c.x, c.y]], annees: new Set(c.annees) });
    }
    return lieux.map((p) => ({ nom: p.nom, n: p.annees.size })).sort((p, q) => q.n - p.n || p.nom.localeCompare(q.nom, 'fr'));
  },

  /** Équivalent texte de la carte des points : les 50 lieux les plus visités,
   * avec ce qui n'est pas montré. */
  tableLieux(cases, l) {
    const lieux = EFDepartements.regroupees(cases, l);
    const montres = lieux.slice(0, 50);
    const dernier = montres.length ? montres[montres.length - 1].n : 0;
    const exAequo = lieux.slice(50).filter((p) => p.n === dernier).length;
    const titre = lieux.length > 50
      ? `Les 50 lieux les plus visités, sur ${lieux.length.toLocaleString('fr-FR')}${exAequo ? ` (${exAequo.toLocaleString('fr-FR')} ex aequo avec le dernier non montrés)` : ''}`
      : 'Lieux de passage';
    return `<caption>${titre}</caption><thead><tr><th scope="col">Lieu (et ses environs)</th><th scope="col" class="num">Éditions détaillées</th></tr></thead>`
      + `<tbody>${montres.map((p) => `<tr><th scope="row">${EFDepartements.esc(p.nom)}</th><td class="num">${p.n}</td></tr>`).join('')}</tbody>`;
  },

  legende(lignes, couche) {
    const max = lignes.length ? lignes[0].n : 0;
    if (!max) return 'Aucun département compté sur cette période.';
    const crans = [`<span class="dep-cle cran-0"></span> ${couche === 'traverse' ? 'aucun lieu relevé' : 'aucune'}`];
    let bas = 1;
    for (let c = 1; c <= EFDepartements.CRANS; c++) {
      const haut = Math.floor((c * max) / EFDepartements.CRANS);
      if (haut < bas) continue;
      crans.push(`<span class="dep-cle cran-${c}"></span> ${bas === haut ? bas : `${bas} à ${haut}`}`);
      bas = haut + 1;
    }
    return `${couche === 'traverse' ? EFDepartements.LEGENDE_PROFILS : 'Éditions'} : ${crans.join(' · ')}`;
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
      let lieux = null;
      let appel = 0;
      const poser = (carte, legende, table) => {
        document.getElementById('dep-carte').innerHTML = carte;
        document.getElementById('dep-legende').innerHTML = legende;
        document.getElementById('dep-table').innerHTML = table;
      };
      const dessiner = async () => {
        // Seul le dernier choix s'affiche, quel que soit l'ordre des réponses.
        const moi = ++appel;
        const couche = form.elements.couche.value;
        // Bornes inversées : lues dans l'ordre.
        const [x, y] = [Number(de.value), Number(a.value)].sort((p, q) => p - q);
        const couverture = document.getElementById('dep-couverture');
        document.querySelector('.dep-tableau').setAttribute('aria-label',
          couche === 'lieux' ? 'Lieux de passage les plus visités (tableau défilant)' : 'Éditions par département (tableau défilant)');
        if (couche !== 'lieux') {
          const lignes = EFDepartements.lignes(v, couche, x, y);
          couverture.textContent = EFDepartements.couverture(v, couche, x, y);
          poser(EFDepartements.svg(v, lignes, couche), EFDepartements.legende(lignes, couche), EFDepartements.table(lignes, couche));
          return;
        }
        if (!lieux) {
          couverture.textContent = 'Chargement des lieux de passage…';
          poser('', '', '');
          try {
            lieux = await EF.api('/api/departements/lieux');
          } catch (e) {
            if (moi === appel) couverture.textContent = `Lieux de passage indisponibles : ${e.message}`;
            return;
          }
          if (moi !== appel) return;
        }
        couverture.textContent = EFDepartements.couverture(v, couche, x, y);
        const cases = EFDepartements.casesComptees(lieux, x, y);
        poser(EFDepartements.svgLieux(v, lieux, cases), EFDepartements.legendeLieux(cases), EFDepartements.tableLieux(cases, lieux));
      };
      form.addEventListener('change', dessiner);
      form.addEventListener('submit', (e) => e.preventDefault());
      intro.textContent = 'Le nombre d’éditions où chaque département a accueilli le Tour ou l’a vu passer, et les lieux où il est passé. Les comptes ne s’additionnent pas.';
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
