'use strict';
// Données ouvertes (story 44.11, issue #775) : CSV et GeoJSON à
// télécharger, licence par fichier, rien du Dico du Tour.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const D = require('../pipeline/donneesOuvertes');
const { villesEtapes } = require('../pipeline/villesEtapes');
const { nomLieu } = require('../pipeline/affichage');

/** Nom d'un fichier de pipeline/data lu, ou null. Sous Windows, le chemin
 * porte des « \\ » (path.join). Autonome : recopiée dans un autre processus. */
function donneeLue(chemin) {
  const p = String(chemin).replace(/\\/g, '/');
  return p.includes('pipeline/data/') ? p.slice(p.lastIndexOf('/') + 1) : null;
}

test('relevé des données lues : chemins POSIX et Windows', () => {
  assert.strictEqual(donneeLue('/d/pipeline/data/stage_towns.json'), 'stage_towns.json');
  assert.strictEqual(donneeLue('C:\\Users\\X Y\\d\\pipeline\\data\\stage_towns.json'), 'stage_towns.json');
  assert.strictEqual(donneeLue('C:\\d\\package.json'), null);
});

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
    ['etapes.csv', 'villes-etapes.csv', 'villes-etapes.geojson', 'chiffres.csv', 'palmares.csv', 'victoires-pays.csv', 'vainqueurs-etapes.csv']);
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
    ${donneeLue}
    fs.readFileSync = function (f, ...a) { const n = donneeLue(f); if (n) lus.add(n); return vrai.call(this, f, ...a); };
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
  }
  // Colonnes : la liste exacte, pour qu'une colonne nouvelle soit un choix écrit ici.
  assert.deepStrictEqual(Object.fromEntries(D.fichiers().map((f) => [f.nom, f.colonnes.join(' ')])), {
    'etapes.csv': 'edition ordre annee categorie etape prologue date distance_km depart depart_lat depart_lon depart_confiance arrivee arrivee_lat arrivee_lon arrivee_confiance vainqueur victoire_retiree etape_cle',
    'villes-etapes.csv': 'id nom departement lat lon homonyme_ambigu departs arrivees accueils accueils_femmes premiere derniere',
    'villes-etapes.geojson': 'id nom departement homonyme_ambigu departs arrivees accueils accueils_femmes premiere derniere',
    'chiffres.csv': 'annee wikidata distance_km partants arrivants grand_depart grand_depart_pays',
    'palmares.csv': 'annee wikidata vainqueur vainqueur_wikidata deuxieme deuxieme_wikidata troisieme troisieme_wikidata montagne montagne_wikidata points points_wikidata jeune jeune_wikidata',
    'vainqueurs-etapes.csv': 'annee etape prologue coureur wikidata etape_cle',
    'victoires-pays.csv': 'pays wikidata total annees_1900 annees_1910 annees_1920 annees_1930 annees_1940 annees_1950 annees_1960 annees_1970 annees_1980 annees_1990 annees_2000 annees_2010 annees_2020',
  });
});

