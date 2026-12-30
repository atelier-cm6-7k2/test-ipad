'use strict';
// Service worker de l'application. Tout est préfixé « tuteur-cm1- » (dépôt GitHub Pages partagé).
// VERSION : à changer à CHAQUE publication (le test tests_noeud.mjs vérifie que la liste ci-dessous est complète).
var VERSION = 'serie-2g-essai-2';
var CACHE = 'essai-cm1-cache-v' + VERSION;
var FICHIERS = [
  './',
  './js/essai.js',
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
  './contenu/series/notions.json',
  './contenu/series/indices.json',
  './contenu/series/ensembles/lot_A1_1_v2.json',
  './contenu/series/ensembles/lot_A1_2_v3.json',
  './contenu/series/ensembles/lot_A1_3_v6.json',
  './contenu/series/ensembles/lot_A1_4_v3.json',
  './contenu/series/ensembles/lot_A1_5.json',
  './contenu/series/ensembles/lot_A1_6.json',
  './contenu/series/ensembles/lot_A1_7_v4.json',
  './contenu/series/ensembles/lot_A1_8_v3.json',
  './contenu/series/ensembles/lot_A1_9.json',
  './contenu/series/ensembles/lot_A1_10.json',
  './contenu/series/ensembles/lot_A1_11_v3.json',
  './contenu/series/ensembles/lot_A1_12_v3.json',
  './contenu/series/ensembles/lot_A1_13_v3.json',
  './contenu/series/ensembles/lot_A1_14_v4.json',
  './contenu/series/ensembles/lot_A1_15.json',
  './contenu/series/ensembles/lot_A1_16.json',
  './contenu/series/ensembles/lot_A1_17.json',
  './contenu/series/ensembles/lot_A1_18.json',
  './contenu/series/ensembles/lot_C1_1.json',
  './contenu/culture/missions.json',
  './contenu/culture/rotation_culture.json',
  './contenu/series/ensembles/lot_essai_serie_v4.json',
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
  './js/parent_accueil.mjs',
  './js/parent_icones.js',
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
  './js/voix.js',
  './js/plaisir.mjs',
  './js/plaisir_ecrans.js',
  './js/plaisir_avatar.mjs',
  './js/compte_rendu.mjs',
  './js/serie_erreurs.mjs',
  './js/serie_indices.mjs',
  './js/serie_notions.mjs',
  './js/serie_notions_acces.js',
  './js/serie_notions_ecran.js',
  './js/progres.mjs',
  './js/progres_ecran.js',
  './js/bilan_niveau.mjs',
  './js/culture.mjs',
  './js/plaisir_missions.mjs',
  './js/bilan_niveau_ecran.js',
  './js/compte_rendu_ecran.js',
  './plaisir/avatar/enfant.svg',
  './plaisir/avatar/loutre.svg',
  './plaisir/avatar/objets/fond-ciel.svg',
  './plaisir/avatar/objets/tete-bonnet.svg',
  './plaisir/avatar/objets/haut-gilet.svg',
  './plaisir/avatar/objets/acc-sacoche.svg',
  './plaisir/avatar/objets/bas-short.svg',
  './plaisir/avatar/objets/fond-couchant.svg',
  './plaisir/avatar/objets/tete-capitaine.svg',
  './plaisir/avatar/objets/acc-longue-vue.svg',
  './plaisir/avatar/objets/acc-boussole.svg',
  './plaisir/avatar/objets/acc-crayon.svg',
  './plaisir/avatar/objets/acc-globe.svg',
  './plaisir/avatar/objets/acc-livre.svg',
  './plaisir/avatar/objets/acc-montre.svg',
  './plaisir/avatar/objets/cou-cape.svg',
  './plaisir/avatar/objets/cou-echarpe.svg',
  './plaisir/avatar/objets/fond-nuit.svg',
  './plaisir/avatar/objets/pieds-bottes.svg',
  './plaisir/avatar/objets/tete-explorateur.svg',
  './plaisir/trophees/culture-histoire.svg',
  './plaisir/trophees/culture-mots.svg',
  './plaisir/trophees/culture-nature.svg',
  './plaisir/trophees/culture-sciences.svg',
  './plaisir/trophees/culture-voyages.svg',
  './js/plaisir_historique.mjs',
  './js/plaisir_badges.js',
  './js/badges_regles.mjs',
  './contenu/plaisir/badges.json',
  './contenu/plaisir/messages_badges.json',
  './plaisir/badges/B01.svg',
  './plaisir/badges/B02.svg',
  './plaisir/badges/B03.svg',
  './plaisir/badges/B04.svg',
  './plaisir/badges/B05.svg',
  './plaisir/badges/B06.svg',
  './plaisir/badges/B07.svg',
  './plaisir/badges/B08.svg',
  './plaisir/badges/B09.svg',
  './plaisir/badges/B10.svg',
  './plaisir/badges/B11.svg',
  './plaisir/badges/B12.svg',
  './plaisir/badges/B13.svg',
  './plaisir/badges/B14.svg',
  './plaisir/badges/B15.svg',
  './contenu/plaisir/tresors.json',
  './plaisir/tresors/T01.svg',
  './plaisir/tresors/T02.svg',
  './plaisir/tresors/T03.svg',
  './plaisir/tresors/T04.svg',
  './plaisir/tresors/T05.svg',
  './plaisir/tresors/T06.svg',
  './plaisir/tresors/T07.svg',
  './plaisir/tresors/T08.svg',
  './plaisir/tresors/T09.svg',
  './plaisir/tresors/T10.svg',
  './plaisir/tresors/T11.svg',
  './plaisir/tresors/T12.svg',
  './plaisir/tresors/T13.svg',
  './plaisir/tresors/T14.svg',
  './plaisir/tresors/T15.svg',
  './plaisir/tresors/T16.svg',
  './plaisir/tresors/T17.svg',
  './plaisir/tresors/T18.svg',
  './plaisir/tresors/T19.svg',
  './plaisir/tresors/T20.svg',
  './plaisir/tresors/T21.svg',
  './plaisir/tresors/T22.svg',
  './plaisir/tresors/T23.svg',
  './plaisir/tresors/T24.svg',
  './plaisir/tresors/T25.svg',
  './plaisir/tresors/T26.svg',
  './plaisir/tresors/T27.svg',
  './plaisir/tresors/T28.svg',
  './plaisir/tresors/T29.svg',
  './plaisir/tresors/T30.svg',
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
      .filter(function (n) { return n.indexOf('essai-cm1-cache-') === 0 && n !== CACHE; })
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
