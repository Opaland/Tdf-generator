'use strict';
// stageRow() (frontend/archives.js) plantait silencieusement toute la liste
// Archives dès qu'une étape reconstituait 0 km (ville de départ = ville
// d'arrivée, aucun waypoint intermédiaire curé — motif réel présent dans
// pipeline/data/historic_routes.json, ex. 1975 étape 22 Paris → Paris).
// EF.distanceDelta() (frontend/common.js) renvoie null pour
// generated_distance_km === 0 (valeur falsy), pas seulement quand la donnée
// manque. stageRow() ne revérifiait pas `delta != null` avant d'appeler
// EF.formatDelta(delta) — contrairement aux 3 autres appelants
// (frontend/stage.js, frontend/tourmap.js) — donc `delta.toFixed(1)` sur
// `null` plantait. runLoadEditions() (frontend/archives.js) n'a pas de
// try/catch par itération : l'exception interrompait la boucle avant
// d'ajouter l'édition en cours ni les suivantes au DOM, tronquant la liste
// sans aucun message d'erreur visible. Trouvaille croisée développeur+QA de
// l'agent revue-personas.
//
// stageRow est require()-able côté test grâce à la garde `typeof module`
// déjà en place (même schéma que pollWhileGenerating — voir
// test/archivesPoll.test.js). Implémentations fidèles de
// distanceDelta/formatDelta/stateBadge/esc (copiées de frontend/common.js)
// plutôt que des stubs simplifiés, pour que le test exerce le vrai contrat
// entre les deux fichiers plutôt qu'une version édulcorée.

const { test } = require('node:test');
const assert = require('node:assert');

global.EF = { day: (v) => { const m = typeof v === 'string' && v.match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}/${m[2]}/${m[1]}` : v; }, dec: (v) => (v == null ? v : String(v).replace('.', ',')),
  qs: () => null,
  esc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
  distanceDelta(officialKm, generatedKm) {
    if (!officialKm || !generatedKm) return null;
    return ((generatedKm - officialKm) / officialKm) * 100;
  },
  sansParcours: require('../frontend/common.js').sansParcours,
  ecartFort: require('../frontend/common.js').ecartFort,
  formatDelta(delta) {
    return `${delta >= 0 ? '+' : ''}${delta.toFixed(1).replace('.', ',')} %`;
  },
  stateBadge(state) {
    const labels = { done: 'générée', generating: 'génération…', error: 'erreur', draft: 'brouillon' };
    return `<span class="badge ${state}">${labels[state] || state}</span>`;
  },
};

const { stageRow, miniSiteLink } = require('../frontend/archives.js');

function baseStage(overrides) {
  return {
    id: 1, name: 'Étape 1 : Lille → Lille', date: '2025-07-05', stage_type: 'plaine',
    official_distance_km: 184.9, generated_distance_km: 172.3, state: 'done',
    is_curated: false, ...overrides,
  };
}

test('stageRow() : distance reconstituée à 0 km (motif réel — ville départ = arrivée) → pas d\'exception, « non reconstitué » et non « 0 km » (issue #982)', () => {
  const s = baseStage({ generated_distance_km: 0 });
  assert.doesNotThrow(() => stageRow(s));
  const html = stageRow(s);
  assert.match(html, />non reconstitué</);
  assert.match(html, />184,9 km</, 'la distance officielle reste');
  assert.doesNotMatch(html, />0 km/);
  assert.doesNotMatch(html, /NaN|undefined|null/);
});

test('stageRow() : cas nominal — distance et écart tous deux affichés', () => {
  const html = stageRow(baseStage());
  assert.match(html, />172,3 km/);
  assert.match(html, />184,9 km</, "distance officielle à la virgule aussi (35.19)");
  assert.match(html, /<td>05\/07\/2025<\/td>/, 'date en JJ/MM/AAAA (35.21)');
  assert.match(html, /-6,8 %/, 'écart calculé et affiché normalement quand les deux distances sont non nulles');
});

test('stageRow() : aucune distance reconstituée (étape non générée) → tiret, pas d\'exception', () => {
  const html = stageRow(baseStage({ generated_distance_km: null, state: 'draft' }));
  assert.doesNotThrow(() => stageRow(baseStage({ generated_distance_km: null, state: 'draft' })));
  assert.match(html, /—/);
});

// Story 41.5 (issue #623) : sur le site public, ni bouton de génération (qui
// écrit), ni lien vers /api — le mini-site pré-construit s'il existe.
test('stageRow() : site public (EF_STATIC) → aucun bouton de génération', () => {
  assert.match(stageRow(baseStage()), /data-gen="1"/, 'version locale : bouton présent');
  global.window = { EF_STATIC: true };
  try {
    assert.doesNotMatch(stageRow(baseStage()), /data-gen=/);
    assert.doesNotMatch(stageRow(baseStage({ state: 'draft' })), /data-gen=/);
  } finally {
    delete global.window;
  }
});

test('miniSiteLink() : route /api en local, fichier pré-construit ou rien sur le site public', () => {
  assert.match(miniSiteLink(5, null), /href="\/api\/editions\/5\/export\.html"/);
  assert.match(miniSiteLink(5, { 5: 'tour-1903-5.html' }), /href="tour-1903-5\.html"/);
  assert.strictEqual(miniSiteLink(6, { 5: 'tour-1903-5.html' }), '');
  assert.strictEqual(miniSiteLink(5, { 5: 'javascript:alert(1)' }), '', 'nom de fichier hors motif refusé');
});
