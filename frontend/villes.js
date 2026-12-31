'use strict';
// Villes-étapes du Tour (issue #768, story 44.6) : GET /api/villes-etapes en
// local, data/villes-etapes.json sur le site statique
// (pipeline/villesEtapes.js). Le relevé de Wikipédia est attribué (CC BY-SA).

const EFVilles = {
  /** Fiche d'un identifiant, ancien compris (`alias`), ou undefined. */
  trouver(villes, id) {
    return villes.find((v) => v.id === id) || villes.find((v) => (v.alias || []).includes(id));
  },

  /** Texte comparable : sans accents, casse ni ponctuation. */
  fold(s) {
    return (typeof EF !== 'undefined' && EF.plier ? EF : require('./common.js')).plier(s);
  },

  /** Formes d'un nom plié, élisions collées comprises (#1048). */
  formes(f) {
    return (typeof EF !== 'undefined' ? EF : require('./common.js')).elisions(f);
  },

  /** Villes dont un des noms contient la recherche (sans accents). */
  filtrer(villes, q) {
    const f = EFVilles.fold(q);
    if (!f) return villes;
    const porte = (m, entier) => villes.filter((v) => [v.nom, ...(v.noms || [])].some((n) => EFVilles.formes(EFVilles.fold(n)).some((x) => (entier ? ` ${x} `.includes(` ${m} `) : x.includes(m)))));
    // Article initial facultatif : « L'Alpe d'Huez » est ici « Alpe d'Huez » (issue #1110).
    return (typeof EF !== 'undefined' && EF.sansArticle ? EF : require('./common.js')).sansArticle(f, porte);
  },

  /** Tri d'une colonne : texte en ordre alphabétique français, nombres absents en dernier. */
  trier(villes, sort) {
    const k = sort.k;
    const signe = sort.asc ? 1 : -1;
    return [...villes].sort((a, b) => {
      const x = a[k];
      const y = b[k];
      if (x === null || x === undefined) return (y === null || y === undefined) ? 0 : 1;
      if (y === null || y === undefined) return -1;
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr');
      return c * signe || a.nom.localeCompare(b.nom, 'fr');
    });
  },

  prochainTri(prev, k) {
    if (prev.k === k) return { k, asc: !prev.asc };
    return { k, asc: k === 'nom' || k === 'dep' };
  },

  ligneHtml(v) {
    const n = (x) => (x === null || x === undefined ? '—' : EF.esc(String(x)));
    const amb = v.ambigu ? ' <span class="meta-line">(position à vérifier)</span>' : '';
    return `<tr><td><a href="villes.html?id=${encodeURIComponent(v.id)}">${EF.esc(v.nom)}</a>${amb}</td><td>${n(v.dep)}</td>`
      + `<td class="num">${n(v.accueils)}</td><td class="num">${n(v.departs)}</td><td class="num">${n(v.arrivees)}</td>`
      + `<td class="num">${n(v.accueils_femmes)}</td><td class="num">${n(v.premiere)}</td><td class="num">${n(v.derniere)}</td></tr>`;
  },

  html(villes) {
    return (villes || []).map(EFVilles.ligneHtml).join('');
  },

  /** Une étape de la fiche : l'année est liée à edition.html quand l'itinéraire est transcrit. */
  etapeHtml(e) {
    const titre = e.femmes ? `Tour Femmes ${e.annee}` : String(e.annee);
    const annee = e.transcrite ? `<a href="edition.html?annee=${encodeURIComponent(String(e.annee))}">${EF.esc(titre)}</a>` : EF.esc(titre);
    const etape = e.prologue ? 'prologue' : `étape ${EF.esc(String(e.etape))}`;
    return `<li>${annee}, ${etape} : ${EF.esc(e.role)}</li>`;
  },

  ficheHtml(v) {
    return (v.etapes || []).map(EFVilles.etapeHtml).join('');
  },

  resume(v) {
    const autres = (v.noms || []).filter((n) => n !== v.nom);
    const pl = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
    // Périodes séparées : une venue du Tour Femmes ne date pas le Tour.
    const periode = (femmes) => {
      const a = (v.etapes || []).filter((x) => !!x.femmes === femmes).map((x) => x.annee);
      if (!a.length) return '';
      const [p, d] = [Math.min(...a), Math.max(...a)];
      return p === d ? `, en ${p}` : `, de ${p} à ${d}`;
    };
    // Ville du seul Tour Femmes : pas de « 0 accueil du Tour ».
    const tete = v.accueils
      ? `${pl(v.accueils, 'accueil')} du Tour (${pl(v.departs, 'départ')}, ${pl(v.arrivees, 'arrivée')})${periode(false)}`
        + (v.accueils_femmes ? ` ; ${pl(v.accueils_femmes, 'accueil')} au Tour Femmes${periode(true)}` : '')
      : `${pl(v.accueils_femmes || 0, 'accueil')} au Tour Femmes seulement${periode(true)}`;
    return tete
      + (autres.length ? ` ; aussi nommée ${autres.join(', ')}` : '')
      + (v.ambigu ? ' ; position géocodée ambiguë, à vérifier' : '') + '.';
  },

  /** Phrase des lieux écartés (texte brut, posé par textContent) : le compte
   * de points, celui des lieux, et leurs noms, pour qu'une ville absente du
   * classement (Evian) soit dite et non devinée. */
  exclusTexte(c, exclus) {
    if (!c || !c.exclus_douteux) return '';
    const liste = (exclus || []).map((x) => (x.points.length > 1 ? `${x.nom} (${x.points.length})` : x.nom));
    const n = c.exclus_douteux;
    const l = c.exclus_lieux || liste.length;
    return `${n} départ${n > 1 ? 's' : ''} ou arrivée${n > 1 ? 's' : ''} en ${l} lieu${l > 1 ? 'x' : ''} mal situé${l > 1 ? 's' : ''}, écarté${n > 1 ? 's' : ''} du classement`
      + (liste.length ? ` : ${liste.join(', ')}.` : '.');
  },

  recoupementHtml(r) {
    return (r || []).map((x) => {
      const nom = x.id ? `<a href="villes.html?id=${encodeURIComponent(x.id)}">${EF.esc(x.nom)}</a>` : EF.esc(x.nom);
      const ecart = x.ecart === null ? 'ville non retrouvée' : (x.ecart > 0 ? `+${x.ecart}` : String(x.ecart));
      return `<tr><td>${nom}</td><td class="num">${EF.esc(String(x.wikipedia))}</td><td class="num">${x.nous === null ? '—' : EF.esc(String(x.nous))}</td><td class="num">${EF.esc(ecart)}</td></tr>`;
    }).join('');
  },
};

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', async () => {
    const intro = document.getElementById('villes-intro');
    try {
      const d = await EF.api('/api/villes-etapes');
      const villes = d.villes || [];
      let sort = { k: 'accueils', asc: false };
      const tbody = document.querySelector('#villes-table tbody');
      const champ = document.getElementById('villes-q');
      const nb = document.getElementById('villes-nb');
      const rendre = () => {
        const liste = EFVilles.trier(EFVilles.filtrer(villes, champ.value), sort);
        tbody.innerHTML = EFVilles.html(liste);
        nb.textContent = `${liste.length} ville${liste.length > 1 ? 's' : ''}`;
      };
      champ.addEventListener('input', rendre);
      EF.sortableHeaders('#villes-table th[data-k]', () => sort, EFVilles.prochainTri, (s) => { sort = s; rendre(); });
      rendre();
      const c = d.compte || {};
      intro.textContent = `${c.villes || villes.length} villes ont accueilli un départ ou une arrivée d'étape. `
        + 'Un accueil compte une arrivée et le départ du lendemain au même lieu une seule fois, comme le départ et l\'arrivée d\'un circuit. '
        + 'Première et dernière venue : Tour et Tour Femmes confondus. '
        + EFVilles.exclusTexte(c, d.exclus);
      document.querySelector('#villes-recoupement tbody').innerHTML = EFVilles.recoupementHtml(d.recoupement);

      const id = EF.qs('id');
      if (id) {
        const v = EFVilles.trouver(villes, id);
        // Ancienne adresse d'une fiche réunie : l'adresse devient la sienne.
        if (v && v.id !== id) window.history.replaceState(null, '', `${window.location.pathname}?id=${encodeURIComponent(v.id)}`);
        const fiche = document.getElementById('ville-fiche');
        fiche.hidden = false;
        if (v) {
          document.getElementById('ville-titre').textContent = v.nom + (v.dep ? ` (${v.dep})` : '');
          document.getElementById('ville-resume').textContent = EFVilles.resume(v);
          document.getElementById('ville-etapes').innerHTML = EFVilles.ficheHtml(v);
          document.title = `ÉtapeForge — ${v.nom}, ville-étape du Tour`;
        } else {
          document.getElementById('ville-titre').textContent = 'Ville inconnue';
          document.getElementById('ville-resume').textContent = `Aucune ville-étape ne porte l'identifiant « ${id} » ; cherchez-la dans le classement ci-dessous.`;
          document.title = 'ÉtapeForge — Ville inconnue';
        }
      }

      const s = d.source || {};
      if (s.url && /^https:\/\//.test(s.url)) {
        const src = document.getElementById('villes-source');
        src.textContent = 'Colonne « Selon Wikipédia » : section « Stage towns » de ';
        const a = document.createElement('a');
        a.href = EF.href(s.url).replace(/&amp;/g, '&');
        a.textContent = s.titre || 'Tour de France records and statistics';
        src.appendChild(a);
        src.append(` (Wikipédia en anglais, révision ${s.revision}, lue le ${String(s.lu || '').split('-').reverse().join('/')}), sous licence ${s.licence}.`);
      }
    } catch (e) {
      intro.textContent = e.status === 404 ? 'Liste absente.' : `Erreur : ${e.message}`;
    }
    await EF.initChrome('villes');
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = EFVilles;
