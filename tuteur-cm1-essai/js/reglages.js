// reglages.js : réglages de présentation de l'enfant, conservés dans le stockage de l'application (store « meta », clé « reglages »).
// L'interface de réglage définitive est en 4d (zone parent) ; en 4b elle se trouve dans l'atelier. Valeurs validées par le PM (4b-1b) :
// touche barre « ↓ » par défaut (ou « / »), touches 64 pt par défaut (56, 64 ou 72), activation au relâchement.
export const DEFAUT = Object.freeze({ touche_barre: '↓', taille_touche: 64, declenchement: 'relachement', police: 'normale' });
const CHOIX = { touche_barre: ['↓', '/'], taille_touche: [56, 64, 72], declenchement: ['relachement', 'toucher'], police: ['normale', 'grande', 'tres_grande'] };
export const CLE = 'reglages';
export const CHOIX_REGLAGES = CHOIX;
// Nettoie un objet lu du stockage : une valeur inconnue ou absente retombe sur le défaut (jamais d'erreur à l'ouverture).
export function nettoyer(brut) {
  const s = { ...DEFAUT }; if (!brut || typeof brut !== 'object') return s;
  for (const k of Object.keys(DEFAUT)) if (CHOIX[k].includes(brut[k])) s[k] = brut[k];
  return s;
}
export async function lireReglages(depot) { try { return nettoyer(await depot.lireMeta(CLE)); } catch (_) { return { ...DEFAUT }; } }
export async function ecrireReglages(depot, r) { const net = nettoyer(r); await depot.ecrireMeta(CLE, net); return net; }
