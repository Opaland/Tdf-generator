'use strict';
// Écran 4 : mode archives — import Wikipédia d'une édition, reconstruction des
// étapes par le pipeline standard, affichage distance officielle vs reconstituée.

async function importYear({ replace = false } = {}) {
  const year = document.getElementById('f-year').value;
  const category = document.getElementById('f-category').value;
  const msg = document.getElementById('import-msg');
  const btn = document.getElementById('btn-import');
  btn.disabled = true;
  msg.textContent = `Import de l'édition ${category === 'femmes' ? 'Femmes ' : ''}${year} depuis Wikipédia…`;
  try {
    // Aller-retour réseau externe (Wikipédia) côté serveur en plus du
    // nôtre — le délai par défaut d'EF.api() (pensé pour un appel local)
    // serait trop court ici.
    const res = await EF.api('/api/editions/import', { method: 'POST', body: { year: Number(year), category, replace }, timeoutMs: 60000 });
    msg.textContent = `✔ ${res.stages.length} étape${res.stages.length > 1 ? 's' : ''} importée${res.stages.length > 1 ? 's' : ''}.`;
    await loadEditions();
  } catch (err) {
    if (err.status === 409) {
      showReimportChoice(msg, err.message);
      await loadEditions(); // l'édition existante, à jour (génération en cours comprise)
    } else msg.textContent = 'Erreur : ' + err.message;
  } finally {
    btn.disabled = false;
  }
}

/** Réimport refusé par le serveur (409) : l'édition a des étapes générées.
 * Rien n'est effacé sans un second geste explicite — vignettes mythiques,
 * « défi du jour » et champ année passent tous par importYear() (revue
 * globale du 19/10/2026 : un clic sur un widget détruisait le travail). */
function showReimportChoice(msg, text) {
  msg.textContent = `${text}. L'édition existante est affichée ci-dessous. `;
  const again = document.createElement('button');
  again.type = 'button';
  again.className = 'btn secondary';
  again.textContent = 'Réimporter quand même';
  again.addEventListener('click', EF.confirmClick(again, {
    confirmText: 'confirmer : effacer les étapes générées ?',
    // Le bouton disparaît avec le message : le focus va au message (annoncé
    // par aria-live) plutôt que de retomber sur <body>.
    onConfirm: async () => { msg.focus(); await importYear({ replace: true }); },
  }));
  msg.appendChild(again);
}

// Import en masse : toutes les éditions 1903 → 2026 (hors guerres mondiales),
// une à une côté serveur (pipeline/importer.js, importAllEditions()). La
// route de démarrage répond tout de suite (202) — la progression réelle
// (des dizaines d'appels réseau Wikipédia successifs, respectant le même
// rate limit que l'import d'une seule année) est suivie par sondage du
// statut, même idiome que generateAll() ci-dessous pour une étape.
async function importAllYears() {
  const btn = document.getElementById('btn-import-all');
  const msg = document.getElementById('import-all-msg');
  btn.disabled = true;
  msg.textContent = 'Démarrage…';
  try {
    await EF.api('/api/editions/import-all', { method: 'POST' });
    let status = { running: true, total: 0, done: 0, imported: [], failed: [] };
    while (status.running) {
      await new Promise((r) => setTimeout(r, 1500));
      status = await EF.api('/api/editions/import-all/status');
      msg.textContent = status.total
        ? `${status.done}/${status.total} années traitées — ${status.imported.length} importées, ${status.failed.length} échouées`
        : 'Démarrage…';
    }
    const failedYears = status.failed.map((f) => f.year);
    const skipped = status.skipped || [];
    msg.textContent = `✔ ${status.imported.length}/${status.total} éditions importées`
      + (skipped.length ? ` — ${skipped.length} déjà générée${skipped.length > 1 ? 's' : ''}, laissée${skipped.length > 1 ? 's' : ''} intacte${skipped.length > 1 ? 's' : ''}` : '')
      + (failedYears.length
        ? ` — ${failedYears.length} échouées (${failedYears.slice(0, 5).join(', ')}${failedYears.length > 5 ? '…' : ''}, détail en console)`
        : '.');
    if (status.failed.length) console.warn('Import en masse : années échouées', status.failed);
    await loadEditions();
  } catch (err) {
    msg.textContent = 'Erreur : ' + err.message;
  } finally {
    btn.disabled = false;
  }
}

