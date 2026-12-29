'use strict';
// « Décris ton étape » (story 43.5, issue #760), éditeur local : bilan
// déterministe des contraintes demandées contre l'étape générée, et zone de
// saisie de l'éditeur. Claude ne calcule rien : le bilan lit seulement les
// chiffres du générateur.

const EFDecris = (() => {
  /** Tolérance de distance, la même que les contrôles (pipeline/checks.js,
   * DIST_TOLERANCE_PCT). */
  const TOLERANCE_PCT = 5;
  // Nombre à la française, comme EF.dec (frontend/common.js).
  const fr = (v) => String(v).replace('.', ',');
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const plie = (s) => (typeof EF !== 'undefined' && EF.plier ? EF : require('./common.js')).plier(s);

  /**
   * Ce qui est tenu, ou non, par l'étape générée.
   * @param cibles { distance_km, denivele_max_m, cols, eviter } (route POST /api/claude/decris)
   * @param full   étape complète (GET /api/stages/:id)
   * @returns [{ critere, statut: 'tenu'|'non tenu'|'non vérifié', detail }]
   */
  function bilan(cibles, full) {
    const st = (full && full.stage) || {};
    const out = [];
    const gen = num(st.generated_distance_km);
    const cible = num(cibles && cibles.distance_km);
    if (cible != null) {
      if (gen == null) out.push({ critere: 'distance', statut: 'non vérifié', detail: `cible ${fr(cible)} km, étape sans distance générée` });
      else {
        // Comparaison sur l'écart exact, comme pipeline/checks.js ; l'arrondi
        // ne sert qu'à l'affichage.
        const exact = ((gen - cible) / cible) * 100;
        const ecart = Math.round(exact * 10) / 10;
        out.push({
          critere: 'distance',
          statut: Math.abs(exact) <= TOLERANCE_PCT ? 'tenu' : 'non tenu',
          detail: `${fr(gen)} km générés pour ${fr(cible)} km demandés (${ecart > 0 ? '+' : ecart < 0 ? '−' : ''}${fr(Math.abs(ecart))} %, tolérance ${TOLERANCE_PCT} %)`,
        });
      }
    }
    const dplus = num(st.total_ascent_m);
    const dmax = num(cibles && cibles.denivele_max_m);
    if (dmax != null) {
      if (dplus == null) out.push({ critere: 'dénivelé', statut: 'non vérifié', detail: `maximum ${dmax} m, dénivelé de l'étape inconnu` });
      else out.push({ critere: 'dénivelé', statut: dplus <= dmax ? 'tenu' : 'non tenu', detail: `${Math.round(dplus)} m de D+ pour ${dmax} m au plus` });
    }
    const wps = Array.isArray(full && full.waypoints) ? full.waypoints : [];
    for (const col of (cibles && Array.isArray(cibles.cols) ? cibles.cols : [])) {
      // Libellé égal, ou contenu dans le libellé choisi à l'autocomplétion
      // (« Col du Galibier » dans « Col du Galibier, Valloire »).
      // Mots entiers et en tête : « Col de la Croix » n'est pas tenu par
      // « Col de la Croix de Fer » (relecture de fin de routine).
      const c = plie(col);
      const ef = typeof EF !== 'undefined' && EF.elisions ? EF : require('./common.js');
      const w = c && wps.find((x) => x && ef.elisions(plie(String(x.label || '').split(',')[0])).some((n) => ef.elisions(c).includes(n)));
      const place = w && num(w.lat) != null && num(w.lon) != null;
      out.push({ critere: 'col', statut: place ? 'tenu' : 'non tenu', detail: place ? `${col} : point de passage placé (le passage du tracé au sommet n'est pas vérifié ici)` : `${col} : introuvable ou absent de l'étape` });
    }
    for (const lieu of (cibles && Array.isArray(cibles.eviter) ? cibles.eviter : [])) {
      out.push({ critere: 'à éviter', statut: 'non vérifié', detail: `${lieu} : non pris en compte par le générateur` });
    }
    return out;
  }

  /** Rend le bilan dans `box`, en textContent seulement. */
  function renderBilan(box, lignes) {
    box.textContent = '';
    const doc = box.ownerDocument;
    if (!lignes.length) {
      const p = doc.createElement('p');
      p.className = 'meta-line';
      p.textContent = 'Aucune contrainte chiffrée à vérifier dans la demande.';
      box.appendChild(p);
      return;
    }
    const ul = doc.createElement('ul');
    ul.className = 'checks';
    for (const l of lignes) {
      const li = doc.createElement('li');
      li.className = l.statut === 'tenu' ? 'ok' : l.statut === 'non tenu' ? 'fail' : 'warn';
      li.textContent = `${l.critere} — ${l.statut} : ${l.detail}`;
      ul.appendChild(li);
    }
    box.appendChild(ul);
  }

  return { bilan, renderBilan, TOLERANCE_PCT };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = EFDecris;
