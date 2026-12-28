'use strict';
// Carnet de route d'une étape, partie 1 sans LLM (story 41.11t, issue #685) :
// tronçons du départ à l'arrivée, coupés au sommet de chaque côte détectée,
// avec distance, dénivelé et villes traversées, calculés sur la fiche de
// l'étape (échantillons, points de passage, côtes du pipeline). Rien n'est
// dit de l'état actuel des routes ni des commerces.

const EFCarnet = (() => {
  /** Distance au sol entre deux points (km), formule de haversine. */
  function distKm(a, b) {
    const R = Math.PI / 180;
    const s = Math.sin((b.lat - a.lat) * R / 2) ** 2
      + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lon - a.lon) * R / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(s));
  }

  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  // Altitude d'un échantillon : lissée, sinon brute, sinon absente (null,
  // jamais 0 : CLAUDE.md règle 10).
  const ele = (s) => num(s.ele_smooth_m) ?? num(s.ele_raw_m);

  /** Écart maximal (km) entre un point de passage et le tracé pour qu'il
   * compte comme traversé. */
  const ECART_MAX_KM = 2;
  /** Saut entre deux échantillons (m) au-delà duquel le tracé est coupé (zone
   * de confidentialité retirée de l'export) : la paire n'est pas comptée. */
  const SAUT_M = 1000;
  /** Une côte dont le sommet est à moins de ce seuil (km) de la fin du tracé
   * est la montée finale de l'arrivée, pas une borne de plus. */
  const SOMMET_ARRIVEE_KM = 0.1;

  /** Points de passage projetés sur le tracé, dans l'ordre : chacun prend le
   * premier passage du tracé après le précédent (minimum local à moins de
   * ECART_MAX_KM, la recherche s'arrête quand le tracé s'éloigne de nouveau),
   * pas le point le plus proche de tout le reste de l'étape ; un point qui
   * n'approche jamais le tracé à ECART_MAX_KM est écarté. */
  function projeter(waypoints, samples) {
    const out = [];
    let curseur = 0;
    for (const w of Array.isArray(waypoints) ? waypoints : []) {
      if (!w || num(w.lat) == null || num(w.lon) == null) continue;
      let best = -1;
      let bestD = Infinity;
      for (let i = curseur; i < samples.length; i++) {
        const d = distKm(w, samples[i]);
        if (d < bestD) { bestD = d; best = i; }
        else if (bestD <= ECART_MAX_KM && d > bestD + ECART_MAX_KM) break;
      }
      if (best < 0 || bestD > ECART_MAX_KM) continue;
      curseur = best;
      out.push({ label: String(w.label ?? ''), kind: w.kind, km: samples[best].dist_m / 1000 });
    }
    return out;
  }

  /** Dénivelés positif et négatif (m) entre deux distances (m). Chaque paire
   * d'échantillons compte dans un seul tronçon, celui de son milieu (`dernier`
   * : le tronçon garde aussi la paire qui finit pile sur sa borne). Une paire
   * dont une altitude manque, ou séparée par un saut (zone retirée), n'est
   * pas comptée ; si aucune paire n'a d'altitude, les deux valent null. */
  function denivele(samples, deM, aM, dernier = true) {
    let plus = 0;
    let moins = 0;
    let vu = false;
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1];
      const b = samples[i];
      const mid = (a.dist_m + b.dist_m) / 2;
      if (mid < deM || mid > aM || (!dernier && mid === aM)) continue;
      if (b.dist_m - a.dist_m > SAUT_M) continue;
      const ea = ele(a);
      const eb = ele(b);
      if (ea == null || eb == null) continue;
      vu = true;
      if (eb > ea) plus += eb - ea; else moins += ea - eb;
    }
    return vu ? { plus: Math.round(plus), moins: Math.round(moins) } : { plus: null, moins: null };
  }

  /** La côte recouvre-t-elle un segment approximé (interpolé en ligne droite
   * pied → sommet) ? Même règle que EFProfile.climbApproxOverlap : sa pente
   * maximale n'est alors pas fiable. */
  function surApproxime(c, approx) {
    return (Array.isArray(approx) ? approx : []).some((seg) => seg && c.start_km * 1000 <= seg.toM && c.end_km * 1000 >= seg.fromM);
  }

  function coteDe(c, approx) {
    const douteuse = surApproxime(c, approx);
    return {
      nom: String(c.name || ''),
      categorie: c.category != null ? String(c.category) : null,
      longueur_km: num(c.length_km),
      pente_moy: num(c.avg_gradient),
      pente_max: douteuse ? null : num(c.max_gradient),
      segment_approxime: douteuse,
    };
  }

  /** Tronçons de l'étape, ou [] si la fiche n'a pas d'échantillons utilisables. */
  function troncons(fiche) {
    const samples = (fiche && Array.isArray(fiche.samples) ? fiche.samples : [])
      .filter((s) => s && num(s.dist_m) != null && num(s.lat) != null && num(s.lon) != null);
    if (samples.length < 2) return [];
    const debutKm = samples[0].dist_m / 1000;
    const finKm = samples[samples.length - 1].dist_m / 1000;
    const approx = fiche.track && fiche.track.approx_segments;
    const points = projeter(fiche.waypoints, samples);
    const depart = points.find((p) => p.kind === 'start');
    const arrivee = [...points].reverse().find((p) => p.kind === 'finish');
    // Bornes : le sommet de chaque côte détectée, dans l'ordre, strictement
    // à l'intérieur du tracé ; une côte qui finit à l'arrivée en est la
    // montée finale.
    const cotes = (Array.isArray(fiche.climbs) ? fiche.climbs : [])
      .filter((c) => c && num(c.end_km) != null && num(c.start_km) != null && c.end_km > debutKm && c.end_km <= finKm + SOMMET_ARRIVEE_KM)
      .sort((a, b) => a.end_km - b.end_km);
    const bornes = [{ km: debutKm, label: (depart && depart.label) || 'Départ', cote: null }];
    let coteArrivee = null;
    for (const c of cotes) {
      if (finKm - c.end_km < SOMMET_ARRIVEE_KM) { coteArrivee = c; continue; }
      if (c.end_km > bornes[bornes.length - 1].km) bornes.push({ km: c.end_km, label: String(c.name || 'Sommet sans nom'), cote: c });
    }
    bornes.push({ km: finKm, label: (arrivee && arrivee.label) || 'Arrivée', cote: coteArrivee });
    const villes = points.filter((p) => p.label && !['start', 'finish', 'col', 'peak'].includes(p.kind));
    const out = [];
    for (let i = 1; i < bornes.length; i++) {
      const de = bornes[i - 1];
      const a = bornes[i];
      const dernier = i === bornes.length - 1;
      const d = denivele(samples, de.km * 1000, a.km * 1000, dernier);
      // Une ville projetée pile sur une borne appartient au tronçon qui en part.
      const ici = villes.filter((p) => p.km >= de.km && (p.km < a.km || dernier)).map((p) => p.label);
      out.push({
        de: de.label,
        a: a.label,
        km_debut: Math.round(de.km * 10) / 10,
        km_fin: Math.round(a.km * 10) / 10,
        distance_km: Math.round((a.km - de.km) * 10) / 10,
        dplus_m: d.plus,
        dmoins_m: d.moins,
        cote: a.cote ? coteDe(a.cote, approx) : null,
        villes: [...new Set(ici)],
      });
    }
    return out;
  }

  /** Dénivelés d'une série [{ km, alt }] répartis entre des tronçons finissant
   * aux km `fins` : même seuil de 10 m contre le bruit du modèle de terrain
   * que le total affiché sur la page (pipeline/traces.js, denivelePositif),
   * compté en continu pour que la somme des tronçons le redonne. Une altitude
   * absente n'est jamais comptée 0 : la série repart après, et le tronçon est
   * dit partiel. */
  function denivelesSerie(serie, fins, seuilM = 10) {
    const out = fins.map(() => ({ plus: 0, moins: 0, vu: false, partiel: false }));
    let ref = null;
    let i = 0;
    for (const p of serie) {
      while (i < fins.length - 1 && p.km > fins[i]) i++;
      const alt = num(p.alt);
      if (alt == null) { ref = null; out[i].partiel = true; continue; }
      if (ref == null) { ref = alt; continue; }
      out[i].vu = true;
      const d = alt - ref;
      if (d >= seuilM) { out[i].plus += d; ref = alt; } else if (d <= -seuilM) { out[i].moins -= d; ref = alt; }
    }
    return out;
  }

  /** Tronçons d'une étape transcrite (41.11t-bis), à partir de son tracé
   * (`lieux` : rangs des points placés du profil, `lieux_km` : leur km sur
   * le tracé) et de la série d'altitudes du tracé [{ km, alt }] : coupés à
   * chaque col ou côte placé. `mentions` dit ce que le tronçon ne couvre pas.
   * `outils` : EFTrace. */
  function tronconsTrace(t, serie, points, outils) {
    if (!t || !Array.isArray(t.lieux) || !Array.isArray(t.lieux_km) || t.lieux.length < 2) return [];
    const liste = Array.isArray(points) ? points : [];
    const lieu = (k) => liste[t.lieux[k]] || {};
    const fin = t.lieux.length - 1;
    const sommet = (p) => p.kind === 'col' || p.kind === 'côte';
    const bornes = [0];
    for (let k = 1; k < fin; k++) if (sommet(lieu(k))) bornes.push(k);
    bornes.push(fin);
    const dens = denivelesSerie(Array.isArray(serie) ? serie : [], bornes.slice(1).map((k) => t.lieux_km[k]));
    const out = [];
    for (let i = 1; i < bornes.length; i++) {
      const de = bornes[i - 1];
      const a = bornes[i];
      const d = dens[i - 1];
      const villes = [];
      const enjambes = [];
      let kmIncertains = 0;
      let surs = 0;
      for (let k = de + 1; k <= a; k++) {
        if (outils.incertain(t, k, liste)) kmIncertains += t.lieux_km[k] - t.lieux_km[k - 1];
        else surs++;
        enjambes.push(...outils.enjambes(t, k, liste).filter(sommet).map((p) => p.label));
        // Les bornes sont déjà nommées dans la colonne « Tronçon ».
        if (k < a && !sommet(lieu(k)) && lieu(k).label) villes.push(String(lieu(k).label));
      }
      const mentions = [];
      if (i === 1 && t.lieux[0] > 0) mentions.push('le départ, non placé, manque');
      if (i === bornes.length - 1) {
        if (t.circuit) {
          const km = num(lieu(fin).km);
          mentions.push(`s'arrête ${km == null ? '' : `au km ${String(km).replace('.', ',')} du profil, `}avant le circuit final, non tracé`);
        }
        else if (t.lieux[fin] < liste.length - 1) mentions.push('l\'arrivée, non placée, manque');
      }
      if (enjambes.length) mentions.push(`non placé${enjambes.length > 1 ? 's' : ''} : ${enjambes.join(', ')}`);
      // Pas tout le tronçon : dire sur combien (#1070).
      if (surs < a - de) {
        const sur = surs ? ` sur ${String(Math.max(0.1, Math.round(kmIncertains * 10) / 10)).replace('.', ',')} km` : '';
        mentions.push(`tracé incertain${sur}`);
      }
      const l = lieu(a);
      // Un sommet que la route calculée n'atteint pas (#1032) : plus haut
      // point du relief à 2 km du lieu, 150 m au moins sous l'imprimé. Il
      // n'est alors pas une montée de ce tracé.
      let nonAtteint = false;
      if (sommet(l) && !l.altitude_doubtful && num(l.altitude_m) != null) {
        // Un trou dans le relief autour : on ne sait pas, on ne dit rien.
        const autour = (Array.isArray(serie) ? serie : [])
          .filter((p) => Math.abs(p.km - t.lieux_km[a]) <= 2).map((p) => num(p.alt));
        const haut = autour.length && autour.every((v) => v != null) ? Math.max(...autour) : null;
        if (haut != null && num(l.altitude_m) - haut >= 150) {
          nonAtteint = true;
          mentions.push(`sommet imprimé à ${num(l.altitude_m)} m, non atteint : le tracé, lui, y monte à ${Math.round(haut)} m`);
        }
      }
      out.push({
        de: String(lieu(de).label || 'Départ'),
        a: String(l.label || 'Arrivée'),
        km_debut: Math.round(t.lieux_km[de] * 10) / 10,
        km_fin: Math.round(t.lieux_km[a] * 10) / 10,
        distance_km: Math.round((t.lieux_km[a] - t.lieux_km[de]) * 10) / 10,
        dplus_m: d.vu ? Math.round(d.plus) : null,
        dmoins_m: d.vu ? Math.round(d.moins) : null,
        partiel: d.partiel,
        cote: sommet(l) && !nonAtteint ? { nom: String(l.label), altitude_m: l.altitude_doubtful ? null : num(l.altitude_m) } : null,
        villes: [...new Set(villes)],
        mentions,
      });
    }
    return out;
  }

  // Une étape historique reconstituée (distance officielle connue, tracé
  // routé et non trace importée) n'a pas le même avertissement qu'une trace
  // enregistrée ou une étape dessinée dans l'éditeur (story 41.11s).
  const AVERTISSEMENT = 'Itinéraire reconstitué à partir des villes traversées : les routes de l\'époque ont pu changer, '
    + 'et rien ici ne renseigne sur l\'état actuel des routes, la circulation ni les commerces. '
    + 'Vérifiez votre itinéraire avant de rouler.';
  const AVERTISSEMENT_TRACE = 'Tronçons calculés sur le tracé de cette étape ; rien ici ne renseigne sur l\'état actuel des routes, '
    + 'la circulation ni les commerces. Vérifiez votre itinéraire avant de rouler.';

  /** Le carnet est-il celui d'une étape historique reconstituée ? */
  function estReconstitution(fiche) {
    const st = (fiche && fiche.stage) || {};
    const trace = fiche && fiche.track && fiche.track.router === 'trace';
    return !trace && num(st.official_distance_km) != null;
  }

  /** Rend le carnet dans `box` (élément DOM), en textContent seulement. */
  function render(box, liste, fmt = (v) => String(v), { reconstitution = true, titreKm = 'Km' } = {}) {
    box.textContent = '';
    const doc = box.ownerDocument;
    const avert = doc.createElement('p');
    avert.className = 'meta-line';
    avert.textContent = reconstitution ? AVERTISSEMENT : AVERTISSEMENT_TRACE;
    box.appendChild(avert);
    const table = doc.createElement('table');
    table.className = 'stats aligne carnet';
    const head = doc.createElement('tr');
    const entetes = ['Tronçon', titreKm, 'Distance', 'D+ / D−', 'Montée finale', 'Villes traversées'];
    for (const h of entetes) {
      const th = doc.createElement('th');
      th.scope = 'col';
      th.textContent = h;
      head.appendChild(th);
    }
    const thead = doc.createElement('thead');
    thead.appendChild(head);
    table.appendChild(thead);
    const tbody = doc.createElement('tbody');
    for (const t of liste) {
      const tr = doc.createElement('tr');
      const c = t.cote;
      const cellules = [
        `${t.de} → ${t.a}${t.mentions && t.mentions.length ? ` (${t.mentions.join(' ; ')})` : ''}`,
        `${fmt(t.km_debut)} → ${fmt(t.km_fin)}`,
        `${fmt(t.distance_km)} km`,
        t.dplus_m == null ? 'altitude inconnue'
          : `${t.partiel ? 'au moins ' : ''}+${t.dplus_m} m / −${t.dmoins_m} m`,
        c
          ? [c.nom, c.categorie ? `cat. ${c.categorie}` : null,
            c.altitude_m != null ? `${c.altitude_m} m imprimés` : null,
            c.longueur_km != null ? `${fmt(c.longueur_km)} km` : null,
            c.pente_moy != null ? `${fmt(c.pente_moy)} % de moyenne` : null,
            c.pente_max != null ? `${fmt(c.pente_max)} % au plus` : null,
            c.segment_approxime ? 'segment approximé, pente maximale non fiable' : null].filter(Boolean).join(' · ')
          : '—',
        t.villes.length ? t.villes.join(', ') : '—',
      ];
      for (const [i, v] of cellules.entries()) {
        const td = doc.createElement('td');
        td.textContent = v;
        // Sur téléphone, chaque valeur porte son intitulé (style.css).
        if (td.setAttribute) td.setAttribute('data-label', entetes[i]);
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    const wrap = doc.createElement('div');
    wrap.className = 'card scrollx';
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', 'Carnet de route (tableau défilant)');
    wrap.appendChild(table);
    box.appendChild(wrap);
  }

  return { troncons, tronconsTrace, render, projeter, denivele, estReconstitution, AVERTISSEMENT, AVERTISSEMENT_TRACE, ECART_MAX_KM };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = EFCarnet;