// Site public (mode statique, story 41.5) : pas de route /api pour le
// mini-site d'une édition — le fichier pré-construit, s'il existe, est
// référencé par data/sitelinks.json (comme tourmap.js) ; sinon pas de lien.
// Les boutons de génération, qui écrivent, n'y sont pas affichés.
// typeof : stageRow et miniSiteLink sont aussi chargés sous Node (tests).
const isStatic = () => typeof window !== 'undefined' && !!window.EF_STATIC;

async function loadSiteLinks() {
  if (!isStatic()) return null;
  try {
    return await (await fetch('data/sitelinks.json')).json();
  } catch {
    return {};
  }
}

function miniSiteLink(editionId, siteLinks) {
  if (!siteLinks) return `<a class="btn secondary" href="/api/editions/${editionId}/export.html">Mini-site HTML</a>`;
  const file = siteLinks[editionId];
  return file && /^tour-[\w-]+\.html$/.test(file) ? `<a class="btn secondary" href="${file}">Mini-site HTML</a>` : '';
}

function stageRow(s) {
  const delta = EF.distanceDelta(s.official_distance_km, s.generated_distance_km);
  // EF.distanceDelta() renvoie null pour generated_distance_km === 0 (ville de
  // départ = ville d'arrivée, aucun waypoint intermédiaire curé — motif réel
  // présent dans pipeline/data/historic_routes.json, ex. 1975 étape 22 Paris →
  // Paris), pas seulement quand la valeur manque. Contrairement aux 3 autres
  // appelants d'EF.formatDelta() (stage.js, tourmap.js), cette ligne appelait
  // formatDelta(delta) sans revérifier `delta != null` : delta.toFixed(1) sur
  // null plantait, interrompant silencieusement toute la boucle de
  // runLoadEditions() avant d'ajouter l'édition en cours ni les suivantes au
  // DOM (trouvaille de revue-personas, persona développeur + QA).
  return `<tr>
    <td><a href="/stage.html?id=${s.id}">${EF.esc(s.name)}</a>
      ${s.is_curated ? '<span class="badge sourced-badge" title="points de passage vérifiés (historic_routes.json), pas seulement villes Wikipédia">sourcé</span>' : ''}</td>
    <td>${EF.esc(EF.day(s.date) || '')}</td>
    <td>${EF.esc(s.stage_type || '—')}</td>
    <td>${s.official_distance_km ? EF.dec(s.official_distance_km) + ' km' : '—'}</td>
    <td>${EF.sansParcours(s) ? '<span class="meta-line">non reconstitué</span>' : s.generated_distance_km != null
      ? `${EF.dec(s.generated_distance_km)} km${delta != null ? ` <span class="meta-line">(${EF.formatDelta(delta)})</span>` : ''}${EF.ecartFort(s) ? ' <span class="badge partial-badge">tracé peu fiable</span>' : ''}`
      : '—'}</td>
    <td>${EF.stateBadge(s.state, s.checks)} ${s.state === 'generating' && s.progress ? `<span class="meta-line">${EF.esc(s.progress.step || '')} ${Number(s.progress.percent) || 0}%</span>` : ''}</td>
    <td>${s.state !== 'generating' && !isStatic() && !(s.state === 'done' && s.source && s.source.trace) ? `<button class="secondary" data-gen="${s.id}"${s.state === 'done' ? ` title="Régénérer" aria-label="Régénérer l'étape ${EF.esc(s.name)}"` : ''}>${s.state === 'done' ? '↻' : '▶ Générer'}</button>` : ''}</td>
  </tr>`;
}

