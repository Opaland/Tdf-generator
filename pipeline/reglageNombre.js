'use strict';
// Réglage numérique lu dans l'environnement. Une valeur illisible ou hors
// borne reprend le défaut : Number() et parseInt() laissaient passer NaN (un
// délai de 1 ms pour setTimeout) et les négatifs (ETAPEFORGE_BACKUP_KEEP=-1
// effaçait toutes les sauvegardes).

/** Entier de `env[nom]`, au moins `min`, sinon `defaut` (avec un avertissement). */
function reglageEntier(nom, defaut, { min = 1, env = process.env } = {}) {
  const brut = String(env[nom] ?? '').trim();
  if (!brut) return defaut;
  const n = /^[+-]?\d+$/.test(brut) ? Number(brut) : NaN;
  if (Number.isSafeInteger(n) && n >= min) return n;
  console.warn(`${nom} : « ${brut} » n'est pas un entier d'au moins ${min}, valeur par défaut ${defaut} utilisée.`);
  return defaut;
}

module.exports = { reglageEntier };
