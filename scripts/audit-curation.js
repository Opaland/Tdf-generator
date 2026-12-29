#!/usr/bin/env node
'use strict';
// Audit mécanique des itinéraires curés (issue #761) contre les règles de
// docs/CURATION-REGLES.md, sur une plage d'années. Lecture seule : rien n'est
// écrit dans pipeline/data/. Le script trie, Mireille juge : chaque point
// signalé reste à vérifier sur le profil avant toute correction.
//
// Contrôles hors ligne (sur le fichier tel quel) :
//   voiture      règle 16 : route_check compté avec des tronçons en voiture
//   okAllerRetour règle 24 : étape « ok » avec un aller-retour stocké
//   okSansLui    règle 24 : « ok » chiffré, mais hors tolérance sans l'aller-retour
//   allerRetour  règle 9  : étape hors tolérance avec un aller-retour stocké
//   horsSansNote règle 13 : étape hors tolérance sans cause écrite
//   ligneDroite  règle 11 : ligne droite plus longue que le km du profil
//                           + marge (10 km depuis le départ)
//   sansMotif    règle 21 : point non placé sans aucune note qui dise
//                           pourquoi (note vide ou sans motif reconnu)
//   ancre        règle 22 : départ ou arrivée loin de l'ancre stage_towns,
//                           sans note de départ réel (règle 25)
//   dejaPlace    règle 21 : point dit introuvable alors que le même nom est
//                           placé ailleurs, compatible avec ses voisins (ligne
//                           droite au plus le km du profil + 1). Un candidat
//                           écarté se note « candidat de AAAA/n refusé » (#1143)
//   sansControle           : étape sans route_check
//   perime                 : route_check qui ne compte plus les tronçons ou
//                            le km des points actuels : à remesurer (#1147)
//   ecartAffiche           : la page (écart du tracé, EFTrace.ecartAffiche)
//                            et le contrôle ne donnent pas le même verdict, et
//                            la note ne cite pas l'écart affiché ; ou elle en
//                            cite un autre que celui de la page (#1147) ; ou
//                            elle ouvre sur un « Hors tolérance (x %) » périmé :
//                            x n'est ni le chiffre du contrôle ni celui de la
//                            page, ou les deux sont dans la tolérance
//   distance               : longueur du profil et de Wikipédia écartées de
//                            plus de 25 % ; se tait quand la note d'étape cite
//                            « Wikipédia » et la distance qu'il donne (#1030)
//   incomplet              : moins de deux points, ou longueur nulle (43.7)
// Contrôle réseau (option --alti, France seulement) :
//   altitude     règle 14 : MNT de la Géoplateforme au point contre l'altitude
//                           imprimée (« N m imprimés »), écart > 100 m. Un
//                           point à la fois : l'appel par lots a donné des
//                           valeurs fausses (Calvi à −737 m, 04/12/2026).
//
// Usage : node scripts/audit-curation.js <année min> [année max] [--alti]
//         [--seuil <m>] [--json] (seuil d'altitude, 100 m par défaut)

const fs = require('fs');
const path = require('path');
const { haversine } = require('../pipeline/geo');
const { townsStageFor } = require('../pipeline/placeSearch');
const { measuredTowns, routablePoints } = require('./check-itineraries');
const { editionPage } = require('../pipeline/editionPages');

const DATA = path.join(__dirname, '..', 'pipeline', 'data');
const ALTI_ECART_M = 100;
const ANCRE_KM = 3;
const DISTANCE_ECART = 0.25;
const UA = 'EtapeForge-curation/1.0 (https://github.com/Opaland/Tdf-generator)';

// Une note de point non placé dit pourquoi sous des formes variées (« non
// placé : … », « non placée », « introuvable », « circuit_km », une règle
// citée avec sa raison, « retiré : … ») : seule une note muette sur la raison est
// signalée. Le numéro d’une règle seul n’en est pas une (#860).
const MOTIF = /non plac|introuvable|retiré|non sourcé|non situé|non identifi|non trouvé|non localisé|non routé|aucun lieu|rien à placer|candidat|ne connaît|circuit_km|dans le circuit|en circuit|km approché|homonyme|rattach/i;
const placed = (t) => Number.isFinite(t.lat) && Number.isFinite(t.lon);
const distKm = (a, b) => haversine(a, b) / 1000;

