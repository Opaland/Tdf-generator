'use strict';
// Écran 2 : fiche d'étape — profil SVG style ASO, côte par côte, km par km,
// mini-carte (IGN PLANIGNV2 en France / OSM sinon), exports JSON/GPX/PNG/CSV.
/* global EFTrace */

// Identifiant d'étape : chiffres seulement — il est concaténé dans des
// chemins d'API et des noms de fichier (issue #953).
// Un identifiant présent mais refusé devient « 0 » : l'API répond « Étape
// introuvable », comme avant, au lieu d'un retour muet à l'accueil.
const stageId = /^\d{1,16}$/.test(EF.qs('id') || '') ? EF.qs('id') : (EF.qs('id') ? '0' : '');
let FULL = null;
let CARTE = null;
// Carte de la fiche et marqueur du survol profil ↔ carte : gardés pour
// redessiner le profil après un redimensionnement (35.22).
let PROFILE_MAP = null;
let hoverMarker = null;
let kmSortKey = 'km';
let kmSortAsc = true;

const decimate = (arr, n) => EFProfile.decimate(arr, n);

/** Les points tels qu'on les montre (étape importée : noms en français). */
function pointsAffiches(waypoints) {
  return (waypoints || []).map((w) => (w.label_affiche ? { ...w, label: w.label_affiche } : w));
}

function toPayload(full) {
  return {
    stage: full.stage,
    waypoints: pointsAffiches(full.waypoints),
    climbs: full.climbs,
    kmAnalysis: full.kmAnalysis,
    // Trace masquée publiée : le relief 3D ne traverse pas les trous.
    trous: full.track?.trous,
    profile: decimate(full.samples, 900).map((s) => ({
      d: s.dist_m, e: s.ele_smooth_m, r: s.ele_raw_m, lat: s.lat, lon: s.lon,
    })),
  };
}

// Une panne réseau transitoire (serveur qui redémarre, Wi-Fi qui coupe) sur
// l'un des deux appels réseau de poll() faisait rejeter EF.api() sans
// qu'aucun catch ne la rattrape : exception non gérée dans le callback du
// setTimeout, boucle de sondage arrêtée en silence, barre de progression
// figée pour toujours sans le moindre message (trouvaille de sprint dédié).
// N'entoure que les deux appels réseau (pas renderFiche()/
// loadSimilarStages(), qui peuvent avoir leurs propres bugs sans rapport
// avec le réseau — les y mêler produirait un message "connexion perdue"
// trompeur et une boucle de nouvelle tentative qui ne peut jamais réussir).
function pollRetryAfterNetworkError(err) {
  // 404 : l'étape n'existe pas (favori vers une étape supprimée ou
  // réimportée). Ce n'est pas une panne réseau : la relancer toutes les
  // 1 à 10 s indéfiniment ne pourra jamais réussir (revue globale du
  // 19/10/2026).
  if (err && err.status === 404) {
    document.getElementById('pg-title').textContent = 'Étape introuvable';
    // Site public : pas d'éditeur à citer (issue #712).
    document.getElementById('pg-detail').textContent = typeof window !== 'undefined' && window.EF_STATIC
      ? 'Cette étape n\'existe pas ou plus sur ce site. Retrouvez les étapes depuis les archives ou les parcours par édition.'
      : 'Cette étape n\'existe pas ou plus (supprimée, ou édition réimportée). Retrouvez-la depuis l\'éditeur ou les archives.';
    return;
  }
  poll.failures = (poll.failures || 0) + 1;
  document.getElementById('pg-detail').textContent =
    `Connexion perdue, nouvelle tentative… (${err.message || err})`;
  setTimeout(poll, Math.min(900 * poll.failures, 10000));
}

/** Échec : son motif, et de quoi continuer — réessayer ou corriger l'étape
 * (#1097). Une trace importée n'a pas de point de passage : rien à relancer,
 * elle se réimporte. */
function montrerEchec(motif, trace = false) {
  document.getElementById('pg-title').textContent = 'Échec de la génération';
  document.getElementById('pg-detail').textContent = motif;
  const actions = document.getElementById('pg-actions');
  if (trace) { actions.innerHTML = '<a href="/traces.html">Réimporter la trace</a>'; return; }
  actions.innerHTML = '<button type="button">Réessayer</button> '
    + `<a href="/index.html?id=${encodeURIComponent(stageId)}">Modifier l'étape</a>`;
  actions.querySelector('button').addEventListener('click', relancer);
}

/** Relance la génération échouée, puis reprend le suivi. */
async function relancer() {
  document.getElementById('pg-actions').innerHTML = '';
  document.getElementById('pg-title').textContent = 'Génération en cours…';
  document.getElementById('pg-detail').textContent = 'préparation…';
  try {
    await EF.api(`/api/stages/${stageId}/generate`, { method: 'POST' });
  } catch (err) {
    montrerEchec(err.message || String(err));
    return;
  }
  await poll();
}

async function poll() {
  let full;
  try {
    full = await EF.api(`/api/stages/${stageId}`);
  } catch (err) { pollRetryAfterNetworkError(err); return; }
  poll.failures = 0;
  const st = full.stage;
  if (st.state === 'done') { FULL = full; renderFiche(); loadSimilarStages(); loadTrace(); loadRecit(); loadRecitPerso(); loadVias(); return; }
  if (st.state === 'error') {
    montrerEchec(st.error || 'erreur inconnue', Array.isArray(full.waypoints) && !full.waypoints.length);
    return;
  }
  if (st.state === 'draft' && !poll.started) {
    // fiche ouverte sur un brouillon : lancer la génération
    poll.started = true;
    try {
      await EF.api(`/api/stages/${stageId}/generate`, { method: 'POST' });
    } catch (err) { poll.started = false; pollRetryAfterNetworkError(err); return; }
  }
  const p = st.progress || {};
  document.getElementById('pg-title').textContent = `Génération : ${st.name}`;
  document.getElementById('pg-detail').textContent = `${p.step || ''} — ${p.detail || ''}`;
  document.getElementById('pg-bar').style.width = (p.percent || 0) + '%';
  setTimeout(poll, 900);
}

function sampleAt(m) {
  const s = FULL.samples;
  let best = s[0];
  for (const p of s) if (Math.abs(p.dist_m - m) < Math.abs(best.dist_m - m)) best = p;
  return best;
}

// Profil ↔ carte synchronisés (backlog #10) : survoler le profil déplace un
// marqueur sur la carte, au point du tracé le plus proche. opts DOIT
// correspondre exactement à l'appel de renderProfileSVG (même width/height)
// pour que le curseur tombe pile sur la silhouette dessinée.
// width recalculée à chaque rendu (EFProfile.responsiveWidth), avant le
// renderProfileSVG que le survol doit refléter.
const PROFILE_OPTS = { width: 1080, height: 300 };
/** Profil 2D à la largeur du conteneur. Renvoie false sans rien toucher si
 * la largeur calculée n'a pas changé (redimensionnement sans effet). */
// Bandes du pied de profil (backlog 34.6). Couleurs : revêtement en
// catégories (ocre foncé, ocre clair, gris), zones de FC en une seule teinte
// du clair au foncé (grandeur ordonnée).
const SURFACE_STRIP = {
  non_revetu: { color: '#8c510a', label: 'non revêtu' },
  non_revetu_presume: { color: '#b8862b', label: 'piste, non revêtu présumé' },
  paves: { color: '#5e5e5e', label: 'pavés' },
};
// Toutes à 3:1 au moins sur le fond #faf6ec (WCAG, contenu graphique) ;
// entre zones voisines l'écart reste d'environ 1,5:1, comme toute échelle à
// cinq paliers d'une teinte : la légende écrite et l'infobulle de chaque
// portion portent la zone (relecture adverse).
const HR_STRIP_COLORS = ['#df6a4c', '#c4432a', '#9c2a17', '#70190d', '#420a04'];
let profileHrMax = null; // FC max saisie (renderHrZones), pour la bande FC

/** Tronçons non revêtus et pavés du tracé (track.surfaces.stretches). */
function surfaceSegments(surf) {
  return ((surf && surf.stretches) || [])
    .filter((s) => SURFACE_STRIP[s.cls])
    .map((s) => ({
      fromM: s.fromM, toM: s.toM, color: SURFACE_STRIP[s.cls].color,
      title: `km ${EF.dec((s.fromM / 1000).toFixed(1))} → ${EF.dec((s.toM / 1000).toFixed(1))} : ${SURFACE_STRIP[s.cls].label}${s.surfaces && s.surfaces.length ? ` (${s.surfaces.join(', ')})` : ''}`,
    }));
}

/**
 * Bande FC : la distance est découpée en tranches (300 au plus, 100 m au
 * moins), chacune colorée par la zone où le cycliste a passé le plus de
 * temps — une FC qui oscille autour d'une borne donnait sinon un rectangle
 * par échantillon (relecture adverse). Même règle que hrZoneTimes : un
 * intervalle sans temps, de durée nulle ou de plus de HR_ZONE_MAX_GAP_S
 * (arrêt, trou d'enregistrement) n'est attribué à aucune zone.
 */
function hrSegments(samples, hrMax) {
  if (!hrMax || !Array.isArray(samples) || samples.length < 2) return [];
  const bounds = hrZoneBounds(hrMax);
  const totalM = samples[samples.length - 1].dist_m;
  if (!(totalM > 0)) return [];
  const binM = Math.max(100, totalM / 300);
  const bins = new Map(); // index → temps par zone
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    if (!Number.isFinite(a.elapsed_s) || !Number.isFinite(b.elapsed_s) || !Number.isFinite(a.hr_bpm)) continue;
    const dt = b.elapsed_s - a.elapsed_s;
    if (!(dt > 0) || dt > HR_ZONE_MAX_GAP_S) continue;
    const z = bounds.findIndex((bd) => a.hr_bpm >= bd.lo && a.hr_bpm < bd.hi);
    if (z < 0) continue;
    const k = Math.floor(a.dist_m / binM);
    if (!bins.has(k)) bins.set(k, HR_ZONES.map(() => 0));
    bins.get(k)[z] += dt;
  }
  const out = [];
  for (const k of [...bins.keys()].sort((p, q) => p - q)) {
    const t = bins.get(k);
    const zone = t.indexOf(Math.max(...t));
    const fromM = k * binM;
    const toM = Math.min(totalM, (k + 1) * binM);
    const last = out[out.length - 1];
    if (last && last.zone === zone && Math.abs(last.toM - fromM) < 1e-6) { last.toM = toM; continue; }
    out.push({ zone, fromM, toM });
  }
  return out.map((g) => ({
    fromM: g.fromM, toM: g.toM, color: HR_STRIP_COLORS[g.zone],
    title: `km ${EF.dec((g.fromM / 1000).toFixed(1))} → ${EF.dec((g.toM / 1000).toFixed(1))} : surtout ${HR_ZONES[g.zone].name}`,
  }));
}

