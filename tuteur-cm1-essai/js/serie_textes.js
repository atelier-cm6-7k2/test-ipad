// serie_textes.js : textes vus par le parent quand le budget du jour refuse une séance de la série (décision PM 56, mise à jour décision 61 :
// les textes citent la valeur réglée). Pure : aucune lecture de l'horloge.
import { texteUsageIndices } from './serie_indices.mjs';
export const INTITULE_CARTE = 'Série du week-end';
const NOMBRES_MAJ = ['Zéro', 'Une', 'Deux', 'Trois', 'Quatre'];
const deux = (n) => String(n).padStart(2, '0');
export function formaterHeure(ms) { const d = new Date(ms); return `${d.getHours()} h ${deux(d.getMinutes())}`; }
// Durée de la pause avec sa préposition : « d’une heure », « de deux heures », « de 30 minutes ».
export function formaterDureePause(min) {
  if (min === 60) return 'd’une heure';
  if (min === 120) return 'de deux heures';
  return `de ${min} minutes`;
}
// `budget` : résultat de budgetDuJour ; `reglages` : réglages effectifs du parent. Renvoie le texte du refus, ou null si la séance est autorisée.
export function texteRefus(budget, reglages) {
  if (budget.autorise) return null;
  if (budget.raison === 'seances_faites') {
    const n = reglages.seances_par_jour;
    return n === 1 ? 'Une séance a déjà eu lieu aujourd’hui. La série reprendra demain.' : `${NOMBRES_MAJ[n] || n} séances ont déjà eu lieu aujourd’hui. La série reprendra demain.`;
  }
  if (budget.raison === 'plafond_minutes') return `Les ${reglages.plafond_jour_min} minutes d’écran prévues aujourd’hui sont faites. La série reprendra demain.`;
  if (budget.raison === 'pause') return `Une pause ${formaterDureePause(reglages.pause_min)} est prévue entre deux séances. Prochaine séance possible à ${formaterHeure(budget.reprise_ms)}.`;
  if (budget.raison === 'seance_en_cours') return 'Une séance est déjà en cours.';   // texte provisoire : à valider par le PM
  return 'La série n’est pas disponible pour le moment.';
}

// Textes affichés à l'ENFANT dans la série. PROVISOIRES : à valider par le PM (tableau « écran / texte » du rapport de livraison).
// Règle : jamais de rouge, jamais « faux » ni « raté », aucune note ; le temps n'apparaît qu'au top chrono, et seulement si le parent l'a permis ou à la fin du top chrono. Jamais de prénom.
export const TEXTES_ENFANT = Object.freeze({
  serie_accueil: 'Série du week-end', ecouter: 'Écouter',
  un_indice: 'Un indice', indice_attente: 'Cherche d’abord.', indice_essaie: 'Essaie avec cet indice.',
  valider: 'Valider', je_passe: 'Je passe', suivant: 'Suivant', vrai: 'Vrai', faux: 'Faux', commencer: 'C’est parti', c_est_fait: 'C’est fait', continuer: 'Continuer',
  juste: 'Bien joué !', la_reponse_est: (r) => `La bonne réponse est : ${r}.`,
  lecon_retenir: 'À retenir', lecon_exemple: 'Un exemple', lecon_compris: 'J’ai compris', lecon_revoir: 'Revoir la leçon', lecon_retour: 'Retour à l’exercice', lecon_question: (n) => `Question ${n} sur 2`,
  mots_titre: 'Les 3 mots du jour', mots_ecouter: 'Écouter', mots_parti: 'C’est parti',
  mission_titre: 'Mission sur papier', mission_pied: 'Fais-la sur ta feuille, puis appuie sur « C’est fait ».',
  explication_adulte: 'Quand c’est fini, explique ce que tu as fait à un adulte.',
  chrono_titre: 'Top chrono', chrono_intro: '12 calculs à faire le plus vite possible. Tu peux t’arrêter quand tu veux.', chrono_pas_aujourdhui: 'Pas aujourd’hui',
  chrono_compteur: (i, n) => `Calcul ${i} sur ${n}`, chrono_reponse_vide: 'Écris un nombre.',
  chrono_fini: (t) => `Top chrono terminé en ${t}.`, chrono_record_premier: 'C’est ton premier temps. Il devient ton record.', chrono_record_nouveau: 'Nouveau record !',
  chrono_record_egal: 'Tu as refait ton record.', chrono_record_autre: (t) => `Ton record reste ${t}.`, chrono_non_compte: 'Bravo d’avoir essayé. Le record ne change pas.',
  duree_ecoulee: 'Le temps prévu pour cette séance est écoulé.', duree_continuer: 'Je continue encore un peu', duree_terminer: 'Je m’arrête',
  decouverte_titre: 'Moment découverte', decouverte_intro: 'Cinq questions pour découvrir le monde. Il n’y a rien à rater.', decouverte_question: (k, n) => `Question ${k} sur ${n}`, savais_tu: 'Le savais-tu ?',
  fin_serie: 'La série est terminée. Bravo !', fin_serie_plafond: 'C’est assez pour aujourd’hui. Bravo, à bientôt !', fin_pied: 'Tu peux fermer l’iPad.', retour_accueil: 'Retour à l’accueil',
  contenu_illisible: 'Le contenu des séries n’est pas lisible. Demande à un parent.', aucune_serie: 'Aucune série n’est prête pour le moment.',
  rien_a_jouer: 'Aucun exercice n’est prêt pour cette série. Demande à un parent.',
});