test('position corrigée d’après un profil : pas de coordonnées', () => {
  const towns = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'pipeline', 'data', 'stage_towns.json'), 'utf8'));
  const etapes = lireCsv(fichier('etapes.csv').contenu);
  const col = (n) => etapes[0].indexOf(n);
  const retenues = [];
  for (const [cle, e] of Object.entries(towns.editions)) {
    e.stages.forEach((s, i) => {
      for (const [c, p] of [['depart', s.start], ['arrivee', s.finish]]) {
        if (!p || !p.note || !/dico|profil/i.test(p.note)) continue;
        assert.ok(D.retenue(p));
        retenues.push(p);
        const l = etapes.find((x) => x[col('edition')] === cle && x[col('ordre')] === String(i + 1));
        assert.strictEqual(l[col(`${c}_lat`)] + l[col(`${c}_lon`)], '', `${cle}/${s.number} ${c}`);
        assert.strictEqual(l[col(`${c}_confiance`)], 'non publiee');
        assert.strictEqual(l[col(c)], nomLieu(p.label), 'le nom, lui, vient de Wikipédia');
      }
    });
  }
  assert.strictEqual(retenues.length, 8, 'Vassivière ×4, Eurotunnel ×1, Serre Chevalier (Villeneuve) ×2, Pal ×1');
  // Toute autre note qui nomme un itinéraire transcrit est connue : Andorre,
  // fondée sur Wikipédia et Wikidata (voir donneesOuvertes.js), et le Parc
  // des Princes de l'arrivée 1950, point OpenStreetMap du stade déjà publié
  // pour les éditions suivantes : l'itinéraire n'en donne que le nom. De même
  // le Stadium de Toulouse, arrivée 1948 : point OpenStreetMap ; et, en 1947,
  // le Croisé-Laroche (Lille) et le parc de
  // Lescure (Bordeaux, 1947 et 1949), nommés par l’itinéraire seul.
  const autres = new Set();
  for (const e of Object.values(towns.editions)) for (const s of e.stages) for (const p of [s.start, s.finish]) if (p && p.note && /stage_itin|itin[eé]raire/i.test(p.note) && !D.retenue(p)) autres.add(p.label);
  assert.deepStrictEqual([...autres].sort(), ['Andorra', 'Bordeaux', 'Lille', 'Paris', 'Toulouse']);
  // Deux arrivées à Bordeaux, à ne pas confondre : en 1947 le « Parc des
  // sports » est identifié à Lescure (hypothèse), en 1949 la page de
  // l'itinéraire nomme le stade.
  const arrivee = (an, n) => towns.editions[an].stages.find((s) => String(s.number) === n).finish;
  const overrides = require('../pipeline/data/stage_towns_overrides.json').occurrences;
  for (const cle of ['1947/16/finish', '1949/8/finish']) {
    const [an, n] = cle.split('/');
    assert.strictEqual(arrivee(an, n).note, overrides[cle].note, cle);
  }
  assert.strictEqual(overrides['1947/16/finish'].hypothese, true);
  assert.ok(!('hypothese' in overrides['1949/8/finish']));
  assert.ok(!D.retenue({ note: 'ville (Nominatim boundary/city)' }) && !D.retenue({}) && !D.retenue(null));
  // Ces coordonnées ne sortent dans aucun fichier, villes comprises.
  const tout = D.fichiers().map((f) => f.contenu).join('\n');
  for (const p of retenues) {
    assert.ok(!tout.includes(String(p.lat)) && !tout.includes(String(p.lon)), `${p.label} : ${p.lat}, ${p.lon}`);
  }
  // (edition, ordre) : une seule ligne.
  const cles = etapes.slice(1).map((l) => `${l[col('edition')]}/${l[col('ordre')]}`);
  assert.strictEqual(new Set(cles).size, cles.length);
});

