'use strict';
// Recherche unique du site (story 44.13, issue #778) : éditions, étapes,
// villes-étapes, cols et lieux traversés, dans un seul champ. Chargé à la
// demande par EF.ouvrirRecherche (frontend/common.js) avec son index
// (GET /api/recherche en local, data/recherche.json sur le site statique,
// pipeline/recherche.js) : rien de plus au premier écran.

const EFRecherche = {
  /** Résultats montrés par groupe ; le reste est compté. */
  MAX: 6,

  /** Texte comparable : sans accents, casse ni ponctuation ; « St » se lit
   * « Saint », « Ste » « Sainte ». */
  norme(s) {
    return (typeof EF !== 'undefined' && EF.plier ? EF : require('./common.js')).plier(s)
      .split(' ').map((m) => (m === 'st' ? 'saint' : m === 'ste' ? 'sainte' : m)).join(' ');
  },

  /** Formes cherchées d'un texte plié, élisions collées comprises (#1048). */
  formes(n) {
    return (typeof EF !== 'undefined' ? EF : require('./common.js')).elisions(n);
  },

  /** Entrées cherchables, une fois par index : { groupe, n (texte normé),
   * label, detail, href, poids }. */
  entrees(index) {
    const N = EFRecherche.norme;
    const pl = (n, s, p) => `${n} ${n > 1 ? p : s}`;
    const out = [];
    for (const y of index.editions || []) {
      out.push({ groupe: 'editions', n: N(`${y} tour de france edition`), label: `Tour de France ${y}`, detail: 'parcours transcrit', href: `/edition.html?annee=${y}`, poids: y });
    }
    // Après toutes les éditions transcrites, quand rien d'autre ne les
    // départage : « tour de france » perdait sinon la moitié de ses places.
    for (const y of index.femmes || []) {
      out.push({ groupe: 'editions', n: N(`${y} tour de france femmes edition`), label: `Tour de France Femmes ${y}`, detail: 'podium et étapes', href: `/femmes.html?annee=${y}`, poids: y - 10000 });
    }
    // `ordre` : rang dans l'index, qui suit la course — les étapes d'une
    // même année se lisent dans l'ordre, pas par nom (issue #966).
    for (const [i, [cle, nom]] of (index.etapes || []).entries()) {
      const [y, e] = String(cle).split('/');
      out.push({ groupe: 'etapes', n: N(`${y} ${String(e) === '0' ? 'prologue ' : ''}etape ${e} ${nom}`), label: nom, detail: `${y}, ${String(e) === '0' ? 'prologue' : `étape ${e}`}`, href: `/edition.html?annee=${encodeURIComponent(y)}&etape=${encodeURIComponent(e)}`, poids: Number(y) || 0, ordre: i });
    }
    // `autres` : texte cherché en plus du nom (anciens noms, graphies).
    for (const [id, nom, dep, accueils, noms] of index.villes || []) {
      // Aucune venue du Tour masculin : la ville n'a reçu que le Tour Femmes.
      out.push({ groupe: 'villes', n: N(nom), autres: (noms || []).map(N), label: dep ? `${nom} (${dep})` : nom, detail: accueils > 0 ? pl(accueils, 'accueil', 'accueils') : 'au Tour Femmes seulement', href: `/villes.html?id=${encodeURIComponent(id)}`, poids: accueils });
    }
    for (const [id, nom, type, passages, noms, etapes, arrivees] of index.cols || []) {
      const fin = arrivees ? pl(arrivees, "arrivée d'étape", "arrivées d'étape") : '';
      // Comme la fiche du col (#1160) : « passages » sans les arrivées,
      // comptées à part ; `passages` de l'index réunit les deux (tri).
      const autres = passages - (arrivees || 0);
      const compte = [autres || !fin ? pl(autres, 'passage', 'passages') : '', fin].filter(Boolean).join(' et ');
      out.push({ groupe: 'cols', n: N(nom), autres: (noms || []).map(N), label: nom, detail: `${type || 'col'}, ${compte}`, href: `/col.html?id=${encodeURIComponent(id)}`, poids: passages, etapes: etapes ? String(etapes).split(' ') : [] });
    }
    for (const [id, nom, victoires, tours, noms] of index.coureurs || []) {
      const detail = [victoires ? pl(victoires, "victoire d'étape", "victoires d'étape") : "au palmarès, sans victoire d'étape", tours ? pl(tours, 'Tour gagné', 'Tours gagnés') : ''].filter(Boolean).join(', ');
      out.push({ groupe: 'coureurs', n: N(nom), autres: (noms || []).map(N), label: nom, detail, href: `/coureurs.html?id=${encodeURIComponent(id)}`, poids: victoires + 10 * tours });
    }
    for (const [id, nom, victoires, tours, noms] of index.coureuses || []) {
      const detail = ['Tour Femmes', victoires ? pl(victoires, "victoire d'étape", "victoires d'étape") : 'au palmarès', tours ? pl(tours, 'Tour gagné', 'Tours gagnés') : ''].filter(Boolean).join(', ');
      out.push({ groupe: 'coureurs', n: N(nom), autres: (noms || []).map(N), label: nom, detail, href: `/femmes.html?coureuse=${encodeURIComponent(id)}`, poids: victoires + 10 * tours });
    }
    for (const [nom, passages] of index.lieux || []) {
      out.push({ groupe: 'lieux', n: N(nom), label: nom, detail: pl(passages, 'passage', 'passages'), href: `/passages.html?q=${encodeURIComponent(nom)}`, poids: passages });
    }
    return out;
  },

  GROUPES: [
    ['editions', 'Éditions'], ['cols', 'Cols et côtes'], ['villes', 'Villes-étapes'],
    ['coureurs', 'Coureurs et coureuses'], ['etapes', 'Étapes'], ['lieux', 'Lieux traversés'],
  ],

  /**
   * Résultats groupés par type, le groupe du meilleur résultat d'abord.
   * Chaque mot tapé doit commencer un mot du
   * nom. Dans un groupe : le nom exact, puis celui qui commence par la
   * saisie, puis les autres ; à égalité, le plus de passages d'abord.
   * Moins de deux caractères : rien. Une année tapée avec un nom de col
   * (« Galibier 1952 ») mène aux étapes de l'année qui l'ont
   * passé ; sans étape trouvée, aux fiches de ce nom, toutes années.
   * L'article initial est facultatif : un groupe sans résultat est relu sans
   * lui (« L'Alpe d'Huez » : la ville est « Alpe d'Huez », issue #1110).
   */
  chercher(entrees, saisie, max = EFRecherche.MAX) {
    const q = EFRecherche.norme(saisie);
    if (q.length < 2) return [];
    const exact = (e, x) => [e.n, ...(e.autres || [])].some((n) => EFRecherche.formes(n).includes(x));
    // Saisie qui a rempli chaque groupe : avec ou sans son article.
    const saisies = new Map();
    const rang = (e) => { const s = saisies.get(e.groupe); return exact(e, s) ? 0 : EFRecherche.formes(e.n).some((n) => n.startsWith(s)) ? 1 : 2; };
    const porte = (n, cherches) => EFRecherche.formes(n).some((f) => { const t = ` ${f} `; return cherches.every((m) => t.includes(m)); });
    const par = new Map();
    const garder = (e) => {
      if (!par.has(e.groupe)) par.set(e.groupe, []);
      par.get(e.groupe).push(e);
    };
    const annees = q.split(' ').filter((m) => /^(19|20)\d\d$/.test(m));
    const sansAn = (s) => s.split(' ').filter((m) => m !== annees[0]).join(' ');
    const nom = sansAn(q);
    /** Range les entrées qui portent la saisie `s` ; `fin` : ' ' pour des
     * mots entiers, '' pour des débuts de mots. */
    const relever = (s, fin, lesquelles) => {
      const decoupe = (x) => x.split(' ').map((m) => ` ${m}${fin}`);
      const mots = decoupe(s);
      const sNom = sansAn(s);
      const motsNom = decoupe(sNom);
      const contient = (n) => porte(n, mots);
      const contientNom = (n) => porte(n, motsNom);
      for (const e of lesquelles) {
        if (!saisies.has(e.groupe)) saisies.set(e.groupe, s);
        if (contient(e.n) || (e.autres || []).some(contient)) { garder(e); continue; }
        if (annees.length !== 1 || sNom.length < 2 || !(e.etapes || []).length) continue;
        if (!contientNom(e.n) && !(e.autres || []).some(contientNom)) continue;
        for (const cle of e.etapes) {
          const [y, etape] = cle.split('/');
          if (y === annees[0]) garder({ ...e, detail: `${y}, ${String(etape) === '0' ? 'prologue' : `étape ${etape}`}`, href: `/edition.html?annee=${encodeURIComponent(y)}&etape=${encodeURIComponent(etape)}` });
        }
      }
    };
    relever(q, '', entrees);
    const court = q.replace(/^(l|le|la|les) /, '');
    if (court !== q && court.length >= 2) {
      // Un seul mot restant, déjà trouvé ailleurs avec son article : mot
      // entier, « Le Mans » n'appelle pas le col de Manse.
      const fin = par.size && !sansAn(court).includes(' ') ? ' ' : '';
      const vides = entrees.filter((e) => !par.has(e.groupe));
      for (const e of vides) saisies.delete(e.groupe);
      relever(court, fin, vides);
    }
    // « Briançon 1952 » : l'index ne date que les cols et les étapes. Sans
    // résultat daté qui porte exactement ce nom, on ajoute les fiches du
    // nom, dites « toutes années » : « Gap 1998 » ne rend pas le seul col
    // de Wicklow Gap (relecture adverse).
    let sansAnnee = [];
    if (annees.length === 1 && nom.length >= 2) {
      const dates = [...par.values()].flat();
      if (!dates.some((e) => exact(e, nom))) {
        const fiches = entrees.filter((e) => !['editions', 'etapes'].includes(e.groupe) && !par.has(e.groupe)
          && (!dates.length || exact(e, nom) || (e.groupe === 'coureurs' && EFRecherche.formes(e.n).some((n) => ` ${n} `.includes(` ${nom} `)))));
        sansAnnee = EFRecherche.chercher(fiches, nom, max)
          .map((g) => ({ ...g, items: g.items.map((e) => ({ ...e, detail: `${e.detail}, toutes années` })) }));
      }
    }
    const out = [];
    for (const [groupe, titre] of EFRecherche.GROUPES) {
      const l = par.get(groupe);
      if (!l) continue;
      l.sort((a, b) => rang(a) - rang(b) || b.poids - a.poids || (a.ordre ?? 0) - (b.ordre ?? 0) || a.label.localeCompare(b.label, 'fr'));
      out.push({ groupe, titre, total: l.length, items: l.slice(0, max), rang: rang(l[0]) });
    }
    // Le groupe qui porte le nom exact passe devant (« Pau » : la ville ;
    // « Galibier » : le col, avant la ville-étape du même nom).
    out.sort((a, b) => a.rang - b.rang);
    return [...out, ...sansAnnee];
  },

  /** Vrai pour une année sans Tour (mêmes années que EFEdition.sansTour et
   * NO_TOUR, pipeline/editionPages.js — un test compare). */
  sansTour(annee) {
    const y = Number(annee);
    return y < 1903 || (y >= 1915 && y <= 1918) || (y >= 1940 && y <= 1946);
  },

  /** Liste des résultats ; `esc` échappe le texte venu des données. */
  resultatsHtml(groupes, saisie, esc) {
    if (!groupes.length) {
      return EFRecherche.norme(saisie).length < 2
        ? '<p class="meta-line">Une édition, une étape, une ville, un col, un coureur, un village : deux lettres au moins.</p>'
        : `<p class="meta-line">Rien pour « ${esc(String(saisie).trim())} ».${/^\s*(19|20)\d{2}\s*$/.test(saisie)
          ? EFRecherche.sansTour(saisie) ? ` Il n’y a pas eu de Tour de France en ${esc(String(saisie).trim())}.` : ' Cette année n’est pas transcrite ville par ville : voir les <a href="/archives.html">Archives depuis 1903</a>.' : ''}</p>`;
    }
    return groupes.map((g) => {
      const reste = g.total - g.items.length;
      return `<section><h3>${esc(g.titre)} <span class="meta-line">${g.total}</span></h3><ul>`
        + g.items.map((e) => `<li><a href="${esc(e.href)}">${esc(e.label)}</a> <span class="meta-line">${esc(e.detail)}</span></li>`).join('')
        + `</ul>${reste > 0 ? `<p class="meta-line">et ${reste} ${reste > 1 ? 'autres' : 'autre'} : précisez la recherche.</p>` : ''}</section>`;
    }).join('');
  },

  /** Phrase lue par un lecteur d'écran à chaque nouvelle liste. */
  annonce(groupes, saisie) {
    if (EFRecherche.norme(saisie).length < 2) return '';
    const total = groupes.reduce((s, g) => s + g.total, 0);
    return total ? `${total} ${total > 1 ? 'résultats' : 'résultat'}` : 'Aucun résultat';
  },
};

