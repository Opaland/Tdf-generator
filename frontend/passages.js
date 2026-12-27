'use strict';
// « Le Tour est-il passé chez moi ? » sur le site statique (story 41.7,
// issue #633) : recherche dans l'index des lieux de passage des itinéraires
// curés (GET /api/passages, data/passages.json), par nom ou autour de la
// position de l'appareil. Tout le calcul se fait dans le navigateur : la
// position n'est envoyée nulle part.

const EFPassages = {
  MAX_ROWS: 500,

  /** Minuscules sans accents ni ponctuation, pour comparer des noms. */
  fold(s) {
    // « St »/« Ste » abrégés comme « Saint »/« Sainte » (relecture adverse).
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ').trim()
      .replace(/(^| )st(?= |$)/g, '$1saint').replace(/(^| )ste(?= |$)/g, '$1sainte');
  },

  /** Distance en km (haversine). */
  km(lat1, lon1, lat2, lon2) {
    const r = Math.PI / 180;
    const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
      Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
  },

  /** Lieux dont le nom contient la recherche (mots entiers en tête) :
   * nom identique d'abord, puis commençant par la recherche, puis le reste. */
  byName(places, q) {
    const f = EFPassages.fold(q);
    if (f.length < 2) return [];
    const scored = [];
    for (const p of places) {
      const n = EFPassages.fold(p[0]);
      const i = ` ${n} `.indexOf(` ${f}`);
      if (i < 0) continue;
      scored.push({ place: p, rank: n === f ? 0 : i === 0 ? 1 : 2, distance: null });
    }
    return scored.sort((a, b) => a.rank - b.rank || a.place[0].localeCompare(b.place[0], 'fr'));
  },

  /** Lieux à moins de `radiusKm` du point, du plus proche au plus loin. */
  near(places, lat, lon, radiusKm) {
    const out = [];
    for (const p of places) {
      const d = EFPassages.km(lat, lon, p[1], p[2]);
      if (d <= radiusKm) out.push({ place: p, distance: d });
    }
    return out.sort((a, b) => a.distance - b.distance);
  },

  /** Une ligne par passage, dans l'ordre des lieux puis des années ;
   * `names` (index.stage_names) donne « départ → arrivée » de l'étape, qui
   * distingue les homonymes. */
  rows(matches, names = {}) {
    const out = [];
    for (const m of matches) {
      const [label, , , kind, passages] = m.place;
      for (const [year, stage, km, printed] of [...passages].sort((a, b) => a[0] - b[0])) {
        out.push({ label, kind, distance: m.distance, year, stage, km, printed: !!printed, route: names[`${year}/${stage}`] || null });
      }
    }
    return out;
  },

  /** Un groupe par lieu, passages du plus récent au plus ancien (issue
   * #696 : « Pau » répété 157 fois, de l'ancien au récent, dans un tableau
   * plus large que l'écran d'un téléphone). */
  groups(matches, names = {}) {
    return matches.map((m) => {
      const [label, , , kind, passages, page] = m.place;
      return {
        label, kind, page: typeof page === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(page) ? page : null, distance: m.distance,
        passages: [...passages].sort((a, b) => b[0] - a[0] || String(a[1]).localeCompare(String(b[1]), 'fr', { numeric: true }))
          .map(([year, stage, km, printed]) => ({ year, stage, km, printed: !!printed, route: names[`${year}/${stage}`] || null })),
      };
    });
  },

  /** Bloc d'un lieu : nom, nature, distance si connue (recherche autour de
   * soi), puis une ligne par passage vers le détail de l'étape. */
  groupHtml(g) {
    const n = g.passages.length;
    const dist = g.distance == null ? '' : ` · à ${String(Math.round(g.distance * 10) / 10).replace('.', ',')} km`;
    const nature = g.kind && g.kind !== 'ville' ? ` (${EF.esc(g.kind)})` : '';
    const items = g.passages.map((p) => {
      const href = `/edition.html?annee=${encodeURIComponent(p.year)}&etape=${encodeURIComponent(p.stage)}`;
      const km = `${p.printed ? '' : '≈ '}${EF.dec(p.km)}`;
      return `<li><a href="${EF.esc(href)}"><b>${EF.esc(p.year)}</b> — étape ${EF.esc(p.stage)}</a>` +
        `${p.route ? ` <span class="meta-line">${EF.esc(p.route)}</span>` : ''} · km ${EF.esc(km)}</li>`;
    }).join('');
    // Page à lire du lieu : sur le site construit seulement (story 50.10).
    const page = g.page ? ` · <a href="partage/lieu-${encodeURIComponent(g.page)}.html">Page du lieu : ${EF.esc(g.label)}</a>` : '';
    return `<section class="passage-lieu"><h3>${EF.esc(g.label)}${nature}</h3>` +
      `<p class="meta-line">${n} passage${n > 1 ? 's' : ''}${dist}${page}</p><ul>${items}</ul></section>`;
  },

  /** Années de [from, to] absentes de `years`, en intervalles « 1903–1958 ». */
  nonCouvertes(years, from, to) {
    const have = new Set(years.map(Number));
    const out = [];
    let start = null;
    for (let y = from; y <= to + 1; y++) {
      const manque = y <= to && !have.has(y);
      if (manque && start == null) start = y;
      if (!manque && start != null) {
        out.push(start === y - 1 ? String(start) : `${start}–${y - 1}`);
        start = null;
      }
    }
    return out;
  },

  /** Clé d'un lieu de l'index (nom et position), pour retrouver son texte
   * « le Tour chez moi » (issue #679). */
  cleLieu(place) {
    return `${place[0]}|${place[1]}|${place[2]}`;
  },

  /** Index des textes à jour ({ id: [nom, lat, lon] }) → Map clé → id. */
  recitIds(idx) {
    const m = new Map();
    for (const [id, p] of Object.entries(idx || {})) {
      if (Array.isArray(p) && p.length === 3) m.set(EFPassages.cleLieu(p), id);
    }
    return m;
  },

  /** Bloc du texte d'une commune : texte seul (jamais innerHTML pour un
   * texte produit par un modèle), avertissement ; null sans texte. */
  recitNode(doc, nom, n) {
    if (!n || typeof n.text !== 'string' || !n.text.trim()) return null;
    const box = doc.createElement('div');
    box.className = 'passage-recit';
    const h = doc.createElement('h4');
    h.textContent = `Le Tour à ${nom}`;
    const paras = n.text.split(/\n\s*\n/).filter((x) => x.trim()).map((para) => {
      const pe = doc.createElement('p');
      pe.textContent = para.trim();
      return pe;
    });
    const meta = doc.createElement('p');
    meta.className = 'meta-line';
    meta.textContent = `Rédigé par Claude (${n.model}) à partir des seuls passages transcrits (éditions, étapes, rôle de la commune, km imprimés). ` +
      'Contrôle automatique : chaque nombre doit être un fait de même nature et chaque nom propre doit figurer dans les faits ; un nombre peut toutefois être rattaché au mauvais passage.';
    box.replaceChildren(h, ...paras, meta);
    return box;
  },

  rowHtml(r) {
    const dist = r.distance == null ? '—' : `${String(Math.round(r.distance * 10) / 10).replace('.', ',')} km`;
    const km = `${r.printed ? '' : '≈ '}${EF.dec(r.km)}`;
    const href = `/edition.html?annee=${encodeURIComponent(r.year)}&etape=${encodeURIComponent(r.stage)}`;
    return `<tr><td>${EF.esc(r.label)}${r.kind && r.kind !== 'ville' ? ` <span class="meta-line">(${EF.esc(r.kind)})</span>` : ''}</td>` +
      `<td>${EF.esc(dist)}</td><td>${EF.esc(r.year)}</td>` +
      `<td><a href="${EF.esc(href)}">Étape ${EF.esc(r.stage)}</a>${r.route ? ` <span class="meta-line">${EF.esc(r.route)}</span>` : ''}</td>` +
      `<td>${EF.esc(km)}</td></tr>`;
  },

  /** Adresse partageable d'une recherche par nom (story 50.4) : la page,
   * suivie de `?q=`. Jamais la position de l'appareil : une recherche
   * « autour de moi » remet l'adresse nue. */
  adresse(pathname, q) {
    const t = typeof q === 'string' ? q.trim().slice(0, 100) : '';
    return t ? `${pathname}?q=${encodeURIComponent(t)}` : pathname;
  },

  /** Titre de l'onglet d'une recherche par nom ; sans recherche, `defaut`. */
  titre(q, defaut) {
    const t = typeof q === 'string' ? q.trim().slice(0, 100) : '';
    return t ? `Le Tour de France à « ${t} » — ÉtapeForge` : defaut;
  },
};

