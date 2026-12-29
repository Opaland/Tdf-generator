'use strict';
// Comparateur : superposition des profils de deux étapes (axes communs,
// distances absolues ou normalisées en %) + tableau de métriques côte à côte.

const COLOR_A = '#c0392b';
const COLOR_B = '#2980b9';
// Variantes foncées pour le texte des en-têtes (contraste AA, story 42.3).
const TEXT_A = '#a52a1e';
const TEXT_B = '#1f6391';

let stages = [];
let cache = {}; // id -> fiche complète
const decimate = (arr, n) => EFProfile.decimate(arr, n);

async function loadFull(id) {
  if (!cache[id]) cache[id] = await EF.api(`/api/stages/${id}`);
  return cache[id];
}

// x() plus bas (dans overlaySVG) divise par maxLen (axe km) ou directement
// par la portée de CHAQUE étape (axe pct, `d / len`) — l'invariant qui la
// protège n'est donc pas « au moins 2 échantillons » (essayé d'abord) mais
// « une portée de distance réellement non nulle » : avec 1 seul échantillon
// (dist_m du seul point vaut 0) ou avec plusieurs échantillons de même
// dist_m (points confondus — arrive réellement sur une trace importée dont
// resamplePolyline(), pipeline/geo.js, produit une distance cumulée nulle
// sur des coordonnées GPS dupliquées), la division produit un NaN
// silencieux — jamais d'exception, juste un SVG visuellement cassé. Un
// seuil sur samples.length ne couvre ni les points dupliqués ni l'axe pct
// (trouvaille de relecture adverse sur une 1ère version de ce garde-fou,
// CLAUDE.md règle 1 : corriger le vecteur trouvé sans fermer la classe).
// Exportée pour que l'appelant DOM (update(), plus bas) partage exactement
// le même prédicat plutôt que d'en garder une copie qui pourrait diverger.
function hasComparableProfile(samples) {
  return Array.isArray(samples) && samples.length > 0 && samples[samples.length - 1].dist_m > 0;
}

const emptyOverlaySVG = (fa, fb, W, H) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Profils superposés de ${EF.esc(fa.stage.name)} et ${EF.esc(fb.stage.name)}"></svg>`;

