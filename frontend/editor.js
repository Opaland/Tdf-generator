'use strict';
// Écran 1 : éditeur d'étape — formulaire + waypoints ordonnés avec autocomplétion
// géocodage + carte Leaflet de prévisualisation (ajout de waypoint par clic).
// Avec ?id=<n> : mode édition d'une étape existante (mise à jour + regénération).

let map;
let markersLayer;
let waypoints = []; // {label, kind, lat, lon}
let editingId = null; // id de l'étape en cours de modification (mode édition)
// Cibles de « Décris ton étape » (story 43.5) : distance, dénivelé, cols,
// lieux à éviter, gardées jusqu'à la génération pour le bilan.
let decrisCibles = null;

/** État final d'une génération lancée (POST …/generate répond 202) : sonde
 * l'étape jusqu'à « done » ou « error », 10 minutes au plus. */
async function attendreGeneration(id, { pasMs = 1500, maxMs = 600000 } = {}) {
  const fin = Date.now() + maxMs;
  for (;;) {
    const full = await EF.api(`/api/stages/${id}`);
    if (full.stage.state === 'done' || full.stage.state === 'error') return full;
    if (Date.now() > fin) throw new Error('génération trop longue : ouvrir l\'étape plus tard');
    await new Promise((r) => setTimeout(r, pasMs));
  }
}

/** « Décris ton étape » (story 43.5, issue #760) : zone affichée seulement
 * si Claude est disponible dans cet éditeur local ; remplit le nom et les
 * points de passage (libellés seulement, géocodés à la génération). */
async function initDecris() {
  const section = document.getElementById('decris-section');
  // En mode édition, la description remplacerait l'étape ouverte et ses
  // points sourcés : la zone ne sert qu'à créer une étape (relecture).
  // editingId n'est posé qu'après loadEditions() : lire l'URL (relecture).
  if (!section || window.EF_STATIC || editingId || EF.qs('id')) return;
  let etat;
  try { etat = await EF.api('/api/claude/decris'); } catch { return; }
  if (!etat || !etat.disponible) return;
  section.hidden = false;
  const btn = document.getElementById('btn-decris');
  const msg = document.getElementById('decris-msg');
  btn.addEventListener('click', async () => {
    const demande = document.getElementById('decris-texte').value.trim();
    if (demande.length < 3) { msg.textContent = 'Décrivez l\'étape en une phrase.'; return; }
    btn.disabled = true;
    msg.textContent = 'Claude lit la demande…';
    document.getElementById('decris-bilan').textContent = '';
    try {
      const r = await EF.api('/api/claude/decris', { method: 'POST', body: { demande }, timeoutMs: 120000 });
      if (r.ambigu) {
        decrisCibles = null;
        msg.textContent = `Demande à préciser : ${r.ambigu}`;
        return;
      }
      // Nouvelle description = nouvelle étape : ne jamais écraser celle
      // générée par la description précédente (relecture de fin de routine).
      editingId = null;
      document.querySelector('main h1').textContent = 'Éditeur d\'étape';
      document.getElementById('btn-generate').textContent = 'Générer l\'étape ▶';
      modeEnregistrer(null);
      document.getElementById('f-name').value = r.nom;
      waypoints = r.waypoints.map((w) => ({ label: w.label, kind: w.kind, lat: null, lon: null }));
      decrisCibles = r.cibles;
      render();
      msg.textContent = 'Points de passage remplis : vérifiez-les, puis générez l\'étape.';
    } catch (e) {
      msg.textContent = `Erreur : ${e.message}`;
    } finally {
      btn.disabled = false;
    }
  });
}

/**
 * Défi du jour (backlog #10, section D) : suggère une édition mythique au
 * chargement de l'écran d'accueil, pour donner une raison de revenir
 * régulièrement — réutilise historicHighlights() (déjà la source des
 * vignettes Archives, backlog #10 section D antérieur), pas une nouvelle
 * notion de donnée. Index dérivé de la date du jour (pas Math.random()) :
 * le même défi toute la journée pour tout le monde, change le lendemain.
 * Absent en mode EF_STATIC (démo GitHub Pages en lecture seule) — l'endpoint
 * /api/editions/highlights n'a pas d'équivalent statique pré-généré, et une
 * incitation « revenez demain » n'a pas de sens sur une démo figée.
 */
