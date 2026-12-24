'use strict';
// Données ouvertes du site public (story 44.11, issue #775) : CSV et GeoJSON
// téléchargeables, générés depuis les mêmes index que les pages du site
// (editionPage, colsIndex) — jamais une seconde lecture des données curées.
// Chaque fichier déclare sa licence, ses sources et sa date : le GeoJSON en
// lui-même, les CSV dans le manifeste data/donnees-ouvertes.json (un en-tête
// commenté casserait les lecteurs CSV ordinaires).

const { readEditions, editionPage, editionIndex, colsIndex } = require('./editionPages');

const DEPOT = 'https://github.com/Opaland/Tdf-generator';
const NOTICE = `${DEPOT}/blob/main/NOTICE.md`;

// Risques de licence, écrits par fichier (issue #775). Résumé fidèle à
// NOTICE.md, réserves comprises : on n'affirme pas plus que la notice.
const FAITS = 'Villages, km, altitudes et catégories transcrits à la main des profils d’étape publiés par le Dico du Tour (ledicodutour.com), profil cité par lien pour chaque étape ; faits seuls, aucune image reprise. Statut de cette compilation de faits tirée d’un site tiers : à confirmer avec la source avant une redistribution en masse (NOTICE.md).';
const COORDS = 'Coordonnées : © IGN/Géoplateforme et © OpenStreetMap contributors, licence ODbL 1.0 (attribution obligatoire ; portée exacte des obligations ODbL à confirmer, NOTICE.md).';
const ROUTAGE = 'Contrôle de distance (km reconstitués, écart) : tracé recalculé par BRouter (repli OSRM) sur les données OpenStreetMap (ODbL 1.0) ; ce n’est pas le chemin d’époque.';
const SANS_WIKI = 'Aucune donnée de Wikipédia (stage_towns.json, CC BY-SA) n’est reprise dans ce fichier.';
const SOURCE_FAITS = { nom: 'Profils d’étape du Dico du Tour', url: 'https://www.ledicodutour.com/', detail: 'URL du profil de chaque étape : colonne source_profil de etapes.csv' };
const SOURCE_COORDS = { nom: 'IGN/Géoplateforme et OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' };
const SOURCE_DEPOT = { nom: 'ÉtapeForge, pipeline/data/stage_itineraries.json', url: `${DEPOT}/blob/main/pipeline/data/stage_itineraries.json` };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Une cellule CSV (RFC 4180). Un texte qui commence par un caractère
 * qu'un tableur lirait comme une formule est préfixé d'une apostrophe
 * (injection de formule) ; un nombre, négatif compris, reste un nombre. */
function cellule(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  if (typeof v === 'boolean') return String(v);
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const ligneCsv = (cells) => cells.map(cellule).join(',');
const csv = (tete, lignes) => [tete, ...lignes].map(ligneCsv).join('\r\n') + '\r\n';

/** Relit un CSV RFC 4180 (tests et vérification ; pas de dépendance). */
function lireCsv(texte) {
  const lignes = [];
  let ligne = [];
  let cel = '';
  let guil = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (guil) {
      if (c === '"' && texte[i + 1] === '"') { cel += '"'; i++; } else if (c === '"') guil = false; else cel += c;
    } else if (c === '"') guil = true;
    else if (c === ',') { ligne.push(cel); cel = ''; } else if (c === '\r' && texte[i + 1] === '\n') {
      ligne.push(cel); lignes.push(ligne); ligne = []; cel = ''; i++;
    } else cel += c;
  }
  if (cel !== '' || ligne.length) { ligne.push(cel); lignes.push(ligne); }
  return lignes;
}

const TETE_ETAPES = ['annee', 'etape', 'depart', 'arrivee', 'distance_km', 'points', 'points_places',
  'controle_km_profil', 'controle_km_reconstitues', 'controle_ecart_pct', 'controle_tolerance_pct',
  'controle_dans_tolerance', 'controle_couverture_pct', 'partielle', 'source_profil'];
const TETE_PASSAGES = ['annee', 'etape', 'rang', 'lieu', 'type', 'km', 'km_imprime', 'altitude_m',
  'altitude_douteuse', 'categorie', 'place', 'lat', 'lon', 'au_village', 'col_id'];
const TETE_COLS = ['id', 'nom', 'type', 'lat', 'lon', 'au_village', 'passages', 'premiere_annee',
  'derniere_annee', 'altitude_max_imprimee_m'];

function proprietes(year, s, i, p) {
  return {
    annee: year, etape: s.key, rang: i + 1, lieu: p.label, type: p.kind, km: p.km, km_imprime: p.km_printed,
    altitude_m: p.altitude_m, altitude_douteuse: p.altitude_doubtful, categorie: p.category ?? null,
    au_village: !!p.at_village, col_id: p.col_id ?? null,
  };
}

