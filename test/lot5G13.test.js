'use strict';
// Lot 5 : relief d'un tracé reconstitué (#182) et retours mineurs des
// personas (#1018). Hors ligne.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const EF = require('../frontend/common.js');
global.EF = EF;
const E = require('../frontend/edition.js');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', 'frontend', f), 'utf8');
const etape = (genere) => ({ official_distance_km: 217, generated_distance_km: genere, checks: { items: [] } });

test('#182 : hors tolérance sans être « peu fiable », côtes et dénivelé sont dits ceux du tracé', () => {
  const h = EF.reliefTraceHtml(etape(254.6)); // 1992/10 : +17,3 %
  assert.match(h, /Côtes et dénivelé/);
  assert.match(h, /pas forcément ceux de l'étape courue/);
  assert.strictEqual(EF.reliefTraceHtml(etape(220)), '', 'dans la tolérance de 5 %');
  assert.strictEqual(EF.reliefTraceHtml(etape(300)), '', 'déjà dit par « Tracé peu fiable »');
  assert.strictEqual(EF.reliefTraceHtml({ generated_distance_km: 254.6 }), '', 'sans distance officielle');
  assert.strictEqual(EF.reliefTraceHtml(null), '');
  assert.match(lire('stage.js'), /EF\.reliefTraceHtml\(st\)/);
});