/** Index stable pour une date donnée (même jour → même index, partout, sans Math.random()). */
function challengeIndexForDate(date, length) {
  const seed = date.getFullYear() * 372 + date.getMonth() * 31 + date.getDate();
  return ((seed % length) + length) % length;
}

async function loadChallengeOfTheDay() {
  if (window.EF_STATIC) return;
  const box = document.getElementById('challenge-box');
  try {
    const highlights = await EF.api('/api/editions/highlights');
    if (!highlights.length) return;
    const pick = highlights[challengeIndexForDate(new Date(), highlights.length)];
    document.getElementById('challenge-text').textContent = `${pick.year} — ${pick.highlight}`;
    document.getElementById('challenge-link').href = `/archives.html?year=${pick.year}&auto=1`;
    box.style.display = '';
  } catch {
    // Pas de backend joignable, ou highlights indisponible : la suggestion
    // n'est pas essentielle, l'éditeur reste utilisable sans elle.
  }
}

// Suggestion de prochaine étape (backlog #10) : /api/suggest-next pondère
// par variété de terrain déjà générée, pas par ordre d'ajout — voir la
// route côté serveur pour l'algorithme et le cas "aucun signal" explicite.
async function loadSuggestNext() {
  if (window.EF_STATIC) return;
  const box = document.getElementById('suggest-box');
  try {
    const { suggestion, reason } = await EF.api('/api/suggest-next');
    if (!suggestion) return;
    document.getElementById('suggest-text').textContent =
      `${suggestion.name}${suggestion.stage_type ? ` (${suggestion.stage_type})` : ''}`;
    document.getElementById('suggest-link').href = `/?id=${suggestion.id}`;
    document.getElementById('suggest-reason').textContent = reason || '';
    box.style.display = '';
  } catch {
    // Idem : suggestion non essentielle, l'éditeur reste utilisable sans elle.
  }
}

// Points marqués « col » : le type revient quand un col passé en tête par
// ↑/↓ redescend parmi les passages.
const cols = new WeakSet();

/** Types d'une liste réordonnée (#1105) : départ en tête, arrivée à la fin
 * (ou col : arrivée au sommet), jamais l'un ou l'autre au milieu. */
function recalerTypes(points) {
  points.forEach((w, i) => {
    if (w.kind === 'col') cols.add(w);
    if (i === 0) w.kind = 'start';
    else if (cols.has(w)) w.kind = 'col';
    else if (i === points.length - 1) w.kind = 'finish';
    else if (w.kind === 'start' || w.kind === 'finish') w.kind = 'via';
  });
  return points;
}

/** Nouveau point avant l'arrivée : bouton « + Ajouter » et clic sur la carte. */
function insererPoint(points, wp) {
  points.splice(points.length < 2 ? points.length : points.length - 1, 0, wp);
  return recalerTypes(points);
}

/** render() recrée la liste : rend le focus au bouton `sel` de la ligne `i`,
 * sinon il repart en haut de page (#1105). Liste vide : « + Ajouter ». */
function focusLigne(i, sel) {
  const ligne = document.getElementById('wp-list').children[i];
  (ligne ? ligne.querySelector(sel) : document.getElementById('wp-add')).focus();
}

/** Déplace le point `de` à la place `vers` ; false en butée. */
function deplacer(de, vers) {
  if (vers < 0 || vers >= waypoints.length || de === vers) return false;
  const [pris] = waypoints.splice(de, 1);
  waypoints.splice(vers, 0, pris);
  recalerTypes(waypoints);
  render();
  return true;
}

