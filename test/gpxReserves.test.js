'use strict';
// Issue #1123 : le GPX d'une étape transcrite emporte les réserves que la
// page affiche (circuit non tracé, tronçons incertains, lieux non placés,
// km approchés).
const { test } = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');
global.EF = EF;
const EFTrace = require('../frontend/trace.js');
const T = require('../pipeline/traces');
const { editionPage } = require('../pipeline/editionPages');

test('GPX de 1976/16 : réserves dans la description, « ≈ » devant les km approchés, XML équilibré', () => {
  const s = editionPage(1976).stages.find((x) => x.key === '16');
  const fichier = T.lireFichier(1976);
  const t = fichier.etapes['16'];
  const g = EFTrace.gpx(1976, s, t, fichier.pas_alt_m);
  const desc = g.match(/<metadata><name>[^<]*<\/name><desc>([^<]*)<\/desc>/)[1];
  assert.match(desc, /Le circuit final \(à partir du km [\d,]+\) n&apos;est pas tracé/);
  assert.match(desc, /2 tronçons incertains sur 17 \(\d+ km/);
  assert.match(desc, /Tronçons incertains, en km du tracé : \d+ à \d+/);
  const absents = s.points.filter((p) => !p.placed);
  assert.ok(absents.length, 'la page a des lieux non placés');
  for (const p of absents) assert.ok(desc.includes(EFTrace.xml(p.label)), p.label);
  const exact = t.lieux.map((i) => s.points[i]).find((p) => p.km_printed);
  assert.ok(g.includes(`<desc>km ${EF.dec(exact.km)} au profil`));
  for (const b of ['gpx', 'metadata', 'trk', 'trkseg', 'name', 'desc', 'wpt', 'trkpt']) {
    assert.strictEqual((g.match(new RegExp(`<${b}[ >]`, 'g')) || []).length, (g.match(new RegExp(`</${b}>|<${b}[^>]*/>`, 'g')) || []).length, b);
  }
  assert.doesNotMatch(g, /&(?!amp;|lt;|gt;|quot;|apos;)/);
});

test('plages de tronçons incertains : voisins réunis', () => {
  const t = { rangs: [0, 1, 2, 3, 4], lieux: [0, 1, 2, 3, 4], lieux_km: [0, 10, 20, 30, 40], etats: '2202' };
  assert.strictEqual(EFTrace.plagesIncertaines(t, []), '0 à 20, 30 à 40');
});

test('GPX : « ≈ » devant le km d’un point de passage non imprimé', () => {
  for (const annee of [1976, 1977, 1978, 1975]) {
    const fichier = T.lireFichier(annee);
    for (const s of editionPage(annee).stages) {
      const t = fichier && fichier.etapes[s.key];
      if (!EFTrace.valide(t)) continue;
      const p = t.lieux.map((i) => s.points[i]).find((x) => x && !x.km_printed && Number.isFinite(x.lat));
      if (!p) continue;
      assert.ok(EFTrace.gpx(annee, s, t, fichier.pas_alt_m).includes(`<desc>km ≈ ${EF.dec(p.km)} au profil`), `${annee}/${s.key}`);
      return;
    }
  }
  assert.fail('aucun km approché trouvé');
});