function profileStrips() {
  const strips = [];
  const surf = surfaceSegments(FULL && FULL.track && FULL.track.surfaces);
  if (surf.length) strips.push({ label: 'Rev.', segments: surf });
  const hr = hrSegments(FULL && FULL.samples, profileHrMax);
  if (hr.length) strips.push({ label: 'FC', segments: hr });
  return strips;
}

/** Légende des bandes, sous le profil : couleur = texte, jamais seule. */
function profileLegendHtml(strips) {
  const sw = (c) => `<span class="swatch petit" aria-hidden="true" style="background:${c}"></span>`;
  // Pente : fond teinté sous la courbe (issue #703 — couleurs sans légende).
  const PENTES = ['< 5 %', '5–8 %', '8–10 %', '> 10 %'];
  const parts = ['Pente :' + EFProfile.GRAD_COLORS.map((g, i) => `<span style="white-space:nowrap">${sw(g.color)}${PENTES[i]}</span>`).join(' ')];
  if ((strips || []).some((s) => s.label === 'Rev.')) parts.push('Bande « Rev. » :' + Object.values(SURFACE_STRIP).map((v) => `${sw(v.color)}${EF.esc(v.label)}`).join(''));
  if ((strips || []).some((s) => s.label === 'FC')) parts.push(`Bande « FC » (FC max ${Number(profileHrMax)} bpm) :` + HR_ZONES.map((z, i) => `${sw(HR_STRIP_COLORS[i])}${EF.esc(z.name)}`).join(''));
  return `<p class="meta-line">${parts.join('<br>')}</p>`;
}

// Données officielles corrigées à l'import (Epic 33.19) : la valeur
// Wikipédia d'origine reste affichée à côté, avec la source (règle 12).
// `source` peut venir d'une sauvegarde importée : seul un champ propre de
// CORRECTION_FIELDS est lu (« constructor » plantait la fiche, relecture).
const CORRECTION_FIELDS = {
  distanceKm: ['distance', (v) => `${EF.dec(v)} km`],
  dateIso: ['date', (v) => EF.day(v)],
  start: ['départ', (v) => v],
  finish: ['arrivée', (v) => v],
};
/**
 * Vainqueur de l'étape (issue #688), lu par l'import Wikipédia dans la
 * source de l'étape, avec sa source citée : la page Wikipédia (en) de
 * l'édition. Rien sans vainqueur connu, ni pour une étape d'une édition
 * créée à la main (pas de source). `source` et `edition` peuvent venir
 * d'une sauvegarde importée : tout est échappé, seule une année à 4
 * chiffres entre dans l'URL. `retiree` : coureur dont Wikidata déclare la
 * victoire retirée ; il est barré, pas effacé.
 */
function vainqueurHtml(source, edition, stageType, retiree = null) {
  const v = source && typeof source.vainqueur === 'string' ? source.vainqueur.trim() : '';
  // Éditions masculines seulement : la page d'une autre catégorie a un autre titre.
  const dechu = typeof retiree === 'string' && retiree;
  if ((!v && !dechu) || !edition || edition.is_custom || (edition.category && edition.category !== 'hommes') || !/^\d{4}$/.test(String(edition.year || ''))) return '';
  // La cellule Wikipédia n'est pas toujours un coureur (relecture adverse) :
  // « — » (étape à venir), « no winner » (étape annulée), une équipe (contre-
  // la-montre par équipes). Un coureur s'écrit « Nom (PAYS) » ; une équipe
  // n'est nommée que pour un contre-la-montre par équipes ; sinon, rien.
  let libelle;
  // Un seul « (PAYS) » : une cellule à deux coureurs (« Georget (FRA)
  // Trousselier (FRA) », arrivée partagée) n'est pas un vainqueur unique.
  if (/\([A-Z]{3}\)$/.test(v) && (v.match(/\([A-Z]{3}\)/g) || []).length === 1 && !/^no winner/i.test(v)) libelle = 'Vainqueur de l\'étape';
  else if (stageType === 'clm par équipes' && /\p{L}/u.test(v) && !/^(no winner|none|cancel|annul)/i.test(v)) libelle = 'Équipe victorieuse';
  else {
    // Wikipédia ne nomme personne (1977/18, « no winner ») : le nom vient alors
    // de Wikidata, comme sur la page de l'édition.
    return dechu ? `<div class="meta-line">Vainqueur de l'étape : <s>${EF.esc(dechu)}</s> <b>victoire retirée depuis</b> — source : Wikidata (CC0)</div>` : '';
  }
  const url = `https://en.wikipedia.org/wiki/${edition.year}_Tour_de_France`;
  return `<div class="meta-line">${libelle} : ${dechu ? `<s>${EF.esc(v)}</s> <b>victoire retirée depuis</b> (Wikidata, CC0)` : `<b>${EF.esc(v)}</b>`} — source : ` +
    `<a href="${EF.esc(url)}" rel="noopener">Wikipédia (en), « ${EF.esc(String(edition.year))} Tour de France »</a> (CC BY-SA)</div>`;
}

/** Avis quand le tracé ne part pas ou n'arrive pas où l'étape l'a fait
 * (issue #977, pipeline/extremites.js) ; '' sinon. */
function extremitesHtml(liste) {
  const l = (Array.isArray(liste) ? liste : []).filter((x) => x && typeof x.lieu === 'string' && Number.isFinite(x.km) && (x.role === 'départ' || x.role === 'arrivée'));
  if (!l.length) return '';
  const ou = l.map((x) => `${x.role === 'départ' ? 'part' : 'finit'} à ${EF.esc(EF.dec(x.km, 0))} km de <b>${EF.esc(x.lieu)}</b>`).join(' et ');
  return `<div class="note" id="st-extremites" role="note"><b>Tracé à refaire.</b> Il ${ou}. La carte, le profil et les côtes ne sont pas fiables pour cette étape. ` +
    'Écart mesuré avec nos positions vérifiées des villes-étapes.</div>';
}

function correctionsHtml(source) {
  const list = source && Array.isArray(source.corrections) ? source.corrections : [];
  const items = list
    .filter((c) => c && typeof c.field === 'string' && Object.prototype.hasOwnProperty.call(CORRECTION_FIELDS, c.field))
    .map((c) => {
      const [name, fmt] = CORRECTION_FIELDS[c.field];
      const was = c.wikipedia == null ? '—' : fmt(c.wikipedia);
      return `${EF.esc(name)} ${EF.esc(fmt(c.value))} au lieu de ${EF.esc(was)} (valeur lue dans en.wikipedia) — source : ${EF.esc(c.source)}`;
    });
  return items.length ? `<p class="meta-line">Donnée officielle corrigée : ${items.join(' ; ')}</p>` : '';
}

/** Tracé routé de l'étape transcrite que la fiche désigne, avec ses lieux
 * (mêmes conditions que la page d'édition) ; null sinon. */
function traceDeFiche(it, page, traces) {
  if (!it || !traces || !traces.etapes || !(Number.isFinite(traces.pas_alt_m) && traces.pas_alt_m > 0)) return null;
  const s = page && Array.isArray(page.stages) ? page.stages.find((x) => x.key === String(it.key)) : null;
  const t = s ? traces.etapes[s.key] : null;
  if (!s || !EFTrace.valide(t) || t.lieux.some((i) => !s.points[i])) return null;
  return { s, t, pas: traces.pas_alt_m };
}

/** Bandeau d'une fiche sans reconstitution propre, quand le tracé routé
 * existe (issue #1042) : ce qu'il est, et ce qu'il n'est pas. */
