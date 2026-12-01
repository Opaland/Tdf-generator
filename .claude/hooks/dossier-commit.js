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
  let mot = null; // le brut, guillemets compris, pour l'expansion
  let heredocs = [];
  let avant = null; // séparateur qui précède le segment en cours
  let i = 0;
  const finMot = () => {
    if (mot !== null) mots.push(mot);
    mot = null;
  };
  const finSeg = () => {
    finMot();
    if (mots.length) segs.push({ mots, avant });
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
      avant = '\n';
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
      if (sep === '(' || sep === ')') segs.push({ paren: sep });
      avant = sep === ')' ? avant : sep;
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

// Variables d'environnement qui déplacent le dépôt de git.
const VARIABLES_GIT = new Set(['GIT_DIR', 'GIT_WORK_TREE']);

// Mots que bash développe en plusieurs chemins ou autrement qu'on ne le lit.
function cheminLitteral(texte) {
  if (/^~[^/]/.test(texte)) throw new Irresoluble(`chemin ${texte} (~utilisateur)`);
  if (/[*?[]/.test(texte)) throw new Irresoluble(`chemin ${texte} (motif)`);
  if (/\{[^}]*,[^}]*\}/.test(texte)) throw new Irresoluble(`chemin ${texte} (accolades)`);
  return texte;
}

// Un segment qui n'est pas « git … commit » mais pourrait en lancer un :
// bash -c, env, sudo, xargs, eval… On ne sait pas où il commite.
function lanceCommitCache(mots) {
  return mots.some((m) => /(^|[\s'"])commit([\s'"]|$)/.test(m));
}

function dossiersCommit(commande, cwd, env = process.env, existe = (d) => require('fs').existsSync(d)) {
  const vars = { ...env };
  // dossier : chemin, ou Irresoluble si le dernier cd ne se lisait pas.
  // incertain : le dernier cd peut ne pas s'être exécuté alors que la suite
  // s'exécute (cd conditionnel, puis « ; » avant le commit).
  let etat = { dossier: cwd, conditionnel: false, incertain: false };
  const pile = [];
  const trouves = [];
  let precedent = null; // segment précédent, pour savoir si un cd est conditionnel
  for (const seg of segments(commande)) {
    if (seg.paren === '(') { pile.push({ ...etat }); continue; }
    if (seg.paren === ')') { if (pile.length) etat = pile.pop(); continue; }
    // Après un « ; », un retour à la ligne ou un « || », le commit
    // s'exécute même si le cd conditionnel ne l'a pas été.
    if (etat.conditionnel && [';', '\n', '||', '&', ';;'].includes(seg.avant)) etat.incertain = true;
    let mots = seg.mots;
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
      precedent = seg;
      continue;
    }
    const tete = expanse(mots[0], vars);
    if (tete === 'cd' || tete === 'pushd') {
      const args = mots.slice(1).filter((m) => !/^-[LPe@]+$/.test(m) && m !== '--');
      // Un cd qui suit « cmd && » ou « cmd || » peut ne pas s'exécuter.
      const conditionnel = ['&&', '||'].includes(seg.avant) && precedent && precedent.mots
        && !['cd', 'pushd'].includes(precedent.mots[0]);
      let dossier;
      try {
        if (!args.length) {
          if (!vars.HOME) throw new Irresoluble('cd sans argument ni HOME');
          dossier = vars.HOME;
        } else if (args[0] === '-') {
          throw new Irresoluble('cd -');
        } else {
          const lu = cheminLitteral(expanse(args[0], vars));
          if (!path.isAbsolute(lu) && etat.dossier instanceof Error) throw etat.dossier;
          const cible = path.resolve(path.isAbsolute(lu) ? '/' : etat.dossier, lu);
          // Un cd vers un dossier absent échoue : la suite s'exécuterait
          // ailleurs que là où on croit.
          if (!existe(cible)) throw new Irresoluble(`dossier ${cible} introuvable`);
          dossier = cible;
        }
      } catch (e) {
        if (!(e instanceof Irresoluble)) throw e;
        // Un cd irrésoluble ne compte que s'il précède un commit.
        dossier = e;
      }
      etat = { dossier, conditionnel: Boolean(conditionnel), incertain: false };
      precedent = seg;
      continue;
    }
    precedent = seg;
    if (tete !== 'git') {
      if (lanceCommitCache(mots)) {
        throw new Irresoluble(`commande « ${tete} » qui peut lancer un commit ailleurs`);
      }
      continue;
    }
    if (affect.some(([nom]) => VARIABLES_GIT.has(nom))) throw new Irresoluble('GIT_DIR ou GIT_WORK_TREE');
    let gitDir = null; // chaîne des -C, éventuellement relative
    let workTree = null;
    let gitDirOpt = false;
    let k = 1;
    for (; k < mots.length; k++) {
      const m = mots[k];
      if (OPTIONS_A_ARGUMENT.has(m)) {
        if (k + 1 >= mots.length) break;
        const arg = expanse(mots[k + 1], vars);
        if (m === '-C') gitDir = !gitDir || path.isAbsolute(arg) ? cheminLitteral(arg) : path.join(gitDir, cheminLitteral(arg));
        if (m === '--work-tree') workTree = cheminLitteral(arg);
        if (m === '--git-dir') gitDirOpt = true;
        k++;
        continue;
      }
      if (m.startsWith('--work-tree=')) { workTree = cheminLitteral(expanse(m.slice('--work-tree='.length), vars)); continue; }
      if (m.startsWith('--git-dir=')) { gitDirOpt = true; continue; }
      if (m.startsWith('-')) continue;
      break;
    }
    if (k >= mots.length || expanse(mots[k], vars) !== 'commit') continue;
    if (gitDirOpt && !workTree) throw new Irresoluble('--git-dir sans --work-tree');
    let dir = gitDir;
    if (workTree) dir = dir && !path.isAbsolute(workTree) ? path.join(dir, workTree) : workTree;
    let base;
    if (dir && path.isAbsolute(dir)) base = dir;
    else {
      if (etat.dossier instanceof Error) throw etat.dossier;
      if (etat.incertain) throw new Irresoluble('cd conditionnel suivi de « ; » ou « || » avant le commit');
      base = dir ? path.resolve(etat.dossier, dir) : etat.dossier;
    }
    if (!existe(base)) throw new Irresoluble(`dossier ${base} introuvable`);
    trouves.push(path.resolve(base));
  }
  // « git commit » présent dans le texte mais introuvable comme commande
  // (here-document, message) : on teste le dernier dossier connu plutôt que rien.
  if (!trouves.length) {
    if (etat.dossier instanceof Error) throw etat.dossier;
    trouves.push(etat.dossier);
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