function wpRow(wp, i) {
  const li = document.createElement('li');
  // Réordonnancement par glisser-déposer via la poignée ⠿ (en plus des boutons ↑/↓).
  li.addEventListener('dragover', (e) => e.preventDefault());
  li.addEventListener('drop', (e) => {
    e.preventDefault();
    const from = parseInt(e.dataTransfer.getData('text/plain'), 10);
    if (Number.isInteger(from)) deplacer(from, i);
  });
  li.innerHTML = `
    <span class="idx" title="glisser pour réordonner" style="cursor:grab">⠿ ${i + 1}</span>
    <input class="label" maxlength="200" value="${EF.esc(wp.label || '')}" placeholder="Ville, col, lieu-dit…" aria-label="Lieu du point ${i + 1}" aria-autocomplete="list" role="combobox" aria-expanded="false">
    <select class="kind" aria-label="Type du point ${i + 1}">
      <option value="start"${wp.kind === 'start' ? ' selected' : ''}>départ</option>
      <option value="via"${wp.kind === 'via' ? ' selected' : ''}>passage</option>
      <option value="col"${wp.kind === 'col' ? ' selected' : ''}>col / sommet</option>
      <option value="finish"${wp.kind === 'finish' ? ' selected' : ''}>arrivée</option>
    </select>
    <span class="coords">${wp.lat != null && wp.lon != null ? wp.lat.toFixed(4) + ', ' + wp.lon.toFixed(4) : 'à géocoder'}</span>
    <button class="secondary up" title="monter" aria-label="Monter le waypoint ${i + 1}">↑</button>
    <button class="secondary down" title="descendre" aria-label="Descendre le waypoint ${i + 1}">↓</button>
    <button class="danger del" title="supprimer" aria-label="Supprimer le waypoint ${i + 1}">✕</button>
  `;
  const handle = li.querySelector('.idx');
  handle.draggable = true;
  handle.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', String(i)));

  const input = li.querySelector('input.label');
  const suggestBox = document.createElement('div');
  suggestBox.className = 'suggest';
  suggestBox.style.display = 'none';
  suggestBox.setAttribute('role', 'listbox');
  suggestBox.id = `suggest-${i}`;
  input.setAttribute('aria-controls', suggestBox.id);
  li.appendChild(suggestBox);
  // Clavier (revue globale du 19/10/2026 : les suggestions ne réagissaient
  // qu'à la souris) : ↓/↑ parcourent, Entrée choisit, Échap ferme.
  let active = -1;
  const items = () => [...suggestBox.querySelectorAll('[role="option"]')];
  const highlight = (n) => {
    const list = items();
    active = list.length ? (n + list.length) % list.length : -1;
    list.forEach((el, k) => el.setAttribute('aria-selected', String(k === active)));
    if (active >= 0) input.setAttribute('aria-activedescendant', list[active].id);
  };
  const closeSuggest = () => {
    suggestBox.style.display = 'none';
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  };
  input.addEventListener('keydown', (e) => {
    if (suggestBox.style.display === 'none') return;
    if (e.key === 'ArrowDown') { e.preventDefault(); highlight(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); highlight(active - 1); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); items()[active].dispatchEvent(new Event('mousedown')); }
    else if (e.key === 'Escape') closeSuggest();
  });

  let debounce;
  input.addEventListener('input', () => {
    wp.label = input.value;
    wp.lat = null;
    wp.lon = null;
    clearProvenance(wp); // un autre lieu : la source et les indices ne valent plus
    clearTimeout(debounce);
    debounce = setTimeout(async () => {
      if (input.value.trim().length < 2) { closeSuggest(); return; }
      try {
        const hits = await EF.api(`/api/geocode?q=${encodeURIComponent(input.value)}`);
        suggestBox.innerHTML = '';
        active = -1;
        hits.forEach((h, k) => {
          const d = document.createElement('div');
          d.setAttribute('role', 'option');
          d.id = `suggest-${i}-${k}`;
          // Commune, département et type (issue #711) : « Laruns » ×3 ne se
          // distinguaient pas. textContent : texte venu d'une API.
          const nom = document.createElement('span');
          nom.textContent = (h.nom || h.label) + (h.kind === 'col' ? ' ⛰' : '');
          d.appendChild(nom);
          if (h.texte && h.nom) {
            const info = document.createElement('span');
            info.className = 'suggest-detail';
            info.textContent = h.texte.slice(h.nom.length);
            d.appendChild(info);
          }
          d.addEventListener('mousedown', () => {
            wp.label = h.label;
            wp.lat = h.lat;
            wp.lon = h.lon;
            if (h.kind === 'col' && wp.kind === 'via') wp.kind = 'col';
            render();
            // render() recrée la liste : sans ça, le focus repartirait en
            // haut de page après un choix au clavier.
            document.querySelectorAll('#wp-list input.label')[i]?.focus();
          });
          suggestBox.appendChild(d);
        });
        suggestBox.style.display = hits.length ? 'block' : 'none';
        input.setAttribute('aria-expanded', String(hits.length > 0));
      } catch { closeSuggest(); }
    }, 250);
  });
  input.addEventListener('blur', () => setTimeout(closeSuggest, 200));
  li.querySelector('select.kind').addEventListener('change', (e) => { wp.kind = e.target.value; cols.delete(wp); });
  li.querySelector('.up').addEventListener('click', () => { if (deplacer(i, i - 1)) focusLigne(i - 1, '.up'); });
  li.querySelector('.down').addEventListener('click', () => { if (deplacer(i, i + 1)) focusLigne(i + 1, '.down'); });
  li.querySelector('.del').addEventListener('click', () => {
    waypoints.splice(i, 1);
    recalerTypes(waypoints);
    render();
    focusLigne(Math.min(i, waypoints.length - 1), '.del');
  });
  return li;
}