test('comptes : les lignes égalent celles des sources', () => {
  const towns = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'pipeline', 'data', 'stage_towns.json'), 'utf8'));
  const nEtapes = Object.values(towns.editions).reduce((t, e) => t + e.stages.length, 0);
  const etapes = lireCsv(fichier('etapes.csv').contenu);
  assert.strictEqual(etapes.length - 1, nEtapes);
  assert.ok(etapes.every((l) => l.length === etapes[0].length), 'même nombre de champs partout');
  const v = villesEtapes().villes;
  const villes = lireCsv(fichier('villes-etapes.csv').contenu);
  assert.strictEqual(villes.length - 1, v.length);
  // GeoJSON : les villes du CSV qui ont des coordonnées — deux de moins que
  // sur le site (Lac de Vassivière, Eurotunnel : position non publiée).
  const geo = JSON.parse(fichier('villes-etapes.geojson').contenu);
  const situees = villes.slice(1).filter((l) => l[villes[0].indexOf('lat')] !== '').length;
  assert.strictEqual(geo.features.length, situees);
  assert.strictEqual(situees, v.filter((x) => typeof x.lat === 'number' && typeof x.lon === 'number').length - 2);
  assert.ok(geo.note.includes(`${v.length - situees} villes sans coordonnées`), geo.note);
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
  assert.strictEqual(e[col('depart')], 'Montgeron');
  assert.strictEqual(e[col('arrivee')], 'Lyon');
  assert.strictEqual(e[col('distance_km')], '467');
  assert.strictEqual(e[col('vainqueur')], 'Maurice Garin (FRA)');
  assert.strictEqual(e[col('ordre')], '1');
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
  const h = EFMethode.telechargerHtml([{ nom: 'a b.csv', titre: '<b>x</b>', lignes: 2467, octets: 293013, licence: 'CC0 "x"', source: 'S<i>', note: 'N<u>', date: '2026-10-18' }], 'data/');
  assert.ok(h.includes('href="data/a%20b.csv" download'), h);
  assert.ok(h.includes('&lt;b&gt;x&lt;/b&gt;') && !h.includes('<b>'), 'titre échappé');
  assert.ok(h.includes('lue le 18/10/2026') && h.includes('293 ko, 2 467 lignes'.replace(' 467', '\u202f467')), h);
  assert.ok(h.includes('CC0 &quot;x&quot;') && h.includes('S&lt;i&gt;') && h.includes('N&lt;u&gt;') && !/<[iu]>/.test(h), 'licence, source et note échappées');
  assert.ok(EFMethode.telechargerHtml([{ nom: 'v.geojson', lignes: 3, octets: 10 }], 'data/').includes('3 points'));
  assert.strictEqual(EFMethode.taille(1.5e6), '1,5 Mo');
  assert.strictEqual(EFMethode.taille(12), '1 ko');
  assert.strictEqual(EFMethode.dateFr('n/a'), '');
  delete global.EF;
});

test('etapes.csv : victoire retirée dite, comme sur la page d’édition (issue #965)', () => {
  const D = require('../pipeline/donneesOuvertes');
  const { editionPage } = require('../pipeline/editionPages');
  const f = D.fichiers().find((x) => x.nom === 'etapes.csv');
  const l = lireCsv(f.contenu);
  const col = (n) => l[0].indexOf(n);
  // Colonnes ajoutées à la fin (issue #1125) : les anciennes ne bougent pas.
  assert.deepStrictEqual(l[0].slice(-2), ['victoire_retiree', 'etape_cle']);
  const lignes = l.slice(1);
  assert.ok(lignes.every((x) => x[col('victoire_retiree')] === '0' || x[col('victoire_retiree')] === '1'));
  const marquees = lignes.filter((x) => x[col('victoire_retiree')] === '1');
  // Armstrong : ses victoires de 1999 à 2005 marquées, celles de 1993 et 1995 non.
  const arm = lignes.filter((x) => /Armstrong/.test(x[col('vainqueur')]));
  assert.deepStrictEqual(arm.filter((x) => x[col('victoire_retiree')] === '0').map((x) => `${x[col('annee')]}/${x[col('etape')]}`), ['1993/8', '1995/18']);
  assert.ok(arm.length >= 20 && marquees.length >= arm.length - 2 && marquees.length <= 31, `${arm.length} / ${marquees.length}`);
  assert.ok(marquees.every((x) => x[col('categorie')] === 'hommes'));
  // Même verdict que la page d'édition, étape par étape, sur une édition transcrite.
  const p = editionPage(1999);
  if (p) {
    for (const s of p.stages) {
      const ligne = lignes.find((x) => x[col('edition')] === '1999' && x[col('etape')] === String(s.key));
      if (ligne && s.vainqueur) assert.strictEqual(ligne[col('victoire_retiree')], s.vainqueur.retiree ? '1' : '0', `1999/${s.key}`);
    }
  }
  // Aucune demi-étape parmi les victoires retirées : la clé « année/numéro » suffit.
  const vp = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'pipeline', 'data', 'victoires_pays.json'), 'utf8'));
  assert.ok(vp.exclues.filter((x) => x.motif === 'dechue').every((x) => /^(prologue|étape \d+)$/.test(x.etape)));
  assert.strictEqual(D.victoiresRetirees(vp).get('1999/0'), 'Lance Armstrong');
  // Fonction pure : cellule du reclassé non marquée, cellule vide marquée, Tour Femmes jamais.
  const t = D.etapes({ editions: {
    2010: { category: 'hommes', stages: [{ number: 1, winner: 'Déchu Un (USA)' }, { number: 2, winner: 'Reclassé Deux (FRA)' }, { number: 3, winner: 'no winner' }, { number: 4, winner: 'Propre Quatre (BEL)' }] },
    '2010-femmes': { category: 'femmes', stages: [{ number: 1, winner: 'Déchu Un (USA)' }] },
  } }, new Map([['2010/1', 'Déchu Un'], ['2010/2', 'Déchu Deux'], ['2010/3', 'Déchu Trois']]));
  assert.deepStrictEqual(t.lignes.map((x) => x[t.colonnes.indexOf('victoire_retiree')]), [1, 0, 1, 0, 0]);
  assert.match(f.note, /victoire_retiree vaut 1/);
  assert.ok(f.origines.includes('victoires_pays.json'));
});

