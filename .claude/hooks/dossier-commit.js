#!/usr/bin/env node
'use strict';
// Dossier(s) où s'exécute le `git commit` d'une commande Bash (issue #646).
//
// Le hook porte-avant-commit.sh tournait dans le répertoire de la session :
// un `cd <worktree> && git commit` faisait tester la copie principale, pas
// l'arbre commité. On relit donc la commande sans jamais l'exécuter :
// `cd`, `pushd`, `git -C`, et les variables affectées plus tôt dans la même
// commande (`S=…; cd $S/wt && git commit`). Tout ce qui demanderait
// d'exécuter du code pour être connu (`$(…)`, accent grave, variable
// inconnue, `cd -`) rend le dossier irrésoluble : le hook refuse alors le
// commit plutôt que de tester un autre arbre.
//
// Entrée (stdin) : l'entrée JSON du hook PreToolUse ({cwd, tool_input:
// {command}}). Sortie : un dossier par ligne, code 0 ; ou la raison sur
// stderr, code 2.

const path = require('path');

class Irresoluble extends Error {}

const SEPARATEURS = ['&&', '||', ';;', ';', '|', '&', '\n', '(', ')'];

// Découpe la commande en segments de mots, en respectant les guillemets,
// et en sautant le corps des here-documents (un message de commit qui
// contient « git commit » n'est pas une commande).
function segments(commande) {
  const segs = [];
  let mots = [];
  let mot = null; // {brut, guillemets: [...]} — on garde le brut pour l'expansion
  let heredocs = [];
  let i = 0;
  const finMot = () => {
    if (mot !== null) mots.push(mot);
    mot = null;
  };
  const finSeg = () => {
    finMot();
    if (mots.length) segs.push(mots);
    mots = [];
  };
  while (i < commande.length) {
    const c = commande[i];
    if (c === '\n' && heredocs.length) {
      finSeg();
      // Saute les lignes jusqu'au délimiteur de chaque here-document ouvert.
      let pos = i + 1;
      for (const delim of heredocs) {
        for (;;) {
          if (pos >= commande.length) break;
          const fin = commande.indexOf('\n', pos);
          const ligne = commande.slice(pos, fin === -1 ? commande.length : fin);
          pos = fin === -1 ? commande.length : fin + 1;
          if (ligne.replace(/^\t+/, '') === delim) break;
        }
      }
      heredocs = [];
      i = pos;
      continue;
    }
    if (mot === null && /\s/.test(c) && c !== '\n') { i++; continue; }
    if (mot === null && c === '#') {
      // Commentaire jusqu'à la fin de la ligne.
      while (i < commande.length && commande[i] !== '\n') i++;
      continue;
    }
    if (commande.startsWith('<<', i) && !commande.startsWith('<<<', i)) {
      finMot();
      i += 2;
      if (commande[i] === '-') i++;
      while (commande[i] === ' ') i++;
      let delim = '';
      while (i < commande.length && !/[\s;&|()<>]/.test(commande[i])) delim += commande[i++];
      heredocs.push(delim.replace(/['"\\]/g, ''));
      continue;
    }
    const sep = SEPARATEURS.find((s) => commande.startsWith(s, i));
    if (sep) {
      finSeg();
      i += sep.length;
      continue;
    }
    if (/\s/.test(c)) { finMot(); i++; continue; }
    if (mot === null) mot = '';
    if (c === "'") {
      const fin = commande.indexOf("'", i + 1);
      if (fin === -1) throw new Irresoluble('guillemet simple non fermé');
      mot += commande.slice(i, fin + 1);
      i = fin + 1;
    } else if (c === '"') {
      let j = i + 1;
      while (j < commande.length && commande[j] !== '"') j += commande[j] === '\\' ? 2 : 1;
      if (j >= commande.length) throw new Irresoluble('guillemet double non fermé');
      mot += commande.slice(i, j + 1);
      i = j + 1;
    } else if (c === '\\') {
      mot += commande.slice(i, i + 2);
      i += 2;
    } else if (c === '$' && commande[i + 1] === '(') {
      // Substitution de commande : on garde le brut, l'expansion le refusera.
      let prof = 0;
      let j = i + 1;
      for (; j < commande.length; j++) {
        if (commande[j] === '(') prof++;
        else if (commande[j] === ')' && --prof === 0) break;
      }
      mot += commande.slice(i, j + 1);
      i = j + 1;
    } else {
      mot += c;
      i++;
    }
  }
  finSeg();
  return segs;
}

// Expansion d'un mot brut, sans rien exécuter.
function expanse(brut, vars) {
  let out = '';
  let i = 0;
  const variable = (j) => {
    if (brut[j] === '(') throw new Irresoluble('substitution de commande $(…)');
    let nom;
    let k;
    if (brut[j] === '{') {
      k = brut.indexOf('}', j);
      nom = brut.slice(j + 1, k);
      k++;
      if (!/^[A-Za-z_]\w*$/.test(nom)) throw new Irresoluble(`expansion \${${nom}}`);
    } else {
      const m = /^[A-Za-z_]\w*/.exec(brut.slice(j));
      if (!m) return { texte: '$', k: j }; // « $ » seul, littéral
      nom = m[0];
      k = j + nom.length;
    }
    if (!Object.prototype.hasOwnProperty.call(vars, nom)) throw new Irresoluble(`variable $${nom} inconnue`);
    return { texte: vars[nom], k };
  };
  if (brut === '~' || brut.startsWith('~/')) {
    if (!vars.HOME) throw new Irresoluble('~ sans HOME');
    out = vars.HOME;
    i = 1;
  }
  while (i < brut.length) {
    const c = brut[i];
    if (c === '`') throw new Irresoluble('substitution de commande `…`');
    if (c === "'") {
      const fin = brut.indexOf("'", i + 1);
      out += brut.slice(i + 1, fin);
      i = fin + 1;
    } else if (c === '"') {
      i++;
      while (brut[i] !== '"') {
        if (brut[i] === '`') throw new Irresoluble('substitution de commande `…`');
        if (brut[i] === '\\' && '$`"\\'.includes(brut[i + 1])) { out += brut[i + 1]; i += 2; continue; }
        if (brut[i] === '$') {
          const r = variable(i + 1);
          out += r.texte;
          i = r.k;
          continue;
        }
        out += brut[i++];
      }
      i++;
    } else if (c === '\\') {
      out += brut[i + 1] || '';
      i += 2;
    } else if (c === '$') {
      const r = variable(i + 1);
      out += r.texte;
      i = r.k;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

const AFFECTATION = /^([A-Za-z_]\w*)=/;

// Options globales de git qui prennent un argument séparé.
const OPTIONS_A_ARGUMENT = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--config-env']);

function dossiersCommit(commande, cwd, env = process.env) {
  const vars = { ...env };
  let dossier = cwd;
  const trouves = [];
  const resout = (cible) => path.resolve(dossier, cible);
  for (const seg of segments(commande)) {
    let mots = seg;
    // Affectations en tête : `S=…` seul affecte la suite de la commande ;
    // `S=… git commit` ne vaut que pour cette commande.
    const affect = [];
    while (mots.length && AFFECTATION.test(mots[0])) {
      const [, nom] = AFFECTATION.exec(mots[0]);
      affect.push([nom, mots[0].slice(nom.length + 1)]);
      mots = mots.slice(1);
    }
    if (mots[0] === 'export') {
      for (const m of mots.slice(1)) {
        const a = AFFECTATION.exec(m);
        if (a) affect.push([a[1], m.slice(a[1].length + 1)]);
      }
      mots = [];
    }
    if (!mots.length) {
      // Une valeur irrésoluble n'est pas une erreur tant qu'on ne s'en sert pas.
      for (const [nom, brut] of affect) {
        try { vars[nom] = expanse(brut, vars); } catch { delete vars[nom]; }
      }
      continue;
    }
    const tete = expanse(mots[0], vars);
    if (tete === 'cd' || tete === 'pushd') {
      const args = mots.slice(1).filter((m) => !/^-[LPe@]+$/.test(m));
      if (!args.length) {
        if (!vars.HOME) throw new Irresoluble('cd sans argument ni HOME');
        dossier = vars.HOME;
      } else if (args[0] === '-') {
        throw new Irresoluble('cd -');
      } else {
        try {
          dossier = resout(expanse(args[0], vars));
        } catch (e) {
          // Un cd irrésoluble ne compte que s'il précède un commit.
          dossier = e;
        }
      }
      continue;
    }
    if (tete !== 'git') continue;
    let gitDir = null;
    let k = 1;
    for (; k < mots.length; k++) {
      const m = mots[k];
      if (OPTIONS_A_ARGUMENT.has(m)) {
        if (k + 1 >= mots.length) break;
        if (m === '-C') {
          const arg = expanse(mots[k + 1], vars);
          gitDir = gitDir ? path.resolve(gitDir, arg) : arg;
        }
        k++;
        continue;
      }
      if (m.startsWith('--git-dir=') || m.startsWith('--work-tree=')) continue;
      if (m.startsWith('-')) continue;
      break;
    }
    if (k >= mots.length || expanse(mots[k], vars) !== 'commit') continue;
    if (gitDir && path.isAbsolute(gitDir)) {
      trouves.push(path.resolve(gitDir));
      continue;
    }
    if (dossier instanceof Error) throw dossier;
    trouves.push(gitDir ? resout(gitDir) : dossier);
  }
  // « git commit » présent dans le texte mais introuvable comme commande
  // (forme non prévue) : on teste le dernier dossier connu plutôt que rien.
  if (!trouves.length) {
    if (dossier instanceof Error) throw dossier;
    trouves.push(dossier);
  }
  return [...new Set(trouves)];
}

module.exports = { dossiersCommit, segments, expanse, Irresoluble };

if (require.main === module) {
  let entree = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => { entree += d; });
  process.stdin.on('end', () => {
    let json = {};
    try { json = JSON.parse(entree || '{}'); } catch { /* entrée vide */ }
    const commande = (json.tool_input && json.tool_input.command) || '';
    const cwd = json.cwd || process.cwd();
    try {
      process.stdout.write(dossiersCommit(commande, cwd).join('\n') + '\n');
    } catch (e) {
      if (!(e instanceof Irresoluble)) throw e;
      process.stderr.write(e.message);
      process.exit(2);
    }
  });
}