async function generateAll(editionId, btn) {
  btn.disabled = true;
  try {
    const ed = await EF.api(`/api/editions/${editionId}`);
    for (const s of ed.stages) {
      if (s.state === 'done') continue;
      await EF.api(`/api/stages/${s.id}/generate`, { method: 'POST' });
      // attendre la fin de cette étape avant la suivante (respect des rate limits)
      let state = 'generating';
      while (state === 'generating' || state === 'draft') {
        await new Promise((r) => setTimeout(r, 1200));
        const cur = await EF.api(`/api/stages/${s.id}`);
        state = cur.stage.state;
        await loadEditions(); // rafraîchit la progression affichée
      }
    }
  } finally {
    btn.disabled = false;
    loadEditions();
  }
}

// « Éditions explorées » (backlog #10 section D, gamification inspirée
// d'Explorer Tiles de VeloViewer) — cadrage volontaire, pas une simple
// copie : ÉtapeForge n'a aucune notion géographique de tuile (contrairement
// à VeloViewer, qui suit une grille de tuiles de carte réellement roulées),
// et le modèle de données n'a aucune notion d'utilisateur avant une future
// authentification multi-compte — donc pas de « mes » tuiles explorées,
// une seule vue globale à l'instance. La « tuile » ici est une édition déjà
// importée, colorée selon combien de ses étapes ont été générées. Dérivé
// entièrement des données déjà chargées par loadEditions() — aucune
// nouvelle route ni persistance, /api/editions donne déjà stage_count et
// done_count par édition.
function renderExplorerGrid(editions) {
  const box = document.getElementById('explorer-box');
  const grid = document.getElementById('explorer-grid');
  const known = editions.filter((x) => !x.is_custom && x.year).sort((a, b) => a.year - b.year);
  if (!known.length) { box.style.display = 'none'; return; }
  box.style.display = 'block';
  grid.innerHTML = known.map((e) => {
    const status = e.done_count >= e.stage_count && e.stage_count > 0
      ? 'complete'
      : e.done_count > 0 ? 'partial' : 'unexplored';
    const title = status === 'complete'
      ? `${e.year} : toutes les étapes générées (${e.done_count}/${e.stage_count})`
      : status === 'partial'
        ? `${e.year} : ${e.done_count}/${e.stage_count} étapes générées`
        : `${e.year} : importée, aucune étape générée`;
    // Le statut ne doit pas reposer sur la seule couleur (daltonisme, ou
    // survol au clavier/tactile qui n'affiche pas le title) — glyphe
    // visible directement sur la tuile, même esprit que ✓/⚠/✗ sur
    // .checks .st ailleurs dans l'app. Trouvaille de revue-personas.
    const glyph = status === 'complete' ? '✓' : status === 'partial' ? '½' : '';
    // Identifiée par l'id d'édition, pas par l'année : Hommes et Femmes de
    // la même année donnaient deux tuiles « 2022 » identiques, et le clic sur
    // la tuile Femmes ouvrait toujours l'édition Hommes (revue globale du
    // 19/10/2026).
    const label = e.category === 'femmes' ? `${e.year} F` : String(e.year);
    const fullTitle = e.category === 'femmes' ? `Tour de France Femmes ${title}` : title;
    return `<button type="button" class="explorer-tile explorer-tile-${status}" data-explorer-id="${e.id}" title="${EF.esc(fullTitle)}">${glyph ? `<span class="explorer-tile-glyph">${glyph}</span> ` : ''}${label}</button>`;
  }).join('');
  grid.querySelectorAll('[data-explorer-id]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const edition = known.find((e) => String(e.id) === btn.dataset.explorerId);
      if (!edition) return;
      // Le filtre « au moins un point sourcé par étape » peut avoir retiré le <details> de
      // cette édition du DOM alors que sa tuile reste affichée (la grille
      // liste toutes les éditions importées, indépendamment du filtre) —
      // trouvaille de relecture adverse : le clic ne faisait alors
      // silencieusement rien. Décocher le filtre et recharger si besoin
      // avant de chercher la cible.
      const sourcedOnlyBox = document.getElementById('f-sourced-only');
      if (sourcedOnlyBox.checked) {
        sourcedOnlyBox.checked = false;
        await loadEditions(); // sérialisé (voir loadEditions) — jamais deux rechargements concurrents
      }
      // La cible peut ne pas encore exister au moment précis où ce clic
      // s'exécute (rechargement d'une autre origine encore en cours,
      // désormais sérialisé mais pas instantané) — quelques tentatives
      // courtes plutôt qu'un clic mort au premier essai raté (trouvaille
      // de relecture adverse, 3e tour : la fenêtre existe même sans
      // action de ce clic-ci, dès que #editions est en cours de
      // reconstruction par un autre appelant de loadEditions()).
      for (let i = 0; i < 10; i++) {
        const target = document.querySelector(`#editions details[data-ed="${edition.id}"]`);
        if (target) {
          target.open = true;
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
    })
  );
}