test('Télécharger : licences et sources en liens https, texte échappé', () => {
  const D = require('../pipeline/donneesOuvertes');
  for (const f of D.manifeste().fichiers) {
    assert.ok(f.liens.length >= 2, f.nom);
    assert.ok(f.liens.every((x) => /^https:\/\/[a-z0-9.-]+\//.test(x.url) && x.texte), f.nom);
    // Chaque licence nommée a son lien.
    for (const [nom, hote] of [['CC BY-SA', 'creativecommons.org/licenses/by-sa'], ['CC0', 'creativecommons.org/publicdomain/zero'], ['ODbL', 'opendatacommons.org'], ['Licence Ouverte', 'data.gouv.fr/pages/legal/licences/etalab-2-0']]) {
      if (f.licence.includes(nom)) assert.ok(f.liens.some((x) => x.url.includes(hote)), `${f.nom} : ${nom}`);
    }
  }
  global.EF = { esc: (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') };
  const src = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'methode.js'), 'utf8');
  const EFMethode = new Function(`${src}; return EFMethode;`)();
  const h = EFMethode.liensHtml([{ texte: '<b>CC0</b>', url: 'https://creativecommons.org/publicdomain/zero/1.0/deed.fr' }, { texte: 'x', url: 'javascript:alert(1)' }, { texte: 'y', url: 'http://exemple.fr/' }, null, { url: 'https://a.b/' }]);
  assert.strictEqual(h, ' Textes des licences et sources : <a href="https://creativecommons.org/publicdomain/zero/1.0/deed.fr" rel="noopener">&lt;b&gt;CC0&lt;/b&gt;</a>.');
  assert.strictEqual(EFMethode.liensHtml(undefined), '');
  assert.match(EFMethode.telechargerHtml([{ nom: 'a.csv', lignes: 1, octets: 1, liens: [{ texte: 'CC0', url: 'https://creativecommons.org/publicdomain/zero/1.0/deed.fr' }] }], 'data/'), /Textes des licences et sources : <a href/);
  delete global.EF;
});

test('vainqueurs-etapes.csv : une ligne par victoire, autant que la page des coureurs (issue #969)', () => {
  const D = require('../pipeline/donneesOuvertes');
  const f = D.fichiers().find((x) => x.nom === 'vainqueurs-etapes.csv');
  const l = lireCsv(f.contenu);
  assert.deepStrictEqual(l[0], ['annee', 'etape', 'prologue', 'coureur', 'wikidata', 'etape_cle']);
  const lignes = l.slice(1);
  const vue = require('../pipeline/coureurs').coureurs();
  assert.strictEqual(lignes.length, vue.compte.victoires);
  assert.strictEqual(new Set(lignes.map((x) => x[4])).size, vue.compte.vainqueurs_etape);
  assert.ok(lignes.every((x) => /^(19|20)\d\d$/.test(x[0]) && /^(\d{1,2}[a-c]?)?$/.test(x[1]) && /^[01]$/.test(x[2]) && x[3] && /^Q\d+$/.test(x[4])));
  assert.ok(lignes.every((x) => (x[2] === '1') === (x[1] === '0')), 'prologue ⇔ étape 0');
  assert.strictEqual(new Set(lignes.map((x) => x.join('|'))).size, lignes.length, 'aucun doublon');
  // Triées : année, puis prologue avant l'étape 1, 10 après 2.
  const annees = lignes.map((x) => Number(x[0]));
  assert.deepStrictEqual(annees, [...annees].sort((a, b) => a - b));
  // Victoires retirées absentes : Armstrong n'a que 1993 et 1995.
  assert.deepStrictEqual(lignes.filter((x) => x[4] === 'Q2172').map((x) => `${x[0]}/${x[1]}`), ['1993/8', '1995/18']);
  assert.match(f.note, /Les 31 victoires que Wikidata déclare retirées n’y figurent pas/);
  assert.ok(/^CC0 /.test(f.licence) && f.liens.some((x) => x.url.includes('publicdomain/zero')));
  // Fonction pure : entrées malformées ignorées, libellé inconnu gardé sans numéro.
  const t = D.vainqueursEtapes({ coureurs: {
    Q2: { nom: 'B', victoires: [[1950, 'étape 10'], [1950, 'prologue'], [1950, 'étape 2'], [1949, 'étape 8b'], [1949, 'étape 8a'], [1951, 'Stage 10 to Stage 20'], ['x', 'étape 1'], [1952]] },
    Q1: { nom: 'A', victoires: [[1950, 'étape 2']] }, Q3: null, Q4: { nom: 'C' },
  } });
  assert.deepStrictEqual(t.lignes.map((x) => x.slice(0, 5)), [
    [1949, '8a', 0, 'B', 'Q2'], [1949, '8b', 0, 'B', 'Q2'], [1950, '0', 1, 'B', 'Q2'], [1950, '2', 0, 'A', 'Q1'], [1950, '2', 0, 'B', 'Q2'], [1950, '10', 0, 'B', 'Q2'], [1951, null, 0, 'B', 'Q2'],
  ]);
  assert.deepStrictEqual(D.vainqueursEtapes(null).lignes, []);
});

test('etapes.csv et vainqueurs-etapes.csv se joignent par (annee, etape_cle) (issue #1125)', () => {
  const objets = (nom) => { const [tete, ...l] = lireCsv(fichier(nom).contenu); return l.map((x) => Object.fromEntries(tete.map((c, i) => [c, x[i]]))); };
  const etapes = new Map();
  for (const e of objets('etapes.csv').filter((x) => x.categorie === 'hommes')) {
    const k = `${e.annee}/${e.etape_cle}`;
    assert.ok(!etapes.has(k), `clé en double : ${k}`);
    etapes.set(k, e);
  }
  const victoires = objets('vainqueurs-etapes.csv');
  const orphelines = victoires.filter((v) => !etapes.has(`${v.annee}/${v.etape_cle}`));
  // Une à une : la victoire que Wikidata ne rattache à aucun numéro.
  assert.deepStrictEqual(orphelines.map((v) => `${v.annee}/${v.etape_cle}/${v.coureur}`), ['2003//Jakob Piil']);
  const nom = (k) => victoires.filter((v) => `${v.annee}/${v.etape_cle}` === k).map((v) => v.coureur);
  assert.deepStrictEqual(nom('1967/1a'), ['José María Errandonea']);
  assert.deepStrictEqual(nom('1967/1b'), ['Walter Godefroot']);
  assert.match(etapes.get('1934/21a').vainqueur, /Le Grevès/);
  assert.deepStrictEqual(nom('1934/21a'), ['René Le Grevès']);
});

test('villes-etapes.csv : « accueils » n’est pas défini comme un nombre d’éditions (issue #1125)', () => {
  const note = D.manifeste().fichiers.find((f) => f.nom === 'villes-etapes.csv').note;
  assert.ok(!/nombre d’éditions/.test(note), note);
  assert.match(note, /arrivée suivie du départ de l’étape suivante/);
});

// Story 33.48 (#1204) : une position que sa note dit hypothèse ne sort ni
// « verifie » ni « ok ». Le marqueur est le champ `hypothese` de
// stage_towns_overrides.json, jamais le texte de la note.
const lirePosition = (csvTexte, edition, etape, cote) => {
  const [h, ...l] = lireCsv(csvTexte);
  const x = l.find((r) => r[h.indexOf('edition')] === edition && r[h.indexOf('etape')] === etape);
  return { confiance: x[h.indexOf(`${cote}_confiance`)], lat: x[h.indexOf(`${cote}_lat`)] };
};

test('etapes.csv : une position marquée hypothèse sort « hypothese »', () => {
  const etapes = D.fichiers().find((f) => f.nom === 'etapes.csv');
  const bordeaux = lirePosition(etapes.contenu, '1948', '5', 'arrivee');
  assert.strictEqual(bordeaux.confiance, 'hypothese');
  assert.ok(bordeaux.lat, 'les coordonnées restent publiées');
  assert.strictEqual(lirePosition(etapes.contenu, '1996', '7', 'arrivee').confiance, 'hypothese'); // Les Arcs
  assert.match(etapes.note, /hypothese/);
  assert.ok(etapes.origines.includes('stage_towns_overrides.json'));
});

test('marquage : occurrence avant libellé ; une position douteuse le reste', () => {
  const p = (label, confidence) => ({ label, confidence, lat: 1, lon: 2 });
  const eds = { 2000: { stages: [{ number: 1, start: p('A', 'ok'), finish: p('A', 'verifie') }, { number: 2, start: p('B', 'douteux'), finish: p('C', 'ok') }] } };
  const r = D.marquerHypotheses(eds, { towns: { A: { hypothese: true }, B: { hypothese: true } }, occurrences: { '2000/1/finish': {} } });
  const conf = r[2000].stages.flatMap((s) => [s.start.confidence, s.finish.confidence]);
  assert.deepStrictEqual(conf, ['hypothese', 'verifie', 'douteux', 'ok']);
  assert.strictEqual(eds[2000].stages[0].start.confidence, 'ok'); // source intacte
});

test('toute note qui dit hypothèse ou non sourcé porte le marqueur, sinon elle est écartée ici par écrit', () => {
  const o = require('../pipeline/data/stage_towns_overrides.json');
  // Le lieu est sourcé (circuit de Montjuïc), seule la ligne exacte manque :
  // même précision qu'un départ donné « à » une ville.
  const ecartes = new Set(['Montjuïc circuit']);
  const oublis = [...Object.entries(o.towns), ...Object.entries(o.occurrences)]
    .filter(([cle, x]) => /hypoth|non sourcé|déduit|suppos/i.test(x.note) && !x.hypothese
      && x.confidence !== 'douteux' && !D.retenue(x) && !ecartes.has(cle))
    .map(([cle]) => cle);
  assert.deepStrictEqual(oublis, []);
});

test('Les Sables-d’Olonne : les deux graphies sont en ville, pas à Olonne-sur-Mer (#1200)', () => {
  const villes = require('../pipeline/data/stage_towns.json');
  const sables = Object.values(villes.editions).flatMap((a) => a.stages)
    .flatMap((e) => [e.start, e.finish]).filter((v) => v && /^Les Sables.d.Olonne$/.test(v.label));
  assert.ok(sables.length >= 18);
  assert.deepStrictEqual([...new Set(sables.map((v) => `${v.lat},${v.lon}`))], ['46.49694,-1.78434']);
});
