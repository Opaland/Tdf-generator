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

  /** Points de passage projetés sur le tracé, dans l'ordre : chacun prend
   * l'échantillon le plus proche situé après le précédent ; un point à plus
   * de ECART_MAX_KM du tracé est écarté. */
  function projeter(waypoints, samples) {
    const out = [];
    let curseur = 0;
    for (const w of waypoints || []) {
      if (num(w.lat) == null || num(w.lon) == null) continue;
      let best = -1;
      let bestD = Infinity;
      for (let i = curseur; i < samples.length; i++) {
        const d = distKm(w, samples[i]);
        if (d < bestD) { bestD = d; best = i; }
      }
      if (best < 0 || bestD > ECART_MAX_KM) continue;
      curseur = best;
      out.push({ label: String(w.label ?? ''), kind: w.kind, km: samples[best].dist_m / 1000 });
    }
    return out;
  }

  /** Dénivelés positif et négatif (m) entre deux distances (m). Une paire
   * d'échantillons dont l'une des altitudes manque n'est pas comptée ; si
   * aucune paire n'a d'altitude, les deux valent null. */
  function denivele(samples, deM, aM) {
    let plus = 0;
    let moins = 0;
    let vu = false;
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1];
      const b = samples[i];
      if (b.dist_m <= deM || a.dist_m >= aM) continue;
      const ea = ele(a);
      const eb = ele(b);
      if (ea == null || eb == null) continue;
      vu = true;
      if (eb > ea) plus += eb - ea; else moins += ea - eb;
    }
    return vu ? { plus: Math.round(plus), moins: Math.round(moins) } : { plus: null, moins: null };
  }

  /** Tronçons de l'étape, ou [] si la fiche n'a pas d'échantillons utilisables. */
  function troncons(fiche) {
    const samples = (fiche && Array.isArray(fiche.samples) ? fiche.samples : [])
      .filter((s) => num(s.dist_m) != null && num(s.lat) != null && num(s.lon) != null);
    if (samples.length < 2) return [];
    const finKm = samples[samples.length - 1].dist_m / 1000;
    const points = projeter(fiche.waypoints, samples);
    const depart = points.find((p) => p.kind === 'start');
    const arrivee = [...points].reverse().find((p) => p.kind === 'finish');
    const nomDepart = (depart && depart.label) || 'Départ';
    const nomArrivee = (arrivee && arrivee.label) || 'Arrivée';
    // Bornes : le sommet de chaque côte détectée, dans l'ordre, strictement
    // à l'intérieur de l'étape.
    const cotes = (Array.isArray(fiche.climbs) ? fiche.climbs : [])
      .filter((c) => num(c.end_km) != null && c.end_km > 0 && c.end_km < finKm)
      .sort((a, b) => a.end_km - b.end_km);
    const bornes = [{ km: 0, label: nomDepart, cote: null }];
    for (const c of cotes) {
      if (c.end_km > bornes[bornes.length - 1].km) bornes.push({ km: c.end_km, label: String(c.name || 'Sommet sans nom'), cote: c });
    }
    bornes.push({ km: finKm, label: nomArrivee, cote: null });
    const out = [];
    for (let i = 1; i < bornes.length; i++) {
      const de = bornes[i - 1];
      const a = bornes[i];
      const d = denivele(samples, de.km * 1000, a.km * 1000);
      const villes = points
        .filter((p) => p.kind !== 'start' && p.kind !== 'finish' && p.kind !== 'col' && p.kind !== 'peak')
        .filter((p) => p.km > de.km && p.km < a.km && p.label)
        .map((p) => p.label);
      const c = a.cote;
      out.push({
        de: de.label,
        a: a.label,
        km_debut: Math.round(de.km * 10) / 10,
        km_fin: Math.round(a.km * 10) / 10,
        distance_km: Math.round((a.km - de.km) * 10) / 10,
        dplus_m: d.plus,
        dmoins_m: d.moins,
        cote: c
          ? {
            nom: String(c.name || ''),
            categorie: c.category != null ? String(c.category) : null,
            longueur_km: num(c.length_km),
            pente_moy: num(c.avg_gradient),
            pente_max: num(c.max_gradient),
          }
          : null,
        villes: [...new Set(villes)],
      });
    }
    return out;
  }

  const AVERTISSEMENT = 'Itinéraire reconstitué à partir des villes traversées : les routes de l\'époque ont pu changer, '
    + 'et rien ici ne renseigne sur l\'état actuel des routes, la circulation ni les commerces. '
    + 'Vérifiez votre itinéraire avant de rouler.';

  /** Rend le carnet dans `box` (élément DOM), en textContent seulement. */
  function render(box, liste, fmt = (v) => String(v)) {
    box.textContent = '';
    const doc = box.ownerDocument;
    const avert = doc.createElement('p');
    avert.className = 'meta-line';
    avert.textContent = AVERTISSEMENT;
    box.appendChild(avert);
    const table = doc.createElement('table');
    table.className = 'stats aligne carnet';
    const head = doc.createElement('tr');
    for (const h of ['Tronçon', 'Km', 'Distance', 'D+ / D−', 'Montée finale', 'Villes traversées']) {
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
      const cellules = [
        `${t.de} → ${t.a}`,
        `${fmt(t.km_debut)} → ${fmt(t.km_fin)}`,
        `${fmt(t.distance_km)} km`,
        t.dplus_m == null ? 'altitude inconnue' : `+${t.dplus_m} m / −${t.dmoins_m} m`,
        t.cote
          ? [t.cote.nom, t.cote.categorie ? `cat. ${t.cote.categorie}` : null,
            t.cote.longueur_km != null ? `${fmt(t.cote.longueur_km)} km` : null,
            t.cote.pente_moy != null ? `${fmt(t.cote.pente_moy)} % de moyenne` : null,
            t.cote.pente_max != null ? `${fmt(t.cote.pente_max)} % au plus` : null].filter(Boolean).join(' · ')
          : '—',
        t.villes.length ? t.villes.join(', ') : '—',
      ];
      for (const v of cellules) {
        const td = doc.createElement('td');
        td.textContent = v;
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

  return { troncons, render, projeter, denivele, AVERTISSEMENT, ECART_MAX_KM };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = EFCarnet;
