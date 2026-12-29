'use strict';
// Exports d'étape et d'édition (JSON, GPX, TCX, KML, HTML autonome, roadbook).
// Extrait de backend/server.js (Epic 27.2, recommandation R3 de
// docs/ARCHITECTURE-REVIEW.md) — code des routes inchangé, enregistré dans
// le même ordre par server.js.

const { loadExportable, standaloneCsp, stageToGpx, stageToTcx, stageToKml, tourToStandaloneHtml, stageToStandaloneHtml, stageToRoadbookHtml } = require('../exports');

// Pages HTML générées : leur CSP remplace celle de l'application, qui
// bloquerait leurs scripts en ligne et Leaflet depuis unpkg (story 42.2).
function sendCsp(res, html) {
  res.setHeader('Content-Security-Policy', standaloneCsp(html));
  res.removeHeader('Content-Security-Policy-Report-Only');
}
const { wrap, idUrl } = require('../apiHelpers');
const { getDb } = require('../db');
const { cleEtape } = require('./recits');
const EF = require('../../frontend/common.js');

// Réglage des zones de confidentialité illisible : tous les points sont
// retirés (pipeline/privacy.js). Le dire, plutôt que « non générée ».
const UNREADABLE_MSG = 'Zones de confidentialité illisibles : export impossible tant qu\'elles ne sont pas enregistrées à nouveau (page Mes traces).';
const unreadable = (full) => !!(full && full.privacyUnreadable);

module.exports = function register(app) {
  // ---------------------------------------------------------------- exports
  app.get('/api/stages/:id/export.json', (req, res) => {
    const full = loadExportable(idUrl(req.params.id, 'Étape introuvable'));
    if (!full) return res.status(404).json({ error: 'Étape introuvable' });
    res.setHeader('Content-Disposition', `attachment; filename="etape-${full.stage.id}.json"`);
    res.json(full);
  });

  app.get('/api/stages/:id/export.gpx', (req, res) => {
    const full = loadExportable(idUrl(req.params.id, 'Étape introuvable'));
    if (unreadable(full)) return res.status(409).json({ error: UNREADABLE_MSG });
    if (!full || !full.samples.length) return res.status(404).json({ error: 'Étape non générée' });
    const cle = cleEtape(getDb(), full.stage.id);
    if (cle != null) full.cle_etape = cle;
    res.setHeader('Content-Type', 'application/gpx+xml');
    res.setHeader('Content-Disposition', `attachment; filename="${EF.nomGpxFiche(full)}"`);
    res.send(stageToGpx(full));
  });

  app.get('/api/stages/:id/export.tcx', (req, res) => {
    const full = loadExportable(idUrl(req.params.id, 'Étape introuvable'));
    if (unreadable(full)) return res.status(409).json({ error: UNREADABLE_MSG });
    if (!full || !full.samples.length) return res.status(404).json({ error: 'Étape non générée' });
    res.setHeader('Content-Type', 'application/vnd.garmin.tcx+xml');
    res.setHeader('Content-Disposition', `attachment; filename="etape-${full.stage.id}.tcx"`);
    res.send(stageToTcx(full));
  });

  app.get('/api/stages/:id/export.kml', (req, res) => {
    const full = loadExportable(idUrl(req.params.id, 'Étape introuvable'));
    if (unreadable(full)) return res.status(409).json({ error: UNREADABLE_MSG });
    if (!full || !full.samples.length) return res.status(404).json({ error: 'Étape non générée' });
    res.setHeader('Content-Type', 'application/vnd.google-earth.kml+xml');
    res.setHeader('Content-Disposition', `attachment; filename="etape-${full.stage.id}.kml"`);
    res.send(stageToKml(full));
  });

  app.get('/api/stages/:id/export.html', wrap(async (req, res) => {
    // Id entier dans le nom de fichier : `req.params.id` brut permettait
    // d'injecter un second filename=.
    const id = idUrl(req.params.id, 'Étape introuvable');
    const html = stageToStandaloneHtml(id);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    sendCsp(res, html);
    res.setHeader('Content-Disposition', `attachment; filename="etape-${id}.html"`);
    res.send(html);
  }));

  // Roadbook imprimable — affiché inline (pas en téléchargement) pour être
  // immédiatement imprimable (Ctrl+P) depuis l'onglet ouvert.
  app.get('/api/stages/:id/roadbook.html', wrap(async (req, res) => {
    const html = stageToRoadbookHtml(idUrl(req.params.id, 'Étape introuvable'));
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    sendCsp(res, html);
    res.send(html);
  }));

  // Prévisualisation de la fiche autonome (sans téléchargement).
  app.get('/api/stages/:id/site', wrap(async (req, res) => {
    const html = stageToStandaloneHtml(idUrl(req.params.id, 'Étape introuvable'));
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    sendCsp(res, html);
    res.send(html);
  }));

  app.get('/api/editions/:id/export.html', wrap(async (req, res) => {
    const id = idUrl(req.params.id, 'Édition introuvable');
    const html = tourToStandaloneHtml(id);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    sendCsp(res, html);
    res.setHeader('Content-Disposition', `attachment; filename="tour-${id}.html"`);
    res.send(html);
  }));

  // Prévisualisation du mini-site (sans téléchargement).
  app.get('/api/editions/:id/site', wrap(async (req, res) => {
    const html = tourToStandaloneHtml(idUrl(req.params.id, 'Édition introuvable'));
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    sendCsp(res, html);
    res.send(html);
  }));
};
