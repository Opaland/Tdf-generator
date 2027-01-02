'use strict';
// Utilitaires partagés du frontend : appels API, barre de navigation, attributions.

const EF = {
  // Délai par défaut avant abandon d'un appel qui ne répond pas — sans lui,
  // un serveur planté/injoignable en cours de requête laissait l'appelant
  // en attente indéfiniment (bouton bloqué sur « … », aucune erreur jamais
  // affichée). Dépassable par appel (`timeoutMs`) pour les routes qui font
  // elles-mêmes un aller-retour réseau externe plus long (import d'édition,
  // import par lien) — voir leurs appels dans archives.js/traces.js.
  DEFAULT_TIMEOUT_MS: 20000,

  async api(path, opts) {
    if (window.EF_STATIC) return EF.staticApi(path, opts);
    const { timeoutMs = EF.DEFAULT_TIMEOUT_MS, ...fetchOpts } = opts || {};
    const controller = new AbortController();
    const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;
    let res;
    try {
      res = await fetch(path, {
        headers: { 'Content-Type': 'application/json' },
        ...fetchOpts,
        body: fetchOpts.body != null ? JSON.stringify(fetchOpts.body) : undefined,
        signal: controller.signal,
      });
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error(`Le serveur ne répond pas (délai de ${Math.round(timeoutMs / 1000)} s dépassé)`, { cause: err });
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      let data = null;
      try { data = await res.json(); msg = data.error || msg; } catch { /* texte brut */ }
      // status/data : un appelant qui distingue un cas attendu (409 du
      // réimport d'une édition déjà générée) lit le code et le corps.
      throw Object.assign(new Error(msg), { status: res.status, data });
    }
    return res.json();
  },

  /**
   * Liens de la barre de navigation (issue #693) : cinq entrées publiques,
   * une par tâche du visiteur ; le logo mène à l'accueil. L'éditeur et « Mes
   * traces » restent des outils locaux (décision 41.2), jamais publiés : ils
   * forment le groupe « outil », en tête de la navigation locale. Les autres
   * pages (carte globale, catalogue, comparateur, archives, cartes et
   * chiffres) s'ouvrent depuis « Explorer ».
   */
  navLinks(isStatic) {
    const publics = [
      { href: '/edition.html', nav: 'edition', label: 'Éditions' },
      { href: '/col.html', nav: 'col', label: 'Cols' },
      { href: '/passages.html', nav: 'passages', label: 'Chez moi' },
      { href: '/explorer.html', nav: 'explorer', label: 'Explorer' },
      { href: '/methode.html', nav: 'methode', label: 'Méthode' },
    ];
    if (isStatic) return publics;
    return [
      { href: '/', nav: 'editeur', label: "Éditeur d'étape", outil: true },
      { href: '/traces.html', nav: 'traces', label: 'Mes traces', outil: true },
      ...publics,
    ];
  },

  /** Pages rangées sous « Explorer » : leur entrée de menu est celle-là. */
  NAV_EXPLORER: ['tour', 'cols', 'compare', 'archives', 'premieres', 'villes', 'coureurs', 'femmes', 'chiffres', 'departements', 'toit', 'victoires', 'ensemble'],

  /** Entrée de menu à marquer pour une page. Sur le site public, la fiche
   * d'étape (« editeur » en local) est une page de tracé reconstitué. */
  navActive(page, isStatic) {
    if (EF.NAV_EXPLORER.includes(page) || (isStatic && page === 'editeur')) return 'explorer';
    return page;
  },

  /**
   * Pied de page : sources des données sur chaque page ; sur le site public,
   * la mention d'indépendance vis-à-vis d'ASO (étude du 10/11/2026, § 5) et
   * le lien vers le code, au lieu du diagnostic des API, qui reste local.
   */
  footerHtml(st, isStatic) {
    const sources = EF.esc(st.attributions);
    const version = st.version
      ? ` · <button type="button" class="version-btn" aria-expanded="false">version ${EF.esc(st.version)}</button>` : '';
    return (isStatic
      ? `${sources} · Site indépendant, non affilié à ASO ni au Tour de France. · ` +
        '<a href="methode.html">méthode et glossaire</a> · ' +
        '<a href="https://github.com/Opaland/Tdf-generator/blob/main/NOTICE.md">sources et licences</a> · ' +
        '<a href="https://github.com/Opaland/Tdf-generator">code source (MIT)</a>'
      : `${sources} · <a href="/methode.html">méthode et glossaire</a> · <a href="/diag.html">diagnostic APIs</a>`) + version;
  },

  /** Les 3 points d'une version (release-notes.json), '' si inconnue. */
  resumeVersionHtml(notes, version) {
    const n = (Array.isArray(notes) ? notes : []).find((x) => x && x.version === version);
    if (!n || !Array.isArray(n.resume) || !n.resume.length) return '';
    return `<p><b>Version ${EF.esc(n.version)}</b></p><ul>${n.resume.map((p) => `<li>${EF.esc(p)}</li>`).join('')}</ul>`;
  },

  /** Au clic sur le numéro de version : son mini changelog, puis refermé. */
  brancherVersion(footer, version) {
    const b = footer.querySelector('.version-btn');
    if (!b) return;
    let box = null;
    // aria-controls ne désigne que la boîte ouverte : refermée, elle n'existe plus.
    const fermer = () => { box.remove(); box = null; b.setAttribute('aria-expanded', 'false'); b.removeAttribute('aria-controls'); };
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !box) return;
      fermer();
      b.focus();
    });
    b.addEventListener('click', async () => {
      if (box) { fermer(); return; }
      box = document.createElement('div');
      box.className = 'version-notes';
      box.id = 'version-notes';
      box.setAttribute('role', 'status');
      footer.appendChild(box);
      b.setAttribute('aria-controls', box.id);
      b.setAttribute('aria-expanded', 'true');
      let html = '';
      try {
        html = EF.resumeVersionHtml(await (await fetch('release-notes.json')).json(), version);
      } catch { /* non essentiel */ }
      if (box) box.innerHTML = html || '<p>Changelog indisponible.</p>';
    });
  },

  /**
   * Méthode et glossaire (issue #702) : source unique des définitions, lue
   * par methode.html et par chaque bouton « ? » (EF.aide). Une seule
   * définition par terme, en particulier de l'écart, qui en avait trois.
   */
  /** Éditions transcrites d'un itinéraire publié par un site tiers, faute de
   * profil (CURATION-REGLES, règle 27). Un test les compare à la donnée. */
  ANNEES_ITINERAIRE: [1947, 1948, 1949, 1950],

  /** « 1947, 1948, 1949 et 1950 », « 1949, 1950 et 1951 ». */
  listeAnnees(annees) {
    const a = [...annees].map(String);
    return a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} et ${a[a.length - 1]}`;
  },

  /** D'où vient une étape : « profil », ou « itinéraire » d'un site tiers. */
  motSource(etape) {
    return etape && etape.source_kind === 'itineraire'
      ? { tiers: true, le: 'l\'itinéraire', du: 'de l\'itinéraire', au: 'à l\'itinéraire' }
      : { tiers: false, le: 'le profil', du: 'du profil', au: 'au profil' };
  },

  GLOSSAIRE: [
    { id: 'sources', terme: 'Sources', def: "Liste des étapes, villes, distances et dates : Wikipédia (CC BY-SA), recoupée avec bikeraceinfo.com. Villages, cols et km de passage : transcrits à la main des profils officiels publiés (Dico du Tour, cités par lien) ; pour 1947, 1948, 1949 et 1950, faute de profils, d'un itinéraire publié par un site tiers (memoireducyclisme.fr, cité par lien), sans altitude. Fonds de carte, géocodage et altitudes : IGN Géoplateforme (RGE ALTI) en France, OpenStreetMap et EU-DEM ailleurs. Routage : BRouter, repli OSRM." },
    { id: 'reconstitution', terme: 'Reconstitution', def: "Tracé d'une étape historique recalculé sur le réseau routier actuel entre ses villes, géocodées. Les routes ont changé depuis : la reconstitution donne l'allure de l'étape, pas le chemin exact emprunté. Pour un parcours annoncé (course à venir), la même méthode relie les seuls départ et arrivée." },
    { id: 'itineraire', terme: 'Itinéraire village par village', def: "Points de passage imprimés sur le profil officiel d'une étape (en 1947, 1948, 1949 et 1950 : donnés par l'itinéraire publié par un site tiers) : villes, côtes, cols, km, transcrits et placés à la main sur la carte. Il est plus fidèle que la reconstitution mais pas toujours complet." },
    { id: 'trace', terme: 'Tracé routé', def: "Route calculée par BRouter entre les lieux placés de l'itinéraire village par village, sur le réseau d'aujourd'hui (OpenStreetMap), avec le relief du modèle de terrain SRTM. Elle relie les lieux placés ; entre deux lieux c'est le choix du routeur (route des vélos, ou celle des voitures, hors autoroute et voie express, quand elle est plus proche du km imprimé), pas un fait historique : les routes ont changé, et le tracé officiel de l'époque n'est pas connu au mètre. Un lieu non placé n'est pas relié : la légende de la carte le nomme, et rien ne dit que le tracé y passe. En pointillé : un tronçon routé en voiture faute de mieux, dont la longueur contredit le km imprimé, ou qui enjambe un col ou une côte non placé. Le circuit final d'une étape n'est pas tracé, et une étape dont le tracé s'écarte en bloc des km imprimés (moins de 70 % ou plus de 140 %), ou qui laisse plus de 100 km à vol d'oiseau sans lieu placé, garde ses lignes droites." },
    { id: 'ecart', terme: 'Écart et tolérance', def: "Écart = (km mesurés sur la route − km de référence) ÷ km de référence, en %. Positif : la route est plus longue. La référence est la distance officielle de l'étape (fiche d'étape ; la distance annoncée pour une course à venir) ou, pour l'itinéraire village par village, les km imprimés sur le profil (en 1947, 1948, 1949 et 1950 : ceux de l'itinéraire publié par un site tiers), sur la seule part contrôlée. Tolérance : ±5 %. Dès qu'une étape est contrôlée, son écart est affiché, même hors tolérance." },
    { id: 'couverture', terme: 'Couverture', def: "Part de la distance de l'étape où l'itinéraire a pu être contrôlé par routage entre points placés (les circuits d'arrivée, qui ne se routent pas d'un point au suivant, en sont exclus). Une couverture faible veut dire que l'écart ne porte que sur un morceau de l'étape ; sous 50 %, l'étape est dite non contrôlée." },
    { id: 'approx', terme: '« ≈ » et « ? »', def: "« ≈ » : km non imprimé sous le nom sur le profil (mesuré à l'échelle, porté par une graduation ou illisible ; en 1947, 1948, 1949 et 1950 : km corrigé ou absent de l'itinéraire). « ? » : altitude imprimée peu lisible." },
    { id: 'place', terme: 'Point placé', def: "Point de l'itinéraire porté sur la carte à sa position propre. Ne sont pas placés : une côte rattachée au village dont elle porte le nom (pas sur la route), un nom imprimé sans km propre, un lieu encore à sourcer. Un point non placé reste dans la liste ; il coupe la ligne droite sur la carte, et le tracé routé, quand il existe, l'enjambe sans y passer forcément." },
    { id: 'categorie-imprimee', terme: 'Catégorie imprimée', def: "Catégorie d'un col ou d'une côte telle qu'elle est imprimée sur le profil officiel de l'étape, pour cette édition-là (aucune en 1947, 1948, 1949 ni 1950 : l'itinéraire publié par un site tiers n'en donne pas). Elle n'est pas recalculée : un même col a pu changer de catégorie d'une édition à l'autre." },
    { id: 'categories', terme: 'Catégories HC, 1 à 4 (calculées)', def: "Difficulté d'une côte détectée sur le profil reconstitué, de 4 (la plus facile) à HC (hors catégorie), d'après son score : HC au-delà de 80, 1re au-delà de 32, 2e au-delà de 16, 3e au-delà de 6, 4e sinon. C'est une approximation du classement de l'organisateur, pas sa reconstruction." },
    { id: 'score', terme: 'Score de côte', def: "Longueur (km) × pente moyenne (%). Plus il est élevé, plus la côte est longue et/ou raide. Il fixe la catégorie." },
    { id: 'fiets', terme: 'Indice FIETS', def: "Autre mesure de la difficulté d'une montée : H² ÷ (D × 10), plus (sommet − 1000) ÷ 1000 au-dessus de 1000 m, avec H le dénivelé et D la distance en mètres. Forme donnée par Runalyze ; le bonus d'altitude varie selon les sources." },
    { id: 'recits', terme: 'Récits rédigés par Claude', def: "Courts récits d'étape, d'édition, de col, de commune ou de comparaison entre éditions rédigés par Claude, un modèle d'IA, à partir des seuls faits du profil historique, en amont de la publication. Contrôle automatique avant publication : chaque nombre doit être un fait de même nature (km, altitude, catégorie, date) et chaque nom propre doit figurer dans les faits ; un nombre peut toutefois être rattaché au mauvais lieu. Le site n'appelle jamais Claude." },
  ],
  glossaire(id) {
    return EF.GLOSSAIRE.find((g) => g.id === id) || null;
  },
  _aideN: 0,
  /** Bouton « ? » d'un terme : bulle au toucher comme à la souris et au
   * clavier (pas de `title` seul), lien vers sa section de methode.html. */
  aide(id) {
    const g = EF.glossaire(id);
    if (!g) return '';
    const n = `aide-${id}-${++EF._aideN}`;
    return `<button type="button" class="aide" aria-expanded="false" aria-controls="${n}" aria-label="Définition : ${EF.esc(g.terme)}">?</button>` +
      `<span class="aide-bulle" id="${n}" role="note" hidden>${EF.esc(g.def)} <a href="methode.html#${EF.esc(id)}">Méthode et glossaire</a></span>`;
  },
  /** Remplace chaque <span data-aide="terme"> d'une page par son bouton, et
   * installe une fois l'ouverture des bulles (délégation : vaut aussi pour
   * les boutons ajoutés plus tard par le JS de la page). */
  poserAides(root) {
    const doc = root ? root.ownerDocument || root : document;
    for (const el of (root || doc).querySelectorAll('[data-aide]:empty')) el.innerHTML = EF.aide(el.dataset.aide);
    if (doc._aidesActives) return;
    doc._aidesActives = true;
    const fermer = (sauf) => {
      for (const b of doc.querySelectorAll('.aide[aria-expanded="true"]')) {
        if (b === sauf) continue;
        b.setAttribute('aria-expanded', 'false');
        const bulle = doc.getElementById(b.getAttribute('aria-controls'));
        if (bulle) bulle.hidden = true;
      }
    };
    doc.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('.aide');
      if (!b) { if (!e.target.closest || !e.target.closest('.aide-bulle')) fermer(); return; }
      e.preventDefault();
      e.stopPropagation(); // une ligne dépliable ou un en-tête triable ne réagit pas
      const ouvrir = b.getAttribute('aria-expanded') !== 'true';
      fermer(b);
      b.setAttribute('aria-expanded', String(ouvrir));
      const bulle = doc.getElementById(b.getAttribute('aria-controls'));
      if (bulle) bulle.hidden = !ouvrir;
    }, true);
    doc.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const ouvert = doc.querySelector('.aide[aria-expanded="true"]');
      if (!ouvert) return;
      fermer();
      ouvert.focus();
    });
  },

  // Mode « démo statique » (GitHub Pages) : les lectures sont servies par des
  // fichiers JSON pré-générés dans data/ ; toute écriture est refusée.
  STATIC_MSG:
    'Site public en lecture seule — pour créer vos propres étapes, voir « Créer ses étapes » en bas de l\'accueil.',
  async staticApi(path, opts) {
    if (opts && opts.method && opts.method.toUpperCase() !== 'GET') {
      throw new Error(EF.STATIC_MSG);
    }
    const p = String(path).replace(/^\//, '').split('?')[0];
    let m;
    let file = null;
    if (p === 'api/status') file = 'data/status.json';
    else if (p === 'api/stages') file = 'data/stages.json';
    else if ((m = p.match(/^api\/stages\/(\d+)(\/export\.json)?$/))) file = `data/stage-${m[1]}.json`;
    // Récit (#671) : fichier à part, écrit par build-site seulement s'il existe.
    else if ((m = p.match(/^api\/stages\/(\d+)\/recit$/))) file = `data/recit-${m[1]}.json`;
    else if (p === 'api/editions') file = 'data/editions.json';
    else if ((m = p.match(/^api\/editions\/(\d+)\/mapdata$/))) file = `data/mapdata-${m[1]}.json`;
    else if ((m = p.match(/^api\/editions\/(\d+)$/))) file = `data/edition-${m[1]}.json`;
    else if (p === 'api/climbs') file = 'data/climbs.json';
    // Profils des côtes d'une étape, lus au dépliage du catalogue (#705).
    else if ((m = p.match(/^api\/climbs\/stage\/(\d+)$/))) file = `data/climbs-stage-${m[1]}.json`;
    else if (p === 'api/itineraries') file = 'data/itineraries.json';
    // Récits d'une édition (issue #712), par clé d'étape.
    else if ((m = p.match(/^api\/recits\/(\d{4})$/))) file = `data/recits-${m[1]}.json`;
    else if (p === 'api/passages') file = 'data/passages.json';
    else if (p === 'api/cols-history') file = 'data/cols-history.json';
    else if (p === 'api/victoires-pays') file = 'data/victoires-pays.json';
    else if (p === 'api/departements') file = 'data/departements.json';
    else if (p === 'api/departements/lieux') file = 'data/departements-lieux.json';
    else if (p === 'api/vue-ensemble') file = 'data/vue-ensemble.json';
    else if (p === 'api/premieres') file = 'data/premieres.json';
    else if (p === 'api/toit') file = 'data/toit.json';
    else if (p === 'api/villes-etapes') file = 'data/villes-etapes.json';
    else if (p === 'api/coureurs') file = 'data/coureurs.json';
    else if (p === 'api/femmes') file = 'data/femmes.json';
    else if (p === 'api/recherche') file = 'data/recherche.json';
    else if (p === 'api/telecharger') file = 'data/telecharger.json';
    else if (p === 'api/reconstitutions') file = 'data/reconstitutions.json';
    else if (p === 'api/chiffres') file = 'data/chiffres.json';
    // Histoire d'un col (#678) : un fichier par col d'au moins 3 passages.
    else if ((m = p.match(/^api\/cols-history\/([a-z0-9][a-z0-9-]{0,99})\/recit$/))) file = `data/recit-col-${m[1]}.json`;
    // Montées d'un col (story 49.7) : un fichier par col qui en a.
    else if ((m = p.match(/^api\/cols-history\/([a-z0-9][a-z0-9-]{0,99})\/montees$/))) file = `data/montees-${m[1]}.json`;
    // « Le Tour chez moi » (#679) : index des communes qui ont un texte,
    // puis un fichier par texte.
    // Communes traversées par la route calculée (story 49.8).
    else if (p === 'api/communes-traversees') file = 'data/communes-traversees.json';
    else if (p === 'api/passages/recits') file = 'data/recits-communes.json';
    else if ((m = p.match(/^api\/passages\/recit\/([a-z0-9][a-z0-9-]{0,99})$/))) file = `data/recit-commune-${m[1]}.json`;
    else if ((m = p.match(/^api\/itineraries\/(\d{4})$/))) file = `data/itinerary-${m[1]}.json`;
    // Tracés routés d'une édition (Epic 49) : absent tant qu'elle n'est pas tracée.
    else if ((m = p.match(/^api\/traces\/(\d{4})$/))) file = `data/trace-${m[1]}.json`;
    if (!file) throw new Error(EF.STATIC_MSG);
    const res = await fetch(file);
    // status : comme EF.api(), pour qu'un appelant distingue un 404 (fiche
    // d'étape inexistante, stage.js) d'une panne — sur la démo statique aussi.
    if (!res.ok) throw Object.assign(new Error(`Donnée statique manquante (${file})`), { status: res.status });
    const data = await res.json();
    return /^data\/stage-/.test(file) ? EF.deplierFiche(data) : data;
  },

  /** Fiche d'étape du site publié : `samples` y est écrit en lignes, les clés
   * une seule fois (issue #998, pipeline/ficheCompacte.js) ; rend les
   * échantillons du serveur local. Une fiche déjà dépliée passe telle quelle. */
  deplierFiche(fiche) {
    const s = fiche && fiche.samples;
    if (!s || !Array.isArray(s.colonnes) || !Array.isArray(s.lignes)) return fiche;
    return { ...fiche, samples: s.lignes.map((l, idx) => {
      const e = { idx };
      s.colonnes.forEach((k, i) => { e[k] = l[i]; });
      return e;
    }) };
  },

  /** Catalogue des côtes : liste d'objets (serveur local) ou index en
   * colonnes du site statique (issue #705, scripts/build-site.js). */
  climbsIndex(data) {
    if (Array.isArray(data)) return data;
    if (!data || !Array.isArray(data.colonnes) || !Array.isArray(data.lignes)) return [];
    const etapes = data.etapes || {};
    const editions = data.editions || {};
    return data.lignes.map((l) => {
      const c = {};
      data.colonnes.forEach((k, i) => { c[k] = l[i]; });
      c.stage_name = etapes[c.stage_id] ?? null;
      c.edition_name = c.edition_id != null ? editions[c.edition_id] ?? null : null;
      return c;
    });
  },

  /** Recherche `porte(texte, motEntier)`, puis, sans résultat, la même sans
   * l'article initial : « le Galibier ». Un seul mot restant se cherche
   * entier : « Le Mans » n'appelle pas le col de Manse (#1110). */
  sansArticle(q, porte) {
    const trouves = porte(q, false);
    const court = q.replace(/^(l|le|la|les) /, '');
    return trouves.length || !court || court === q ? trouves : porte(court, !court.includes(' '));
  },

  /** Texte comparable : sans accents, ligatures, casse ni ponctuation. Le
   * seul pli des recherches (cols, côtes, villes, recherche du site). */
  plier(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ø/g, 'o')
      .replace(/ł/g, 'l').replace(/đ/g, 'd').replace(/ß/g, 'ss').normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  },

  /** Formes d'un texte déjà plié (sans accents ni ponctuation) où « d » et
   * « l » élidés se collent au mot suivant : « alpe dhuez » trouve « l alpe
   * d huez » (issue #1048). La première forme est le texte lui-même. */
  elisions(f) {
    return [...new Set([f, ...[/(^| )(d) /g, /(^| )(l) /g, /(^| )([dl]) /g].map((r) => f.replace(r, '$1$2'))])];
  },

  // Nombre affiché à la française : virgule décimale (revue globale du
  // 19/10/2026 : « 460.3 km » côtoyait « 12,3 km »). Pas de séparateur de
  // milliers, pour ne pas changer les entiers (« 1275 m »). null/undefined :
  // rendu tel quel par l'appelant, qui a sa propre garde.
  // Jour AAAA-MM-JJ affiché JJ/MM/AAAA, comme Mes traces (revue globale du
  // 19/10/2026 : ISO sur les fiches, JJ/MM/AAAA ailleurs). Lu par chaînes,
  // sans Date : aucun décalage de fuseau possible. Autre texte (date libre
  // d'un import Wikipédia) : rendu tel quel.
  day(v) {
    const m = typeof v === 'string' && v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : v;
  },

  /** Nombre à virgule ; au-delà de `max` décimales (bruit de flottant,
   * « 9,300000000000004 »), arrondi (issue #695). Une forme déjà fixée
   * (« 12.0 », toFixed) est gardée telle quelle. Une valeur qui n'est pas un
   * nombre ressort échappée pour le HTML. */
  /** Nom d'une étape d'après sa clé : « 0 » est le prologue (#1028). */
  /** Nom d'une étape reconstituée qui dit aussi son édition (#1127) : onglet,
   * trace GPX. `cle` (« 12a ») distingue les demi-étapes, que le nom en base
   * ne distingue pas. Étape d'un tour personnel, ou sans clé (étape
   * personnelle rangée dans une édition du Tour) : son nom tel quel. */
  nomEtapeEdition(nom, edition, cle) {
    if (!edition || edition.is_custom || !edition.year || cle == null) return nom;
    const tour = `Tour de France${edition.category === 'femmes' ? ' Femmes' : ''} ${edition.year}`;
    const suite = String(nom).replace(/^(Étape \d+[a-z]?|Prologue)/, () => EF.etapeBas(cle));
    return `${tour}, ${suite}`;
  },
  /** Étape créée à la main (ou par l'éditeur) ou trace importée : elle n'est
   * pas une étape du Tour, même rangée dans une de ses éditions. `source` :
   * objet ou JSON ; l'import d'une édition en écrit toujours une. */
  etapePersonnelle(source) {
    let s = source;
    try { if (typeof s === 'string') s = JSON.parse(s); } catch { s = null; }
    return !s || !!s.trace;
  },
  /** Ce que les exports d'une étape au parcours annoncé disent (#1120), ou
   * null : course courue, ou étape personnelle. */
  mentionAnnonce(full) {
    let s = full.edition && full.edition.source;
    try { if (typeof s === 'string') s = JSON.parse(s); } catch { s = null; }
    if (!s || !s.annonce || EF.etapePersonnelle(full.stage.source)) return null;
    return 'Parcours annoncé, course à venir : seules les villes de départ et d’arrivée sont connues, le tracé entre elles n’est pas le parcours du Tour.';
  },
  /** « tour-de-france-1978-etape-12a.gpx » (-prologue, -femmes-). */
  nomGpxEdition(annee, cle, femmes = false) {
    const etape = String(cle) === '0' ? 'prologue' : `etape-${String(cle).toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    return `tour-de-france-${femmes ? 'femmes-' : ''}${String(annee).replace(/[^0-9]/g, '')}-${etape}.gpx`;
  },
  /** Nom du GPX d'une étape reconstituée (#1127) : année et étape quand elle
   * appartient à une édition du Tour, sinon son numéro en base. */
  nomGpxFiche(full) {
    const ed = full.edition;
    const trace = full.track && full.track.router === 'trace';
    if (ed && !ed.is_custom && ed.year && full.cle_etape != null && !trace) return EF.nomGpxEdition(ed.year, full.cle_etape, ed.category === 'femmes');
    return `etape-${full.stage.id}.gpx`;
  },
  etapeNom(key) {
    return String(key) === '0' ? 'Prologue' : `Étape ${key}`;
  },
  /** La même dans une phrase : « prologue », « étape 5 ». */
  etapeBas(key) {
    return String(key) === '0' ? 'prologue' : `étape ${key}`;
  },
  /** Avec l'article : « le prologue », « l'étape 5 ». */
  laEtape(key) {
    return String(key) === '0' ? 'le prologue' : `l'étape ${key}`;
  },

  dec(v, max = 2) {
    if (v == null) return v;
    const s = String(v);
    const m = /^(-?\d+)\.(\d+)$/.exec(s);
    if (m && m[2].length > max) {
      const n = Number(s);
      // Arrondi symétrique (−0,125 → −0,13 comme 0,125 → 0,13), décalage en
      // notation exponentielle : 1,005 × 100 vaut 100,4999… en flottant
      // (relecture adverse).
      const r = Number(`${Math.round(Number(`${Math.abs(n)}e${max}`))}e-${max}`);
      return String(Math.sign(n) * r || 0).replace('.', ',');
    }
    // Tout sauf un nombre est échappé : la sortie va telle quelle dans du
    // HTML à des dizaines d'endroits, et seule la garde de type de l'import
    // de sauvegarde empêchait une chaîne d'y arriver (issue #949).
    return /^-?\d+(\.\d+)?$/.test(s) ? s.replace('.', ',') : EF.esc(s.replace('.', ','));
  },

  /** Intitulé de colonne sur chaque cellule (data-label), pour la vue
   * empilée des tableaux sur téléphone (issue #695). Une cellule fusionnée
   * (colspan) n'est pas étiquetée ; les suivantes gardent leur colonne.
   * Rôles ARIA explicites : la vue empilée (display: block) retire sinon la
   * sémantique de tableau aux lecteurs d'écran (relecture adverse). */
  labelCells(table) {
    if (!table) return;
    const ths = [...table.querySelectorAll('thead th')];
    const heads = ths.map((th) => th.textContent.trim());
    if (table.setAttribute) table.setAttribute('role', 'table');
    for (const th of ths) if (th.setAttribute) th.setAttribute('role', 'columnheader');
    for (const tr of table.querySelectorAll('thead tr, tbody tr, tfoot tr')) {
      if (tr.setAttribute) tr.setAttribute('role', 'row');
      if (tr.parentNode && tr.parentNode.tagName === 'THEAD') continue;
      let col = 0;
      for (const td of tr.children) {
        const span = td.colSpan || 1;
        if (td.setAttribute) td.setAttribute('role', 'cell');
        if (span === 1 && heads[col]) td.dataset.label = heads[col];
        // Alignement de la colonne (issue #706) : .num de l'en-tête recopié.
        if (span === 1 && ths[col] && ths[col].classList && ths[col].classList.contains('num') && td.classList) td.classList.add('num');
        col += span;
      }
    }
  },

  /** Altitude au-dessus de laquelle un sommet détecté n'est pas une route du
   * Tour : son toit historique est à 2 802 m (cime de la Bonette,
   * pipeline/data/toit_wikipedia.json), marge d'échantillonnage comprise. */
  SOMMET_MAX_M: 2850,

  /** Côte détectée dont les chiffres ne peuvent pas être ceux d'une route
   * (issues #699, #915) : sommet au-dessus de SOMMET_MAX_M, ou plus de 20 %
   * de moyenne sur plus de 3 km. Vu sur le catalogue publié : « Côte de
   * Chamonix-Mont-Blanc » à 3 756 m, « Côte de Modane » à 2 934 m. */
  coteAberrante(c) {
    return c.summit_ele_m > EF.SOMMET_MAX_M || (c.avg_gradient > 20 && c.length_km > 3);
  },

  /** Côtes du catalogue : gardées et écartées (EF.coteAberrante). */
  trierCotes(rows) {
    return { gardees: rows.filter((c) => !EF.coteAberrante(c)), ecartees: rows.filter((c) => EF.coteAberrante(c)) };
  },

  /** Phrase affichée sous le catalogue quand des côtes en sont écartées. */
  cotesEcarteesTexte(ecartees) {
    const n = ecartees.length;
    if (!n) return '';
    const noms = [...new Set(ecartees.map((c) => c.name).filter(Boolean))];
    return `${n} côte${n > 1 ? 's' : ''} détectée${n > 1 ? 's' : ''} ${n > 1 ? 'sont écartées' : 'est écartée'} de ce catalogue : ` +
      `sommet au-dessus de ${EF.SOMMET_MAX_M} m (le toit du Tour est à 2802 m) ou plus de 20 % de moyenne sur plus de 3 km ` +
      `(${noms.slice(0, 3).join(', ')}${noms.length > 3 ? '…' : ''}). Aucune route du Tour ne monte si haut : ` +
      "l'altitude relevée n'est vraisemblablement pas celle de la chaussée.";
  },

  /** Records du catalogue des cols (issue #699), sans les côtes aberrantes,
   * qui sont comptées. */
  recordsCols(rows) {
    const { gardees: ok, ecartees: exclues } = EF.trierCotes(rows);
    const max = (k) => (ok.length ? ok.reduce((a, c) => (c[k] > a[k] ? c : a)) : null);
    return { highest: max('summit_ele_m'), steepest: max('avg_gradient'), longest: max('length_km'), exclues };
  },

  /** Valeur d'un attribut href venue de données : adresse http(s) ou
   * relative, échappée ; tout autre schéma (javascript:, data:…) donne « # »
   * (issue #953). */
  href(u) {
    const s = String(u == null ? '' : u).trim();
    return /^https?:\/\//i.test(s) || !/^[^/?#]*:/.test(s) ? EF.esc(s) : '#';
  },

  esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  qs(name) {
    return new URLSearchParams(location.search).get(name);
  },

  // Palette disjointe de celle des catégories de col (issue #708) : l'orange
  // et le rouge sont réservés aux catégories 2 et 1 ; « accidentée » est
  // ocre brun, « montagne » bleu roi. Écart OKLab ≥ 0,15 avec chaque
  // catégorie et entre types ; en vision protanope et deutéranope simulée,
  // ≥ 0,08 entre types et ≥ 0,05 avec les catégories (0,046 et 0,024 avant ;
  // test/couleursSens.test.js). backend/exports.js lit cette table pour
  // l'export HTML d'un tour.
  typeColors: {
    plaine: '#168b57',
    'accidentée': '#7e5a07',
    montagne: '#224bd0',
    clm: '#008cc5',
    'clm par équipes': '#8e4495',
  },
  typeColor(t) { return EF.typeColors[t] || '#555'; },
  /** Type d'étape ramené au vocabulaire du site (#1046) ; un libellé inconnu
   * est rendu tel quel, jamais rangé au hasard. */
  typeEtape(text) {
    const t = String(text ?? '').toLowerCase();
    // Contre-la-montre d'abord (« Mountain time trial ») ; moyenne montagne
    // avant montagne.
    if (/time trial|contre-la-montre|clm/.test(t)) return t.includes('team') || t.includes('équipes') ? 'clm par équipes' : 'clm';
    if (/half[- ]stage|demi-étape/.test(t)) return 'demi-étape';
    if (/hilly|accident|medium|intermediate|moyenne montagne/.test(t)) return 'accidentée';
    if (/mountain|montagne/.test(t)) return 'montagne';
    if (/plain|flat|plaine/.test(t)) return 'plaine';
    return text ? String(text).trim() : null;
  },
  /** Le même, écrit en toutes lettres pour le lecteur (#1023). */
  libelleType(t) {
    return { clm: 'contre-la-montre', 'clm par équipes': 'contre-la-montre par équipes' }[t] || t || '';
  },
  // Variantes foncées pour le TEXTE (contraste WCAG AA ≥ 4,5:1 sur le blanc,
  // le fond crème et l'en-tête de tableau #ead9b0 ; story 42.3, axe-core) :
  // les couleurs ci-dessus restent celles des tracés et pastilles.
  typeTextColors: {
    plaine: '#1e6b43',
    'accidentée': '#6b4c06',
    montagne: '#1c3fae',
    clm: '#246682',
    'clm par équipes': '#7a3a80',
  },
  typeTextColor(t) { return EF.typeTextColors[t] || '#555'; },

  // checks (optionnel) : bloc d'audits qualité de l'étape (stages.checks).
  // Une étape à l'état "done" dont au moins un audit est en échec
  // (checks.ok === false — ex. distance reconstituée à -100 % de
  // l'officielle) affichait pourtant le même badge vert "générée" qu'une
  // étape saine, dans le tableau de l'éditeur ET dans Archives : rien ne
  // distinguait visuellement "généré avec succès" de "généré mais
  // fondamentalement cassé" sans ouvrir chaque fiche individuellement
  // (trouvaille de revue-personas, persona chef de projet). checks.ok
  // (pipeline/checks.js) ignore volontairement les simples 'warn' (déjà des
  // tolérances acceptées ailleurs dans l'appli, ex. segments approximés) —
  // seul un vrai 'fail' change le badge, pas n'importe quelle réserve.
  stateBadge(state, checks) {
    // Site public (issue #694) : « reconstituée », le mot du lecteur.
    // Une trace importée n'est ni générée ni reconstituée (#1128).
    const fait = checks && checks.imported ? 'importée'
      : typeof window !== 'undefined' && window.EF_STATIC ? 'reconstituée' : 'générée';
    const labels = { done: fait, generating: 'génération…', error: 'erreur', draft: 'brouillon' };
    if (state === 'done' && checks && checks.ok === false) {
      return `<span class="badge done-checkfail" title="au moins un contrôle en échec — voir la fiche étape">${fait} ⚠</span>`;
    }
    // state vient de la base, donc aussi d'une sauvegarde réimportée : jamais
    // inséré brut (issue #486, XSS par sauvegarde forgée). Classe en liste
    // blanche, texte inconnu échappé.
    if (!Object.hasOwn(labels, state)) return `<span class="badge">${EF.esc(String(state ?? ''))}</span>`;
    return `<span class="badge ${state}">${labels[state]}</span>`;
  },

  // Écart en % entre distance reconstituée et distance officielle (fiche
  // étape, archives, carte globale) — même formule réécrite indépendamment
  // dans 4 endroits (trouvaille de sprint dédié). null si l'une des deux
  // valeurs manque (rien à comparer), jamais NaN.
  distanceDelta(officialKm, generatedKm) {
    if (!officialKm || !generatedKm) return null;
    return ((generatedKm - officialKm) / officialKm) * 100;
  },
  /** Lignes [lat, lon] d'un tracé GeoJSON : une seule (LineString), ou une
   * par portion visible d'une trace masquée publiée (MultiLineString). */
  lignesDuTrace(geojson) {
    const g = geojson && geojson.geometry;
    if (!g || !Array.isArray(g.coordinates)) return [];
    return (g.type === 'MultiLineString' ? g.coordinates : [g.coordinates]).map((l) => l.map(([lon, lat]) => [lat, lon]));
  },

  /**
   * Étape sans parcours reconstitué : le tracé fait moins de 5 % de la
   * distance officielle. Presque toujours un circuit dont seul le lieu de
   * départ et d'arrivée est connu (147 étapes le 27/12/2026, dont le site
   * disait « 0,1 km · D+ 0 m »).
   */
  sansParcours(st) {
    return !!st && st.official_distance_km > 0 && st.generated_distance_km != null
      && st.generated_distance_km < 0.05 * st.official_distance_km;
  },
  /** Au-delà de cet écart à la distance officielle, le tracé n'est plus
   * « imprécis » mais peu fiable (issue #1021). */
  ECART_FORT_PCT: 20,
  /** Étape reconstituée très écartée ; le parcours non reconstitué est dit à part. */
  ecartFort(st) {
    const d = st ? EF.distanceDelta(st.official_distance_km, st.generated_distance_km) : null;
    return d != null && !EF.sansParcours(st) && Math.abs(d) > EF.ECART_FORT_PCT;
  },
  /** Avertissement de la fiche d'étape, ou '' (contenu sans donnée libre). */
  ecartFortHtml(st, annonce) {
    if (!EF.ecartFort(st)) return '';
    const d = EF.distanceDelta(st.official_distance_km, st.generated_distance_km);
    return `<div class="note" id="st-ecart-fort" role="note"><b>Tracé peu fiable.</b> La reconstitution s'écarte de ${EF.formatDelta(d)} ` +
      `de la distance ${annonce ? 'annoncée' : 'officielle'} (plus de ${EF.ECART_FORT_PCT} %) : le profil, les côtes et le dénivelé de cette page ` +
      `ne peuvent pas être tenus pour ceux de l'étape ${annonce ? 'à venir' : 'courue'}.</div>`;
  },
  /** Hors tolérance (5 %) sans être « peu fiable » : le relief est celui du
   * tracé reconstitué, pas forcément celui de la course (issue #182). */
  reliefTraceHtml(st, annonce) {
    const d = st ? EF.distanceDelta(st.official_distance_km, st.generated_distance_km) : null;
    if (d == null || EF.sansParcours(st) || EF.ecartFort(st) || Math.abs(d) <= 5) return '';
    return `<div class="note" id="st-relief-trace" role="note">Côtes et dénivelé : ceux du tracé reconstitué, qui s'écarte de ${EF.formatDelta(d)} ` +
      `de la distance ${annonce ? 'annoncée' : 'officielle'} — pas forcément ceux de l'étape ${annonce ? 'à venir' : 'courue'}.</div>`;
  },
  /** Points proposés : la distance de vérification contient des tronçons du
   * routage voiture (#1211). Chaîne vide si tout est routé à vélo. */
  avisRoutageVoiture({ troncons_voiture: voiture, troncons } = {}) {
    if (!voiture) return '';
    const pourquoi = 'le calcul pour les vélos n’ayant pas abouti. À vélo,';
    if (voiture === troncons) return `Attention : cette distance suit un itinéraire pour les voitures, ${pourquoi} elle peut être différente.`;
    const qui = voiture === 1 ? `un des ${troncons} tronçons de cette distance suit` : `${voiture} des ${troncons} tronçons de cette distance suivent`;
    return `Attention : ${qui} un itinéraire pour les voitures, ${pourquoi} la distance peut être différente.`;
  },
  // Nombre signé tel qu'il est lu : « +4,2 », « −6,5 », « 0 » — le vrai signe
  // moins, pas le trait d'union (#1096).
  signe(v) {
    const n = Number(v);
    return `${n > 0 ? '+' : n < 0 ? '−' : ''}${EF.dec(String(v).replace(/^-/, ''))}`;
  },

  // "+X,X %" / "−X,X %" — même gabarit d'affichage répété à chaque site
  // qui utilise distanceDelta(). Un écart arrondi à zéro s'écrit « 0 % »,
  // comme EF.signe : sans signe ni décimale.
  formatDelta(delta) {
    const v = delta.toFixed(1);
    return `${Number(v) === 0 ? '0' : EF.signe(v)} %`;
  },

  /**
   * Site public : la vue interactive d'une édition ou d'un col mène, par un
   * lien visible, à sa page complète lisible sans script (story 50.1) et,
   * si `canonique`, la désigne comme adresse de référence
   * (`<link rel="canonical">`). `chemin` : « partage/edition-1978.html ».
   * Un chemin absent ou refusé retire le lien et l'adresse de référence
   * que cette fonction avait posés (édition en erreur : rien de périmé).
   * Sans effet en local, où ces pages n'existent pas. Rend le lien, ou null.
   */
  pageLisible(doc, chemin, apres, statique = typeof window !== 'undefined' && !!window.EF_STATIC, canonique = true) {
    if (!statique) return null;
    const ok = /^partage\/(edition-[0-9]{4}|col-[a-z0-9][a-z0-9-]{0,99})\.html$/.test(String(chemin));
    let canon = doc.querySelector('link[rel="canonical"]');
    let p = doc.getElementById('page-lisible-lien');
    if (!ok) {
      if (p) p.remove();
      // L'adresse de référence d'origine de la page (story 50.3) revient.
      if (canon && canon.getAttribute('data-origine') != null) canon.setAttribute('href', canon.getAttribute('data-origine'));
      return null;
    }
    if (canonique) {
      if (!canon) {
        canon = doc.createElement('link');
        canon.setAttribute('rel', 'canonical');
        canon.setAttribute('data-origine', '');
        doc.head.appendChild(canon);
      } else if (canon.getAttribute('data-origine') == null) {
        canon.setAttribute('data-origine', canon.getAttribute('href') || '');
      }
      canon.setAttribute('href', new URL(chemin, doc.baseURI).href);
    }
    if (!p) {
      p = doc.createElement('p');
      p.id = 'page-lisible-lien';
      p.className = 'meta-line';
      const a = doc.createElement('a');
      a.textContent = 'Page complète à lire ou à imprimer';
      p.appendChild(a);
      if (apres) apres.after(p);
    }
    p.querySelector('a').setAttribute('href', chemin);
    return p;
  },

  // « 2 h 34 » / « 45 min », à la minute la plus proche — seule mise en forme
  // d'une durée de sortie (fiche et Mes traces : « 1h39 » et « 1 h 40 » pour
  // la même, #1106). Durée inconnue : null, jamais 0.
  formatDuration(totalSeconds) {
    if (totalSeconds == null) return null;
    const totalMin = Math.round(totalSeconds / 60);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return h > 0 ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
  },

  // Fonds de carte : IGN PLANIGNV2 (WMTS Géoplateforme) en France, OSM sinon.
  //
  // `LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2`, jamais `LAYER=PLANIGNV2` seul :
  // trouvaille en vérifiant en direct contre l'API réelle (29/08/2026,
  // signalement utilisateur « fond de carte gris ») — le GetCapabilities de
  // data.geopf.fr/wmts liste l'identifiant complet sous l'espace de noms
  // `GEOGRAPHICALGRIDSYSTEMS.*`, jamais le nom court seul. Sans ce préfixe,
  // CHAQUE tuile IGN (n'importe quel point, y compris en plein territoire
  // français — testé sur Pau) répondait 400 « Layer PLANIGNV2 unknown » :
  // le fond de carte grisé n'était donc pas un problème de couverture aux
  // frontières (hypothèse initiale, infirmée : la même couche, avec le bon
  // identifiant, renvoie une vraie tuile même juste hors de France), mais
  // une URL cassée depuis le début pour absolument toutes les étapes
  // françaises.
  ignLayer() {
    return L.tileLayer(
      'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0' +
        '&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/png' +
        '&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
      // fond-actuel : désaturé en CSS (issue #704), pas les fonds historiques.
      { attribution: '© IGN/Géoplateforme', maxZoom: 18, className: 'fond-actuel' }
    );
  },
  osmLayer() {
    return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
      className: 'fond-actuel',
    });
  },
  inFrance(lat, lon) {
    return lat >= 41 && lat <= 51.5 && lon >= -5.5 && lon <= 10;
  },
  baseLayerFor(lat, lon) {
    return EF.inFrance(lat, lon) ? EF.ignLayer() : EF.osmLayer();
  },

  // Fonds historiques de l'IGN (backlog 34.2) : identifiants, matrices de
  // tuiles et formats relevés dans le GetCapabilities de data.geopf.fr/wmts
  // (20/10/2026) ; licence lue dans la fiche de métadonnées de chaque couche
  // (CSW IGNF_SCAN-50-HISTO, IGNF_SCAN-EM-40K, IGNF_BD-ORTHO-HISTO) :
  // Licence Ouverte / Open License. Couverture : France (tuiles blanches
  // ou 404 ailleurs, vérifié aux frontières par la relecture adverse).
  historicLayers() {
    // Attribution : la Licence Ouverte demande la source et la date de
    // dernière mise à jour, « ou un lien hypertexte vers la source » —
    // la fiche de chaque couche (cartes.gouv.fr) donne les deux (relecture
    // adverse). minZoom aligné sur la matrice de tuiles : en dessous, le
    // service répond 404 pour chaque tuile.
    const LICENCE = '<a href="https://www.data.gouv.fr/pages/legal/licences/etalab-2-0">Licence Ouverte</a>';
    const wmts = (layer, matrixSet, format, minZoom, maxNativeZoom, label, dataset) =>
      L.tileLayer(
        'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0' +
          `&LAYER=${layer}&STYLE=normal&TILEMATRIXSET=${matrixSet}&FORMAT=${format}` +
          '&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
        {
          attribution: `© IGN — <a href="https://cartes.gouv.fr/catalogue/dataset/${dataset}">${label}</a> — ${LICENCE}`,
          minZoom, maxNativeZoom, maxZoom: 18,
        }
      );
    // « France » dans le libellé : tuiles blanches ailleurs, et inFrance()
    // n'est qu'une boîte englobante (Barcelone ou Bruxelles y entrent).
    return {
      'Carte 1950 (IGN, France)': wmts('GEOGRAPHICALGRIDSYSTEMS.MAPS.SCAN50.1950', 'PM_3_15', 'image/jpeg', 3, 15, 'Carte 1950 (SCAN 50)', 'IGNF_SCAN-50-HISTO'),
      "Carte de l'état-major 1820-1866 (France)": wmts('GEOGRAPHICALGRIDSYSTEMS.ETATMAJOR40', 'PM_6_15', 'image/jpeg', 6, 15, "carte de l'état-major", 'IGNF_SCAN-EM-40K'),
      'Photos aériennes 1950-1965 (IGN, France)': wmts('ORTHOIMAGERY.ORTHOPHOTOS.1950-1965', 'PM_0_18', 'image/png', 0, 18, 'photographies aériennes 1950-1965', 'IGNF_BD-ORTHO-HISTO'),
    };
  },

  /**
   * Fond par défaut (IGN en France, OpenStreetMap ailleurs) posé sur la
   * carte, et sélecteur de fonds : plan actuel, OpenStreetMap, et en France
   * les trois fonds historiques — pour voir la route telle qu'elle était au
   * temps de l'étape (backlog 34.2).
   */
  addBaseLayers(map, lat, lon) {
    const france = EF.inFrance(lat, lon);
    const ign = EF.ignLayer();
    const osm = EF.osmLayer();
    (france ? ign : osm).addTo(map);
    const bases = { 'Plan IGN (actuel)': ign, OpenStreetMap: osm, ...(france ? EF.historicLayers() : {}) };
    L.control.layers(bases, null, { collapsed: true, position: 'topright' }).addTo(map);
    return bases;
  },

  // Redirige vers /login.html si le serveur exige un compte (ETAPEFORGE_PUBLIC=1)
  // et qu'aucune session valide n'est présente. Retourne l'utilisateur connecté
  // (ou null si l'auth n'est pas activée).
  async requireAuthOrRedirect() {
    if (window.EF_STATIC) return null; // démo GitHub Pages : jamais de mur d'accès
    let status;
    try { status = await (await fetch('/api/status')).json(); } catch { return null; }
    if (!status.authRequired) return null;
    const res = await fetch('/api/auth/me');
    if (res.status === 401) {
      const next = encodeURIComponent(location.pathname + location.search);
      location.href = `/login.html?next=${next}`;
      return new Promise(() => {}); // ne résout jamais : la redirection est en cours
    }
    return res.json();
  },

  /**
   * Compare deux numéros de version « major.minor.patch » (jamais une
   * comparaison de chaînes : "1.10.0" < "1.9.0" lexicographiquement mais
   * PAS en semver — trouvaille anticipée en concevant les notes de version,
   * avant qu'elle ne devienne un vrai bug une fois la 2ᵉ ou 10ᵉ version
   * publiée). Renvoie <0 si a<b, 0 si égales, >0 si a>b. Segment manquant
   * ou non numérique traité comme 0 — jamais de NaN qui casserait le tri.
   */
  compareVersions(a, b) {
    const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
    const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d !== 0) return d;
    }
    return 0;
  },

  /**
   * Bandeau « Quoi de neuf » (backlog #234) : comparé à la dernière version
   * vue (localStorage, par navigateur/appareil — jamais une donnée serveur,
   * un changement d'appareil montre à nouveau le bandeau une fois, sans
   * conséquence). Rien à la toute première visite (aucune version stockée
   * encore) : on pose juste le jalon, on n'inonde pas un nouvel utilisateur
   * de notes sur des fonctionnalités qu'il découvre déjà en marchant dessus.
   * Le jalon n'avance qu'à la fermeture du bandeau (pas à son affichage) :
   * une visite qui quitte la page sans le fermer le retrouve au chargement
   * suivant plutôt que de le perdre silencieusement.
   * `header` : élément après lequel insérer le bandeau (même schéma que la
   * bannière du site public, retirée par #691).
   */
  /** Bandeau (« quoi de neuf » de l'éditeur local) en tête du <main> : hors
   * landmark, axe signale « region » (issue #709). Sans <main>, après
   * l'en-tête. */
  insererBandeau(header, el) {
    const main = document.querySelector('main');
    if (main) main.prepend(el);
    else header.after(el);
  },

  /** Rubriques d'une version dans release-notes.json : deux parties, quatre
   * catégories chacune, dans cet ordre ; les vides ne s'affichent pas. */
  RELEASE_PARTIES: [['moteur', 'Moteur'], ['application', 'Application']],
  RELEASE_CATEGORIES: [['features', 'Nouvelles fonctionnalités'], ['enablers', 'Enablers'],
    ['bugs', 'Bugs corrigés'], ['techniques', 'Enablers techniques']],

  releaseNotesHtml(note) {
    return EF.RELEASE_PARTIES.map(([partie, titre]) => {
      const listes = EF.RELEASE_CATEGORIES.map(([cle, nom]) => {
        const items = (note[partie] && note[partie][cle]) || [];
        return items.length ? `<p><i>${nom}</i></p><ul>${items.map((it) => `<li>${EF.esc(it)}</li>`).join('')}</ul>` : '';
      }).join('');
      return listes ? `<p><b>${titre}</b></p>${listes}` : '';
    }).join('');
  },

  async checkReleaseNotes(header, currentVersion) {
    if (window.EF_STATIC || !currentVersion) return;
    // Tout, y compris la première lecture de localStorage, part du même
    // try : checkReleaseNotes() est appelée SANS await depuis initChrome()
    // (fire-and-forget, pour ne jamais retarder le reste de l'init d'une
    // page) — une exception SYNCHRONE avant le premier await (ex. Safari en
    // navigation privée avec le storage désactivé) ne serait alors rattrapée
    // ni par l'appelant (qui n'attend pas cette promesse) ni par un catch
    // placé après cette exception. Trouvaille de relecture adverse
    // (18/09/2026), reproduite : rejet de promesse non géré sur CHAQUE page.
    try {
      // lastSeen vérifié AVANT tout fetch : sur une toute première visite,
      // rien à comparer, donc pas la peine d'aller chercher
      // release-notes.json — et surtout, sans ce garde en tête, un fetch qui
      // échoue empêcherait de poser le jalon, faisant réapparaître le même
      // « première visite » (donc aucun bandeau, mais aussi jamais de jalon
      // posé) à chaque chargement suivant tant que le réseau ne répond pas.
      const lastSeen = localStorage.getItem('ef-last-seen-version');
      if (!lastSeen) {
        localStorage.setItem('ef-last-seen-version', currentVersion);
        return;
      }
      const notes = await (await fetch('/release-notes.json')).json();
      // Trié par version croissante puis affiché à l'envers (plus récent en
      // haut) plutôt que de faire confiance à l'ordre du fichier JSON —
      // trouvaille de relecture adverse : rien ne garantissait qu'une
      // future entrée ajoutée au mauvais endroit du fichier s'affiche quand
      // même dans le bon ordre.
      const unseen = notes
        .filter((n) => EF.compareVersions(n.version, lastSeen) > 0)
        .sort((a, b) => EF.compareVersions(b.version, a.version));
      if (!unseen.length) return;
      const box = document.createElement('div');
      box.className = 'note whats-new';
      box.innerHTML =
        `<button class="close-btn whats-new-close" type="button" aria-label="Fermer">×</button>` +
        unseen.map((n) => `<p><b>Quoi de neuf — v${EF.esc(n.version)}${n.title ? ' : ' + EF.esc(n.title) : ''}</b></p>` +
          EF.releaseNotesHtml(n)).join('');
      box.querySelector('.whats-new-close').addEventListener('click', () => {
        localStorage.setItem('ef-last-seen-version', currentVersion);
        box.remove();
      });
      EF.insererBandeau(header, box);
    } catch {
      // Non essentiel : l'écran reste utilisable sans le bandeau.
    }
  },

  /**
   * Enregistre le service worker PWA (installabilité — voir frontend/sw.js,
   * qui ne met délibérément rien en cache). Appelé depuis initChrome() ET
   * login.js (seule page qui n'appelle pas initChrome) pour couvrir toutes
   * les pages d'entrée. `'serviceWorker' in navigator` absent sur un
   * navigateur trop ancien ou un contexte non sécurisé (http:// hors
   * localhost) : dégradation silencieuse, l'appli reste utilisable en onglet
   * classique, jamais bloquante.
   */
  registerServiceWorker() {
    // Site publié : servi sous un sous-chemin, d'où l'adresse relative (les
    // pages à scripts sont toutes à la racine).
    if ('serviceWorker' in navigator) navigator.serviceWorker.register(window.EF_STATIC ? 'sw.js' : '/sw.js').catch(() => {});
  },

  /** Ce que le pied de page dit de l'installation (story 52.2) : rien dans
   * l'application déjà installée ; sur iPhone et iPad, qui n'ont pas
   * d'invite, le geste à faire ; ailleurs un bouton si le navigateur propose. */
  installationHtml(win, invite) {
    if (win.navigator.standalone || (win.matchMedia && win.matchMedia('(display-mode: standalone)').matches)) return '';
    if (invite) return ' · <button type="button" class="version-btn installer-btn">Installer l’application</button>';
    const ua = win.navigator.userAgent || '';
    // Depuis iPadOS 13, Safari s'annonce « Macintosh » : un Mac tactile est un iPad.
    return /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && win.navigator.maxTouchPoints > 1)
      ? ' · Sur iPhone et iPad : bouton Partager, puis « Sur l’écran d’accueil »' : '';
  },

  /** Invite d'installation retenue : le navigateur l'annonce souvent avant que
   * le pied de page existe. */
  invite: null,
  poserInstallation(footer) {
    const ancien = footer.querySelector('.installation');
    if (ancien) ancien.remove();
    const span = document.createElement('span');
    span.className = 'installation';
    span.innerHTML = EF.installationHtml(window, EF.invite);
    footer.appendChild(span);
    const b = span.querySelector('.installer-btn');
    if (b) b.addEventListener('click', async () => {
      const invite = EF.invite;
      EF.invite = null;
      span.remove();
      try { await invite.prompt(); } catch { /* refusée par le navigateur */ }
    });
  },

  VERSION_PERIODE_MS: 30 * 60 * 1000,

  /** Suivi de l'empreinte publiée (story 52.3) : la première lecture fait
   * référence, chaque empreinte nouvelle est signalée une fois. Un échec de
   * lecture ne dit rien. */
  suiviVersion({ lire, signaler }) {
    let reference = null;
    let signalee = null;
    return {
      async verifier() {
        let v;
        try { v = await lire(); } catch { return; }
        if (!v || typeof v.build !== 'string') return;
        if (!reference) { reference = v; return; }
        if (v.build === reference.build || v.build === signalee) return;
        signalee = v.build;
        await signaler(reference, v);
      },
    };
  },

  /** Bandeau de mise à jour : les 3 points du numéro s'il a changé. */
  majHtml(avant, apres, notes, isStatic) {
    const resume = avant.version !== apres.version ? EF.resumeVersionHtml(notes, apres.version) : '';
    return `<p><b>${isStatic ? 'Le site a été mis à jour.' : 'L’application a été mise à jour.'}</b></p>${resume}` +
      '<p class="actions"><button type="button" class="maj-recharger">Recharger</button> ' +
      '<button type="button" class="secondary maj-plus-tard">Plus tard</button></p>';
  },

  /** Jamais de rechargement sans un geste : une saisie en cours serait
   * perdue. */
  async afficherMaj(avant, apres) {
    let notes = [];
    try { notes = await (await fetch('release-notes.json', { cache: 'no-store' })).json(); } catch { /* sans les 3 points */ }
    const ancien = document.querySelector('.maj-banner');
    if (ancien) ancien.remove();
    const box = document.createElement('section');
    box.className = 'maj-banner';
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Mise à jour disponible');
    box.innerHTML = `<div role="status">${EF.majHtml(avant, apres, notes, !!window.EF_STATIC)}</div>`;
    box.querySelector('.maj-recharger').addEventListener('click', () => location.reload());
    box.querySelector('.maj-plus-tard').addEventListener('click', () => box.remove());
    document.body.appendChild(box);
  },

  /** Relit version.json à l'ouverture, au retour sur la page, au retour du
   * réseau et toutes les 30 minutes. */
  surveillerVersion() {
    const suivi = EF.suiviVersion({
      lire: async () => {
        const res = await fetch('version.json', { cache: 'no-store' });
        return res.ok ? res.json() : null;
      },
      signaler: EF.afficherMaj,
    });
    const verifier = () => { if (document.visibilityState !== 'hidden') suivi.verifier(); };
    document.addEventListener('visibilitychange', verifier);
    window.addEventListener('online', verifier);
    setInterval(verifier, EF.VERSION_PERIODE_MS);
    suivi.verifier();
  },

  /** Recherche unique (issue #778) : le script et son index ne sont
   * chargés qu'au premier clic, jamais au premier écran. */
  ouvrirRecherche(bouton) {
    if (!EF.rechercheChargee) {
      EF.rechercheChargee = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'recherche.js';
        s.onload = resolve;
        s.onerror = () => { EF.rechercheChargee = null; reject(new Error('recherche indisponible')); };
        document.head.appendChild(s);
      });
    }
    return EF.rechercheChargee.then(() => window.EFRecherche.ouvrir(bouton)).catch(() => { window.location.href = '/passages.html'; });
  },

  /** Menu ☰ dès que les liens de la nav ne tiennent plus sur une ligne
   * (issue #692) : mesuré à l'affichage et à chaque redimensionnement. */
  fitNav(header) {
    const nav = header && header.querySelector('nav');
    if (!nav) return;
    header.classList.remove('nav-compact', 'recherche-courte');
    const deborde = () => nav.scrollWidth > nav.clientWidth + 1 || header.scrollWidth > header.clientWidth + 1;
    // D'abord la loupe seule (issue #778) ; le menu ☰ en dernier recours.
    if (deborde()) header.classList.add('recherche-courte');
    const trop = deborde();
    // Sous 720 px, la nav reste un menu (media query) : ne jamais y fermer
    // un menu ouvert (relecture adverse : la barre d'adresse mobile, qui
    // déclenche un resize, refermait le menu tout seul).
    const menuCss = typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 720px)').matches;
    if (trop) header.classList.add('nav-compact');
    else if (!menuCss && header.classList.contains('nav-open')) {
      header.classList.remove('nav-open');
      header.querySelector('#nav-toggle').setAttribute('aria-expanded', 'false');
    }
  },

  /** Échap referme le menu ☰ ouvert et rend le focus à son bouton (issue
   * #1049). Une boîte de dialogue ouverte garde la touche pour elle. */
  echapMenu(doc, header, toggle) {
    doc.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !header.classList.contains('nav-open') || doc.querySelector('dialog[open]')) return;
      header.classList.remove('nav-open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.focus();
    });
  },

  /** Nouvelle issue GitHub préremplie avec l'adresse de la page (#1133) :
   * rien d'autre n'est ajouté, et rien ne part sans le clic du visiteur. */
  lienSignaler(adresse) {
    return `https://github.com/Opaland/Tdf-generator/issues/new?title=${encodeURIComponent('Erreur sur une page')}` +
      `&body=${encodeURIComponent(`Page : ${adresse}\n\nCe qui est faux :\n`)}`;
  },

  /** Les liens « La signaler » suivent l'adresse affichée (étape, commune
   * choisie) : relue au moment de s'en servir. En local, sans l'hôte, qui
   * peut nommer la machine ou le réseau du visiteur. */
  brancherSignaler() {
    for (const a of document.querySelectorAll('a[data-signaler]')) {
      const maj = () => {
        const { origin, pathname, search } = window.location;
        a.href = EF.lienSignaler(`${window.EF_STATIC ? origin : ''}${pathname}${search}`);
      };
      for (const ev of ['pointerdown', 'focus', 'click', 'contextmenu']) a.addEventListener(ev, maj);
      maj();
    }
  },

  async initChrome(active) {
    EF.brancherSignaler();
    EF.registerServiceWorker();
    EF.poserAides();
    // La nav ne dépend d'aucun appel réseau (les liens sont statiques) — on
    // la construit et l'insère en tout premier, avant tout `await`, pour
    // qu'elle s'affiche sans attendre la vérification d'auth ni le statut
    // hors-ligne. Avant ce découplage, chaque page passait par 1-2
    // aller-retours réseau (statut, puis éventuellement session) avant que
    // la moindre nav apparaisse — un flash « page sans en-tête » à chaque
    // chargement, plus visible sur un lien lent (issue #21).
    const header = document.createElement('header');
    header.className = 'topbar';
    header.innerHTML =
      `<a class="logo" href="${window.EF_STATIC ? '/index.html' : '/'}" aria-label="ÉtapeForge, accueil">Étape<span>Forge</span></a>
       <button class="nav-toggle" id="nav-toggle" type="button" aria-label="Menu" aria-controls="site-nav" aria-expanded="false">☰</button>
       <nav id="site-nav" aria-label="Navigation principale">
         ${EF.navLinks(!!window.EF_STATIC).map((l) => `<a href="${l.href}" data-nav="${l.nav}"${l.outil ? ' class="outil"' : ''}>${l.label}</a>`).join('\n         ')}
       </nav>
       <button class="nav-recherche" id="nav-recherche" type="button" aria-haspopup="dialog"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16.5 16.5 21 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span class="lib">Rechercher</span></button>
       <span class="offline-badge" id="offline-badge" title="mode hors-ligne — données simulées">hors-ligne<span class="long"> — données simulées</span></span>`;
    document.body.prepend(header);
    // Lien d'évitement vers le contenu (issue #709), avant l'en-tête.
    const main = document.querySelector('main');
    if (main && !document.querySelector('.skip-link')) {
      main.id = main.id || 'contenu';
      const a = document.createElement('a');
      a.className = 'skip-link';
      a.href = `#${main.id}`;
      a.textContent = 'Aller au contenu';
      if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
      document.body.prepend(a);
    }
    const entree = EF.navActive(active, !!window.EF_STATIC);
    const link = header.querySelector(`[data-nav="${entree}"]`);
    // « page » seulement si le lien mène à cette page ; pour une page rangée
    // sous « Explorer », l'entrée est marquée sans être dite page actuelle.
    if (link) { link.classList.add('active'); link.setAttribute('aria-current', entree === active ? 'page' : 'true'); }
    header.querySelector('#nav-recherche').addEventListener('click', (ev) => EF.ouvrirRecherche(ev.currentTarget));
    const toggle = header.querySelector('#nav-toggle');
    toggle.addEventListener('click', () => {
      const open = header.classList.toggle('nav-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    EF.echapMenu(document, header, toggle);
    EF.fitNav(header);
    let pending = false;
    let largeur = window.innerWidth;
    window.addEventListener('resize', () => {
      // Seule la largeur compte : un changement de hauteur (clavier virtuel,
      // barre d'adresse) ne remet pas la nav en cause.
      if (window.innerWidth === largeur || pending) return;
      largeur = window.innerWidth;
      pending = true;
      requestAnimationFrame(() => { pending = false; EF.fitNav(header); });
    });

    const footer = document.createElement('footer');
    footer.className = 'attrib';
    document.body.appendChild(footer);

    // Dynamique (dépend d'un appel réseau) : ajouté après coup, sans bloquer
    // l'affichage de la nav ci-dessus.
    const user = await EF.requireAuthOrRedirect();
    if (user) {
      const badge = document.createElement('span');
      badge.className = 'user-badge';
      badge.title = user.email;
      badge.innerHTML = `${EF.esc(user.email)} · <a href="#" id="logout-link">déconnexion</a>`;
      header.appendChild(badge);
      EF.fitNav(header);
      badge.querySelector('#logout-link').addEventListener('click', async (e) => {
        e.preventDefault();
        await fetch('/api/auth/logout', { method: 'POST' });
        location.href = '/login.html';
      });
    }

    try {
      const st = await EF.api('/api/status');
      // Plus de bandeau d'installation sur le site public (issue #691) : la
      // version locale est présentée une seule fois, en bas de l'accueil.
      footer.innerHTML = EF.footerHtml(st, !!window.EF_STATIC);
      EF.brancherVersion(footer, st.version);
      EF.poserInstallation(footer);
      window.addEventListener('beforeinstallprompt', () => EF.poserInstallation(footer));
      EF.surveillerVersion();
      if (st.offline) { document.getElementById('offline-badge').style.display = 'inline-block'; EF.fitNav(header); }
      EF.status = st;
      EF.checkReleaseNotes(header, st.version);
    } catch {
      footer.textContent = 'ÉtapeForge';
    }
  },

  /**
   * Confirmation par double-clic sur un bouton, plutôt qu'un confirm() natif
   * non stylable et incohérent avec le reste de l'app (voir PR #24). Premier
   * clic : arme le bouton (texte + titre de confirmation) pendant `armedMs`,
   * revient à l'état initial si rien ne se passe. Second clic dans ce délai :
   * exécute `onConfirm`. Retourne un gestionnaire prêt pour addEventListener.
   */
  confirmClick(btn, { confirmText = 'confirmer ?', confirmTitle = 'Cliquer à nouveau pour confirmer', confirmAriaLabel, armedMs = 3000, onConfirm }) {
    const originalText = btn.textContent;
    const originalTitle = btn.title;
    // aria-label prime sur title dans le calcul du nom accessible : si le
    // bouton a un aria-label, la seule bascule de title/textContent laisse
    // un lecteur d'écran annoncer l'ancien libellé (« Supprimer l'étape X »)
    // pendant l'état armé — trouvaille de la vérification manuelle en
    // ajoutant l'aria-label sur les boutons-icônes (issue #20).
    const hasAriaLabel = btn.hasAttribute('aria-label');
    const originalAriaLabel = btn.getAttribute('aria-label');
    return async () => {
      if (btn.dataset.armed !== '1') {
        btn.dataset.armed = '1';
        btn.textContent = confirmText;
        btn.title = confirmTitle;
        if (hasAriaLabel) btn.setAttribute('aria-label', confirmAriaLabel || confirmTitle);
        clearTimeout(Number(btn.dataset.timer) || 0);
        btn.dataset.timer = setTimeout(() => {
          btn.dataset.armed = '0';
          btn.textContent = originalText;
          btn.title = originalTitle;
          if (hasAriaLabel) btn.setAttribute('aria-label', originalAriaLabel);
        }, armedMs);
        return;
      }
      clearTimeout(Number(btn.dataset.timer) || 0);
      btn.dataset.armed = '0';
      // Libellé d'origine restauré avant l'action : après un échec (403 sur
      // une suppression…), le bouton restait « confirmer ✕ » alors qu'il
      // était désarmé (revue globale du 19/10/2026).
      btn.textContent = originalText;
      btn.title = originalTitle;
      if (hasAriaLabel) btn.setAttribute('aria-label', originalAriaLabel);
      await onConfirm();
    };
  },

  /**
   * Câble le tri au clic ET au clavier (Entrée/Espace) sur les <th> d'un
   * tableau, avec aria-sort tenu à jour — évite de dupliquer ce câblage
   * dans chaque écran (frontend/cols.js, frontend/tourmap.js). Trouvaille
   * de revue-personas (27/08/2026, persona développeur accessibilité) :
   * les <th> cliquables n'avaient ni tabindex/role, ni aria-sort, rendant
   * le tri impossible au clavier et invisible pour un lecteur d'écran.
   * `nextSort(prevSort, key)` calcule le nouvel état à partir de l'ancien
   * et de la colonne cliquée/activée. `onChange(sort)` reçoit le nouvel
   * état (à l'appelant de le stocker et de re-rendre le tableau).
   */
  sortableHeaders(selector, getSort, nextSort, onChange) {
    const ths = document.querySelectorAll(selector);
    const refreshAria = () => {
      const sort = getSort();
      ths.forEach((th) => {
        if (th.dataset.k === sort.k) th.setAttribute('aria-sort', sort.asc ? 'ascending' : 'descending');
        else th.removeAttribute('aria-sort');
      });
    };
    ths.forEach((th) => {
      // Pas de role="button" : il retirerait au <th> son rôle d'en-tête de
      // colonne, le seul qui admette aria-sort (axe-core, story 42.3).
      th.tabIndex = 0;
      const activate = () => {
        onChange(nextSort(getSort(), th.dataset.k));
        refreshAria();
      };
      th.addEventListener('click', activate);
      th.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          activate();
        }
      });
    });
    refreshAria();
  },

  downloadText(filename, text, mime) {
    const blob = new Blob([text], { type: mime || 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  },

  /** Export PNG d'un élément SVG (rendu → canvas → téléchargement). */
  svgToPng(svgEl, filename, scale) {
    const xml = new XMLSerializer().serializeToString(svgEl);
    const vb = svgEl.viewBox.baseVal;
    const w = (vb && vb.width) || svgEl.clientWidth || 1000;
    const h = (vb && vb.height) || svgEl.clientHeight || 300;
    const img = new Image();
    const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const k = scale || 2;
      canvas.width = w * k;
      canvas.height = h * k;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#faf6ec';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        a.click();
        URL.revokeObjectURL(a.href);
      }, 'image/png');
    };
    img.src = url;
  },
};

// EF require()-able côté test (stateBadge, testé directement — voir
// test/stateBadgeCheckFail.test.js) grâce à la garde `typeof module`, même
// schéma que stage.js/compare.js/editor.js/archives.js. Aucune référence à
// document/window en dehors des méthodes elles-mêmes (appelées à la
// demande, jamais au chargement du module) : sûr à charger tel quel côté
// navigateur comme côté Node.
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    EF.invite = e;
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = EF;