if (typeof module !== 'undefined') module.exports = EFPassages;

if (typeof document !== 'undefined') {
  let index = null;

  const status = (t) => { document.getElementById('passages-status').textContent = t; };

  // Lieux affichés d'abord (au-delà, bouton) : un lieu par bloc.
  const MAX_LIEUX = 30;
  // Textes « le Tour chez moi » (#679) : index chargé une fois ; un texte
  // n'est demandé que s'il existe. Jeton : une recherche plus récente
  // ignore les réponses de la précédente.
  let recitsIdx = null;
  let jeton = 0;
  // Textes déjà demandés (relecture adverse : chaque recherche et « afficher
  // plus » redemandaient tout) ; au plus MAX_RECITS demandes par affichage.
  const textes = new Map();
  const MAX_RECITS = 30;
  function chargerRecitsIdx() {
    if (!recitsIdx) {
      recitsIdx = EF.api('/api/passages/recits').then(EFPassages.recitIds).catch(() => {
        recitsIdx = null; // nouvel essai à la prochaine recherche
        return new Map();
      });
    }
    return recitsIdx;
  }
  async function ajouterRecits(shown, matches, t) {
    const ids = await chargerRecitsIdx();
    if (t !== jeton) return;
    const blocs = document.querySelectorAll('#passages-results .passage-lieu');
    let n = 0;
    shown.forEach((g, i) => {
      const id = ids.get(EFPassages.cleLieu(matches[i].place));
      if (!id || !blocs[i] || n++ >= MAX_RECITS) return;
      if (!textes.has(id)) textes.set(id, EF.api(`/api/passages/recit/${encodeURIComponent(id)}`).catch((e) => { textes.delete(id); throw e; }));
      textes.get(id).then((r) => {
        if (t !== jeton) return;
        const node = EFPassages.recitNode(document, g.label, r && r.recit);
        if (node) blocs[i].querySelector('p.meta-line').after(node);
      }).catch(() => {});
    });
  }

  function show(matches, what, all = false) {
    const groups = EFPassages.groups(matches, index.stage_names);
    const shown = all ? groups : groups.slice(0, MAX_LIEUX);
    const n = groups.reduce((t, g) => t + g.passages.length, 0);
    document.getElementById('passages-results').innerHTML = shown.map(EFPassages.groupHtml).join('');
    ajouterRecits(shown, matches, ++jeton);
    const vide = document.getElementById('passages-vide');
    if (!groups.length) {
      // État vide utile (issue #696) : ce qui n'est pas couvert, et quoi faire.
      const y = index.years;
      const manque = EFPassages.nonCouvertes(y, 1903, y[y.length - 1]);
      status(`Aucun passage trouvé ${what} dans les étapes transcrites village par village.`);
      vide.innerHTML = `<p>Ce n'est pas la preuve qu'aucun Tour n'y est passé : ` +
        `${manque.length ? `les éditions ${EF.esc(manque.join(', '))} ne sont pas encore transcrites ici, ` : ''}` +
        'et seuls les lieux imprimés sur les profils officiels sont recensés.</p>' +
        '<p><button type="button" class="secondary" id="btn-vide-here">Chercher autour de ma position</button> ' +
        '<a class="btn secondary" href="/archives.html">Voir les Archives depuis 1903</a></p>';
      vide.style.display = '';
      document.getElementById('btn-vide-here').addEventListener('click', () => document.getElementById('btn-here').click());
    } else {
      vide.style.display = 'none';
      status(`${n} passage${n > 1 ? 's' : ''} ${what}, en ${groups.length} lieu${groups.length > 1 ? 'x' : ''}` +
        `${groups.length > shown.length ? ` (${shown.length} premiers affichés)` : ''}.`);
    }
    const more = document.getElementById('btn-more');
    // style.display, pas l'attribut hidden : le style des boutons l'emporte.
    more.style.display = groups.length > shown.length ? '' : 'none';
    more.onclick = () => show(matches, what, true);
  }

  // Une recherche par nom a son adresse et son titre (story 50.4) : le
  // lien se partage et se retrouve dans l'historique. replaceState : pas
  // une entrée d'historique par recherche.
  const TITRE = document.title;
  function adresser(q) {
    document.title = EFPassages.titre(q, TITRE);
    try { window.history.replaceState(null, '', EFPassages.adresse(window.location.pathname, q)); } catch { /* adresse inchangée */ }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    // La requête de l'adresse est dans le champ dès l'ouverture : l'index
    // pèse plus d'un mégaoctet (revue des personas, 27/12).
    const demande = EF.qs('q');
    if (demande) document.getElementById('q').value = demande;
    await EF.initChrome('passages');
    try {
      index = await EF.api('/api/passages');
    } catch (err) {
      status(`Index indisponible : ${err.message}`);
      return;
    }
    const y = index.years;
    document.getElementById('passages-coverage').textContent =
      `Recherche dans les ${index.stages} étapes dont le parcours a été transcrit village par village depuis les profils ` +
      `officiels (${y.length} éditions, de ${y[0]} à ${y[y.length - 1]}) : ${index.places.length} lieux de passage placés. ` +
      'Les autres éditions et les lieux non placés ne sont pas couverts.';
    document.getElementById('name-form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const q = document.getElementById('q').value;
      if (EFPassages.fold(q).length < 2) return status('Saisissez au moins deux lettres.');
      adresser(q);
      show(EFPassages.byName(index.places, q), `pour « ${q.trim()} »`);
    });
    document.getElementById('btn-here').addEventListener('click', () => {
      if (!navigator.geolocation) return status('Ce navigateur ne donne pas la position de l’appareil.');
      status('Position en cours de lecture…');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const r = Number(document.getElementById('radius').value);
          adresser('');
          show(EFPassages.near(index.places, pos.coords.latitude, pos.coords.longitude, r), `à moins de ${r} km de votre position`);
        },
        (err) => status(`Position indisponible : ${err.message}`),
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 }
      );
    });
    const q = demande;
    if (q) {
      document.title = EFPassages.titre(q, TITRE);
      show(EFPassages.byName(index.places, q), `pour « ${q.trim()} »`);
    }
  });
}