// Textes du PARENT (écran « Thèmes de la semaine », carte de la zone parent, alertes). PROVISOIRES, listés dans le rapport.
export const TEXTES_PARENT = Object.freeze({
  niveau_aide: 'Niveau 1 : pour commencer, calculs de tête. Niveau 2 : avec des retenues. Niveau 3 : difficile.', chrono_niveau_titre: 'Niveau du top chrono', chrono_niveau_comme: 'Comme les exercices',
  niveau_meme: 'Même niveau partout', niveau_par_matiere: 'Un niveau par matière', niveau_par_matiere_aide: 'La lecture suit le niveau du français. Le top chrono garde son propre niveau.', chrono_niveau_comme_maths: 'Comme les mathématiques',
  decouverte_titre: 'Moment découverte', decouverte_actif: 'Moment découverte à la fin de la séance', decouverte_aide: 'À la fin d’une séance longue, après les 24 exercices, l’enfant répond à 5 questions de culture générale (la nature, l’histoire, la Terre, les sciences, les mots), puis lit « Le savais-tu ? ». Une seule chance, pas d’indice. Rien n’entre dans le bilan de niveau. Le moment n’a pas lieu dans une séance courte, ni s’il reste moins de 3 minutes.',
  clavier_titre: 'Clavier de l’application', clavier_actif: 'Clavier de l’application', clavier_aide: 'Allumé : pour écrire un mot, l’enfant utilise un clavier de lettres dessiné par l’application, sans micro ni suggestion, et le clavier de l’iPad ne s’ouvre pas. Éteint : clavier de l’iPad, comme avant. Les champs du parent ne changent pas.',
  lecons_titre: 'Mini-leçons', lecons_actif: 'Mini-leçons', lecons_aide: 'Au début d’une séance longue, une leçon d’une minute (la règle, un exemple, deux questions faciles) peut précéder les exercices du même sujet. Une seule par séance, seulement pour un sujet marqué « vu en classe ». Elle revient si elle est souvent ratée. Les deux questions ne comptent pas dans le bilan.',
  erreurs_titre: 'Erreurs refaites', erreurs_actif: 'Faire revenir les erreurs', erreurs_aide: 'Un exercice raté ou passé peut revenir 5 jours plus tard au plus tôt, à la place d’un exercice de la même matière (4 par séance longue, 2 par séance courte, jamais le premier ni le dernier). L’enfant n’en est pas informé. Réussi, il ne revient plus ; raté 3 fois, il s’arrête et apparaît dans « À travailler ensemble ». Passé une deuxième fois, il s’arrête aussi.',
  carte_titre: 'Série du week-end', themes_titre: 'Thèmes de la semaine',
  themes_intro: 'Choisissez ce que la série travaillera cette semaine. Rien n’est obligatoire : sans case cochée, la série fait tourner tous les thèmes ouverts.',
  etiquettes_titre: 'Thèmes', niveau_titre: 'Niveau', theme_titre: 'Thème de l’histoire', sans_theme: 'Sans thème',
  chrono_titre: 'Top chrono', chrono_actif: 'Inclure un top chrono', chrono_auto: 'Catégorie : au tour de rôle', chrono_visible: 'Montrer le chrono pendant le top chrono',
  mission_titre: 'Mission sur papier', mission_actif: 'Inclure une mission sur papier',
  reglages_titre: 'Réglages de la série',
  reglage: { duree_seance_min: 'Durée d’une séance', plafond_jour_min: 'Plafond du jour', seances_par_jour: 'Séances par jour', pause_min: 'Pause entre deux séances' },
  unite: { duree_seance_min: 'min', plafond_jour_min: 'min', seances_par_jour: '', pause_min: 'min' },
  stock: (n, bas) => (n === 0 && bas ? 'Plus aucun exercice neuf à ce niveau.' : `${n} exercice${n > 1 ? 's' : ''} neuf${n > 1 ? 's' : ''} à ce niveau${bas ? ' : bientôt plus d’exercices neufs' : ''}.`),
  aucun_exercice: 'Pas encore d’exercice pour ce thème.', coches_du: (d) => `Choix fait le ${d}.`,
  lancer: 'Lancer la série', lancer_refus: 'La série ne peut pas démarrer maintenant :', retour_zone: 'Retour à la zone parent', enregistre: 'Choix enregistrés.',
  alerte_stock_bas: (liste) => `Bientôt plus d’exercices neufs en ${liste}. Des exercices déjà faits peuvent revenir.`,
  alerte_seance: (liste) => `À noter : peu d’exercices neufs pour ${liste} (exercices déjà vus ou d’un autre niveau repris).`,
  mission_aucune: 'Aucune mission disponible pour ce thème.',
  anglais_titre: 'Anglais (initiation)', anglais_actif: 'Inclure l’anglais (initiation)',
  anglais_aide: 'Éteint : aucun exercice d’anglais. Allumé : 3 exercices d’anglais dans une séance longue, 2 dans une séance courte. Le son est un réglage à part (« Voix anglaise » ci-dessous).',
  anglais_aucun: 'Aucun exercice d’anglais disponible pour le moment.',
  voix_titre: 'Voix anglaise', voix_actif: 'Écouter les mots anglais', voix_tester: 'Tester la voix', voix_nom: (n) => `Voix utilisée : ${n}.`,
  voix_aide: 'Éteint : aucun son. Allumé : un bouton « Écouter » apparaît sur les exercices d’anglais qui ont un mot à dire. Le son ne démarre jamais tout seul. L’exercice reste jouable sans le son.',
  voix_aucune: 'Aucune voix anglaise trouvée sur cet iPad. Sur l’iPad : Réglages, Accessibilité, Contenu énoncé, Voix, Anglais ; choisir une voix et la télécharger. Puis revenir ici.',
  voix_essai: 'Hello. This is a test.', voix_charge: 'Recherche des voix…',
  carte_aucune: 'Aucune série jouée pour l’instant.', carte_temps_actif: 'Le temps affiché est un temps actif : les pauses de plus de 30 secondes ne sont pas comptées. Il n’est jamais montré à l’enfant.',
  carte_ouvrir: 'Thèmes de la semaine et réglages', carte_lancer: 'Lancer la série',
  carte_erreur: 'Le contenu des séries n’est pas lisible : voir la page technique.',
});

