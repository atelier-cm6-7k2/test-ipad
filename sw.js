'use strict';

// Service worker de la page de test. Tout est préfixé "test-ipad-".
var VERSION = '2';
var CACHE = 'test-ipad-cache-v' + VERSION;
var FICHIERS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil((async function () {
    var cache = await caches.open(CACHE);
    for (var i = 0; i < FICHIERS.length; i++) {
      var reponse = await fetch(new Request(FICHIERS[i], { cache: 'reload' }));
      if (!reponse.ok) { throw new Error('Fichier introuvable : ' + FICHIERS[i] + ' (' + reponse.status + ')'); }
      await cache.put(FICHIERS[i], reponse);
    }
  })());
});

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    var noms = await caches.keys();
    await Promise.all(noms
      .filter(function (n) { return n.indexOf('test-ipad-cache-') === 0 && n !== CACHE; })
      .map(function (n) { return caches.delete(n); }));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') { return; }
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) { return; }
  // Le fichier "ping.txt" sert à savoir si le réseau répond : il ne passe jamais par le cache.
  if (url.pathname.slice(-9) === '/ping.txt') { return; }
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
