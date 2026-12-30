// textes.js : textes du pilote 1 (fournis par le concepteur) et choix de la variante d'un message (rotation dérivée des séances terminées, sans écriture).
import { typo } from './messages.js';

// Textes du pilote 1, fournis par le concepteur (messages_pilote1.json, version 3.2-pilote1). Ils remplacent tous les textes provisoires du développeur.
// Copie du fichier source (tests/donnees/messages_pilote1.json), contrôlée par tests/tests_noeud_4e1.mjs après normalisation des apostrophes (décision PM 11/12 : apostrophes courbes partout). Ne pas modifier ici : modifier le fichier source.
// Ces ids priment sur ceux de contenu/messages.json (gardien_indice, au_revoir y sont remplacés).
export const PILOTE1 = Object.freeze({
  defi_reprise_A: ["Ton défi du Gardien continue.", "On reprend ton défi du Gardien.", "La suite de ton défi du Gardien t’attend."],
  defi_reprise_B: ["La deuxième série du Gardien continue.", "On reprend la deuxième série du Gardien.", "La suite de la deuxième série t’attend."],
  defi_reprise_visite: ["La visite du Gardien continue.", "On reprend la visite du Gardien.", "La suite de la visite t’attend."],
  // gardien_indice : texte modifié à la demande du PM (11/12/2026) par rapport au fichier du concepteur : l'original disait « compte comme réussie avec aide », inexact au regard du moteur (seul « sans aide » compte pour le seuil du défi).
  gardien_indice: ["Avec un indice, cette question ne compte pas comme réussie sans aide.", "Avec un indice, cette question n’entre pas dans les réussites sans aide.", "Indice possible. Cette question n’est alors plus une réussite sans aide."],
  prerequis_sans_indice: ["Celle-ci est sans indice.", "Pour celle-ci, on répond sans indice.", "Cette question se fait sans indice."],
  fin_arretee: ["On s’arrête ici pour aujourd’hui. À bientôt !", "Tout est gardé. À la prochaine !", "C’est gardé pour la prochaine fois. À bientôt !"],
  fin_travaille_FRA: ["Tu as travaillé les fractions.", "Aujourd’hui, tu as pratiqué les fractions.", "Tu as réfléchi aux fractions aujourd’hui."],
  fin_travaille_ACC: ["Tu as travaillé l’accord sujet-verbe.", "Aujourd’hui, tu as pratiqué l’accord sujet-verbe.", "Tu as réfléchi à l’accord sujet-verbe aujourd’hui."],
  au_revoir: ["À bientôt !", "Merci pour cette séance. À bientôt !", "À la prochaine fois !"],
  rien_a_travailler: ["Rien de nouveau à travailler pour l’instant. À bientôt !", "Pas de nouveau travail pour l’instant. À bientôt !", "Il n’y a rien de nouveau pour le moment. À bientôt !"],
  limite_jour_une_seance: ["La séance du jour est terminée. À bientôt !", "C’est fait pour aujourd’hui. À la prochaine !", "Séance du jour terminée. À bientôt !"],
  defi_garde: ["Ton défi est gardé pour la prochaine séance.", "Le défi attend la suite. À bientôt !", "On reprendra ton défi plus tard. À bientôt !"],
  entretien_libre_debut: ["Petit tour de ce que tu connais déjà.", "On revoit quelques sujets déjà vus.", "Quelques questions sur ce que tu as déjà vu."],
  entretien_libre_fin: ["Petit tour terminé. À bientôt !", "C’est fini pour ce tour. À la prochaine !", "Tour terminé : merci d’avoir révisé !"],
});
// Bloc « ma_carte » du même fichier : titre et bouton, régions, modèle de ligne, libellés des 5 statuts.
export const MA_CARTE = Object.freeze({
  titre: "Ma carte", fermer: "Fermer", regions: Object.freeze({ FRA: "Fractions", ACC: "Accord sujet-verbe" }), niveau: "Niveau {n}",
  statuts: Object.freeze({ a_decouvrir: "À découvrir", en_construction: "En chantier", reussi_avec_aide: "Avec un coup de pouce", autonome: "En autonomie", consolide: "Solide" }),
});

// Rotation des variantes (décision PM 11/12) : aucune écriture en base. La variante est dérivée d'une donnée déjà enregistrée :
// nombre de séances terminées avant la séance en cours, modulo 3. Fixe pour toute la séance, change à la suivante.
let varianteCourante = 0;
export const definirVariante = (n) => { varianteCourante = Math.abs(Math.trunc(Number(n) || 0)) % 3; };
export const varianteCouranteDe = () => varianteCourante;
export const varianteDepuisSeances = (seances, idSeanceCourante = null) => (seances || []).filter((s) => s && s.fin && s.id !== idSeanceCourante).length % 3;
const sansPseudo = (t) => String(t).replace(/\s*\{pseudo\}/g, "").replace(/\s{2,}/g, ' ').trim();

// messages : contenu du fichier messages.json ({ messages: { id: { variantes: [...] } } }) ; rang : numéro de variante (défaut : variante de la séance en cours).
export function texteMessage(messages, id, rang = varianteCourante) {
  if (PILOTE1[id]) { const v = PILOTE1[id]; return typo(sansPseudo(v[rang % v.length])); }
  const m = messages && messages.messages && messages.messages[id]; if (!m || !m.variantes || !m.variantes.length) return '';
  const v = m.variantes[rang % m.variantes.length]; return typo(sansPseudo(typeof v === 'string' ? v : v.texte));
}