// loadEditions() a plusieurs points d'entrée indépendants qui ne se
// coordonnaient pas (chargement initial, sondage de progression, filtre
// sourced-only, clic sur une tuile explorateur, génération en lot) —
// chacun fait son propre `#editions.innerHTML = ''` puis reconstruit par
// appendChild : deux exécutions concurrentes se marchent dessus et
// produisent un DOM incohérent (éditions dupliquées ou manquantes),
// trouvaille de relecture adverse (3e tour, reproduit deux fois avec des
// résultats différents). Une chaîne de promesses sérialise tous les
// appels — chacun attend son tour puis s'exécute avec les données/coches
// à jour au moment où il démarre, jamais en parallèle d'un autre.
let editionsLoadChain = Promise.resolve();
function loadEditions() {
  editionsLoadChain = editionsLoadChain.then(runLoadEditions, runLoadEditions);
  return editionsLoadChain;
}

async function runLoadEditions() {
  const editions = await EF.api('/api/editions');
  const box = document.getElementById('editions');
  const sourcedOnly = document.getElementById('f-sourced-only').checked;
  renderExplorerGrid(editions);
  // Détails des éditions demandés en parallèle, et liste remplacée d'un bloc
  // une fois construite : une requête en série par édition (113 au catalogue
  // complet) à chaque sondage de 1,5 s, avec la liste vidée d'abord,
  // faisait clignoter la page et perdre le défilement (revue globale du
  // 19/10/2026).
  const shown = editions.filter((x) => !x.is_custom && x.year)
    .filter((e) => !sourcedOnly || (e.stage_count > 0 && e.curated_stage_count === e.stage_count));
  // allSettled : une édition supprimée entre la liste et son détail (404) ne
  // fait plus tomber toute la liste — elle seule affiche son erreur.
  // Site public (issue #694) : détail chargé à l'ouverture seulement — une
  // requête par édition au chargement (236 requêtes, 9 s sur le site).
  const lazy = isStatic();
  const ouvertes = new Set([...box.querySelectorAll('details[open]')].map((d) => d.dataset.ed));
  const ouverteAuDepart = (e) => ouvertes.has(String(e.id)) || String(e.year) === '1903';
  const fulls = await Promise.allSettled(shown.map((e) => (lazy && !ouverteAuDepart(e) ? Promise.resolve(null) : EF.api(`/api/editions/${e.id}`))));
  const siteLinks = await loadSiteLinks();
  // États ouvert/fermé lus APRÈS l'attente : un <details> ouvert pendant les
  // requêtes se refermait à la reconstruction (relecture adverse).
  const openStates = {};
  box.querySelectorAll('details').forEach((d) => (openStates[d.dataset.ed] = d.open));
  const dets = [];
  shown.forEach((e, i) => {
    if (fulls[i].status === 'rejected') {
      const det = document.createElement('details');
      det.dataset.ed = e.id;
      det.innerHTML = `<summary style="cursor:pointer;font-weight:700;padding:8px 0">${EF.esc(e.name)} — détail indisponible (${EF.esc(fulls[i].reason?.message || 'erreur')})</summary>`;
      dets.push(det);
      return;
    }
    const fullySourced = e.stage_count > 0 && e.curated_stage_count === e.stage_count;
    const det = document.createElement('details');
    det.dataset.ed = e.id;
    det.open = openStates[e.id] !== undefined ? openStates[e.id] : String(e.year) === '1903';
    const full = fulls[i].value;
    // Édition pas encore courue (#1120) : « sourcée » ou « partielle » parle
    // de points transcrits, qui n'existent pas encore.
    const sourceBadge = e.source && e.source.annonce
      ? '<span class="badge partial-badge">parcours annoncé, course à venir</span>'
      : fullySourced
      ? '<span class="badge sourced-badge">au moins un point sourcé par étape</span>'
      : `<span class="badge partial-badge">reconstruction partielle (${e.curated_stage_count || 0}/${e.stage_count} étapes sourcées)</span>`;
    const loin = Number(e.far_stage_count) || 0;
    const loinBadge = loin
      ? ` <span class="badge partial-badge">${loin} étape${loin > 1 ? 's' : ''} à plus de ${EF.ECART_FORT_PCT} % de la distance ${e.source && e.source.annonce ? 'annoncée' : 'officielle'}</span>`
      : '';
    const resume = `
      <summary style="cursor:pointer;font-weight:700;padding:8px 0">${EF.esc(e.name)} — ${e.stage_count} étape${e.stage_count > 1 ? 's' : ''}
        (${e.done_count || 0} ${isStatic() ? 'reconstituée' : 'générée'}${(e.done_count || 0) > 1 ? 's' : ''}) ${sourceBadge}${loinBadge}</summary>`;
    const corps = (f) => `
      <div class="card">
        ${f.source && f.source.notes ? `<div class="note">${EF.esc(f.source.notes)}</div>` : ''}
        ${f.source ? `<p class="meta-line">Sources : liste des étapes — ${EF.esc(f.source.liste_etapes || '')} ; points de passage — ${EF.esc(f.source.points_de_passage || '')}</p>` : ''}
        <div class="toolbar">
          ${isStatic() ? '' : `<button data-genall="${e.id}">▶ Générer toutes les étapes</button>`}
          <a class="btn secondary" href="/tour.html?edition=${e.id}">Carte globale</a>
          ${miniSiteLink(e.id, siteLinks)}
        </div>
        <div class="scrollx" tabindex="0" role="region" aria-label="Étapes de ${EF.esc(e.name || 'l’édition')} (tableau défilant)">
          <table class="stage-list">
            <thead><tr><th>Étape</th><th>Date</th><th>Type</th><th>Dist. officielle</th><th>Reconstitution</th><th>État</th><th><span class="sr-only">Actions</span></th></tr></thead>
            <tbody>${f.stages.map(stageRow).join('')}</tbody>
          </table>
        </div>
      </div>`;
    if (!full) {
      det.innerHTML = `${resume}<div class="card"><p class="meta-line">Chargement du détail…</p></div>`;
      det.addEventListener('toggle', async function charger() {
        if (!det.open) return;
        det.removeEventListener('toggle', charger);
        try {
          det.innerHTML = resume + corps(await EF.api(`/api/editions/${e.id}`));
          det.open = true;
        } catch (err) {
          det.querySelector('.card').innerHTML = `<p class="meta-line">Détail indisponible (${EF.esc(err.message)}) — refermer et rouvrir pour réessayer.</p>`;
          det.addEventListener('toggle', charger); // nouvel essai à la prochaine ouverture
        }
      });
    } else det.innerHTML = resume + corps(full);
    dets.push(det);
  });
  // Filtre sans résultat : le dire, plutôt qu'une liste vide (issue #915).
  if (!dets.length) {
    const vide = document.createElement('p');
    vide.className = 'meta-line';
    vide.id = 'editions-vide';
    vide.textContent = sourcedOnly
      ? 'Aucune édition n’a toutes ses étapes sourcées pour l’instant. Décochez le filtre pour voir toutes les éditions.'
      : 'Aucune édition à afficher.';
    dets.push(vide);
  }
  box.replaceChildren(...dets);
  box.querySelectorAll('[data-gen]').forEach((b) =>
    b.addEventListener('click', async () => {
      await EF.api(`/api/stages/${b.dataset.gen}/generate`, { method: 'POST' });
      pollWhileGenerating();
    })
  );
  box.querySelectorAll('[data-genall]').forEach((b) =>
    b.addEventListener('click', () => generateAll(b.dataset.genall, b))
  );
  return editions;
}