export const NOMS_CATEGORIES = Object.freeze({ melange: 'Mélange des 4 opérations', addition: 'Additions', soustraction: 'Soustractions', multiplication: 'Multiplications', division: 'Divisions', doubles_moities: 'Doubles et moitiés', complements: 'Compléments', x10_x100: '×10, ×100, ÷10, ÷100' });
export const NOMS_DOMAINES = Object.freeze({ maths: 'Mathématiques', francais: 'Français', anglais: 'Anglais', logique: 'Logique', culture: 'Culture' });
export const NOMS_RAISONS_ALERTE = Object.freeze({ stock_bas: 'peu d’exercices neufs', deja_vus: 'exercices déjà vus repris', autre_niveau: 'exercices d’un autre niveau', manque: 'pas assez d’exercices' });

export const NOMS_COURTS_MATIERES = Object.freeze({ maths: 'maths', francais: 'français', anglais: 'anglais', logique: 'logique' });
// Noms lisibles pour le parent : trois au plus (sans doublon), puis « et d'autres » (décision PM 78).
export function nomsCourts(noms, max = 3) {
  const u = [...new Set(noms)];
  if (u.length <= max) return u.length > 1 ? `${u.slice(0, -1).join(', ')} et ${u[u.length - 1]}` : (u[0] || '');
  return `${u.slice(0, max).join(', ')} et d’autres`;
}

