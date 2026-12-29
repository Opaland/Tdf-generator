'use strict';
// Réglage numérique lu dans l'environnement. Une valeur illisible ou hors
// borne reprend le défaut : Number() et parseInt() laissaient passer NaN (un
// délai de 1 ms pour setTimeout) et les négatifs (ETAPEFORGE_BACKUP_KEEP=-1
// effaçait toutes les sauvegardes).

/** Délai en ms : au-delà, setTimeout retombe à 1 ms. */
const DELAI_MAX = 2 ** 31 - 1;

/** Entier de `env[nom]`, entre `min` et `max`, sinon `defaut` (avec un avertissement). */
function reglageEntier(nom, defaut, { min = 1, max = DELAI_MAX, env = process.env } = {}) {
  const brut = String(env[nom] ?? '').trim();
  if (!brut) return defaut;
  const n = /^[+-]?\d+$/.test(brut) ? Number(brut) : NaN;
  if (n >= min && n <= max) return n;
  console.warn(`${nom} : « ${brut} » n'est pas un entier entre ${min} et ${max}, valeur par défaut ${defaut} utilisée.`);
  return defaut;
}

module.exports = { reglageEntier };
