'use strict';
/* global EFTrace, EFCarnet */
// Page d'une édition (story 46.3, issue #917) : l'année, ses dates, son
// vainqueur, la carte de toutes ses étapes, puis le parcours village par
// village (story 41.6, issue #631) :
// itinéraires curés de pipeline/data/stage_itineraries.json, servis par
// GET /api/itineraries[/:annee] en local et par data/ sur le site statique.
// L'écart entre le profil et la reconstitution routée est toujours affiché
// (AGENTS.md règle 12). Tracé routé, relief et GPX : EFTrace (trace.js,
// chargé avant ce script).

const EFEdition = {
  /** Lien à côté de la liste des étapes (issue #1002). */
  voirEtapeTexte(s) {
    return `Voir ${EF.laEtape(s.key)} ↓`;
  },

  /** Classe d'une cellule sans valeur (« — ») : la vue téléphone, qui
   * remplace l'intitulé par l'unité, le garde pour elle (story 49.17). */
  vide(texte) {
    return texte === '—' ? ' class="vide"' : '';
  },

  /** km d'un point : « ≈ » quand il n'est pas imprimé sous le nom. */
  kmText(p) {
    if (p.km == null) return '—';
    const v = EF.dec(p.km);
    return p.km_printed ? v : `≈ ${v}`;
  },

  altText(p) {
    if (p.altitude_m == null) return '—';
    return `${p.altitude_m} m${p.altitude_doubtful ? ' ?' : ''}`;
  },

  kindText(p) {
    if ((p.kind === 'côte' || p.kind === 'col') && p.category) {
      return `${p.kind} (${p.category === 'HC' ? 'HC' : `${p.category}${p.category === '1' ? 're' : 'e'} cat.`})`;
    }
    return p.kind || '—';
  },

  placedText(p) {
    if (p.placed) return 'oui';
    if (p.at_village) return 'au village éponyme';
    return 'non';
  },

  /**
   * Lien vers le profil source (story 41.10, issue #653) : le site cite le
   * profil par un lien et n'en republie jamais l'image. http(s) seulement.
   */
  sourceHtml(url, etape) {
    let u;
    try { u = url ? new URL(url) : null; } catch { u = null; }
    if (!u || !/^https?:$/.test(u.protocol) || !u.hostname) return '';
    const host = u.hostname;
    if (EF.motSource(etape).tiers) {
      return ` Source : itinéraire publié par un site tiers, <a href="${EF.esc(url)}" rel="noopener" target="_blank">${EF.esc(host)}</a>` +
        ' (lieux et kilomètres seuls repris ; pas de profil, pas d\'altitude).';
    }
    return ` Source du profil : <a href="${EF.esc(url)}" rel="noopener" target="_blank">${EF.esc(host)}</a>` +
      ' (image non reprise ici, ouverte sur le site source).';
  },

  /** Récit de l'étape dans le détail (issue #712) : texte seul, jamais
   * innerHTML pour un texte produit par un modèle, avec son avertissement ;
   * section masquée sans récit. `doc` injectable pour les tests. */
  remplirRecit(doc, n) {
    const box = doc.getElementById('edition-recit');
    if (!n || typeof n.text !== 'string') { box.style.display = 'none'; return; }
    const paras = n.text.split(/\n\s*\n/).map((para) => {
      const pe = doc.createElement('p');
      pe.textContent = para.trim();
      return pe;
    });
    doc.getElementById('edition-recit-texte').replaceChildren(...paras);
    doc.getElementById('edition-recit-meta').textContent =
      'Rédigé avec de l\'IA';
    box.style.display = '';
  },

  /** Différences calculées avec l'édition précédente (issue #680) : HTML
   * échappé ; null sans comparaison (édition précédente non curée). Une
   * transcription partielle est signalée : une ville « absente » peut être
   * dans une étape non transcrite. */
  comparaisonHtml(c) {
    if (!c || !c.villes_etapes || !c.cols) return null;
    const a = c.precedente;
    const t = c.transcriptions || {};
    // Relecture adverse : la précédente partielle rend douteux les lieux
    // « nouveaux », la courante partielle les lieux « absents ».
    const partielles = [a, c.edition].filter((y) => t[y] && !t[y].complete).map((y) =>
      `${y} : ${t[y].etapes_numerotees_transcrites} étapes transcrites sur ${t[y].etapes_numerotees_au_programme ?? '?'}, ` +
      `un lieu ${y === a ? '« nouveau »' : '« absent »'} peut figurer dans une étape non transcrite de ${y}`);
    const n = (x) => EF.esc(String(x));
    const liste = (titre, xs, aucun) => (xs.length
      ? `<details><summary>${EF.esc(titre)} (${xs.length})</summary><p>${xs.map((x) => EF.esc(x)).join(', ')}</p></details>`
      : `<p class="meta-line">${EF.esc(titre)} : ${aucun}.</p>`);
    const v = c.villes_etapes;
    const k = c.cols;
    return `<h2>Par rapport à <a href="edition.html?annee=${EF.esc(String(a))}">${EF.esc(String(a))}</a></h2>` +
      '<p class="meta-line">Différences calculées entre les deux transcriptions, sans rédaction.' +
      EFEdition.sourcesDifferentesText(a, c.edition) +
      (partielles.length ? ` Transcription partielle — ${EF.esc(partielles.join(' ; '))}.` : '') + '</p>' +
      `<p><b>Villes-étapes</b> : ${n(v.nombre)} (${n(v.nombre_precedente)} en ${n(a)}), dont ${n(v.communes)} déjà présentes.</p>` +
      liste('Nouvelles villes-étapes', v.nouvelles, 'aucune') + liste(`Villes-étapes de ${a} absentes`, v.absentes, 'aucune') +
      `<p><b>Cols et côtes imprimés</b> : ${n(k.nombre)} (${n(k.nombre_precedente)} en ${n(a)}), dont ${n(k.communs)} déjà franchis.</p>` +
      liste('Nouveaux cols et côtes', k.nouveaux, 'aucun') + liste(`Cols et côtes de ${a} absents`, k.absents, 'aucun');
  },

  /** Deux éditions lues sur des sources de nature différente : le dire. */
  sourcesDifferentesText(a, b) {
    const tiers = [a, b].filter((y) => EF.ANNEES_ITINERAIRE.includes(Number(y)));
    return tiers.length === 1
      ? ` Les sources diffèrent : ${tiers[0]} vient d'un itinéraire publié par un site tiers, faute de profils ; une différence peut tenir à la source plus qu'au parcours.`
      : '';
  },

  /** Différences mises en mots par Claude (issue #680, partie 2) : texte
   * seul (jamais innerHTML), avertissement ; null sans texte à jour. */
  comparaisonTexteNode(doc, n) {
    if (!n || typeof n.text !== 'string' || !n.text.trim()) return null;
    const box = doc.createElement('div');
    box.className = 'comparaison-texte';
    const paras = n.text.split(/\n\s*\n/).filter((x) => x.trim()).map((para) => {
      const pe = doc.createElement('p');
      pe.textContent = para.trim();
      return pe;
    });
    const meta = doc.createElement('p');
    meta.className = 'meta-line';
    meta.textContent = 'Rédigé avec de l\'IA';
    box.replaceChildren(...paras, meta);
    return box;
  },

  /** Récit de l'édition (issue #677), même règle que celui d'une étape :
   * texte seul, avertissement, section masquée sans récit à jour. */
  remplirPresentation(doc, n) {
    const box = doc.getElementById('edition-presentation');
    if (!box) return;
    if (!n || typeof n.text !== 'string') { box.style.display = 'none'; return; }
    const paras = n.text.split(/\n\s*\n/).filter((x) => x.trim()).map((para) => {
      const pe = doc.createElement('p');
      pe.textContent = para.trim();
      return pe;
    });
    doc.getElementById('edition-presentation-texte').replaceChildren(...paras);
    doc.getElementById('edition-presentation-meta').textContent =
      'Rédigé avec de l\'IA';
    box.style.display = '';
  },

  /** Éditions transcrites les plus proches d'une année (issue #712). */
  prochesDe(year, index, n = 3) {
    const y = Number(year);
    return index.map((e) => e.year).sort((a, b) => Math.abs(a - y) - Math.abs(b - y) || a - b).slice(0, n);
  },

  /** Vrai pour une année sans Tour : avant 1903 ou pendant les guerres
   * (mêmes années que NO_TOUR, pipeline/editionPages.js — un test compare). */
  sansTour(annee) {
    if (!/^\d{4}$/.test(annee)) return false;
    const y = Number(annee);
    return y < 1903 || (y >= 1915 && y <= 1918) || (y >= 1940 && y <= 1946);
  },

  /** Message d'une étape demandée par l'adresse et absente de l'édition. Texte seul. */
  etapeAbsenteTexte(demandee, annee, cles, affichee) {
    const demis = cles.filter((k) => k.slice(0, -1) === demandee && /[a-z]$/.test(k));
    const constat = demis.length
      ? `L'étape ${demandee} de ${annee} est transcrite en demi-étapes (${demis.join(', ')})`
      : `${demandee === '0' ? 'Le prologue' : `L'étape ${demandee}`} n'est pas parmi les étapes transcrites de ${annee}`;
    return `${constat} : la page montre ${EF.laEtape(affichee)}.`;
  },

  /** Message d'une année demandée mais pas transcrite, avec les plus proches. */
  anneeAbsenteHtml(asked, index, montree) {
    const liens = EFEdition.prochesDe(asked, index).map((y) => `<a href="edition.html?annee=${y}">${y}</a>`).join(', ');
    const constat = EFEdition.sansTour(asked)
      ? `Il n'y a pas eu de Tour de France en ${EF.esc(asked)}.`
      : `L'édition ${EF.esc(asked)} n'est pas encore transcrite village par village.`;
    const vue = montree ? ` La page montre l'édition ${EF.esc(montree)}.` : '';
    return `${constat}${vue} Éditions les plus proches : ${liens}. ` +
      'Toutes les éditions depuis 1903 restent dans les <a href="archives.html">Archives</a>.';
  },

  /** Nom d'un point ; un col ou une côte curé mène à sa fiche (issue #697). */
  labelHtml(p) {
    if ((p.kind === 'col' || p.kind === 'côte') && p.col_id) {
      return `<a href="col.html?id=${EF.esc(encodeURIComponent(p.col_id))}">${EF.esc(p.label)}</a>`;
    }
    return EF.esc(p.label);
  },

  /** Laquelle des deux vues fait référence (issue #698) : l'itinéraire
   * transcrit ; la fiche de reconstitution, quand elle existe, est liée. */
  referenceHtml(year, key, id, etape) {
    if (!Number.isInteger(id)) return '';
    return `Pour le parcours, cet itinéraire transcrit ${EF.motSource(etape).tiers ? 'd\'un itinéraire publié par un site tiers' : 'du profil publié'} fait référence. `
      + `<a href="${EF.esc(`stage.html?id=${id}`)}">Tracé routé ${String(key) === '0' ? 'du prologue' : `de l'étape ${EF.esc(key)}`} de ${EF.esc(year)}, avec son profil d'altitude</a> : `
      + 'il est calculé à part, à partir d\'autres points de passage, et peut passer ailleurs ou donner une autre distance.';
  },

  /** Écart profil / reconstitution, en clair ; jamais masqué. */
  checkText(c, etape) {
    if (!c) return 'non contrôlée';
    const part = `${c.coverage_pct != null ? ` sur ${c.coverage_pct} % de l'étape` : ''}${c.depart_exclu ? ', départ non compté' : ''}`;
    return `${EF.dec(c.routed_km)} km routés pour ${EF.dec(c.profile_km)} km ${EF.motSource(etape).au}${part} : ` +
      `${EF.signe(c.delta_pct)} % (${c.within ? 'dans' : 'hors'} la tolérance de ±${c.tolerance_pct} %)`;
  },

  /** Étapes que la carte de l'édition ne montre pas ; '' s'il n'en manque pas. */
  absentesCarteTexte(cles) {
    if (!cles.length) return '';
    const noms = cles.map((k) => (k === '0' ? 'prologue' : k));
    const sujet = cles.length > 1 ? `Étapes ${noms.join(', ')} absentes`
      : cles[0] === '0' ? 'Prologue absent' : `Étape ${cles[0]} absente`;
    return `${sujet} de la carte (pas deux lieux placés voisins). `;
  },

  /** Part contrôlée : km routés pour les km du profil couverts. */
  coverageText(c) {
    if (!c) return '—';
    const part = c.coverage_pct != null ? ` (${c.coverage_pct} %)` : '';
    return `${EF.dec(c.routed_km)} pour ${EF.dec(c.profile_km)} km${part}`;
  },

  deltaText(c) {
    if (!c) return 'non contrôlée';
    return `${EF.signe(c.delta_pct)} %${c.within ? '' : ' (hors tolérance)'}`;
  },

  /** Lignes droites entre voisins placés : un point non placé coupe la
   * ligne (la route peut y faire un détour inconnu). */
  runs(points) {
    const out = [];
    let cur = [];
    for (const p of points) {
      if (p.placed) cur.push([p.lat, p.lon]);
      else {
        if (cur.length > 1) out.push(cur);
        cur = [];
      }
    }
    if (cur.length > 1) out.push(cur);
    return out;
  },

  LEGENDE_DROITES: 'Points placés reliés par des lignes droites entre voisins placés : ce n\'est pas le tracé de la route. Un point non placé coupe la ligne.',

  /** Légende de la carte de l'édition, selon ce qui est dessiné. */
  legendeCarteEdition(dessinees, tracees) {
    if (!tracees) return 'Les lieux placés de chaque étape, reliés en ligne droite entre voisins placés. Ce n\'est pas le tracé de la route.';
    const reste = dessinees - tracees;
    return `${tracees === 1 ? 'Une étape tracée' : `${tracees} étapes tracées`} sur les routes d'aujourd'hui entre les lieux placés ` +
      '(BRouter, © les contributeurs d\'OpenStreetMap) — pas le tracé officiel de l\'époque ; en pointillé, les tronçons incertains.' +
      (reste > 0 ? ` ${reste === 1 ? 'Une autre étape est en lignes droites' : `${reste} autres étapes sont en lignes droites`} entre lieux placés, faute de tracé.` : '');
  },

  /** Fait télécharger un texte comme fichier (GPX fabriqué dans la page). */
  telecharger(nom, texte, doc = document) {
    const url = URL.createObjectURL(new Blob([texte], { type: 'application/gpx+xml' }));
    const a = doc.createElement('a');
    a.href = url;
    a.download = nom;
    doc.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  /** Profil des altitudes imprimées (km imprimés et mesurés), en SVG. */
  /** Libellés de la page d'édition qui dépendent de la source : « profil »
   * ne se dit pas d'une édition tirée d'un itinéraire (règle 27). */
  libellesSource(stages) {
    const tiers = stages.length > 0 && stages.every((s) => EF.motSource(s).tiers);
    return tiers
      ? { tiers, colonneKm: 'Itinéraire (km)', colonneControle: 'Part contrôlée : routés pour itinéraire (couverture)', relief: 'Altitudes', sansAltitude: 'L\'itinéraire publié par un site tiers ne donne pas d\'altitude.' }
      : { tiers, colonneKm: 'Profil (km)', colonneControle: 'Part contrôlée : routés pour profil (couverture)', relief: 'Profil des altitudes imprimées', sansAltitude: 'Moins de deux altitudes imprimées : pas de profil.' };
  },

  /** En-têtes et colonnes de la page d'édition selon la source. */
  appliquerSource(doc, stages) {
    const lib = EFEdition.libellesSource(stages);
    doc.getElementById('col-km').textContent = lib.colonneKm;
    doc.getElementById('col-controle').textContent = lib.colonneControle;
    // Sans altitude dans la source, la colonne serait vide d'un bout à l'autre.
    doc.getElementById('stage-points').classList.toggle('sans-altitude', lib.tiers);
  },

  profileSvg(points, etape) {
    const pts = points.filter((p) => p.altitude_m != null && p.km != null);
    if (pts.length < 2) return `<p class="meta-line">${EF.esc(EFEdition.libellesSource(etape ? [etape] : []).sansAltitude)}</p>`;
    const W = 900;
    const H = 220;
    const pad = { l: 44, r: 12, t: 12, b: 28 };
    const kmMax = Math.max(...pts.map((p) => p.km)) || 1;
    const aMin = Math.min(...pts.map((p) => p.altitude_m));
    const aMax = Math.max(...pts.map((p) => p.altitude_m));
    const span = Math.max(aMax - aMin, 100);
    const x = (km) => pad.l + (km / kmMax) * (W - pad.l - pad.r);
    const y = (a) => H - pad.b - ((a - aMin) / span) * (H - pad.t - pad.b);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.km).toFixed(1)},${y(p.altitude_m).toFixed(1)}`).join(' ');
    const dots = pts.map((p) => `<circle cx="${x(p.km).toFixed(1)}" cy="${y(p.altitude_m).toFixed(1)}" r="3" fill="${p.altitude_doubtful ? '#a15818' : '#141414'}">` +
      `<title>${EF.esc(p.label)} — km ${EF.esc(EFEdition.kmText(p))}, ${EF.esc(EFEdition.altText(p))}</title></circle>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Profil des altitudes imprimées, de ${aMin} à ${aMax} m sur ${EF.dec(kmMax)} km" style="width:100%;height:auto;background:#fff">` +
      `<line x1="${pad.l}" y1="${H - pad.b}" x2="${W - pad.r}" y2="${H - pad.b}" stroke="#ddd5c2"/>` +
      `<text x="${pad.l - 6}" y="${y(aMax) + 4}" text-anchor="end" font-size="11" fill="#6b6b6b">${aMax} m</text>` +
      `<text x="${pad.l - 6}" y="${y(aMin) + 4}" text-anchor="end" font-size="11" fill="#6b6b6b">${aMin} m</text>` +
      `<text x="${W - pad.r}" y="${H - 8}" text-anchor="end" font-size="11" fill="#6b6b6b">${EF.dec(kmMax)} km</text>` +
      `<path d="${line}" fill="none" stroke="#c0392b" stroke-width="2"/>${dots}</svg>`;
  },

  /** Titre d'une édition (issue #707) : « Tour de France » en surtitre,
   * l'année en grand. L'espace entre les deux garde au h1 le texte
   * « Tour de France 1975 » pour un lecteur d'écran. */
  /** Faut-il emmener le visiteur à l'étape du lien ? Oui pour une arrivée
   * ordinaire ; non pour un retour arrière ou un rechargement, où le
   * navigateur rend sa position au visiteur (issue #966). */
  arriveeParLien(typeNavigation) {
    return typeNavigation !== 'back_forward' && typeNavigation !== 'reload';
  },

  /** Le visiteur a-t-il fait défiler lui-même depuis l'arrivée ? Vrai quand
   * le titre a quitté sa place alors que la page n'a pas changé de hauteur
   * (un bloc chargé au-dessus change la hauteur : ce n'est pas lui). */
  aDefile(arrivee, maintenant) {
    return maintenant.hauteur === arrivee.hauteur && Math.abs(maintenant.haut - arrivee.haut) > 4;
  },

  titreHtml(year) {
    return `<span class="surtitre">Tour de France</span> <span class="millesime">${EF.esc(String(year))}</span>`;
  },

  /** Palmarès (issue #767) : nom en texte échappé, lié à la fiche du coureur
   * (issue #781 ; la fiche porte le lien Wikidata) ; une place vacante le
   * dit, jamais comblée. '' sans donnée (pas de section). */
  palmaresHtml(p) {
    const lignes = p && Array.isArray(p.lignes) ? p.lignes : [];
    const wd = (u) => typeof u === 'string' && /^https:\/\/www\.wikidata\.org\/wiki\/Q\d+$/.test(u);
    const rows = lignes.filter((l) => l && typeof l.libelle === 'string').map((l) => {
      const qui = l.vacant === true ? '<em>place déclarée vacante</em>'
        : l.coureur && typeof l.coureur.nom === 'string' && wd(l.coureur.url) ? `<a href="/coureurs.html?id=${EF.esc(l.coureur.url.slice(l.coureur.url.lastIndexOf('/') + 1))}">${EF.esc(l.coureur.nom)}</a>` : null;
      return qui ? `<tr><th scope="row">${EF.esc(l.libelle)}</th><td>${qui}</td></tr>` : '';
    }).join('');
    if (!rows || !wd(p.source)) return '';
    // Conteneur défilant comme les autres tableaux : à 375 px et texte à 200 %,
    // les noms longs débordaient (e2e).
    return `<div class="card scrollx" tabindex="0" role="region" aria-label="Palmarès (tableau défilant)"><table class="stats aligne palmares"><tbody>${rows}</tbody></table></div>` +
      `<p class="meta-line">Source : <a href="${EF.esc(p.source)}" rel="noopener">Wikidata</a> (CC0).` +
      // Relecture adverse : la note ne vaut que là où Wikidata déclare une
      // place vacante (2006 ou 2010 y ont un suivant promu).
      `${lignes.some((l) => l && l.vacant === true) ? ' Place déclarée vacante par Wikidata après un déclassement : elle n’est pas attribuée au suivant.' : ''}</p>`;
  },

  MOIS: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],

  /** « 4 juillet » d'une date ISO (sans fuseau : la chaîne est lue telle
   * quelle, jamais par Date) ; '' pour autre chose. */
  dateText(iso, avecAnnee = false) {
    const m = typeof iso === 'string' ? iso.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
    if (!m || !EFEdition.MOIS[Number(m[2]) - 1]) return '';
    const j = Number(m[3]);
    return `${j === 1 ? '1er' : j} ${EFEdition.MOIS[Number(m[2]) - 1]}${avecAnnee ? ` ${m[1]}` : ''}`;
  },

  /** « du 4 au 25 juillet 2004 » : première et dernière dates des étapes
   * transcrites — pas celles de l'édition si la transcription est
   * partielle, d'où le libellé de resumeText. '' sans date. */
  datesText(stages) {
    const ds = (stages || []).map((x) => x.date).filter((d) => EFEdition.dateText(d)).sort();
    if (!ds.length) return '';
    const a = ds[0];
    const b = ds[ds.length - 1];
    if (a === b) return `le ${EFEdition.dateText(a, true)}`;
    const memeMois = a.slice(0, 7) === b.slice(0, 7);
    return `du ${memeMois ? EFEdition.dateText(a).split(' ')[0] : EFEdition.dateText(a)} au ${EFEdition.dateText(b, true)}`;
  },

  /** Vainqueur d'une étape, en HTML échappé. Une victoire retirée depuis
   * est dite, jamais effacée ni réattribuée ; '—' sans vainqueur connu. */
  vainqueurHtml(v) {
    if (v && typeof v.equipe === 'string' && v.equipe) return `${EF.esc(v.equipe)} <span class="meta-line">(par équipes)</span>`;
    const cs = v && Array.isArray(v.coureurs) ? v.coureurs.filter((c) => c && typeof c.nom === 'string' && c.nom) : [];
    if (!cs.length) return '—';
    // Le nom reste celui de la source ; `id` (élément Wikidata) mène à la
    // fiche du coureur, même si elle le nomme autrement (issue #1131).
    const nom = (c) => (/^Q\d+$/.test(c.id || '') ? `<a href="/coureurs.html?id=${c.id}">${EF.esc(c.nom)}</a>` : EF.esc(c.nom));
    const noms = cs.map((c) => `${nom(c)}${typeof c.pays === 'string' && /^[A-Z]{3}$/.test(c.pays) ? ` <abbr class="pays">${EF.esc(c.pays)}</abbr>` : ''}`).join(' et ');
    return v.retiree === true ? `<s>${noms}</s> <span class="meta-line">victoire retirée depuis</span>` : noms;
  },

  /** Ligne sous le titre : dates, étapes transcrites, vainqueur final
   * (palmarès Wikidata ; une place vacante est dite). Texte seul. */
  resumeText(p) {
    const morceaux = [];
    const dates = EFEdition.datesText(p.stages);
    if (dates) morceaux.push(`Étapes transcrites courues ${dates}`);
    const n = (p.stages || []).length;
    morceaux.push(`${n} étape${n > 1 ? 's' : ''} transcrite${n > 1 ? 's' : ''} village par village`);
    const v = p.palmares && Array.isArray(p.palmares.lignes) ? p.palmares.lignes.find((l) => l && l.cle === 'vainqueur') : null;
    if (v && v.vacant === true) morceaux.push('victoire finale déclarée vacante');
    else if (v && v.coureur && typeof v.coureur.nom === 'string') morceaux.push(`vainqueur : ${v.coureur.nom}`);
    // Un numéro qui manque est dit (#1029), jamais pris pour une erreur ;
    // « au moins » : demi-étapes et fin d'édition ne se déduisent pas d'ici.
    const nums = new Set((p.stages || []).map((s) => parseInt(s.key, 10)).filter((k) => k > 0));
    const manquent = [];
    for (let k = 1; k < Math.max(0, ...nums); k++) if (!nums.has(k)) manquent.push(k);
    const absentes = manquent.length
      ? ` Il manque au moins ${manquent.length > 1 ? `les étapes ${manquent.join(', ')}` : `l'étape ${manquent[0]}`}.` : '';
    return `${morceaux.join(' · ')}.${absentes}`;
  },

  /** Liens vers les éditions transcrites voisines ; '' sans voisine. */
  voisinesHtml(p) {
    const an = (y) => (Number.isInteger(y) ? y : null);
    const a = an(p.precedente);
    const b = an(p.suivante);
    return [a ? `<a href="edition.html?annee=${a}" rel="prev">← ${a}</a>` : '', b ? `<a href="edition.html?annee=${b}" rel="next">${b} →</a>` : '']
      .filter(Boolean).join(' ');
  },

  /** Type d'une étape (#1023), en pastille ; '' quand la donnée manque. */
  typeHtml(type) {
    return typeof type === 'string' && type ? ` <span class="badge">${EF.esc(EF.libelleType(type))}</span>` : '';
  },

  /** Source des dates et des vainqueurs d'étape : lien Wikipédia (en)
   * vérifié, licence citée ; '' sinon. */
  sourceEtapesHtml(url, types = false) {
    if (typeof url !== 'string' || !/^https:\/\/en\.wikipedia\.org\/wiki\/\d{4}_Tour_de_France$/.test(url)) return '';
    return `Dates${types ? ', types d\'étape' : ''} et vainqueurs d'étape : <a href="${EF.esc(url)}" rel="noopener">Wikipédia (en)</a>, CC BY-SA. ` +
      'Une victoire retirée depuis est signalée d\'après Wikidata (CC0).';
  },

  /** « Pour aller plus loin » (issue #774) : pages de l'édition ailleurs,
   * en liens seulement (https vérifié ici aussi : le JSON peut venir d'une
   * copie modifiée du site). Sans Q-id : « sans correspondance Wikidata ». */
  liensHtml(l) {
    const liens = (l && Array.isArray(l.liens) ? l.liens : [])
      .filter((x) => x && typeof x.url === 'string' && /^https:\/\/[^/\s"'<>]+\//.test(x.url) && typeof x.libelle === 'string');
    // Pas de champ `liens` (fichier d'avant #774) : rien, pas d'affirmation.
    if (!l || typeof l !== 'object' || !('qid' in l)) return '';
    if (!l.qid || !liens.length) return '<p class="meta-line">Sans correspondance Wikidata pour cette édition.</p>';
    const items = liens.map((x) => `<li><a href="${EF.esc(x.url)}" rel="noopener">${EF.esc(x.libelle)}</a>` +
      `${typeof x.note === 'string' && x.note ? ` <span class="meta-line">(${EF.esc(x.note)})</span>` : ''}</li>`).join('');
    return `<ul class="liens-edition">${items}</ul><p class="meta-line">Liens tirés de Wikidata (CC0) ; ces pages ne sont pas sur ÉtapeForge.</p>`;
  },
};

if (typeof module !== 'undefined') module.exports = EFEdition;

if (typeof document !== 'undefined') {
  let page = null;
  // Fiches de reconstitution par année et par étape (issue #698), lues une
  // fois ; sans elles la page reste entière, sans le renvoi.
  let reconstitutions = {};
  let etapeAffichee = null;
  function majReference() {
    const el = document.getElementById('stage-reference');
    const ref = page && etapeAffichee != null ? EFEdition.referenceHtml(page.year, etapeAffichee, (reconstitutions[page.year] || {})[etapeAffichee], page.stages.find((x) => x.key === etapeAffichee)) : '';
    el.innerHTML = ref;
    el.hidden = !ref;
  }
  EF.api('/api/reconstitutions').then((r) => { reconstitutions = r && typeof r === 'object' ? r : {}; majReference(); }).catch(() => {});
  let map = null;
  let carteEdition = null;
  // Tracés routés de l'édition affichée (Epic 49) : { etapes, pas_alt_m },
  // ou null quand l'édition n'en a pas — les lignes droites restent alors.
  let traces = null;

  /** Tracé à jour et lisible de l'étape, ou null. */
  function traceDe(s) {
    const t = traces && traces.etapes ? traces.etapes[s.key] : null;
    if (!EFTrace.valide(t) || t.lieux.some((i) => !s.points[i])) return null;
    return t;
  }

  /** Dessine une étape : son tracé routé (plein, ou en pointillé là où il
   * est incertain) s'il existe, sinon les lignes droites entre voisins
   * placés. Retourne les points dessinés, pour le cadrage. */
  function dessinerEtape(s, cible, surLigne) {
    const t = traceDe(s);
    const tous = [];
    const morceaux = t ? EFTrace.morceaux(t, s.points) : EFEdition.runs(s.points).map((points) => ({ sur: true, points }));
    for (const m of morceaux) {
      // Liseré sombre sous le tracé (issue #704) : lisible sur les tuiles.
      L.polyline(m.points, { color: '#141414', weight: 6, opacity: m.sur ? 0.85 : 0.35, interactive: false }).addTo(cible);
      const ligne = L.polyline(m.points, { color: '#c0392b', weight: 3, opacity: 1, dashArray: m.sur ? null : '2 7' }).addTo(cible);
      if (surLigne) surLigne(ligne);
      tous.push(...m.points);
    }
    return tous;
  }
  // L'adresse nomme-t-elle l'année affichée (`?annee=` couverte, ou année
  // choisie dans la liste : setUrl l'écrit) ?
  let anneeDansLAdresse = false;
  // Année demandée et absente : l'adresse la garde à l'ouverture, sinon elle
  // nommait l'édition montrée à sa place (issue #1044).
  let garderAdresse = false;

  const stageLabel = (s) => `${EF.etapeNom(s.key)} — ${s.depart || '?'} → ${s.arrivee || '?'}`;

  function setUrl(year, key) {
    if (garderAdresse) return;
    const u = new URL(location.href);
    u.searchParams.set('annee', year);
    if (key) u.searchParams.set('etape', key); else u.searchParams.delete('etape');
    history.replaceState(null, '', u);
  }

  function renderStats(p) {
    const checked = p.stages.filter((s) => s.check);
    const pts = p.stages.reduce((n, s) => n + s.points.length, 0);
    const placed = p.stages.reduce((n, s) => n + s.placed, 0);
    const tiles = [
      { v: p.stages.length, l: 'étapes transcrites' },
      { v: `${placed} / ${pts}`, l: 'points placés' },
      { v: `${checked.filter((s) => s.check.within).length} / ${checked.length}`, l: 'étapes contrôlées dans la tolérance' },
    ];
    document.getElementById('edition-stats').innerHTML = tiles
      .map((t) => `<div class="stat"><div class="v">${EF.esc(t.v)}</div><div class="l">${EF.esc(t.l)}</div></div>`).join('');
  }

  /** Onglet : l'édition, et l'étape quand l'adresse ou le visiteur l'a
   * désignée (#1127). */
  const titreOnglet = (annee, s) => `Tour de France ${annee}${s ? `, ${EF.etapeBas(s.key)} : ${s.depart || '?'} → ${s.arrivee || '?'}` : ' — parcours village par village'} — ÉtapeForge`;

  function renderEntete(p) {
    document.getElementById('edition-titre').innerHTML = EFEdition.titreHtml(p.year);
    document.title = titreOnglet(p.year);
    document.getElementById('edition-resume').textContent = EFEdition.resumeText(p);
    document.getElementById('edition-voisines').innerHTML = EFEdition.voisinesHtml(p);
    // Page complète de l'édition, lisible sans script (story 50.1).
    // Adresse de référence seulement si l'adresse désigne cette année :
    // `edition.html` nu reste la page d'entrée des éditions (sitemap).
    EF.pageLisible(document, `partage/edition-${p.year}.html`, document.getElementById('edition-voisines'), undefined, anneeDansLAdresse);
    document.getElementById('edition-source-etapes').innerHTML = EFEdition.sourceEtapesHtml(p.source_etapes, p.stages.some((e) => e.type));
    EFEdition.appliquerSource(document, p.stages);
  }

  /** Carte de l'édition : une ligne par étape (lieux placés reliés en
   * ligne droite), cliquable ; le tableau reste l'équivalent au clavier. */
  function renderCarteEdition(p) {
    if (carteEdition) carteEdition.remove();
    carteEdition = L.map('edition-map');
    EF.addBaseLayers(carteEdition, 0, 0);
    const tous = [];
    // Étapes sans tracé ni deux lieux placés voisins : aucune ligne, et c'est dit.
    const sans = p.stages.filter((s) => !traceDe(s) && !EFEdition.runs(s.points).length).map((s) => s.key);
    document.getElementById('edition-map-absentes').textContent = EFEdition.absentesCarteTexte(sans);
    document.getElementById('edition-map-legende').textContent = EFEdition.legendeCarteEdition(p.stages.length - sans.length, p.stages.filter((s) => traceDe(s)).length);
    for (const s of p.stages) {
      const ouvrir = () => {
        document.getElementById('sel-stage').value = s.key;
        showStage(s.key, true);
      };
      tous.push(...dessinerEtape(s, carteEdition, (ligne) => ligne.bindTooltip(EF.esc(stageLabel(s)), { sticky: true }).on('click', ouvrir)));
    }
    if (tous.length) carteEdition.fitBounds(L.latLngBounds(tous), { padding: [24, 24] });
    else carteEdition.setView([46.6, 2.5], 5);
  }

  function renderStages(p) {
    const { vide } = EFEdition;
    document.querySelector('#edition-stages tbody').innerHTML = p.stages.map((s) => {
      const date = EFEdition.dateText(s.date) || '—';
      const km = s.distance_km == null ? '—' : EF.dec(s.distance_km);
      const dPlus = EFTrace.dPlusTexte(traceDe(s), s);
      const vainqueur = EFEdition.vainqueurHtml(s.vainqueur);
      return `<tr>
        <td><button type="button" class="row-toggle" data-key="${EF.esc(s.key)}" aria-label="Voir ${EF.esc(EF.laEtape(s.key))}">${s.key === '0' ? 'Prologue' : EF.esc(s.key)}</button></td>
        <td${vide(date)}>${EF.esc(date)}</td>
        <td>${EF.esc(s.depart || '?')} → ${EF.esc(s.arrivee || '?')}${EFEdition.typeHtml(s.type)}${s.partial ? ' <span class="badge">partielle</span>' : ''}</td>
        <td${vide(km)}>${EF.esc(km)}</td>
        <td${vide(dPlus)}>${EF.esc(dPlus)}</td>
        <td${vide(vainqueur)}>${vainqueur}</td>
        <td>${EF.esc(EFEdition.deltaText(s.check))}</td>
      </tr>`;
    }).join('');
    EF.labelCells(document.getElementById('edition-stages'));
    document.getElementById('edition-denivele').textContent = EFTrace.dPlusEdition(p.stages.map((s) => [s.key, traceDe(s), s]), p.stages.length);
    document.querySelector('#edition-controle-table tbody').innerHTML = p.stages.map((s) => `<tr>
        <td>${s.key === '0' ? 'Prologue' : EF.esc(s.key)}</td>
        <td>${EF.esc(EFEdition.coverageText(s.check))}</td>
        <td>${EF.esc(EFEdition.deltaText(s.check))}</td>
        <td>${s.placed} / ${s.points.length}</td>
      </tr>`).join('');
    EF.labelCells(document.getElementById('edition-controle-table'));
    for (const b of document.querySelectorAll('#edition-stages button[data-key]')) {
      b.addEventListener('click', () => {
        document.getElementById('sel-stage').value = b.dataset.key;
        showStage(b.dataset.key, true);
      });
    }
  }

  function renderMap(s) {
    if (map) map.remove();
    map = L.map('map');
    // Fond OSM par défaut, le plan IGN restant au choix : le plan IGN ne
    // couvre que la France, et EF.inFrance (une boîte englobante) compte
    // Barcelone ou Cologne comme françaises — les étapes à l'étranger
    // restaient en blanc (vu sur 1965/11).
    EF.addBaseLayers(map, 0, 0);
    const layer = L.layerGroup().addTo(map);
    const dessines = dessinerEtape(s, layer);
    const placed = s.points.filter((p) => p.placed);
    for (const p of placed) {
      L.circleMarker([p.lat, p.lon], { radius: p.kind === 'col' || p.kind === 'côte' ? 6 : 4, color: '#141414', fillColor: p.kind === 'col' || p.kind === 'côte' ? '#ffd320' : '#fff', fillOpacity: 1, weight: 2 })
        .bindTooltip(`${EF.esc(p.label)} — km ${EF.esc(EFEdition.kmText(p))}`)
        .addTo(layer);
    }
    const cadre = [...dessines, ...placed.map((p) => [p.lat, p.lon])];
    if (cadre.length) map.fitBounds(L.latLngBounds(cadre), { padding: [24, 24] });
    else map.setView([46.6, 2.5], 5);
  }

  // Étape montrée par défaut (ni adresse ni visiteur) : hors du titre.
  let parDefaut = false;

  function showStage(key, scroll) {
    const s = page.stages.find((x) => x.key === key) || page.stages[0];
    if (!s) return;
    setUrl(page.year, s.key);
    document.title = titreOnglet(page.year, parDefaut ? null : s);
    parDefaut = false;
    const jour = EFEdition.dateText(s.date, true);
    document.getElementById('stage-title').textContent = `${stageLabel(s)}${jour ? `, ${jour}` : ''}`;
    const gagne = (s.type ? `<p><strong>Type d'étape :</strong> ${EF.esc(EF.libelleType(s.type))}</p>` : '') +
      (s.vainqueur ? `<p><strong>Vainqueur de l'étape :</strong> ${EFEdition.vainqueurHtml(s.vainqueur)}</p>` : '');
    const src = EFEdition.sourceHtml(s.source_url, s);
    const circuit = s.circuit_km != null ? ` Circuit final à partir du km ${EF.esc(EF.dec(s.circuit_km))}.` : '';
    document.getElementById('stage-check').innerHTML = `${gagne}<p><strong>Distance ${EF.motSource(s).du} :</strong> ${EF.esc(s.distance_km == null ? '—' : EF.dec(s.distance_km))} km.` +
      ` <strong>Reconstitution :</strong> ${EF.esc(EFEdition.checkText(s.check, s))}.${circuit}${src}</p>`;
    etapeAffichee = s.key;
    document.getElementById('etape-absente').style.display = 'none'; // ne vaut que pour l'étape demandée
    const voir = document.getElementById('voir-etape');
    voir.textContent = EFEdition.voirEtapeTexte(s);
    voir.hidden = false;
    majReference();
    document.getElementById('stage-note').textContent = s.note || '';
    document.getElementById('stage-note-bloc').hidden = !s.note;
    const t = traceDe(s);
    const legende = t ? EFTrace.legendeParties(t, s) : { resume: EFEdition.LEGENDE_DROITES, limites: '' };
    document.getElementById('stage-map-legende').textContent = legende.resume;
    document.getElementById('stage-map-limites').textContent = legende.limites;
    document.getElementById('stage-map-limites-bloc').hidden = !legende.limites;
    document.getElementById('stage-profile-titre').textContent = t ? 'Relief le long du tracé' : EFEdition.libellesSource([s]).relief;
    const boite = document.getElementById('stage-profile');
    boite.innerHTML = t ? EFTrace.profilSvg(t, traces.pas_alt_m, s.points, boite.clientWidth, s) : EFEdition.profileSvg(s.points, s);
    document.getElementById('stage-profile-note').textContent = t ? EFTrace.chiffresTexte(t, traces.pas_alt_m, s) : '';
    const gpx = document.getElementById('stage-gpx');
    gpx.hidden = !t;
    gpx.onclick = t ? () => EFEdition.telecharger(EFTrace.nomFichier(page.year, s.key), EFTrace.gpx(page.year, s, t, traces.pas_alt_m)) : null;
    document.getElementById('stage-gpx-note').hidden = !t;
    // Carnet de route (41.11t-bis) : seulement sur une étape tracée.
    const carnet = t ? EFCarnet.tronconsTrace(t, EFTrace.altitudes(t, traces.pas_alt_m), s.points, EFTrace) : [];
    document.getElementById('stage-carnet-bloc').hidden = !carnet.length;
    const boiteCarnet = document.getElementById('stage-carnet');
    boiteCarnet.textContent = '';
    if (carnet.length) EFCarnet.render(boiteCarnet, carnet, (v) => EF.dec(v), { titreKm: 'Km du tracé' });
    document.querySelector('#stage-points tbody').innerHTML = s.points.map((p) => `<tr${p.placed ? '' : ' style="color:var(--texte2)"'}>
        <td>${EF.esc(EFEdition.kmText(p))}</td><td>${EFEdition.labelHtml(p)}</td><td>${EF.esc(EFEdition.kindText(p))}</td>
        <td${EFEdition.vide(EFEdition.altText(p))}>${EF.esc(EFEdition.altText(p))}</td><td${p.placed ? ' class="place"' : ''}>${EF.esc(EFEdition.placedText(p))}</td></tr>`).join('');
    EF.labelCells(document.getElementById('stage-points'));
    renderMap(s);
    showRecit(s.key);
    if (scroll) {
      // Lien vers une étape (?etape=, issue #696) : le détail est sous le
      // tableau ; on y va et on y place le focus (lecteurs d'écran, clavier).
      const titre = document.getElementById('stage-title');
      titre.setAttribute('tabindex', '-1');
      // Arrivée par un lien : saut direct, un défilement animé est coupé par
      // les blocs qui se chargent au-dessus (issue #966).
      document.getElementById('stage-detail').scrollIntoView({ behavior: scroll === 'direct' ? 'auto' : 'smooth' });
      titre.focus({ preventScroll: true });
    }
  }

  // Lien vers une étape : les blocs chargés ensuite au-dessus (récit,
  // comparaison) repoussent le détail. On y revient une fois, sauf si le
  // visiteur a déjà fait défiler lui-même (issue #966).
  let recalage = null;
  let premierChargement = true;
  const mesureArrivee = () => ({
    hauteur: document.documentElement.scrollHeight,
    haut: document.getElementById('stage-detail').getBoundingClientRect().top,
  });
  function suivreArrivee() {
    const etat = { bouge: false, arrivee: mesureArrivee() };
    const noter = () => { etat.bouge = true; };
    for (const ev of ['wheel', 'touchmove', 'keydown', 'pointerdown']) window.addEventListener(ev, noter, { once: true, passive: true });
    // Barre de défilement, recherche dans la page, aide technique : aucun
    // de ces événements, mais un défilement (relecture adverse).
    etat.surDefilement = () => { if (EFEdition.aDefile(etat.arrivee, mesureArrivee())) etat.bouge = true; };
    window.addEventListener('scroll', etat.surDefilement, { passive: true });
    recalage = etat;
  }
  function recaler() {
    const etat = recalage;
    recalage = null;
    if (!etat) return;
    window.removeEventListener('scroll', etat.surDefilement);
    if (!etat.bouge) document.getElementById('stage-detail').scrollIntoView();
  }

  // Récits de l'édition affichée, chargés une fois par année (issue #712).
  let recits = { year: null, map: {} };
  async function chargerRecits(year) {
    if (recits.year === year) return;
    // Objet propre à cette année : une réponse tardive d'une autre année
    // ne peut pas s'y écrire (relecture adverse #677).
    const courant = { year, map: {}, edition: null, comparaison: null, comparaisonTexte: null };
    recits = courant;
    try {
      const r = await EF.api(`/api/recits/${encodeURIComponent(year)}`);
      courant.map = r.recits || {};
      courant.edition = r.edition || null;
      courant.comparaison = r.comparaison || null;
      courant.comparaisonTexte = r.comparaison_texte || null;
    } catch {
      // Sans récit, la section reste masquée ; nouvel essai au prochain
      // chargement de l'année (pas d'échec mis en cache).
      if (recits.year === year) recits.year = null;
    }
  }

  function afficherComparaison(c, texte) {
    const box = document.getElementById('edition-comparaison');
    const html = EFEdition.comparaisonHtml(c);
    box.innerHTML = html || '';
    box.hidden = !html;
    // Texte rédigé par Claude (#680) : après le titre, texte seul.
    const n = html && EFEdition.comparaisonTexteNode(document, texte);
    if (n) box.querySelector('h2').after(n);
  }

  /** Récit de l'étape : texte seul (jamais innerHTML pour un texte produit
   * par un modèle), avec son avertissement, comme sur la fiche d'étape. */
  function showRecit(key) {
    EFEdition.remplirRecit(document, recits.map[key]);
  }

  function afficherPalmares(p) {
    const html = p ? EFEdition.palmaresHtml(p) : '';
    document.getElementById('edition-palmares-contenu').innerHTML = html;
    document.getElementById('edition-palmares').hidden = !html;
  }

  function afficherLiens(l) {
    const html = l ? EFEdition.liensHtml(l) : '';
    document.getElementById('edition-liens-contenu').innerHTML = html;
    document.getElementById('edition-liens').hidden = !html;
  }

  /** Erreur de chargement : dite en haut de page, et le contenu d'une
   * autre édition ne reste pas dessous (relecture adverse #917 : le titre
   * et le vainqueur de l'année précédente restaient affichés). */
  function showError(err, year) {
    document.getElementById('voir-etape').hidden = true; // son étape n'est plus affichée
    const box = document.getElementById('edition-erreur');
    box.textContent = `Données indisponibles${year ? ` pour l'édition ${year}` : ''} : ${err.message}`;
    box.hidden = false;
    document.getElementById('edition-contenu').hidden = true;
    document.getElementById('edition-titre').textContent = year ? `Tour de France ${year}` : 'Le Tour de France, édition par édition';
    document.getElementById('edition-resume').textContent = '';
    document.getElementById('edition-voisines').innerHTML = '';
    // Ni lien ni adresse de référence de l'édition précédente.
    EF.pageLisible(document, null);
  }

  async function loadYear(year, key) {
    // Le récit de l'année précédente ne reste pas sous la nouvelle année.
    EFEdition.remplirPresentation(document, null);
    afficherComparaison(null);
    // Les liens de l'année précédente non plus (relecture adverse, #774).
    afficherLiens(null);
    afficherPalmares(null);
    try {
      const reponse = await EF.api(`/api/itineraries/${encodeURIComponent(year)}`);
      // Tracés routés : demandés seulement si l'édition en a, et
      // facultatifs — un fichier illisible laisse les lignes droites.
      const tr = reponse && reponse.traces === true
        ? await EF.api(`/api/traces/${encodeURIComponent(year)}`).catch(() => null) : null;
      // Changement d'année rapide : une réponse arrivée après une demande
      // plus récente n'écrase pas l'affichage (relecture adverse, #767).
      if (String(year) !== String(document.getElementById('sel-year').value || year)) return;
      page = reponse;
      traces = tr && tr.etapes && Number.isFinite(tr.pas_alt_m) && tr.pas_alt_m > 0 ? tr : null;
    } catch (err) {
      // Même garde pour une erreur périmée (revue de fin de routine du 09/12).
      if (String(year) !== String(document.getElementById('sel-year').value || year)) return;
      showError(err, year);
      return;
    }
    document.getElementById('edition-erreur').hidden = true;
    document.getElementById('edition-contenu').hidden = false;
    const sel = document.getElementById('sel-stage');
    sel.innerHTML = page.stages.map((s) => `<option value="${EF.esc(s.key)}">${EF.esc(stageLabel(s))}</option>`).join('');
    if (key && page.stages.some((s) => s.key === key)) sel.value = key;
    renderEntete(page);
    renderCarteEdition(page);
    renderStats(page);
    renderStages(page);
    afficherLiens(page.liens);
    afficherPalmares(page.palmares);
    // Récit chargé sans bloquer l'affichage (relecture adverse) : bonus.
    const annee = page.year;
    EFEdition.remplirPresentation(document, null);
    chargerRecits(annee).then(() => {
      if (page.year !== annee) return;
      showRecit(sel.value);
      EFEdition.remplirPresentation(document, recits.edition);
      afficherComparaison(recits.comparaison, recits.comparaisonTexte);
      recaler();
    });
    const nav = typeof performance !== 'undefined' && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    const lien = !!(key && sel.value === key) && EFEdition.arriveeParLien(premierChargement && nav ? nav.type : 'navigate');
    premierChargement = false;
    if (recalage) window.removeEventListener('scroll', recalage.surDefilement);
    recalage = null;
    parDefaut = !(key && sel.value === key);
    showStage(sel.value, lien ? 'direct' : false);
    if (lien) suivreArrivee();
  }

  document.addEventListener('DOMContentLoaded', async () => {
    await EF.initChrome('edition');
    let index;
    try {
      index = await EF.api('/api/itineraries');
    } catch (err) {
      showError(err);
      return;
    }
    if (!index.length) {
      showError(new Error('aucune édition curée'));
      return;
    }
    const sel = document.getElementById('sel-year');
    sel.innerHTML = index.map((e) => `<option value="${e.year}">${e.year} — ${e.stages} étapes</option>`).join('');
    const asked = EF.qs('annee');
    const couverte = index.some((e) => String(e.year) === asked);
    const year = couverte ? asked : String(index[index.length - 1].year);
    if (asked && !couverte) {
      // Année non transcrite (issue #712) : dit, avec les plus proches —
      // l'édition la plus récente s'affichait sans un mot.
      const note = document.getElementById('annee-absente');
      note.innerHTML = EFEdition.anneeAbsenteHtml(asked, index, year);
      garderAdresse = true;
      note.style.display = '';
    }
    sel.value = year;
    anneeDansLAdresse = couverte;
    sel.addEventListener('change', () => {
      anneeDansLAdresse = true;
      garderAdresse = false;
      // La note d'une année non transcrite ne vaut que pour l'année
      // demandée (revue de fin de routine du 03/12 : elle restait affichée
      // au-dessus de l'édition choisie ensuite).
      document.getElementById('annee-absente').style.display = 'none';
      loadYear(sel.value, null);
    });
    document.getElementById('sel-stage').addEventListener('change', (ev) => showStage(ev.target.value, false));
    // Le détail est loin sous la liste (issue #1002). Un lien plutôt qu'un
    // défilement d'office : au clavier, chaque flèche déplacerait la page.
    document.getElementById('voir-etape').addEventListener('click', (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
      ev.preventDefault();
      showStage(document.getElementById('sel-stage').value, true);
    });
    // Le profil du tracé est dessiné à la largeur de la page : redessiné
    // quand elle change (rotation du téléphone), sans toucher au reste.
    let largeurVue = window.innerWidth;
    let attente = null;
    window.addEventListener('resize', () => {
      if (window.innerWidth === largeurVue) return;
      largeurVue = window.innerWidth;
      clearTimeout(attente);
      attente = setTimeout(() => {
        const s = page && page.stages.find((x) => x.key === document.getElementById('sel-stage').value);
        const t = s && traceDe(s);
        const boite = document.getElementById('stage-profile');
        if (t) boite.innerHTML = EFTrace.profilSvg(t, traces.pas_alt_m, s.points, boite.clientWidth, s);
      }, 150);
    });
    const etape = EF.qs('etape');
    await loadYear(year, etape);
    garderAdresse = false;
    // Étape inconnue de l'édition : dit, la première s'affichait sans un mot
    // (story 49.18). Rien si l'année elle-même n'est pas couverte, ni si une
    // autre édition a été choisie pendant le chargement.
    if (etape && (couverte || !asked) && page && String(page.year) === year && !page.stages.some((s) => s.key === etape)) {
      const note = document.getElementById('etape-absente');
      note.textContent = EFEdition.etapeAbsenteTexte(etape, year, page.stages.map((s) => s.key), document.getElementById('sel-stage').value);
      note.style.display = '';
    }
  });
}