if (typeof document !== 'undefined') {
  // `const` au niveau du script ne crée pas de propriété de window.
  window.EFRecherche = EFRecherche;
  let dialogue = null;
  let entrees = null;
  let erreur = null;
  let rendre = () => {};
  /** Lit l'index ; un échec s'affiche et se retente à la réouverture. */
  const charger = () => {
    erreur = null;
    rendre();
    EF.api('/api/recherche').then((index) => { entrees = EFRecherche.entrees(index); }, (err) => { erreur = err; }).then(() => rendre());
  };

  /** Ouvre le champ ; `bouton` reprend le focus à la fermeture. */
  EFRecherche.ouvrir = (bouton) => {
    if (!dialogue) {
      dialogue = document.createElement('dialog');
      dialogue.className = 'recherche';
      dialogue.setAttribute('aria-labelledby', 'recherche-titre');
      dialogue.innerHTML =
        `<form method="dialog" class="recherche-tete">
           <h2 id="recherche-titre">Rechercher</h2>
           <button class="close-btn" type="submit" aria-label="Fermer la recherche">×</button>
         </form>
         <form id="recherche-form" role="search">
           <label for="recherche-q">Édition, étape, ville, col, coureur ou lieu traversé</label>
           <input id="recherche-q" type="text" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="Galibier, 1975, St-Flour…">
         </form>
         <p id="recherche-annonce" class="sr-only" role="status" aria-live="polite"></p>
         <div id="recherche-resultats"></div>`;
      document.body.appendChild(dialogue);
      const champ = dialogue.querySelector('#recherche-q');
      const zone = dialogue.querySelector('#recherche-resultats');
      const annonce = dialogue.querySelector('#recherche-annonce');
      rendre = () => {
        if (erreur) { zone.innerHTML = `<p class="error">Index de recherche indisponible : ${EF.esc(erreur.message)}. Fermez puis rouvrez la recherche pour réessayer.</p>`; return; }
        if (!entrees) { zone.innerHTML = '<p class="meta-line">Chargement de l’index…</p>'; return; }
        const g = EFRecherche.chercher(entrees, champ.value);
        zone.innerHTML = EFRecherche.resultatsHtml(g, champ.value, EF.esc);
        annonce.textContent = EFRecherche.annonce(g, champ.value);
      };
      champ.addEventListener('input', rendre);
      // Entrée : le premier résultat.
      dialogue.querySelector('#recherche-form').addEventListener('submit', (ev) => {
        ev.preventDefault();
        const premier = zone.querySelector('a[href]');
        if (premier) window.location.href = premier.getAttribute('href');
      });
      // Clic sur le fond : fermer.
      // (hors du cadre seulement — la marge intérieure est aussi « dialogue »).
      dialogue.addEventListener('click', (ev) => {
        const r = dialogue.getBoundingClientRect();
        const dehors = ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
        if (ev.target === dialogue && dehors) dialogue.close();
      });
      dialogue.addEventListener('close', () => { if (dialogue.dataset.retour) document.getElementById(dialogue.dataset.retour)?.focus(); });
      charger();
    } else if (erreur) charger();
    dialogue.dataset.retour = (bouton && bouton.id) || '';
    if (!dialogue.open) dialogue.showModal();
    dialogue.querySelector('#recherche-q').select();
  };
}

if (typeof module !== 'undefined' && module.exports) module.exports = EFRecherche;