let pollTimer = null;
let pollFailures = 0;
async function pollWhileGenerating() {
  clearTimeout(pollTimer);
  try {
    await loadEditions();
  } catch (err) {
    // Même trouvaille que poll() (frontend/stage.js) : une panne réseau
    // transitoire pendant le sondage faisait rejeter loadEditions() sans
    // aucun catch — sondage arrêté en silence, liste figée sur un état
    // "génération…" périmé jusqu'au rechargement manuel de la page.
    pollFailures++;
    console.error('pollWhileGenerating :', err);
    pollTimer = setTimeout(pollWhileGenerating, Math.min(1500 * pollFailures, 10000));
    return;
  }
  pollFailures = 0;
  const anyRunning = document.body.innerHTML.includes('génération…');
  if (anyRunning) pollTimer = setTimeout(pollWhileGenerating, 1500);
}

async function loadMythicGrid() {
  const grid = document.getElementById('mythic-grid');
  const highlights = await EF.api('/api/editions/highlights');
  grid.innerHTML = highlights.map((h) => `
    <button type="button" class="mythic-card" data-mythic-year="${h.year}">
      <span class="year">${h.year}</span>
      <span class="highlight">${EF.esc(h.highlight)}</span>
    </button>`).join('');
  grid.querySelectorAll('[data-mythic-year]').forEach((btn) =>
    btn.addEventListener('click', () => {
      document.getElementById('f-year').value = btn.dataset.mythicYear;
      importYear();
    })
  );
}

