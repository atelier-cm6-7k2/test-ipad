// db.js : ouverture de la base et aides de transaction. Tout passe par des Promesses ; aucune écriture hors transaction.
import { NOM_BASE, VERSION_BASE, STORES, STORE_SAUVEGARDES } from './schema.js';

export class ErreurBase extends Error { constructor(code, message) { super(message); this.code = code; } }

const promesse = (req) => new Promise((ok, ko) => { req.onsuccess = () => ok(req.result); req.onerror = () => ko(req.error); });

function creerStructure(db) {
  for (const [nom, d] of Object.entries(STORES)) {
    if (db.objectStoreNames.contains(nom)) continue;
    const s = d.cle ? db.createObjectStore(nom, { keyPath: d.cle }) : db.createObjectStore(nom, { keyPath: 'id', autoIncrement: true });
    for (const i of d.index) s.createIndex(i, i);
  }
  if (!db.objectStoreNames.contains(STORE_SAUVEGARDES)) db.createObjectStore(STORE_SAUVEGARDES, { keyPath: 'id', autoIncrement: true });
}

// Migrations : une fonction par version cible. La v1 crée tout. Les suivantes ne devront JAMAIS supprimer de données.
const MIGRATIONS = { 1: (db) => creerStructure(db) };

export function ouvrirBase({ nom = NOM_BASE, version = VERSION_BASE, indexedDBImpl = globalThis.indexedDB } = {}) {
  return new Promise((ok, ko) => {
    if (!indexedDBImpl) return ko(new ErreurBase('indisponible', 'Le stockage de cet appareil n\'est pas disponible.'));
    let req;
    try { req = indexedDBImpl.open(nom, version); } catch (e) { return ko(new ErreurBase('indisponible', 'Le stockage de cet appareil n\'est pas disponible.')); }
    req.onupgradeneeded = (ev) => { for (let v = ev.oldVersion + 1; v <= (ev.newVersion || version); v++) if (MIGRATIONS[v]) MIGRATIONS[v](req.result, req.transaction); };
    req.onblocked = () => ko(new ErreurBase('bloquee', 'Une autre fenêtre de l\'application est ouverte : fermez-la puis recommencez.'));
    req.onerror = () => ko(new ErreurBase('ouverture', 'Impossible d\'ouvrir le stockage de l\'application.'));
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();            // une version plus récente arrive : on libère la base
      ok(db);
    };
  });
}

// Exécute fn(stores) dans UNE transaction. Résout après le « complete » (données réellement écrites) ; toute exception annule tout.
export function transaction(db, noms, mode, fn) {
  return new Promise((ok, ko) => {
    let tx; let resultat;
    try { tx = db.transaction(noms, mode); } catch (e) { return ko(new ErreurBase('transaction', e.message)); }
    const stores = Object.fromEntries(noms.map((n) => [n, tx.objectStore(n)]));
    tx.oncomplete = () => ok(resultat);
    tx.onerror = () => ko(tx.error || new ErreurBase('transaction', 'Écriture refusée.'));
    tx.onabort = () => ko(tx.error || new ErreurBase('annulee', 'Écriture annulée : rien n\'a été enregistré.'));
    try {
      Promise.resolve(fn(stores, tx)).then((r) => { resultat = r; }, (e) => { try { tx.abort(); } catch (_) { /* déjà annulée */ } ko(e); });
    } catch (e) { try { tx.abort(); } catch (_) { /* déjà annulée */ } ko(e); }
  });
}
export { promesse };
