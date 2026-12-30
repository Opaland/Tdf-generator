'use strict';
// Tous les tracés (story 55.1, issue #1169) : GET /api/vue-ensemble en local,
// data/vue-ensemble.json sur le site statique (pipeline/vueEnsemble.js). Une
// ligne par étape tracée, colorée par époque, sans transfert ; la frise dit la
// couverture de chaque année, et mène aux éditions au clavier.

const EFEnsemble = {
  /** Couleurs : --epoque-N de style.css. */
  EPOQUES: [
    { id: 1, jusqua: 1939, label: '1903-1939' },
    { id: 2, jusqua: 1969, label: '1947-1969' },
    { id: 3, jusqua: 1989, label: '1970-1989' },
    { id: 4, jusqua: 2009, label: '1990-2009' },
    { id: 5, jusqua: Infinity, label: 'depuis 2010' },
  ],
  epoque: (annee) => EFEnsemble.EPOQUES.find((e) => annee <= e.jusqua),
  pluriel: (n, s, p) => `${Number(n).toLocaleString('fr-FR')} ${n > 1 ? p : s}`,
  lien: (annee, cle) => `/edition.html?annee=${Number(annee)}${cle ? `&etape=${encodeURIComponent(cle)}` : ''}`,

  /** Entiers écrits en écarts successifs (pipeline/traces.js, encoderEntiers). */
  entiers(s) {
    const out = [];
    let prec = 0;
    for (let i = 0; i < s.length;) {
      let res = 0;
      let dec = 0;
      let b;
      do {
        b = s.charCodeAt(i++) - 63;
        res |= (b & 0x1f) << dec;
        dec += 5;
      } while (b >= 0x20);
      prec += res & 1 ? ~(res >> 1) : res >> 1;
      out.push(prec);
    }
    return out;
  },

  /** → [[lat, lon]] */
  decoder(lat, lon, precision = 1000) {
    const x = EFEnsemble.entiers(lon);
    return EFEnsemble.entiers(lat).map((y, i) => [y / precision, x[i] / precision]);
  },

  /** Une ligne dessinée, avec sa boîte pour écarter vite au clic. */
  trait(annee, cle, points) {
    const boite = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [lat, lon] of points) {
      boite[0] = Math.min(boite[0], lat);
      boite[1] = Math.min(boite[1], lon);
      boite[2] = Math.max(boite[2], lat);
      boite[3] = Math.max(boite[3], lon);
    }
    return { annee, cle, points, boite };
  },

  /** Éditions à moins de `rayon` pixels du point `p`, la plus proche étape de
   * chacune, les plus récentes d'abord. `ou` : le même point en degrés. */
  sous(traits, p, rayon, projeter, ou) {
    // Marge en degrés : le rayon, mesuré sur un degré autour du point.
    const o = projeter(ou.lat, ou.lng);
    const margeLat = rayon / (Math.abs(projeter(ou.lat + 1, ou.lng).y - o.y) || 1);
    const margeLon = rayon / (Math.abs(projeter(ou.lat, ou.lng + 1).x - o.x) || 1);
    const par = new Map();
    for (const t of traits) {
      const [s, w, n, e] = t.boite;
      if (ou.lat < s - margeLat || ou.lat > n + margeLat || ou.lng < w - margeLon || ou.lng > e + margeLon) continue;
      let dmin = Infinity;
      let a = projeter(...t.points[0]);
      for (let i = 1; i < t.points.length; i++) {
        const b = projeter(...t.points[i]);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const l2 = dx * dx + dy * dy;
        const u = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
        dmin = Math.min(dmin, Math.hypot(a.x + u * dx - p.x, a.y + u * dy - p.y));
        a = b;
      }
      const vu = par.get(t.annee);
      if (dmin <= rayon && (!vu || dmin < vu.d)) par.set(t.annee, { annee: t.annee, cle: t.cle, d: dmin });
    }
    return [...par.values()].sort((a, b) => b.annee - a.annee);
  },

  choixHtml(sous) {
    return `<p><b>${sous.length} éditions passent ici</b> (étape la plus proche)</p><ul class="ens-choix">${sous
      .map((s) => `<li><a href="${EFEnsemble.lien(s.annee, s.cle)}" aria-label="Tour ${s.annee}">${s.annee}</a></li>`).join('')}</ul>`;
  },

  /** Ce que la frise dit d'une année, en toutes lettres. */
  texteAnnee(a) {
    if (a.sans_tour) return `${a.annee} : pas de Tour`;
    if (!a.tracees) return `${a.annee} : sans tracé`;
    return `${a.annee} : ${EFEnsemble.pluriel(a.tracees, 'étape tracée', 'étapes tracées')} sur ${a.total}`;
  },

  friseHtml(annees) {
    return annees.map((a) => {
      const etat = a.sans_tour ? 'sans-tour' : !a.tracees ? 'sans' : a.tracees < a.total ? 'partiel' : 'complet';
      const court = a.sans_tour ? 'pas de Tour' : !a.tracees ? 'sans tracé' : `${a.tracees}/${a.total}`;
      const vu = `<span aria-hidden="true"><b>${a.annee}</b><span>${court}</span></span><span class="sr-only">${EFEnsemble.texteAnnee(a)}</span>`;
      return `<li class="ens-${etat}">${a.tracees ? `<a href="${EFEnsemble.lien(a.annee)}">${vu}</a>` : vu}</li>`;
    }).join('');
  },

  resume(annees) {
    const disputees = annees.filter((a) => !a.sans_tour);
    const avec = disputees.filter((a) => a.tracees);
    const somme = (k) => avec.reduce((n, a) => n + a[k], 0).toLocaleString('fr-FR');
    const sans = disputees.length - avec.length;
    return `${avec.length} éditions sur ${disputees.length} ont au moins une étape tracée ; ${somme('tracees')} de leurs ${somme('total')} étapes le sont.`
      + (sans ? ` ${EFEnsemble.pluriel(sans, 'édition est', 'éditions sont')} sans tracé.` : '');
  },

  /** Étapes absentes des éditions tracées en partie. */
  manquantesHtml(annees) {
    return annees.filter((a) => a.tracees && a.tracees < a.total).map((a) => {
      const absentes = (a.non_transcrites || []).map((n) => String(n).replace(/[^\w() ]/g, ''));
      const hors = a.total - a.tracees - a.manquantes.length;
      const quoi = [
        a.manquantes.length ? `sans tracé : ${a.manquantes.map((k) => `<a href="${EFEnsemble.lien(a.annee, k)}">${k === '0' ? 'prologue' : String(k).replace(/[^\w-]/g, '')}</a>`).join(', ')}` : '',
        absentes.length ? `non transcrites : ${absentes.join(', ')}` : '',
        !absentes.length && hors > 0 ? `${hors} sans transcription` : '',
      ].filter(Boolean).join(' ; ');
      return `<li><b>${a.annee}</b> — ${quoi}</li>`;
    }).join('');
  },
};

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', async () => {
    await EF.initChrome('ensemble');
    const intro = document.getElementById('ens-resume');
    let v;
    try {
      v = await EF.api('/api/vue-ensemble');
    } catch (e) {
      intro.textContent = `Tracés indisponibles : ${e.message}`;
      return;
    }
    intro.textContent = EFEnsemble.resume(v.annees);
    document.getElementById('ens-frise').innerHTML = EFEnsemble.friseHtml(v.annees);
    document.getElementById('ens-manquantes').innerHTML = EFEnsemble.manquantesHtml(v.annees);

    // Zoom borné : au-delà, la simplification des tracés se verrait.
    const map = L.map('ens-carte', { preferCanvas: true, maxZoom: 9, minZoom: 3, zoomSnap: 0.25 });
    // Cadrée sur la métropole : avec les départs à l'étranger, la France serait
    // illisible sur un téléphone ; dézoomer les montre.
    map.fitBounds([[42.3, -4.8], [51.1, 8.2]]);
    EF.osmLayer().addTo(map);
    const style = getComputedStyle(document.documentElement);
    const couches = new Map(EFEnsemble.EPOQUES.map((e) => [e.id, { epoque: e, groupe: L.layerGroup(), traits: [] }]));
    // Les années dans l'ordre : les plus récentes dessinées par-dessus.
    for (const a of v.annees) {
      const c = couches.get(EFEnsemble.epoque(a.annee).id);
      const color = style.getPropertyValue(`--epoque-${c.epoque.id}`).trim();
      for (const [cle, lat, lon] of a.etapes) {
        const points = EFEnsemble.decoder(lat, lon, v.precision);
        c.traits.push(EFEnsemble.trait(a.annee, cle, points));
        L.polyline(points, { color, weight: 1.5, opacity: 0.65, interactive: false, smoothFactor: 1 }).addTo(c.groupe);
      }
    }
    const presentes = [...couches.values()].filter((c) => c.traits.length);

    const filtres = document.getElementById('ens-epoques');
    filtres.innerHTML = '<legend>Époques montrées</legend>' + presentes.map((c) =>
      `<label><input type="checkbox" value="${c.epoque.id}" checked> <span class="ens-cle ens-e${c.epoque.id}" aria-hidden="true"></span> ${c.epoque.label}</label>`).join('');
    filtres.hidden = false;
    const montrees = () => [...filtres.querySelectorAll('input:checked')].map((i) => couches.get(Number(i.value)));
    const redessiner = () => {
      map.closePopup();
      // Toutes retirées puis reposées : l'ordre chronologique est gardé.
      for (const c of presentes) c.groupe.remove();
      for (const c of montrees()) c.groupe.addTo(map);
    };
    filtres.addEventListener('change', redessiner);
    redessiner();

    map.on('click', (ev) => {
      const projeter = (lat, lon) => map.latLngToContainerPoint([lat, lon]);
      const sous = EFEnsemble.sous(montrees().flatMap((c) => c.traits), ev.containerPoint, 8, projeter, ev.latlng);
      if (!sous.length) return;
      // Une seule édition sous le doigt : elle s'ouvre ; plusieurs : au choix.
      if (sous.length === 1) location.assign(EFEnsemble.lien(sous[0].annee, sous[0].cle).replace(/^\//, ''));
      else L.popup({ maxHeight: 220 }).setLatLng(ev.latlng).setContent(EFEnsemble.choixHtml(sous)).openOn(map);
    });
    document.getElementById('ens-carte').dataset.pret = '1';
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = EFEnsemble;
