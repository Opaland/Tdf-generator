'use strict';
// Audit du 28/12 : issues #1040, #1041 et #1043.
const test = require('node:test');
const assert = require('node:assert');
const { notesPubliques } = require('../pipeline/notesPubliques');
const { assainirChecks } = require('../pipeline/checks');
const { kmDepuisEchantillons } = require('../pipeline/kmanalysis');

test('#1040 : les km sont recalculés depuis les échantillons, le cumul suit le D+', () => {
  const samples = Array.from({ length: 41 }, (_, i) => ({ dist_m: i * 250, ele_raw_m: 100 + i * 5, ele_smooth_m: 100 + i * 5 }));
  const vieux = [{ km: 1, ele_end_m: 0, cum_ascent_m: 1 }];
  const l = kmDepuisEchantillons(7, samples, vieux);
  assert.strictEqual(l.length, 10);
  assert.strictEqual(l[9].cum_ascent_m, 200);
  assert.deepStrictEqual(Object.keys(l[0]), ['stage_id', 'km', 'ele_start_m', 'ele_end_m', 'avg_gradient', 'max_gradient_100m', 'ascent_m', 'cum_ascent_m']);
  // Une altitude manquante : on garde les lignes stockées plutôt que de compter 0 m.
  assert.strictEqual(kmDepuisEchantillons(7, [...samples, { dist_m: 10250, ele_smooth_m: null }], vieux), vieux);
});

test('#1041 : les notes de développement ne sont pas publiées, les autres restent', () => {
  assert.strictEqual(notesPubliques('Grand Départ à Barcelone. La fixture hors-ligne 2026 fournit les 21 étapes. Arrivée à Paris.'),
    'Grand Départ à Barcelone. Arrivée à Paris.');
  assert.strictEqual(notesPubliques('À importer en ligne pour un tracé certifié.'), null);
  assert.strictEqual(notesPubliques(null), null);
});

test('#1043 : le contrôle stocké n\'affirme plus de géographie ni ne nomme de fichier', () => {
  const c = { items: [{ id: 'distance', detail: 'reconstitution quasi nulle (4,6 km pour 155,3 km officiels) — Mulhouse et Le Markstein sont deux communes distinctes mais proches (4.6 km à vol d\'oiseau), pas un circuit : …' },
    { id: 'x', detail: 'profil curé — voir historic_routes.json' }] };
  const d = assainirChecks(c).items.map((i) => i.detail);
  assert.match(d[0], /^reconstitution quasi nulle \(4,6 km pour 155,3 km officiels\)/);
  assert.doesNotMatch(d[0], /communes distinctes/);
  assert.doesNotMatch(d[1], /historic_routes/);
  assert.strictEqual(assainirChecks(null), null);
});
