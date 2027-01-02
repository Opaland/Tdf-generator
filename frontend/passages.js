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
    return (typeof EF !== 'undefined' && EF.plier ? EF : require('./common.js')).plier(s)
      .replace(/(^| )st(?= |$)/g, '$1saint').replace(/(^| )ste(?= |$)/g, '$1sainte');
  },

  /** Formes d'un nom plié, élisions collées comprises (#1048). */
  formes(f) {
    return (typeof EF !== 'undefined' ? EF : require('./common.js')).elisions(f);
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
    const plie = EFPassages.fold(q);
    if (plie.length < 2) return [];
    // Article initial facultatif : « le Galibier » (#1110).
    return (typeof EF !== 'undefined' && EF.sansArticle ? EF : require('./common.js'))
      .sansArticle(plie, (f, entier) => EFPassages.nomme(places, f, entier));
  },

  /** Lieux dont une forme du nom porte `f` en tête de mot (mot entier au besoin). */
  nomme(places, f, entier) {
    const scored = [];
    for (const p of places) {
      const formes = EFPassages.formes(EFPassages.fold(p[0]));
      const rangs = formes.filter((n) => ` ${n} `.includes(` ${f}${entier ? ' ' : ''}`)).map((n) => (n === f ? 0 : n.startsWith(f) ? 1 : 2));
      if (!rangs.length) continue;
      scored.push({ place: p, rank: Math.min(...rangs), distance: null });
    }
    return scored.sort((a, b) => a.rank - b.rank || a.place[0].localeCompare(b.place[0], 'fr'));
  },

  /** Écart au-delà duquel deux lieux de même nom restent des homonymes. Deux
   * communes voisines peuvent porter le même nom (les Templeuve, à 15 km). */
  MEME_LIEU_KM: 3,
  /** Sauf les villes aux sites d'arrivée éloignés (Paris : 12 km du Parc des
   * Princes à Vincennes). */
  VILLES_ETENDUES: ['paris', 'lyon', 'bordeaux', 'zolder', 'overijse', 'alpe d huez'],
  ETENDUE_KM: 15,

  /** Titre comparable d'un lieu (issue #1045) : sans « 1er passage » ni
   * article initial (« L'Alpe d'Huez » et « Alpe d'Huez », « Le Mont
   * Ventoux » et « Mont Ventoux »). */
  cleTitre(nom) {
    return EFPassages.fold(nom).replace(/ \d+ ?(er|re|e|eme) passage( sur la ligne)?$/, '').replace(/^(l|le|la|les) /, '');
  },

  /** Réunit les résultats d'un même lieu (issue #1045) : même titre
   * comparable à moins de MEME_LIEU_KM. Le titre et la page sont ceux du
   * lieu qui a le plus de passages ; `places` garde les lieux d'origine. */
  regrouper(matches) {
    const paquets = [];
    for (const m of matches) {
      const cle = EFPassages.cleTitre(m.place[0]);
      const seuil = EFPassages.VILLES_ETENDUES.some((v) => cle === v || cle.startsWith(`${v} `))
        ? EFPassages.ETENDUE_KM : EFPassages.MEME_LIEU_KM;
      const p = paquets.find((x) => x.cle === cle && x.membres.some((y) =>
        EFPassages.km(y.place[1], y.place[2], m.place[1], m.place[2]) <= seuil));
      if (p) p.membres.push(m);
      else paquets.push({ cle, membres: [m] });
    }
    return paquets.map(({ membres }) => {
      const places = membres.map((m) => m.place).sort((a, b) => b[4].length - a[4].length);
      const passages = [...new Map(places.flatMap((p) => p[4]).map((x) => [`${x[0]}/${x[1]}/${x[2]}`, x])).values()];
      const [nom, lat, lon, type] = places[0];
      return {
        place: [nom, lat, lon, type, passages, (places.find((p) => p[5]) || [])[5]],
        places,
        rank: Math.min(...membres.map((m) => m.rank)),
        distance: membres[0].distance,
      };
    });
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
      return `<li><a href="${EF.esc(href)}"><b>${EF.esc(p.year)}</b> — ${EF.esc(EF.etapeBas(p.stage))}</a>` +
        `${p.route ? ` <span class="meta-line">${EF.esc(p.route)}</span>` : ''} · km ${EF.esc(km)}</li>`;
    }).join('');
    // Page à lire du lieu : sur le site construit seulement (story 50.10).
    const page = g.page ? ` · <a href="partage/lieu-${encodeURIComponent(g.page)}.html">Page du lieu : ${EF.esc(g.label)}</a>` : '';
    return `<section class="passage-lieu"><h2>${EF.esc(g.label)}${nature}</h2>` +
      `<p class="meta-line">${n} passage${n > 1 ? 's' : ''} (départs et arrivées d'étape compris)${dist}${page}</p><ul>${items}</ul></section>`;
  },

  /** Villes-étapes qui portent exactement ce nom, article initial à part
   * (issue #1126 : Arcachon, étape de 1938, n'est dans aucun itinéraire
   * transcrit). */
  villesParNom(villes, q) {
    const formes = (s) => EFPassages.formes(EFPassages.fold(s).replace(/^(l|le|la|les) /, ''));
    const cherchees = formes(q);
    return (villes || []).filter((v) => [v.nom, ...(v.noms || [])].some((n) => formes(n).some((x) => cherchees.includes(x))));
  },

  /** Bloc d'une ville-étape : ses accueils et sa fiche. Le Tour et le Tour
   * Femmes sont comptés à part, et aucun ne s'ajoute aux passages. */
  villeHtml(v) {
    const compte = (n, femmes) => {
      const ans = [...new Set((v.etapes || []).filter((e) => !!e.femmes === femmes).map((e) => e.annee))].sort((a, b) => a - b);
      const quand = ans.length > 2 ? `de ${ans[0]} à ${ans[ans.length - 1]}` : ans.join(' et ');
      return `${n} accueil${n > 1 ? 's' : ''}${quand ? `, ${quand}` : ''}`;
    };
    const texte = [
      v.accueils ? `Ville-étape : ${compte(v.accueils, false)}` : '',
      v.accueils_femmes ? `Ville-étape du Tour Femmes : ${compte(v.accueils_femmes, true)}` : '',
    ].filter(Boolean).join(' ; ');
    const nom = `${v.nom}${v.dep ? ` (${v.dep})` : ''}`;
    return `<p class="note">${EF.esc(texte)}. <a href="${EF.esc(`/villes.html?id=${encodeURIComponent(v.id)}`)}">Fiche de la ville-étape ${EF.esc(nom)}</a></p>`;
  },

  /** Communes (story 49.8) dont le nom répond à la recherche : nom exact
   * seul s'il existe (« Pau » ne doit pas sortir trente « Pau… »). */
  communesParNom(communes, q) {
    const m = EFPassages.byName(communes.map((c) => [c[1], c[2], c[3], c]), q);
    const exacts = m.filter((x) => x.rank === 0);
    return (exacts.length ? exacts : m).map((x) => ({ commune: x.place[3], distance: null }));
  },

  /** Communes traversées dont le centre est à moins de `radiusKm`. */
  communesPres(communes, lat, lon, radiusKm) {
    return communes.filter((c) => c[4].length)
      .map((c) => ({ commune: c, distance: EFPassages.km(lat, lon, c[2], c[3]) }))
      .filter((x) => x.distance <= radiusKm).sort((a, b) => a.distance - b.distance);
  },

  /** Commune traversée la plus proche d'une commune qui ne l'est pas. */
  plusProche(communes, c) {
    let best = null;
    for (const x of communes) {
      if (!x[4].length) continue;
      const d = EFPassages.km(c[2], c[3], x[2], x[3]);
      if (!best || d < best.distance) best = { commune: x, distance: d };
    }
    return best;
  },

  /** Étapes d'une commune, la plus récente d'abord ; `vus` : « année/étape »
   * déjà montrées au-dessus pour le même lieu transcrit. */
  etapesCommune(idx, c, vus = new Set()) {
    return c[4].map((r) => idx.etapes[r]).filter((e) => e && !vus.has(e))
      .map((e) => { const [year, stage] = e.split('/'); return { year, stage }; })
      .sort((a, b) => b.year - a.year || a.stage.localeCompare(b.stage, 'fr', { numeric: true }));
  },

  /** Étapes déjà montrées au-dessus (`places` : lieux affichés) pour un lieu
   * de même nom à moins de 10 km. */
  dejaVues(places, c) {
    const nom = EFPassages.fold(c[1]);
    return new Set(places.filter((p) => EFPassages.fold(p[0]) === nom && EFPassages.km(c[2], c[3], p[1], p[2]) <= 10)
      .flatMap((p) => p[4].map(([y, k]) => `${y}/${k}`)));
  },

  departement(code) {
    return /^\d{5}$/.test(code) || /^2[AB]/.test(code) ? code.slice(0, 2) : '';
  },

  /** Bloc d'une commune. Sans étape : la commune traversée la plus proche.
   * Toutes déjà listées au-dessus : une ligne qui le dit. */
  communeHtml(idx, m, vus, names = {}) {
    const c = m.commune;
    const titre = `<h3>${EF.esc(c[1])} (${EF.esc(EFPassages.departement(c[0]))})</h3>`;
    const doute = (c[5] || []).map((r) => idx.etapes[r]).filter((e) => e && !vus.has(e)).map((e) => {
      const [year, stage] = e.split('/');
      return `<a href="${EF.esc(`/edition.html?annee=${encodeURIComponent(year)}&etape=${encodeURIComponent(stage)}`)}">${EF.esc(year)}, ${EF.esc(EF.etapeBas(stage))}</a>`;
    });
    const peutEtre = doute.length ? `<p class="meta-line">Peut-être aussi, par un tronçon incertain : ${doute.join(' · ')}.</p>` : '';
    // Le profil officiel cite la commune : la route calculée ne le dément pas.
    if (!c[4].length && vus.size) {
      return `<section class="passage-lieu">${titre}<p>La route calculée n'ajoute aucune étape sûre à celles listées plus haut.</p>${peutEtre}</section>`;
    }
    if (!c[4].length && peutEtre) return `<section class="passage-lieu">${titre}${peutEtre.replace('Peut-être aussi', 'Peut-être')}</section>`;
    if (!c[4].length) {
      const p = EFPassages.plusProche(idx.communes, c);
      return `<section class="passage-lieu">${titre}<p>Aucune des ${idx.etapes.length} étapes tracées n'y passe.` +
        `${p ? ` Commune traversée la plus proche : <a href="${EF.esc(`/passages.html?q=${encodeURIComponent(p.commune[1])}`)}">${EF.esc(p.commune[1])}</a> (${EF.esc(EFPassages.departement(p.commune[0]))}), à ${EF.dec(Math.round(p.distance * 10) / 10)} km de centre à centre.` : ''}</p></section>`;
    }
    const etapes = EFPassages.etapesCommune(idx, c, vus);
    const dist = m.distance == null ? '' : ` · centre à ${EF.dec(Math.round(m.distance * 10) / 10)} km`;
    const n = c[4].length;
    const deja = n - etapes.length;
    const items = etapes.map((e) => {
      const route = names[`${e.year}/${e.stage}`];
      return `<li><a href="${EF.esc(`/edition.html?annee=${encodeURIComponent(e.year)}&etape=${encodeURIComponent(e.stage)}`)}"><b>${EF.esc(e.year)}</b> — ${EF.esc(EF.etapeBas(e.stage))}</a>` +
        `${route ? ` <span class="meta-line">${EF.esc(route)}</span>` : ''}</li>`;
    }).join('');
    return `<section class="passage-lieu">${titre}<p class="meta-line">${n} étape${n > 1 ? 's' : ''} tracée${n > 1 ? 's' : ''}${dist}` +
      `${deja ? `, dont ${deja} déjà listée${deja > 1 ? 's' : ''} plus haut` : ''}</p>${items ? `<ul>${items}</ul>` : ''}${peutEtre}</section>`;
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
    const h = doc.createElement('h3');
    h.textContent = `Le Tour à ${nom}`;
    const paras = n.text.split(/\n\s*\n/).filter((x) => x.trim()).map((para) => {
      const pe = doc.createElement('p');
      pe.textContent = para.trim();
      return pe;
    });
    const meta = doc.createElement('p');
    meta.className = 'meta-line';
    meta.textContent = 'Rédigé avec de l\'IA';
    box.replaceChildren(h, ...paras, meta);
    return box;
  },

  rowHtml(r) {
    const dist = r.distance == null ? '—' : `${String(Math.round(r.distance * 10) / 10).replace('.', ',')} km`;
    const km = `${r.printed ? '' : '≈ '}${EF.dec(r.km)}`;
    const href = `/edition.html?annee=${encodeURIComponent(r.year)}&etape=${encodeURIComponent(r.stage)}`;
    return `<tr><td>${EF.esc(r.label)}${r.kind && r.kind !== 'ville' ? ` <span class="meta-line">(${EF.esc(r.kind)})</span>` : ''}</td>` +
      `<td>${EF.esc(dist)}</td><td>${EF.esc(r.year)}</td>` +
      `<td><a href="${EF.esc(href)}">${EF.esc(EF.etapeNom(r.stage))}</a>${r.route ? ` <span class="meta-line">${EF.esc(r.route)}</span>` : ''}</td>` +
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
  async function ajouterRecits(shown, lieux, t) {
    const ids = await chargerRecitsIdx();
    if (t !== jeton) return;
    const blocs = document.querySelectorAll('#passages-results .passage-lieu');
    let n = 0;
    shown.forEach((g, i) => {
      const id = lieux[i].places.map((p) => ids.get(EFPassages.cleLieu(p))).find(Boolean);
      if (!id || !blocs[i] || n++ >= MAX_RECITS) return;
      if (!textes.has(id)) textes.set(id, EF.api(`/api/passages/recit/${encodeURIComponent(id)}`).catch((e) => { textes.delete(id); throw e; }));
      textes.get(id).then((r) => {
        if (t !== jeton) return;
        const node = EFPassages.recitNode(document, g.label, r && r.recit);
        if (node) blocs[i].querySelector('p.meta-line').after(node);
      }).catch(() => {});
    });
  }

  // Communes traversées (story 49.8) : environ 2 Mo, demandés à la première
  // recherche seulement ; un échec laisse le reste de la page en place.
  let communesIdx = null;
  const MAX_COMMUNES = 30;
  let jetonCommunes = 0;
  async function montrerCommunes(choisir, lieux, rien) {
    const t = ++jetonCommunes;
    const dire = (x) => { document.getElementById('communes-statut').textContent = x; };
    const liste = document.getElementById('communes-liste');
    document.getElementById('communes').hidden = false;
    liste.innerHTML = '';
    dire('Recherche des communes traversées…');
    let idx;
    try {
      if (!communesIdx) communesIdx = EF.api('/api/communes-traversees').catch((e) => { communesIdx = null; throw e; });
      idx = await communesIdx;
    } catch (err) {
      if (t === jetonCommunes) dire(`Communes traversées indisponibles : ${err.message}`);
      return;
    }
    if (t !== jetonCommunes) return;
    const m = choisir(idx.communes);
    const vues = m.slice(0, MAX_COMMUNES);
    dire(m.length ? `${m.length} commune${m.length > 1 ? 's' : ''}${m.length > vues.length ? ` (${vues.length} premières affichées)` : ''}, sur ${idx.etapes.length} étapes tracées.`
      : idx.communes.length ? rien(idx.etapes.length) : 'Communes traversées pas encore calculées.');
    liste.innerHTML = vues.map((x) => EFPassages.communeHtml(idx, x, EFPassages.dejaVues(lieux, x.commune), index.stage_names)).join('');
  }

  function show(matches, what, all = false) {
    const lieux = EFPassages.regrouper(matches);
    const groups = EFPassages.groups(lieux, index.stage_names);
    const shown = all ? groups : groups.slice(0, MAX_LIEUX);
    const n = groups.reduce((t, g) => t + g.passages.length, 0);
    document.getElementById('passages-results').innerHTML = shown.map(EFPassages.groupHtml).join('');
    ajouterRecits(shown, lieux, ++jeton);
    const vide = document.getElementById('passages-vide');
    if (!groups.length) {
      // État vide utile (issue #696) : ce qui n'est pas couvert, et quoi faire.
      const y = index.years;
      const manque = EFPassages.nonCouvertes(y, 1903, y[y.length - 1]);
      status(`Aucun passage trouvé ${what} dans les étapes transcrites village par village.`);
      vide.innerHTML = `<p>Ce n'est pas la preuve qu'aucun Tour n'y est passé : ` +
        `${manque.length ? `les éditions ${EF.esc(manque.join(', '))} ne sont pas encore transcrites ici, ` : ''}` +
        'et seuls les lieux imprimés sur les profils officiels sont recensés (en 1947, 1948, 1949 et 1950 : ceux d\'un itinéraire publié par un site tiers).</p>' +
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

  // Villes-étapes depuis 1903 (issue #1126), demandées à la première
  // recherche par nom ; `q` vide efface.
  let villesIdx = null;
  let jetonVilles = 0;
  async function montrerVilles(q) {
    const t = ++jetonVilles;
    const zone = document.getElementById('passages-villes');
    zone.innerHTML = '';
    if (!q) return;
    try {
      if (!villesIdx) villesIdx = EF.api('/api/villes-etapes').catch((e) => { villesIdx = null; throw e; });
      const { villes } = await villesIdx;
      if (t === jetonVilles) zone.innerHTML = EFPassages.villesParNom(villes, q).map(EFPassages.villeHtml).join('');
    } catch (err) {
      if (t === jetonVilles) zone.innerHTML = `<p class="meta-line">Villes-étapes indisponibles : ${EF.esc(err.message)}</p>`;
    }
  }

  /** Lieux transcrits affichés d'emblée, dont les étapes ne se répètent pas. */
  const affiches = (m) => EFPassages.regrouper(m).slice(0, MAX_LIEUX).flatMap((x) => x.places);

  function chercher(q) {
    const m = EFPassages.byName(index.places, q);
    show(m, `pour « ${q.trim()} »`);
    montrerVilles(q);
    montrerCommunes((l) => EFPassages.communesParNom(l, q), affiches(m), () => 'Aucune commune de France métropolitaine ne porte ce nom.');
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
      chercher(q);
    });
    document.getElementById('btn-here').addEventListener('click', () => {
      if (!navigator.geolocation) return status('Ce navigateur ne donne pas la position de l’appareil.');
      status('Position en cours de lecture…');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const r = Number(document.getElementById('radius').value);
          adresser('');
          const { latitude, longitude } = pos.coords;
          const m = EFPassages.near(index.places, latitude, longitude, r);
          show(m, `à moins de ${r} km de votre position`);
          montrerVilles('');
          montrerCommunes((l) => EFPassages.communesPres(l, latitude, longitude, r), affiches(m),
            (n) => `Aucune des ${n} étapes tracées ne traverse, de façon sûre, une commune dont le centre est à moins de ${r} km.`);
        },
        (err) => status(`Position indisponible : ${err.message}`),
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 }
      );
    });
    const q = demande;
    if (q) {
      document.title = EFPassages.titre(q, TITRE);
      chercher(q);
    }
  });
}
