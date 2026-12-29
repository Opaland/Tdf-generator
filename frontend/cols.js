'use strict';
// Catalogue des cols : liste dense, triable et filtrable de toutes les côtes
// détectées (façon liste de sommets VeloViewer), profil déroulable par ligne.

let ALL = [];
let ECARTEES = [];
let sort = { k: 'summit_ele_m', asc: false };
// Issue #705 : 5 597 côtes rendues d'un coup (73 000 nœuds, 774 684 px de
// haut sur téléphone). Le tableau s'affiche par tranches ; un filtre ou un
// tri repart de la première tranche.
const TRANCHE = 200;
let shown = TRANCHE;
let ROWS = [];
const CAT_ORDER = EFProfile.CAT_RANK;

/** Texte comparable : le pli de col.js et de villes.js (issue #1110). */
function plier(s) {
  return String(s || '').replace(/œ/gi, 'oe').replace(/æ/gi, 'ae').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Côtes dont le nom contient la recherche ; article initial facultatif. */
function chercherNom(cotes, saisie) {
  const q = plier(saisie);
  if (!q) return cotes;
  const porte = (m) => cotes.filter((c) => EF.elisions(plier(c.name)).some((n) => n.includes(m)));
  const trouvees = porte(q);
  return trouvees.length ? trouvees : porte(q.replace(/^(l|le|la|les) /, ''));
}

function filtered() {
  const cat = document.getElementById('f-cat').value;
  const ed = document.getElementById('f-edition').value;
  return chercherNom(ALL.filter((c) => (!cat || c.category === cat) && (!ed || String(c.edition_id) === ed)),
    document.getElementById('f-search').value);
}

function renderStats(rows) {
  const byCat = {};
  for (const c of rows) byCat[c.category] = (byCat[c.category] || 0) + 1;
  const { highest, steepest, longest } = EF.recordsCols(rows);
  const tiles = [
    { v: rows.length, l: rows.length > 1 ? 'côtes détectées' : 'côte détectée' },
    {
      v: ['HC', '1', '2', '3', '4'].filter((k) => byCat[k]).map((k) => `${byCat[k]}×${k === 'HC' ? 'HC' : 'c' + k}`).join(' ') || '—',
      l: 'par catégorie',
    },
    { v: highest ? highest.summit_ele_m + ' m' : '—', l: highest ? `plus haut (${highest.name})` : 'plus haut sommet' },
    { v: longest ? EF.dec(longest.length_km) + ' km' : '—', l: longest ? `plus long (${longest.name})` : 'plus longue montée' },
    { v: steepest ? EF.dec(steepest.avg_gradient) + ' %' : '—', l: steepest ? `plus pentu (${steepest.name})` : 'plus forte pente moy.' },
  ];
  document.getElementById('cols-stats').innerHTML = tiles
    .map((t) => `<div class="stat"><div class="v">${t.v}</div><div class="l">${EF.esc(t.l)}</div></div>`)
    .join('') +
    (ECARTEES.length ? `<p class="meta-line" id="cols-ecartees">${EF.esc(EF.cotesEcarteesTexte(ECARTEES))}</p>` : '');
}

function render() {
  shown = TRANCHE;
  ROWS = filtered().sort((a, b) => {
    let va = a[sort.k];
    let vb = b[sort.k];
    if (sort.k === 'category') { va = CAT_ORDER[va] || 0; vb = CAT_ORDER[vb] || 0; }
    if (va == null) return 1;
    if (vb == null) return -1;
    const cmp = typeof va === 'string' ? String(va).localeCompare(String(vb)) : va - vb;
    return sort.asc ? cmp : -cmp;
  });
  renderStats(ROWS);
  renderRows();
}

/** Ligne du tableau (sans style en ligne pour le curseur : classe CSS). */
function rowHtml(c, i) {
  return `<tr data-i="${i}" class="col-row" title="Entrée ou clic : déplier le profil">
        <td><button type="button" class="row-toggle" aria-expanded="false">${EF.esc(c.name || '—')}</button>${c.simulated ? '<span class="badge partial-badge" title="étape générée en mode hors-ligne : profil d\'altitude synthétique (simulateur), pas une mesure réelle — pentes affichées possiblement irréalistes">simulé</span>' : ''}</td>
        <td><span class="pill" style="background:${EFProfile.catStyle(c.category).color};color:${EFProfile.catStyle(c.category).text}">${EF.esc(c.category)}</span></td>
        <td>${EF.esc(c.summit_ele_m)}</td><td>${EF.dec(c.length_km)}</td><td>${EF.dec(c.avg_gradient)}</td>
        <td>${EF.dec(c.max_gradient)}</td><td>${EF.dec(c.score)}</td>
        <td><a href="/stage.html?id=${c.stage_id}">${EF.esc(c.stage_name)}</a></td>
        <td>${EF.esc(c.edition_name || '—')}</td>
      </tr>`;
}

/** Profil d'une côte : km_blocks embarqués (serveur local) ou lus au
 * dépliage dans le fichier de son étape (site statique, issue #705). */
async function kmBlocks(c) {
  if (Array.isArray(c.km_blocks)) return c.km_blocks;
  const parStage = await EF.api(`/api/climbs/stage/${Number(c.stage_id)}`);
  return Array.isArray(parStage?.[c.id]) ? parStage[c.id] : [];
}

/** Lignes du tableau : tout le corps (from = 0) ou la tranche suivante
 * ajoutée à la fin, sans détruire un profil ouvert (relecture #705). */
function renderRows(from = 0) {
  const rows = ROWS;
  const tbody = document.querySelector('#cols-table tbody');
  const html = rows.slice(from, shown).map((c, k) => rowHtml(c, from + k)).join('');
  if (from === 0) {
    demande++; // un profil en cours de chargement ne s'ouvrira plus
    tbody.innerHTML = html;
  } else tbody.insertAdjacentHTML('beforeend', html);
  // Recherche sans résultat : un message plutôt qu'un tableau vide (revue
  // globale du 19/10/2026).
  if (!rows.length) tbody.innerHTML = '<tr><td colspan="9" class="meta-line">Aucune côte ne correspond à ces filtres.</td></tr>';
  const reste = rows.length - Math.min(shown, rows.length);
  document.getElementById('cols-more-wrap').hidden = reste <= 0;
  document.getElementById('cols-count').textContent = rows.length ? `${Math.min(shown, rows.length)} ${rows.length > 1 ? 'côtes affichées' : 'côte affichée'} sur ${rows.length}.` : '';
  document.getElementById('cols-more').textContent = `Afficher ${Math.min(TRANCHE, reste)} de plus`;
  EF.labelCells(document.getElementById('cols-table')); // colonnes .num (issue #706)
}

// Jeton du dernier dépliage demandé : une réponse plus ancienne (profil lent,
// double clic) est ignorée — le dernier geste gagne (relecture #705).
let demande = 0;

async function toggle(tr) {
  const tbody = tr.parentElement;
  const btn = tr.querySelector('.row-toggle');
  const fermer = () => {
    document.querySelectorAll('.climb-expand').forEach((x) => x.remove());
    tbody.querySelectorAll('.row-toggle[aria-expanded="true"]').forEach((x) => x.setAttribute('aria-expanded', 'false'));
  };
  // Ouvert ou en cours de chargement : ce clic referme.
  if (btn.getAttribute('aria-expanded') === 'true') { demande++; fermer(); return; }
  const jeton = ++demande;
  fermer();
  btn.setAttribute('aria-expanded', 'true');
  const c = ROWS[parseInt(tr.dataset.i, 10)];
  let blocks = null;
  let echec = false;
  try { blocks = await kmBlocks(c); } catch { echec = true; }
  if (jeton !== demande || !tr.isConnected) return;
  if (!echec && !blocks.length) { btn.setAttribute('aria-expanded', 'false'); return; }
  const exp = document.createElement('tr');
  exp.className = 'climb-expand';
  exp.innerHTML = echec
    ? '<td colspan="9" class="meta-line">Profil indisponible : chargement impossible, réessayer plus tard.</td>'
    : '<td colspan="9"></td>';
  tr.after(exp);
  if (!echec) {
    // Largeur réelle de la cellule : 1 unité = 1 px, texte lisible (#703).
    const td = exp.firstChild;
    const cs = getComputedStyle(td);
    const inner = td.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    td.innerHTML = EFProfile.renderClimbSVG({ ...c, km_blocks: blocks }, { width: EFProfile.responsiveWidth(inner, 1000), height: 260 });
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  await EF.initChrome('cols');
  const [climbs, editions] = await Promise.all([EF.api('/api/climbs'), EF.api('/api/editions')]);
  // Côtes aux chiffres impossibles pour une route (issue #915) : ni dans la
  // liste ni dans les records ; leur nombre et la raison sont écrits.
  ({ gardees: ALL, ecartees: ECARTEES } = EF.trierCotes(EF.climbsIndex(climbs)));
  const sel = document.getElementById('f-edition');
  for (const e of editions) {
    const o = document.createElement('option');
    o.value = e.id;
    o.textContent = e.name;
    sel.appendChild(o);
  }
  // Délégation : un seul écouteur pour toutes les lignes, présentes et à venir.
  // Au clavier, le bouton du nom (Entrée, Espace) déclenche ce même clic ;
  // aria-expanded est porté par ce bouton (sur une ligne de tableau simple,
  // il n'est pas permis : axe-core, story 42.3).
  document.querySelector('#cols-table tbody').addEventListener('click', (e) => {
    if (e.target.closest('a')) return; // laisser le lien vers l'étape agir
    const tr = e.target.closest('tr[data-i]');
    if (tr) toggle(tr);
  });
  document.getElementById('cols-more').addEventListener('click', () => {
    const avant = shown;
    shown += TRANCHE;
    renderRows(avant);
    // Le focus suit : première ligne ajoutée (clavier, lecteur d'écran).
    document.querySelector(`#cols-table tr[data-i="${avant}"] .row-toggle`)?.focus();
  });
  for (const id of ['f-cat', 'f-edition', 'f-search']) {
    document.getElementById(id).addEventListener('input', render);
  }
  EF.sortableHeaders(
    '#cols-table th',
    () => sort,
    (prev, k) => (prev.k === k ? { k, asc: !prev.asc } : { k, asc: k === 'name' || k === 'stage_name' || k === 'edition_name' }),
    (next) => {
      sort = next;
      render();
    }
  );
  render();
});