function render() {
  const ul = document.getElementById('wp-list');
  ul.innerHTML = '';
  waypoints.forEach((wp, i) => ul.appendChild(wpRow(wp, i)));

  markersLayer.clearLayers();
  // w.lon != null aussi : L.LatLng ne rejette pas un lng null (isNaN(null)
  // vaut false — null est coercé), donc un waypoint avec lat sans lon
  // placerait silencieusement un marqueur sur la longitude 0 plutôt que de
  // planter (même racine que le crash toFixed() plus haut).
  const pts = waypoints.filter((w) => w.lat != null && w.lon != null);
  pts.forEach((w, i) => {
    L.marker([w.lat, w.lon])
      .bindTooltip(`${i + 1}. ${EF.esc(w.label)}`)
      .addTo(markersLayer);
  });
  if (pts.length >= 2) {
    L.polyline(pts.map((w) => [w.lat, w.lon]), { color: '#c0392b', dashArray: '4 8', weight: 2 }).addTo(markersLayer);
  }
  if (pts.length) map.fitBounds(pts.map((w) => [w.lat, w.lon]), { padding: [40, 40], maxZoom: 11 });
}

async function loadStages() {
  const rows = await EF.api('/api/stages');
  const tbody = document.querySelector('#stage-table tbody');
  tbody.innerHTML = '';
  for (const s of rows) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><a href="/stage.html?id=${s.id}">${EF.esc(s.name)}</a></td>
      <td>${EF.esc(s.edition_name || '—')}</td>
      <td><span style="color:${EF.typeTextColor(s.stage_type)}">${EF.esc(s.stage_type || '—')}</span></td>
      <td>${EF.sansParcours(s) ? EF.dec(s.official_distance_km) + ' km (off.)' : s.generated_distance_km != null ? EF.dec(s.generated_distance_km) + ' km' : s.official_distance_km ? EF.dec(s.official_distance_km) + ' km (off.)' : '—'}</td>
      <td>${s.total_ascent_m != null && !EF.sansParcours(s) ? 'D+ ' + s.total_ascent_m + ' m' : '—'}</td>
      <td>${EF.stateBadge(s.state, s.checks)}</td>
      <td><a class="btn secondary" href="/?id=${s.id}" title="modifier" aria-label="Modifier l'étape ${EF.esc(s.name)}">✎</a>
          ${s.state === 'done' ? `<a class="btn secondary" href="/compare.html?a=${s.id}" title="comparer avec une autre étape" aria-label="Comparer l'étape ${EF.esc(s.name)}">⇄</a>` : ''}
          <button class="danger" data-del="${s.id}" aria-label="Supprimer l'étape ${EF.esc(s.name)}">✕</button></td>`;
    tbody.appendChild(tr);
  }
  tbody.querySelectorAll('[data-del]').forEach((b) =>
    b.addEventListener('click', EF.confirmClick(b, {
      confirmText: 'confirmer ✕',
      confirmTitle: 'Cliquer à nouveau pour confirmer la suppression',
      onConfirm: async () => {
        b.disabled = true;
        try {
          await EF.api(`/api/stages/${b.dataset.del}`, { method: 'DELETE' });
          loadStages();
        } catch (err) {
          // Refus du serveur (403 « réservé aux administrateurs » en mode
          // public, par exemple) : bouton réactivé et message en ligne, plutôt
          // qu'un rejet non géré qui laissait le bouton mort sans explication.
          b.disabled = false;
          b.parentElement.querySelector('.inline-error')?.remove();
          const msg = document.createElement('span');
          msg.className = 'meta-line inline-error';
          msg.textContent = ` Erreur : ${err.message}`;
          b.after(msg);
        }
      },
    }))
  );
}

async function loadEditions() {
  const editions = await EF.api('/api/editions');
  const sel = document.getElementById('f-edition');
  for (const e of editions) {
    const o = document.createElement('option');
    o.value = e.id;
    o.textContent = e.name;
    sel.appendChild(o);
  }
}

async function generate() {
  const msg = document.getElementById('gen-msg');
  const btn = document.getElementById('btn-generate');
  const name = document.getElementById('f-name').value.trim() ||
    (waypoints.length >= 2 ? `${waypoints[0].label} → ${waypoints[waypoints.length - 1].label}` : '');
  const valid = waypoints.filter((w) => (w.label || '').trim());
  if (valid.length < 2) { msg.textContent = 'Il faut au moins un départ et une arrivée.'; return; }
  const refus = saisieInachevee();
  if (refus) { msg.textContent = refus; return; }
  recalerTypes(valid);
  btn.disabled = true;
  msg.textContent = editingId ? 'Mise à jour…' : 'Création…';
  // Même corps que l'enregistrement : un champ vidé l'est aussi ici (#1105).
  const body = { ...corpsSansRegenerer(lireFormulaire(), dateLue), name, waypoints: valid };
  try {
    let id = editingId;
    if (editingId) {
      await EF.api(`/api/stages/${editingId}`, { method: 'PUT', body });
    } else {
      id = (await EF.api('/api/stages', { method: 'POST', body })).id;
    }
    dateLue = !!body.date;
    // Pour une trace, on n'arrive ici que par le bouton confirmé « Remplacer ».
    await EF.api(`/api/stages/${id}/generate`, { method: 'POST', body: charge?.trace ? { remplacerTrace: true } : undefined });
    // « Décris ton étape » (story 43.5) : le bilan des contraintes avant
    // d'ouvrir la fiche, calculé sur les chiffres du générateur.
    if (decrisCibles && typeof EFDecris !== 'undefined') {
      // Plus de doublon si l'on régénère depuis le bilan : l'étape existe.
      editingId = id;
      document.querySelector('main h1').textContent = `Modifier : ${body.name}`;
      document.getElementById('btn-generate').textContent = 'Mettre à jour et régénérer ▶';
      loadStages();
      // La génération tourne en arrière-plan (202) : attendre son état final
      // avant le bilan, comme la fiche d'étape (relecture).
      msg.textContent = 'Génération en cours…';
      const full = await attendreGeneration(id);
      if (full.stage.state !== 'done') throw new Error(`génération en échec : ${full.stage.error || 'erreur inconnue'}`);
      EFDecris.renderBilan(document.getElementById('decris-bilan'), EFDecris.bilan(decrisCibles, full));
      const lien = document.createElement('a');
      lien.className = 'btn';
      lien.href = `/stage.html?id=${id}`;
      lien.textContent = 'Voir l\'étape générée';
      document.getElementById('decris-bilan').appendChild(lien);
      decrisCibles = null;
      msg.textContent = 'Étape générée : bilan des contraintes ci-dessus.';
      btn.disabled = false;
      document.getElementById('decris-section').scrollIntoView({ block: 'start' });
      return;
    }
    location.href = `/stage.html?id=${id}`;
  } catch (err) {
    msg.textContent = 'Erreur : ' + err.message;
    btn.disabled = false;
  }
}

/** Étape ouverte telle que chargée : { trace, points } ou null. */
let charge = null;
// La date enregistrée est dans le champ : le vider l'efface. Brouillon compris,
// que `charge` ne couvre pas.
let dateLue = false;
let remplacerTrace = null; // clic confirmé du bouton de génération, pour une trace

/** Montre « Enregistrer sans régénérer » pour une étape déjà générée. */
function modeEnregistrer(full) {
  dateLue = !!full && document.getElementById('f-date').value !== '';
  charge = full && full.track ? {
    trace: full.track.router === 'trace',
    points: JSON.stringify(waypoints),
  } : null;
  const save = document.getElementById('btn-save');
  const gen = document.getElementById('btn-generate');
  save.hidden = !charge;
  gen.classList.toggle('secondary', !!charge);
  remplacerTrace = null;
  document.getElementById('extremites').hidden = !(charge && charge.trace);
  if (!charge || !charge.trace) return;
  // Une trace importée ne se retrouve pas : la remplacer se confirme.
  gen.textContent = 'Remplacer la trace par un tracé calculé ▶';
  gen.dataset.armed = '0';
  remplacerTrace = EF.confirmClick(gen, { confirmText: 'Confirmer : la trace importée sera perdue', confirmTitle: 'Cliquer à nouveau pour remplacer la trace', armedMs: 5000, onConfirm: generate });
}

/** Liste des points avec le départ ou l'arrivée accepté à sa place. */
function poserExtremite(list, wp) {
  const autres = list.filter((w) => w.kind !== wp.kind);
  return wp.kind === 'start' ? [wp, ...autres] : [...autres, wp];
}

/** Communes de départ et d'arrivée d'une trace (#587) : rien ne part sans
 * clic, et chaque proposition s'accepte à part. */
async function proposerExtremites() {
  const btn = document.getElementById('btn-extremites');
  const msg = document.getElementById('extremites-msg');
  const liste = document.getElementById('extremites-liste');
  const id = editingId;
  btn.disabled = true;
  liste.textContent = '';
  msg.textContent = 'Recherche des communes…';
  try {
    const r = await EF.api(`/api/stages/${id}/extremites`, { method: 'POST', timeoutMs: 60000 });
    for (const [extremite, titre, kind] of [['depart', 'Départ', 'start'], ['arrivee', 'Arrivée', 'finish']]) {
      const p = r[extremite];
      const li = document.createElement('li');
      li.className = 'fauxplat-item';
      const texte = document.createElement('span');
      const actuel = waypoints.find((w) => w.kind === kind && w.label);
      texte.textContent = `${titre} : ${p.label || (p.masque ? 'dans une zone de confidentialité, rien n\'a été envoyé' : 'aucune commune trouvée')}` +
        (p.label && actuel && actuel.label !== p.label ? ` (aujourd'hui : ${actuel.label})` : '');
      li.appendChild(texte);
      if (p.label && actuel?.label !== p.label) {
        const ok = document.createElement('button');
        ok.type = 'button';
        ok.className = 'secondary u-ml2';
        ok.textContent = actuel ? 'Remplacer' : 'Accepter';
        ok.setAttribute('aria-label', `${ok.textContent} : ${titre.toLowerCase()} ${p.label}`);
        ok.addEventListener('click', () => accepterExtremite(id, extremite, kind, p.label, ok, texte));
        li.appendChild(ok);
      }
      liste.appendChild(li);
    }
    msg.textContent = '';
  } catch (err) {
    msg.textContent = 'Erreur : ' + err.message;
  } finally {
    btn.disabled = false;
  }
}

