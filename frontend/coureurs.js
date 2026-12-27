'use strict';
// Coureurs du palmarès et vainqueurs d'étape (issue #781, story 44.15) :
// GET /api/coureurs en local, data/coureurs.json sur le site statique
// (pipeline/coureurs.js). Un index vers les éditions, pas une biographie :
// ni temps, ni classement complet. Identité : l'élément Wikidata (CC0).

const EFCoureurs = {
  /** Lignes affichées avant « tout afficher » : 914 lignes d'un coup
   * pèsent sur un téléphone, et la recherche mène plus vite au coureur. */
  PREMIERS: 100,
  QID: /^Q[1-9]\d{0,9}$/,

  /** Texte comparable : sans accents, casse ni ponctuation. */
  fold(s) {
    return String(s || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/đ/g, 'd').replace(/ß/g, 'ss').normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  },
  nb: (n) => Number(n).toLocaleString('fr-FR'),
  pluriel: (n, s, p) => `${EFCoureurs.nb(n)} ${n > 1 ? p : s}`,
  /** « 2026-12-26 » → « 26/12/2026 ». */
  dateFr: (d) => String(d || '').split('-').reverse().join('/'),

  /** Coureurs dont le nom contient chaque mot tapé (sans accents). */
  filtrer(coureurs, q) {
    const mots = EFCoureurs.fold(q).split(' ').filter(Boolean);
    if (!mots.length) return coureurs;
    // Autres noms (issue #970) : cherchés, jamais affichés.
    return coureurs.filter((c) => { const n = [c.nom, ...(c.autres || [])].map(EFCoureurs.fold).join(' | '); return mots.every((m) => n.includes(m)); });
  },

  trier(coureurs, sort) {
    const signe = sort.asc ? 1 : -1;
    return [...coureurs].sort((a, b) => {
      const [x, y] = [a[sort.k], b[sort.k]];
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr');
      return c * signe || b.victoires - a.victoires || a.nom.localeCompare(b.nom, 'fr');
    });
  },

  prochainTri(prev, k) {
    if (prev.k === k) return { k, asc: !prev.asc };
    return { k, asc: k === 'nom' || k === 'premiere' };
  },

  lienFiche(id, nom) {
    return EFCoureurs.QID.test(id || '') ? `<a href="coureurs.html?id=${encodeURIComponent(id)}">${EF.esc(nom)}</a>` : EF.esc(nom);
  },

  ligneHtml(c) {
    const n = (x) => (x ? EF.esc(EFCoureurs.nb(x)) : '—');
    return `<tr><td>${EFCoureurs.lienFiche(c.id, c.nom)}</td><td class="num">${n(c.victoires)}</td><td class="num">${n(c.tours)}</td>`
      + `<td class="num">${EF.esc(String(c.premiere))}</td><td class="num">${EF.esc(String(c.derniere))}</td></tr>`;
  },

  html(coureurs) {
    return (coureurs || []).map(EFCoureurs.ligneHtml).join('');
  },

  /** Une année : liée à son édition quand celle-ci a sa page. */
  anneeHtml(a, transcrites) {
    return transcrites && transcrites.has(a) ? `<a href="edition.html?annee=${encodeURIComponent(String(a))}">${EF.esc(String(a))}</a>` : EF.esc(String(a));
  },

  /** Une victoire : liée à son étape quand elle est transcrite, sinon
   * l'année à son édition quand d'autres étapes le sont. */
  etapeHtml(e, transcrites) {
    const texte = `${e.annee}, ${e.etape}`;
    return e.cle
      ? `<li><a href="edition.html?annee=${encodeURIComponent(String(e.annee))}&amp;etape=${encodeURIComponent(e.cle)}">${EF.esc(texte)}</a></li>`
      : `<li>${EFCoureurs.anneeHtml(e.annee, transcrites)}, ${EF.esc(e.etape)}</li>`;
  },

  /** Places au palmarès : une ligne par classement, années en clair. */
  palmaresHtml(c, transcrites) {
    const lignes = (c.palmares || []).map((l) => `<tr><th scope="row">${EF.esc(l.libelle)}</th><td>${l.annees.map((a) => EFCoureurs.anneeHtml(a, transcrites)).join(', ')}</td></tr>`).join('');
    return lignes ? `<div class="scrollx" tabindex="0" role="region" aria-label="Places au palmarès (tableau défilant)"><table class="stats aligne palmares"><tbody>${lignes}</tbody></table></div>` : '';
  },

  resume(c) {
    const periode = c.premiere === c.derniere ? `en ${c.premiere}` : `de ${c.premiere} à ${c.derniere}`;
    const parts = [];
    if (c.victoires) parts.push(EFCoureurs.pluriel(c.victoires, "victoire d'étape", "victoires d'étape"));
    else parts.push("aucune victoire d'étape");
    if (c.tours) parts.push(EFCoureurs.pluriel(c.tours, 'Tour gagné', 'Tours gagnés'));
    return `${parts.join(', ')}, ${periode}.`;
  },

  introTexte(c) {
    return `${EFCoureurs.pluriel(c.coureurs, 'coureur', 'coureurs')} : les ${EFCoureurs.nb(c.vainqueurs_etape)} vainqueurs d'au moins une étape du Tour masculin depuis 1903 `
      + `(${EFCoureurs.pluriel(c.victoires, 'victoire', 'victoires')}), et ${EFCoureurs.nb(c.sans_victoire)} coureurs du palmarès sans victoire d'étape. `
      + 'Le palmarès : les trois premiers du classement général, le meilleur grimpeur, le classement par points et le meilleur jeune. '
      + `${EFCoureurs.pluriel(c.dechues, 'victoire déchue', 'victoires déchues')} (déclassement inscrit dans Wikidata) non comptées ; `
      + 'les contre-la-montre par équipes gagnés par une équipe ne sont à personne. Ni temps ni classement complet : une fiche mène aux éditions dont le parcours est transcrit.';
  },

  recoupementTexte(r, total) {
    const n = r.ecarts.length;
    return `Pour ${EFCoureurs.nb(r.concordantes)} des ${EFCoureurs.pluriel(total, 'victoire', 'victoires')}, notre liste d'étapes (Wikipédia, CC BY-SA) donne le même nom au vainqueur de l'étape du même numéro. `
      + (n ? `Les ${EFCoureurs.nb(n)} autres portent un nom différent : le plus souvent une autre graphie du même coureur, parfois un vainqueur différent ou une étape numérotée autrement.` : '');
  },

  ecartsHtml(ecarts) {
    return (ecarts || []).map((x) => `<tr><td>${EF.esc(`${x.annee}, ${x.etape}`)}</td><td>${EFCoureurs.lienFiche(x.id, x.wikidata)}</td>`
      + `<td>${x.nous ? EF.esc(x.nous) : '<em>étape non retrouvée</em>'}</td></tr>`).join('');
  },
};

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', async () => {
    const intro = document.getElementById('coureurs-intro');
    try {
      const d = await EF.api('/api/coureurs');
      const coureurs = d.coureurs || [];
      let sort = { k: 'victoires', asc: false };
      let tout = false;
      const tbody = document.querySelector('#coureurs-table tbody');
      const champ = document.getElementById('coureurs-q');
      const nb = document.getElementById('coureurs-nb');
      const plus = document.getElementById('coureurs-plus');
      const bouton = document.getElementById('coureurs-tout');
      const rendre = () => {
        const liste = EFCoureurs.trier(EFCoureurs.filtrer(coureurs, champ.value), sort);
        const montres = tout ? liste : liste.slice(0, EFCoureurs.PREMIERS);
        tbody.innerHTML = EFCoureurs.html(montres);
        nb.textContent = EFCoureurs.pluriel(liste.length, 'coureur', 'coureurs')
          + (montres.length < liste.length ? `, ${EFCoureurs.nb(montres.length)} affichés` : '');
        plus.hidden = montres.length >= liste.length;
        bouton.textContent = `Afficher les ${EFCoureurs.nb(liste.length)} coureurs`;
      };
      champ.addEventListener('input', rendre);
      bouton.addEventListener('click', () => { tout = true; rendre(); });
      EF.sortableHeaders('#coureurs-table th[data-k]', () => sort, EFCoureurs.prochainTri, (s) => { sort = s; rendre(); });
      rendre();
      const c = d.compte || {};
      intro.textContent = EFCoureurs.introTexte(c);
      const r = d.recoupement || { concordantes: 0, ecarts: [] };
      document.getElementById('coureurs-recoupement').textContent = EFCoureurs.recoupementTexte(r, c.victoires || 0);
      if (r.ecarts.length) {
        const det = document.getElementById('coureurs-ecarts');
        det.hidden = false;
        det.querySelector('summary').textContent = `Voir les ${EFCoureurs.nb(r.ecarts.length)} victoires au nom différent`;
        det.querySelector('tbody').innerHTML = EFCoureurs.ecartsHtml(r.ecarts);
      }
      const s = d.source || {};
      document.getElementById('coureurs-source').textContent = `Source : Wikidata (${s.licence || 'CC0'})`
        + (s.lu ? `, lu le ${EFCoureurs.dateFr(s.lu)}` : '') + '. Le nom affiché est le libellé français de Wikidata, à défaut l\'anglais, à défaut son libellé commun à toutes les langues.';

      const id = EF.qs('id');
      if (id) {
        const f = coureurs.find((x) => x.id === id);
        document.getElementById('coureur-fiche').hidden = false;
        if (f) {
          document.getElementById('coureur-titre').textContent = f.nom;
          document.getElementById('coureur-resume').textContent = EFCoureurs.resume(f);
          const transcrites = new Set(d.transcrites || []);
          document.getElementById('coureur-palmares').innerHTML = EFCoureurs.palmaresHtml(f, transcrites);
          document.getElementById('coureur-etapes-titre').hidden = !f.etapes.length;
          document.getElementById('coureur-etapes').innerHTML = f.etapes.map((e) => EFCoureurs.etapeHtml(e, transcrites)).join('');
          const src = document.getElementById('coureur-source');
          src.textContent = 'Une étape est liée quand son itinéraire est transcrit ; sinon l\'année l\'est quand d\'autres étapes de l\'édition le sont. Élément de ce coureur : ';
          const a = document.createElement('a');
          a.href = `https://www.wikidata.org/wiki/${encodeURIComponent(f.id)}`;
          a.rel = 'noopener';
          a.textContent = `Wikidata, ${f.id}`;
          src.appendChild(a);
          src.append('.');
          document.title = `ÉtapeForge — ${f.nom} au Tour de France`;
        } else {
          document.getElementById('coureur-titre').textContent = 'Coureur inconnu';
          document.getElementById('coureur-resume').textContent = 'Aucun coureur ne porte cet identifiant ; cherchez-le dans la liste ci-dessous.';
        }
      }
    } catch (e) {
      intro.textContent = e.status === 404 ? 'Liste absente.' : `Erreur : ${e.message}`;
    }
    await EF.initChrome('coureurs');
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = EFCoureurs;
