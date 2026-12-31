/* global EFProfile */
'use strict';
// Fiches de cols et frise 1903 → aujourd'hui (story 41.8, issue #643) : lit
// l'index des cols des itinéraires curés (GET /api/cols-history,
// data/cols-history.json sur le site statique). Une édition non curée n'est
// jamais présentée comme une absence du col.

const EFCol = {
  MAX_ROWS: 300,
  /** Passages minimum pour qu'un col ait une histoire (pipeline/textes.js,
   * PASSAGES_MIN_COL ; test/recitsCol.test.js vérifie l'égalité). */
  PASSAGES_MIN_HISTOIRE: 3,

  /** Histoire du col (issue #678) : texte seul (jamais innerHTML pour un
   * texte produit par un modèle), avertissement, section masquée sans texte
   * à jour. `doc` injectable pour les tests. */
  remplirHistoire(doc, n) {
    const box = doc.getElementById('col-histoire');
    if (!box) return;
    if (!n || typeof n.text !== 'string' || !n.text.trim()) { box.hidden = true; return; }
    const paras = n.text.split(/\n\s*\n/).filter((x) => x.trim()).map((para) => {
      const pe = doc.createElement('p');
      pe.textContent = para.trim();
      return pe;
    });
    doc.getElementById('col-histoire-texte').replaceChildren(...paras);
    doc.getElementById('col-histoire-meta').textContent =
      'Rédigé avec de l\'IA';
    box.hidden = false;
  },

  fold(s) {
    return (typeof EF !== 'undefined' && EF.plier ? EF : require('./common.js')).plier(s);
  },

  /** Formes d'un nom plié, élisions collées comprises (#1048). */
  formes(f) {
    return (typeof EF !== 'undefined' ? EF : require('./common.js')).elisions(f);
  },

  /** Cols dont le nom contient la recherche, du plus visité au moins visité (passages et arrivées). */
  search(cols, q) {
    const f = EFCol.fold(q);
    // Les autres libellés d'une fiche réunie se cherchent aussi (#921).
    const porte = (m, entier) => cols.filter((c) => [c.name, ...EFCol.autresNoms(c)].some((n) => EFCol.formes(EFCol.fold(n)).some((x) => ` ${x} `.includes(` ${m}${entier ? ' ' : ''}`))));
    const hit = f ? (typeof EF !== 'undefined' && EF.sansArticle ? EF : require('./common.js')).sansArticle(f, porte) : cols.slice();
    return hit.sort((a, b) => EFCol.venues(b) - EFCol.venues(a) || a.name.localeCompare(b.name, 'fr'));
  },

  /** Libellés des profils qui ne sont pas le nom de la fiche (issue #921 :
   * un lieu, une fiche) ; [] pour une fiche d'un seul nom. */
  autresNoms(col) {
    return Array.isArray(col.autres_noms) ? col.autres_noms : [];
  },

  autresNomsText(col) {
    const n = EFCol.autresNoms(col);
    const ou = EFCol.sansProfil(col) ? 'Aussi écrit' : 'Aussi imprimé sur les profils sous';
    return n.length ? `${ou} ${n.length > 1 ? 'les noms' : 'le nom'} ${n.map((x) => `« ${x} »`).join(', ')} : même lieu, une seule fiche.` : '';
  },

  /** Années tirées d'un itinéraire publié par un site tiers (règle 27). */
  anneesSansProfil() {
    return (typeof EF !== 'undefined' && EF.ANNEES_ITINERAIRE ? EF : require('./common.js')).ANNEES_ITINERAIRE;
  },

  /** Vrai si le col n'est connu que par ces années-là : aucun profil. */
  sansProfil(col) {
    const tous = [...(col.passages || []), ...(col.arrivees || [])];
    return tous.length > 0 && tous.every((p) => EFCol.anneesSansProfil().includes(Number(p.year)));
  },

  altitudesText(col) {
    const alt = EFCol.altitudes(col);
    if (EFCol.sansProfil(col)) return 'aucun profil (itinéraire publié par un site tiers, sans altitude)';
    return `altitude imprimée sur les profils : ${alt.length ? alt.map((a) => `${a} m`).join(', ') : 'non imprimée'}`;
  },

  /** Col connu seulement d'un itinéraire : les colonnes « Altitude
   * imprimée » et « Catégorie » seraient vides d'un bout à l'autre. */
  appliquerSource(table, col) {
    table.classList.toggle('sans-altitude', EFCol.sansProfil(col));
  },

  nonPlaceText(col) {
    return EFCol.sansProfil(col)
      ? 'Col non placé : un itinéraire publié par un site tiers le nomme, et le lieu reste à sourcer.'
      : 'Col non placé : son nom est imprimé sur le profil sans km propre, ou le lieu reste à sourcer.';
  },

  couvertureText(idx) {
    const tiers = idx.years.filter((y) => EFCol.anneesSansProfil().includes(Number(y)));
    const debut = tiers.length
      ? `Cols et côtes relevés dans les ${idx.years.length} éditions dont le parcours a été transcrit village par village, sur les profils (en ${(typeof EF !== 'undefined' && EF.listeAnnees ? EF : require('./common.js')).listeAnnees(tiers)}, faute de profils : dans un itinéraire publié par un site tiers) `
      : `Cols et côtes imprimés sur les profils des ${idx.years.length} éditions dont le parcours a été transcrit village par village `;
    return `${debut}(${idx.cols.length} cols et côtes). Les autres éditions ne sont pas couvertes.`;
  },

  /** Fiche d'un identifiant, y compris un ancien identifiant réuni à une
   * autre fiche : { col, ancien } ou null. */
  trouver(cols, id) {
    const col = cols.find((c) => c.id === id);
    if (col) return { col, ancien: false };
    const reunie = cols.find((c) => Array.isArray(c.alias) && c.alias.includes(id));
    return reunie ? { col: reunie, ancien: true } : null;
  },

  /** Arrivées d'étape jugées au nom du col (issue #919), à part des
   * passages relevés comme col ou côte ; [] pour un fichier d'avant. */
  arrivees(col) {
    return Array.isArray(col.arrivees) ? col.arrivees : [];
  },

  /** Toutes les arrivées d'étape : celles rangées à part, et les passages
   * relevés comme col au dernier point de l'étape (`arrivee`). */
  nbArrivees(col) {
    return EFCol.arrivees(col).length + col.passages.filter((p) => p.arrivee).length;
  },

  /** Passages relevés et arrivées d'étape, ensemble. */
  venues(col) {
    return col.passages.length + EFCol.arrivees(col).length;
  },

  /** Années de tous les passages et arrivées. */
  annees(col) {
    return [...col.passages, ...EFCol.arrivees(col)].map((p) => p.year);
  },

  /** « 4 passages relevés comme col et 29 arrivées d'étape » : les deux
   * nombres, jamais additionnés sans le dire. */
  comptesText(col) {
    const a = EFCol.nbArrivees(col);
    const n = EFCol.venues(col) - a;
    const quoi = col.kind === 'côte' ? 'côte' : 'col';
    const passages = `${n} passage${n > 1 ? 's' : ''} relevé${n > 1 ? 's' : ''} comme ${quoi}`;
    const arrivees = `${a} arrivée${a > 1 ? 's' : ''} d'étape`;
    if (!n && a) return arrivees;
    return a ? `${passages} et ${arrivees}` : passages;
  },

  /** Altitudes imprimées distinctes : la plus récente d'abord (issue #1109 :
   * le Galibier, 2556 m jusqu'en 1974, 2642 m aujourd'hui), puis de la plus
   * fréquente à la plus rare. */
  altitudes(col) {
    const n = new Map();
    let derniere = null;
    for (const p of [...col.passages, ...EFCol.arrivees(col)]) {
      if (p.altitude_m == null) continue;
      n.set(p.altitude_m, (n.get(p.altitude_m) || 0) + 1);
      if (!derniere || p.year >= derniere.year) derniere = p;
    }
    const recente = (a) => (a === derniere.altitude_m ? 1 : 0);
    return [...n.entries()].sort((a, b) => recente(b[0]) - recente(a[0]) || b[1] - a[1] || a[0] - b[0]).map(([a]) => a);
  },

  /** Altitude principale : le référentiel des cols, sinon la dernière
   * imprimée ; null si aucune. */
  altitude(col) {
    return col.altitude_ref_m ?? EFCol.altitudes(col)[0] ?? null;
  },

  /** Une case par année de first à last : franchi, curée sans le col,
   * non curée, sans Tour. */
  frise(col, idx) {
    const curated = new Set(idx.years);
    const noTour = new Set(idx.no_tour);
    const by = new Map();
    for (const p of [...col.passages, ...EFCol.arrivees(col).map((a) => ({ ...a, arrivee: true }))]) {
      if (!by.has(p.year)) by.set(p.year, []);
      by.get(p.year).push(p);
    }
    const out = [];
    for (let y = idx.first; y <= idx.last; y++) {
      let state = 'uncurated';
      if (noTour.has(y)) state = 'no-tour';
      else if (by.has(y)) state = 'crossed';
      else if (curated.has(y)) state = 'curated';
      out.push({ year: y, state, passages: by.get(y) || [] });
    }
    return out;
  },

  STATE_TEXT: {
    crossed: 'col franchi',
    curated: 'édition curée, col non franchi',
    uncurated: 'édition pas encore curée : passage inconnu',
    'no-tour': 'pas de Tour',
  },
  STATE_GLYPH: { crossed: '▲', curated: '·', uncurated: '?', 'no-tour': '×' },

  /** Catégorie imprimée : « HC », « 1re », « 2e »… */
  catText(c) {
    return c === 'HC' ? 'HC' : c === '1' ? '1re' : `${c}e`;
  },

  kmText(p) {
    return `${p.km_printed ? '' : '≈ '}${EF.dec(p.km)}`;
  },

  summary(col, idx) {
    const cells = EFCol.frise(col, idx);
    const crossed = cells.filter((c) => c.state === 'crossed').length;
    const curated = cells.filter((c) => c.state === 'crossed' || c.state === 'curated').length;
    const unknown = cells.filter((c) => c.state === 'uncurated').length;
    return `${EFCol.nbArrivees(col) ? 'Passage ou arrivée d\'étape' : 'Passage'} lors de ${crossed} édition${crossed > 1 ? 's' : ''} sur les ${curated} éditions transcrites (${idx.years[0]} à ${idx.last}) ; ` +
      `${unknown} édition${unknown > 1 ? 's' : ''} depuis ${idx.first} pas encore transcrite${unknown > 1 ? 's' : ''} : le Tour a pu y passer.`;
  },

  cellHtml(c) {
    const extra = c.passages.length ? ` (${c.passages.map((p) => `${EF.etapeBas(p.stage)}, ${p.arrivee ? 'arrivée' : `km ${EFCol.kmText(p)}`}`).join(' ; ')})` : '';
    // Année sans passage relevé comme col : c'est une arrivée d'étape (#919).
    const quoi = c.state === 'crossed' && c.passages.length && c.passages.every((p) => p.arrivee) ? 'arrivée d\'étape' : EFCol.STATE_TEXT[c.state];
    const label = `${c.year} : ${quoi}${extra}`;
    const inner = `<span aria-hidden="true">${EFCol.STATE_GLYPH[c.state]}</span><span class="sr-only">${EF.esc(label)}</span>`;
    // Une case franchie mène à l'étape (la première si plusieurs) — issue #697.
    if (c.state === 'crossed' && c.passages.length) {
      const p = c.passages[0];
      const href = `edition.html?annee=${encodeURIComponent(p.year)}&etape=${encodeURIComponent(p.stage)}`;
      return `<li class="frise-cell ${c.state}" title="${EF.esc(label)}"><a href="${EF.esc(href)}">${inner}</a></li>`;
    }
    return `<li class="frise-cell ${c.state}" title="${EF.esc(label)}">${inner}</li>`;
  },

  /** Frise par décennie, chacune précédée de son année de début. */
  friseHtml(cells) {
    const by = new Map();
    for (const c of cells) {
      const d = Math.floor(c.year / 10) * 10;
      if (!by.has(d)) by.set(d, []);
      by.get(d).push(c);
    }
    return [...by.entries()].map(([d, cs]) =>
      `<li class="frise-decade"><span class="frise-label" aria-hidden="true">${EF.esc(d)}</span>` +
      `<ol class="frise-years">${cs.map(EFCol.cellHtml).join('')}</ol></li>`).join('');
  },

  /** Classements de la liste (story 49.9) : rang du critère dans un versant
   * [longueur, pente, dureté]. */
  TRIS: { durete: 2, longueur: 0, pente: 1 },
  /** Versant d'un col qui répond au classement : le plus long pour « les
   * plus longs »… et le plus dur sans classement par montée. */
  versantPour(c, tri) {
    const k = Object.prototype.hasOwnProperty.call(EFCol.TRIS, tri) ? EFCol.TRIS[tri] : 2;
    return Array.isArray(c.montees) && c.montees.length ? c.montees.reduce((a, b) => (b[k] > a[k] ? b : a)) : null;
  },
  /** Un classement par montée ne garde que les cols qui en ont une. */
  trier(cols, tri) {
    if (!Object.prototype.hasOwnProperty.call(EFCol.TRIS, tri)) return cols;
    const k = EFCol.TRIS[tri];
    return cols.filter((c) => EFCol.versantPour(c, tri))
      .sort((a, b) => EFCol.versantPour(b, tri)[k] - EFCol.versantPour(a, tri)[k]);
  },

  rowHtml(c, tri) {
    const v = EFCol.versantPour(c, tri);
    const ys = EFCol.annees(c);
    const alt = EFCol.altitude(c);
    const a = EFCol.nbArrivees(c);
    // Autres libellés d'une fiche réunie : la recherche les trouve, la
    // ligne dit lesquels (issue #921).
    const n = EFCol.autresNoms(c);
    const aussi = n.length ? ` <span class="meta-line">aussi « ${n.slice(0, 2).map(EF.esc).join(' », « ')} »${n.length > 2 ? '…' : ''}</span>` : '';
    return `<tr><td><a href="/col.html?id=${encodeURIComponent(c.id)}">${EF.esc(c.name)}</a>${aussi}</td>` +
      `<td>${alt != null ? `${EF.esc(alt)} m` : '—'}</td><td>${EFCol.venues(c)}${a ? ` <span class="meta-line">${a === EFCol.venues(c) ? (a > 1 ? 'toutes des arrivées' : 'une arrivée') : `dont ${a} arrivée${a > 1 ? 's' : ''}`}</span>` : ''}</td>` +
      `<td>${v ? `${EF.dec(v[0])}\u00a0km à ${EF.dec(v[1])}\u00a0%` : '—'}</td>` +
      `<td>${EF.esc(Math.min(...ys))}</td><td>${EF.esc(Math.max(...ys))}</td></tr>`;
  },

  /** Nom commun en tête d'un lieu (« Lac d'Alfeld ») et son article ; suivi
   * d'une espace : « Pont-de-Frappe » est une commune. */
  ARTICLES: { col: 'le', lac: 'le', pont: 'le', barrage: 'le', chalet: 'le', palais: 'le', passage: 'le', saut: 'le', 'côte': 'la', 'stèle': 'la' },

  /** « le col du Lautaret », « Laruns » : un lieu dans une phrase (#1109). */
  lieuPhrase(nom) {
    const m = String(nom).match(/^(\S+)( .+)$/);
    const mot = m ? m[1].toLowerCase() : '';
    return Object.prototype.hasOwnProperty.call(EFCol.ARTICLES, mot) ? `${EFCol.ARTICLES[mot]} ${mot}${m[2]}` : String(nom);
  },

  /** Titre d'un versant : « Depuis Laruns », « Par le col du Lautaret ». */
  versantTitre(v, n) {
    if (v.depuis) return `Depuis ${EFCol.lieuPhrase(v.depuis)}`;
    if (v.par) return `Par ${EFCol.lieuPhrase(v.par)}`;
    if (v.apres) return `En enchaînant après : ${v.apres}`;
    return n > 1 ? 'Autre versant' : 'Versant emprunté par le Tour';
  },

  /** Montée en clair, sous le titre et pour les lecteurs d'écran. */
  versantTexte(v) {
    // Espace insécable : un nombre ne se sépare pas de son unité.
    const u = (n, unite) => `${n}\u00a0${unite}`;
    return `${u(EF.dec(v.longueur_km), 'km')} à ${u(EF.dec(v.pente_moyenne), '%')} de moyenne, de ${v.pied_m} à ${u(v.sommet_m, 'm')} ` +
      `(${u(v.denivele_m, 'm')} de dénivelé) ; km le plus raide à ${u(EF.dec(v.pente_max_km), '%')}.`;
  },

  /** Côte au format de EFProfile.renderClimbSVG : un bloc par km. */
  versantCote(v, nom) {
    const n = v.alts.length - 1;
    const total = v.longueur_km * 1000;
    return {
      name: nom, length_km: v.longueur_km, avg_gradient: v.pente_moyenne, max_gradient: v.pente_max_km,
      category: v.categorie, start_ele_m: v.pied_m, summit_ele_m: v.sommet_m,
      km_blocks: v.alts.slice(1).map((a, i) => {
        const toM = i === n - 1 ? total : (i + 1) * 1000;
        return { fromM: i * 1000, toM, ele0: v.alts[i], ele1: a, gradient: ((a - v.alts[i]) / (toM - i * 1000)) * 100 };
      }),
    };
  },

  /** Un versant : titre, chiffres, étapes qui l'ont emprunté. Le dessin est
   * posé à part, à la largeur réelle. */
  versantHtml(v, n) {
    const etapes = v.passages.map((p) => `<a href="${EF.esc(`/edition.html?annee=${encodeURIComponent(p.year)}&etape=${encodeURIComponent(p.stage)}`)}">${EF.esc(p.year)}, ${EF.esc(EF.etapeBas(p.stage))}</a>`).join(' · ');
    return `<div class="versant"><h3>${EF.esc(EFCol.versantTitre(v, n))}</h3><p>${EF.esc(EFCol.versantTexte(v))}</p>` +
      `<div class="versant-profil"></div><p class="meta-line">Étapes tracées par ce versant : ${etapes}.</p></div>`;
  },

  /** Cellule « Premier au sommet » : seulement si la source le donne. */
  premierHtml(p) {
    const q = p.premier_au_sommet;
    if (!q || !/^https:\/\//.test(q.source || '')) return '—';
    return `<a href="${EF.esc(q.source)}">${EF.esc(q.nom)} (${EF.esc(q.pays)})</a>`;
  },

  /** Ligne d'une arrivée d'étape : pas de km de passage (c'est la fin de
   * l'étape) ; altitude et catégorie quand le profil les imprime. */
  arriveeHtml(p, avecPremier = false) {
    const href = `/edition.html?annee=${encodeURIComponent(p.year)}&etape=${encodeURIComponent(p.stage)}`;
    return `<tr><td>${EF.esc(p.year)}</td><td><a href="${EF.esc(href)}">${EF.esc(EF.etapeNom(p.stage))}</a></td>${avecPremier ? '<td>—</td>' : ''}` +
      `<td>arrivée de l'étape</td><td>${p.altitude_m != null ? `${EF.esc(p.altitude_m)} m` : '—'}</td>` +
      `<td>${p.category ? EF.esc(EFCol.catText(p.category)) : '—'}</td></tr>`;
  },

  /** Passages et arrivées dans l'ordre des éditions. */
  lignesHtml(col, avecPremier = false) {
    const ordre = (k) => { const m = String(k).match(/^(\d+)(.*)$/); return m ? [Number(m[1]), m[2]] : [1e9, String(k)]; };
    return [...col.passages.map((p) => ({ p, html: EFCol.passageHtml(p, avecPremier) })),
      ...EFCol.arrivees(col).map((p) => ({ p, html: EFCol.arriveeHtml(p, avecPremier) }))]
      .sort((x, y) => x.p.year - y.p.year || ordre(x.p.stage)[0] - ordre(y.p.stage)[0] || (ordre(x.p.stage)[1] < ordre(y.p.stage)[1] ? -1 : 1))
      .map((x) => x.html).join('');
  },

  passageHtml(p, avecPremier = false) {
    const href = `/edition.html?annee=${encodeURIComponent(p.year)}&etape=${encodeURIComponent(p.stage)}`;
    // Libellé du profil quand il n'est pas le nom de la fiche (#921).
    const sous = p.label ? ` <span class="meta-line col-sous">« ${EF.esc(p.label)} »</span>` : '';
    return `<tr><td>${EF.esc(p.year)}</td><td><a href="${EF.esc(href)}">${EF.esc(EF.etapeNom(p.stage))}</a>${sous}</td>${avecPremier ? `<td>${EFCol.premierHtml(p)}</td>` : ''}` +
      `<td>${p.arrivee ? 'arrivée de l\'étape' : EF.esc(EFCol.kmText(p))}</td><td>${p.altitude_m != null ? `${EF.esc(p.altitude_m)} m` : '—'}</td>` +
      `<td>${p.category ? EF.esc(EFCol.catText(p.category)) : '—'}</td></tr>`;
  },
};

if (typeof module !== 'undefined') module.exports = EFCol;

if (typeof document !== 'undefined') {
  const status = (t) => { document.getElementById('col-status').textContent = t; };

  function showList(idx, q) {
    const tri = document.getElementById('col-tri').value;
    const rows = EFCol.trier(EFCol.search(idx.cols, q), tri);
    const shown = rows.slice(0, EFCol.MAX_ROWS);
    document.querySelector('#col-list-table tbody').innerHTML = shown.map((c) => EFCol.rowHtml(c, tri)).join('');
    EF.labelCells(document.getElementById('col-list-table')); // colonnes .num (issue #706)
    status(rows.length
      ? `${rows.length} col${rows.length > 1 ? 's' : ''} ou côte${rows.length > 1 ? 's' : ''}${rows.length > shown.length ? ` (${shown.length} premiers affichés${tri === 'venues' ? ", du plus visité au moins visité, passages et arrivées d'étape réunis" : ''})` : ''}${tri === 'venues' ? '' : ', parmi ceux dont la montée est connue'}.`
      : tri !== 'venues' ? 'Aucun col ou côte de ce nom dont la montée soit connue.' : 'Aucun col ou côte de ce nom dans les étapes curées — ce n\'est pas la preuve qu\'il n\'a jamais été franchi.');
  }

  /** Montées du col : le texte d'abord, puis un profil par versant à la
   * largeur de la page, redessiné quand elle change. */
  function montrerMontees(col, versants) {
    const liste = document.getElementById('col-montees-liste');
    if (!Array.isArray(versants) || !versants.length) return;
    liste.innerHTML = versants.map((v) => EFCol.versantHtml(v, versants.length)).join('');
    document.getElementById('col-montees-titre').textContent = versants.length > 1 ? 'Les montées' : 'La montée';
    document.getElementById('col-montees').hidden = false;
    const dessiner = () => liste.querySelectorAll('.versant-profil').forEach((boite, i) => {
      boite.innerHTML = EFProfile.renderClimbSVG(EFCol.versantCote(versants[i], col.name), { width: EFProfile.responsiveWidth(boite.clientWidth, 1000), height: 260 });
    });
    dessiner();
    let attente = null;
    window.addEventListener('resize', () => { clearTimeout(attente); attente = setTimeout(dessiner, 150); });
  }

  function showSheet(idx, col) {
    document.title = `ÉtapeForge — ${col.name}`;
    document.getElementById('col-title').textContent = col.name;
    const alt = EFCol.altitudes(col);
    const ys = EFCol.annees(col);
    document.getElementById('col-facts').textContent =
      `${col.kind === 'côte' ? 'Côte' : 'Col'} — ${EFCol.altitude(col) !== (alt[0] ?? null) ? `altitude : ${EFCol.altitude(col)} m (référentiel des cols) ; ` : ''}${EFCol.altitudesText(col)} ; ` +
      `${EFCol.comptesText(col)} dans les étapes transcrites, ${Math.min(...ys) === Math.max(...ys) ? `en ${Math.min(...ys)}` : `de ${Math.min(...ys)} à ${Math.max(...ys)}`}.`;
    const autres = document.getElementById('col-autres-noms');
    autres.textContent = EFCol.autresNomsText(col);
    // Page complète du col, lisible sans script (story 50.1).
    EF.pageLisible(document, `partage/col-${col.id}.html`, document.getElementById('col-facts'));
    autres.hidden = !autres.textContent;
    document.getElementById('frise-summary').textContent = EFCol.summary(col, idx);
    EFCol.remplirHistoire(document, null);
    if (col.passages.length >= EFCol.PASSAGES_MIN_HISTOIRE) {
      // Sans texte ou fichier absent : la section reste masquée.
      EF.api(`/api/cols-history/${encodeURIComponent(col.id)}/recit`)
        .then((r) => EFCol.remplirHistoire(document, r && r.recit))
        .catch(() => {});
    }
    if (col.montees) {
      EF.api(`/api/cols-history/${encodeURIComponent(col.id)}/montees`)
        .then((r) => montrerMontees(col, r && r.versants))
        .catch(() => {});
    }
    document.getElementById('frise').innerHTML = EFCol.friseHtml(EFCol.frise(col, idx));
    // Colonne « Premier au sommet » seulement si une valeur sourcée existe ;
    // juste après l'étape : en dernier, un téléphone la cachait (issue #1010).
    const avecPremier = col.passages.some((p) => p.premier_au_sommet);
    const entete = document.querySelector('#col-passages thead tr');
    const th = entete.querySelector('.col-premier');
    if (th) th.remove();
    if (avecPremier) entete.children[1].insertAdjacentHTML('afterend', '<th class="col-premier">Premier au sommet</th>');
    document.getElementById('col-premier-note').hidden = !avecPremier;
    document.querySelector('#col-passages tbody').innerHTML = EFCol.lignesHtml(col, avecPremier);
    document.getElementById('col-arrivees-note').hidden = !EFCol.nbArrivees(col);
    EF.labelCells(document.getElementById('col-passages')); // colonnes .num (issue #706)
    EFCol.appliquerSource(document.getElementById('col-passages'), col);
    const box = document.getElementById('col-map-box');
    if (col.lat == null) {
      box.innerHTML = `<h2>Position</h2><p class="meta-line">${col.at_village
        ? 'Côte placée au village éponyme, pas sur la route : pas de position propre sur la carte.'
        : EFCol.nonPlaceText(col)}${EF.aide('place')}</p>`;
      return;
    }
    const map = L.map('map');
    EF.addBaseLayers(map, 0, 0);
    L.circleMarker([col.lat, col.lon], { radius: 8, color: '#141414', fillColor: '#ffd320', fillOpacity: 1, weight: 2 })
      // Nom affiché en permanence (issue #704 : pastille jaune sans libellé).
      .bindTooltip(EF.esc(col.name), { permanent: true, direction: 'top', offset: [0, -10], className: 'col-etiquette' }).addTo(map);
    map.setView([col.lat, col.lon], 11);
  }

  document.addEventListener('DOMContentLoaded', async () => {
    await EF.initChrome('col');
    let idx;
    try {
      idx = await EF.api('/api/cols-history');
    } catch (err) {
      status(`Index indisponible : ${err.message}`);
      return;
    }
    document.getElementById('col-coverage').textContent = EFCol.couvertureText(idx);
    // Avant l'affichage : la liste sort aussi pour un identifiant inconnu.
    document.getElementById('col-tri').addEventListener('change', () => showList(idx, document.getElementById('col-q').value));
    document.getElementById('col-form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      showList(idx, document.getElementById('col-q').value);
    });
    const id = EF.qs('id');
    if (id) {
      const trouve = EFCol.trouver(idx.cols, id);
      if (trouve) {
        const { col } = trouve;
        // Ancienne adresse d'une fiche réunie : l'adresse devient celle de
        // la fiche, sans rechargement.
        if (trouve.ancien) window.history.replaceState(null, '', `${window.location.pathname}?id=${encodeURIComponent(col.id)}`);
        document.getElementById('col-sheet').hidden = false;
        showSheet(idx, col);
      } else {
        document.getElementById('col-list').hidden = false;
        showList(idx, '');
        // Après showList, qui écrit son compte au même endroit : posé avant,
        // l'avertissement n'était jamais lu (story 49.18).
        const compte = document.getElementById('col-status').textContent;
        status(`Aucun col à l'adresse « ${id} » : voici la liste. ${compte}`);
      }
    } else {
      document.getElementById('col-list').hidden = false;
      const q = EF.qs('q') || '';
      document.getElementById('col-q').value = q;
      showList(idx, q);
    }
    document.getElementById('col-main').dataset.ready = '1';
  });
}