async function accepterExtremite(id, extremite, kind, label, ok, texte) {
  const msg = document.getElementById('extremites-msg');
  ok.disabled = true;
  try {
    const r = await EF.api(`/api/stages/${id}/extremites`, { method: 'PUT', body: { extremite, label } });
    // Les autres changements de points pas encore régénérés restent tels quels.
    const intacts = JSON.stringify(waypoints) === charge.points;
    waypoints = poserExtremite(waypoints, keepProvenance(r.waypoints.find((w) => w.kind === kind)));
    if (intacts) charge.points = JSON.stringify(waypoints);
    render();
    ok.remove();
    texte.textContent = `${extremite === 'depart' ? 'Départ' : 'Arrivée'} : ${label}, enregistré`;
    msg.textContent = 'Enregistré. Le tracé et le nom de l\'étape n\'ont pas changé.';
  } catch (err) {
    ok.disabled = false;
    msg.textContent = 'Erreur : ' + err.message;
  }
}

/** Champs du formulaire, tels que saisis. */
function lireFormulaire() {
  const val = (id) => document.getElementById(id).value;
  return { name: val('f-name'), date: val('f-date'), stage_type: val('f-type'), status: val('f-status'), edition_id: val('f-edition') };
}

/** Pourquoi la saisie ne peut pas partir telle quelle, ou null. */
function saisieInachevee() {
  if (document.getElementById('f-date').validity.badInput) return 'La date est incomplète : complétez-la ou effacez-la.';
  if (document.getElementById('f-edition').value === '__new__') return 'Terminez la création du tour, ou choisissez-en un autre.';
  return null;
}

