// format.js : format de la sauvegarde JSON (export / import). Fonctions pures, sans accès à la base : testables dans Node.
import { STORES, NOMS_STORES } from './schema.js';
export const FORMAT = 'tuteur-cm1-sauvegarde';
export const VERSION_FORMAT = 1;

export class ErreurSauvegarde extends Error { constructor(code, message) { super(message); this.code = code; } }

async function sha256(texte) {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(texte));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
// Texte canonique : l'empreinte porte sur les stores seuls, dans l'ordre du schéma.
const canon = (stores) => JSON.stringify(NOMS_STORES.map((n) => [n, stores[n]]));

export async function construireExport({ stores, versionApp, dateIso }) {
  const propres = {};
  for (const n of NOMS_STORES) propres[n] = stores[n] || [];
  return { format: FORMAT, version_format: VERSION_FORMAT, version_app: versionApp, date: dateIso, empreinte: await sha256(canon(propres)), stores: propres };
}

// Contrôle complet AVANT toute écriture. Lève ErreurSauvegarde avec un code stable, jamais de demi-import.
export async function validerExport(obj) {
  const e = (code, msg) => { throw new ErreurSauvegarde(code, msg); };
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) e('format_inconnu', 'Ce fichier n\'est pas une sauvegarde du tuteur.');
  if (obj.format !== FORMAT) e('format_inconnu', 'Ce fichier n\'est pas une sauvegarde du tuteur.');
  if (!Number.isInteger(obj.version_format)) e('version_illisible', 'Version de sauvegarde illisible.');
  if (obj.version_format > VERSION_FORMAT) e('version_trop_recente', 'Cette sauvegarde vient d\'une version plus récente de l\'application. Mettez l\'application à jour avant de l\'importer.');
  if (obj.version_format < 1) e('version_illisible', 'Version de sauvegarde illisible.');
  if (obj.stores === null || typeof obj.stores !== 'object') e('stores_manquants', 'Sauvegarde incomplète.');
  for (const nom of Object.keys(obj.stores)) if (!STORES[nom]) e('store_inconnu', `Contenu inattendu dans la sauvegarde : ${nom}.`);
  for (const nom of NOMS_STORES) {
    const lignes = obj.stores[nom];
    if (!Array.isArray(lignes)) e('stores_manquants', `Sauvegarde incomplète : ${nom} manque.`);
    const cle = STORES[nom].cle;
    const vues = new Set();
    for (const l of lignes) {
      if (l === null || typeof l !== 'object' || Array.isArray(l)) e('ligne_invalide', `Ligne invalide dans ${nom}.`);
      if (cle) {
        if (typeof l[cle] !== 'string' && typeof l[cle] !== 'number') e('ligne_invalide', `Ligne sans clé « ${cle} » dans ${nom}.`);
        if (vues.has(l[cle])) e('doublon', `Clé en double dans ${nom} : ${l[cle]}.`);
        vues.add(l[cle]);
      }
    }
  }
  if (typeof obj.empreinte !== 'string' || obj.empreinte !== await sha256(canon(obj.stores))) e('empreinte', 'Le fichier est abîmé ou a été modifié : importation refusée.');
  return true;
}

// Résumé lisible, montré au parent avant de confirmer l'importation.
export function resumerExport(obj) {
  const n = (nom) => (obj.stores[nom] || []).length;
  return { date: obj.date, version_app: obj.version_app, tentatives: n('tentatives'), seances: n('seances'), defis: n('defis'), badges: n('badges_obtenus') };
}
