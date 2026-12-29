'use strict';
// Bilan personnel façon VeloViewer (frontend/traces.js, backlog #228) — records
// jour/semaine/mois/année et graphiques SVG calculés côté client à partir de
// `daily` ({date, distanceKm, ascentM, elapsedTimeS}).
//
// buildCumulativeChart, buildWeeklyBarChart, computeAwards, isoWeekKey,
// formatPeriodLabel sont require()-ables côté test grâce à la
// garde `typeof document` ajoutée à traces.js — même schéma que
// archives.js/compare.js/editor.js/stage.js (test/archivesPoll.test.js).

const { test } = require('node:test');
const assert = require('node:assert');

const { formatDuration } = require('../frontend/common.js');
global.EF = { formatDuration, dec: (v) => (v == null ? v : String(v).replace('.', ',')), esc: (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') };

const {
  isoWeekKey, formatPeriodLabel, computeAwards, buildCumulativeChart, buildWeeklyBarChart,
  buildCalendarHeatmap, heatmapColor, buildCalendarBlock,
} = require('../frontend/traces.js');

function day(date, distanceKm, ascentM, elapsedTimeS) {
  return { date, distanceKm, ascentM, elapsedTimeS: elapsedTimeS === undefined ? null : elapsedTimeS };
}

test('isoWeekKey : ramène une date au lundi de sa semaine ISO', () => {
  assert.strictEqual(isoWeekKey('2026-06-14'), '2026-06-08'); // dimanche → lundi de la même semaine
  assert.strictEqual(isoWeekKey('2026-06-08'), '2026-06-08'); // déjà un lundi
});

test('isoWeekKey : passage d\'année (semaine à cheval sur le 31/12 → 1er janvier)', () => {
  // 29/12/2025 est un lundi ; 05/01/2026 (lundi suivant) doit rester une clé distincte.
  assert.strictEqual(isoWeekKey('2025-12-31'), '2025-12-29');
  assert.strictEqual(isoWeekKey('2026-01-02'), '2025-12-29');
  assert.strictEqual(isoWeekKey('2026-01-05'), '2026-01-05');
});

test('formatPeriodLabel : formate chaque granularité sans plantage', () => {
  assert.strictEqual(formatPeriodLabel('day', '2026-06-14'), new Date('2026-06-14T00:00:00Z').toLocaleDateString('fr-FR'));
  assert.strictEqual(formatPeriodLabel('week', '2026-06-08'), `sem. du ${new Date('2026-06-08T00:00:00Z').toLocaleDateString('fr-FR')}`);
  assert.strictEqual(formatPeriodLabel('month', '2026-06'), new Date(Date.UTC(2026, 5, 1)).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }));
  assert.strictEqual(formatPeriodLabel('year', '2026'), '2026');
});

test('formatDuration : null reste null (jamais 0 ni NaN)', () => {
  assert.strictEqual(formatDuration(null), null);
  assert.strictEqual(formatDuration(3600), '1 h 00');
  assert.strictEqual(formatDuration(90), '2 min');
  // Fiche et Mes traces : même fonction, même forme (« 1h39 » / « 1 h 40 », #1106).
  assert.strictEqual(formatDuration(5980), '1 h 40');
  assert.strictEqual(formatDuration(3599), '1 h 00');
});

test('computeAwards : agrège correctement par jour/semaine/mois/année, temps ignoré quand null', () => {
  const daily = [
    day('2026-06-01', 30, 200, 3600),
    day('2026-06-02', 50, 400), // pas de durée connue ce jour-là
    day('2026-07-10', 10, 50, 900),
  ];
  const best = computeAwards(daily);
  assert.strictEqual(best.day.distance.distanceKm, 50);
  assert.strictEqual(best.month.distance.key, '2026-06');
  assert.strictEqual(Math.round(best.month.distance.distanceKm), 80);
  // Le mois de juin n'a qu'un seul jour avec une durée connue (3600 s) —
  // la somme du bucket doit valoir 3600, jamais 3600 + 0 confondu avec une
  // vraie mesure à 0 pour le 02/06.
  assert.strictEqual(best.month.time.key, '2026-06');
  assert.strictEqual(best.month.time.elapsedTimeS, 3600);
  assert.strictEqual(best.year.distance.key, '2026');
  assert.strictEqual(Math.round(best.year.distance.distanceKm), 90);
});