function overlaySVG(fa, fb, axis, alignStart, W = 1080) {
  const H = 320;
  // Étroit (mobile) : légendes l'une sous l'autre, note raccourcie.
  const narrow = W < 760;
  if (!hasComparableProfile(fa.samples) || !hasComparableProfile(fb.samples)) {
    return emptyOverlaySVG(fa, fb, W, H);
  }
  const M = { l: 48, r: 24, t: narrow ? 58 : 30, b: 34 };
  const rawA = decimate(fa.samples, 700);
  const rawB = decimate(fb.samples, 700);
  // Align start (inspiré VeloViewer) : soustrait l'altitude de départ de
  // chaque courbe pour comparer directement les pentes plutôt que
  // l'altitude brute — les deux profils démarrent alors à 0 m, peu importe
  // qu'une étape parte de la mer et l'autre d'un col. baseA/baseB restent à
  // 0 sinon, donc pa/pb valent les échantillons bruts.
  const baseA = alignStart ? rawA[0].ele_smooth_m : 0;
  const baseB = alignStart ? rawB[0].ele_smooth_m : 0;
  const pa = rawA.map((s) => ({ ...s, ele_smooth_m: s.ele_smooth_m - baseA }));
  const pb = rawB.map((s) => ({ ...s, ele_smooth_m: s.ele_smooth_m - baseB }));
  const lenA = pa[pa.length - 1].dist_m;
  const lenB = pb[pb.length - 1].dist_m;
  const maxLen = axis === 'pct' ? 100 : Math.max(lenA, lenB);
  const trueMax = Math.max(...pa.map((s) => s.ele_smooth_m), ...pb.map((s) => s.ele_smooth_m));
  const eMin = Math.floor(Math.min(...pa.map((s) => s.ele_smooth_m), ...pb.map((s) => s.ele_smooth_m)) / 100) * 100;
  // Plancher de 300 m d'amplitude : sans lui, deux étapes plates étireraient le bruit du capteur.
  // En mode aligné, le dénivelé relatif peut être négatif (étape qui descend
  // sous son altitude de départ) — un padding multiplicatif (* 1.08) inverse
  // le sens du padding sur un maximum négatif, d'où un padding additif
  // dérivé de l'amplitude réelle (eMin) au lieu de la valeur brute.
  const eMax = alignStart
    ? Math.max(trueMax + 0.08 * (trueMax - eMin), eMin + 300)
    : Math.max(trueMax * 1.08, eMin + 300);

  const x = (d, len) => M.l + ((axis === 'pct' ? (d / len) * 100 : d) / maxLen) * (W - M.l - M.r);
  const y = (e) => M.t + (1 - (e - eMin) / (eMax - eMin || 1)) * (H - M.t - M.b);

  const path = (pts, len) =>
    pts.map((s, i) => `${i ? 'L' : 'M'} ${x(s.dist_m, len).toFixed(1)} ${y(s.ele_smooth_m).toFixed(1)}`).join(' ');
  const area = (pts, len) =>
    `${path(pts, len)} L ${x(pts[pts.length - 1].dist_m, len).toFixed(1)} ${y(eMin)} L ${x(pts[0].dist_m, len).toFixed(1)} ${y(eMin)} Z`;

  let grid = '';
  const step = eMax - eMin > 1500 ? 500 : eMax - eMin > 600 ? 250 : 100;
  for (let e = eMin; e <= eMax; e += step) {
    grid +=
      `<line x1="${M.l}" y1="${y(e).toFixed(1)}" x2="${W - M.r}" y2="${y(e).toFixed(1)}" stroke="#ddd" stroke-width="0.6" stroke-dasharray="3 4"/>` +
      `<text x="${M.l - 6}" y="${(y(e) + 3).toFixed(1)}" text-anchor="end" font-size="11" fill="#5f5134">${alignStart && e > 0 ? '+' : ''}${e}</text>`;
  }
  let axisTicks = '';
  const tickStep = axis === 'pct' ? 10 : EFProfile.niceStep(maxLen / 1000) * 1000;
  for (let d = 0; d <= maxLen; d += tickStep) {
    const xx = M.l + (d / maxLen) * (W - M.l - M.r);
    axisTicks +=
      `<line x1="${xx.toFixed(1)}" y1="${y(eMin)}" x2="${xx.toFixed(1)}" y2="${y(eMin) + 5}" stroke="#888"/>` +
      `<text x="${xx.toFixed(1)}" y="${y(eMin) + 17}" text-anchor="middle" font-size="11" fill="#5f5134">${axis === 'pct' ? d + ' %' : EF.dec(d / 1000)}</text>`;
  }

  const marker = (f, pts, len, color) =>
    (f.climbs || [])
      .map((c) => {
        const xx = x(c.end_km * 1000, len);
        const s = pts.reduce((a, b) => (Math.abs(b.dist_m - c.end_km * 1000) < Math.abs(a.dist_m - c.end_km * 1000) ? b : a));
        return `<circle cx="${xx.toFixed(1)}" cy="${y(s.ele_smooth_m).toFixed(1)}" r="4" fill="${color}" stroke="#fff" stroke-width="1.2"><title>${EF.esc(c.name)} (cat. ${EF.esc(c.category)})</title></circle>`;
      })
      .join('');

  // Légendes raccourcies avec « … » (nom complet en infobulle) : un nom long
  // sortait du cadre en étroit, et recouvrait la légende B en large.
  // Largeur estimée à 0,58 em par caractère (11,5 px).
  const ch = 11.5 * 0.58;
  const legendRoom = narrow
    ? { a: (W - M.l - 17 - 6) / ch, b: (W - M.l - 17 - 6) / ch }
    : { a: (330 - 17 - 10) / ch, b: (W - M.r - (M.l + 347) - (alignStart ? 470 : 0) - 10) / ch };
  const legend = (name, room) => {
    const chars = Array.from(String(name ?? ''));
    const max = Math.max(4, Math.floor(room));
    if (chars.length <= max) return EF.esc(chars.join(''));
    return `<title>${EF.esc(chars.join(''))}</title>${EF.esc(chars.slice(0, max - 1).join('').trimEnd())}…`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Profils superposés de ${EF.esc(fa.stage.name)} et ${EF.esc(fb.stage.name)}">
    <rect width="${W}" height="${H}" fill="#faf6ec"/>
    ${grid}
    <path d="${area(pa, lenA)}" fill="${COLOR_A}" fill-opacity="0.18"/>
    <path d="${area(pb, lenB)}" fill="${COLOR_B}" fill-opacity="0.18"/>
    <path d="${path(pa, lenA)}" fill="none" stroke="${COLOR_A}" stroke-width="2"/>
    <path d="${path(pb, lenB)}" fill="none" stroke="${COLOR_B}" stroke-width="2"/>
    ${marker(fa, pa, lenA, COLOR_A)}${marker(fb, pb, lenB, COLOR_B)}
    ${axisTicks}
    <rect x="${M.l}" y="8" width="12" height="12" fill="${COLOR_A}"/><text x="${M.l + 17}" y="18" font-size="11.5">${legend(fa.stage.name, legendRoom.a)}</text>
    <rect x="${narrow ? M.l : M.l + 330}" y="${narrow ? 26 : 8}" width="12" height="12" fill="${COLOR_B}"/><text x="${narrow ? M.l + 17 : M.l + 347}" y="${narrow ? 36 : 18}" font-size="11.5">${legend(fb.stage.name, legendRoom.b)}</text>
    ${alignStart ? (narrow
      ? `<text x="${M.l}" y="52" font-size="11" fill="#5f5134" font-style="italic">altitudes de départ alignées (dénivelé depuis le départ)</text>`
      : `<text x="${W - M.r}" y="18" text-anchor="end" font-size="11" fill="#5f5134" font-style="italic">altitudes de départ alignées — axe = dénivelé depuis le départ, pas l'altitude réelle</text>`) : ''}
  </svg>`;
}

function metricRows(fa, fb) {
  const m = (f) => {
    const climbs = f.climbs || [];
    const km = f.kmAnalysis || [];
    const maxG = km.length ? Math.max(...km.map((r) => r.max_gradient_100m)) : null;
    return {
      'Distance (km)': f.stage.generated_distance_km,
      'D+ (m)': f.stage.total_ascent_m,
      'D+ / km (m)': f.stage.generated_distance_km ? Math.round((f.stage.total_ascent_m / f.stage.generated_distance_km) * 10) / 10 : null,
      'Côtes détectées': climbs.length,
      // Rang partagé (EFProfile.CAT_RANK, 35.20) plutôt qu'une liste locale.
      'Catégorie max': climbs.length ? climbs.reduce((a, c) => ((EFProfile.CAT_RANK[c.category] || 0) > (EFProfile.CAT_RANK[a] || 0) ? c.category : a), '4') : '—',
      'Sommet le plus haut (m)': climbs.length ? Math.max(...climbs.map((c) => c.summit_ele_m)) : '—',
      'Pente max (%)': maxG != null ? maxG : '—',
      'Altitude moyenne (m)': f.samples.length ? Math.round(f.samples.reduce((a, s) => a + s.ele_smooth_m, 0) / f.samples.length) : '—',
    };
  };
  const A = m(fa);
  const B = m(fb);
  document.querySelector('#cmp-table thead').innerHTML =
    `<tr><th>Métrique</th><th style="color:${TEXT_A}">${EF.esc(fa.stage.name)}</th><th style="color:${TEXT_B}">${EF.esc(fb.stage.name)}</th></tr>`;
  document.querySelector('#cmp-table tbody').innerHTML = Object.keys(A)
    .map((k) => `<tr><td>${k}</td>` +
      `<td data-label="${EF.esc(fa.stage.name)}">${EF.dec(A[k]) ?? '—'}</td>` +
      `<td data-label="${EF.esc(fb.stage.name)}">${EF.dec(B[k]) ?? '—'}</td></tr>`)
    .join('');
}

let updateSeq = 0; // ignore les réponses obsolètes quand les sélecteurs changent vite

async function update() {
  const a = document.getElementById('sel-a').value;
  const b = document.getElementById('sel-b').value;
  if (!a || !b) return;
  const seq = ++updateSeq;
  const box = document.getElementById('overlay-box');
  box.innerHTML = '<p class="meta-line">chargement…</p>';
  try {
    const [fa, fb] = await Promise.all([loadFull(a), loadFull(b)]);
    if (seq !== updateSeq) return; // une sélection plus récente a pris la main
    // Même prédicat que la garde interne d'overlaySVG() (hasComparableProfile)
    // — sinon une étape à distance dégénérée (1 échantillon, ou points GPS
    // confondus) passe ce garde-fou DOM mais overlaySVG() renvoie un <svg>
    // vide sans aucun message, laissant l'utilisateur face à un graphique
    // silencieusement blanc (trouvaille de relecture adverse : la garde
    // interne avait changé de seuil sans que cet appelant soit resynchronisé
    // avec elle — CLAUDE.md règle 5, un helper transverse qui a toujours
    // suffi jusqu'ici n'est pas une preuve qu'il suffira au prochain usage).
    if (!hasComparableProfile(fa.samples) || !hasComparableProfile(fb.samples)) {
      box.innerHTML = '<p class="meta-line">Les deux étapes doivent être générées.</p>';
      return;
    }
    box.innerHTML = overlaySVG(fa, fb, document.getElementById('sel-axis').value, document.getElementById('align-start').checked,
      // Largeur intérieure (padding de la carte déduit) : 1 unité = 1 px (#703).
      EFProfile.responsiveWidth(box.clientWidth - (parseFloat(getComputedStyle(box).paddingLeft) || 0) - (parseFloat(getComputedStyle(box).paddingRight) || 0), 1080));
    metricRows(fa, fb);
  } catch (err) {
    if (seq === updateSeq) box.innerHTML = `<p class="meta-line">Erreur : ${EF.esc(err.message)}</p>`;
  }
}

/**
 * Options d'un sélecteur d'étape groupées par édition (issue #710 : 2423
 * options à plat), éditions récentes d'abord, traces et étapes sans
 * édition en tête ; `filtre` : recherche dans le nom de l'étape et de son
 * édition (sans accents ni casse).
 */
function stageOptionsHtml(list, filtre) {
  const ef = typeof EF !== 'undefined' && EF.plier ? EF : require('./common.js');
  const q = ef.plier(filtre);
  const garde = q ? list.filter((s) => ef.elisions(ef.plier(`${s.name} ${s.edition_name || ''} ${s.edition_year || ''}`)).some((t) => t.includes(q))) : list;
  if (!garde.length) return '<option value="" disabled>Aucune étape ne correspond</option>';
  const groupes = new Map();
  for (const s of garde) {
    const k = s.edition_id == null ? '' : String(s.edition_id);
    if (!groupes.has(k)) groupes.set(k, { nom: s.edition_name || 'Traces et étapes personnelles', annee: s.edition_id == null ? Infinity : Number(s.edition_year) || 0, etapes: [] });
    groupes.get(k).etapes.push(s);
  }
  return [...groupes.values()].sort((a, b) => b.annee - a.annee).map((g) =>
    `<optgroup label="${EF.esc(g.nom)}">${g.etapes.map((s) => `<option value="${EF.esc(s.id)}">${EF.esc(s.name)}</option>`).join('')}</optgroup>`).join('');
}

/** Distance en km entre deux points {lat, lon}. */
function kmEntre(a, b) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/**
 * Étape la plus proche de `ref` ({start, end}) : départs et arrivées
 * rapprochés, dans un sens ou dans l'autre (issue #710 : après l'import
 * d'une trace, le comparateur proposait « Lyon → Marseille »). null si
 * aucune étape n'a de coordonnées.
 */
function etapeProche(list, ref, exclureId) {
  const ok = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon);
  if (!ref || !ok(ref.start) || !ok(ref.end)) return null;
  let best = null;
  for (const s of list) {
    if (String(s.id) === String(exclureId)) continue;
    const st = { lat: s.start_lat, lon: s.start_lon };
    const en = { lat: s.end_lat, lon: s.end_lon };
    if (!ok(st) || !ok(en)) continue;
    const d = Math.min(kmEntre(ref.start, st) + kmEntre(ref.end, en), kmEntre(ref.start, en) + kmEntre(ref.end, st));
    if (!best || d < best.d) best = { s, d };
  }
  return best ? best.s : null;
}

/** Départ et arrivée d'une étape chargée : échantillons du profil, sinon
 * tracé GeoJSON, sinon points de passage placés. */
function extremites(full) {
  const ok = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon);
  const ech = (full && Array.isArray(full.samples) ? full.samples : []).filter(ok);
  if (ech.length > 1) return { start: ech[0], end: ech[ech.length - 1] };
  let g = full && full.track && full.track.geojson;
  try { if (typeof g === 'string') g = JSON.parse(g); } catch { g = null; }
  const c = EF.lignesDuTrace(g).flat();
  if (c.length > 1) return { start: { lat: c[0][0], lon: c[0][1] }, end: { lat: c[c.length - 1][0], lon: c[c.length - 1][1] } };
  const w = (full && Array.isArray(full.waypoints) ? full.waypoints : []).filter(ok);
  return w.length > 1 ? { start: w[0], end: w[w.length - 1] } : null;
}

// Garde typeof : compare.js est require()-able côté test (overlaySVG est une
// fonction pure, testée directement — voir test/compare.test.js) sans DOM.
if (typeof document !== 'undefined') {
document.addEventListener('DOMContentLoaded', async () => {
  await EF.initChrome('compare');
  // Sans parcours reconstitué, rien à superposer (issue #982).
  stages = (await EF.api('/api/stages')).filter((s) => s.state === 'done' && !EF.sansParcours(s));
  // Préselection depuis un lien "Comparer" (fiche étape, liste des étapes) —
  // ?a=<id> présélectionne l'étape A, ?b=<id> l'étape B (backlog issue #10,
  // section D : signaler qu'une trace importée peut se comparer à une étape
  // officielle, pas seulement l'inverse).
  const qsA = EF.qs('a');
  const qsB = EF.qs('b');
  const existe = (id) => id != null && stages.some((s) => String(s.id) === String(id));
  // A : l'étape du lien, sinon la première de l'édition la plus récente.
  const recente = [...stages].filter((s) => s.edition_id != null).sort((x, y) => (Number(y.edition_year) || 0) - (Number(x.edition_year) || 0) || x.stage_order - y.stage_order)[0];
  const idA = existe(qsA) ? qsA : (recente || stages[0] || {}).id;
  // Dernier choix valable de chaque côté : un filtre sans résultat ne le
  // perd pas, et l'effacer le retrouve (relecture adverse #710).
  const choix = { a: idA, b: existe(qsB) && String(qsB) !== String(idA) ? qsB : null };
  /** Remplit un sélecteur selon sa recherche ; true si l'étape choisie a
   * changé (elle est sortie du filtre : la première restante la remplace). */
  const remplir = (cote) => {
    const sel = document.getElementById(`sel-${cote}`);
    sel.innerHTML = stageOptionsHtml(stages, document.getElementById(`q-${cote}`).value);
    if (choix[cote] != null && [...sel.options].some((o) => o.value === String(choix[cote]))) {
      sel.value = String(choix[cote]);
      return false;
    }
    if (!sel.value) return false; // aucun résultat : la paire affichée reste la dernière choisie
    choix[cote] = sel.value;
    return true;
  };
  remplir('a');
  if (choix.b == null) {
    // B le plus proche de A (issue #710) : sélecteurs remplis d'abord, A
    // connu pendant le chargement de son tracé.
    remplir('b');
    document.getElementById('overlay-box').innerHTML = '<p class="meta-line">Recherche de l’étape la plus proche…</p>';
    let ref = null;
    try { ref = extremites(await loadFull(idA)); } catch { /* étape A illisible : repli */ }
    const proche = etapeProche(stages, ref, idA);
    choix.b = proche ? proche.id : (stages.find((s) => String(s.id) !== String(idA)) || {}).id;
  }
  remplir('b');
  /** L'adresse suit la paire choisie (#1107) : le lien copié la rouvre. */
  const suivreAdresse = () => {
    const u = new URL(location.href);
    for (const cote of ['a', 'b']) {
      if (choix[cote] != null) u.searchParams.set(cote, choix[cote]);
      else u.searchParams.delete(cote);
    }
    history.replaceState(null, '', u);
  };
  // Un identifiant inconnu (ou deux fois le même) ne reste pas dans l'adresse.
  if ((qsA != null && qsA !== String(choix.a)) || (qsB != null && qsB !== String(choix.b))) {
    suivreAdresse();
    const msg = document.getElementById('lien-inconnu');
    // Deux fois la même étape n'est pas un identifiant inconnu : rien à dire.
    if ([qsA, qsB].some((q) => q != null && !existe(q))) {
      msg.textContent = 'Lien vers une étape introuvable (ou sans tracé) : elle est remplacée ou retirée de la comparaison.';
      msg.hidden = false;
    }
  }
  for (const cote of ['a', 'b']) {
    document.getElementById(`q-${cote}`).addEventListener('input', () => { if (remplir(cote)) { suivreAdresse(); update(); } });
    document.getElementById(`sel-${cote}`).addEventListener('change', (e) => { choix[cote] = e.target.value; suivreAdresse(); });
  }
  for (const id of ['sel-a', 'sel-b', 'sel-axis', 'align-start']) document.getElementById(id).addEventListener('change', update);
  if (stages.length >= 2) update();
  brancherEcarts();
});

/** Bouton « Expliquer les écarts » (issue #681) : affiché seulement si
 * l'éditeur local a une clé Claude ; jamais sur le site public statique.
 * Le texte rendu est posé en textContent (aucun HTML interprété). */
async function brancherEcarts() {
  if (window.EF_STATIC) return;
  let etat;
  try { etat = await EF.api('/api/claude/etat'); } catch { return; }
  if (!etat || etat.disponible !== true) return;
  const box = document.getElementById('ecarts-box');
  const btn = document.getElementById('btn-ecarts');
  const out = document.getElementById('ecarts-texte');
  box.hidden = false;
  btn.addEventListener('click', async () => {
    const a = document.getElementById('sel-a').value;
    const b = document.getElementById('sel-b').value;
    if (!a || !b || a === b) { out.textContent = 'Choisissez deux étapes différentes.'; return; }
    btn.disabled = true;
    out.textContent = 'Rédaction en cours…';
    try {
      const r = await EF.api(`/api/stages/${encodeURIComponent(a)}/ecarts/${encodeURIComponent(b)}`, { method: 'POST', timeoutMs: 180000 });
      out.textContent = r.texte;
    } catch (e) {
      out.textContent = `Explication impossible : ${e.message || e}`;
    } finally {
      btn.disabled = false;
    }
  });
}
}

if (typeof module !== 'undefined' && module.exports) module.exports = { overlaySVG, metricRows, hasComparableProfile, stageOptionsHtml, etapeProche, extremites, kmEntre };
