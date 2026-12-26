'use strict';
// Géocodage (autocomplétion, inverse) pour l'éditeur.
// Extrait de backend/server.js (Epic 27.2, recommandation R3 de
// docs/ARCHITECTURE-REVIEW.md) — code des routes inchangé, enregistré dans
// le même ordre par server.js.

const { geocodeSuggest, reverseGeocode } = require('../../pipeline/geocode');
const { wrap } = require('../apiHelpers');

module.exports = function register(app) {
  // ---------------------------------------------------------------- géocodage
  app.get('/api/geocode', wrap(async (req, res) => {
    res.json(await geocodeSuggest(String(req.query.q || '')));
  }));
  app.get('/api/reverse', wrap(async (req, res) => {
    // Forme décimale stricte : `parseFloat` lisait « 43abc » comme 43
    // (issue #953).
    const NOMBRE = /^-?\d{1,3}(\.\d+)?$/;
    if (typeof req.query.lat !== 'string' || typeof req.query.lon !== 'string' || !NOMBRE.test(req.query.lat) || !NOMBRE.test(req.query.lon)) {
      return res.status(400).json({ error: 'lat/lon requis' });
    }
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    res.json(await reverseGeocode(lat, lon));
  }));
};