// Garde typeof : pollWhileGenerating est require()-able côté test (voir
// test/archivesPoll.test.js) sans DOM — même schéma que stage.js/compare.js.
// ---------------------------------------------------------------- recherche par lieu (Epic 32)

const NEAR_BASIS = {
  trace: 'distance au tracé reconstitué',
  waypoint: 'distance au point de passage le plus proche (étape importée, pas encore générée)',
  'waypoint-segment': 'estimation : ligne droite entre deux points de passage proches (étape importée, pas encore générée)',
  'itinerary-point': 'distance à la ville traversée la plus proche, d\'après les lieux transcrits de l\'étape',
  'itinerary-segment': 'estimation : ligne droite entre deux villes voisines des lieux transcrits de l\'étape',
  'curated-point': 'distance au point de passage curé le plus proche (édition pas encore importée)',
  'curated-segment': 'estimation : ligne droite entre deux points de passage curés (édition pas encore importée)',
  endpoint: 'distance à la ville de départ ou d\'arrivée seulement : le parcours entre les deux n\'est pas connu pour cette étape',
};
const GEOCODE_WARN = {
  ambigu: ' — ville homonyme possible (la plus peuplée a été retenue)',
  // Point placé à la main au plus près (côte rattachée au village sous le
  // sommet, route ou hameau voisin) : la note de l'étape dit pourquoi.
  ambiguous: ' — position du point approchée (voir la note de l\'étape)',
  approx: ' — position de la ville approximative',
  verifie: ' — position de la ville corrigée automatiquement (seule compatible avec la longueur des étapes)',
};

/** Contrôle de l'itinéraire détaillé (scripts/check-itineraries.js) : la
 * route reliant les villes du profil retrouve-t-elle son kilométrage ?
 * L'écart s'affiche toujours, dans la tolérance ou non (décision du
 * 18/10/2026 : mesurer et afficher, ne rien masquer). */