test('computeAwards : aucun jour horodaté → record de temps absent (null), jamais 0', () => {
  const daily = [day('2026-06-01', 30, 200), day('2026-06-02', 50, 400)];
  const best = computeAwards(daily);
  assert.strictEqual(best.day.time, null);
  assert.strictEqual(best.week.time, null);
});

// Trouvaille de relecture adverse (18/09/2026) : total cumulé nul (traces
// dégénérées arrondies à 0,0 km sur au moins 2 jours) faisait diviser par
// zéro dans y(v) = v/total → NaN injecté tel quel dans les coordonnées du
// path SVG, silencieusement (aucune exception JS, aucun message).
test('buildCumulativeChart : distance cumulée nulle → message, jamais de NaN dans le SVG', () => {
  const daily = [day('2026-06-01', 0, 0, 100), day('2026-06-02', 0, 0, 100)];
  const svg = buildCumulativeChart(daily, 700, 160);
  assert.ok(!svg.includes('NaN'), `pas de NaN dans le SVG : ${svg}`);
  assert.ok(!svg.includes('<svg'), 'message de repli affiché plutôt qu\'un graphique cassé');
});

test('buildCumulativeChart : cas normal (distance croissante) → SVG valide, pas de NaN', () => {
  const daily = [day('2026-06-01', 10, 0, 100), day('2026-06-02', 20, 0, 100), day('2026-06-05', 5, 0, 100)];
  const svg = buildCumulativeChart(daily, 700, 160);
  assert.ok(svg.includes('<svg'));
  assert.ok(!svg.includes('NaN'));
});

test('buildCumulativeChart : moins de 2 jours → message de repli, pas de plantage', () => {
  assert.ok(!buildCumulativeChart([], 700, 160).includes('<svg'));
  assert.ok(!buildCumulativeChart([day('2026-06-01', 10, 0)], 700, 160).includes('<svg'));
});

test('buildWeeklyBarChart : semaines sans sortie insérées à 0, jamais de NaN, jamais de plantage sur un total nul', () => {
  const daily = [day('2026-06-01', 10, 0, 100), day('2026-06-22', 20, 0, 100)]; // 3 semaines d'écart
  const svg = buildWeeklyBarChart(daily, 700, 160);
  assert.ok(svg.includes('<svg'));
  assert.ok(!svg.includes('NaN'));

  const zeroSvg = buildWeeklyBarChart([day('2026-06-01', 0, 0), day('2026-06-08', 0, 0)], 700, 160);
  assert.ok(!zeroSvg.includes('NaN'), `pas de NaN même à distance totale nulle : ${zeroSvg}`);
});

test('buildWeeklyBarChart : daily vide → message, pas de plantage', () => {
  assert.ok(!buildWeeklyBarChart([], 700, 160).includes('<svg'));
});

test('heatmapColor : niveau 0 distinct des niveaux actifs, intensité croissante et monotone de 1 à 4', () => {
  const zero = heatmapColor(0);
  const levels = [1, 2, 3, 4].map(heatmapColor);
  assert.notStrictEqual(zero, levels[0], 'le niveau "aucune sortie" doit être visuellement distinct du niveau actif le plus faible');
  // Luminosité (somme RGB) strictement décroissante : clair (faible activité) → foncé (forte activité).
  const luminance = (hex) => hex.slice(1).match(/../g).reduce((sum, h) => sum + parseInt(h, 16), 0);
  for (let i = 1; i < levels.length; i++) {
    assert.ok(luminance(levels[i]) < luminance(levels[i - 1]), `niveau ${i + 1} doit être plus foncé que le niveau ${i}`);
  }
});

test('buildCalendarHeatmap : daily vide → grille de 52 semaines toutes au niveau "aucune sortie", pas de plantage', () => {
  const svg = buildCalendarHeatmap([], { today: new Date('2026-09-21T00:00:00Z') });
  assert.ok(svg.includes('<svg'));
  assert.ok(!svg.includes('NaN'));
  assert.ok(svg.includes('aucune sortie'));
});

