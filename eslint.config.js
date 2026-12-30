'use strict';
// Config permissive (eslint:recommended) — pas de règles de style, juste les
// erreurs réelles (variable non définie, import mort, etc.). Voir backlog
// issue #10, section F.

const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  { ignores: ['dist/**', 'node_modules/**', 'data/**', '.stryker-tmp/**', 'reports/**'] },
  js.configs.recommended,
  {
    files: ['eslint.config.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs', globals: { ...globals.node } },
  },
  {
    files: ['backend/**/*.js', 'pipeline/**/*.js', 'scripts/**/*.js', 'test/**/*.js', '.claude/hooks/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs', globals: { ...globals.node } },
  },
  {
    // Frontend générique : navigateur + globals partagés déclarés ailleurs
    // (common.js déclare EF, profile.js déclare EFProfile — ni l'un ni
    // l'autre ne doit se voir imposer sa propre déclaration comme un global
    // externe, sinon no-redeclare se déclenche sur le fichier qui la crée).
    files: ['frontend/**/*.js'],
    ignores: ['frontend/common.js', 'frontend/profile.js', 'frontend/compare.js', 'frontend/editor.js', 'frontend/stage.js', 'frontend/archives.js', 'frontend/traces.js', 'frontend/tourmap.js', 'frontend/edition.js', 'frontend/passages.js', 'frontend/col.js', 'frontend/methode.js', 'frontend/victoires.js', 'frontend/departements.js', 'frontend/premieres.js', 'frontend/toit.js', 'frontend/villes.js', 'frontend/coureurs.js', 'frontend/femmes.js', 'frontend/recherche.js', 'frontend/chiffres.js', 'frontend/carnet.js', 'frontend/decris.js', 'frontend/trace.js', 'frontend/ensemble.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.browser, EF: 'readonly', EFProfile: 'readonly', L: 'readonly' },
    },
  },
  {
    // edition.js (story 41.6) : servi au navigateur ET require()-able côté
    // test (formatage pur) sous la garde `typeof module` / `typeof document`.
    files: ['frontend/edition.js', 'frontend/passages.js', 'frontend/col.js', 'frontend/methode.js', 'frontend/victoires.js', 'frontend/departements.js', 'frontend/premieres.js', 'frontend/toit.js', 'frontend/villes.js', 'frontend/coureurs.js', 'frontend/femmes.js', 'frontend/recherche.js', 'frontend/chiffres.js', 'frontend/carnet.js', 'frontend/decris.js', 'frontend/trace.js', 'frontend/ensemble.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.node, EF: 'readonly', L: 'readonly' },
    },
  },
  {
    // common.js : servi tel quel au navigateur ET require()-able côté test
    // (EF.stateBadge, testé directement — voir
    // test/stateBadgeCheckFail.test.js) grâce à la garde `typeof module` —
    // même schéma que stage.js/compare.js/editor.js/archives.js.
    files: ['frontend/common.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { ...globals.browser, ...globals.node, L: 'readonly' } },
  },
  {
    // profile.js est un module UMD volontaire (voir la fin du fichier) :
    // servi tel quel au navigateur ET require()-able côté serveur
    // (backend/exports.js) pour partager la même décimation de profil.
    files: ['frontend/profile.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.node },
    },
  },
  {
    // compare.js : servi tel quel au navigateur ET require()-able côté test
    // (overlaySVG est une fonction pure, testée directement — voir
    // test/compare.test.js) grâce à la garde `typeof document`/`typeof
    // module` — backlog issue #14, "align start" du comparateur.
    files: ['frontend/compare.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.node, EF: 'readonly', EFProfile: 'readonly' },
    },
  },
  {
    // editor.js : servi tel quel au navigateur ET require()-able côté test
    // (challengeIndexForDate est une fonction pure, testée directement —
    // voir test/editor.test.js) grâce à la garde `typeof document`/`typeof
    // module`, même schéma que compare.js — backlog #10, "défi du jour".
    files: ['frontend/editor.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.node, EF: 'readonly', EFDecris: 'readonly', L: 'readonly' },
    },
  },
  {
    // stage.js : servi tel quel au navigateur ET require()-able côté test
    // (similarItemHtml est une fonction pure, testée directement — voir
    // test/similarStages.test.js) grâce à la garde `typeof document`/`typeof
    // module`, même schéma que compare.js/editor.js — backlog #10, "étapes
    // similaires".
    files: ['frontend/stage.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.node, EF: 'readonly', EFProfile: 'readonly', EFCarnet: 'readonly', L: 'readonly' },
    },
  },
  {
    // archives.js : servi tel quel au navigateur ET require()-able côté test
    // (pollWhileGenerating, testée directement — voir test/archivesPoll.test.js)
    // grâce à la garde `typeof document`/`typeof module`, même schéma que
    // compare.js/editor.js/stage.js — sprint dédié, panne réseau transitoire
    // pendant le sondage de génération.
    files: ['frontend/archives.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.node, EF: 'readonly' },
    },
  },
  {
    // traces.js : servi tel quel au navigateur ET require()-able côté test
    // (computeAwards/buildCumulativeChart/buildWeeklyBarChart, testées
    // directement — voir test/tracesDashboard.test.js) grâce à la garde
    // `typeof document`/`typeof module`, même schéma que
    // compare.js/editor.js/stage.js/archives.js — bilan personnel façon
    // VeloViewer (backlog #228).
    files: ['frontend/traces.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.node, EF: 'readonly', L: 'readonly' },
    },
  },
  {
    // tourmap.js : require()-able côté test (maxCategory, voir
    // test/frontendReviewFixes.test.js) sous la même garde `typeof
    // document`/`typeof module`.
    files: ['frontend/tourmap.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.node, EF: 'readonly', EFProfile: 'readonly', L: 'readonly' },
    },
  },
];