/** Corps du PUT qui garde le tracé (#587) : tout sauf les points, qui
 * demandent de régénérer (generate() les ajoute). */
function corpsSansRegenerer(form, dateConnue) {
  return {
    name: form.name.trim() || null,
    date: form.date || null,
    stage_type: form.stage_type || null,
    status: form.status,
    // Number() : la valeur d'un <select> est une chaîne, que le serveur
    // refuse pour edition_id (optionalNumber).
    edition_id: Number(form.edition_id) || null,
    // null y veut dire « inchangé ». Une date illisible n'est pas « vidée ».
    effacer: [...(!form.date && dateConnue ? ['date'] : []), ...(form.edition_id === '' ? ['edition_id'] : [])],
  };
}

async function enregistrer() {
  const msg = document.getElementById('gen-msg');
  const refus = saisieInachevee();
  if (refus) { msg.textContent = refus; return; }
  const pointsIgnores = JSON.stringify(waypoints) !== charge.points;
  const body = corpsSansRegenerer(lireFormulaire(), dateLue);
  const btn = document.getElementById('btn-save');
  btn.disabled = true;
  msg.textContent = 'Enregistrement…';
  try {
    await EF.api(`/api/stages/${editingId}`, { method: 'PUT', body });
    // Des points encore à régénérer restent à l'écran : ne pas les recharger.
    if (!pointsIgnores) await loadForEdit(editingId);
    else dateLue = !!body.date;
    loadStages();
    msg.textContent = pointsIgnores
      ? 'Informations enregistrées, tracé gardé. Vos changements de points ne le sont pas : ils demandent de régénérer.'
      : 'Enregistré. Le tracé n\'a pas changé.';
  } catch (err) {
    msg.textContent = 'Erreur : ' + err.message;
  } finally {
    btn.disabled = false;
  }
}

