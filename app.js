/* Test iPad : page de test technique autonome.
   Aucune dépendance externe, aucun envoi de données, aucun pistage.
   Toutes les bases, caches et clés sont préfixés "test-ipad-". */
(function () {
  'use strict';

  var PAGE_VERSION = '2';
  var DB_NAME = 'test-ipad-db';
  var DB_VERSION = 1;
  var JOUR_MS = 24 * 60 * 60 * 1000;
  var HUIT_JOURS_MS = 8 * JOUR_MS;
  var LS_JOUR8 = 'test-ipad-jour8';
  var LS_JETON = 'test-ipad-jeton-fichier';
  var SS_SESSION = 'test-ipad-session';
  var CACHE_JOUR8 = 'test-ipad-jour8';
  var CACHE_JOUR8_URL = './jour8-donnee';
  var FICHIER_NOM = 'test-ipad-fichier-test.json';
  var ACCENTS = 'é è à ç ô œ ï';
  var PHRASE = 'Compare ces deux fractions : un demi et trois quarts.';
  var ICON = { ok: '✅', ko: '❌', todo: '⏳' };
  var LABEL = { ok: 'réussi', ko: 'échec', todo: 'à faire' };

  var TESTS = [
    ['installe', '1. Mode installé', 'Vérifie que la page est ouverte depuis l’icône de l’écran d’accueil, et non dans un onglet Safari.'],
    ['persist', '2. Stockage persistant', 'Demande au système de protéger les données. La réponse est notée ; ce n’est pas une garantie.'],
    ['estimate', '3. Estimation du stockage', 'Lit la place que Safari annonce pour cette page.'],
    ['idb', '4. Base de données (IndexedDB)', 'Écris une donnée, ferme complètement l’app, rouvre-la : la donnée doit être encore là.'],
    ['horsligne', '5. Hors ligne (mode avion)', 'Ouvre l’app en mode avion : elle doit s’afficher. Le test se valide tout seul à l’ouverture.'],
    ['voix', '6. Voix françaises et lecture', 'Écoute une phrase lue à voix haute, puis réponds à la question.'],
    ['partage', '7. Sauvegarde : partage ou téléchargement', 'Envoie un petit fichier test vers Fichiers, AirDrop ou le Mac.'],
    ['fichier', '8. Choix de fichier et plan B (coller)', 'Relis le fichier test depuis Fichiers, ou colle son texte.'],
    ['maj', '9. Mise à jour de l’app', 'À faire avec la version 2 (voir le guide). Le test se remplit tout seul.'],
    ['huit', '10. Test des 8 jours', 'Le test le plus important. À démarrer en dernier (voir le guide).'],
    ['csp', '11. Protection de la page (CSP)', 'Vérifie que la règle de sécurité intégrée à la page est bien appliquée.']
  ];

  var launchId = rnd(6);
  var dbp = null;
  var results = {};
  var idbErrors = [];
  var swReg = null;
  var swBefore = null;
  var launchRec = null;
  var cspViolations = [];
  var reloadAfterChange = false;
  var reportTimer = null;
  var flashTimer = null;

  // ---------- Outils ----------

  function rnd(n) {
    var a = new Uint8Array(n);
    crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(ms) {
    var d = new Date(ms);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
      pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  function fmtJour(ms) { return fmt(ms).slice(0, 10); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function mo(n) {
    if (typeof n !== 'number') { return '?'; }
    if (n >= 1073741824) { return (n / 1073741824).toFixed(1) + ' Go'; }
    return (n / 1048576).toFixed(1) + ' Mo';
  }
  function $(id) { return document.getElementById(id); }

  function h(tag, attrs) {
    var e = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (k === 'class') { e.className = v; }
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') { e.addEventListener(k.slice(2), v); }
        else if (v !== false && v !== null && v !== undefined) { e.setAttribute(k, v === true ? '' : v); }
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined || c === false) { continue; }
      e.appendChild((typeof c === 'string' || typeof c === 'number') ? document.createTextNode(String(c)) : c);
    }
    return e;
  }

  function flash(texte) {
    var m = $('msg');
    if (!m) { return; }
    m.textContent = texte;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(function () { m.textContent = ''; }, 6000);
  }

  function btn(label, handler, extra) {
    return h('button', { type: 'button', class: 'btn' + (extra ? ' ' + extra : ''), onclick: act(handler) }, label);
  }

  function act(fn) {
    return function (ev) {
      var b = ev.currentTarget;
      b.disabled = true;
      var p;
      try { p = Promise.resolve(fn(ev)); } catch (e) { p = Promise.reject(e); }
      p.catch(function (e) {
        logEvent('erreur', (e && e.name) + ' : ' + (e && e.message));
        flash('Erreur : ' + (e && e.message));
      }).then(function () { b.disabled = false; });
    };
  }

  function safe(nom, fn) {
    return Promise.resolve().then(fn).catch(function (e) {
      logEvent('erreur', nom + ' : ' + (e && e.name) + ' ' + (e && e.message));
    });
  }

  function isStandalone() {
    var dm = false;
    try { dm = window.matchMedia('(display-mode: standalone)').matches; } catch (e) { /* rien */ }
    return { dm: dm, ns: navigator.standalone, ok: dm === true || navigator.standalone === true };
  }

  // ---------- IndexedDB ----------

  function noteIdbError(msg) {
    idbErrors.push(fmt(Date.now()) + ' ' + msg);
    if (idbErrors.length > 30) { idbErrors.shift(); }
  }

  function openDb() {
    if (dbp) { return dbp; }
    dbp = new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        var db = req.result;
        db.createObjectStore('results', { keyPath: 'id' });
        db.createObjectStore('events', { autoIncrement: true });
        db.createObjectStore('launches', { autoIncrement: true });
        db.createObjectStore('idbtest', { keyPath: 'id' });
        db.createObjectStore('jour8', { keyPath: 'id' });
      };
      req.onsuccess = function () {
        var db = req.result;
        db.onversionchange = function () { db.close(); dbp = null; };
        db.onclose = function () { dbp = null; noteIdbError('connexion fermée par le système'); };
        resolve(db);
      };
      req.onerror = function () { dbp = null; reject(req.error); };
      req.onblocked = function () { noteIdbError('ouverture bloquée'); };
    });
    return dbp;
  }

  function idb(store, mode, fn, retried) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(store, mode);
        var req = fn(tx.objectStore(store));
        var out;
        if (req) { req.onsuccess = function () { out = req.result; }; }
        tx.oncomplete = function () { resolve(out); };
        tx.onerror = function () { reject(tx.error || (req && req.error)); };
        tx.onabort = function () { reject(tx.error || new Error('transaction annulée')); };
      });
    }).catch(function (e) {
      noteIdbError(store + ' : ' + (e && e.name) + ' ' + (e && e.message));
      if (!retried) { dbp = null; return idb(store, mode, fn, true); }
      throw e;
    });
  }
  function dbPut(s, v) { return idb(s, 'readwrite', function (st) { return st.put(v); }); }
  function dbAdd(s, v) { return idb(s, 'readwrite', function (st) { return st.add(v); }); }
  function dbGet(s, k) { return idb(s, 'readonly', function (st) { return st.get(k); }); }
  function dbAll(s) { return idb(s, 'readonly', function (st) { return st.getAll(); }); }
  function dbDel(s, k) { return idb(s, 'readwrite', function (st) { return st.delete(k); }); }

  // ---------- Journal et résultats ----------

  function logEvent(kind, msg, data) {
    var rec = { t: Date.now(), kind: kind, msg: msg, launch: launchId };
    if (data !== undefined) { rec.data = data; }
    scheduleReport();
    return dbAdd('events', rec).catch(function () { /* journal best-effort */ });
  }

  function saveResult(id, status, detail, data) {
    var prev = results[id] || {};
    var rec = { id: id, status: status, detail: detail, data: data !== undefined ? data : prev.data, at: Date.now() };
    results[id] = rec;
    paint(id);
    scheduleReport();
    return dbPut('results', rec).catch(function () { /* mémoire seulement */ });
  }
  function getData(id) { return (results[id] && results[id].data) || {}; }

  function paint(id) {
    var r = results[id];
    if (!r) { return; }
    var b = $('b-' + id);
    var d = $('d-' + id);
    if (b) { b.className = 'badge ' + r.status; b.textContent = ICON[r.status]; b.setAttribute('aria-label', LABEL[r.status]); }
    if (d) { d.textContent = r.detail; }
  }

  // ---------- Interface ----------

  function pastille(id, texte) {
    var p = $(id);
    if (!p) { p = h('span', { class: 'pastille', id: id }); $('infos').appendChild(p); }
    p.textContent = texte;
  }

  function carte(t, contenu) {
    return h('section', { class: 'carte', id: 't-' + t[0] },
      h('div', { class: 'entete' },
        h('span', { class: 'badge todo', id: 'b-' + t[0], 'aria-live': 'polite' }, ICON.todo),
        h('h2', null, t[1])),
      h('p', { class: 'aide' }, t[2]),
      h('pre', { class: 'detail', id: 'd-' + t[0] }, 'En attente…'),
      contenu);
  }

  function buildUi() {
    var racine = $('racine');
    pastille('i-version', 'Page v' + PAGE_VERSION);
    pastille('i-contexte', 'Ouverture : …');
    pastille('i-reseau', 'Réseau : …');
    pastille('i-sw', 'Hors ligne : …');

    var actions = {};
    TESTS.forEach(function (t) { actions[t[0]] = h('div', { class: 'actions' }); });

    // 4. IndexedDB
    actions.idb.appendChild(btn('Écrire la donnée', idbEcrire));
    actions.idb.appendChild(btn('Effacer et recommencer', idbEffacer, 'sec'));

    // 6. Voix
    actions.voix.appendChild(h('select', { id: 'voix-choix', 'aria-label': 'Voix à utiliser' },
      h('option', { value: '' }, 'Voix par défaut du système (français)')));
    actions.voix.appendChild(btn('Lire une phrase', voixLire));
    actions.voix.appendChild(h('p', { class: 'sous' }, 'Après la lecture, réponds :'));
    actions.voix.appendChild(btn('Voix claire', function () { return voixRepondre('claire'); }, 'sec'));
    actions.voix.appendChild(btn('Voix difficile à comprendre', function () { return voixRepondre('difficile'); }, 'sec'));
    actions.voix.appendChild(btn('Je n’ai rien entendu', function () { return voixRepondre('rien'); }, 'sec'));

    // 7. Partage
    actions.partage.appendChild(btn('Partager le fichier test', partager));
    actions.partage.appendChild(h('p', { class: 'sous' }, 'Le fichier est-il bien arrivé (Fichiers, AirDrop ou Mac) ?'));
    actions.partage.appendChild(btn('Oui, le partage a marché', function () { return partageRepondre('shareConfirm', 'oui'); }, 'sec'));
    actions.partage.appendChild(btn('Non, rien n’est arrivé', function () { return partageRepondre('shareConfirm', 'non'); }, 'sec'));
    actions.partage.appendChild(h('p', { class: 'sous' }, 'Plan B : télécharger le fichier à la place.'));
    actions.partage.appendChild(btn('Télécharger le fichier test', telecharger));
    actions.partage.appendChild(btn('Oui, le téléchargement a marché', function () { return partageRepondre('dlConfirm', 'oui'); }, 'sec'));
    actions.partage.appendChild(btn('Non, rien n’est arrivé', function () { return partageRepondre('dlConfirm', 'non'); }, 'sec'));

    // 8. Fichier
    actions.fichier.appendChild(h('p', { class: 'sous' }, 'Choisis le fichier test enregistré à l’étape 7 :'));
    actions.fichier.appendChild(h('label', { class: 'btn' }, 'Choisir (filtre .json)',
      h('input', { type: 'file', accept: '.json,application/json', class: 'cache-input', onchange: function (e) { return fichierChoisi(e, 'filtre'); } })));
    actions.fichier.appendChild(h('label', { class: 'btn' }, 'Choisir (sans filtre)',
      h('input', { type: 'file', class: 'cache-input', onchange: function (e) { return fichierChoisi(e, 'sans-filtre'); } })));
    actions.fichier.appendChild(h('p', { class: 'sous' }, 'Plan B : copier puis coller le texte.'));
    actions.fichier.appendChild(btn('Copier le texte du fichier test', fichierCopier, 'sec'));
    actions.fichier.appendChild(h('textarea', { id: 'coller', 'aria-label': 'Zone pour coller le texte', placeholder: 'Colle ici le texte copié', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' }));
    actions.fichier.appendChild(btn('Vérifier le texte collé', fichierVerifierColle));

    // 9. Mise à jour
    actions.maj.appendChild(btn('Chercher une mise à jour', majChercher, 'sec'));
    var activer = btn('Activer la nouvelle version', majActiver);
    activer.id = 'btn-activer';
    activer.hidden = true;
    actions.maj.appendChild(activer);

    // 10. Huit jours
    var coche = h('input', { type: 'checkbox', id: 'huit-coche', onchange: function () { $('huit-demarrer').disabled = !$('huit-coche').checked; } });
    actions.huit.appendChild(h('label', { class: 'ligne' }, coche, 'J’ai terminé tous les autres tests et je n’ouvrirai plus l’app pendant 8 jours.'));
    var demarrer = btn('Démarrer le test des 8 jours', huitDemarrer);
    demarrer.id = 'huit-demarrer';
    demarrer.disabled = true;
    actions.huit.appendChild(demarrer);
    actions.huit.appendChild(h('details', null,
      h('summary', null, 'La page dit « non démarré » alors que je l’avais démarré'),
      h('p', { class: 'sous' }, 'Indique la date de démarrage :'),
      h('input', { type: 'date', id: 'huit-date' }),
      btn('Enregistrer cette déclaration', huitDeclarer, 'sec')));

    // Boutons de relance des tests automatiques
    actions.persist.appendChild(btn('Relancer', function () { return runPersist(); }, 'sec'));
    actions.estimate.appendChild(btn('Relancer', function () { return runEstimate(); }, 'sec'));
    actions.csp.appendChild(btn('Relancer', function () { return runCsp(); }, 'sec'));

    TESTS.forEach(function (t) { racine.appendChild(carte(t, actions[t[0]])); });

    racine.appendChild(h('section', { class: 'carte', id: 't-rapport' },
      h('div', { class: 'entete' }, h('h2', null, 'Rapport à envoyer')),
      h('p', { class: 'aide' }, 'Touche « Copier le rapport », puis colle-le tel quel dans ton message. Ne modifie rien.'),
      h('textarea', { id: 'rapport-texte', readonly: true, rows: 14, 'aria-label': 'Texte du rapport' }),
      h('div', { class: 'actions' }, btn('Copier le rapport', copierRapport))));

    $('btn-copier-bas').addEventListener('click', act(copierRapport));
    window.addEventListener('online', function () { majReseau(); });
    window.addEventListener('offline', function () { majReseau(); });
    majReseau();
  }

  function majReseau() { pastille('i-reseau', 'Réseau : ' + (navigator.onLine ? 'en ligne' : 'hors ligne')); }

  // ---------- 1. Mode installé ----------

  function runInstalle() {
    var s = isStandalone();
    pastille('i-contexte', 'Ouverture : ' + (s.ok ? 'app installée' : 'onglet Safari'));
    return saveResult('installe', s.ok ? 'ok' : 'ko',
      'display-mode standalone = ' + s.dm + '\nnavigator.standalone = ' + s.ns + '\n' +
      (s.ok ? 'La page est ouverte comme une app installée.'
            : 'La page est ouverte dans un onglet Safari (normal avant l’installation).'));
  }

  // ---------- 2. Stockage persistant ----------

  async function runPersist() {
    if (!(navigator.storage && navigator.storage.persist && navigator.storage.persisted)) {
      return saveResult('persist', 'ko', 'API de stockage persistant absente.');
    }
    var avant = await navigator.storage.persisted();
    var reponse = await navigator.storage.persist();
    var apres = await navigator.storage.persisted();
    var ok = reponse === true || apres === true;
    return saveResult('persist', ok ? 'ok' : 'ko',
      'persisted() avant = ' + avant + '\npersist() a répondu = ' + reponse + '\npersisted() après = ' + apres);
  }

  // ---------- 3. Estimation ----------

  async function runEstimate() {
    if (!(navigator.storage && navigator.storage.estimate)) {
      return saveResult('estimate', 'ko', 'API d’estimation absente.');
    }
    var e = await navigator.storage.estimate();
    var ok = typeof e.quota === 'number';
    return saveResult('estimate', ok ? 'ok' : 'ko',
      'quota = ' + mo(e.quota) + ' (' + e.quota + ' octets)\nutilisé = ' + mo(e.usage) + ' (' + e.usage + ' octets)');
  }

  // ---------- 4. IndexedDB : écriture puis relecture après fermeture ----------

  async function idbEcrire() {
    var s = isStandalone();
    var rec = { id: 'main', token: rnd(8), writtenAt: Date.now(), launch: launchId, standalone: s.ok, checked: false };
    await dbPut('idbtest', rec);
    var relu = await dbGet('idbtest', 'main');
    try { sessionStorage.setItem(SS_SESSION, launchId); } catch (e) { /* rien */ }
    await logEvent('idb', 'écriture ' + rec.token + ' ; relecture immédiate ' + (relu && relu.token === rec.token ? 'OK' : 'ÉCHEC'));
    await checkIdb();
  }

  async function idbEffacer() {
    await dbDel('idbtest', 'main');
    try { sessionStorage.removeItem(SS_SESSION); } catch (e) { /* rien */ }
    await logEvent('idb', 'donnée effacée (nouveau départ)');
    await checkIdb();
  }

  async function checkIdb() {
    var rec = await dbGet('idbtest', 'main');
    if (!rec) {
      return saveResult('idb', 'todo', 'Aucune donnée écrite. Touche « Écrire la donnée », puis ferme complètement l’app et rouvre-la (voir le guide).');
    }
    if (rec.checked) {
      return saveResult('idb', 'ok',
        'Donnée relue après fermeture complète.\nÉcrite : ' + fmt(rec.writtenAt) + '\nRelue : ' + fmt(rec.checkedAt) +
        '\nÉcart : ' + Math.round((rec.checkedAt - rec.writtenAt) / 1000) + ' s\nJeton identique : ' + rec.token);
    }
    var froid = false;
    try { froid = sessionStorage.getItem(SS_SESSION) === null; } catch (e) { froid = rec.launch !== launchId; }
    if (rec.launch === launchId) {
      return saveResult('idb', 'todo',
        'Donnée écrite à ' + fmt(rec.writtenAt) + ' (jeton ' + rec.token + ').\nMaintenant : ferme complètement l’app (sélecteur d’apps, balayage vers le haut), puis rouvre-la depuis l’icône.');
    }
    if (!froid) {
      return saveResult('idb', 'todo',
        'Non concluant : l’app a été rechargée sans être fermée complètement.\nDonnée présente (jeton ' + rec.token + '). Ferme l’app via le sélecteur d’apps puis rouvre-la.');
    }
    rec.checked = true;
    rec.checkedAt = Date.now();
    await dbPut('idbtest', rec);
    try { sessionStorage.setItem(SS_SESSION, launchId); } catch (e) { /* rien */ }
    await logEvent('idb', 'relecture après fermeture complète : OK (' + rec.token + ')');
    return checkIdb();
  }

  // ---------- 5. Hors ligne ----------

  async function pingReseau() {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var to = setTimeout(function () { if (ctrl) { ctrl.abort(); } }, 5000);
    try {
      var r = await fetch('./ping.txt?' + Date.now(), { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
      return 'HTTP ' + r.status;
    } catch (e) {
      return 'ERREUR ' + ((e && e.name) || 'inconnue');
    } finally { clearTimeout(to); }
  }

  async function recordLaunch() {
    var s = isStandalone();
    launchRec = {
      launchId: launchId, at: Date.now(), onLine: navigator.onLine,
      controller: !!(navigator.serviceWorker && navigator.serviceWorker.controller),
      swBefore: swBefore, standalone: s.ok, pageVersion: PAGE_VERSION,
      ping: await pingReseau()
    };
    await dbAdd('launches', launchRec).catch(function () { /* best-effort */ });
  }

  async function evalOffline() {
    var l = await dbAll('launches').catch(function () { return []; });
    var hors = l.filter(function (x) { return /^ERREUR/.test(x.ping) && x.controller; });
    var lignes = [];
    lignes.push('Lancements enregistrés : ' + l.length + ' (hors ligne avec service worker : ' + hors.length + ')');
    lignes.push('Ce lancement : réseau = ' + (launchRec ? launchRec.ping : '?') + ' ; service worker aux commandes = ' + (launchRec ? launchRec.controller : '?'));
    hors.slice(-3).forEach(function (x) { lignes.push('Hors ligne validé le ' + fmt(x.at) + ' (page v' + x.pageVersion + ')'); });
    if (!hors.length) { lignes.push('À faire : active le mode avion, ferme l’app, rouvre-la depuis l’icône (voir le guide).'); }
    return saveResult('horsligne', hors.length ? 'ok' : 'todo', lignes.join('\n'));
  }

  async function precacheInfo() {
    try {
      var noms = (await caches.keys()).filter(function (n) { return n.indexOf('test-ipad-') === 0; });
      var out = [];
      for (var i = 0; i < noms.length; i++) {
        var c = await caches.open(noms[i]);
        out.push(noms[i] + ' (' + (await c.keys()).length + ' fichiers)');
      }
      return out;
    } catch (e) { return ['erreur : ' + e.message]; }
  }

  async function majPastilleHorsLigne() {
    var infos = await precacheInfo();
    var pret = infos.some(function (x) { return /test-ipad-cache-v\d+ \((\d+) fichiers\)/.test(x) && parseInt(/\((\d+)/.exec(x)[1], 10) >= 8; });
    pastille('i-sw', 'Hors ligne : ' + (pret ? 'prêt' : 'pas encore prêt'));
  }

  // ---------- 6. Voix ----------

  function chargerVoix() {
    return new Promise(function (resolve) {
      if (!('speechSynthesis' in window)) { return resolve(null); }
      var synth = window.speechSynthesis;
      var fini = false;
      function fin() { if (fini) { return; } fini = true; resolve(synth.getVoices() || []); }
      var v = synth.getVoices();
      if (v && v.length) { return fin(); }
      synth.addEventListener('voiceschanged', fin);
      setTimeout(fin, 3000);
    });
  }

  function voixFr() {
    return (window.speechSynthesis ? window.speechSynthesis.getVoices() : []).filter(function (v) { return /^fr/i.test(v.lang); });
  }

  async function initVoix() {
    var d = Object.assign({}, getData('voix'));
    var toutes = await chargerVoix();
    d.api = toutes !== null;
    if (toutes) {
      var fr = toutes.filter(function (v) { return /^fr/i.test(v.lang); });
      d.nbTotal = toutes.length;
      d.nbFr = fr.length;
      d.noms = fr.slice(0, 6).map(function (v) { return v.name + ' (' + v.lang + (v.localService ? ', locale' : ', réseau') + ')'; }).join(' ; ');
      var sel = $('voix-choix');
      while (sel.options.length > 1) { sel.remove(1); }
      fr.forEach(function (v, i) { sel.appendChild(h('option', { value: String(i) }, v.name + ' — ' + v.lang)); });
    }
    return evalVoix(d);
  }

  function voixLire() {
    if (!('speechSynthesis' in window)) { return Promise.reject(new Error('synthèse vocale absente')); }
    var synth = window.speechSynthesis;
    var idx = $('voix-choix').value;
    var voix = idx === '' ? null : voixFr()[parseInt(idx, 10)];
    synth.cancel();
    var u = new SpeechSynthesisUtterance(PHRASE);
    u.lang = voix ? voix.lang : 'fr-FR';
    if (voix) { u.voice = voix; }
    u.rate = 0.9;
    var lec = { voix: voix ? voix.name : '(défaut, fr-FR)', start: false, end: false, error: null };
    return new Promise(function (resolve) {
      var termine = false;
      function fin() {
        if (termine) { return; }
        termine = true;
        var d = Object.assign({}, getData('voix'), { lecture: lec });
        evalVoix(d).then(resolve);
      }
      u.onstart = function () { lec.start = true; };
      u.onend = function () { lec.end = true; fin(); };
      u.onerror = function (e) { lec.error = (e && e.error) || 'erreur'; fin(); };
      synth.speak(u);
      setTimeout(fin, 9000);
    });
  }

  function voixRepondre(rep) {
    var d = Object.assign({}, getData('voix'), { reponse: rep });
    return evalVoix(d);
  }

  function evalVoix(d) {
    var l = [];
    l.push('Synthèse vocale : ' + (d.api === false ? 'ABSENTE' : (d.api ? 'disponible' : '?')));
    l.push('Voix françaises : ' + (d.nbFr == null ? '?' : d.nbFr) + ' sur ' + (d.nbTotal == null ? '?' : d.nbTotal) + (d.noms ? '\n  ' + d.noms : ''));
    if (d.lecture) { l.push('Lecture : voix « ' + d.lecture.voix + ' » ; début = ' + d.lecture.start + ' ; fin = ' + d.lecture.end + ' ; erreur = ' + (d.lecture.error || 'aucune')); }
    l.push('Réponse : ' + (d.reponse || '—'));
    var st = 'todo';
    if (d.reponse === 'claire' && d.lecture && d.lecture.start && d.lecture.end) { st = 'ok'; }
    else if (d.reponse === 'difficile' || d.reponse === 'rien' || (d.lecture && d.lecture.error)) { st = 'ko'; }
    else if (d.api === false || d.nbFr === 0) { st = 'ko'; l.push('Aucune voix française trouvée.'); }
    return saveResult('voix', st, l.join('\n'), d);
  }

  // ---------- 7. Partage et téléchargement ----------

  function jetonFichier() {
    try {
      var j = localStorage.getItem(LS_JETON);
      if (!j) { j = rnd(6); localStorage.setItem(LS_JETON, j); }
      return j;
    } catch (e) { return 'sans-stockage'; }
  }

  function contenuFichier() {
    return JSON.stringify({
      format: 'test-ipad-fichier', schemaVersion: 1, token: jetonFichier(),
      creeLe: new Date().toISOString(), pseudo: 'Test-Renard',
      exemple: { statuts: ['À découvrir', 'En construction'], accents: ACCENTS }
    }, null, 2);
  }

  function partager() {
    var file = new File([contenuFichier()], FICHIER_NOM, { type: 'application/json' });
    var d = Object.assign({}, getData('partage'));
    d.canShareApi = typeof navigator.canShare === 'function';
    d.canShareFiles = d.canShareApi ? !!navigator.canShare({ files: [file] }) : null;
    if (typeof navigator.share !== 'function' || d.canShareFiles !== true) {
      d.shareOutcome = 'non disponible (share = ' + typeof navigator.share + ' ; canShare(fichiers) = ' + d.canShareFiles + ')';
      return evalPartage(d);
    }
    return navigator.share({ files: [file], title: 'Fichier test' }).then(function () {
      d.shareOutcome = 'terminé sans erreur';
    }, function (e) {
      d.shareOutcome = (e && e.name === 'AbortError') ? 'fermé sans envoyer (AbortError)' : 'erreur ' + (e && e.name) + ' : ' + (e && e.message);
    }).then(function () { return evalPartage(d); });
  }

  function telecharger() {
    var blob = new Blob([contenuFichier()], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = FICHIER_NOM;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 2000);
    var d = Object.assign({}, getData('partage'), { dlDone: true });
    return evalPartage(d);
  }

  function partageRepondre(cle, val) {
    var d = Object.assign({}, getData('partage'));
    d[cle] = val;
    return evalPartage(d);
  }

  function evalPartage(d) {
    var l = [];
    l.push('canShare disponible = ' + (d.canShareApi == null ? '?' : d.canShareApi) + ' ; acceptation d’un fichier = ' + (d.canShareFiles == null ? '?' : d.canShareFiles));
    l.push('Partage : ' + (d.shareOutcome || 'non essayé') + ' ; confirmation utilisateur = ' + (d.shareConfirm || '—'));
    l.push('Téléchargement : ' + (d.dlDone ? 'déclenché' : 'non essayé') + ' ; confirmation utilisateur = ' + (d.dlConfirm || '—'));
    var st = 'todo';
    if (d.shareConfirm === 'oui' || d.dlConfirm === 'oui') { st = 'ok'; }
    else if ((d.shareOutcome || d.dlDone) && (d.shareConfirm === 'non' || !d.shareOutcome) && (d.dlConfirm === 'non' || !d.dlDone)) { st = 'ko'; }
    return saveResult('partage', st, l.join('\n'), d);
  }

  // ---------- 8. Choix de fichier et collage ----------

  function lireTexte(file) {
    if (file.text) { return file.text(); }
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result)); };
      fr.onerror = function () { reject(fr.error); };
      fr.readAsText(file);
    });
  }

  function verifierTexte(texte) {
    var o;
    try { o = JSON.parse(texte); } catch (e) { return { ok: false, msg: 'JSON illisible (' + e.message + ')' }; }
    if (!o || o.format !== 'test-ipad-fichier') { return { ok: false, msg: 'ce n’est pas le fichier test (format inattendu)' }; }
    var jeton = o.token === jetonFichier() ? 'jeton identique' : 'jeton DIFFÉRENT (' + o.token + ')';
    var accents = (o.exemple && o.exemple.accents === ACCENTS) ? 'accents conservés' : 'accents ALTÉRÉS';
    return { ok: true, msg: 'format correct ; ' + jeton + ' ; ' + accents + ' ; ' + texte.length + ' caractères' };
  }

  async function fichierChoisi(ev, variante) {
    var f = ev.target.files && ev.target.files[0];
    if (!f) { return; }
    var d = Object.assign({}, getData('fichier'));
    try {
      var v = verifierTexte(await lireTexte(f));
      d[variante] = { nom: f.name, taille: f.size, ok: v.ok, msg: v.msg };
    } catch (e) {
      d[variante] = { nom: f.name, taille: f.size, ok: false, msg: 'lecture impossible : ' + (e && e.message) };
    }
    ev.target.value = '';
    return evalFichier(d);
  }

  function fichierVerifierColle() {
    var texte = $('coller').value;
    var d = Object.assign({}, getData('fichier'));
    if (!texte.trim()) { d.colle = { ok: false, msg: 'zone vide' }; }
    else { var v = verifierTexte(texte); d.colle = { ok: v.ok, msg: v.msg }; }
    return evalFichier(d);
  }

  async function copierTexte(texte) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(texte); return 'api'; }
    } catch (e) { /* repli */ }
    var ta = h('textarea', { class: 'cache', readonly: true });
    ta.value = texte;
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try { ta.setSelectionRange(0, texte.length); } catch (e) { /* rien */ }
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { /* rien */ }
    ta.remove();
    return ok ? 'execCommand' : null;
  }

  async function fichierCopier() {
    var how = await copierTexte(contenuFichier());
    var d = Object.assign({}, getData('fichier'), { copie: how || 'ÉCHEC' });
    flash(how ? 'Texte copié. Colle-le dans la zone ci-dessous.' : 'Copie impossible.');
    return evalFichier(d);
  }

  function evalFichier(d) {
    function ligne(nom, x) { return nom + ' : ' + (x ? (x.ok ? 'OK' : 'ÉCHEC') + ' — ' + (x.nom ? x.nom + ' (' + x.taille + ' octets) ; ' : '') + x.msg : 'non essayé'); }
    var l = [];
    l.push(ligne('Choix avec filtre .json', d.filtre));
    l.push(ligne('Choix sans filtre', d['sans-filtre']));
    l.push('Copie du texte dans le presse-papiers : ' + (d.copie || 'non essayée'));
    l.push(ligne('Plan B (texte collé)', d.colle));
    var essaye = d.filtre || d['sans-filtre'];
    var reussi = (d.filtre && d.filtre.ok) || (d['sans-filtre'] && d['sans-filtre'].ok);
    var st = reussi ? 'ok' : (essaye ? 'ko' : 'todo');
    return saveResult('fichier', st, l.join('\n'), d);
  }

  // ---------- 9. Mise à jour du service worker ----------

  function askVersion(w) {
    return new Promise(function (resolve) {
      if (!w) { return resolve(null); }
      var fini = false;
      var ch = new MessageChannel();
      var to = setTimeout(function () { if (!fini) { fini = true; resolve('sans réponse'); } }, 2500);
      ch.port1.onmessage = function (e) {
        if (!fini) { fini = true; clearTimeout(to); resolve((e.data && e.data.version) || '?'); }
      };
      try { w.postMessage({ type: 'GET_VERSION' }, [ch.port2]); }
      catch (err) { clearTimeout(to); resolve('erreur'); }
    });
  }

  function surveiller(w) {
    if (!w) { return; }
    w.addEventListener('statechange', function () {
      logEvent('statechange', 'service worker : état = ' + w.state);
      setTimeout(function () { snapshotSw().then(evalMaj); }, 200);
    });
  }

  async function setupSw() {
    if (!('serviceWorker' in navigator)) {
      return saveResult('maj', 'ko', 'Service worker non disponible sur cet appareil.');
    }
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      logEvent('controllerchange', 'un nouveau service worker contrôle la page');
      if (reloadAfterChange) { reloadAfterChange = false; setTimeout(function () { location.reload(); }, 600); }
      else { setTimeout(function () { snapshotSw().then(evalMaj); }, 300); }
    });
    swBefore = !!(await navigator.serviceWorker.getRegistration().catch(function () { return null; }));
    try {
      swReg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
      logEvent('register', 'enregistrement OK (déjà présent avant = ' + swBefore + ')');
      swReg.addEventListener('updatefound', function () {
        logEvent('updatefound', 'nouvelle version trouvée (état : ' + (swReg.installing && swReg.installing.state) + ')');
        surveiller(swReg.installing);
      });
      surveiller(swReg.installing);
      surveiller(swReg.waiting);
    } catch (e) {
      logEvent('register-erreur', (e && e.name) + ' : ' + (e && e.message));
    }
  }

  async function snapshotSw() {
    if (!swReg) { return null; }
    var snap = {
      t: Date.now(), pageVersion: PAGE_VERSION,
      controller: await askVersion(navigator.serviceWorker.controller),
      active: await askVersion(swReg.active),
      waiting: swReg.waiting ? await askVersion(swReg.waiting) : null,
      installing: swReg.installing ? swReg.installing.state : null
    };
    await logEvent('snapshot', 'page v' + snap.pageVersion + ' ; contrôleur v' + snap.controller + ' ; actif v' + snap.active +
      ' ; en attente ' + (snap.waiting ? 'v' + snap.waiting : 'aucun') + ' ; installation ' + (snap.installing || 'aucune'), snap);
    var bouton = $('btn-activer');
    if (bouton) { bouton.hidden = !swReg.waiting; }
    return snap;
  }

  async function evalMaj() {
    var evs = await dbAll('events').catch(function () { return []; });
    var snaps = evs.filter(function (e) { return e.kind === 'snapshot' && e.data; }).map(function (e) { return e.data; });
    var vus = {};
    snaps.forEach(function (s) { if (s.controller && s.controller !== 'sans réponse') { vus[s.controller] = true; } });
    var dern = snaps.length ? snaps[snaps.length - 1] : null;
    var l = [];
    if (dern) {
      l.push('Maintenant : page v' + dern.pageVersion + ' ; contrôleur v' + dern.controller + ' ; en attente ' + (dern.waiting ? 'v' + dern.waiting : 'aucun'));
    } else { l.push('Aucun relevé du service worker pour le moment.'); }
    l.push('Versions vues aux commandes : ' + (Object.keys(vus).sort().join(', ') || 'aucune'));
    var etapes = evs.filter(function (e) { return ['updatefound', 'statechange', 'controllerchange', 'bouton'].indexOf(e.kind) >= 0; }).slice(-8);
    etapes.forEach(function (e) { l.push(fmt(e.t) + ' ' + e.kind + ' : ' + e.msg); });
    var st = 'todo';
    if (dern && vus['1'] && vus['2'] && dern.pageVersion === '2' && dern.controller === '2') {
      st = 'ok'; l.push('Mise à jour terminée : la version 2 est active.');
    } else if (dern && dern.controller && dern.controller !== 'sans réponse' && dern.pageVersion !== dern.controller) {
      st = 'ko'; l.push('Incohérence : la page (v' + dern.pageVersion + ') et le service worker (v' + dern.controller + ') ne sont pas de la même version.');
    } else if (dern && dern.waiting) {
      l.push('Une nouvelle version est prête et attend. Touche « Activer la nouvelle version » (voir le guide).');
    } else {
      l.push('À faire : publier la version 2 sur GitHub, puis rouvrir l’app (voir le guide, partie F).');
    }
    return saveResult('maj', st, l.join('\n'));
  }

  async function majChercher() {
    if (!swReg) { throw new Error('pas de service worker'); }
    await logEvent('bouton', 'Chercher une mise à jour : demandé');
    try { await swReg.update(); await logEvent('bouton', 'Chercher une mise à jour : terminé sans erreur'); }
    catch (e) { await logEvent('bouton', 'Chercher une mise à jour : erreur ' + (e && e.name) + ' ' + (e && e.message)); }
    await sleep(1500);
    await snapshotSw();
    return evalMaj();
  }

  async function majActiver() {
    if (!swReg || !swReg.waiting) { throw new Error('aucune version en attente'); }
    await logEvent('bouton', 'Activer la nouvelle version : demandé');
    reloadAfterChange = true;
    swReg.waiting.postMessage({ type: 'SKIP_WAITING' });
    await sleep(4000);
    if (reloadAfterChange) { reloadAfterChange = false; await logEvent('bouton', 'aucun changement de contrôleur après 4 s'); await snapshotSw(); return evalMaj(); }
  }

  // ---------- 10. Test des 8 jours ----------

  async function huitLire() {
    var rec = await dbGet('jour8', 'main').catch(function () { return null; });
    var ls = null;
    try { ls = JSON.parse(localStorage.getItem(LS_JOUR8)); } catch (e) { ls = null; }
    var ca = null;
    try {
      var c = await caches.open(CACHE_JOUR8);
      var r = await c.match(CACHE_JOUR8_URL);
      ca = r ? await r.json() : null;
    } catch (e) { ca = null; }
    return { rec: rec || null, ls: ls || null, ca: ca || null };
  }

  async function huitDemarrer() {
    var s = isStandalone();
    var donnee = { id: 'main', token: rnd(8), startedAt: Date.now(), context: s.ok ? 'app installée' : 'onglet Safari', ua: navigator.userAgent };
    await dbPut('jour8', donnee);
    try { localStorage.setItem(LS_JOUR8, JSON.stringify(donnee)); } catch (e) { /* noté à la lecture */ }
    try {
      var c = await caches.open(CACHE_JOUR8);
      await c.put(CACHE_JOUR8_URL, new Response(JSON.stringify(donnee), { headers: { 'Content-Type': 'application/json' } }));
    } catch (e) { /* noté à la lecture */ }
    await logEvent('huit', 'test des 8 jours démarré (' + donnee.context + ', jeton ' + donnee.token + ')');
    return evalJour8();
  }

  function huitDeclarer() {
    var v = $('huit-date').value;
    if (!v) { return Promise.reject(new Error('choisis une date')); }
    var d = Object.assign({}, getData('huit'), { declare: v });
    return evalJour8(d);
  }

  async function evalJour8(donneesForcees) {
    var d = donneesForcees || getData('huit');
    var t = await huitLire();
    var base = t.rec || t.ls || t.ca;
    var l = [];
    if (!base) {
      if (d.declare) {
        l.push('Aucune trace du test (ni IndexedDB, ni localStorage, ni cache).');
        l.push('L’utilisateur déclare avoir démarré le test le ' + d.declare + '.');
        return saveResult('huit', 'ko', l.join('\n'), d);
      }
      l.push('Test non démarré.');
      l.push('À démarrer en dernier, quand tous les autres tests sont faits. Ensuite, ne plus ouvrir l’app pendant 8 jours.');
      return saveResult('huit', 'todo', l.join('\n'), d);
    }
    var now = Date.now();
    var ecart = now - base.startedAt;
    var lancements = await dbAll('launches').catch(function () { return []; });
    var depuis = lancements.filter(function (x) { return x.at > base.startedAt; }).length;
    l.push('Démarré le ' + fmt(base.startedAt) + ' (' + base.context + ')');
    l.push('Écart actuel : ' + (ecart / JOUR_MS).toFixed(2) + ' jours');
    if (ecart < 0) {
      l.push('Horloge de l’iPad incohérente (date de démarrage dans le futur).');
      return saveResult('huit', 'todo', l.join('\n'), d);
    }
    if (ecart < HUIT_JOURS_MS) {
      l.push('Jour ' + (Math.floor(ecart / JOUR_MS) + 1) + ' sur 8. Vérification possible à partir du ' + fmt(base.startedAt + HUIT_JOURS_MS) + '.');
      l.push('Ouvertures depuis le démarrage (celle-ci comprise) : ' + depuis);
      l.push('Ferme l’app maintenant et ne la rouvre pas avant cette date.');
      return saveResult('huit', 'todo', l.join('\n'), d);
    }
    function etat(x) { return x ? 'présent (jeton ' + x.token + ')' : 'ABSENT'; }
    l.push('IndexedDB : ' + etat(t.rec));
    l.push('localStorage : ' + etat(t.ls));
    l.push('Cache API : ' + etat(t.ca));
    l.push('Service worker présent avant ce lancement : ' + (launchRec ? launchRec.swBefore : '?') + ' ; aux commandes de la page : ' + (launchRec ? launchRec.controller : '?'));
    l.push('Ouvertures depuis le démarrage (celle-ci comprise) : ' + depuis);
    var ok = !!t.rec;
    l.push(ok ? 'La donnée a survécu à 8 jours ou plus.' : 'La donnée d’IndexedDB a disparu.');
    return saveResult('huit', ok ? 'ok' : 'ko', l.join('\n'), d);
  }

  // ---------- 11. CSP ----------

  async function runCsp() {
    var avant = cspViolations.length;
    var bloque = false;
    var erreur = '';
    try { new Function('return 1'); } catch (e) { bloque = true; erreur = (e && e.name) || ''; }
    await sleep(250);
    var evt = cspViolations.length > avant;
    var meta = !!document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    return saveResult('csp', bloque ? 'ok' : 'ko',
      'Balise CSP présente = ' + meta + '\nconstruction de code dynamique bloquée = ' + bloque + (erreur ? ' (' + erreur + ')' : '') +
      '\névénement de violation reçu = ' + evt);
  }

  // ---------- Rapport ----------

  function scheduleReport() {
    clearTimeout(reportTimer);
    reportTimer = setTimeout(function () { refreshReport(); }, 400);
  }

  async function inventaire() {
    var l = [];
    try {
      if (indexedDB.databases) {
        var dbs = await indexedDB.databases();
        l.push('Bases IndexedDB visibles : ' + (dbs.map(function (x) { return x.name; }).join(', ') || 'aucune'));
      } else { l.push('Bases IndexedDB visibles : liste non disponible'); }
    } catch (e) { l.push('Bases IndexedDB visibles : erreur ' + e.message); }
    try {
      var cles = [];
      for (var i = 0; i < localStorage.length; i++) { cles.push(localStorage.key(i)); }
      l.push('Clés localStorage : ' + (cles.join(', ') || 'aucune'));
    } catch (e) { l.push('Clés localStorage : erreur ' + e.message); }
    try { l.push('Caches : ' + ((await caches.keys()).join(', ') || 'aucun')); } catch (e) { l.push('Caches : erreur ' + e.message); }
    return l;
  }

  async function buildReport() {
    var s = isStandalone();
    var snap = null;
    var evs = await dbAll('events').catch(function () { return []; });
    var snaps = evs.filter(function (e) { return e.kind === 'snapshot' && e.data && e.launch === launchId; });
    if (snaps.length) { snap = snaps[snaps.length - 1].data; }
    var L = [];
    L.push('=== RAPPORT TEST IPAD ===');
    L.push('Généré : ' + fmt(Date.now()) + ' (heure de l’iPad)');
    L.push('Page v' + PAGE_VERSION + ' | service worker aux commandes : ' + (snap ? 'v' + snap.controller : 'inconnu') + ' | contexte : ' + (s.ok ? 'app installée' : 'onglet Safari'));
    L.push('Navigateur : ' + navigator.userAgent);
    L.push('Écran : ' + screen.width + 'x' + screen.height + ' @' + window.devicePixelRatio + ' | fenêtre ' + window.innerWidth + 'x' + window.innerHeight);
    L.push('Langue : ' + navigator.language + ' | HTTPS : ' + (window.isSecureContext ? 'oui' : 'non') + ' | en ligne : ' + (navigator.onLine ? 'oui' : 'non'));
    L.push('Adresse : ' + location.origin + location.pathname);
    L.push('');
    TESTS.forEach(function (t) {
      var r = results[t[0]];
      L.push((r ? ICON[r.status] : ICON.todo) + ' ' + t[1]);
      L.push('    ' + (r ? r.detail : 'pas encore exécuté').replace(/\n/g, '\n    '));
    });
    L.push('');
    L.push('--- Inventaire de cette origine ---');
    (await inventaire()).forEach(function (x) { L.push(x); });
    var pc = await precacheInfo();
    L.push('Caches de l’app : ' + (pc.join(' ; ') || 'aucun'));
    L.push('Erreurs IndexedDB (' + idbErrors.length + ')' + (idbErrors.length ? ' :' : ''));
    idbErrors.slice(-5).forEach(function (x) { L.push('  ' + x); });
    var lanc = await dbAll('launches').catch(function () { return []; });
    L.push('');
    L.push('--- Lancements (' + lanc.length + ', derniers 12) ---');
    lanc.slice(-12).forEach(function (x) {
      L.push(fmt(x.at) + ' | ' + x.launchId + ' | en ligne=' + x.onLine + ' | réseau=' + x.ping + ' | SW aux commandes=' + x.controller + ' | installée=' + x.standalone + ' | page v' + x.pageVersion);
    });
    L.push('');
    L.push('--- Journal (derniers 30) ---');
    evs.filter(function (e) { return e.kind !== 'snapshot' || e.launch === launchId; }).slice(-30).forEach(function (e) {
      L.push(fmt(e.t) + ' [' + e.kind + '] ' + e.msg);
    });
    return L.join('\n');
  }

  async function refreshReport() {
    var ta = $('rapport-texte');
    if (!ta) { return ''; }
    var texte = await buildReport();
    ta.value = texte;
    return texte;
  }

  async function copierRapport() {
    await refreshReport();
    var texte = $('rapport-texte').value;
    var how = await copierTexte(texte);
    flash(how ? 'Rapport copié.' : 'Copie impossible : appuie longuement dans la zone « Rapport », choisis Tout sélectionner puis Copier.');
  }

  // ---------- Démarrage ----------

  document.addEventListener('securitypolicyviolation', function (e) {
    cspViolations.push((e.violatedDirective || '?') + ' ' + (e.blockedURI || ''));
  });

  async function main() {
    buildUi();
    await safe('base', async function () {
      await openDb();
      var tous = await dbAll('results');
      tous.forEach(function (r) { results[r.id] = r; paint(r.id); });
    });
    await safe('service-worker', setupSw);
    await safe('lancement', recordLaunch);
    await Promise.all([
      safe('installe', runInstalle), safe('persist', runPersist),
      safe('estimate', runEstimate), safe('csp', runCsp)
    ]);
    await safe('idb', checkIdb);
    await safe('horsligne', evalOffline);
    await safe('huit', function () { return evalJour8(); });
    await safe('fichier', function () { return evalFichier(getData('fichier')); });
    await safe('partage', function () { return evalPartage(getData('partage')); });
    await safe('voix', initVoix);
    await safe('maj', async function () {
      if (swReg && 'serviceWorker' in navigator) { await navigator.serviceWorker.ready.catch(function () { /* rien */ }); }
      await sleep(600);
      await snapshotSw();
      await evalMaj();
    });
    await safe('prêt', majPastilleHorsLigne);
    await refreshReport();
  }

  main();
})();
