'use strict';
/* global EFTrace */
// Le Tour en chiffres (issue #770, story 44.7) : GET /api/chiffres en local,
// data/chiffres.json sur le site statique (pipeline/chiffres.js). Un
// graphique SVG par série, sa source nommée, et le tableau de ses données
// dessous ; les années sans Tour sont marquées.

const EFChiffres = {
  /** Séries affichées : clé, titre, valeurs tracées, colonnes du tableau, source. */
  SERIES: [
    { id: 'distance', titre: 'Distance totale (km)', source: ['wikidata', 'etapes'],
      traces: [{ k: 'distance_wikidata', nom: 'Wikidata' }],
      colonnes: [['distance_wikidata', 'Wikidata (km)'], ['distance_etapes', 'Somme des étapes (km)'], ['ecart_pct', 'Écart (%)']],
      // Règle 12 : une distance Wikidata que la somme des étapes contredit
      // est signalée sur la barre même, pas seulement dans le tableau.
      doute: (x) => (x.ecart_pct !== null && x.ecart_pct !== undefined
        ? ` (somme des étapes : ${x.distance_etapes} km, écart ${EF.signe(x.ecart_pct)} %)` : ''),
      note: (d) => {
        const ecarts = (d.annees || []).filter((x) => x.tour && x.ecart_pct !== null && x.ecart_pct !== undefined);
        if (!ecarts.length) return `La somme des étapes ne s'éloigne nulle part de plus de ${d.seuil_ecart_pct} % de la distance Wikidata.`;
        return `Barres claires cerclées de couleur : la somme des étapes s'éloigne de plus de ${d.seuil_ecart_pct} % de la distance Wikidata, `
          + 'et aucune des deux valeurs n’est tenue pour sûre'
          + ` — ${ecarts.map((x) => `${x.annee} (${EF.signe(x.ecart_pct)} %)`).join(', ')}.`;
      } },
    { id: 'etapes', titre: "Nombre d'étapes", source: ['etapes'],
      traces: [{ k: 'etapes', nom: 'Étapes' }], colonnes: [['etapes', 'Étapes (prologue compris, demi-étapes comptées une fois)']] },
    { id: 'coureurs', titre: 'Partants et arrivants', source: ['wikidata'],
      traces: [{ k: 'partants', nom: 'Partants' }, { k: 'arrivants', nom: 'Arrivants' }],
      colonnes: [['partants', 'Partants'], ['arrivants', 'Arrivants']] },
    { id: 'grand-depart', titre: "Grand Départ hors de France", source: ['wikidata'],
      traces: [{ k: 'etranger', nom: 'Grand Départ hors de France' }], colonnes: [['gd_nom', 'Ville'], ['gd_pays', 'Pays']],
      filtre: (x) => x.etranger === 1, binaire: true },
    { id: 'cols', titre: 'Cols et côtes des éditions transcrites', source: ['itineraires'],
      traces: [{ k: 'cols', nom: 'Cols' }, { k: 'cotes', nom: 'Côtes' }], colonnes: [['cols', 'Cols'], ['cotes', 'Côtes'], ['transcription', 'Étapes transcrites']],
      note: () => 'Une édition transcrite en partie ne donne qu’une partie de ses cols : voir la colonne « Étapes transcrites ».',
      filtre: (x) => x.transcrite },
    { id: 'relief', titre: 'Relief : mètres de dénivelé par kilomètre', source: ['traces'],
      traces: [{ k: 'denivele_km', nom: 'Dénivelé positif (m) par km' }],
      colonnes: [['denivele_km', 'Dénivelé (m) par km'], ['km_traces', 'Km mesurés'], ['etapes_tracees', 'Étapes tracées (demi-étapes comptées une fois)']],
      note: () => 'Dénivelé positif des étapes tracées, divisé par leurs km dont le relief est connu ; éditions mesurées sur 80 % de leur distance au moins. '
        + 'C’est le relief des routes d’aujourd’hui entre les lieux transcrits, circuits finaux non compris.',
      filtre: (x) => Number.isFinite(x.denivele_km) },
  ],

  /** Nombre à la française : virgule décimale, entier tel quel. */
  nombre(v) {
    return typeof v === 'number' && !Number.isInteger(v) ? EF.dec(v) : String(v);
  },

  /** Ligne aplatie pour les séries et les tableaux. */
  aplatir(x) {
    const gd = x.grand_depart;
    return { ...x, gd_nom: gd ? gd.nom : null, gd_pays: gd ? gd.pays : null,
      // 1 : Grand Départ hors de France ; rien sinon (pas de barre « 0 »).
      etranger: gd && gd.france === false ? 1 : null,
      transcription: x.transcrite ? `${x.etapes_transcrites} / ${x.etapes}${x.etapes_partielles ? ` (${x.etapes_partielles} incomplètes)` : ''}` : null };
  },

  /** Graphique en barres : une barre par année et par trace, années sans Tour grisées. */
  svg(annees, serie) {
    const W = 760;
    const H = 270;
    const g = { l: 78, r: 8, t: 34, b: 50 };
    const n = annees.length;
    const valeurs = annees.flatMap((x) => serie.traces.map((t) => x[t.k])).filter((v) => Number.isFinite(v));
    const max = Math.max(1, ...valeurs);
    const pas = (W - g.l - g.r) / Math.max(1, n);
    const y = (v) => H - g.b - (v / max) * (H - g.t - g.b);
    const largeur = Math.max(1, pas / serie.traces.length - 0.4);
    let barres = '';
    annees.forEach((x, i) => {
      const x0 = g.l + i * pas;
      if (!x.tour) {
        barres += `<rect class="sans-tour" x="${x0.toFixed(1)}" y="${g.t}" width="${Math.max(1, pas - 0.4).toFixed(1)}" height="${H - g.t - g.b}"><title>${x.annee} : pas de Tour</title></rect>`;
        return;
      }
      serie.traces.forEach((t, j) => {
        const v = x[t.k];
        if (!Number.isFinite(v)) return;
        const doute = serie.doute ? serie.doute(x) : '';
        barres += `<rect class="gbarre b${j}${doute ? ' doute' : ''}" x="${(x0 + j * largeur).toFixed(1)}" y="${y(v).toFixed(1)}" width="${largeur.toFixed(1)}" height="${(H - g.b - y(v)).toFixed(1)}"><title>${x.annee} — ${EF.esc(t.nom)} : ${EFChiffres.nombre(v)}${EF.esc(doute)}</title></rect>`;
      });
    });
    let axes = `<line class="axe" x1="${g.l}" y1="${H - g.b}" x2="${W - g.r}" y2="${H - g.b}"/>`;
    if (!serie.binaire) axes += `<text x="${g.l - 4}" y="${y(max) + 4}" text-anchor="end">${EFChiffres.nombre(max)}</text><text x="${g.l - 4}" y="${H - g.b}" text-anchor="end">0</text>`;
    annees.forEach((x, i) => {
      if ((x.annee % 20 === 0 && x.annee - annees[0].annee > 18 && annees[n - 1].annee - x.annee > 12) || i === 0 || i === n - 1) {
        const ancre = i === 0 ? 'start' : (i === n - 1 ? 'end' : 'middle');
        const xt = i === 0 ? g.l : (i === n - 1 ? W - g.r : g.l + i * pas + pas / 2);
        axes += `<text x="${xt.toFixed(1)}" y="${H - 10}" text-anchor="${ancre}">${x.annee}</text>`;
      }
    });
    const presentes = annees.filter((x) => serie.traces.some((t) => Number.isFinite(x[t.k])));
    const label = `${serie.titre}, de ${annees[0].annee} à ${annees[n - 1].annee} : ${presentes.length} années ${serie.binaire ? 'marquées' : `renseignées, maximum ${EFChiffres.nombre(max)}`}. `
      + 'Années sans Tour grisées. '
      + (serie.doute && annees.some((x) => serie.doute(x)) ? 'Barres claires cerclées de couleur : valeur contredite par une autre source, voir la note. ' : '')
      + 'Données détaillées dans le tableau qui suit.';
    return `<svg class="graph-annees" viewBox="0 0 ${W} ${H}" role="img" aria-label="${EF.esc(label)}">${barres}${axes}</svg>`;
  },

  tableHtml(annees, serie) {
    const lignes = annees.filter((x) => x.tour && (serie.filtre ? serie.filtre(x) : serie.colonnes.some(([k]) => x[k] !== null && x[k] !== undefined)));
    const cell = (v, k) => (v === null || v === undefined ? '—' : EF.esc(k === 'ecart_pct' ? EF.signe(v) : EFChiffres.nombre(v)));
    const tete = `<tr><th scope="col">Année</th>${serie.colonnes.map(([, t]) => `<th scope="col" class="num">${EF.esc(t)}</th>`).join('')}</tr>`;
    const corps = lignes.map((x) => `<tr><th scope="row">${x.annee}</th>${serie.colonnes.map(([k]) => `<td class="num">${cell(x[k], k)}</td>`).join('')}</tr>`).join('');
    return `<table class="stats aligne"><caption>${EF.esc(serie.titre)} : ${lignes.length} lignes</caption><thead>${tete}</thead><tbody>${corps}</tbody></table>`;
  },

  sourceHtml(d, serie) {
    const s = d.sources || {};
    return 'Source : ' + serie.source.map((k) => {
      const x = s[k] || { nom: k };
      const nom = EF.esc(x.nom) + (x.licence ? ` (${EF.esc(x.licence)})` : '');
      return x.url && /^https:\/\//.test(x.url) ? `<a href="${EF.esc(x.url)}">${nom}</a>` : nom;
    }).join(' ; ') + '.';
  },

  html(d) {
    const annees = (d.annees || []).map(EFChiffres.aplatir);
    if (!annees.length) return '<p>Aucune donnée.</p>';
    return EFChiffres.SERIES.map((serie) => `<section class="card" aria-labelledby="serie-${serie.id}">
      <h2 id="serie-${serie.id}">${EF.esc(serie.titre)}</h2>
      ${EFChiffres.svg(annees, serie)}
      ${serie.traces.length > 1 ? `<p class="meta-line">${serie.traces.map((t, j) => `<span class="legende b${j}"></span>${EF.esc(t.nom)}`).join(' · ')}</p>` : ''}
      <p class="meta-line">${EFChiffres.sourceHtml(d, serie)}${serie.note ? ' ' + EF.esc(serie.note(d)) : ''}</p>
      <details><summary>Données (tableau)</summary><div class="scrollx" tabindex="0" role="region" aria-label="${EF.esc(serie.titre)} (tableau défilant)">${EFChiffres.tableHtml(annees, serie)}</div></details>
    </section>`).join('');
  },

  /** Étapes tracées les plus montagneuses : tableau, éditions couvertes dites. */
  montagneusesHtml(d) {
    const l = d.montagneuses || [];
    if (!l.length) return '';
    // Une édition sans tracé n'y figure pas : lesquelles y sont, en plages.
    const plages = [];
    for (const x of (d.annees || []).filter((a) => Number.isFinite(a.denivele_km))) {
      const p = plages[plages.length - 1];
      if (p && x.annee === p[1] + 1) p[1] = x.annee; else plages.push([x.annee, x.annee]);
    }
    const editions = plages.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(', ');
    const lignes = l.map((x, i) => `<tr><td class="num">${i + 1}</td><td class="num">${EF.esc(String(x.annee))}</td><td><a href="/edition.html?annee=${encodeURIComponent(x.annee)}&amp;etape=${encodeURIComponent(x.etape)}">${EF.esc(x.nom)}</a>${x.incertain ? ' *' : ''}</td>`
      + `<td class="num">${EF.esc(EFTrace.dPlusTexte({ d_plus: x.d_plus, circuit: x.partiel }))}</td><td class="num">${EF.esc(EF.dec(x.km))}</td></tr>`).join('');
    return `<section class="card" aria-labelledby="serie-montagneuses">
      <h2 id="serie-montagneuses">Les étapes les plus montagneuses</h2>
      <p class="meta-line">Parmi les éditions tracées : ${EF.esc(editions)}. Les autres n'y figurent pas encore. ${EFChiffres.sourceHtml(d, { source: ['traces'] })}
        Dénivelé positif des routes d’aujourd’hui entre les lieux transcrits, arrondi : ce n’est pas le chiffre officiel. N’y sont pas non plus les étapes sans tracé, ni celles dont la route s’éloigne de plus de 10 % des km imprimés. * Route en partie incertaine : un col ou une côte du profil n’est pas placé, ou un km imprimé contredit la route.</p>
      <div class="scrollx" tabindex="0" role="region" aria-label="Les étapes les plus montagneuses (tableau défilant)"><table class="stats aligne"><thead><tr><th scope="col" class="num">Rang</th><th scope="col" class="num">Année</th><th scope="col">Étape</th><th scope="col" class="num">Dénivelé (m)</th><th scope="col" class="num">Km tracés</th></tr></thead><tbody>${lignes}</tbody></table></div>
    </section>`;
  },

  intro(d) {
    const c = d.compte || {};
    const sans = c.sans_tour || [];
    return `${c.editions} éditions du Tour, de ${d.annees[0].annee} à ${d.annees[d.annees.length - 1].annee}. `
      + (sans.length ? `Pas de Tour en ${sans.length} années (guerres) : ${sans.join(', ')}. ` : '')
      + `${(c.grand_depart_inconnu || []).length ? 'Au moins ' : ''}${c.grands_departs_etranger} Grands Départs hors de France`
      + `${(c.grand_depart_inconnu || []).length ? ` (lieu inconnu de Wikidata en ${c.grand_depart_inconnu.join(', ')})` : ''}. `
      + (c.ecarts ? `${c.ecarts} éditions où la somme des étapes s'écarte de plus de ${d.seuil_ecart_pct} % de la distance Wikidata.` : '');
  },
};

if (typeof module !== 'undefined') module.exports = EFChiffres;

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', async () => {
    const intro = document.getElementById('chiffres-intro');
    try {
      const d = await EF.api('/api/chiffres');
      intro.textContent = EFChiffres.intro(d);
      document.getElementById('chiffres-series').innerHTML = EFChiffres.html(d) + EFChiffres.montagneusesHtml(d);
    } catch (err) {
      intro.textContent = `Chiffres indisponibles : ${err.message}`;
    }
    EF.initChrome('chiffres');
  });
}