// serie-2e (décisions PM 227 à 234) : « Vu en classe » (zone parent seulement ; l'enfant ne voit jamais ces textes).
export const TEXTES_NOTIONS = Object.freeze({
  bouton: 'Vu en classe',
  titre: 'Vu en classe',
  intro: 'Votre enfant ne verra que les leçons déjà vues en classe.',
  restants: (n) => `Exercices encore proposés : ${n}.`,
  restants_peu: 'Plus on ferme de leçons, plus vite les exercices se répètent.',
  vu: 'Vu', pas_vu: 'Pas encore vu', date: 'À partir du…',
  date_label: (libelle) => `Date d’ouverture : ${libelle}`,
  date_ok: 'Valider la date',
  date_invalide: 'Choisissez une date.',
  nombre: (n) => `${n} exercice${n > 1 ? 's' : ''}`,
  fermerait: (n) => `Fermer cette leçon en ferme ${n}.`,
  ferme_jusqua: (d) => `Fermée jusqu’au ${d} (ouverte ce jour-là).`,
  ouvert_depuis: (d, libelle) => `Ouvert depuis le ${d} : ${libelle}. Pas encore vu ? Changez la date.`,
  retour: 'Retour à la zone parent',
  theme_ferme: 'Pas encore vu en classe',
  coches_sans_effet: 'Les thèmes cochés ne sont pas encore vus en classe : aucun exercice ne peut être proposé. Décochez-les ou changez « Vu en classe ».',
  enregistre: 'Enregistré.',
});

// serie-2e (décisions PM 235 à 253) : trois indices. Textes de la zone parent ; l'enfant ne voit que « Un indice » et « Cherche d’abord. ».
export const TEXTES_INDICES = Object.freeze({
  titre: 'Indices disponibles après', tout: 'Tout de suite', t60: '1 minute', t120: '2 minutes', jamais: 'Jamais',
  aide: (n) => `Pour ${n} exercices (problèmes de niveaux 2 et 3, quelques déductions), l’enfant peut ouvrir jusqu’à trois indices avant de répondre, un par un. Le premier arrive après ce délai, le suivant 30 secondes après le précédent (« Tout de suite » supprime aussi ces 30 secondes). Les indices expliquent la méthode, jamais le calcul. « Jamais » : aucun indice.`,
  usage: texteUsageIndices,
  beaucoup: 'Beaucoup d’indices : exercices trop difficiles ? Essayez le niveau en dessous, ou un délai plus long.',
});
