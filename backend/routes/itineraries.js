'use strict';
// Itinéraires curés village par village, par édition (story 41.6, issue
// #631) : lecture seule de pipeline/data/stage_itineraries.json, mêmes
// données que data/itineraries.json et data/itinerary-<année>.json du site
// statique (scripts/build-site.js).

const { editionIndex, editionPage, passagesIndex, YEAR_RE } = require('../../pipeline/editionPages');
const { getDb } = require('../db');
const { avecTypes } = require('./recits');
const { victoiresPays } = require('../../pipeline/victoiresPays');
const { premieres } = require('../../pipeline/premieres');

module.exports = function registerItineraries(app) {
  app.get('/api/itineraries', (req, res) => {
    res.json(editionIndex());
  });
  // Index des lieux de passage, pour « passé chez moi » (story 41.7) : la
  // recherche se fait dans le navigateur, ici comme sur le site statique.
  app.get('/api/passages', (req, res) => {
    res.json(passagesIndex());
  });
  // Fiches de cols et frise (story 41.8) : même index que
  // data/cols-history.json du site statique.
  app.get('/api/cols-history', (req, res) => {
    res.json(require('../../pipeline/montees').avecMontees(require('../../pipeline/toitDuTour').colsAvecPremiers()));
  });
  // Communes traversées par les étapes tracées (story 49.8).
  app.get('/api/communes-traversees', (req, res) => {
    res.json(require('../../pipeline/communesTraversees').lire());
  });
  // Montées d'un col (story 49.7) : même contenu que data/montees-<id>.json.
  app.get('/api/cols-history/:id/montees', (req, res) => {
    const m = require('../../pipeline/montees').monteesDuDepot();
    if (!Object.prototype.hasOwnProperty.call(m, req.params.id)) return res.status(404).json({ error: 'aucune montée tracée pour ce col' });
    res.json({ id: req.params.id, versants: m[req.params.id] });
  });
  // Victoires d'étape par pays et par décennie (issue #777) : même vue que
  // data/victoires-pays.json du site statique.
  app.get('/api/victoires-pays', (req, res) => {
    const v = victoiresPays();
    if (!v) return res.status(404).json({ error: 'données des victoires absentes' });
    res.json(v);
  });
  // Frise des premières fois (issue #776) : même vue que data/premieres.json.
  app.get('/api/premieres', (req, res) => {
    const p = premieres();
    if (!p) return res.status(404).json({ error: 'frise absente' });
    res.json(p);
  });
  // Toit du Tour par édition (issue #771) : même vue que data/toit.json.
  app.get('/api/toit', (req, res) => {
    const t = require('../../pipeline/toitDuTour').toit();
    if (!t) return res.status(404).json({ error: 'relevé de Wikipédia absent' });
    res.json(t);
  });
  // Carte des départements (issue #769) : même vue que data/departements.json.
  app.get('/api/departements', (req, res) => {
    const v = require('../../pipeline/departementsTour').departementsTour();
    if (!v) return res.status(404).json({ error: 'données des départements absentes' });
    res.json(v);
  });

  // Lieux de passage cumulés (issue #772) : data/departements-lieux.json.
  app.get('/api/departements/lieux', (req, res) => {
    const v = require('../../pipeline/departementsTour').lieuxDepartements();
    if (!v) return res.status(404).json({ error: 'lieux de passage absents' });
    res.json(v);
  });

  // Tous les tracés (issue #1169) : même vue que data/vue-ensemble.json.
  app.get('/api/vue-ensemble', (req, res) => {
    res.json(require('../../pipeline/vueEnsemble').vueEnsemble());
  });

  // Données ouvertes (issue #775) : manifeste et fichiers, mêmes contenus
  // que data/telecharger.json et data/<fichier> du site statique.
  app.get('/api/telecharger', (req, res) => {
    res.json(require('../../pipeline/donneesOuvertes').manifeste());
  });
  app.get('/api/telecharger/:nom', (req, res) => {
    const f = require('../../pipeline/donneesOuvertes').fichiers().find((x) => x.nom === req.params.nom);
    if (!f) return res.status(404).json({ error: 'fichier inconnu' });
    res.set('Content-Type', f.type);
    res.set('Content-Disposition', `attachment; filename="${f.nom}"`);
    res.send(f.contenu);
  });
  // Recherche unique (issue #778) : même index que data/recherche.json.
  app.get('/api/recherche', (req, res) => {
    res.json(require('../../pipeline/recherche').rechercheIndex());
  });
  // Villes-étapes (issue #768) : même vue que data/villes-etapes.json.
  app.get('/api/villes-etapes', (req, res) => {
    const v = require('../../pipeline/villesEtapes').villesEtapes();
    if (!v) return res.status(404).json({ error: 'liste des étapes absente' });
    res.json(v);
  });
  // Coureurs du palmarès et des victoires d'étape (issue #781) : même vue
  // que data/coureurs.json.
  app.get('/api/coureurs', (req, res) => {
    const c = require('../../pipeline/coureurs').coureurs();
    if (!c) return res.status(404).json({ error: 'liste des vainqueurs absente' });
    res.json(c);
  });
  // Le Tour de France Femmes (issue #976) : même vue que data/femmes.json.
  app.get('/api/femmes', (req, res) => {
    const f = require('../../pipeline/femmes').femmes();
    if (!f) return res.status(404).json({ error: 'éditions du Tour Femmes absentes' });
    res.json(f);
  });
  // Le Tour en chiffres (issue #770) : même vue que data/chiffres.json.
  app.get('/api/chiffres', (req, res) => {
    const c = require('../../pipeline/chiffres').chiffres();
    if (!c) return res.status(404).json({ error: 'liste des étapes absente' });
    res.json(c);
  });
  // Tracés routés d'une édition (Epic 49) : même vue que
  // data/trace-<année>.json du site statique — seulement les étapes dont
  // le tracé correspond encore à la transcription.
  app.get('/api/traces/:year', (req, res) => {
    const t = YEAR_RE.test(req.params.year) ? require('../../pipeline/traces').tracesEdition(req.params.year) : null;
    if (!t) return res.status(404).json({ error: 'aucun tracé pour cette édition' });
    res.json(t);
  });
  app.get('/api/itineraries/:year', (req, res) => {
    if (!YEAR_RE.test(req.params.year)) return res.status(400).json({ error: 'année invalide' });
    const page = editionPage(req.params.year);
    if (!page) return res.status(404).json({ error: 'édition sans itinéraire curé' });
    res.json(avecTypes(getDb(), page));
  });
};
