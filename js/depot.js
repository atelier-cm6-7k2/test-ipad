// depot.js : toutes les lectures et écritures de l'application. Une écriture = une transaction (tout ou rien).
import { STORES, NOMS_STORES, STORE_SAUVEGARDES, SAUVEGARDES_GARDEES } from './schema.js';
import { transaction, promesse } from './db.js';
import { construireExport, validerExport, ErreurSauvegarde } from './format.js';

export function creerDepot(db, { versionApp = '0', horloge = null } = {}) {
  const iso = () => new Date(horloge ? horloge.maintenant() : Date.now()).toISOString();

  // ---- meta : petites valeurs nommées (état du moteur, dernière matière, séance en cours, réglages parent) ----
  async function lireMeta(cle) { const l = await transaction(db, ['meta'], 'readonly', (s) => promesse(s.meta.get(cle))); return l ? l.valeur : undefined; }
  async function ecrireMeta(cle, valeur) { await transaction(db, ['meta'], 'readwrite', (s) => promesse(s.meta.put({ cle, valeur }))); }

  // ---- Fin d'un exercice : tentative + état du moteur + état de séance ENSEMBLE (Q : une transaction par exercice) ----
  // Si une seule des écritures échoue, aucune n'est enregistrée.
  async function enregistrerExercice({ tentative, etatMoteur, seance }) {
    await transaction(db, ['tentatives', 'meta', 'seances'], 'readwrite', async (s) => {
      if (tentative) await promesse(s.tentatives.add(tentative));
      if (etatMoteur !== undefined) await promesse(s.meta.put({ cle: 'etat_moteur', valeur: etatMoteur }));
      if (seance) await promesse(s.seances.put(seance));
    });
  }

  // ---- 4c : un pas de séance (exercice, question de prérequis ou de défi, proposition, exemple, fin) = UNE transaction ----
  // Tout ou rien : tentative(s), état du moteur, séance, petites valeurs (meta) et journaux d'événements (statuts, défis terminés, refus, erreurs retenues).
  async function enregistrerPas({ tentatives = [], etatMoteur, seance, meta = {}, statuts = [], defis = [], refus = [], erreursRetenues = [] }) {
    await transaction(db, ['tentatives', 'meta', 'seances', 'statuts', 'defis', 'refus_defis', 'erreurs_retenues'], 'readwrite', async (s) => {
      for (const t of tentatives) await promesse(s.tentatives.add(t));
      if (etatMoteur !== undefined) await promesse(s.meta.put({ cle: 'etat_moteur', valeur: etatMoteur }));
      for (const [cle, valeur] of Object.entries(meta)) await promesse(s.meta.put({ cle, valeur }));
      if (seance) await promesse(s.seances.put(seance));
      for (const x of statuts) await promesse(s.statuts.add(x));
      for (const x of defis) await promesse(s.defis.put(x));
      for (const x of refus) await promesse(s.refus_defis.add(x));
      for (const x of erreursRetenues) await promesse(s.erreurs_retenues.put(x));
    });
  }
  async function lireSeance(id) { return transaction(db, ['seances'], 'readonly', (s) => promesse(s.seances.get(id))); }
  async function lireSeancesDuJour(date) { return transaction(db, ['seances'], 'readonly', (s) => promesse(s.seances.index('date').getAll(date))); }
  async function lireTentativesSeance(id) { return transaction(db, ['tentatives'], 'readonly', (s) => promesse(s.tentatives.index('seance_id').getAll(id))); }

  // ---- Export : tout le contenu des stores, avec empreinte ----
  async function lireTout(noms = NOMS_STORES) {
    return transaction(db, noms, 'readonly', async (s) => {
      const r = {}; for (const n of noms) r[n] = await promesse(s[n].getAll()); return r;
    });
  }
  async function exporter() { return construireExport({ stores: await lireTout(), versionApp, dateIso: iso() }); }

  // ---- Copies de sécurité automatiques (hors export), les SAUVEGARDES_GARDEES dernières ----
  async function ajouterSauvegardeAuto(contenu, raison) {
    await transaction(db, [STORE_SAUVEGARDES], 'readwrite', async (s) => {
      await promesse(s[STORE_SAUVEGARDES].add({ date: iso(), raison, contenu }));
      const cles = await promesse(s[STORE_SAUVEGARDES].getAllKeys());
      for (const k of cles.slice(0, Math.max(0, cles.length - SAUVEGARDES_GARDEES))) await promesse(s[STORE_SAUVEGARDES].delete(k));
    });
  }
  async function listerSauvegardesAuto() {
    const l = await transaction(db, [STORE_SAUVEGARDES], 'readonly', (s) => promesse(s[STORE_SAUVEGARDES].getAll()));
    return l.map((x) => ({ id: x.id, date: x.date, raison: x.raison, contenu: x.contenu }));
  }

  // ---- Import : validation complète, copie de sécurité, puis remplacement ATOMIQUE de tous les stores ----
  // Si quoi que ce soit échoue, la base reste exactement comme avant.
  async function importer(obj) {
    await validerExport(obj);
    await ajouterSauvegardeAuto(await exporter(), 'avant_import');
    await transaction(db, NOMS_STORES, 'readwrite', async (s) => {
      for (const n of NOMS_STORES) await promesse(s[n].clear());
      for (const n of NOMS_STORES) for (const ligne of obj.stores[n]) await promesse(s[n].put(ligne));
    });
    return { importees: Object.fromEntries(NOMS_STORES.map((n) => [n, obj.stores[n].length])) };
  }
  async function importerTexte(texte) {
    let obj; try { obj = JSON.parse(texte); } catch (_) { throw new ErreurSauvegarde('json_invalide', 'Ce fichier n\'est pas lisible.'); }
    return importer(obj);
  }

  async function compter() { return transaction(db, NOMS_STORES, 'readonly', async (s) => { const r = {}; for (const n of NOMS_STORES) r[n] = await promesse(s[n].count()); return r; }); }

  // Efface TOUTES les données (outil de test caché). Une copie de sécurité est gardée avant, hors export.
  async function reinitialiser(raison = 'avant_reinitialisation') {
    await ajouterSauvegardeAuto(await exporter(), raison);
    await transaction(db, NOMS_STORES, 'readwrite', async (s) => { for (const n of NOMS_STORES) await promesse(s[n].clear()); });
  }

  return { reinitialiser, lireMeta, ecrireMeta, enregistrerExercice, enregistrerPas, lireSeance, lireSeancesDuJour, lireTentativesSeance, exporter, importer, importerTexte, lireTout, compter, ajouterSauvegardeAuto, listerSauvegardesAuto };
}

// ---- Stockage persistant : la réponse est notée, jamais supposée ----
export async function demanderPersistance(nav = globalThis.navigator) {
  const st = nav && nav.storage;
  if (!st || !st.persist || !st.persisted) return { disponible: false, accorde: false };
  const avant = await st.persisted();
  if (avant) return { disponible: true, accorde: true };
  const accorde = await st.persist();
  return { disponible: true, accorde: !!accorde };
}
export async function estimerStockage(nav = globalThis.navigator) {
  const st = nav && nav.storage;
  if (!st || !st.estimate) return null;
  const e = await st.estimate(); return { utilise: e.usage || 0, quota: e.quota || 0 };
}
