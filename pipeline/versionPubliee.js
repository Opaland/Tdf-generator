'use strict';
// Empreinte de ce qui est publié (story 52.3) : le numéro du paquet et un
// condensé du contenu d'un dossier. Elle ne change que si un fichier change :
// une republication à l'identique ne fait pas recharger les lecteurs.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FICHIER = 'version.json';

function fichiers(dossier, prefixe = '') {
  return fs.readdirSync(path.join(dossier, prefixe), { withFileTypes: true }).flatMap((f) => {
    const rel = prefixe ? `${prefixe}/${f.name}` : f.name;
    return f.isDirectory() ? fichiers(dossier, rel) : [rel];
  });
}

function versionPubliee(dossier) {
  const h = crypto.createHash('sha256');
  for (const rel of fichiers(dossier).filter((f) => f !== FICHIER).sort()) {
    const contenu = fs.readFileSync(path.join(dossier, rel));
    h.update(`${rel}\n${contenu.length}\n`);
    h.update(contenu);
  }
  return { version: require('../package.json').version, build: h.digest('hex').slice(0, 16) };
}

module.exports = { versionPubliee, FICHIER };
