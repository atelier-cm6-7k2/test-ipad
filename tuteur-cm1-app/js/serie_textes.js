// serie_textes.js : textes vus par le parent quand le budget du jour refuse une séance de la série (décision PM 56, mise à jour décision 61 :
// les textes citent la valeur réglée). Pure : aucune lecture de l'horloge.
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
  serie_accueil: 'Série du week-end',
  valider: 'Valider', je_passe: 'Je passe', suivant: 'Suivant', vrai: 'Vrai', faux: 'Faux', commencer: 'C’est parti', c_est_fait: 'C’est fait', continuer: 'Continuer',
  juste: 'Bien joué !', la_reponse_est: (r) => `La bonne réponse est : ${r}.`,
  mission_titre: 'Mission sur papier', mission_pied: 'Fais-la sur ta feuille, puis appuie sur « C’est fait ».',
  explication_adulte: 'Quand c’est fini, explique ce que tu as fait à un adulte.',
  chrono_titre: 'Top chrono', chrono_intro: '12 calculs à faire le plus vite possible. Tu peux t’arrêter quand tu veux.', chrono_pas_aujourdhui: 'Pas aujourd’hui',
  chrono_compteur: (i, n) => `Calcul ${i} sur ${n}`, chrono_reponse_vide: 'Écris un nombre.',
  chrono_fini: (t) => `Top chrono terminé en ${t}.`, chrono_record_premier: 'C’est ton premier temps. Il devient ton record.', chrono_record_nouveau: 'Nouveau record !',
  chrono_record_egal: 'Tu as refait ton record.', chrono_record_autre: (t) => `Ton record reste ${t}.`, chrono_non_compte: 'Bravo d’avoir essayé. Le record ne change pas.',
  duree_ecoulee: 'Le temps prévu pour cette séance est écoulé.', duree_continuer: 'Je continue encore un peu', duree_terminer: 'Je m’arrête',
  fin_serie: 'La série est terminée. Bravo !', fin_serie_plafond: 'C’est assez pour aujourd’hui. Bravo, à bientôt !', fin_pied: 'Tu peux fermer l’iPad.', retour_accueil: 'Retour à l’accueil',
  contenu_illisible: 'Le contenu des séries n’est pas lisible. Demande à un parent.', aucune_serie: 'Aucune série n’est prête pour le moment.',
  rien_a_jouer: 'Aucun exercice n’est prêt pour cette série. Demande à un parent.',
});

// Textes du PARENT (écran « Thèmes de la semaine », carte de la zone parent, alertes). PROVISOIRES, listés dans le rapport.
export const TEXTES_PARENT = Object.freeze({
  carte_titre: 'Série du week-end', themes_titre: 'Thèmes de la semaine',
  themes_intro: 'Choisissez ce que la série travaillera cette semaine. Rien n’est obligatoire : sans case cochée, la série fait tourner toutes les étiquettes ouvertes.',
  etiquettes_titre: 'Étiquettes', niveau_titre: 'Niveau', theme_titre: 'Thème de l’histoire', sans_theme: 'Sans thème',
  chrono_titre: 'Top chrono', chrono_actif: 'Inclure un top chrono', chrono_auto: 'Catégorie : au tour de rôle', chrono_visible: 'Montrer le chrono pendant le top chrono',
  mission_titre: 'Mission sur papier', mission_actif: 'Inclure une mission sur papier',
  reglages_titre: 'Réglages de la série',
  reglage: { duree_seance_min: 'Durée d’une séance', plafond_jour_min: 'Plafond du jour', seances_par_jour: 'Séances par jour', pause_min: 'Pause entre deux séances' },
  unite: { duree_seance_min: 'min', plafond_jour_min: 'min', seances_par_jour: '', pause_min: 'min' },
  stock: (n, bas) => (n === 0 && bas ? 'Plus aucun exercice neuf à ce niveau.' : `${n} exercice${n > 1 ? 's' : ''} neuf${n > 1 ? 's' : ''} à ce niveau${bas ? ' : stock bas' : ''}.`),
  aucun_exercice: 'Pas encore d’exercice pour cette étiquette.', coches_du: (d) => `Choix fait le ${d}.`,
  lancer: 'Lancer la série', lancer_refus: 'La série ne peut pas démarrer maintenant :', retour_zone: 'Retour à la zone parent', enregistre: 'Choix enregistrés.',
  alerte_stock_bas: (liste) => `Stock bas pour ${liste}. Des exercices déjà faits peuvent revenir.`,
  alerte_seance: (liste) => `À noter : stock limité pour ${liste} (exercices déjà vus ou d’un autre niveau repris).`,
  mission_aucune: 'Aucune mission disponible pour ce thème.',
  carte_aucune: 'Aucune série jouée pour l’instant.', carte_temps_actif: 'Le temps affiché est un temps actif : les pauses de plus de 30 secondes ne sont pas comptées. Il n’est jamais montré à l’enfant.',
  carte_ouvrir: 'Thèmes de la semaine et réglages', carte_lancer: 'Lancer la série',
  carte_erreur: 'Le contenu des séries n’est pas lisible : voir la page technique.',
});

export const NOMS_CATEGORIES = Object.freeze({ melange: 'Mélange des 4 opérations', addition: 'Additions', soustraction: 'Soustractions', multiplication: 'Multiplications', division: 'Divisions', doubles_moities: 'Doubles et moitiés', complements: 'Compléments', x10_x100: '×10, ×100, ÷10, ÷100' });
export const NOMS_DOMAINES = Object.freeze({ maths: 'Mathématiques', francais: 'Français', anglais: 'Anglais', logique: 'Logique', culture: 'Culture' });
export const NOMS_RAISONS_ALERTE = Object.freeze({ stock_bas: 'stock bas', deja_vus: 'exercices déjà vus repris', autre_niveau: 'exercices d’un autre niveau', manque: 'pas assez d’exercices' });

// Noms lisibles pour le parent : trois au plus (sans doublon), puis « et d'autres » (décision PM 78).
export function nomsCourts(noms, max = 3) {
  const u = [...new Set(noms)];
  if (u.length <= max) return u.length > 1 ? `${u.slice(0, -1).join(', ')} et ${u[u.length - 1]}` : (u[0] || '');
  return `${u.slice(0, max).join(', ')} et d’autres`;
}
