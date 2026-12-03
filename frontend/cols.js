'use strict';
// Catalogue des cols : liste dense, triable et filtrable de toutes les côtes
// détectées (façon liste de sommets VeloViewer), profil déroulable par ligne.

let ALL = [];
let sort = { k: 'summit_ele_m', asc: false };
// Issue #705 : 5 597 côtes rendues d'un coup (73 000 nœuds, 774 684 px de
// haut sur téléphone). Le tableau s'affiche par tranches ; un filtre ou un
// tri repart de la première tranche.
const TRANCHE = 200;
let shown = TRANCHE;
let ROWS = [];
const CAT_ORDER = EFProfile.CAT_RANK;

function filtered() {
  const cat = document.getElementById('f-cat').value;
  const ed = document.getElementById('f-edition').value;
  const q = document.getElementById('f-search').value.trim().toLowerCase();
  return ALL.filter(
    (c) =>
      (!cat || c.category === cat) &&
      (!ed || String(c.edition_id) === ed) &&
      (!q || (c.name || '').toLowerCase().includes(q))
  );
}

function renderStats(rows) {
  const byCat = {};
  for (const c of rows) byCat[c.category] = (byCat[c.category] || 0) + 1;
  const { highest, steepest, longest, exclues } = EF.recordsCols(rows);
  const tiles = [
    { v: rows.length, l: 'côtes détectées' },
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
    (exclues.length
      ? `<p class="meta-line">Records calculés sans ${exclues.length} montée${exclues.length > 1 ? 's' : ''} à l'altimétrie douteuse ` +
        `(plus de 20 % de moyenne sur plus de 3 km : ${exclues.slice(0, 3).map((c) => EF.esc(c.name)).join(', ')}${exclues.length > 3 ? '…' : ''}).</p>`
      : '');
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
        <td><span class="pill" style="background:${EFProfile.CAT_COLORS[c.category]};color:${EFProfile.CAT_TEXT[c.category]}">${EF.esc(c.category)}</span></td>
        <td>${c.summit_ele_m}</td><td>${EF.dec(c.length_km)}</td><td>${EF.dec(c.avg_gradient)}</td>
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

function renderRows() {
  const rows = ROWS;
  const tbody = document.querySelector('#cols-table tbody');
  tbody.innerHTML = rows.slice(0, shown).map(rowHtml).join('');
  // Recherche sans résultat : un message plutôt qu'un tableau vide (revue
  // globale du 19/10/2026).
  if (!rows.length) tbody.innerHTML = '<tr><td colspan="9" class="meta-line">Aucune côte ne correspond à ces filtres.</td></tr>';
  const reste = rows.length - Math.min(shown, rows.length);
  document.getElementById('cols-more-wrap').hidden = reste <= 0;
  document.getElementById('cols-count').textContent = `${Math.min(shown, rows.length)} côtes affichées sur ${rows.length}.`;
  document.getElementById('cols-more').textContent = `Afficher ${Math.min(TRANCHE, reste)} de plus`;
  const toggle = async (tr) => {
    const existing = tr.nextElementSibling;
    const btn = tr.querySelector('.row-toggle');
    if (existing && existing.classList.contains('climb-expand')) { existing.remove(); btn.setAttribute('aria-expanded', 'false'); return; }
    document.querySelectorAll('.climb-expand').forEach((x) => x.remove());
    tbody.querySelectorAll('.row-toggle[aria-expanded="true"]').forEach((x) => x.setAttribute('aria-expanded', 'false'));
    const c = rows[parseInt(tr.dataset.i, 10)];
    let blocks;
    try { blocks = await kmBlocks(c); } catch { blocks = []; }
    if (!blocks.length || !tr.isConnected) return;
    // Double clic rapide : un autre dépliage a pu s'ouvrir pendant le chargement.
    document.querySelectorAll('.climb-expand').forEach((x) => x.remove());
    const exp = document.createElement('tr');
    exp.className = 'climb-expand';
    exp.innerHTML = `<td colspan="9">${EFProfile.renderClimbSVG({ ...c, km_blocks: blocks }, { width: 1000, height: 260 })}</td>`;
    tr.after(exp);
    btn.setAttribute('aria-expanded', 'true');
  };
  tbody.querySelectorAll('tr[data-i]').forEach((tr) => {
    tr.addEventListener('click', (e) => {
      if (e.target.closest('a')) return; // laisser le lien vers l'étape agir
      toggle(tr);
    });
    // Au clavier : le bouton du nom (Entrée, Espace) déclenche ce même clic.
    // aria-expanded est porté par ce bouton : sur une ligne de tableau simple,
    // il n'est pas permis (axe-core, story 42.3).
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  await EF.initChrome('cols');
  const [climbs, editions] = await Promise.all([EF.api('/api/climbs'), EF.api('/api/editions')]);
  ALL = climbs;
  const sel = document.getElementById('f-edition');
  for (const e of editions) {
    const o = document.createElement('option');
    o.value = e.id;
    o.textContent = e.name;
    sel.appendChild(o);
  }
  document.getElementById('cols-more').addEventListener('click', () => {
    const avant = shown;
    shown += TRANCHE;
    renderRows();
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
