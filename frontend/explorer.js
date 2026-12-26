'use strict';
// Page « Explorer » (issue #693) : contenu statique, seul l'habillage commun
// (menu, pied de page, boutons « ? ») demande un script.

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => EF.initChrome('explorer'));
}