// Point cherché en vain (les retraits et les km non lus ont d'autres motifs).
const CHERCHE_EN_VAIN = /introuvable|non retrouvé|non trouvé|aucun lieu|aucun croisement|ne trouve aucun|ne connaît|ne tient pas/i;
const AUTRE_MOTIF = /km approché|km imprimé illisible|retiré/i;

/** Nom comparable d'une étape à l'autre : sans accents, sans « col de », sans
 * article. */
function cleNom(label) {
  return String(label || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/^\s*col (de la |de l'|du |de |des |d')?/, '')
    .replace(/\b(le|la|les|l'|des)\b/g, ' ')
    .replace(/\bcarr(efour|ef\.?|\.)? /g, 'carrefour ')
    .replace(/[^a-z0-9]/g, '');
}

/** Points placés par nom, toutes éditions : un point rattaché au centre d'une
 * commune (geocodeAs) n'est pas une position. */
function pointsPlacesParNom(itineraires) {
  const index = new Map();
  for (const [annee, ed] of Object.entries(itineraires.editions || {})) {
    for (const [cle, etape] of Object.entries(ed.stages || {})) {
      for (const t of etape.towns || []) {
        if (!placed(t) || (t.geocodeAs && t.kind !== 'ville')) continue;
        // Aussi sans la parenthèse (« Le Logis-du-Pin (La Martre) ») ; le point
        // cherché, lui, garde la sienne : « Rennes (chemin de Vezin) » n'est pas Rennes.
        for (const n of new Set([cleNom(t.label), cleNom(t.label.replace(/\([^)]*\)/g, ' '))])) {
          if (!index.has(n)) index.set(n, []);
          index.get(n).push({ id: `${annee}/${cle}`, lat: t.lat, lon: t.lon });
        }
      }
    }
  }
  return index;
}

/** Étapes où le point `i` est déjà placé, à une position compatible avec ses
 * voisins placés ; les candidats refusés par écrit sont écartés. */
function dejaPlaces(towns, i, id, index) {
  const t = towns[i];
  const note = t.note || '';
  if (!CHERCHE_EN_VAIN.test(note) || AUTRE_MOTIF.test(note)) return [];
  const voisins = [towns.slice(0, i).reverse().find(placed), towns.slice(i + 1).find(placed)].filter(Boolean);
  if (!voisins.length) return [];
  return (index.get(cleNom(t.label)) || []).filter((c) => c.id !== id
    && voisins.every((v) => distKm(c, v) <= Math.abs(t.km - v.km) + 1)
    && !new RegExp(`candidat de ${c.id}(?![0-9a-z])[^;]*refusé`, 'i').test(note));
}

// Note du point : « départ réel … non situé », « … n'est pas situé »,
// « non située (règle 25) ». La phrase d'étape standard de la règle 25
// (« départ réel hors du centre, non situé ») parle de la distance du premier
// tronçon : elle ne compte que si la même phrase chiffre l'altitude (MNT ou
// « imprimé à N m ») — relecture adverse de la PR #794.
const DEPART_NON_SITUE = /départ réel[^.;]*(non située?|n['’]est pas située?)|non située? \(règle 25\)/i;
const ALTI_CHIFFREE = /MNT|imprimé à \d|\d m imprimés/;
// Note du point : en plus du « N m imprimés » de tête, une altitude chiffrée
// (MNT, « est à N m », « imprimé à N ») — même exigence que pour la note
// d'étape (revue de fin de routine du 07/12/2026).
const ALTI_POINT = /MNT|\bà \d[\d\u00a0\u202f ]* m\b|imprimé à \d/;
function departExplique(p) {
  if (DEPART_NON_SITUE.test(p.note) && ALTI_POINT.test(p.note)) return true;
  return String(p.noteEtape || '').split(/\.\s/).some((ph) => /Départ/.test(ph) && /non située?/.test(ph)
    && !/à revoir/.test(ph) && ALTI_CHIFFREE.test(ph));
}

/** Écart chiffré « sans lui, … vers X % » d'une note d'étape (règle 24), ou
 * null. Une note peut en chiffrer plusieurs (deux allers-retours) : le plus
 * grand compte, sinon le premier cacherait une étape hors tolérance. La
 * recherche s'arrête à la fin de la phrase, parenthèses
 * sans « vers » mises à part. */
function ecartSansAllerRetour(note) {
  const SANS = /sans (?:lui|cet aller-retour|l['’]aller-retour|ces allers-retours)/i;
  let pire = null;
  for (const suite of String(note || '').replace(/\((?![^()]*\bvers )[^()]*\)/g, ' ').split(SANS).slice(1)) {
    const m = /^[^.]*?\bvers (?:environ |env\. |≈ ?)?([+−–-]?\d+(?:[,.]\d+)?)\s*%/i.exec(suite);
    if (!m) continue;
    const pct = Math.abs(Number(m[1].replace(/[−–]/, '-').replace(',', '.')));
    if (!pire || pct > pire.pct) pire = { pct, texte: m[1] };
  }
  return pire;
}

/** Écart tel qu'une note l'écrit : « +2,9 % », « −0,4 % », « 0,0 % ». */
function lirePct(texte) {
  return Number(texte.replace(/[−–]/, '-').replace(',', '.'));
}

function ecrirePct(pct) {
  return `${pct > 0 ? '+' : ''}${pct.toFixed(1).replace('-', '−').replace('.', ',')} %`;
}

/** Écarts qu'une note attribue à la page (« le tracé affiché donne X % »,
 * « écart affiché sur la page : X % »). */
function ecartsCites(note) {
  const re = /(?:(?:tracé|tracée) affiché(?:e)? donne|écart affiché(?: sur la page)?(?: :| \()?|\bpage(?: publiée)? (?:affiche|donne)) ?([+−–-]?\d+(?:,\d+)?) ?%/gi;
  return [...String(note || '').matchAll(re)].map((m) => lirePct(m[1]));
}

/** Chiffres annoncés par un « Hors tolérance (x %) » ou « Hors tolérance :
 * x % » (avec « à vélo » ou « après 33.20 » entre les deux). */
function horsTolerancesAnnoncees(note) {
  const re = /hors tolérance(?: à vélo)?(?: après [\d.]+)? ?(?:\(|:) ?([+−–-]?\d+(?:,\d+)?) ?%/gi;
  return [...String(note || '').matchAll(re)].map((m) => lirePct(m[1]));
}

/** Vrai si le route_check ne porte plus sur les points actuels de l'étape
 * (tronçons comptés comme le fait check-itineraries.js). */
function controlePerime(etape) {
  const c = etape.route_check;
  if (!c || !Number.isFinite(c.legs) || !Number.isFinite(c.profile_km)) return null;
  const pts = routablePoints(measuredTowns(etape)).filter((p, i) => !(i === 0 && p.km === 0));
  if (pts.length < 2) return `${c.legs} tronçons contrôlés, moins de deux points routables aujourd'hui`;
  const km = pts[pts.length - 1].km - pts[0].km;
  if (pts.length - 1 === c.legs && Math.abs(km - c.profile_km) < 0.05) return null;
  return `${c.legs} tronçons sur ${c.profile_km} km au contrôle, ${pts.length - 1} sur ${Math.round(km * 10) / 10} km aujourd'hui`;
}

/** Altitude imprimée lue dans la note (« 1569 m imprimés »), sinon null. */
function altitudeImprimee(note) {
  const m = String(note || '').match(/(?:^|; )(\d[\d   ]*(?:[.,]\d+)?) m imprimés/);
  if (!m) return null;
  const v = Number(m[1].replace(/[   ]/g, '').replace(',', '.'));
  return Number.isFinite(v) ? v : null;
}

/** Étape de stage_towns.json pour une clé d'itinéraire (« 7 », « 1a »). */
function ancreEtape(stageTowns, annee, cle) {
  const ed = stageTowns && stageTowns.editions && stageTowns.editions[annee];
  return townsStageFor((ed && ed.stages) || [], cle) || null;
}

/**
 * Contrôles hors ligne d'une plage d'années. Rend { compte, constats } où
 * constats est une liste { regle, etape, message }.
 */
function auditer(itineraires, stageTowns, de, a, { margeLigne = 1, affiche = null } = {}) {
  const constats = [];
  const ajoute = (regle, etape, message) => constats.push({ regle, etape, message });
  const index = pointsPlacesParNom(itineraires);
  for (const annee of Object.keys(itineraires.editions || {}).sort()) {
    if (annee < String(de) || annee > String(a)) continue;
    for (const [cle, etape] of Object.entries(itineraires.editions[annee].stages || {})) {
      const id = `${annee}/${cle}`;
      const towns = etape.towns || [];
      const c = etape.route_check;
      const perime = controlePerime(etape);
      if (perime) ajoute('perime', id, perime);
      const vu = affiche ? affiche(annee, cle) : null;
      if (vu && Number.isFinite(vu.delta_pct)) {
        const cites = ecartsCites(etape.note);
        const texte = ecrirePct(vu.delta_pct);
        const contredit = c && (Math.abs(c.delta_pct) <= c.tolerance_pct) !== vu.within;
        const dedans = c && Math.abs(c.delta_pct) <= c.tolerance_pct && vu.within;
        const perimes = horsTolerancesAnnoncees(etape.note).filter((x) => c
          && (dedans || [c.delta_pct, vu.delta_pct].every((v) => Math.abs(x - v) >= 0.05)));
        if (perimes.length) ajoute('ecartAffiche', id, `« Hors tolérance (${ecrirePct(perimes[0])}) » périmé : ${c.delta_pct} % au contrôle, ${texte} sur la page`);
        else if (cites.some((x) => Math.abs(x - vu.delta_pct) >= 0.05)) ajoute('ecartAffiche', id, `la note cite un autre écart affiché que ${texte}`);
        else if (contredit && !cites.length) ajoute('ecartAffiche', id, `${c.delta_pct} % au contrôle, ${texte} sur la page, non cité par la note`);
      }
      if (!c) ajoute('sansControle', id, 'aucun route_check');
      else {
        const ok = Math.abs(c.delta_pct) <= c.tolerance_pct;
        if (c.car_legs > 0) ajoute('voiture', id, `${c.car_legs} tronçon(s) en voiture, ${c.delta_pct} %`);
        // Une étape dont la note chiffre déjà l'écart sans l'aller-retour
        // (règle 24 : « sans lui, … vers +0,9 % ») est traitée. Citer la règle
        // ou écrire « non probant » ne suffit pas : l'écart reste à établir.
        const r24 = ecartSansAllerRetour(etape.note);
        if (c.backtracks > 0 && ok && r24 && r24.pct > c.tolerance_pct) ajoute('okSansLui', id, `${c.delta_pct} %, ${r24.texte} % sans l'aller-retour`);
        if (c.backtracks > 0 && !(ok && r24)) ajoute(ok ? 'okAllerRetour' : 'allerRetour', id, `${c.backtracks} aller-retour, ${c.delta_pct} %`);
        if (!ok && !/tolérance|écart|%/.test(etape.note || '')) ajoute('horsSansNote', id, `${c.delta_pct} %`);
      }
      let prec = null;
      for (const [i, t] of towns.entries()) {
        if (!placed(t)) {
          if (!MOTIF.test(t.note || '')) ajoute('sansMotif', id, `km ${t.km} ${t.label}`);
          const ailleurs = dejaPlaces(towns, i, id, index);
          if (ailleurs.length) ajoute('dejaPlace', id, `km ${t.km} ${t.label} : placé en ${[...new Set(ailleurs.map((c) => c.id))].slice(0, 3).join(', ')}`);
          continue;
        }
        if (prec) {
          const d = distKm(prec, t);
          const dk = t.km - prec.km;
          const marge = prec.km === 0 ? 10 : margeLigne;
          if (d > dk + marge) ajoute('ligneDroite', id, `${prec.label} (${prec.km}) → ${t.label} (${t.km}) : ${d.toFixed(1)} km à vol d'oiseau pour ${dk.toFixed(1)}`);
        }
        prec = t;
      }
      const longueur = towns.length ? towns[towns.length - 1].km : 0;
      if (towns.length < 2 || !(longueur > 0)) ajoute('incomplet', id, `${towns.length} point(s), ${longueur || 0} km`);
      const ancre = ancreEtape(stageTowns, annee, cle);
      // Une demi-étape sans ligne propre dans stage_towns reçoit celle de la
      // journée entière : sa distance ne se compare pas.
      const journee = ancre && /[a-z]$/.test(cle) && String(ancre.number) === cle.slice(0, -1)
        && stageTowns.editions[annee].stages.filter((s) => String(s.number) === String(ancre.number)).length === 1;
      const wiki = ancre && !journee ? ancre.distanceKm : null;
      const note = etape.note || '';
      const expliquee = /Wikipédia/i.test(note) && new RegExp(`(^|[^\\d,.])${String(wiki).replace('.', '[,.]')}(?:[,.]0)?\\s*km`).test(note);
      if (wiki > 0 && longueur > 0 && Math.abs(longueur - wiki) / wiki > DISTANCE_ECART && !expliquee) {
        ajoute('distance', id, `${longueur} km au profil, ${wiki} km sur Wikipédia`);
      }
      if (ancre) {
        const bouts = [['départ', towns[0], ancre.start], ['arrivée', towns[towns.length - 1], ancre.finish]];
        for (const [role, t, ref] of bouts) {
          if (!t || !placed(t) || !ref || !placed(ref)) continue;
          // Départ réel noté (règles 22 et 25) : écart justifié par la note.
          if (/règles? 2[25]|départ réel|départ fictif|circuit/i.test(`${t.note || ''} ${t.label}`)) continue;
          const d = distKm(t, ref);
          if (d <= ANCRE_KM) continue;
          // Lieu imprimé plus précis que la ville de l'ancre (« Paris
          // Champs-Élysées », « Mende (aérodrome) ») : écart attendu jusqu'à
          // 10 km ; un simple « (arrivée) » ou « (départ) » n'est pas un lieu.
          const precision = t.label.startsWith(ref.label) ? t.label.slice(ref.label.length).trim() : '';
          const plusPrecis = precision && !/^\((arrivée|départ)\)$/i.test(precision) && d <= 10;
          if (plusPrecis) continue;
          // Lieu imprimé posé à dessein (« arrivée placée au sommet », « départ
          // au stade ») : attendu jusqu'à 10 km. Un « point de AAAA/n » repris
          // d'une autre édition ne dit pas pourquoi l'ancre est loin (1964/7,
          // Champagnole à 55 km de Besançon) : il reste signalé.
          if (d <= 10 && /arrivée placée|départ placé|(arrivée|départ) (au|à la|à l')/i.test(t.note || '')) continue;
          ajoute('ancre', id, `${role} ${t.label} à ${d.toFixed(1)} km de l'ancre stage_towns (${ref.label})`);
        }
      }
    }
  }
  const compte = {};
  for (const x of constats) compte[x.regle] = (compte[x.regle] || 0) + 1;
  return { compte, constats };
}

/** Points placés portant une altitude imprimée, dans la plage. */
function pointsAvecAltitude(itineraires, de, a) {
  const pts = [];
  for (const annee of Object.keys(itineraires.editions || {}).sort()) {
    if (annee < String(de) || annee > String(a)) continue;
    for (const [cle, etape] of Object.entries(itineraires.editions[annee].stages || {})) {
      (etape.towns || []).forEach((t, i) => {
        const imp = altitudeImprimee(t.note);
        // Un point rattaché (geocodeAs hors ville, même convention que
        // placeSearch) est posé sur un autre lieu que celui imprimé : son
        // altitude ne dit rien du lieu (1997/17, issue #789). Un lieu
        // « cherché sous » un autre nom reste contrôlé (1997/13).
        if (!placed(t) || imp == null) return;
        if (t.geocodeAs && t.kind !== 'ville' && !/cherché sous/i.test(t.note || '')) return;
        pts.push({ etape: `${annee}/${cle}`, label: t.label, km: t.km, lat: t.lat, lon: t.lon, imp, note: t.note || '', depart: i === 0, noteEtape: etape.note || '' });
      });
    }
  }
  return pts;
}

/**
 * Témoin d'altitude (règle 14). `mnt(point)` rend l'altitude au point ou
 * null (hors couverture) ; injecté en test. Un point déjà tranché par sa note
 * (MNT, relief, source qui dévie) n'est pas resignalé.
 */
async function auditerAltitudes(points, mnt, { seuil = ALTI_ECART_M } = {}) {
  const constats = [];
  const nonVerifies = { horsCouverture: 0, reseau: 0 };
  for (const p of points) {
    const r = await mnt(p);
    // mnt rend une altitude, null (hors couverture) ou { erreur } (réseau) :
    // une panne ne doit jamais passer pour « aucun écart ».
    if (r && typeof r === 'object') { nonVerifies.reseau++; continue; }
    const z = r;
    if (z == null) { nonVerifies.horsCouverture++; continue; }
    const ecart = Math.round(z - p.imp);
    if (Math.abs(ecart) <= seuil) continue;
    if (/MNT|relief|source dévie|au-dessus/.test(p.note)) continue;
    // Départ resté au centre de la ville, départ réel écrit non situé dans la
    // note du point ou de l'étape (règle 25) : l'altitude imprimée est celle
    // du départ réel, l'écart est déjà expliqué (issue #789).
    if (p.depart && departExplique(p)) continue;
    constats.push({ regle: 'altitude', etape: p.etape, message: `km ${p.km} ${p.label} : ${p.imp} m imprimés, ${Math.round(z)} m au MNT (${ecart > 0 ? '+' : ''}${ecart})` });
  }
  return { constats, nonVerifies };
}

/** Valeur du MNT IGN exploitable : hors de la couverture (Luxembourg, mer),
 * la réponse vaut 0 exact ou une sentinelle très négative (04/12/2026). */
function altitudeValide(z) {
  return Number.isFinite(z) && z > -1000 && z !== 0 ? z : null;
}

/** MNT de la Géoplateforme, un point par requête, trois essais (429, 5xx,
 * délai). Rend l'altitude, null hors couverture, ou { erreur } après trois
 * échecs. */
function mntGeoplateforme({ pauseMs = 300 } = {}) {
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  return async (p) => {
    let derniere = 'inconnue';
    for (let essai = 0; essai < 3; essai++) {
      await pause(essai ? pauseMs * 10 * essai : pauseMs);
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 20000);
      try {
        const url = `https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?lon=${p.lon}&lat=${p.lat}&resource=ign_rge_alti_wld&zonly=true`;
        const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctl.signal });
        if (!r.ok) { derniere = `HTTP ${r.status}`; continue; }
        const z = ((await r.json()).elevations || [])[0];
        return altitudeValide(z);
      } catch (e) {
        derniere = e.name === 'AbortError' ? 'délai dépassé' : e.message;
      } finally {
        clearTimeout(timer);
      }
    }
    return { erreur: derniere };
  };
}

async function main() {
  const args = process.argv.slice(2);
  const iSeuil = args.indexOf('--seuil');
  const seuil = iSeuil >= 0 ? Number(args[iSeuil + 1]) : ALTI_ECART_M;
  if (!(seuil > 0)) {
    console.error('--seuil attend un nombre de mètres positif');
    process.exit(2);
  }
  const annees = args.filter((x, i) => /^\d{4}$/.test(x) && !(iSeuil >= 0 && i === iSeuil + 1));
  // Un argument inconnu (« --seuil=40 ») ne doit pas être ignoré en silence.
  const inconnu = args.find((x, i) => !/^\d{4}$/.test(x) && !['--alti', '--json', '--seuil'].includes(x) && !(iSeuil >= 0 && i === iSeuil + 1));
  if (!annees.length || inconnu) {
    if (inconnu) console.error(`Argument inconnu : ${inconnu}`);
    console.error('Usage : node scripts/audit-curation.js <année min> [année max] [--alti] [--seuil <m>] [--json]');
    process.exit(2);
  }
  const [de, a = annees[0]] = annees;
  if (de > a) {
    console.error(`Plage inversée : ${de} > ${a}`);
    process.exit(2);
  }
  const itineraires = JSON.parse(fs.readFileSync(path.join(DATA, 'stage_itineraries.json'), 'utf8'));
  const stageTowns = JSON.parse(fs.readFileSync(path.join(DATA, 'stage_towns.json'), 'utf8'));
  const pages = new Map();
  const affiche = (annee, cle) => {
    if (!pages.has(annee)) pages.set(annee, editionPage(annee));
    const s = pages.get(annee) && pages.get(annee).stages.find((x) => x.key === cle);
    return s ? s.check : null;
  };
  const res = auditer(itineraires, stageTowns, de, a, { affiche });
  if (args.includes('--alti')) {
    const pts = pointsAvecAltitude(itineraires, de, a);
    const alt = await auditerAltitudes(pts, mntGeoplateforme(), { seuil });
    res.constats.push(...alt.constats);
    res.compte.altitude = alt.constats.length;
    res.nonVerifies = alt.nonVerifies;
    console.error(`Altitude : ${pts.length} points, ${alt.nonVerifies.horsCouverture} hors couverture IGN, ${alt.nonVerifies.reseau} en échec réseau.`);
    // Plus de 5 % d'échecs réseau : le compte d'écarts ne vaut pas preuve.
    if (alt.nonVerifies.reseau > pts.length * 0.05) process.exitCode = 1;
  }
  if (args.includes('--json')) {
    console.log(JSON.stringify(res, null, 1));
    return;
  }
  console.log(`Audit de curation ${de}-${a} : ${JSON.stringify(res.compte)}`);
  for (const x of res.constats) console.log(`${x.regle}\t${x.etape}\t${x.message}`);
}

if (require.main === module) main().catch((err) => { console.error(err); process.exit(1); });

module.exports = { ecartSansAllerRetour, altitudeValide, auditer, auditerAltitudes, pointsAvecAltitude, altitudeImprimee, ancreEtape, ALTI_ECART_M };