function routeCheckText(rc) {
  if (!rc || !Number.isFinite(Number(rc.deltaPct)) || !Number.isFinite(Number(rc.tolerancePct))) return ' — itinéraire non contrôlé par routage';
  const d = Number(rc.deltaPct);
  const pct = EF.formatDelta(d).replace(',0 %', ' %');
  const tol = `±${Number(rc.tolerancePct).toLocaleString('fr-FR')} %`;
  const cov = Number.isFinite(Number(rc.coveragePct)) && rc.coveragePct != null && Number(rc.coveragePct) < 95
    ? `, sur ${Number(rc.coveragePct).toLocaleString('fr-FR')} % de l'étape seulement` : '';
  const car = Number(rc.carLegs) > 0 && Number(rc.legs) > 0 && Number(rc.carLegs) * 2 >= Number(rc.legs) ? ', mesure routée surtout en voiture' : '';
  return Math.abs(d) <= Number(rc.tolerancePct)
    ? ` — itinéraire contrôlé : route à ${pct} du kilométrage officiel (tolérance ${tol}${cov}${car})`
    : ` — itinéraire hors tolérance ${tol} : route à ${pct} du kilométrage officiel${cov}${car} — position de villes ou parcours à vérifier`;
}

/** Rendu des résultats de GET /api/search/near. Tout texte venu de l'API
 * passe par EF.esc ; les nombres par Number(). */
