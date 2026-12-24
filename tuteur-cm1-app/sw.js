'use strict';
// Service worker de l'application. Tout est préfixé « tuteur-cm1- » (dépôt GitHub Pages partagé).
// VERSION : à changer à CHAQUE publication (le test tests_noeud.mjs vérifie que la liste ci-dessous est complète).
var VERSION = 'serie-1i';
var CACHE = 'tuteur-cm1-cache-v' + VERSION;
var FICHIERS = [
  './',
  './contenu/lots/ACC-N1.json',
  './contenu/lots/ACC-N2.json',
  './contenu/lots/ACC-N3.json',
  './contenu/lots/ACC-N4.json',
  './contenu/lots/ACC-N5.json',
  './contenu/lots/ACC-N6.json',
  './contenu/lots/FRA-N1.json',
  './contenu/lots/FRA-N2.json',
  './contenu/lots/FRA-N3.json',
  './contenu/lots/FRA-N4.json',
  './contenu/lots/FRA-N5.json',
  './contenu/manifeste.json',
  './contenu/manifeste_donnees.json',
  './contenu/messages.json',
  './contenu/prerequis.json',
  './contenu/referentiel_codes.json',
  './contenu/series/configuration_series.json',
  './contenu/series/ensembles/lot_A1_1.json',
  './contenu/series/ensembles/lot_A1_2.json',
  './contenu/series/ensembles/lot_A1_3_v5.json',
  './contenu/series/ensembles/lot_A1_4_v2.json',
  './contenu/series/ensembles/lot_A1_5.json',
  './contenu/series/ensembles/lot_A1_6.json',
  './contenu/series/ensembles/lot_essai_serie_v2.json',
  './contenu/series/etiquettes.json',
  './contenu/series/generateurs.json',
  './contenu/series/manifeste_series.json',
  './contenu/series/themes.json',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './index.html',
  './js/budget_jour.js',
  './js/carte.mjs',
  './js/chargeur_lots.js',
  './js/chargeur_serie.js',
  './js/composants.js',
  './js/habillage_svg.js',
  './js/contexte.js',
  './js/db.js',
  './js/depot.js',
  './js/etat_clavier.js',
  './js/etat_clavier_serie.js',
  './js/etat_test.js',
  './js/figures.js',
  './js/figures_serie.js',
  './js/flux.js',
  './js/format.js',
  './js/habillage.mjs',
  './js/horloge.js',
  './js/interactions.js',
  './js/main.js',
  './js/maj.js',
  './js/messages.js',
  './js/moteur/alertes.mjs',
  './js/moteur/choix.mjs',
  './js/moteur/classification.mjs',
  './js/moteur/config.mjs',
  './js/moteur/contenu.mjs',
  './js/moteur/dates.mjs',
  './js/moteur/defis.mjs',
  './js/moteur/detecteurs.mjs',
  './js/moteur/difficulte.mjs',
  './js/moteur/entretien.mjs',
  './js/moteur/erreurs.mjs',
  './js/moteur/erreurs_retenues.mjs',
  './js/moteur/etat.mjs',
  './js/moteur/index.mjs',
  './js/moteur/normaliser.mjs',
  './js/moteur/prerequis.mjs',
  './js/moteur/qcm.mjs',
  './js/moteur/referentiel.mjs',
  './js/moteur/rng.mjs',
  './js/moteur/seance.mjs',
  './js/moteur/statuts.mjs',
  './js/moteur/temps.mjs',
  './js/parent.mjs',
  './js/reglages.js',
  './js/regles_serie.mjs',
  './js/schema.js',
  './js/seance_enfant.js',
  './js/seance_technique.js',
  './js/serie.js',
  './js/serie_tirage.js',
  './js/serie_records.js',
  './js/serie_chrono.js',
  './js/serie_themes.js',
  './js/serie_parent.js',
  './js/serie_correction.js',
  './js/serie_depot.js',
  './js/serie_exercice.js',
  './js/serie_generateur.mjs',
  './js/serie_reglages.js',
  './js/serie_textes.js',
  './js/session.js',
  './js/textes.js',
  './js/tolerances.mjs',
  './js/version.js',
  './js/zone_parent.js',
  './manifest.json',
  './style.css',
  './style_enfant.css'
];

self.addEventListener('install', function (event) {
  event.waitUntil((async function () {
    var cache = await caches.open(CACHE);
    for (var i = 0; i < FICHIERS.length; i++) {
      var reponse = await fetch(new Request(FICHIERS[i], { cache: 'reload' }));
      if (!reponse.ok) { throw new Error('Fichier introuvable : ' + FICHIERS[i] + ' (' + reponse.status + ')'); }
      await cache.put(FICHIERS[i], reponse);
    }
    // Pas d'activation immédiate ici : la nouvelle version attend qu'on l'applique (jamais en pleine séance).
  })());
});

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    var noms = await caches.keys();
    await Promise.all(noms
      .filter(function (n) { return n.indexOf('tuteur-cm1-cache-') === 0 && n !== CACHE; })
      .map(function (n) { return caches.delete(n); }));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') { return; }
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) { return; }
  event.respondWith((async function () {
    var cache = await caches.open(CACHE);
    var trouve = await cache.match(req, { ignoreSearch: true });
    if (trouve) { return trouve; }
    if (req.mode === 'navigate') {
      var accueil = await cache.match('./index.html');
      if (accueil) { return accueil; }
    }
    return fetch(req);
  })());
});

self.addEventListener('message', function (event) {
  var d = event.data || {};
  if (d.type === 'GET_VERSION' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ version: VERSION, cache: CACHE });
  } else if (d.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