test('buildCalendarHeatmap : un jour connu apparaît avec sa distance dans l\'infobulle, jamais de case pour un jour futur', () => {
  const today = new Date('2026-09-21T00:00:00Z');
  const daily = [day('2026-09-15', 45.2, 300, 3600)];
  const svg = buildCalendarHeatmap(daily, { today, weeks: 4 });
  assert.ok(svg.includes('45,2 km'), `la distance du jour connu doit apparaître : ${svg}`);
  // Le dernier jour de la grille (dimanche de la semaine en cours) est le 2026-09-20
  // (dimanche) ou avant — jamais le 21 (aujourd'hui, un lundi) ni au-delà : la grille
  // s'arrête au lundi de la semaine courante inclus, jamais un jour futur.
  assert.ok(!svg.includes('22/09/2026') && !svg.includes('23/09/2026'), 'aucune case pour un jour après "today"');
});

test('buildCalendarHeatmap : distance totale nulle (toutes les sorties à 0 km) → jamais de division par zéro (NaN)', () => {
  const svg = buildCalendarHeatmap([day('2026-09-15', 0, 0, 0)], { today: new Date('2026-09-21T00:00:00Z'), weeks: 4 });
  assert.ok(!svg.includes('NaN'));
});

// Version 2.3 (#228) : choix de l'année et texte sans survol.
test('buildCalendarHeatmap : une année choisie va du 1er janvier au 31 décembre, intensité relative à elle seule', () => {
  const today = new Date('2026-09-21T00:00:00Z');
  const daily = [day('2025-05-03', 40, 0), day('2026-09-15', 400, 0)];
  const svg = buildCalendarHeatmap(daily, { year: 2025, today });
  assert.ok(svg.includes('01/01/2025') && svg.includes('31/12/2025'));
  assert.ok(!svg.includes('31/12/2024') && !svg.includes('/2026'));
  assert.ok(svg.includes(`fill="${heatmapColor(4)}"><title>03/05/2025`), 'le maximum est celui de l’année affichée');
  // Année en cours : rien après aujourd'hui.
  assert.ok(!buildCalendarHeatmap(daily, { year: 2026, today }).includes('22/09/2026'));
});

test('buildCalendarBlock : choix des années avec sorties, phrase de résumé, liste des jours, largeur fixe', () => {
  const today = new Date('2026-09-21T00:00:00Z');
  const daily = [day('2024-02-01', 10, 0), day('2025-05-03', 40, 0), day('2025-07-14', 90.5, 0)];
  const html = buildCalendarBlock(daily, { year: 2025, today });
  assert.deepStrictEqual([...html.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]), ['', '2025', '2024']);
  assert.ok(html.includes('<option value="2025" selected>'));
  assert.ok(html.includes('En 2025 : 2 jours avec sortie, 130,5 km ; la plus longue journée : 90,5 km le 14/07/2025.'), html);
  assert.ok(html.includes('<li>14/07/2025 : 90,5 km</li>') && !html.includes('<li>01/02/2024'));
  assert.match(html, /<svg[^>]* width="\d+"/, 'cases à taille fixe : le calendrier défile à 375 px');
  assert.match(html, /role="region"[^>]*tabindex="0"|tabindex="0"[^>]*role="region"/);
  const vide = buildCalendarBlock(daily, { today });
  assert.ok(vide.includes('Sur les 12 derniers mois : aucun jour avec sortie.'), vide);
});

test('calendrier : une sortie datée après aujourd’hui est montrée, sans largeur négative', () => {
  const today = new Date('2026-09-21T00:00:00Z');
  for (const date of ['2027-03-01', '2026-12-01']) {
    const html = buildCalendarBlock([day(date, 30, 0)], { year: Number(date.slice(0, 4)), today });
    assert.ok(html.includes('1 jour avec sortie'), `${date} : ${html.slice(0, 400)}`);
    assert.doesNotMatch(html, /(width|height|viewBox)="[^"]*-\d/);
    assert.ok(html.includes(`${date.slice(8)}/${date.slice(5, 7)}/${date.slice(0, 4)} : 30 km</title>`));
  }
});
