'use strict';
// Workflow « sources publiques » (story 41.3d) : quand une sonde planifiée
// (demo-online.yml, sonde-etranger.yml) échoue, ouvre une issue ; quand elle repasse
// au vert, la ferme. Une seule issue ouverte par sonde : un échec qui dure
// n'ajoute rien, l'issue renvoie à l'historique des lancements.
//
// Usage (GitHub Actions) : node scripts/signaler-sources.js <success|failure> <fichier.yml> <nom de la sonde>
// Environnement : GH_TOKEN, DEPOT (propriétaire/dépôt), URL_RUN.

const { execFileSync } = require('child_process');

const ROBOT = 'github-actions[bot]';
const PIED = '\n\n---\n_Ouvert par le workflow de surveillance._';

const titre = (sonde) => `Sources publiques : la sonde « ${sonde} » échoue`;

/** Issue ouverte de cette sonde. Le titre ne suffit pas : n'importe qui peut
 * l'imiter, d'où l'auteur vérifié. */
function issueDe(issues, sonde) {
  return issues.find((i) => !i.pull_request && i.title === titre(sonde) && i.user?.login === ROBOT) || null;
}

/** Ce qu'il y a à faire, sans rien faire : { action, … }. Un lancement annulé
 * ou sauté ne dit rien de la source. */
function decider({ resultat, sonde, fichier, depot, url, issues }) {
  const ouverte = issueDe(issues, sonde);
  if (resultat === 'failure') {
    if (ouverte) return { action: 'rien', motif: `déjà signalé dans #${ouverte.number}` };
    return {
      action: 'ouvrir',
      titre: titre(sonde),
      corps: `## Constat\n\nLa sonde « ${sonde} » a échoué : ${url}\n\n`
        + '## Scénario reproductible\n\n'
        + `Relancer [${fichier}](https://github.com/${depot}/actions/workflows/${fichier}), ou lire son historique. `
        + 'La cause est dans le journal : service public en panne ou modifié, réseau, ou régression du code.\n\n'
        + '## Impact attendu\n\nLa sonde repasse au vert ; cette issue se ferme alors toute seule.'
        + PIED,
    };
  }
  if (resultat === 'success' && ouverte) {
    return { action: 'fermer', numero: ouverte.number, corps: `La sonde est repassée au vert : ${url}${PIED.replace('Ouvert', 'Fermé')}` };
  }
  return { action: 'rien', motif: resultat === 'success' ? 'sonde au vert, rien d\'ouvert' : `résultat « ${resultat} » sans conclusion` };
}

function gh(args, entree) {
  const sortie = execFileSync('gh', ['api', ...args], { encoding: 'utf8', input: entree && JSON.stringify(entree), stdio: ['pipe', 'pipe', 'inherit'], timeout: 60_000 });
  return sortie ? JSON.parse(sortie) : null;
}

/** Applique la décision par `api` (injectable pour les tests). */
function signaler({ resultat, sonde, fichier, depot, url }, api = gh) {
  const issues = api([`repos/${depot}/issues?state=open&creator=${encodeURIComponent(ROBOT)}&per_page=100`]);
  const d = decider({ resultat, sonde, fichier, depot, url, issues });
  if (d.action === 'ouvrir') {
    api(['-X', 'POST', `repos/${depot}/issues`, '--input', '-'], { title: d.titre, body: d.corps, labels: ['taille:S'] });
  } else if (d.action === 'fermer') {
    api(['-X', 'POST', `repos/${depot}/issues/${d.numero}/comments`, '--input', '-'], { body: d.corps });
    api(['-X', 'PATCH', `repos/${depot}/issues/${d.numero}`, '--input', '-'], { state: 'closed', state_reason: 'completed' });
  }
  return d;
}

if (require.main === module) {
  const [resultat, fichier, sonde] = process.argv.slice(2);
  const { DEPOT: depot, URL_RUN: url } = process.env;
  if (!resultat || !fichier || !sonde || !depot || !url) {
    console.error('Usage : DEPOT=… URL_RUN=… node scripts/signaler-sources.js <success|failure> <fichier.yml> <sonde>');
    process.exit(2);
  }
  const d = signaler({ resultat, sonde, fichier, depot, url });
  console.log(`${d.action}${d.motif ? ` : ${d.motif}` : ''}${d.numero ? ` #${d.numero}` : ''}`);
}

module.exports = { decider, signaler, titre, ROBOT };