function noteTraceHtml(km, officielKm, ecart) {
  // `ecart` : celui de la page d'édition (sur la seule partie tracée) ; un
  // circuit non tracé n'est pas un écart du tracé.
  const d = ecart && Number.isFinite(ecart.delta_pct) ? ecart.delta_pct : null;
  const fort = d != null && Math.abs(d) > EF.ECART_FORT_PCT;
  return `<div class="note" id="st-sans-parcours" role="note">${fort ? `<b>Tracé peu fiable</b> : il s'écarte de ${EF.formatDelta(d)} des kilomètres publiés. ` : ''}<b>Tracé routé de l'itinéraire transcrit : ${EF.esc(EF.dec(km))} km</b>${EF.aide('trace')} ` +
    `(distance officielle : ${EF.esc(EF.dec(officielKm))} km). C'est une route d'aujourd'hui calculée entre les lieux transcrits, pas le tracé officiel de l'époque. ` +
    'La carte et le relief ci-dessous viennent de lui ; les contrôles de cohérence portent sur la reconstitution automatique de cette fiche, ' +
    'qui ne connaît que le départ et l’arrivée.</div>';
}

/** Une réserve de confiance. Son détail est le journal de la curation
 * (essais, profils de routage) : replié et nommé comme tel. */
function confianceHtml(c) {
  return `<div><b>${EF.esc(c.claim)}</b> — confiance ${EF.esc(c.level)}` +
    `${c.detail ? `<details><summary>Notes de vérification (journal de travail)</summary><p>${EF.esc(c.detail)}</p></details>` : ''}</div>`;
}

/** Détail d'un contrôle. Celui de la distance, parfois écrit en base avec un
 * point et un écart calculé avant arrondi, reprend l'écart du bandeau
 * (issue #1051). */
function detailControle(item, st) {
  if (item.id !== 'distance' || typeof item.detail !== 'string') return item.detail;
  const delta = EF.distanceDelta(st.official_distance_km, st.generated_distance_km);
  const detail = item.detail.replace(/(\d)\.(\d)/g, '$1,$2');
  return delta == null ? detail : detail.replace(/\(écart [+−-]?[\d,]+ %/, `(écart ${EF.formatDelta(delta)}`);
}

/** Récit publié à part : le site statique ne le demande que si la fiche
 * l'annonce (issue #1052, pas de 404 en console). */
function recitADemander(full, statique) {
  return !statique || !!(full && full.recit);
}

/** Fiche sans reconstitution propre : montre le tracé routé de l'étape
 * transcrite s'il existe (issue #1042). Facultatif : en cas d'échec, la
 * fiche reste telle quelle. */
async function loadTrace() {
  const it = FULL.itineraire;
  if (!it || !EF.sansParcours(FULL.stage)) return;
  let r;
  try {
    const page = await EF.api(`/api/itineraries/${encodeURIComponent(it.year)}`);
    if (!page || page.traces !== true) return;
    r = traceDeFiche(it, page, await EF.api(`/api/traces/${encodeURIComponent(it.year)}`));
  } catch { return; }
  if (!r) return;
  const { s, t, pas } = r;
  const note = document.getElementById('st-sans-parcours');
  if (note) note.outerHTML = noteTraceHtml(t.km, FULL.stage.official_distance_km, EFTrace.ecartAffiche(t, s));
  document.getElementById('trace-section').hidden = false;
  const boite = document.getElementById('trace-profil');
  const dessiner = () => { boite.innerHTML = EFTrace.profilSvg(t, pas, s.points, boite.clientWidth, s); };
  dessiner();
  let largeur = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === largeur) return;
    largeur = window.innerWidth;
    dessiner();
  });
  document.getElementById('trace-chiffres').textContent = EFTrace.chiffresTexte(t, pas, s);
  const legende = document.getElementById('trace-legende');
  const { resume, limites } = EFTrace.legendeParties(t, s);
  legende.textContent = resume;
  legende.hidden = false;
  document.getElementById('trace-limites').textContent = limites;
  document.getElementById('trace-limites-bloc').hidden = false;
  document.getElementById('trace-gpx').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([EFTrace.gpx(it.year, s, t, pas)], { type: 'application/gpx+xml' }));
    a.download = EFTrace.nomFichier(it.year, s.key);
    a.click();
    URL.revokeObjectURL(a.href);
  };
  if (!CARTE) return;
  CARTE.couche.clearLayers();
  const tous = [];
  for (const m of EFTrace.morceaux(t, s.points)) {
    L.polyline(m.points, { color: '#141414', weight: 6, opacity: m.sur ? 0.85 : 0.35, interactive: false }).addTo(CARTE.couche);
    L.polyline(m.points, { color: '#c0392b', weight: 3, opacity: 1, dashArray: m.sur ? null : '2 7' }).addTo(CARTE.couche);
    tous.push(...m.points);
  }
  if (tous.length) CARTE.map.fitBounds(tous, { padding: [24, 24] });
}

function drawProfile(payload, { onlyIfResized = false } = {}) {
  const profileBox = document.getElementById('profile-box');
  // Masqué (onglet 3D actif) : largeur 0, responsiveWidth renverrait 1080.
  // On attend le retour sur l'onglet 2D (relecture adverse).
  if (onlyIfResized && !(profileBox.clientWidth > 0)) return false;
  const width = EFProfile.responsiveWidth(profileBox.clientWidth, 1080);
  if (onlyIfResized && width === PROFILE_OPTS.width) return false;
  PROFILE_OPTS.width = width;
  PROFILE_OPTS.strips = profileStrips();
  // Hauteur agrandie d'une ligne par bande : le tracé garde sa hauteur.
  PROFILE_OPTS.height = 300 + PROFILE_OPTS.strips.length * EFProfile.STRIP_STEP;
  // Légende dans le même conteneur : masquée avec lui dans l'onglet 3D.
  profileBox.innerHTML = EFProfile.renderProfileSVG(payload, PROFILE_OPTS) + profileLegendHtml(PROFILE_OPTS.strips);
  if (PROFILE_MAP) setupProfileMapHover(payload, PROFILE_MAP);
  return true;
}

// Rotation d'écran, fenêtre redimensionnée : le profil était figé à la
// largeur du premier rendu (texte trop petit après un passage bureau →
// mobile, relecture adverse de la 35.18).
let resizeTimer = null;
function onResize() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!FULL) return;
    drawProfile(toPayload(FULL), { onlyIfResized: true });
    redrawClimbs();
  }, 200);
}

/** Largeur du profil d'une côte : intérieur de sa carte (issue #703). */
function climbWidth(div) {
  const cs = getComputedStyle(div);
  const inner = div.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
  return EFProfile.responsiveWidth(inner, 1040);
}

/** Rotation d'écran : les profils de côte suivent la nouvelle largeur
 * (relecture adverse #703 : dessinés une seule fois, texte à ~3 px après
 * un passage paysage → portrait). */
function redrawClimbs() {
  for (const div of document.querySelectorAll('#climbs .climb-card[data-ci]')) {
    const c = FULL.climbs[Number(div.dataset.ci)];
    const svg = div.querySelector(':scope > svg');
    if (!c || !svg) continue;
    const width = climbWidth(div);
    if (svg.viewBox.baseVal.width === width) continue;
    svg.outerHTML = EFProfile.renderClimbSVG({ ...c }, { width, height: 300 });
  }
}

function setupProfileMapHover(payload, map) {
  const svg = document.querySelector('#profile-box svg');
  if (!svg) return;
  const NS = 'http://www.w3.org/2000/svg';
  const guide = document.createElementNS(NS, 'g');
  guide.setAttribute('id', 'hover-guide');
  guide.style.display = 'none';
  guide.style.pointerEvents = 'none';
  guide.innerHTML =
    '<line id="hg-line" stroke="#1c6dd0" stroke-width="1.4" stroke-dasharray="3 3"/>' +
    '<circle id="hg-dot" r="4.5" fill="#1c6dd0" stroke="#fff" stroke-width="1.5"/>';
  svg.appendChild(guide);
  const line = guide.querySelector('#hg-line');
  const dot = guide.querySelector('#hg-dot');
  if (hoverMarker && map.hasLayer(hoverMarker)) map.removeLayer(hoverMarker); // profil redessiné
  const marker = L.circleMarker([0, 0], { radius: 7, color: '#1c6dd0', weight: 2, fillColor: '#fff', fillOpacity: 1, interactive: false });
  hoverMarker = marker;

  const move = (e) => {
    const rect = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    const px = ((e.clientX - rect.left) / rect.width) * vb.width;
    const pt = EFProfile.profileHoverAt(payload, PROFILE_OPTS, px);
    if (!pt || pt.lat == null) return;
    guide.style.display = '';
    line.setAttribute('x1', pt.x); line.setAttribute('x2', pt.x);
    line.setAttribute('y1', pt.yTop); line.setAttribute('y2', pt.yBottom);
    dot.setAttribute('cx', pt.x); dot.setAttribute('cy', pt.yCurve);
    marker.setLatLng([pt.lat, pt.lon]);
    if (!map.hasLayer(marker)) marker.addTo(map);
  };
  const leave = () => {
    guide.style.display = 'none';
    if (map.hasLayer(marker)) map.removeLayer(marker);
  };
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerleave', leave);
  // pointercancel (ex. un balayage tactile repris par le navigateur pour le
  // scroll de page, sans pointerleave) : sans ce filet, le marqueur pourrait
  // rester affiché sur la carte après un survol tactile interrompu.
  svg.addEventListener('pointercancel', leave);
}

/** Ce que la carte peut relier. Trace masquée sur le site publié : le GeoJSON
 * (une ligne par portion continue) et `trous` ([a, b] en mètres le long du
 * tracé) viennent de la construction ; aucun trait ne traverse la zone de
 * confidentialité. Sinon, une seule ligne : `coords`. */
function carteTrace(track, coords) {
  const trous = track.trous || [];
  return {
    lignes: track.geojson?.geometry?.type === 'MultiLineString' ? EF.lignesDuTrace(track.geojson) : [coords],
    // Recouvrement de plus d'un mètre : les distances publiées sont arrondies.
    relie: (a, b) => !trous.some(([x, y]) => x < b.dist_m - 1 && y > a.dist_m + 1),
  };
}

/** Tracé reconstitué sur la carte : pente, segments approximés, bornes, sommets. */
function drawTrack(map, track, coords, payload) {
  // Tracé coloré par pente locale (lisible d'un coup d'œil, façon VeloViewer) :
  // halo sombre + segments entre échantillons successifs, teintés par gradient.
  // Liseré sombre sous les segments colorés (issue #704).
  const { lignes, relie } = carteTrace(track, coords);
  L.polyline(lignes, { color: '#141414', weight: 7, opacity: 0.85, interactive: false }).addTo(map);
  const segs = decimate(FULL.samples, 700);
  for (let i = 1; i < segs.length; i++) {
    const a = segs[i - 1];
    const b = segs[i];
    if (!relie(a, b)) continue;
    const dd = b.dist_m - a.dist_m;
    const g = dd > 0 ? ((b.ele_smooth_m - a.ele_smooth_m) / dd) * 100 : 0;
    const color = g < 1 ? '#3fa34d' : EFProfile.gradStyle(g).color;
    L.polyline([[a.lat, a.lon], [b.lat, b.lon]], { color, weight: 4, opacity: 0.95 })
      .bindTooltip(`km ${EF.dec((b.dist_m / 1000).toFixed(1))} · ${Math.round(b.ele_smooth_m)} m · ${EF.dec(g.toFixed(1))} %`)
      .addTo(map);
  }
  // segments approximés en surimpression
  for (const seg of track.approx_segments || []) {
    const sub = FULL.samples.filter((s) => s.dist_m >= seg.fromM && s.dist_m <= seg.toM).map((s) => [s.lat, s.lon]);
    if (sub.length > 1) L.polyline(sub, { color: '#f08c00', weight: 4, dashArray: '6 6' }).addTo(map).bindTooltip('segment approximé : ' + EF.esc(seg.reason));
  }
  map.fitBounds(coords, { padding: [30, 30] });
  PROFILE_MAP = map;
  setupProfileMapHover(payload, map);

  const totalM = track.distance_m;
  const icon = (html, cls) => L.divIcon({ html, className: 'ef-marker ' + (cls || ''), iconSize: [26, 26], iconAnchor: [13, 13] });
  // bornes 20/10/5 km
  for (const kmLeft of [20, 10, 5]) {
    const m = totalM - kmLeft * 1000;
    if (m <= 0) continue;
    const s = sampleAt(m);
    L.marker([s.lat, s.lon], { icon: icon(`<div style="background:#fff;border:2px solid #c0392b;border-radius:4px;font-size:10px;font-weight:700;text-align:center;line-height:20px;color:#c0392b">${kmLeft}</div>`) })
      .bindTooltip(`${EF.dec(kmLeft)} km de l'arrivée`).addTo(map);
  }
  // flamme rouge
  const fr = sampleAt(totalM - 1000);
  L.marker([fr.lat, fr.lon], { icon: icon('<div style="font-size:20px;line-height:22px">🚩</div>') })
    .bindTooltip('Flamme rouge — dernier kilomètre').addTo(map);
  // damier arrivée
  const fin = sampleAt(totalM);
  L.marker([fin.lat, fin.lon], { icon: icon('<div style="font-size:20px;line-height:22px">🏁</div>') })
    .bindTooltip('Arrivée').addTo(map);
  // départ
  const dep = sampleAt(0);
  L.marker([dep.lat, dep.lon], { icon: icon('<div style="font-size:18px;line-height:22px">🟢</div>') })
    .bindTooltip('Départ').addTo(map);
  // sommets
  for (const c of FULL.climbs) {
    const s = sampleAt(c.end_km * 1000);
    // Trouvé en corrigeant le contraste WCAG des pastilles (backlog #63) :
    // ce marqueur ne lisait pas CAT_TEXT, il forçait une couleur de texte
    // blanche fixe — illisible sur cat.2/3/4 (jusqu'à 1.48:1 sur cat.3,
    // jaune) quel que soit le contraste corrigé dans le reste du fichier,
    // puisque ce point de rendu ne passait jamais par la table. Corrigé en
    // passant par EFProfile.catStyle(), le seul endroit qui connaît
    // CAT_COLORS/CAT_TEXT et leur repli — pas une nouvelle copie locale.
    const { color: cc, text: tc } = EFProfile.catStyle(c.category);
    L.marker([s.lat, s.lon], { icon: icon(`<div style="background:${cc};color:${tc};border-radius:50%;width:22px;height:22px;font-size:10px;font-weight:700;text-align:center;line-height:22px;border:2px solid #fff">${EF.esc(c.category)}</div>`) })
      .bindTooltip(`${EF.esc(c.name)} — ${c.summit_ele_m} m`).addTo(map);
  }
}

