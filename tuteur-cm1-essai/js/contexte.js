// contexte.js : fabrique le contexte du moteur à partir du contenu embarqué et contrôlé (lots, référentiel, prérequis).
// Les lots chargés par chargeur_lots.js ont passé le contrôle d'empreinte : ils sont marqués d'origine « reel » (seule origine servie par défaut).
import { creerContexte } from './moteur/index.mjs';

export function creerContexteMoteur({ lots, donnees, config = {} }) {
  const liste = Object.keys(lots).sort().map((niveau) => ({ lot: lots[niveau], origine: 'reel' }));
  return creerContexte({ ref: donnees.referentiel, lots: liste, prerequis: [{ lot: donnees.prerequis, origine: 'reel' }], config });
}
