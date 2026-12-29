'use strict';
// Profils calculés avant le contrôle des tunnels (issues #700, #729) : le
// site est publié d'une base en cache, où l'altitude est encore celle de la
// montagne (« Côte de Chamonix-Mont-Blanc » à 3756 m). Corrigés au build,
// sans appel réseau, avec la même règle qu'à la génération
// (pipeline/tunnels.js). Les noms des côtes ne sont pas recalculés : une
// côte sur un tunnel que le profil corrigé ne retrouve pas est retirée.

const { profilTunnels } = require('./tunnels');
const { fillNearestValid, movingAverageByDistance } = require('./elevation');
const { detectClimbs } = require('./climbs');
const { detectDescents } = require('./descents');
const { analyzeByKm } = require('./kmanalysis');
const { ROUTEUR } = require('./parcoursTranscrit');

const lireJson = (t) => { try { return JSON.parse(t); } catch { return null; } };

function corriger(db, stage) {
  const lignes = db.prepare('SELECT idx, dist_m AS dist, lat, lon, ele_raw_m AS ele FROM elevation_samples WHERE stage_id = ? ORDER BY idx').all(stage.id);
  const { eles, tunnels } = profilTunnels(lignes, {
    // Comme à la génération (generate.js) : les tronçons incertains d'un
    // parcours transcrit suivent une vraie route, un tunnel y reste un tunnel.
    approxSegments: stage.router === ROUTEUR ? [] : lireJson(stage.approx_segments) || [],
    // La base ne garde que la classe des tronçons notables, pas le `highway`
    // que lit ecarterSentiers : un tronçon non revêtu y vaut sentier (#1084).
    surfaceStretches: (lireJson(stage.surfaces)?.stretches || [])
      .map((s) => (String(s.cls).startsWith('non_revetu') ? { ...s, highway: s.highway || 'track' } : s)),
  });
  if (!tunnels.length) return false;
  const pleines = fillNearestValid(eles);
  const lisse = movingAverageByDistance(lignes.map((l, i) => ({ dist: l.dist, ele: pleines[i] })), 1500);
  const profil = lignes.map((l, i) => ({
    dist: l.dist,
    eleRaw: Number.isFinite(eles[i]) ? Math.round(eles[i] * 10) / 10 : null,
    eleSmooth: Math.round(lisse[i] * 10) / 10,
  }));
  const poser = db.prepare('UPDATE elevation_samples SET ele_raw_m = ?, ele_smooth_m = ? WHERE stage_id = ? AND idx = ?');
  profil.forEach((p, i) => poser.run(p.eleRaw, p.eleSmooth, stage.id, lignes[i].idx));

  // Côtes et descentes sur un tunnel : refaites si le profil corrigé les
  // retrouve (même sommet à 1 km près), retirées sinon.
  const surTunnel = (c) => tunnels.some((t) => c.start_km * 1000 < t.toM && c.end_km * 1000 > t.fromM);
  const montees = detectClimbs(profil);
  const maj = db.prepare(`UPDATE climbs SET score = ?, category = ?, start_km = ?, end_km = ?, length_km = ?,
    start_ele_m = ?, summit_ele_m = ?, avg_gradient = ?, max_gradient = ?, irregularity_index = ?, km_blocks = ? WHERE id = ?`);
  for (const c of db.prepare('SELECT id, start_km, end_km FROM climbs WHERE stage_id = ?').all(stage.id).filter(surTunnel)) {
    const n = montees.find((m) => Math.abs(m.endM - c.end_km * 1000) <= 1000);
    if (!n) db.prepare('DELETE FROM climbs WHERE id = ?').run(c.id);
    else {
      maj.run(n.score, n.category, n.startM / 1000, n.endM / 1000, n.lengthKm, n.startEle, n.summitEle,
        n.avgGradient, n.maxGradient, n.irregularityIndex, JSON.stringify(n.kmBlocks), c.id);
    }
  }
  const descentes = detectDescents(profil);
  const majD = db.prepare(`UPDATE descents SET start_km = ?, end_km = ?, length_km = ?, top_ele_m = ?, bottom_ele_m = ?,
    avg_gradient = ?, max_gradient = ?, irregularity_index = ?, km_blocks = ? WHERE id = ?`);
  for (const d of db.prepare('SELECT id, start_km, end_km FROM descents WHERE stage_id = ?').all(stage.id).filter(surTunnel)) {
    const n = descentes.find((m) => Math.abs(m.startM - d.start_km * 1000) <= 1000 || Math.abs(m.endM - d.end_km * 1000) <= 1000);
    if (!n) db.prepare('DELETE FROM descents WHERE id = ?').run(d.id);
    else {
      majD.run(n.startM / 1000, n.endM / 1000, n.lengthKm, n.topEle, n.bottomEle, n.avgGradient, n.maxGradient,
        n.irregularityIndex, JSON.stringify(n.kmBlocks), d.id);
    }
  }

  db.prepare('DELETE FROM km_analysis WHERE stage_id = ?').run(stage.id);
  const km = db.prepare(`INSERT INTO km_analysis (stage_id, km, ele_start_m, ele_end_m, avg_gradient, max_gradient_100m, ascent_m, cum_ascent_m)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const r of analyzeByKm(profil)) km.run(stage.id, r.km, r.eleStart, r.eleEnd, r.avgGradient, r.maxGradient100, r.ascent, r.cumAscent);

  const dPlus = lisse.reduce((s, e, i) => (i && e > lisse[i - 1] ? s + e - lisse[i - 1] : s), 0);
  const checks = lireJson(stage.checks) || { ok: true, items: [] };
  checks.items = [...(checks.items || []), {
    id: 'tunnels-corriges',
    label: 'Tunnels',
    status: 'warn',
    detail: `altitude corrigée sur ${tunnels.length} passage(s) en tunnel : le profil suivait la montagne au-dessus`,
  }];
  db.prepare('UPDATE stages SET total_ascent_m = ?, checks = ? WHERE id = ?').run(Math.round(dPlus), JSON.stringify(checks), stage.id);
  return true;
}

/** Corrige les étapes routées jamais passées au contrôle des tunnels ; les
 * traces importées ne sont pas touchées. Rend le nombre d'étapes corrigées. */
function corrigerTunnels(db) {
  const etapes = db.prepare(`SELECT s.id, s.checks, t.router, t.approx_segments, t.surfaces FROM stages s JOIN tracks t ON t.stage_id = s.id
    WHERE s.state = 'done' AND t.router IS NOT 'trace'`).all()
    .filter((s) => !/"id":"tunnels/.test(s.checks || ''));
  return db.transaction(() => etapes.filter((s) => corriger(db, s)).length)();
}

module.exports = { corrigerTunnels };