/** Ce que « hors ligne » veut dire pour cette fiche : d'une trace importée,
 * seules les altitudes sont simulées, rien n'y est reconstitué. */
function texteHorsLigne(full) {
  if (!full.track || full.track.router !== 'trace') return 'étape reconstituée avec le simulateur (données synthétiques).';
  // Sans ce drapeau (import antérieur), « hors ligne » ne dit pas d'où
  // viennent les altitudes : le fichier en avait peut-être (#1128).
  return full.stage && full.stage.checks && full.stage.checks.altitudes_simulees
    ? 'altitudes simulées : le fichier n’en portait pas assez. Le tracé, lui, vient du fichier.'
    : 'trace importée hors ligne : ses altitudes ont pu être simulées. Le tracé, lui, vient du fichier.';
}

/** D'où vient l'itinéraire d'une année : un profil, sinon (règle 27) un
 * itinéraire publié par un site tiers. */
function motsSource(annee) {
  return EF.ANNEES_ITINERAIRE.includes(Number(annee))
    ? { transcrit: 'd\'un itinéraire publié par un site tiers', villages: 'd\'un itinéraire publié par un site tiers' }
    : { transcrit: 'du profil publié', villages: 'du profil officiel' };
}

function renderFiche() {
  document.getElementById('loading').style.display = 'none';
  document.getElementById('fiche').style.display = 'block';
  const st = FULL.stage;
  document.title = `ÉtapeForge — ${EF.nomEtapeEdition(st.name, FULL.edition, FULL.cle_etape)}`;
  document.getElementById('st-name').textContent = st.name;
  const sansParcours = EF.sansParcours(st);
  // Trace publiée dont il ne reste aucun point (zones de confidentialité).
  const toutMasque = !!FULL.privacyMasked && !!FULL.track && !EF.lignesDuTrace(FULL.track.geojson).flat().length;
  // Profil, côtes, km par km et exports du tracé : masqués (style.css).
  document.getElementById('fiche').classList.toggle('sans-parcours', sansParcours || toutMasque);

  const meta = [
    EF.day(st.date), st.stage_type, st.status,
    ...(sansParcours ? [`${EF.dec(st.official_distance_km)} km`] : [`${EF.dec(st.generated_distance_km)} km`, `D+ ${st.total_ascent_m} m`]),
    FULL.edition ? FULL.edition.name : null,
    // Nom du routeur : vocabulaire d'outil, gardé pour l'éditeur (issue #694).
    FULL.track && !window.EF_STATIC ? `routage : ${FULL.track.router === 'itineraire' ? 'par les villages transcrits' : FULL.track.router}` : null,
  ].filter(Boolean).join(' · ');
  document.getElementById('st-meta').textContent = meta;
  // Maillage (issue #697) : la reconstitution renvoie à l'itinéraire curé.
  const it = FULL.itineraire;
  // Tracé qui passe par les villages transcrits (issue #984).
  const circuit = ((st.checks && Array.isArray(st.checks.items) && st.checks.items) || []).find((c) => c && c.id === 'circuit' && typeof c.detail === 'string');
  const parVillages = !!FULL.track && FULL.track.router === 'itineraire';
  if (it && it.year && it.key) {
    let p = document.getElementById('st-itineraire');
    if (!p) {
      p = document.createElement('p');
      p.id = 'st-itineraire';
      p.className = 'meta-line';
      document.getElementById('st-meta').after(p);
    }
    p.innerHTML = `<a href="${EF.esc(`/edition.html?annee=${encodeURIComponent(it.year)}&etape=${encodeURIComponent(it.key)}`)}">` +
      `Itinéraire transcrit de l'étape, village par village (${EF.esc(it.year)}, ${EF.esc(EF.etapeBas(it.key))})</a>` +
      ` : transcrit ${motsSource(it.year).transcrit}, il fait référence pour le parcours.` +
      (sansParcours ? '' : parVillages ? ' Le tracé de cette page le suit.'
        : ' Le tracé de cette page est routé à part ; il peut passer ailleurs ou donner une autre distance.');
  }

  // Statistiques de la sortie — durée, vitesse moyenne/max (pipeline/rideStats.js) —
  // uniquement pour une trace importée avec horodatage exploitable (GPX <time> ou
  // FIT timestamp) : `elapsed_time_s` reste NULL pour toute étape reconstruite par
  // routage, et pour une trace sans horodatage, jamais un 0 qui se ferait passer
  // pour une vraie mesure. Même gabarit de tuiles que #tour-stats (tourmap.js) :
  // inspiré de l'habillage VeloViewer, cité au même titre dans le README.
  if (st.elapsed_time_s != null) {
    const tiles = [
      { v: EF.formatDuration(st.elapsed_time_s), l: 'durée totale' },
      { v: `${EF.dec(st.avg_speed_kmh)} km/h`, l: 'vitesse moyenne' },
      { v: `${EF.dec(st.max_speed_kmh)} km/h`, l: 'vitesse maximale (lissée 30 s)' },
    ];
    document.getElementById('ride-stats').innerHTML = tiles
      .map((t) => `<div class="stat"><div class="v">${t.v}</div><div class="l">${EF.esc(t.l)}</div></div>`)
      .join('');
    document.getElementById('ride-stats-section').style.display = '';
  }
  renderHeartRate(st, FULL.samples);

  // Bandeau reconstruction historique.
  const delta = EF.distanceDelta(st.official_distance_km, st.generated_distance_km);
  // Parcours annoncé (#1166) : course à venir, et la référence est la
  // distance annoncée, pas une distance courue.
  const annonce = EF.mentionAnnonce(FULL);
  let reconstruction = extremitesHtml(FULL.extremites);
  if (annonce) reconstruction += `<div class="note" id="st-annonce" role="note">${EF.esc(annonce)}</div>`;
  if (toutMasque) {
    reconstruction += '<div class="note" id="st-masque" role="note"><b>Tracé non publié.</b> Cette trace passe par des zones de confidentialité : ' +
      'la carte, le profil, les côtes et le km par km ne sont pas montrés ici.</div>';
  }
  if (sansParcours) {
    reconstruction += `<div class="note" id="st-sans-parcours" role="note"><b>Parcours non reconstitué.</b> Distance officielle : ${EF.esc(EF.dec(st.official_distance_km))} km. ` +
      'Cette page ne connaît que les lieux de départ et d’arrivée, trop proches pour en déduire la route : ni profil, ni côtes, ni dénivelé.' +
      `${it && it.year && it.key ? ' L’itinéraire transcrit, ci-dessus, donne les lieux traversés.' : ''}</div>`;
  } else if (delta != null) {
    reconstruction +=
      `<div class="reconstruction">Tracé <b>reconstitué sur le réseau routier actuel</b>${EF.aide('reconstitution')}${parVillages ? `, par les villages ${motsSource(it && it.year).villages}` : ''} — ` +
      `distance ${annonce ? 'annoncée' : 'officielle'} ${FULL.edition && FULL.edition.year ? FULL.edition.year : ''} : ` +
      `<b>${EF.dec(st.official_distance_km)} km</b> / reconstitution : <b>${EF.dec(st.generated_distance_km)} km</b> ` +
      `(écart ${EF.formatDelta(delta)})${EF.aide('ecart')}${circuit ? `. Circuit final non tracé : ${EF.esc(circuit.detail)}` : ''}</div>`;
  }
  reconstruction += EF.ecartFortHtml(st, !!annonce);
  reconstruction += EF.reliefTraceHtml(st, !!annonce);
  reconstruction += correctionsHtml(st.source);
  reconstruction += vainqueurHtml(st.source, FULL.edition, st.stage_type, FULL.victoire_retiree);
  if (reconstruction) document.getElementById('st-reconstruction').innerHTML = reconstruction;

  // Profil 2D + profil 3D interactif (rotation à la souris, relief étirable —
  // visualisation inspirée des profils 3D VeloViewer).
  const payload = toPayload(FULL);
  drawProfile(payload);
  setup3D(payload);

  // Checks.
  const ul = document.getElementById('checks');
  ul.innerHTML = '';
  const checks = st.checks || { items: [] };
  for (const item of checks.items) {
    const li = document.createElement('li');
    li.className = item.status;
    li.innerHTML = `<span class="st">${item.status === 'ok' ? '✓' : item.status === 'warn' ? '⚠' : '✗'}</span>` +
      `<b>${EF.esc(item.label)}</b> — ${EF.esc(detailControle(item, st))}`;
    ul.appendChild(li);
  }
  if (checks.offline) {
    const li = document.createElement('li');
    li.className = 'warn';
    li.innerHTML = `<span class="st">⚠</span><b>Mode hors-ligne</b> — ${texteHorsLigne(FULL)}`;
    ul.appendChild(li);
  }

  // Indice de pénibilité cumulée (backlog #10, section C) : heuristique
  // documentée (pas une reconstruction du score propriétaire VeloViewer) —
  // affichée seulement une fois l'étape générée (climbs/D+ connus).
  const pain = FULL.pain;
  document.getElementById('pain-section').style.display = pain ? 'block' : 'none';
  if (pain) {
    document.getElementById('pain-summary').textContent = `${EF.dec(pain.score)} points`;
    const streakText = pain.mountainStreak > 1
      ? ` · ${pain.mountainStreak}ᵉ jour de montagne consécutif de l'édition → fatigue ×${EF.dec(pain.fatigueFactor)}`
      : '';
    document.getElementById('pain-detail').textContent =
      `côtes catégorisées : ${EF.dec(pain.climbScore)} pts · D+ (${st.total_ascent_m} m) : ${EF.dec(pain.ascentContribution)} pts${streakText} ` +
      `— heuristique maison (D+ pondéré par catégorie de côte + fatigue des jours de montagne consécutifs), pas une reconstruction du score VeloViewer.`;
  }

  // Revêtement (pipeline/surface.js, tags OSM via BRouter) : décrit le tracé
  // RECONSTITUÉ, pas forcément celui de la course — si le routage contourne un
  // secteur de chemins, ce résumé le montre au lieu de le deviner. « Présumé »
  // et « inconnu » restent affichés à part, jamais fondus dans « revêtu ».
  const surf = FULL.track?.surfaces;
  document.getElementById('surface-section').style.display = surf ? 'block' : 'none';
  if (surf) {
    const km = (m) => (m / 1000).toFixed(1).replace('.', ',');
    const t = surf.meters;
    document.getElementById('surface-summary').textContent =
      `${km(t.non_revetu + (t.non_revetu_presume || 0))} km non revêtus` +
      (t.non_revetu_presume ? ` (dont ${km(t.non_revetu_presume)} km présumés : pistes sans tag)` : '') +
      (t.paves > 0 ? ` · ${km(t.paves)} km de pavés` : '');
    const labels = { non_revetu: 'non revêtu', non_revetu_presume: 'piste, non revêtu présumé', paves: 'pavés' };
    const ul = document.getElementById('surface-list');
    ul.textContent = '';
    for (const s of surf.stretches.filter((x) => x.toM - x.fromM >= 100)) {
      const li = document.createElement('li');
      li.textContent = `km ${km(s.fromM)} → ${km(s.toM)} : ${labels[s.cls] || s.cls}` +
        (s.surfaces.length ? ` (${s.surfaces.join(', ')})` : '') + ` — ${km(s.toM - s.fromM)} km`;
      ul.appendChild(li);
    }
    document.getElementById('surface-detail').textContent =
      `Revêtu : ${km(t.revetu)} km d'après le tag OSM, ${km(t.revetu_presume)} km présumés d'après la classe de route (sans tag) · ` +
      `inconnu : ${km(t.inconnu)} km (sans tag, tronçons interpolés ou routés par OSRM). ` +
      `Source : ${surf.source}. Décrit le tracé reconstitué, pas forcément celui de la course.`;
  }

  if (FULL.track && FULL.track.router === 'trace') {
    document.querySelector('#communes-section h2').textContent = 'Communes traversées par la trace';
  }
  renderCommunes(FULL.track?.communes);

  // Réserves de confiance (backlog #10, section A/D) : affirmations à
  // confiance structurée portées par historic_routes.json pour cette étape
  // précise (ex. altitude non confirmée sur le roadbook) — absent = aucune
  // réserve connue, pas une affirmation « tout est vérifié à 100 % ».
  const CONFIDENCE_ICON = { OK: '✓', UNSURE: '⚠', FIX: '✗' };
  const CONFIDENCE_CLASS = { OK: 'ok', UNSURE: 'warn', FIX: 'fail' };
  const confidence = FULL.confidence || [];
  document.getElementById('confidence-section').style.display = confidence.length ? 'block' : 'none';
  const confList = document.getElementById('confidence-list');
  confList.innerHTML = '';
  for (const c of confidence) {
    const li = document.createElement('li');
    li.className = CONFIDENCE_CLASS[c.status] || 'warn';
    li.innerHTML = `<span class="st">${CONFIDENCE_ICON[c.status] || '⚠'}</span>${confianceHtml(c)}`;
    confList.appendChild(li);
  }

  // Carnet de route (story 41.11t, issue #685) : tronçons entre les sommets.
  const carnetSec = document.getElementById('carnet-section');
  // Une erreur du carnet ne doit pas arrêter le reste de la fiche.
  if (carnetSec && typeof EFCarnet !== 'undefined') {
    try {
      const troncons = EFCarnet.troncons({ ...FULL, waypoints: pointsAffiches(FULL.waypoints) });
      carnetSec.hidden = !troncons.length;
      if (troncons.length) {
        EFCarnet.render(document.getElementById('carnet'), troncons, (v) => EF.dec(v), { reconstitution: EFCarnet.estReconstitution(FULL) });
      }
    } catch (e) {
      carnetSec.hidden = true;
      console.warn('carnet de route', e);
    }
  }

  // Côte par côte.
  const climbsBox = document.getElementById('climbs');
  climbsBox.innerHTML = FULL.climbs.length ? '' : `<p class="meta-line">${FULL.privacyMasked
    ? 'Aucune côte à montrer (une côte qui toucherait une zone de confidentialité ne serait pas publiée).'
    : 'Aucune côte détectée (seuil : ≥ 1,5 km à ≥ 3 %).'}</p>`;
  for (const [ci, c] of FULL.climbs.entries()) {
    const div = document.createElement('div');
    div.className = 'card climb-card';
    div.dataset.ci = String(ci);
    // Badge de confiance (backlog #10, section D, "lié à A") : seulement pour
    // un waypoint issu d'une reconstruction historique (source « parcours
    // curé » / « wikipedia ») — une étape éditeur/GPX n'a pas ce concept de
    // sourcing, donc pas de badge dans ce cas (ni faux positif « sourcé »,
    // ni faux négatif « approximatif »).
    const wp = FULL.waypoints.find((w) => w.label === c.name && (w.kind === 'col' || w.kind === 'peak'));
    let sourceBadge = '';
    if (wp && wp.source === 'parcours curé') {
      sourceBadge = '<span class="badge sourced-badge" title="point de passage vérifié (historic_routes.json)">sourcé</span>';
    } else if (wp && wp.source === 'wikipedia') {
      sourceBadge = '<span class="badge partial-badge" title="ville de départ/arrivée Wikipédia, position approximative — pas de point de passage vérifié pour ce col précis">position approximative</span>';
    }
    // Segment approximé (backlog #10, section C, "flag surface non goudonnée") :
    // un col contourné par la route ou difficilement routable est reconstitué
    // par interpolation pied→sommet en ligne droite (pipeline/routing.js) —
    // ça lisse artificiellement la pente réelle sur ce tronçon (une route de
    // montagne irrégulière devient une pente moyenne constante), donc la
    // pente max affichée pour CETTE côte n'est plus fiable si elle chevauche
    // un tel segment. On ne sait toujours pas si c'est un vrai gravel ou
    // juste une route fermée (aucune source de type de surface — voir issue
    // #14), donc le message reste honnête sur ce qu'on sait vraiment.
    const overlapping = EFProfile.climbApproxOverlap(c, FULL.track?.approx_segments);
    const approxBadge = overlapping
      ? `<span class="badge partial-badge" title="${EF.esc(overlapping.reason)} — pente max non fiable sur ce tronçon (interpolation en ligne droite, pas la route réelle)">segment approximé</span>`
      : '';
    // Côte aux chiffres impossibles pour une route (issue #915) : dite ici,
    // au lieu d'un sommet à 3 756 m présenté sans réserve.
    const douteuse = EF.coteAberrante(c)
      ? '<p class="note">Altitude douteuse : aucune route du Tour ne monte si haut. L\'altitude relevée n\'est vraisemblablement pas celle de la chaussée ; cette côte n\'entre ni dans le catalogue ni dans les records.</p>'
      : '';
    // Largeur intérieure de la carte (padding déduit) : 1 unité = 1 px (#703).
    climbsBox.appendChild(div);
    div.innerHTML =
      EFProfile.renderClimbSVG({ ...c }, { width: climbWidth(div), height: 300 }) +
      `<p class="meta-line">km ${EF.dec(c.start_km)} → ${EF.dec(c.end_km)} · du pied (${c.start_ele_m} m) au sommet (${c.summit_ele_m} m) · ` +
      `score ${EF.dec(c.score)}${EF.aide('score')} → catégorie ${EF.esc(c.category)}${EF.aide('categories')}` +
      // Définition au bouton « ? » (issue #702 : un `title` ne se lit pas au toucher).
      `${EFProfile.fietsIndex(c) != null ? ` · indice FIETS ${EF.dec(EFProfile.fietsIndex(c))}${EF.aide('fiets')}` : ''}` +
      `${c.irregularity_index != null ? ` · indice d'irrégularité ${EF.dec(c.irregularity_index)} (écart-type des pentes par km — un mur peut noyer dans la moyenne)` : ''}` +
      ` · ${climbNameSourceLabel(c.name_source)} ${sourceBadge}${approxBadge}` +
      // Col nommé du parcours curé : sa fiche dans l'histoire (issue #697).
      `${wp && wp.source === 'parcours curé' ? ` · <a href="${EF.esc(`/col.html?q=${encodeURIComponent(c.name)}`)}">histoire de ce col</a>` : ''}</p>` + douteuse;
  }

  // Faux-plats : longues portions à 1-3 % (sous le seuil de détection des
  // côtes) — ni signalées comme côte, ni distinguées du plat, alors qu'elles
  // usent plus l'organisme que le D+ ne le montre.
  const fauxPlatsSection = document.getElementById('faux-plats-section');
  const fauxPlats = FULL.fauxPlats || [];
  fauxPlatsSection.style.display = fauxPlats.length ? 'block' : 'none';
  const fpList = document.getElementById('faux-plats');
  fpList.innerHTML = '';
  for (const fp of fauxPlats) {
    const li = document.createElement('li');
    li.className = 'fauxplat-item';
    // Cap du tronçon (backlog #10, section C, "exposition au vent") : signale
    // une orientation, pas un vent réel — aucune donnée météo disponible.
    const COMPASS_FULL = { N: 'Nord', NE: 'Nord-Est', E: 'Est', SE: 'Sud-Est', S: 'Sud', SO: 'Sud-Ouest', O: 'Ouest', NO: 'Nord-Ouest' };
    const orientation = fp.compass
      ? ` · cap ${COMPASS_FULL[fp.compass] || fp.compass} (${fp.bearingDeg}°) — exposition potentielle au vent latéral/de face selon le vent du jour`
      : '';
    li.innerHTML = `<span class="badge fauxplat-badge">faux-plat</span> km ${EF.dec(fp.fromKm)} → ${EF.dec(fp.toKm)} · ${EF.dec(fp.lengthKm.toFixed(1))} km à ${EF.dec(fp.avgGradient.toFixed(1))} % en moyenne${orientation}`;
    fpList.appendChild(li);
  }

  // Descentes (backlog #10) : symétrique des côtes, sans catégorie ASO (qui
  // n'existe pas pour les descentes) — voir pipeline/descents.js.
  const descentsSection = document.getElementById('descents-section');
  const descents = FULL.descents || [];
  descentsSection.style.display = descents.length ? 'block' : 'none';
  const descList = document.getElementById('descents');
  descList.innerHTML = '';
  for (const d of descents) {
    const li = document.createElement('li');
    li.className = 'fauxplat-item';
    const overlapping = EFProfile.climbApproxOverlap(d, FULL.track?.approx_segments);
    const approxBadge = overlapping
      ? ` <span class="badge partial-badge" title="${EF.esc(overlapping.reason)} — pente non fiable sur ce tronçon">segment approximé</span>`
      : '';
    li.innerHTML = `<span class="badge fauxplat-badge">descente</span> ${EF.esc(d.name)} · ` +
      `km ${EF.dec(d.start_km)} → ${EF.dec(d.end_km)} · ${EF.dec(d.length_km)} km à ${EF.dec(d.avg_gradient)} % en moyenne ` +
      `(max ${EF.dec(d.max_gradient)} %) · du sommet (${d.top_ele_m} m) au bas (${d.bottom_ele_m} m)` +
      `${d.irregularity_index != null ? ` · indice d'irrégularité ${EF.dec(d.irregularity_index)}` : ''}${approxBadge}`;
    descList.appendChild(li);
  }

  document.getElementById('km-masques').style.display = FULL.privacyMasked ? '' : 'none';
  renderKmTable();

  // Carte.
  const track = FULL.track;
  const coords = track ? EF.lignesDuTrace(track.geojson).flat() : [];
  // Zones de confidentialité illisibles : la trace publiée n'a plus aucune
  // coordonnée, donc pas de carte.
  if (track && !coords.length) {
    const boite = document.getElementById('map');
    boite.style.display = 'none';
    const titre = boite.previousElementSibling; // « Carte »
    if (titre) titre.style.display = 'none';
  }
  if (coords.length) {
    const mid = coords[Math.floor(coords.length / 2)];
    const map = L.map('map');
    EF.addBaseLayers(map, mid[0], mid[1]);
    if (sansParcours) {
      // Seuls ces deux lieux sont connus : pas de ligne qui passerait pour la route.
      // Couche à part : le tracé routé la remplace s'il existe (#1042).
      CARTE = { map, couche: L.layerGroup().addTo(map) };
      const bout = (c, nom) => L.circleMarker(c, { radius: 8, color: '#141414', weight: 2, fillColor: '#ffd320', fillOpacity: 1 }).bindTooltip(nom).addTo(CARTE.couche);
      bout(coords[0], 'Départ');
      bout(coords[coords.length - 1], 'Arrivée');
      map.setView(mid, 12);
    } else {
      drawTrack(map, track, coords, payload);
    }
  }

  // Exports.
  if (window.EF_STATIC) {
    // Données brutes téléchargées, pas affichées (issue #694).
    const json = document.getElementById('exp-json');
    json.href = `data/stage-${stageId}.json`;
    json.setAttribute('download', `etape-${stageId}.json`);
    json.textContent = 'Données (JSON)';
    // GPX publié par build-site (issue #684) : tracé simplifié, écart écrit dedans.
    const gpx = document.getElementById('exp-gpx');
    gpx.href = `data/etape-${stageId}.gpx`;
    gpx.setAttribute('download', EF.nomGpxFiche(FULL));
    gpx.textContent = 'Télécharger le GPX';
    // Pas de fichier sans échantillons (build-site, même condition) : pas de lien mort.
    if (!FULL || !Array.isArray(FULL.samples) || !FULL.samples.length) gpx.style.display = 'none';
    document.getElementById('exp-tcx').style.display = 'none';
    document.getElementById('exp-kml').style.display = 'none';
    document.getElementById('exp-roadbook').style.display = 'none';
    document.getElementById('exp-html').style.display = 'none';
    document.getElementById('btn-regen').style.display = 'none';
    document.getElementById('btn-edit').style.display = 'none';
  } else {
    document.getElementById('exp-json').href = `/api/stages/${stageId}/export.json`;
    document.getElementById('exp-gpx').href = `/api/stages/${stageId}/export.gpx`;
    document.getElementById('exp-tcx').href = `/api/stages/${stageId}/export.tcx`;
    document.getElementById('exp-kml').href = `/api/stages/${stageId}/export.kml`;
    document.getElementById('exp-roadbook').href = `/api/stages/${stageId}/roadbook.html`;
    document.getElementById('exp-html').href = `/api/stages/${stageId}/export.html`;
  }
  document.getElementById('exp-png').addEventListener('click', () => {
    const svg = document.querySelector('#profile-box svg');
    if (svg) EF.svgToPng(svg, `profil-etape-${stageId}.png`, 2);
  });
  document.getElementById('btn-edit').href = `/?id=${stageId}`;
  document.getElementById('btn-compare').href = `/compare.html?a=${stageId}`;
  // Double confirmation, comme une suppression : régénérer remplace la fiche
  // courante. Erreur affichée au lieu d'un rejet non géré (revue globale du
  // 19/10/2026).
  const regen = document.getElementById('btn-regen');
  // Une trace importée n'a pas de points de passage : la génération échouait
  // sans rien dire (#985).
  if (FULL && FULL.track && FULL.track.router === 'trace') regen.hidden = true;
  regen.addEventListener('click', EF.confirmClick(regen, {
    confirmText: '↻ confirmer : régénérer ?',
    onConfirm: async () => {
      try {
        await EF.api(`/api/stages/${stageId}/generate`, { method: 'POST' });
        location.reload();
      } catch (err) {
        regen.textContent = `↻ Régénérer — échec : ${err.message}`;
      }
    },
  }));
}