/** Fichiers ouverts et leur manifeste. `genereLe` : date AAAA-MM-JJ. */
function donneesOuvertes({ editions = readEditions(), genereLe } = {}) {
  if (!DATE_RE.test(String(genereLe || ''))) throw new Error('date de génération attendue au format AAAA-MM-JJ');
  const annees = editionIndex(editions).map((e) => e.year);
  const pages = annees.map((y) => editionPage(y, editions));
  const etapes = [];
  const passages = [];
  const fichiers = [];
  const manifeste = [];
  for (const page of pages) {
    const features = [];
    for (const s of page.stages) {
      const c = s.check;
      etapes.push([page.year, s.key, s.depart, s.arrivee, s.distance_km, s.points.length, s.placed,
        c ? c.profile_km : null, c ? c.routed_km : null, c ? c.delta_pct : null, c ? c.tolerance_pct : null,
        c ? c.within : null, c ? c.coverage_pct : null, !!s.partial, s.source_url]);
      s.points.forEach((p, i) => {
        const pr = proprietes(page.year, s, i, p);
        passages.push(TETE_PASSAGES.map((k) => (k === 'place' ? p.placed : k === 'lat' ? (p.placed ? p.lat : null) : k === 'lon' ? (p.placed ? p.lon : null) : pr[k])));
        if (p.placed) features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] }, properties: pr });
      });
    }
    const nom = `edition-${page.year}.geojson`;
    const licence = `${FAITS} ${COORDS}`;
    const sources = [SOURCE_FAITS, SOURCE_COORDS, SOURCE_DEPOT];
    fichiers.push({
      nom,
      contenu: JSON.stringify({
        type: 'FeatureCollection',
        name: `ÉtapeForge — Tour de France ${page.year}, points de passage placés`,
        licence, sources, genere_le: genereLe, notice: NOTICE,
        description: 'Un point par lieu de passage placé à sa position propre ; aucune ligne n’est tracée entre les points (le chemin d’époque n’est pas connu). Coordonnées [longitude, latitude] en WGS 84.',
        features,
      }),
    });
    manifeste.push({ nom, format: 'GeoJSON', lignes: features.length, licence, risques: SANS_WIKI, sources, genere_le: genereLe });
  }
  const cols = colsIndex(editions).cols.map((c) => {
    const alt = c.passages.map((p) => p.altitude_m).filter(Number.isFinite);
    const ys = c.passages.map((p) => p.year);
    return [c.id, c.name, c.kind, c.lat ?? null, c.lon ?? null, !!c.at_village, c.passages.length,
      Math.min(...ys), Math.max(...ys), alt.length ? Math.max(...alt) : null];
  });
  const csvs = [
    { nom: 'etapes.csv', tete: TETE_ETAPES, lignes: etapes, licence: `${FAITS} ${ROUTAGE}`, risques: SANS_WIKI, sources: [SOURCE_FAITS, { nom: 'BRouter / OSRM sur OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' }, SOURCE_DEPOT] },
    { nom: 'passages.csv', tete: TETE_PASSAGES, lignes: passages, licence: `${FAITS} ${COORDS}`, risques: SANS_WIKI, sources: [SOURCE_FAITS, SOURCE_COORDS, SOURCE_DEPOT] },
    { nom: 'cols.csv', tete: TETE_COLS, lignes: cols, licence: `${FAITS} ${COORDS}`, risques: `Regroupement des passages en un col : calcul d’ÉtapeForge (même nom à moins de 5 km). ${SANS_WIKI}`, sources: [SOURCE_FAITS, SOURCE_COORDS, SOURCE_DEPOT] },
  ];
  for (const f of [...csvs].reverse()) {
    fichiers.unshift({ nom: f.nom, contenu: csv(f.tete, f.lignes) });
    manifeste.unshift({ nom: f.nom, format: 'CSV (RFC 4180, UTF-8, virgule, CRLF)', colonnes: f.tete, lignes: f.lignes.length, licence: f.licence, risques: f.risques, sources: f.sources, genere_le: genereLe });
  }
  return {
    fichiers,
    manifeste: {
      genere_le: genereLe,
      notice: NOTICE,
      note: 'Données ouvertes d’ÉtapeForge : les mêmes faits que les pages du site. Une cellule texte qui commencerait par =, +, -, @ est préfixée d’une apostrophe (protection des tableurs). Site indépendant, non affilié à ASO ni au Tour de France.',
      fichiers: manifeste,
    },
  };
}

module.exports = { cellule, ligneCsv, lireCsv, donneesOuvertes, TETE_ETAPES, TETE_PASSAGES, TETE_COLS };