function nearResultsHtml(data) {
  const km = (m) => (Number(m) / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  const place = `<p class="meta-line">Lieu retenu : <b>${EF.esc(data.place.label)}</b> (${Number(data.place.lat).toFixed(4)}, ${Number(data.place.lon).toFixed(4)})</p>`;
  const c = data.coverage;
  const coverage = `<p class="meta-line">Recherché dans ${Number(c.trackedStages)} étape(s) reconstituée(s), ${Number(c.waypointStages)} étape(s) importée(s) non générée(s), ${c.itineraryStages ? `${Number(c.itineraryStages)} étape(s) au parcours détaillé, ` : ''}${Number(c.curatedStages)} étape(s) curée(s)` +
    `${c.townStages ? ` et, pour ${Number(c.townStages)} autre(s) étape(s), leurs seules villes de départ et d'arrivée` : ''}. ` +
    'Le passage entre deux villes n\'est connu que pour les étapes reconstituées, au profil détaillé ou curées : un village traversé en cours d\'étape peut manquer.</p>';
  if (!data.results.length) {
    return place + `<p><b>Aucun passage trouvé à moins de ${Number(data.radiusKm)} km</b> dans les étapes couvertes — ce n'est pas la preuve qu'aucun Tour n'y est passé.</p>` + coverage;
  }
  const items = data.results.map((r) => {
    const cat = r.category === 'femmes' ? ' (Femmes)' : '';
    const stage = r.stage === '0' ? 'prologue' : `étape ${EF.esc(r.stage)}`;
    const title = `<b>${Number(r.year)}${cat}</b> — ${stage}${r.name ? ` : ${EF.esc(r.name)}` : ''}`;
    const near = r.basis === 'endpoint'
      ? ` de ${EF.esc(r.nearestLabel)} (ville ${r.endpointRole === 'départ' ? 'de départ' : 'd\'arrivée'})`
      : r.nearestLabel ? `, près de ${EF.esc(r.nearestLabel)}${Number.isFinite(r.nearestKm) ? ` (km ${EF.esc(Number(r.nearestKm).toLocaleString('fr-FR'))})` : ''}` : '';
    // Source citée (règle 12) : lien externe https seulement.
    const source = typeof r.sourceUrl === 'string' && /^https:\/\//.test(r.sourceUrl)
      ? ` · <a href="${EF.esc(r.sourceUrl)}" target="_blank" rel="noopener noreferrer">${r.sourceKind === 'itineraire' ? 'itinéraire publié par un site tiers' : 'profil officiel'}</a>` : '';
    const check = String(r.basis).startsWith('itinerary-') ? EF.esc(routeCheckText(r.routeCheck)) : '';
    const warn = r.basis === 'endpoint' || String(r.basis).startsWith('itinerary-') ? EF.esc(GEOCODE_WARN[r.geocodeConfidence] || '') : '';
    const date = r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? ` (${EF.esc(new Date(r.date + 'T00:00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC' }))})` : '';
    const link = r.stageId != null ? ` · <a href="/stage.html?id=${Number(r.stageId)}">voir l'étape</a>` : '';
    return `<li class="fauxplat-item">${title} — à <b>${km(r.distanceM)} km</b>${near}${link}${source}${date}<br><span class="meta-line">${EF.esc(NEAR_BASIS[r.basis] || r.basis)}${warn}${check}</span></li>`;
  }).join('');
  return place + `<ul class="fauxplat-list">${items}</ul>` + coverage;
}

/** Homonymes : un bouton par commune (département visible), jamais un choix
 * fait à la place de l'utilisateur. */
function nearCandidatesHtml(data) {
  const items = data.candidates.map((c, i) => `<li><button type="button" class="secondary" data-cand="${i}">${EF.esc(c.label)}</button></li>`).join('');
  return `<p>Plusieurs lieux portent ce nom : lequel ?</p><ul class="fauxplat-list">${items}</ul>`;
}

async function runNearSearch(params) {
  const out = document.getElementById('near-results');
  const radius = document.getElementById('near-radius').value;
  out.innerHTML = '<p class="meta-line">Recherche…</p>';
  try {
    const qs = new URLSearchParams({ ...params, radiusKm: radius }).toString();
    const data = await EF.api(`/api/search/near?${qs}`, { timeoutMs: 60000 });
    if (data.candidates) {
      out.innerHTML = nearCandidatesHtml(data);
      out.querySelectorAll('button[data-cand]').forEach((b) => b.addEventListener('click', () => {
        const c = data.candidates[Number(b.dataset.cand)];
        runNearSearch({ lat: String(c.lat), lon: String(c.lon), label: c.label });
      }));
      return;
    }
    out.innerHTML = nearResultsHtml(data);
  } catch (err) {
    out.textContent = `Erreur : ${err.message}`;
  }
}

function searchNearPlace(e) {
  e.preventDefault();
  runNearSearch({ q: document.getElementById('near-q').value.trim() });
}

if (typeof document !== 'undefined') {
document.addEventListener('DOMContentLoaded', async () => {
  // Site statique : pas de serveur pour géocoder ni chercher ; la recherche
  // se fait dans l'index des lieux de passage (story 41.7).
  if (window.EF_STATIC) {
    document.getElementById('near-box').innerHTML = '<h2 style="margin-top:0">Le Tour est-il passé près de chez vous ?</h2>' +
      '<p><a class="btn" href="/passages.html">Chercher une commune ou autour de ma position</a></p>';
  }
  else document.getElementById('near-form').addEventListener('submit', searchNearPlace);
  await EF.initChrome('archives');
  document.getElementById('btn-import').addEventListener('click', importYear);
  document.getElementById('btn-import-all').addEventListener('click', importAllYears);
  document.getElementById('f-sourced-only').addEventListener('change', () => loadEditions());
  // Pas de .catch() ici plantait silencieusement (rejet de promesse non
  // géré) en mode EF_STATIC, où /api/editions/highlights n'a pas
  // d'équivalent statique — la grille de vignettes restait juste vide,
  // jamais visible en pratique donc jamais remarqué jusqu'ici.
  if (!window.EF_STATIC) loadMythicGrid().catch(() => {});
  let editions = [];
  try {
    editions = await loadEditions();
  } catch (err) {
    // Le sondage démarre quand même : il réessaie (pollWhileGenerating).
    document.getElementById('import-msg').textContent = 'Erreur de chargement des éditions : ' + err.message;
  }
  // Première visite : proposer la démo 1903 automatiquement.
  if (!editions.some((e) => e.year === 1903)) {
    document.getElementById('import-msg').textContent =
      '1903 pas encore importé — cliquez « Importer l\'année » pour charger la démo.';
  }
  pollWhileGenerating();

  // Défi du jour (backlog #10, section D) : lien /archives.html?year=X&auto=1
  // depuis l'écran d'accueil — présélectionne et importe directement l'année
  // suggérée, même geste qu'un clic sur une vignette mythique.
  const qsYear = EF.qs('year');
  if (qsYear && EF.qs('auto') === '1') {
    document.getElementById('f-year').value = qsYear;
    importYear();
  }
});
}

if (typeof module !== 'undefined' && module.exports) module.exports = { pollWhileGenerating, stageRow, miniSiteLink, nearResultsHtml, nearCandidatesHtml, GEOCODE_WARN };