function setup3D(payload) {
  const box2d = document.getElementById('profile-box');
  const box3d = document.getElementById('ribbon-box');
  const ctl = document.getElementById('ctl-3d');
  const tab2d = document.getElementById('tab-2d');
  const tab3d = document.getElementById('tab-3d');
  let rotation = 0;
  let stretch = parseFloat(document.getElementById('stretch').value);

  const draw = () => {
    box3d.innerHTML = EFProfile.renderRibbon3D(payload, { width: 1080, height: 440, rotation, stretch });
  };
  const show = (three) => {
    box2d.style.display = three ? 'none' : 'block';
    box3d.style.display = three ? 'block' : 'none';
    ctl.style.display = three ? 'inline' : 'none';
    tab2d.className = three ? 'tab secondary' : 'tab active';
    tab3d.className = three ? 'tab active' : 'tab secondary';
    // L'onglet actif n'était indiqué que par la couleur (revue globale du
    // 19/10/2026) : aria-pressed pour les lecteurs d'écran.
    tab2d.setAttribute('aria-pressed', String(!three));
    tab3d.setAttribute('aria-pressed', String(three));
    if (three) draw();
    // Fenêtre redimensionnée pendant la 3D : le profil 2D se recale au retour.
    else if (FULL) drawProfile(toPayload(FULL), { onlyIfResized: true });
  };
  tab2d.addEventListener('click', () => show(false));
  tab3d.addEventListener('click', () => show(true));
  document.getElementById('stretch').addEventListener('input', (e) => {
    stretch = parseFloat(e.target.value);
    draw();
  });
  let dragging = false;
  let lastX = 0;
  box3d.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; box3d.style.cursor = 'grabbing'; });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    rotation += (e.clientX - lastX) * 0.008;
    lastX = e.clientX;
    draw();
  });
  window.addEventListener('pointerup', () => { dragging = false; box3d.style.cursor = 'grab'; });
}

