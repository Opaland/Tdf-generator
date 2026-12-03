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

// Garde typeof : compare.js est require()-able côté test (overlaySVG est une
// fonction pure, testée directement — voir test/compare.test.js) sans DOM.
if (typeof document !== 'undefined') {
document.addEventListener('DOMContentLoaded', async () => {
  await EF.initChrome('compare');
  stages = (await EF.api('/api/stages')).filter((s) => s.state === 'done');
  // Préselection depuis un lien "Comparer" (fiche étape, liste des étapes) —
  // ?a=<id> présélectionne l'étape A, ?b=<id> l'étape B (backlog issue #10,
  // section D : signaler qu'une trace importée peut se comparer à une étape
  // officielle, pas seulement l'inverse).
  const qsA = EF.qs('a');
  const qsB = EF.qs('b');
  const idxOf = (id) => stages.findIndex((s) => String(s.id) === String(id));
  const fill = (sel, defIdx) => {
    const el = document.getElementById(sel);
    el.innerHTML = stages.map((s) => `<option value="${s.id}">${EF.esc(s.name)}</option>`).join('');
    if (stages[defIdx]) el.value = stages[defIdx].id;
  };
  const idxA = qsA && idxOf(qsA) >= 0 ? idxOf(qsA) : 0;
  let idxB = qsB && idxOf(qsB) >= 0 ? idxOf(qsB) : Math.min(1, stages.length - 1);
  if (idxB === idxA) idxB = idxA === 0 ? Math.min(1, stages.length - 1) : 0;
  fill('sel-a', idxA);
  fill('sel-b', idxB);
  for (const id of ['sel-a', 'sel-b', 'sel-axis', 'align-start']) document.getElementById(id).addEventListener('change', update);
  if (stages.length >= 2) update();
});
}

if (typeof module !== 'undefined' && module.exports) module.exports = { overlaySVG, metricRows, hasComparableProfile };
