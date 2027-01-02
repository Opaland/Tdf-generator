'use strict';
// Points de passage proposés par Claude pour une étape hors tolérance
// (issue #683, usage B3, éditeur local seulement), par le socle commun des
// usages B (backend/claudeLocal.js). La proposition est géocodée et routée
// par le vrai pipeline, sans rien écrire : l'application passe par
// PUT /api/stages/:id, au geste de l'utilisateur. Jamais d'écriture dans les
// données curées du dépôt.

const { wrap, httpError } = require('../apiHelpers');
const { creerSocle } = require('../claudeLocal');
const { faitsVias, requeteVias, verifierProposition, parseSuggestions } = require('../../pipeline/viasProposees');
const { idDe } = require('./ecarts');

/** Passé ce temps depuis la demande, plus aucune attente sur un refus ni
 * reprise après une panne (BRouter muet compris) : le navigateur abandonne à
 * 300 s (frontend/stage.js, #1204, #1211). Un routage servi n'est pas
 * interrompu, même après un appel à Claude lent. Non borné : le géocodage, la
 * file d'attente par hôte, et un Claude qui répond à lui seul trop tard. */
const DELAI_ROUTAGE_MS = 220000;

/**
 * @param o.socle     socle B partagé (server.js) ; sinon construit (tests)
 * @param o.charger   (id) => étape complète (tests)
 * @param o.geocoder  (suggestion, depart) => { lat, lon } | null (tests)
 * @param o.router    (points, profile, echeance) => { distanceM } (tests)
 */
function viasRoutes(app, o = {}) {
  const socle = o.socle || creerSocle(o);
  const charger = o.charger || ((id) => require('../../pipeline/generate').loadStageFull(id));
  const geocoder = o.geocoder || (async (s, depart) => {
    const { geocode, geocodeCol, isColQuery } = require('../../pipeline/geocode');
    const near = depart && Number.isFinite(depart.lat) ? { lat: depart.lat, lon: depart.lon } : null;
    return s.kind === 'col' || isColQuery(s.label) ? geocodeCol(s.label, { near }) : geocode(s.label, { near });
  });
  // Même profil de routage que la regénération (relecture adverse, M1).
  const router = o.router || ((points, profile, echeance) => require('../../pipeline/routing').routeStage(points, { profile, echeance }));
  const horsLigne = o.horsLigne || (() => require('../../pipeline/http').isOffline());

  app.get('/api/stages/:id/vias-proposees', (req, res) => {
    let id;
    try { id = idDe(req.params.id, 'étape'); } catch (e) { return res.status(400).json({ error: e.message }); }
    const full = charger(id);
    if (!full) return res.status(404).json({ error: 'Étape introuvable' });
    res.json({ eligible: Boolean(faitsVias(full)), disponible: socle.disponible(req) });
  });

  app.post('/api/stages/:id/vias-proposees', wrap(async (req, res) => {
    const echeance = Date.now() + DELAI_ROUTAGE_MS;
    socle.verifierAppelant(req);
    // Hors ligne, le géocodeur simule tout lieu : une distance « vérifiée »
    // serait fausse (relecture adverse, L2).
    if (horsLigne()) throw httpError(503, 'éditeur hors ligne : la proposition ne peut pas être géocodée ni routée');
    const id = idDe(req.params.id, 'étape');
    const full = charger(id);
    if (!full) throw httpError(404, 'Étape introuvable');
    const faits = faitsVias(full);
    if (!faits) throw httpError(409, 'étape non générée, sans distance officielle, ou déjà dans la tolérance');
    const r = await socle.executer(req, requeteVias(faits), { plafondUsd: 0.5 });
    const suggestions = parseSuggestions(r.text);
    const depart = full.waypoints[0];
    let verif;
    try {
      verif = await verifierProposition(suggestions, full, {
        geocoder: (s) => geocoder(s, depart),
        router: (points) => router(points, full.stage.routing_profile || undefined, echeance),
      });
    } catch (e) {
      console.error(`points de passage proposés : routage en échec (${e.code || 'erreur'})`);
      // « BRouter refuse » seulement sur un 403 ou un 429 : une panne ou une
      // lenteur venue d'ailleurs ne l'accuse pas.
      let cause = 'le routage de vérification a échoué';
      if (e.horsDelai) {
        cause = e.refus
          ? 'BRouter refuse trop de demandes pour la vérifier à temps'
          : 'le calcul d’itinéraire n’a pas abouti à temps pour la vérifier';
      }
      throw httpError(502, `proposition reçue, mais ${cause} : réessayer plus tard`);
    }
    if (verif.distance_km == null && verif.pannes) throw httpError(502, 'proposition reçue, mais le géocodage est en panne : réessayer plus tard');
    res.json({ faits, ...verif, cout_usd: r.cost_usd });
  }));
}

module.exports = viasRoutes;