// Libellé de l'ORIGINE du nom affiché pour une côte, pas le nom lui-même —
// trouvaille de revue-personas (27/08/2026) : rendu tel quel comme
// "nom : waypoint", ça se lisait comme si le col s'appelait littéralement
// « waypoint ». Fonction pure, testée directement (voir
// test/climbNameSourceLabel.test.js), même schéma que similarItemHtml
// ci-dessous.
function climbNameSourceLabel(nameSource) {
  if (nameSource === 'waypoint') return 'nom : point de passage explicitement marqué';
  if (nameSource === 'reverse-geocode') return 'nom : déduit par géocodage inverse (position approximative)';
  // 'defaut' (pipeline/climbs.js) : aucun nom exploitable n'a pu être
  // déterminé — géocodage inverse en échec (panne réseau/API) OU résolu
  // sans label utilisable (ex. point sans toponyme connu) — repli sur
  // "Côte du km N" dans les deux cas, aucune vraie source de nom.
  // Trouvaille de relecture adverse sur une première version de cette
  // fonction, qui affichait par erreur "déduit par géocodage inverse" pour
  // ce(s) cas aussi — l'exact contraire de ce qui s'est passé.
  return 'nom : repli générique (aucun nom identifié)';
}

// Étapes similaires (backlog #10, section D) : requête séparée de la fiche
// principale — non essentielle, ne doit jamais bloquer ni casser le reste
// de la page si elle échoue (backend injoignable, mode statique, etc.).
// Fonction pure (pas de DOM) : testée directement côté Node (voir
// test/similarStages.test.js) pour verrouiller l'échappement HTML de s.name
// ET de s.edition_name (un champ libre — nom de tour personnalisé) — les
// deux vecteurs vérifiés manuellement lors de la relecture adverse.
function similarItemHtml(s) {
  const meta = [
    s.edition_name ? `${s.edition_name}${s.edition_year ? ` (${s.edition_year})` : ''}` : null,
    s.total_ascent_m != null ? `D+ ${s.total_ascent_m} m` : null,
    s.max_category ? `côte cat. ${s.max_category}` : null,
    s.max_gradient ? `${EF.dec(s.max_gradient)} % max` : null,
  ].filter(Boolean).join(' · ');
  return `<li class="fauxplat-item"><a href="/stage.html?id=${s.id}">${EF.esc(s.name)}</a>${meta ? ` — ${EF.esc(meta)}` : ''}</li>`;
}

// Récit rédigé par Claude (story 41.4), seulement pour une étape historique
// curée dont le récit a été vérifié contre les faits actuels. Texte seul
// (textContent) : jamais d'innerHTML pour un texte produit par un modèle.
async function loadRecit() {
  // Site statique : le récit est publié à part, data/recit-<id>.json (build-site, #671).
  if (!recitADemander(FULL, window.EF_STATIC)) return;
  try {
    const { narrative } = await EF.api(`/api/stages/${stageId}/recit`);
    if (!narrative || typeof narrative.text !== 'string') return;
    const box = document.getElementById('recit-text');
    box.textContent = '';
    for (const para of narrative.text.split(/\n\s*\n/)) {
      if (!para.trim()) continue;
      const p = document.createElement('p');
      p.textContent = para.trim();
      box.appendChild(p);
    }
    document.getElementById('recit-meta').textContent =
      'Rédigé avec de l\'IA';
    document.getElementById('recit-section').style.display = '';
  } catch {
    // Non essentiel : la fiche reste complète sans le récit.
  }
}

/** Paragraphes d'un texte de modèle, posés en textContent (jamais d'HTML). */
function poserParagraphes(box, texte) {
  box.textContent = '';
  for (const para of String(texte).split(/\n\s*\n/)) {
    if (!para.trim()) continue;
    const p = document.createElement('p');
    p.textContent = para.trim();
    box.appendChild(p);
  }
}

// Récit de mon étape (issue #682) : éditeur local seulement, étape de
// l'utilisateur seulement ; le bouton n'apparaît que si l'éditeur a une clé.
async function loadRecitPerso() {
  if (window.EF_STATIC) return;
  let etat;
  try { etat = await EF.api(`/api/stages/${stageId}/recit-perso`); } catch { return; }
  if (!etat || !etat.eligible) return;
  const section = document.getElementById('recit-perso-section');
  const box = document.getElementById('recit-perso-text');
  const meta = document.getElementById('recit-perso-meta');
  const action = document.getElementById('recit-perso-action');
  const btn = document.getElementById('btn-recit-perso');
  if (etat.recit) {
    poserParagraphes(box, etat.recit.texte);
    meta.textContent = 'Rédigé avec de l\'IA';
  } else if (etat.perime) {
    meta.textContent = 'L’étape a changé depuis le dernier récit : il n’est plus affiché.';
  }
  if (!etat.recit && !etat.perime && !etat.disponible) return;
  section.hidden = false;
  if (!etat.disponible) return;
  action.hidden = false;
  btn.textContent = etat.recit ? 'Rédiger à nouveau' : 'Rédiger le récit';
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    meta.textContent = 'Rédaction en cours…';
    try {
      const r = await EF.api(`/api/stages/${stageId}/recit-perso`, { method: 'POST', timeoutMs: 180000 });
      poserParagraphes(box, r.texte);
      meta.textContent = 'Rédigé avec de l\'IA';
      btn.textContent = 'Rédiger à nouveau';
    } catch (e) {
      meta.textContent = `Récit impossible : ${e.message || e}`;
    } finally {
      btn.disabled = false;
    }
  });
}