/** Mode édition : précharge une étape existante dans le formulaire. */
async function loadForEdit(id) {
  const full = await EF.api(`/api/stages/${id}`);
  editingId = id;
  const st = full.stage;
  document.getElementById('f-name').value = st.name || '';
  if (st.date && /^\d{4}-\d{2}-\d{2}$/.test(st.date)) document.getElementById('f-date').value = st.date;
  if (st.stage_type) document.getElementById('f-type').value = st.stage_type;
  document.getElementById('f-status').value = st.status || '';
  if (st.edition_id) document.getElementById('f-edition').value = st.edition_id;
  // Tous les champs de provenance sont conservés et renvoyés au PUT : ne
  // garder que {label, kind, lat, lon} effaçait la mention « parcours curé »,
  // l'altitude imprimée, les bonifications et les indices de pays/région
  // d'une étape curée dès qu'on la modifiait (revue globale du 19/10/2026).
  waypoints = full.waypoints.map(keepProvenance);
  document.querySelector('main h1').textContent = `Modifier : ${st.name}`;
  document.getElementById('btn-generate').textContent = 'Mettre à jour et régénérer ▶';
  modeEnregistrer(full);
  render();
}

// Garde typeof : challengeIndexForDate est une fonction pure, testée
// directement (voir test/editor.test.js) sans DOM.
if (typeof document !== 'undefined') {
document.addEventListener('DOMContentLoaded', async () => {
  await EF.initChrome('editeur');
  loadChallengeOfTheDay();
  loadSuggestNext();
  map = L.map('map').setView([46.6, 2.6], 6);
  EF.addBaseLayers(map, 46.6, 2.6);
  markersLayer = L.layerGroup().addTo(map);

  map.on('click', async (e) => {
    // Un clic sur une copie du monde donne une longitude hors [-180, 180]
    // (359,6 au lieu de -0,4), que le serveur refuse.
    const lat = e.latlng.lat;
    const lng = normalizeLon(e.latlng.lng);
    let label = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    try {
      // toFixed : jamais de notation exponentielle, que la route refuse.
      const r = await EF.api(`/api/reverse?lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}`);
      if (r && r.label) label = r.label;
    } catch { /* libellé par défaut */ }
    insererPoint(waypoints, { label, kind: 'via', lat, lon: lng });
    render();
  });

  waypoints = [
    { label: '', kind: 'start', lat: null, lon: null },
    { label: '', kind: 'finish', lat: null, lon: null },
  ];
  render();
  document.getElementById('wp-add').addEventListener('click', () => {
    insererPoint(waypoints, { label: '', kind: 'via', lat: null, lon: null });
    render();
  });
  document.getElementById('btn-save').addEventListener('click', enregistrer);
  document.getElementById('btn-extremites').addEventListener('click', proposerExtremites);
  document.getElementById('btn-generate').addEventListener('click', () => (remplacerTrace || generate)());
  if (window.EF_STATIC) {
    const btn = document.getElementById('btn-generate');
    btn.disabled = true;
    btn.title = EF.STATIC_MSG;
    document.getElementById('gen-msg').textContent = EF.STATIC_MSG;
  }
  loadStages();
  initDecris();
  await loadEditions();

  // « + nouveau tour… » : crée un tour personnalisé (groupe d'étapes) à la volée.
  const sel = document.getElementById('f-edition');
  const optNew = document.createElement('option');
  optNew.value = '__new__';
  optNew.textContent = '+ nouveau tour…';
  sel.appendChild(optNew);
  // Saisie du nom inline (au lieu d'un prompt()/alert() natifs) : un petit
  // encart apparaît sous le sélecteur plutôt qu'une boîte de dialogue système.
  const newBox = document.getElementById('new-tour-box');
  const newName = document.getElementById('new-tour-name');
  const newMsg = document.getElementById('new-tour-msg');
  async function createTour() {
    const name = newName.value.trim();
    if (!name) { newMsg.textContent = 'Donnez un nom au tour.'; return; }
    newMsg.textContent = 'Création…';
    try {
      const { id } = await EF.api('/api/editions', { method: 'POST', body: { name, is_custom: 1 } });
      const o = document.createElement('option');
      o.value = id;
      o.textContent = name;
      sel.insertBefore(o, optNew);
      sel.value = id;
      tourPrecedent = String(id);
      newBox.style.display = 'none';
    } catch (err) {
      newMsg.textContent = 'Erreur : ' + err.message;
    }
  }
  let tourPrecedent = '';
  sel.addEventListener('focus', () => { if (sel.value !== '__new__') tourPrecedent = sel.value; });
  sel.addEventListener('change', () => {
    if (sel.value !== '__new__') { tourPrecedent = sel.value; newBox.style.display = 'none'; return; }
    newBox.style.display = '';
    newMsg.textContent = '';
    newName.value = '';
    newName.focus();
  });
  document.getElementById('new-tour-cancel').addEventListener('click', () => {
    newBox.style.display = 'none';
    // Le tour d'avant, pas « aucun » : l'étape en sortait à l'enregistrement.
    sel.value = tourPrecedent;
  });
  document.getElementById('new-tour-ok').addEventListener('click', createTour);
  newName.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); createTour(); }
  });

  const editId = EF.qs('id');
  if (editId) {
    try {
      if (!/^\d{1,16}$/.test(editId)) throw new Error('Étape introuvable');
      await loadForEdit(parseInt(editId, 10));
    } catch (err) {
      document.getElementById('gen-msg').textContent = 'Erreur de chargement : ' + err.message;
    }
  }
});
}

/** Champs d'un waypoint chargé depuis l'API que l'éditeur renvoie au PUT. */
function keepProvenance(w) {
  return {
    label: w.label, kind: w.kind, lat: w.lat, lon: w.lon,
    source: w.source ?? null,
    altitude_hint_m: w.altitude_hint_m ?? null,
    bonus_sec: w.bonus_sec ?? null,
    country_hint: w.country_hint ?? null,
    region_hint: w.region_hint ?? null,
  };
}

/** Le libellé d'un point a été retapé : ce n'est plus le lieu sourcé. */
function clearProvenance(wp) {
  wp.source = 'éditeur';
  wp.altitude_hint_m = null;
  wp.bonus_sec = null;
  wp.country_hint = null;
  wp.region_hint = null;
}

/** Longitude ramenée dans [-180, 180) — fonction pure, testée côté Node. */
function normalizeLon(lon) {
  if (lon >= -180 && lon < 180) return lon; // pas d'arrondi flottant inutile
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { challengeIndexForDate, normalizeLon, keepProvenance, clearProvenance, corpsSansRegenerer, poserExtremite, recalerTypes, insererPoint };
