'use strict';
// Préchargement de test (`--require`), Linux seulement : comme Windows, refuse
// de supprimer un fichier que ce processus tient ouvert. Les descripteurs
// ouverts par SQLite, natifs, se lisent dans /proc/self/fd.
const fs = require('fs');
const path = require('path');

const { readdirSync, readlinkSync, lstatSync, realpathSync } = fs;

function ouverts() {
  const vus = new Set();
  for (const fd of readdirSync('/proc/self/fd')) {
    try { vus.add(readlinkSync(`/proc/self/fd/${fd}`)); } catch { /* fermé entre-temps */ }
  }
  return vus;
}

function refuserSiOuvert(cible, code) {
  let reel;
  try {
    reel = path.join(realpathSync(path.dirname(String(cible))), path.basename(String(cible)));
    lstatSync(reel);
  } catch { return; }
  const tenus = ouverts();
  const tenu = [...tenus].find((f) => f === reel || f.startsWith(reel + path.sep));
  if (tenu) throw Object.assign(new Error(`${code}: fichier ouvert (Windows simulé), ${tenu}`), { code, path: tenu });
}

for (const [nom, code] of [['unlinkSync', 'EBUSY'], ['rmSync', 'EPERM']]) {
  const vrai = fs[nom];
  fs[nom] = (cible, ...reste) => {
    refuserSiOuvert(cible, code);
    return vrai(cible, ...reste);
  };
}