// Points de passage proposés (issue #683) : éditeur local seulement, étape
// hors tolérance seulement. La proposition est géocodée et routée par le
// serveur ; rien n'est écrit sans le geste de l'utilisateur (PUT existant).
const CONFIANCE = { sourced: 'sourcé', plausible: 'plausible', uncertain: 'incertain' };
async function loadVias() {
  if (window.EF_STATIC) return;
  let etat;
  try { etat = await EF.api(`/api/stages/${stageId}/vias-proposees`); } catch { return; }
  if (!etat || !etat.eligible || !etat.disponible) return;
  const section = document.getElementById('vias-section');
  const btn = document.getElementById('btn-vias');
  const info = document.getElementById('vias-etat');
  const liste = document.getElementById('vias-liste');
  const ligne = document.getElementById('vias-appliquer-ligne');
  const appliquer = document.getElementById('btn-vias-appliquer');
  section.hidden = false;
  let proposition = null;
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    ligne.hidden = true;
    liste.textContent = '';
    info.textContent = 'Proposition et vérification en cours (géocodage puis routage)…';
    try {
      proposition = await EF.api(`/api/stages/${stageId}/vias-proposees`, { method: 'POST', timeoutMs: 300000 });
      for (const v of proposition.vias) {
        const li = document.createElement('li');
        const conf = CONFIANCE[v.confidence] || v.confidence;
        li.textContent = `${v.label} (${v.kind === 'col' ? 'col' : 'ville'}, ${conf})${v.introuvable ? ' — introuvable au géocodage, ignoré' : ''}${v.rationale ? ` : ${v.rationale}` : ''}`;
        liste.appendChild(li);
      }
      if (proposition.distance_km == null) {
        info.textContent = 'Aucun lieu proposé n’a pu être géocodé : rien à appliquer.';
      } else {
        const remplaces = proposition.faits.vias_actuels;
        const voiture = EF.avisRoutageVoiture(proposition);
        info.textContent = `Distance obtenue par le routage avec ces points : ${EF.dec(proposition.distance_km)} km pour ${EF.dec(proposition.faits.distance_officielle_km)} km officiels (${EF.signe(proposition.ecart_pct)} %), ${proposition.dans_tolerance ? 'dans la tolérance' : 'toujours hors tolérance'}. ${voiture ? `${voiture} ` : ''}À vérifier avant d’appliquer : un lieu plausible n’est pas un lieu sourcé. Appliquer remplace ${remplaces.length ? `les points intermédiaires actuels (${remplaces.join(', ')})` : 'aucun point intermédiaire (il n’y en a pas)'} ; le départ et l’arrivée restent.`;
        ligne.hidden = false;
      }
    } catch (e) {
      info.textContent = `Proposition impossible : ${e.message || e}`;
    } finally {
      btn.disabled = false;
    }
  });
  // Confirmation par double clic (EF.confirmClick), pas de dialogue natif.
  appliquer.addEventListener('click', EF.confirmClick(appliquer, {
    confirmText: 'Remplacer les points intermédiaires et regénérer ? Cliquer à nouveau pour confirmer',
    confirmTitle: 'Remplace les points de passage intermédiaires de l’étape par ces lieux, puis la regénère',
    armedMs: 6000,
    onConfirm: async () => {
    if (!proposition || !FULL) return;
    const vias = proposition.vias.filter((v) => !v.introuvable);
    if (!vias.length) return;
    const garde = (w, source = w.source) => ({
      label: w.label, kind: w.kind, lat: w.lat, lon: w.lon, altitude_hint_m: w.altitude_hint_m,
      bonus_sec: (() => { try { return w.bonus_sec ? JSON.parse(w.bonus_sec) : undefined; } catch { return undefined; } })(),
      source, country_hint: w.country_hint, region_hint: w.region_hint,
    });
    const wps = FULL.waypoints;
    const anciens = wps.map((w) => garde(w));
    // Le départ et l'arrivée ne disent plus « parcours curé » : l'étape n'est
    // plus le parcours curé d'origine (relecture adverse, M2).
    const provenance = (w) => (w.source === 'parcours curé' ? 'parcours curé, vias proposés par Claude' : w.source);
    // Un via reproposé sous le même nom garde ses attributs (relecture
    // adverse, M3).
    const existant = (label) => wps.slice(1, -1).find((w) => String(w.label).trim().toLowerCase() === label.trim().toLowerCase());
    const waypoints = [
      garde(wps[0], provenance(wps[0])),
      ...vias.map((v) => {
        const e = existant(v.label);
        return e ? garde(e) : { label: v.label, kind: v.kind === 'col' ? 'col' : 'via', lat: v.lat, lon: v.lon, source: 'proposé par Claude, vérifié par routage' };
      }),
      garde(wps[wps.length - 1], provenance(wps[wps.length - 1])),
    ];
    appliquer.disabled = true;
    try {
      await EF.api(`/api/stages/${stageId}`, { method: 'PUT', body: { waypoints } });
    } catch (e) {
      info.textContent = `Application impossible, rien n’a été modifié : ${e.message || e}`;
      appliquer.disabled = false;
      return;
    }
    try {
      await EF.api(`/api/stages/${stageId}/generate`, { method: 'POST' });
      info.textContent = 'Points de passage appliqués : regénération en cours, la page va se recharger.';
      setTimeout(() => window.location.reload(), 1500);
    } catch (e) {
      // La regénération n'a pas démarré : les anciens points sont rétablis.
      try {
        await EF.api(`/api/stages/${stageId}`, { method: 'PUT', body: { waypoints: anciens } });
        info.textContent = `Regénération impossible (${e.message || e}) : les anciens points de passage ont été rétablis.`;
      } catch (e2) {
        info.textContent = `Regénération impossible (${e.message || e}) et rétablissement en échec (${e2.message || e2}) : les nouveaux points sont enregistrés, l’étape est à regénérer.`;
      }
      appliquer.disabled = false;
    }
    },
  }));
}

async function loadSimilarStages() {
  if (window.EF_STATIC) return;
  const section = document.getElementById('similar-section');
  const list = document.getElementById('similar-list');
  try {
    const { similar } = await EF.api(`/api/stages/${stageId}/similar`);
    if (!similar.length) return;
    list.innerHTML = similar.map(similarItemHtml).join('');
    section.style.display = 'block';
  } catch {
    // Non essentiel : la fiche reste utilisable sans les suggestions.
  }
}

function renderKmTable() {
  const rows = [...FULL.kmAnalysis].sort((a, b) => {
    const va = a[kmSortKey];
    const vb = b[kmSortKey];
    return kmSortAsc ? va - vb : vb - va;
  });
  const tbody = document.querySelector('#kmtable tbody');
  tbody.innerHTML = rows
    .map(
      (r) =>
        `<tr><td>${r.km}</td><td>${r.ele_end_m}</td><td>${EF.dec(r.avg_gradient.toFixed(1))}</td>` +
        `<td>${EF.dec(r.max_gradient_100m.toFixed(1))}</td><td>${r.ascent_m}</td><td>${r.cum_ascent_m}</td></tr>`
    )
    .join('');
}

/** Ligne du CSV km par km : séparateur « ; » et virgule décimale, la
 * convention d'Excel en français (revue globale du 19/10/2026 : « ; » avec
 * des décimales à point y était lu comme du texte ou des dates). Valeur
 * absente : cellule vide, jamais « null ». */
function csvRow(values) {
  return values.map((v) => (v == null ? '' : String(v).replace('.', ','))).join(';');
}

// Garde typeof : similarItemHtml est une fonction pure, testée directement
// (voir test/similarStages.test.js) sans DOM — même schéma que
// profile.js/compare.js/editor.js.
if (typeof document !== 'undefined') {
document.addEventListener('DOMContentLoaded', async () => {
  window.addEventListener('resize', onResize);
  await EF.initChrome('editeur');
  if (!stageId) { location.href = '/'; return; }
  EF.sortableHeaders(
    '#kmtable th',
    () => ({ k: kmSortKey, asc: kmSortAsc }),
    (prev, k) => (prev.k === k ? { k, asc: !prev.asc } : { k, asc: true }),
    (next) => {
      kmSortKey = next.k;
      kmSortAsc = next.asc;
      renderKmTable();
    }
  );
  document.getElementById('exp-csv').addEventListener('click', () => {
    const head = 'km;alt_fin_m;pente_moy_pct;pente_max_pct;d_plus_km_m;d_plus_cumule_m';
    const lines = FULL.kmAnalysis.map((r) => csvRow([r.km, r.ele_end_m, r.avg_gradient, r.max_gradient_100m, r.ascent_m, r.cum_ascent_m]));
    EF.downloadText(`etape-${stageId}-km-par-km.csv`, [head, ...lines].join('\n'), 'text/csv');
  });
  poll();
});
}


// Fréquence cardiaque (issue #228, phase 5, Epic 30) : trace importée
// seulement — avg/max_hr_bpm restent NULL partout ailleurs, et pour une trace
// dont moins de la moitié des points portent une FC (pipeline/heartRate.js).

/** Courbe FC par distance, SVG autonome. Un trou (échantillon sans FC)
 * coupe la ligne au lieu d'être relié : rien n'est inventé entre deux
 * mesures. Renvoie '' s'il n'y a pas au moins deux valeurs. */
