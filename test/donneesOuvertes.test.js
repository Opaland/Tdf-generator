'use strict';
// Données ouvertes (story 44.11, issue #775) : CSV et GeoJSON à
// télécharger, licence par fichier, rien du Dico du Tour.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const D = require('../pipeline/donneesOuvertes');
const { villesEtapes } = require('../pipeline/villesEtapes');

/** Lecteur CSV minimal (RFC 4180) : le contrôle ne réutilise pas l'écrivain. */
function lireCsv(texte) {
  const lignes = [];
  let ligne = [], c = '', dans = false;
  for (let i = 0; i < texte.length; i++) {
    const ch = texte[i];
    if (dans) {
      if (ch === '"' && texte[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') dans = false; else c += ch;
    } else if (ch === '"') dans = true;
    else if (ch === ',') { ligne.push(c); c = ''; } else if (ch === '\n') { ligne.push(c); lignes.push(ligne); ligne = []; c = ''; } else c += ch;
  }
  return lignes;
}

const fichier = (nom) => D.fichiers().find((f) => f.nom === nom);

test('fichiers : la liste déclarée, chacun avec licence, source et date', () => {
  assert.deepStrictEqual(D.fichiers().map((f) => f.nom),
    ['etapes.csv', 'villes-etapes.csv', 'villes-etapes.geojson', 'chiffres.csv', 'palmares.csv', 'victoires-pays.csv']);
  const m = D.manifeste();
  assert.ok(/Dico du Tour/.test(m.exclus));
  for (const f of m.fichiers) {
    assert.ok(/^CC( BY-SA 4\.0|0) /.test(f.licence), `${f.nom} : licence`);
    assert.ok(f.source && /^\d{4}-\d{2}-\d{2}$/.test(f.date), `${f.nom} : source et date`);
    assert.ok(f.titre && f.lignes > 0 && f.colonnes.length > 2, f.nom);
    assert.strictEqual(f.octets, Buffer.byteLength(fichier(f.nom).contenu));
    assert.strictEqual(f.contenu, undefined, 'le manifeste ne porte pas le contenu');
  }
});

test('rien du Dico du Tour : ni origine, ni colonne, ni fichier', () => {
  // Fichiers de pipeline/data réellement lus pour produire les fichiers,
  // relevés dans un processus neuf : aucun n'est une origine exclue, et
  // chacun est déclaré par un fichier publié.
  const { execFileSync } = require('child_process');
  const lus = JSON.parse(execFileSync(process.execPath, ['-e', `
    const fs = require('fs'); const lus = new Set(); const vrai = fs.readFileSync;
    fs.readFileSync = function (f, ...a) { if (String(f).includes('pipeline/data/')) lus.add(require('path').basename(String(f))); return vrai.call(this, f, ...a); };
    require('./pipeline/donneesOuvertes').manifeste();
    console.log(JSON.stringify([...lus]));`], { cwd: path.join(__dirname, '..'), encoding: 'utf8' }));
  assert.ok(lus.includes('stage_towns.json'), 'le relevé voit les lectures');
  for (const o of D.ORIGINES_EXCLUES) assert.ok(!lus.includes(o), `${o} est lu`);
  const declarees = new Set(D.fichiers().flatMap((f) => f.origines));
  // Lus au chargement des modules (editionPages et ses dépendances), sans
  // qu'aucune de leurs valeurs n'entre dans un fichier publié.
  const auChargement = ['historic_routes.json', 'known_cols.json', 'french_departments.json'];
  assert.deepStrictEqual(lus.filter((f) => !declarees.has(f) && !auChargement.includes(f)), [], 'fichier lu sans être déclaré');
  for (const f of D.fichiers()) {
    for (const o of f.origines) assert.ok(!D.ORIGINES_EXCLUES.includes(o), `${f.nom} dépend de ${o}`);
    assert.ok(f.origines.length > 0, `${f.nom} : origine déclarée`);
    assert.ok(!/passages|cols|itiner|trace/.test(f.nom), f.nom);
    for (const c of f.colonnes) assert.ok(!/^(cols?|cotes?|km|passages?|lieux)(_|$)/.test(c), `${f.nom} : colonne ${c}`);
  }
});

test('comptes : les lignes égalent celles des sources', () => {
  const towns = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'pipeline', 'data', 'stage_towns.json'), 'utf8'));
  const nEtapes = Object.values(towns.editions).reduce((t, e) => t + e.stages.length, 0);
  const etapes = lireCsv(fichier('etapes.csv').contenu);
  assert.strictEqual(etapes.length - 1, nEtapes);
  assert.ok(etapes.every((l) => l.length === etapes[0].length), 'même nombre de champs partout');
  const v = villesEtapes().villes;
  assert.strictEqual(lireCsv(fichier('villes-etapes.csv').contenu).length - 1, v.length);
  const geo = JSON.parse(fichier('villes-etapes.geojson').contenu);
  assert.strictEqual(geo.features.length, v.filter((x) => typeof x.lat === 'number' && typeof x.lon === 'number').length);
  assert.ok(geo.licence && geo.source && geo.date, 'le GeoJSON porte licence, source et date');
  for (const [nom, src] of [['chiffres.csv', 'chiffres_wikidata.json'], ['palmares.csv', 'palmares.json']]) {
    const s = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'pipeline', 'data', src), 'utf8'));
    assert.strictEqual(lireCsv(fichier(nom).contenu).length - 1, Object.keys(s.editions).length, nom);
  }
});

