// textes.js : choix du texte d'un message (variante) et textes provisoires de l'étape 4c (décisions PM Q-C10, Q-C13).
// Étape 5 : choix de la variante par compteur et textes définitifs. Ici : première variante, sans le pseudo.
import { typo } from './messages.js';

export const TEXTES_PROVISOIRES = Object.freeze({
  entretien_libre_fin: 'Merci pour cet entretien. À bientôt !',
  entretien_libre_debut: 'Quelques questions pour garder tout bien en tête.',   // provisoire (4c-3), définitif à l'étape 5
  defi_interrompu: 'Ton défi est gardé pour la prochaine fois.',   // provisoire (4c-3), définitif à l'étape 5
  rien_a_travailler: 'Rien de nouveau à travailler pour l’instant. À bientôt !',   // provisoire (E12 enfant), définitif à l'étape 5
  limite_jour_interrompue: 'C’est noté pour aujourd’hui. À demain !',   // 4c-5 : séance arrêtée par l'enfant en cours de route (PM, test iPad 4c-4) : jamais « Mission faite »
  defi_rappel_A: 'Ton défi du Gardien continue.',   // 4c-5 : rappel sans question (le défi est déjà accepté)
  defi_rappel_B: 'La deuxième série du Gardien continue.',
  defi_rappel_C: 'La visite du Gardien continue.',
  prerequis_sans_indice: 'Celle-ci est sans indice.',   // 4c-5 : dit à l'enfant qu'il n'y a pas de bouton Indice sur cette question
  limite_jour_une_seance: 'Mission du jour faite ! Le bonus est facultatif. À demain !',   // décision PM Q2 : après une seule séance (bonus non fait)
});
const sansPseudo = (t) => String(t).replace(/\s*\{pseudo\}/g, "").replace(/\s{2,}/g, ' ').trim();

// messages : contenu du fichier messages.json ({ messages: { id: { variantes: [...] } } }) ; rang : numéro de variante (0 par défaut).
export function texteMessage(messages, id, rang = 0) {
  if (TEXTES_PROVISOIRES[id] && !(messages && messages.messages && messages.messages[id])) return TEXTES_PROVISOIRES[id];
  const m = messages && messages.messages && messages.messages[id]; if (!m || !m.variantes || !m.variantes.length) return '';
  const v = m.variantes[rang % m.variantes.length]; return typo(sansPseudo(typeof v === 'string' ? v : v.texte));
}