function buildHrChart(samples, W, H) {
  const pts = samples.filter((s) => Number.isFinite(s.hr_bpm));
  if (pts.length < 2) return '';
  const M = { l: 36, r: 10, t: 10, b: 22 };
  const maxD = samples[samples.length - 1].dist_m || 1;
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of pts) { lo = Math.min(lo, s.hr_bpm); hi = Math.max(hi, s.hr_bpm); }
  lo = Math.floor((lo - 5) / 10) * 10;
  hi = Math.ceil((hi + 5) / 10) * 10;
  const x = (d) => M.l + (d / maxD) * (W - M.l - M.r);
  const y = (v) => H - M.b - ((v - lo) / (hi - lo)) * (H - M.t - M.b);
  // Au plus ~900 points tracés, coupure de ligne conservée.
  const step = Math.max(1, Math.ceil(samples.length / 900));
  let d = '';
  let pen = false;
  for (let i = 0; i < samples.length; i += step) {
    const s = samples[i];
    if (!Number.isFinite(s.hr_bpm)) { pen = false; continue; }
    d += `${pen ? 'L' : 'M'}${x(s.dist_m).toFixed(1)},${y(s.hr_bpm).toFixed(1)}`;
    pen = true;
  }
  const km = Math.round(maxD / 100) / 10;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Fréquence cardiaque de ${lo} à ${hi} bpm sur ${EF.dec(km)} km">
    <line x1="${M.l}" y1="${y(lo)}" x2="${W - M.r}" y2="${y(lo)}" stroke="#ddd5c2"/>
    <line x1="${M.l}" y1="${y(hi)}" x2="${W - M.r}" y2="${y(hi)}" stroke="#ddd5c2"/>
    <text x="${M.l - 4}" y="${y(lo) + 3}" text-anchor="end" font-size="10" fill="#6b6b6b">${lo}</text>
    <text x="${M.l - 4}" y="${y(hi) + 3}" text-anchor="end" font-size="10" fill="#6b6b6b">${hi}</text>
    <text x="${M.l}" y="${H - 6}" font-size="10" fill="#6b6b6b">0 km</text>
    <text x="${W - M.r}" y="${H - 6}" text-anchor="end" font-size="10" fill="#6b6b6b">${EF.dec(km)} km</text>
    <path d="${d}" fill="none" stroke="#b01c2f" stroke-width="1.5" stroke-linejoin="round"/>
  </svg>`;
}

// Zones de FC (Epic 30.5, décidé le 18/10/2026) : 5 zones en % d'une FC max
// SAISIE par l'utilisateur (GET/PUT /api/profile), jamais devinée.
const HR_ZONES = [
  { name: 'Z1 récupération', lo: 0.5, hi: 0.6 },
  { name: 'Z2 endurance', lo: 0.6, hi: 0.7 },
  { name: 'Z3 tempo', lo: 0.7, hi: 0.8 },
  { name: 'Z4 seuil', lo: 0.8, hi: 0.9 },
  { name: 'Z5 maximal', lo: 0.9, hi: Infinity },
];
// Au-delà, l'écart entre deux échantillons est un arrêt ou un trou
// d'enregistrement, pas un effort : non attribué à une zone (hypothèse —
// 100 m en 10 min, c'est déjà moins de 1 km/h).
const HR_ZONE_MAX_GAP_S = 600;

/**
 * Temps passé dans chaque zone (s), à partir des échantillons (hr_bpm,
 * elapsed_s). L'intervalle entre deux échantillons va à la zone de la FC du
 * premier. `uncounted` : secondes non attribuées (FC ou temps absents, arrêt
 * long) — affichées, jamais réparties. `below` : sous 50 % de la FC max.
 */
/** Bornes entières en bpm de chaque zone, partagées par le calcul et
 * l'affichage : un bpm entier tombe toujours dans la zone que le tableau
 * annonce (relecture adverse — l'arrondi d'affichage et le rapport exact
 * divergeaient d'un bpm pour certaines FC max, ex. 187). */
function hrZoneBounds(hrMax) {
  return HR_ZONES.map((z) => ({ lo: Math.ceil(z.lo * hrMax), hi: z.hi === Infinity ? Infinity : Math.ceil(z.hi * hrMax) }));
}

function hrZoneTimes(samples, hrMax) {
  const bounds = hrZoneBounds(hrMax);
  const zones = HR_ZONES.map(() => 0);
  let below = 0;
  let uncounted = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    if (!Number.isFinite(a.elapsed_s) || !Number.isFinite(b.elapsed_s)) continue;
    const dt = b.elapsed_s - a.elapsed_s;
    if (!(dt > 0)) continue;
    if (dt > HR_ZONE_MAX_GAP_S || !Number.isFinite(a.hr_bpm)) { uncounted += dt; continue; }
    const z = bounds.findIndex((b) => a.hr_bpm >= b.lo && a.hr_bpm < b.hi);
    if (z === -1) below += dt;
    else zones[z] += dt;
  }
  return { zones, below, uncounted };
}

function buildZonesTable(t, hrMax) {
  const total = t.zones.reduce((a, b) => a + b, 0) + t.below;
  if (!total) return '<p class="meta-line">Aucun intervalle exploitable pour les zones (FC et temps absents).</p>';
  const row = (label, range, s) => {
    const pct = Math.round((s / total) * 100);
    return `<tr><td>${label}</td><td style="white-space:nowrap">${range}</td>` +
      `<td style="white-space:nowrap">${EF.esc(EF.formatDuration(s))}<br><span class="meta-line">${pct} %</span>` +
      `<div style="background:#b01c2f;height:6px;border-radius:var(--radius-xs);width:${pct}%;min-width:${pct ? 2 : 0}px;margin-left:auto" aria-hidden="true"></div></td></tr>`;
  };
  const bounds = hrZoneBounds(hrMax);
  const rows = HR_ZONES.map((z, i) => row(z.name,
    bounds[i].hi === Infinity ? `≥ ${bounds[i].lo}` : `${bounds[i].lo}–${bounds[i].hi - 1}`,
    t.zones[i])).join('');
  return `<div style="overflow-x:auto"><table class="stats"><thead><tr><th>Zone</th><th>FC (bpm)</th><th>Temps</th></tr></thead><tbody>` +
    rows + row('Sous Z1', `< ${bounds[0].lo}`, t.below) + '</tbody></table></div>' +
    (t.uncounted ? `<p class="meta-line">${EF.esc(EF.formatDuration(t.uncounted))} non comptées (FC absente ou arrêt de plus de ${HR_ZONE_MAX_GAP_S / 60} min).</p>` : '');
}

async function renderHrZones(samples) {
  const box = document.getElementById('hr-zones');
  if (!box || window.EF_STATIC || !samples.some((s) => Number.isFinite(s.elapsed_s))) return;
  let hrMax;
  try {
    hrMax = (await EF.api('/api/profile')).hrMaxBpm;
  } catch {
    return; // non essentiel : la courbe reste affichée
  }
  // Bande « FC » du profil : redessinée quand la FC max est connue ou change.
  if (hrMax !== profileHrMax && FULL) {
    profileHrMax = hrMax;
    drawProfile(toPayload(FULL));
  }
  const form = `<form class="row" id="hrmax-form" style="margin-top:var(--space-2)">
      <label class="field">FC max de référence (bpm)<input id="hrmax-input" type="number" min="100" max="240" step="1" required></label>
      <button type="submit">${hrMax ? 'Modifier' : 'Afficher les zones'}</button><span class="meta-line" id="hrmax-msg" aria-live="polite"></span></form>`;
  box.innerHTML = (hrMax ? `<h3>Temps par zone (FC max ${hrMax} bpm)</h3>` + buildZonesTable(hrZoneTimes(samples, hrMax), hrMax)
    : '<p class="meta-line">Saisissez votre FC max pour voir le temps passé dans chaque zone.</p>') + form;
  const input = document.getElementById('hrmax-input');
  if (hrMax) input.value = hrMax;
  document.getElementById('hrmax-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('hrmax-msg');
    msg.textContent = '';
    try {
      await EF.api('/api/profile', { method: 'PUT', body: { hrMaxBpm: Number(input.value) } });
      await renderHrZones(samples);
    } catch (err) {
      msg.textContent = ` Erreur : ${err.message}`;
    }
  });
}

function renderHeartRate(st, samples) {
  const section = document.getElementById('hr-section');
  if (!section || st.avg_hr_bpm == null) return;
  const box = document.getElementById('hr-box');
  // Section affichée AVANT de mesurer : masquée, clientWidth vaut 0 et la
  // courbe serait dessinée à 700 px puis réduite (texte illisible sur mobile).
  section.style.display = '';
  const W = Math.max(280, Math.min(1100, box.clientWidth || 700));
  box.innerHTML = buildHrChart(samples || [], W, 140);
  document.getElementById('hr-note').textContent =
    `moyenne ${Math.round(st.avg_hr_bpm)} bpm · max ${Math.round(st.max_hr_bpm)} bpm — ` +
    'valeur du point enregistré le plus proche, sans interpolation ; trous laissés vides.';
  const stats = document.getElementById('ride-stats');
  stats.querySelectorAll('.hr-stat').forEach((el) => el.remove()); // idempotent si la fiche est re-rendue
  stats.insertAdjacentHTML('beforeend',
    `<div class="stat hr-stat"><div class="v">${Math.round(st.avg_hr_bpm)} bpm</div><div class="l">FC moyenne</div></div>` +
    `<div class="stat hr-stat"><div class="v">${Math.round(st.max_hr_bpm)} bpm</div><div class="l">FC maximale</div></div>`);
  document.getElementById('ride-stats-section').style.display = '';
  renderHrZones(samples || []);
}

if (typeof module !== 'undefined' && module.exports) module.exports = { motsSource, toPayload, pointsAffiches, carteTrace, texteHorsLigne, confianceHtml, traceDeFiche, noteTraceHtml, detailControle, recitADemander, extremitesHtml, correctionsHtml, vainqueurHtml, surfaceSegments, hrSegments, csvRow, similarItemHtml, poll, climbNameSourceLabel, buildHrChart, hrZoneTimes, hrZoneBounds, buildZonesTable, HR_ZONES };

// Communes traversées (Epic 12, option B) : calculées à la demande — environ
// une requête geo.api.gouv.fr par kilomètre, donc jamais à la génération.
// Démo statique : pas de serveur, section masquée.
function renderCommunes(data) {
  const section = document.getElementById('communes-section');
  if (!section) return;
  section.style.display = window.EF_STATIC || !FULL?.track ? 'none' : 'block';
  const list = document.getElementById('communes-list');
  const detail = document.getElementById('communes-detail');
  list.textContent = '';
  detail.textContent = '';
  if (!data) return;
  for (const c of data.communes) {
    const li = document.createElement('li');
    li.textContent = `km ${String(c.km).replace('.', ',')} — ${c.nom}${c.departement ? ` (${c.departement})` : ''}`;
    list.appendChild(li);
  }
  detail.textContent = `${data.communes.length} commune(s) sur ${data.points} points (pas de ${EF.dec(data.stepM / 1000)} km)` +
    (data.pointsHorsFrance ? ` · ${data.pointsHorsFrance} point(s) hors de France, non renseignés` : '') +
    (data.pointsSansCommune ? ` · ${data.pointsSansCommune} point(s) sans commune française (pays voisin ou mer)` : '') + '.';
}

if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', () => {
  const btn = document.getElementById('btn-communes');
  if (!btn) return;
  btn.addEventListener('click', async () => {
    const msg = document.getElementById('communes-msg');
    btn.disabled = true;
    msg.textContent = ' calcul en cours (environ 1 s par kilomètre de tracé)…';
    try {
      const data = await EF.api(`/api/stages/${FULL.stage.id}/communes`, { method: 'POST', timeoutMs: 600000 });
      msg.textContent = '';
      renderCommunes(data);
    } catch (err) {
      msg.textContent = ` Erreur : ${err.message}`;
    } finally {
      btn.disabled = false;
    }
  });
});
