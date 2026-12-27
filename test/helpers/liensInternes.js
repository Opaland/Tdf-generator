'use strict';
// Liens internes d'un site construit (issue #1008) : chaque
// href ou src écrit dans le HTML doit mener à un fichier du site, et son
// ancre à un id de la page visée. Redirections (`meta refresh`) et adresses
// de sitemap.xml comprises. Non vérifiés : les liens que les scripts
// construisent dans le navigateur, et les paramètres « ?id= ».
const fs = require('fs');
const path = require('path');

const texte = (s) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

function fichiers(dossier, base = dossier) {
  return fs.readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dossier, e.name);
    return e.isDirectory() ? fichiers(p, base) : [path.relative(base, p).split(path.sep).join('/')];
  });
}

/**
 * @param {string} dossier site construit
 * @param {string} site adresse publique, finie par « / » (le site est servi
 *   sous un sous-chemin : « /page.html » en sort)
 * @returns {{ liens: number, morts: string[] }} morts : « page -> lien (raison) »
 */
function liensInternes(dossier, site) {
  const { origin, pathname } = new URL(site);
  const existe = new Set(fichiers(dossier));
  const html = new Map();
  const lire = (f) => {
    if (!html.has(f)) {
      const brut = fs.readFileSync(path.join(dossier, f), 'utf8');
      html.set(f, { ids: new Set([...brut.matchAll(/\sid="([^"]+)"/g)].map((m) => texte(m[1]))), sansScript: brut.replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/g, '$1') });
    }
    return html.get(f);
  };
  const morts = [];
  let liens = 0;
  const verifier = (f, brut, page) => {
    let u;
    try { u = new URL(brut, page); } catch { morts.push(`${f} -> ${brut} (illisible)`); return; }
    if (u.origin !== origin) return;
    liens += 1;
    if (!u.pathname.startsWith(pathname)) { morts.push(`${f} -> ${brut} (hors du site)`); return; }
    let cible = decode(u.pathname.slice(pathname.length));
    if (cible === '' || cible.endsWith('/')) cible += 'index.html';
    if (!existe.has(cible)) { morts.push(`${f} -> ${brut} (fichier absent)`); return; }
    const ancre = decode(u.hash.slice(1));
    if (ancre && cible.endsWith('.html') && !lire(cible).ids.has(ancre)) morts.push(`${f} -> ${brut} (ancre absente)`);
  };
  for (const f of existe) {
    if (!f.endsWith('.html')) continue;
    const { sansScript } = lire(f);
    // Une page servie à n'importe quelle adresse (404) fixe sa base.
    const base = /<base href="([^"]+)"/.exec(sansScript);
    const page = new URL(base ? base[1] : f, site);
    for (const m of sansScript.matchAll(/\s(?:href|src)="([^"]*)"/g)) verifier(f, texte(m[1]), page);
    for (const m of sansScript.matchAll(/<meta http-equiv="refresh" content="\d+;\s*url=([^"]*)"/gi)) verifier(f, texte(m[1]), page);
  }
  if (existe.has('sitemap.xml')) {
    for (const m of fs.readFileSync(path.join(dossier, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]*)<\/loc>/g)) verifier('sitemap.xml', texte(m[1]), new URL(site));
  }
  return { liens, morts };
}

module.exports = { liensInternes };
