'use strict';
// Le Tour de France Femmes (issue #976, story 44.20) : GET /api/femmes en
// local, data/femmes.json sur le site statique (pipeline/femmes.js).

const EFFemmes = {
  MOIS: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],

  /** « 1er août » d'une date ISO, lue telle quelle ; '' pour autre chose. */
  jour(iso) {
    const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    const mois = m && EFFemmes.MOIS[Number(m[1]) - 1];
    return mois ? `${Number(m[2]) === 1 ? '1er' : Number(m[2])} ${mois}` : '';
  },

  pluriel(n, s, p) { return `${n} ${n > 1 ? p : s}`; },

  km(n) { return typeof n === 'number' ? `${n.toLocaleString('fr-FR')} km` : '—'; },

  lien(id, nom) { return `<a href="/femmes.html?coureuse=${encodeURIComponent(id)}">${EF.esc(nom)}</a>`; },

  /** Lien vers une édition de cette page. */
  annee(a, texte) { return `<a href="/femmes.html?annee=${encodeURIComponent(String(a))}">${EF.esc(texte || String(a))}</a>`; },

  editionHtml(e) {
    const debut = EFFemmes.jour(e.debut);
    const fin = EFFemmes.jour(e.fin);
    const meta = [debut && fin ? `du ${debut} au ${fin}` : '', EFFemmes.pluriel(e.etapes.length, 'étape', 'étapes'), typeof e.distance_km === 'number' ? EFFemmes.km(e.distance_km) : '']
      .filter(Boolean).join(', ');
    const palmares = e.palmares.map((p) => `<tr><th scope="row">${EF.esc(p.libelle)}</th><td>${EFFemmes.lien(p.id, p.nom)}</td></tr>`).join('');
    const etapes = e.etapes.map((s) => `<tr><td class="num">${EF.esc(String(s.numero))}</td><td>${EF.esc(EFFemmes.jour(s.date) || '—')}</td>`
      + `<td>${EF.esc(s.depart || '—')} → ${EF.esc(s.arrivee || '—')}</td><td class="num">${EF.esc(EFFemmes.km(s.distance_km))}</td>`
      + `<td>${s.vainqueure ? `${EFFemmes.lien(s.vainqueure.id, s.vainqueure.nom)}${s.vainqueure.pays ? ` (${EF.esc(s.vainqueure.pays)})` : ''}` : '—'}</td></tr>`).join('');
    const a = EF.esc(String(e.annee));
    return `<section class="femmes-edition" id="edition-${a}" aria-labelledby="titre-${a}"><h2 id="titre-${a}">Édition ${a}</h2><p class="meta-line">${EF.esc(meta)}</p>`
      + (palmares ? `<div class="card scrollx" tabindex="0" role="region" aria-label="Palmarès ${a} (tableau défilant)"><table class="stats aligne palmares"><tbody>${palmares}</tbody></table></div>` : '')
      + `<div class="card scrollx" tabindex="0" role="region" aria-label="Étapes ${a} (tableau défilant)"><table class="stats aligne"><thead><tr><th scope="col" class="num">Étape</th><th scope="col">Date</th>`
      + `<th scope="col">Départ et arrivée</th><th scope="col" class="num">Distance</th><th scope="col">Vainqueure</th></tr></thead><tbody>${etapes}</tbody></table></div>`
      + `<p class="meta-line">Étapes : <a href="${EF.esc(e.source)}" rel="noopener">Wikipédia en anglais</a> (CC BY-SA)`
      + `${e.wikidata ? ` ; palmarès : <a href="${EF.esc(e.wikidata)}" rel="noopener">Wikidata</a> (CC0)` : ''}.</p></section>`;
  },

  coureusesHtml(liste) {
    return (liste || []).map((c) => `<tr><td>${EFFemmes.lien(c.id, c.nom)}</td><td class="num">${c.tours}</td><td class="num">${c.victoires}</td><td class="num">${c.palmares.length - c.tours}</td></tr>`).join('');
  },

  resume(c) {
    return [c.tours ? EFFemmes.pluriel(c.tours, 'Tour Femmes gagné', 'Tours Femmes gagnés') : '',
      c.victoires ? EFFemmes.pluriel(c.victoires, "victoire d'étape", "victoires d'étape") : "aucune victoire d'étape"].filter(Boolean).join(', ')
      + `${c.autres && c.autres.length ? `. Aussi écrite « ${c.autres.join(' », « ')} »` : ''}.`;
  },

  /** Palmarès puis étapes d'une coureuse, chaque année liée à son édition. */
  ficheHtml(c, d) {
    const parCle = Object.keys(d.libelles).map((k) => [k, c.palmares.filter(([, x]) => x === k).map(([a]) => a)]).filter(([, a]) => a.length);
    const palmares = parCle.map(([k, a]) => `<tr><th scope="row">${EF.esc(d.libelles[k])}</th><td>${a.map((y) => EFFemmes.annee(y)).join(', ')}</td></tr>`).join('');
    const etapes = c.etapes.map(([a, n]) => {
      const e = d.editions.find((x) => x.annee === a);
      const s = e && e.etapes.find((x) => x.numero === n);
      return `<li>${EFFemmes.annee(a, `${a}, étape ${n}`)}${s ? ` : ${EF.esc(s.depart || '—')} → ${EF.esc(s.arrivee || '—')}` : ''}</li>`;
    }).join('');
    return (palmares ? `<div class="scrollx" tabindex="0" role="region" aria-label="Places au palmarès (tableau défilant)"><table class="stats aligne palmares"><tbody>${palmares}</tbody></table></div>` : '')
      + (etapes ? `<h3>Étapes gagnées</h3><ul>${etapes}</ul>` : '');
  },

  /** Ce que la page ne couvre pas, avec sa source. */
  AVANT: 'L\'histoire ne commence pas en 2022 : un Tour de France féminin a été couru en 1955, puis de 1984 à 1989, et d\'autres courses par étapes ont suivi jusqu\'en 2009 '
    + '(<a href="https://en.wikipedia.org/wiki/Grande_Boucle_F%C3%A9minine_Internationale" rel="noopener">Wikipédia en anglais</a>). Elles ne sont pas relevées ici.',

  intro(d) {
    const annees = d.editions.map((e) => e.annee);
    const etapes = d.editions.reduce((s, e) => s + e.etapes.length, 0);
    return `${EFFemmes.pluriel(annees.length, 'édition', 'éditions')} de ${Math.min(...annees)} à ${Math.max(...annees)}, ${EFFemmes.pluriel(etapes, 'étape', 'étapes')}. `
      + 'Les parcours ne sont pas encore transcrits ville par ville comme ceux du Tour masculin.';
  },
};

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', async () => {
    const $ = (id) => document.getElementById(id);
    try {
      const d = await EF.api('/api/femmes');
      $('femmes-intro').textContent = EFFemmes.intro(d);
      $('femmes-avant').innerHTML = EFFemmes.AVANT;
      const nav = $('femmes-annees');
      nav.innerHTML = d.editions.map((e) => `<a href="#edition-${EF.esc(String(e.annee))}">${EF.esc(String(e.annee))}</a>`).join('');
      nav.hidden = false;
      $('femmes-editions').innerHTML = d.editions.map(EFFemmes.editionHtml).join('');
      document.querySelector('#coureuses-table tbody').innerHTML = EFFemmes.coureusesHtml(d.coureuses);
      $('femmes-coureuses').hidden = false;
      $('femmes-source').textContent = 'Un nom est écrit comme dans la liste des étapes de l\'édition, à défaut comme dans Wikidata. Les distances sont celles de Wikipédia, additionnées pour le total.';

      const id = EF.qs('coureuse');
      const annee = EF.qs('annee');
      if (id) {
        const c = d.coureuses.find((x) => x.id === id);
        $('coureuse-fiche').hidden = false;
        $('coureuse-titre').textContent = c ? c.nom : 'Coureuse inconnue';
        $('coureuse-resume').textContent = c ? EFFemmes.resume(c) : 'Aucune coureuse ne porte cet identifiant ; cherchez-la dans la liste en bas de page.';
        if (c) {
          $('coureuse-detail').innerHTML = EFFemmes.ficheHtml(c, d);
          document.title = `ÉtapeForge — ${c.nom} au Tour de France Femmes`;
        }
      } else if (annee) {
        const e = d.editions.find((x) => String(x.annee) === annee);
        if (e) document.title = `ÉtapeForge — Tour de France Femmes ${e.annee}`;
        else $('femmes-intro').textContent = `Pas d'édition ${annee} du Tour de France Femmes ici. ${EFFemmes.intro(d)}`;
      }
      await EF.initChrome('femmes');
      // Après l'en-tête, inséré au-dessus : rien ne décale plus la page.
      const ancre = /^#edition-\d{4}$/.test(window.location.hash) ? window.location.hash.slice(1) : !id && annee ? `edition-${annee}` : '';
      if (ancre) $(ancre)?.scrollIntoView();
      return;
    } catch (e) {
      $('femmes-intro').textContent = e.status === 404 ? 'Liste absente.' : `Erreur : ${e.message}`;
    }
    await EF.initChrome('femmes');
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = EFFemmes;
