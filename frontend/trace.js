'use strict';
// Tracé routé d'une étape transcrite (Epic 49, issue #957) : lecture des
// fichiers data/trace-<année>.json (pipeline/traces.js), dessin sur la
// carte, profil du relief et fichier GPX fabriqué dans le navigateur.
// Fonctions pures, testées sous Node ; la page (edition.js) les appelle.
//
// Ce que le tracé est : la route d'aujourd'hui entre les lieux transcrits
// du profil officiel, calculée par BRouter. Ce qu'il n'est pas : le tracé
// officiel de l'époque. Chaque sortie (légende, GPX) le dit.

const EFTrace = {
  SAUTE: 1,
  VOITURE: 2,
  DOUTEUX: 4,
  AUTO: 8,

  /** Chaîne → suite d'entiers (écarts en varint, pipeline/traces.js). */
  entiers(s) {
    const out = [];
    let i = 0;
    let prec = 0;
    while (i < s.length) {
      let res = 0;
      let dec = 0;
      let b;
      do {
        b = s.charCodeAt(i++) - 63;
        res |= (b & 0x1f) << dec;
        dec += 5;
      } while (b >= 0x20 && i < s.length);
      prec += res & 1 ? ~(res >> 1) : res >> 1;
      out.push(prec);
    }
    return out;
  },

  /** Polyligne encodée → [[lat, lon]] (1e-5 degré). */
  ligne(s) {
    const out = [];
    let i = 0;
    let lat = 0;
    let lon = 0;
    const lire = () => {
      let res = 0;
      let dec = 0;
      let b;
      do {
        b = s.charCodeAt(i++) - 63;
        res |= (b & 0x1f) << dec;
        dec += 5;
      } while (b >= 0x20 && i < s.length);
      return res & 1 ? ~(res >> 1) : res >> 1;
    };
    while (i < s.length) {
      lat += lire();
      lon += lire();
      out.push([lat / 1e5, lon / 1e5]);
    }
    return out;
  },

  /** Un tracé utilisable : les champs lus plus bas sont là et cohérents.
   * Les fichiers viennent du dépôt, mais une copie modifiée du site ne
   * doit pas faire planter la page. */
  valide(t) {
    return !!t && typeof t.ligne === 'string' && typeof t.alt === 'string' && typeof t.etats === 'string' &&
      Array.isArray(t.rangs) && Array.isArray(t.lieux) && Array.isArray(t.lieux_km) &&
      t.rangs.length >= 2 && t.rangs.length === t.lieux.length && t.rangs.length === t.lieux_km.length &&
      t.etats.length === t.rangs.length - 1 && Number.isFinite(t.km) &&
      t.rangs.every((r) => Number.isInteger(r) && r >= 0) && t.lieux_km.every(Number.isFinite);
  },

  /** Altitudes le long du tracé : [{ km, alt }], `alt` null là où le
   * routeur n'en donne pas (tronçon en voiture) — jamais 0 à la place. */
  altitudes(t, pasM) {
    const v = EFTrace.entiers(t.alt);
    const absent = new Set();
    for (const tr of Array.isArray(t.alt_trous) ? t.alt_trous : []) {
      if (Array.isArray(tr)) for (let k = tr[0]; k <= tr[1]; k++) absent.add(k);
    }
    return v.map((a, k) => ({ km: Math.min(t.km, (k * pasM) / 1000), alt: absent.has(k) ? null : a }));
  },

  /** État d'un tronçon (celui qui arrive au lieu k, k ≥ 1). */
  etat(t, k) {
    return parseInt(t.etats[k - 1], 16) || 0;
  },

  /** Lieux du profil que le tronçon arrivant au lieu k enjambe : ils
   * sont entre ses deux bouts dans la liste, mais n'ont pas pu être placés. */
  enjambes(t, k, points) {
    const out = [];
    for (let i = t.lieux[k - 1] + 1; i < t.lieux[k]; i++) if (points && points[i]) out.push(points[i]);
    return out;
  },

  /** Tronçon incertain, dessiné en pointillé : routé en voiture, de
   * longueur contraire au km imprimé, ou qui enjambe un col ou une côte du
   * profil non placé — rien ne dit alors que la route calculée y monte.
   * Enjamber un simple village non placé laisse le trait plein : la
   * légende le nomme. */
  incertain(t, k, points) {
    if (EFTrace.departDouteux(t, k, points)) return true;
    const e = EFTrace.etat(t, k);
    if (e & (EFTrace.VOITURE | EFTrace.DOUTEUX)) return true;
    return (e & EFTrace.SAUTE) !== 0 && EFTrace.enjambes(t, k, points).some((p) => p.kind === 'col' || p.kind === 'côte');
  },

  /** Premier tronçon depuis le km 0 : le calcul ne le juge pas (le départ
   * réel est souvent hors de la ville, et le km 0 n'est pas la ville), mais
   * à +40 % ou −30 %, avec 15 km d'écart au moins, ce n'est plus un départ
   * fictif (#1016). */
  departDouteux(t, k, points) {
    if (k !== 1 || !points) return false;
    const a = points[t.lieux[0]];
    const b = points[t.lieux[1]];
    if (!a || !b || a.km !== 0 || !(b.km > 0)) return false;
    const route = t.lieux_km[1] - t.lieux_km[0];
    const r = route / b.km;
    return Math.abs(route - b.km) >= 15 && (r >= 1.4 || r <= 0.7);
  },

  /** Écart montré pour une étape tracée (#1015), même forme que `s.check` ;
   * null quand le tracé couvre moins de la moitié de l'étape. Comme le
   * contrôle, le tronçon qui part du km 0 ne compte pas (départ fictif),
   * sauf s'il contredit franchement le km imprimé (#1016). Sans tracé
   * utilisable : `s.check`. */
  ecartAffiche(t, s) {
    const pts = (s && s.points) || [];
    if (!EFTrace.valide(t) || t.lieux.some((i) => !pts[i])) return s ? s.check : null;
    const exclu = pts[t.lieux[0]].km === 0 && t.lieux.length > 2 && !EFTrace.departDouteux(t, 1, pts);
    const de = exclu ? 1 : 0;
    const imprime = pts[t.lieux[t.lieux.length - 1]].km - pts[t.lieux[de]].km;
    const route = t.km - (exclu ? t.lieux_km[1] - t.lieux_km[0] : 0);
    if (!(Number.isFinite(imprime) && imprime > 0)) return s.check;
    const total = Number.isFinite(s.distance_km) && s.distance_km > 0 ? s.distance_km : pts[pts.length - 1].km;
    const couvert = pts[t.lieux[t.lieux.length - 1]].km - pts[t.lieux[0]].km;
    const part = total > 0 ? Math.min(100, Math.round((couvert / total) * 100)) : null;
    if (part != null && part < 50) return null;
    // `|| 0` : −0 devient 0, sinon le JSON publié diffère de l'objet.
    const delta = Math.round((route / imprime - 1) * 1000) / 10 || 0;
    return {
      routed_km: Math.round(route * 10) / 10, profile_km: Math.round(imprime * 10) / 10, delta_pct: delta,
      tolerance_pct: 5, coverage_pct: part, within: Math.abs(delta) <= 5,
      car_legs: [...t.etats].filter((x) => parseInt(x, 16) & EFTrace.VOITURE).length,
      ...(exclu ? { depart_exclu: true } : {}),
    };
  },

  /** Morceaux à dessiner : tronçons voisins de même sûreté réunis.
   * [{ sur: bool, points: [[lat, lon]] }] */
  morceaux(t, points) {
    const l = EFTrace.ligne(t.ligne);
    const out = [];
    for (let k = 1; k < t.rangs.length; k++) {
      const sur = !EFTrace.incertain(t, k, points);
      const pts = l.slice(t.rangs[k - 1], t.rangs[k] + 1);
      if (pts.length < 2) continue;
      const dernier = out[out.length - 1];
      if (dernier && dernier.sur === sur) dernier.points.push(...pts.slice(1));
      else out.push({ sur, points: pts });
    }
    return out;
  },

  /** Décompte des tronçons, pour la légende. */
  bilan(t, points) {
    const b = { troncons: t.etats.length, voiture: 0, saute: 0, douteux: 0, sommets: 0, auto: 0, incertains: 0, km_incertains: 0, enjambes: [] };
    for (let k = 1; k < t.rangs.length; k++) {
      const e = EFTrace.etat(t, k);
      if (e & EFTrace.VOITURE) b.voiture++;
      if (e & EFTrace.AUTO) b.auto++;
      if (e & EFTrace.SAUTE) {
        b.saute++;
        const l = EFTrace.enjambes(t, k, points);
        b.enjambes.push(...l);
        if (!(e & (EFTrace.VOITURE | EFTrace.DOUTEUX)) && l.some((p) => p.kind === 'col' || p.kind === 'côte')) b.sommets++;
      }
      if (e & EFTrace.DOUTEUX) b.douteux++;
      if (!EFTrace.incertain(t, k, points)) continue;
      b.incertains++;
      b.km_incertains += t.lieux_km[k] - t.lieux_km[k - 1];
    }
    return b;
  },

  /** Lieux enjambés nommés au plus dans la légende. */
  NOMMES_MAX: 6,

  /** Km du profil, « ≈ » devant quand il n'est pas imprimé sous le nom. */
  kmProfil(p) {
    return `${p.km_printed === false ? '≈ ' : ''}${EF.dec(p.km)}`;
  },

  /** Tronçons incertains en plages de km du tracé, voisines réunies (#1123) :
   * « 0 à 12, 30 à 41 ». */
  plagesIncertaines(t, points) {
    const plages = [];
    for (let k = 1; k < t.rangs.length; k++) {
      if (!EFTrace.incertain(t, k, points)) continue;
      const derniere = plages[plages.length - 1];
      if (derniere && derniere[1] === t.lieux_km[k - 1]) derniere[1] = t.lieux_km[k];
      else plages.push([t.lieux_km[k - 1], t.lieux_km[k]]);
    }
    return plages.map(([a, b]) => `${EF.dec(Math.round(a))} à ${EF.dec(Math.round(b))}`).join(', ');
  },

  /** Ce que la page dit des limites du tracé, repris dans le GPX (#1123) :
   * sur un compteur, la page n'est plus là. */
  reserves(t, s) {
    const { resume, limites } = EFTrace.legendeParties(t, s);
    const pts = (s && s.points) || [];
    const plages = EFTrace.plagesIncertaines(t, pts);
    // Ceux que `limites` nomme déjà ne sont pas répétés (#1166).
    const nommes = new Set(EFTrace.bilan(t, pts).enjambes.slice(0, EFTrace.NOMMES_MAX));
    const absents = pts.filter((p) => p.placed === false && !nommes.has(p)).map((p) => p.label);
    return `${resume} ${limites}${plages ? ` Tronçons incertains, en km du tracé : ${plages}.` : ''}` +
      `${absents.length ? ` ${nommes.size ? 'Autres lieux' : 'Lieux'} ${EF.motSource(s).du} non placés : ${absents.join(', ')}.` : ''}`;
  },

  /** Légende de la carte d'une étape, en deux parties : `resume`, toujours
   * visible (l'écart au km imprimé et les bouts non tracés, AGENTS.md règle 12), et
   * `limites`, repliées sous la carte. Texte seul (posé par textContent). */
  legendeParties(t, s) {
    const pts = (s && s.points) || [];
    const b = EFTrace.bilan(t, pts);
    const n = (x, un, des) => `${x} ${x > 1 ? des : un}`;
    const details = [];
    if (b.voiture) details.push(`${n(b.voiture, 'routé', 'routés')} en voiture, sans relief`);
    const M = EF.motSource(s);
    const kmDit = M.tiers ? `le km ${M.du}` : 'le km imprimé';
    const kmsDits = M.tiers ? `km ${M.du}` : 'km imprimés';
    if (b.douteux) details.push(`${n(b.douteux, 'contredit', 'contredisent')} ${kmDit}`);
    if (EFTrace.departDouteux(t, 1, pts) && !(EFTrace.etat(t, 1) & EFTrace.DOUTEUX)) details.push(`le départ contredit ${kmDit}`);
    if (b.sommets) details.push(`${n(b.sommets, 'enjambe', 'enjambent')} un col ou une côte non placé`);
    const incertain = b.incertains
      ? ` En pointillé : ${n(b.incertains, 'tronçon incertain', 'tronçons incertains')} sur ${b.troncons} (${EF.dec(Math.round(b.km_incertains))} km ; ${details.join(', ')}).`
      : '';
    // Les lieux enjambés sont nommés : rien ne dit que la route y passe.
    const max = EFTrace.NOMMES_MAX;
    const noms = b.enjambes.slice(0, max).map((p) => p.label).join(', ');
    const saute = b.enjambes.length
      ? ` ${n(b.enjambes.length, `lieu ${EF.motSource(s).du} n'a`, `lieux ${EF.motSource(s).du} n'ont`)} pas pu être placé${b.enjambes.length > 1 ? 's' : ''}, et rien ne dit que le tracé y passe : ${noms}${b.enjambes.length > max ? `, et ${b.enjambes.length - max} autre${b.enjambes.length > max + 1 ? 's' : ''}` : ''}.`
      : '';
    const circuit = t.circuit && s && s.circuit_km != null ? ` Le circuit final (à partir du km ${EF.dec(s.circuit_km)}) n'est pas tracé.` : '';
    // Bouts manquants : un départ ou une arrivée non placés ne sont pas
    // reliés, et un lieu que la route calculée n'atteint pas est dit.
    const lieu = (k) => pts[t.lieux[k]];
    let bouts = '';
    if (t.lieux[0] > 0 && lieu(0)) bouts += ` Il commence à ${lieu(0).label} (km ${EFTrace.kmProfil(lieu(0))} ${EF.motSource(s).du}) : le départ n'a pas pu être placé.`;
    const fin = t.lieux.length - 1;
    if (!t.circuit && t.lieux[fin] < pts.length - 1 && lieu(fin)) bouts += ` Il s'arrête à ${lieu(fin).label} (km ${EFTrace.kmProfil(lieu(fin))} ${EF.motSource(s).du}) : la fin de l'étape n'a pas pu être placée.`;
    // Le tracé peut s'arrêter bien avant le circuit (#1017).
    if (t.circuit && s && s.circuit_km != null && lieu(fin) && s.circuit_km - lieu(fin).km >= 2) {
      bouts += ` Il s'arrête à ${lieu(fin).label} (km ${EFTrace.kmProfil(lieu(fin))} ${EF.motSource(s).du}) : de là au circuit final, rien n'est tracé non plus.`;
    }
    let manques = '';
    for (const [k, d] of Object.entries(t.ecarts && typeof t.ecarts === 'object' ? t.ecarts : {})) {
      if (lieu(Number(k)) && Number.isFinite(d)) manques += ` La route calculée passe à ${EF.dec(Math.round(d / 10) * 10)} m de ${lieu(Number(k)).label}, sans l'atteindre.`;
    }
    // Le km imprimé entre le premier et le dernier lieu reliés : l'écart
    // du tracé s'affiche toujours (règle 12).
    const imprime = lieu(0) && lieu(fin) ? lieu(fin).km - lieu(0).km : NaN;
    const c = EFTrace.ecartAffiche(t, s);
    let ecart = '';
    if (c && c.depart_exclu) {
      ecart = ` ; hors premier tronçon (le départ réel est souvent hors de la ville), ${EF.dec(c.routed_km)} km pour ${EF.dec(c.profile_km)} ${kmsDits} (${EFTrace.pourcent(c.delta_pct / 100)})`;
    } else if (c && Number.isFinite(imprime) && imprime > 0) {
      ecart = `, pour ${EF.dec(Math.round(imprime * 10) / 10)} ${kmsDits} entre les lieux reliés (${EFTrace.pourcent(c.delta_pct / 100)})`;
    } else if (!c) ecart = ', sur moins de la moitié de l\'étape : trop peu pour un écart';
    // Un long trou entre deux lieux : la route y est le seul choix du routeur.
    const trou = Math.max(...t.lieux_km.slice(1).map((km, k) => km - t.lieux_km[k]));
    const vide = trou >= 40 ? ` Le plus long trajet sans lieu placé fait ${EF.dec(Math.round(trou))} km : la route y est le seul choix du calcul.` : '';
    const auto = b.auto ? ` ${n(b.auto, 'tronçon suit', 'tronçons suivent')} la route des voitures, hors autoroute et voie express : elle est plus proche ${M.tiers ? `du km ${M.du}` : 'du km imprimé'} que celle des vélos.` : '';
    return {
      resume: `Tracé de ${EF.dec(t.km)} km sur les routes d'aujourd'hui${ecart}. Ce n'est pas le tracé officiel de l'époque.${bouts}${circuit}`,
      limites: `Tracé calculé entre les lieux placés ${EF.motSource(s).du} (BRouter, © les contributeurs d'OpenStreetMap).${incertain}${vide}${auto}${saute}${manques}`,
    };
  },

  /**
   * Profil du relief le long du tracé, en SVG : la ligne est le terrain
   * d'aujourd'hui (modèle SRTM de BRouter), les points sont les altitudes
   * imprimées sur le profil officiel, posées à leur km sur le tracé.
   */
  profilSvg(t, pasM, points, largeur = 900, etape) {
    const serie = EFTrace.altitudes(t, pasM);
    const connus = serie.filter((p) => p.alt != null);
    if (connus.length < 2) return '<p class="meta-line">Relief indisponible pour ce tracé.</p>';
    // 1 unité du viewBox = 1 px : le texte garde sa taille sur un téléphone.
    const W = Math.max(300, Math.min(1400, Math.round(largeur) || 900));
    const H = W < 500 ? 220 : 260;
    const pad = { l: 48, r: 12, t: 34, b: 28 };
    const reperes = [];
    t.lieux.forEach((i, k) => {
      const p = points[i];
      if (!p) return;
      reperes.push({ km: t.lieux_km[k], p });
      // Lieux enjambés jusqu'au lieu suivant : posés d'après leur km
      // imprimé, entre les deux lieux qui les encadrent (position estimée).
      const j = t.lieux[k + 1];
      const q = j == null ? null : points[j];
      if (!q || !Number.isFinite(p.km) || !Number.isFinite(q.km) || !(q.km > p.km)) return;
      for (let m = i + 1; m < j; m++) {
        const e = points[m];
        if (!e || !Number.isFinite(e.km) || e.km < p.km || e.km > q.km) continue;
        reperes.push({ km: t.lieux_km[k] + ((e.km - p.km) / (q.km - p.km)) * (t.lieux_km[k + 1] - t.lieux_km[k]), p: e, estime: true });
      }
    });
    const imprimes = reperes.filter((r) => r.p.altitude_m != null);
    const toutes = [...connus.map((p) => p.alt), ...imprimes.map((r) => r.p.altitude_m)];
    const aMin = Math.floor(Math.min(...toutes) / 50) * 50;
    const aMax = Math.max(Math.ceil(Math.max(...toutes) / 50) * 50, aMin + 200);
    const kmMax = t.km || 1;
    const x = (km) => pad.l + (km / kmMax) * (W - pad.l - pad.r);
    const y = (a) => H - pad.b - ((a - aMin) / (aMax - aMin)) * (H - pad.t - pad.b);
    // Une plage sans altitude coupe la courbe : pas de pont par-dessus.
    const suites = [];
    let cur = [];
    for (const p of serie) {
      if (p.alt == null) { if (cur.length > 1) suites.push(cur); cur = []; } else cur.push(p);
    }
    if (cur.length > 1) suites.push(cur);
    const base = H - pad.b;
    const aires = suites.map((su) => `<path class="trace-aire" d="M${x(su[0].km).toFixed(1)},${base} ` +
      `${su.map((p) => `L${x(p.km).toFixed(1)},${y(p.alt).toFixed(1)}`).join(' ')} L${x(su[su.length - 1].km).toFixed(1)},${base} Z"/>`).join('');
    const lignes = suites.map((su) => `<path class="trace-relief" d="${su.map((p, i) => `${i ? 'L' : 'M'}${x(p.km).toFixed(1)},${y(p.alt).toFixed(1)}`).join(' ')}"/>`).join('');
    // Graduations : 3 à 5 lignes d'altitude rondes, km tous les 25 ou 50.
    const pasA = [50, 100, 200, 250, 500, 1000].find((v) => (aMax - aMin) / v <= 5) || 1000;
    let grille = '';
    for (let a = Math.ceil(aMin / pasA) * pasA; a <= aMax; a += pasA) {
      grille += `<line class="trace-grille" x1="${pad.l}" y1="${y(a).toFixed(1)}" x2="${W - pad.r}" y2="${y(a).toFixed(1)}"/>` +
        `<text class="trace-axe" x="${pad.l - 6}" y="${(y(a) + 4).toFixed(1)}" text-anchor="end">${a} m</text>`;
    }
    const pasK = (kmMax > 120 ? 50 : kmMax > 50 ? 25 : 10) * (W < 500 && kmMax > 50 ? 2 : 1);
    for (let k = 0; k <= kmMax; k += pasK) {
      grille += `<text class="trace-axe" x="${x(k).toFixed(1)}" y="${H - 8}" text-anchor="middle">${k}${k === 0 ? ' km' : ''}</text>`;
    }
    // Cols et côtes nommés en tête ; les plus hauts d'abord quand la place manque.
    const sommets = reperes.filter((r) => r.p.kind === 'col' || r.p.kind === 'côte')
      .map((r) => ({ ...r, alt: r.p.altitude_m != null ? r.p.altitude_m : EFTrace.altAuKm(serie, r.km) }))
      .filter((r) => r.alt != null).sort((a, b) => b.alt - a.alt);
    const pris = [];
    let noms = '';
    for (const r of sommets) {
      const cx = x(r.km);
      const large = Math.min(170, r.p.label.length * 6.2) / 2 + 6;
      if (pris.some((q) => Math.abs(q.cx - cx) < q.large + large)) continue;
      pris.push({ cx, large });
      const ancre = cx < pad.l + large ? 'start' : cx > W - pad.r - large ? 'end' : 'middle';
      noms += `<line class="trace-rappel" x1="${cx.toFixed(1)}" y1="${(y(r.alt) - 5).toFixed(1)}" x2="${cx.toFixed(1)}" y2="22"/>` +
        `<text class="trace-nom" x="${cx.toFixed(1)}" y="16" text-anchor="${ancre}">${r.estime ? '≈ ' : ''}${EF.esc(r.p.label.length > 28 ? `${r.p.label.slice(0, 27)}…` : r.p.label)}</text>`;
    }
    const pastilles = imprimes.map((r) => `<circle class="trace-imprime${r.p.altitude_doubtful ? ' douteux' : ''}${r.estime ? ' estime' : ''}" cx="${x(r.km).toFixed(1)}" cy="${y(r.p.altitude_m).toFixed(1)}" r="3.5">` +
      `<title>${EF.esc(r.p.label)} — km ${EF.esc(EF.dec(r.km))} du tracé, ${r.p.altitude_m} m imprimés${r.p.altitude_doubtful ? ' (peu lisible)' : ''}${r.estime ? ' ; lieu non placé, posé d\'après son km imprimé' : ''}</title></circle>`).join('');
    const bas = Math.min(...connus.map((p) => p.alt));
    const haut = Math.max(...connus.map((p) => p.alt));
    return `<svg class="trace-profil" viewBox="0 0 ${W} ${H}" role="img" aria-label="Relief le long du tracé : de ${bas} à ${haut} m sur ${EF.esc(EF.dec(t.km))} km` +
      `${Number.isFinite(t.d_plus) ? `, ${EFTrace.dPlusPartiel(t, etape) ? 'plus de' : 'environ'} ${EFTrace.auPlusPres(t.d_plus, EFTrace.dPlusPartiel(t, etape))} m de dénivelé positif` : ''}">` +
      `${grille}${aires}${lignes}${noms}${pastilles}</svg>`;
  },

  /** Écart signé en %, à une décimale : « +4,9 % », « −2,0 % ». */
  pourcent(r) {
    const v = Math.round(r * 1000) / 10;
    return `${v < 0 ? '−' : '+'}${EF.dec(Math.abs(v))} %`;
  },

  /** Altitude de la série au km donné (plus proche mesure), ou null. */
  altAuKm(serie, km) {
    let best = null;
    for (const p of serie) if (p.alt != null && (best == null || Math.abs(p.km - km) < Math.abs(best.km - km))) best = p;
    return best && Math.abs(best.km - km) <= 1 ? best.alt : null;
  },

  /** Dénivelé arrondi à 50 m : le relief SRTM ne vaut pas mieux. */
  arrondi(m) {
    return Math.round(m / 50) * 50;
  },

  /** Chiffres du tracé, sous le profil. Texte seul. */
  chiffresTexte(t, pasM, etape) {
    const connus = EFTrace.altitudes(t, pasM).filter((p) => p.alt != null).map((p) => p.alt);
    if (connus.length < 2) return '';
    const partiel = Array.isArray(t.alt_trous) && t.alt_trous.length ? ' (relief incomplet : une partie du tracé est sans altitude)'
      : EFTrace.dPlusPartiel(t, etape) ? ' sur la partie tracée seulement' : '';
    return `Tracé : ${EF.dec(t.km)} km · point haut ${Math.max(...connus)} m · point bas ${Math.min(...connus)} m` +
      `${Number.isFinite(t.d_plus) ? ` · environ ${EFTrace.arrondi(t.d_plus)} m de dénivelé positif${partiel}` : ''}. ` +
      'Ligne : relief d\'aujourd\'hui le long du tracé (modèle de terrain SRTM, au pas de ' +
      `${pasM} m). ${EF.motSource(etape).tiers ? 'L\'itinéraire publié par un site tiers ne donne pas d\'altitude : aucun point sur cette ligne.' : 'Points : altitudes imprimées sur le profil officiel ; cercle vide et « ≈ » : lieu non placé, posé d\'après son km imprimé.'}`;
  },

  /** Dénivelé écrit à 50 m près ; vers le bas quand on dit « plus de ». */
  auPlusPres(m, plancher) {
    return (plancher ? Math.floor(m / 50) * 50 : EFTrace.arrondi(m)).toLocaleString('fr-FR');
  },

  /** Vrai si le dénivelé du tracé en oublie : relief troué, circuit final
   * non tracé (`etape.circuit_km`, jamais routé), ou route qui ne va pas du
   * premier au dernier lieu du profil. Une route seulement plus courte que
   * le km imprimé n'est pas un minimum : elle ne compte pas ici. */
  dPlusPartiel(t, etape = {}) {
    return (Array.isArray(t.alt_trous) && t.alt_trous.length > 0) || t.circuit === true ||
      Number.isFinite(etape.circuit_km) ||
      (Array.isArray(etape.points) && Array.isArray(t.lieux) && (t.lieux[0] > 0 || t.lieux[t.lieux.length - 1] < etape.points.length - 1));
  },

  /** Dénivelé d'une étape dans un tableau : « ≈ 3 900 », « plus de » quand
   * une partie de l'étape n'est pas mesurée, « — » sans tracé. */
  dPlusTexte(t, etape) {
    if (!t || !Number.isFinite(t.d_plus)) return '—';
    const partiel = EFTrace.dPlusPartiel(t, etape);
    return `${partiel ? 'plus de' : '≈'} ${EFTrace.auPlusPres(t.d_plus, partiel)}`;
  },

  /** Phrase sous le tableau d'une édition : somme des étapes tracées et
   * étape la plus montagneuse (si la moitié au moins des étapes compte) ;
   * vide en dessous de deux étapes. `traces` : [[clé, tracé, étape],
   * …], `total` : nombre d'étapes de l'édition. */
  dPlusEdition(traces, total) {
    const l = traces.filter(([, t]) => t && Number.isFinite(t.d_plus));
    if (l.length < 2) return '';
    const somme = l.reduce((s, [, t]) => s + t.d_plus, 0);
    const [k, max, etape] = l.reduce((a, b) => (b[1].d_plus > a[1].d_plus ? b : a));
    const partiel = l.some(([, t, d]) => EFTrace.dPlusPartiel(t, d));
    return `Dénivelé positif : ${partiel ? 'plus de' : 'environ'} ${EFTrace.auPlusPres(somme, partiel)} m sur ` +
      `${l.length === total ? `les ${total} étapes` : `${l.length} des ${total} étapes, celles dont le relief est connu`}` +
      // Un superlatif sur une poignée d'étapes ne dirait rien de l'édition.
      `${l.length * 2 >= total ? ` ; la plus montagneuse est ${EF.laEtape(k)} (${EFTrace.dPlusTexte(max, etape)} m)` : ''}. Relief d'aujourd'hui le long du tracé calculé.`;
  },

  xml(s) {
    return String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]))
      // Caractères de contrôle interdits en XML 1.0.
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  },

  nomFichier(annee, cle) {
    return EF.nomGpxEdition(annee, cle);
  },

  /**
   * GPX 1.1 du tracé : une trace (avec altitude là où elle est connue),
   * et les lieux placés du profil en points de passage. La description
   * dit ce que le fichier est, et l'attribution des données.
   */
  gpx(annee, s, t, pasM) {
    const l = EFTrace.ligne(t.ligne);
    const serie = EFTrace.altitudes(t, pasM);
    // km cumulés le long de la ligne simplifiée, ramenés à la longueur du
    // tracé (la simplification raccourcit un peu la ligne).
    const R = 6371000;
    const rad = Math.PI / 180;
    const cum = [0];
    for (let i = 1; i < l.length; i++) {
      const dLat = (l[i][0] - l[i - 1][0]) * rad;
      const dLon = (l[i][1] - l[i - 1][1]) * rad;
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(l[i - 1][0] * rad) * Math.cos(l[i][0] * rad) * Math.sin(dLon / 2) ** 2;
      cum.push(cum[i - 1] + 2 * R * Math.asin(Math.sqrt(a)));
    }
    const k = cum[cum.length - 1] > 0 ? (t.km * 1000) / cum[cum.length - 1] : 1;
    const altA = (m) => {
      const f = m / pasM;
      const a = serie[Math.min(serie.length - 1, Math.floor(f))];
      const b = serie[Math.min(serie.length - 1, Math.floor(f) + 1)];
      if (!a || !b || a.alt == null || b.alt == null) return null;
      return a.alt + (b.alt - a.alt) * (f - Math.floor(f));
    };
    const nom = `Tour de France ${annee}, ${String(s.key) === '0' ? 'prologue' : `étape ${s.key}`} : ${s.depart || '?'} – ${s.arrivee || '?'}`;
    const M = EF.motSource(s);
    const desc = `Reconstitution entre les lieux ${M.tiers ? 'd\'un itinéraire publié par un site tiers' : 'du profil officiel'}${s.distance_km != null ? ` (${EF.dec(s.distance_km)} km ${M.au})` : ''}. ` +
      `${EFTrace.reserves(t, s)} Les routes ont changé. Relief SRTM, données © les contributeurs d'OpenStreetMap (ODbL). ÉtapeForge, site indépendant, non affilié à ASO.`;
    const x = EFTrace.xml;
    const wpts = t.lieux.map((i) => s.points[i]).filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon))
      .map((p) => `  <wpt lat="${p.lat.toFixed(5)}" lon="${p.lon.toFixed(5)}">${p.altitude_m != null && !p.altitude_doubtful ? `<ele>${p.altitude_m}</ele>` : ''}` +
        `<name>${x(p.label)}</name><desc>${x(`km ${EFTrace.kmProfil(p)} ${M.au}${p.kind ? `, ${p.kind}` : ''}`)}</desc></wpt>`).join('\n');
    const trkpts = l.map((p, i) => {
      const e = altA(cum[i] * k);
      return `      <trkpt lat="${p[0].toFixed(5)}" lon="${p[1].toFixed(5)}">${e == null ? '' : `<ele>${Math.round(e)}</ele>`}</trkpt>`;
    }).join('\n');
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<gpx version="1.1" creator="ÉtapeForge" xmlns="http://www.topografix.com/GPX/1/1">\n' +
      `  <metadata><name>${x(nom)}</name><desc>${x(desc)}</desc>` +
      '<copyright author="les contributeurs d\'OpenStreetMap"><license>https://opendatacommons.org/licenses/odbl/</license></copyright></metadata>\n' +
      `${wpts}\n  <trk><name>${x(nom)}</name><desc>${x(desc)}</desc>\n    <trkseg>\n${trkpts}\n    </trkseg>\n  </trk>\n</gpx>\n`;
  },
};

if (typeof module !== 'undefined') module.exports = EFTrace;
