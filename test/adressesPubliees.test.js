'use strict';
// #1175 : ajouter une édition ne doit casser aucune adresse déjà publiée.
// On compare les identifiants avec et sans les éditions ajoutées depuis : les
// trois (avant la 2.6.0), 1949 seule (avant la 2.8.0), 1948 seule (avant la
// 2.9.0), 1947 seule (avant la 2.10.0).
const { test } = require('node:test');
const assert = require('node:assert');
const ep = require('../pipeline/editionPages');
const { communes } = require('../pipeline/textes');
const { villesEtapes } = require('../pipeline/villesEtapes');
const { lieuxAvecPage } = require('../pipeline/pagesLisibles');
const { pagesLieuxAnciennes, pagesPartage } = require('../pipeline/partage');

const tout = ep.readEditions();
const sansAnnees = (...annees) => Object.fromEntries(Object.entries(tout).filter(([y]) => !annees.includes(y)));
const AVANT = [['1947', '1948', '1949', '1950'], ['1949'], ['1948'], ['1947']];
const villes = villesEtapes();
const lieux = (editions) => {
  const idx = ep.passagesIndex(editions);
  return lieuxAvecPage(idx, communes(idx).ids, villes && villes.villes);
};
const passages = (l) => l.place[4].map((x) => `${x[0]}/${x[1]}/${x[2]}`);

for (const ajout of AVANT) test(`pages de lieu : chaque adresse publiée sans ${ajout.join(' ni ')} mène encore aux mêmes passages`, () => {
  const sans = sansAnnees(...ajout);
  const apres = lieux(tout);
  const parId = new Map(apres.map((l) => [l.id, l]));
  const redirigees = new Map(pagesLieuxAnciennes({ lieux: apres, site: 'https://exemple.test' })
    .map((pg) => [pg.chemin, pg]));
  const { anciens } = require('../pipeline/data/lieux_alias.json');
  const perdues = [];
  for (const l of lieux(sans)) {
    let cible = parId.get(l.id);
    if (!cible) {
      const pg = redirigees.get(`partage/lieu-${encodeURIComponent(l.id)}.html`);
      if (pg) {
        assert.ok(pg.ancienne, l.id);
        assert.ok(pg.html.includes(`url=../partage/lieu-${encodeURIComponent(anciens[l.id])}.html`), l.id);
        cible = parId.get(anciens[l.id]);
      }
    }
    const la = new Set(cible ? passages(cible) : []);
    if (!passages(l).every((p) => la.has(p))) perdues.push(l.id);
  }
  assert.deepStrictEqual(perdues, []);
});

for (const ajout of AVANT) test(`fiches de col : chaque identifiant publié sans ${ajout.join(' ni ')} mène encore à ses passages`, () => {
  const sans = sansAnnees(...ajout);
  const EFCol = require('../frontend/col.js');
  const apres = ep.colsIndex(tout).cols;
  const perdus = [];
  for (const c of ep.colsIndex(sans).cols) {
    for (const id of [c.id, ...(c.alias || [])]) {
      const x = EFCol.trouver(apres, id);
      const la = new Set(x ? x.col.passages.map((p) => `${p.year}/${p.stage}/${p.km}`) : []);
      if (!c.passages.every((p) => la.has(`${p.year}/${p.stage}/${p.km}`))) perdus.push(id);
    }
  }
  assert.deepStrictEqual(perdus, []);
  const pages = pagesPartage({ editions: [], cols: apres, site: 'https://exemple.test' });
  assert.ok(pages.some((p) => p.chemin === 'partage/col-col-bataille.html' && p.ancienne));
});

// Story 33.44 (#1197) : la comparaison ci-dessus ne voit pas une adresse perdue
// par un point ajouté dans une édition à profil. La liste versionnée, si.
const { adressesServies, lireListe, comparer } = require('../scripts/adresses-publiees');

test('aucune adresse publiée de lieu, col ou ville-étape ne disparaît', () => {
  const { nouvelles, perdues } = comparer(lireListe(), adressesServies());
  assert.deepStrictEqual(perdues, [], 'adresses à rediriger (lieux_alias.json ou cols_alias.json) ; seule une ligne absente de la liste sur origin/main, jamais publiée, peut en être retirée');
  assert.deepStrictEqual(nouvelles, [], 'adresses nouvelles : lancer node scripts/adresses-publiees.js');
});

test('la liste de référence ne fait que grandir', () => {
  assert.deepStrictEqual(comparer(['col/a', 'lieu/b'], new Set(['lieu/b', 'ville/c'])),
    { liste: ['col/a', 'lieu/b', 'ville/c'], nouvelles: ['ville/c'], perdues: ['col/a'] });
});

test('ville-étape : un ancien identifiant mène à sa fiche, celle qui porte sa venue', () => {
  const EFVilles = require('../frontend/villes.js');
  const toutes = villesEtapes().villes;
  const v = EFVilles.trouver(toutes, 'pal-andorra');
  assert.strictEqual(v && v.id, 'andorra');
  assert.ok(v.etapes.some((e) => e.annee === 1993 && e.etape === 15 && e.role === 'arrivée'));
  assert.strictEqual(EFVilles.trouver(toutes, 'andorra'), v);
  assert.strictEqual(EFVilles.trouver(toutes, 'inconnue'), undefined);
});