test('contenu : une étape et une ville connues, relues par un lecteur CSV', () => {
  const etapes = lireCsv(fichier('etapes.csv').contenu);
  const col = (n) => etapes[0].indexOf(n);
  const e = etapes.find((l) => l[col('edition')] === '1903' && l[col('etape')] === '1');
  assert.strictEqual(e[col('depart')], 'Paris');
  assert.strictEqual(e[col('arrivee')], 'Lyon');
  assert.strictEqual(e[col('distance_km')], '467');
  assert.ok(Math.abs(Number(e[col('arrivee_lat')]) - 45.76) < 0.05);
  // GeoJSON : longitude avant latitude.
  const geo = JSON.parse(fichier('villes-etapes.geojson').contenu);
  const pau = geo.features.find((f) => f.properties.id === 'pau-64');
  assert.ok(pau.geometry.coordinates[0] < 0 && pau.geometry.coordinates[1] > 43, 'Pau : [lon, lat]');
  // Place vacante : jamais comblée par le suivant.
  const pal = lireCsv(fichier('palmares.csv').contenu);
  const p = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'pipeline', 'data', 'palmares.json'), 'utf8'));
  const an = Object.keys(p.editions).find((y) => p.editions[y].vainqueur && p.editions[y].vainqueur.vacant);
  assert.ok(an, 'une édition au vainqueur vacant existe');
  assert.strictEqual(pal.find((l) => l[0] === an)[pal[0].indexOf('vainqueur')], 'vacant');
});

test('position douteuse : jamais de coordonnées publiées', () => {
  const towns = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'pipeline', 'data', 'stage_towns.json'), 'utf8'));
  let douteux = 0;
  for (const e of Object.values(towns.editions)) for (const s of e.stages) for (const p of [s.start, s.finish]) if (p && p.confidence === 'douteux') douteux++;
  assert.ok(douteux > 0, 'le jeu réel contient des positions douteuses');
  const etapes = lireCsv(fichier('etapes.csv').contenu);
  const col = (n) => etapes[0].indexOf(n);
  let vus = 0;
  for (const l of etapes.slice(1)) {
    for (const c of ['depart', 'arrivee']) {
      if (l[col(`${c}_confiance`)] !== 'douteux') continue;
      vus++;
      assert.strictEqual(l[col(`${c}_lat`)] + l[col(`${c}_lon`)], '', `${l[0]} étape ${l[3]}`);
      assert.ok(l[col(c)], 'le nom reste');
    }
  }
  assert.strictEqual(vus, douteux);
});

test('champ CSV : échappement, formule de tableur désarmée, nombres intacts', () => {
  assert.strictEqual(D.champ('a,b'), '"a,b"');
  assert.strictEqual(D.champ('dit "le Cannibale"'), '"dit ""le Cannibale"""');
  assert.strictEqual(D.champ('ligne\n2'), '"ligne\n2"');
  for (const s of ['=1+1', '+33', '-cmd', '@SUM(A1)', '\tx']) assert.strictEqual(D.champ(s)[0] === '"' ? D.champ(s)[1] : D.champ(s)[0], "'", s);
  assert.strictEqual(D.champ(-0.37), '-0.37', 'une longitude négative reste un nombre');
  assert.strictEqual(D.champ(null), '');
  assert.strictEqual(D.champ(undefined), '');
  assert.strictEqual(D.champ(NaN), '');
  assert.strictEqual(D.champ(0), '0');
  assert.deepStrictEqual(lireCsv(D.csv(['a', 'b'], [['x,y', 'z"'], [1, null]])), [['a', 'b'], ['x,y', 'z"'], ['1', '']]);
});

test('page Méthode : liste échappée, lien de téléchargement', () => {
  global.EF = { esc: (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') };
  const src = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'methode.js'), 'utf8');
  const EFMethode = new Function(`${src}; return EFMethode;`)();
  const h = EFMethode.telechargerHtml([{ nom: 'a b.csv', titre: '<b>x</b>', lignes: 2467, octets: 293013, licence: 'CC0 "x"', source: 'S', date: '2026-10-18' }], 'data/');
  assert.ok(h.includes('href="data/a%20b.csv" download'), h);
  assert.ok(h.includes('&lt;b&gt;x&lt;/b&gt;') && !h.includes('<b>'), 'titre échappé');
  assert.ok(h.includes('lue le 18/10/2026') && h.includes('293 ko, 2 467 lignes'.replace(' 467', '\u202f467')), h);
  assert.ok(h.includes('CC0 &quot;x&quot;'), 'licence échappée');
  assert.ok(EFMethode.telechargerHtml([{ nom: 'v.geojson', lignes: 3, octets: 10 }], 'data/').includes('3 points'));
  assert.strictEqual(EFMethode.taille(1.5e6), '1,5 Mo');
  assert.strictEqual(EFMethode.taille(12), '1 ko');
  assert.strictEqual(EFMethode.dateFr('n/a'), '');
  delete global.EF;
});
