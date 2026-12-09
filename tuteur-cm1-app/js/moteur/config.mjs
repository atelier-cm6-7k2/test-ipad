// config.mjs : FICHIER DE CONFIGURATION UNIQUE du moteur.
// Toute valeur de règle (tailles, seuils, délais, durées) est ici et nulle part ailleurs.
// Les noms sont en français ; les durées de délai sont en jours calendaires, les durées de séance en minutes.
// Le moteur ne lit jamais de constante en dur : il reçoit l'objet de config en paramètre.

export const CONFIG_DEFAUT = {
  // --- Séries et visites ---
  taille_serie: 10,                       // séries A et B (Gardien)
  taille_visite: 3,                       // R1, C1, C2, entretien
  repartition_serie: { d2: 3, d3: 4, d4: 3 }, // difficultés d'une série A ou B
  qcm_max_par_serie: 3,                   // plafond de QCM par série
  // --- Seuils de réussite ---
  seuil_serie: 8,                         // sans aide sur 10 (A, B)
  seuil_visite: 2,                        // sans aide sur 3 (R1, C1, C2, entretien)
  fenetre_apprentissage: 10,              // exercices comptabilisés regardés pour passer EC vers RA
  seuil_fenetre: 8,                       // sans aide sur la fenêtre pour passer EC vers RA
  // --- Délais (jours calendaires, date locale Europe/Paris) ---
  delai_r1: 1,                            // R1 prête = L + 1
  delai_a: 7,                             // A prête = L + 7
  delai_b: 7,                             // B prête = A_fin + 7
  delai_c1: 21,                           // C1 prête = AU_date + 21
  delai_c2: 45,                           // C2 prête = AU_date + 45
  delai_entretien: 90,                    // entretien prêt = AU_date + 90
  delai_apres_visite: 1,                  // une visite suivante n'a jamais lieu avant J+1
  delai_rejeu: 7,                         // rejeu d'une série ratée = date de l'échec + 7
  echecs_avant_ec: 2,                     // échecs consécutifs du même défi avant retour en EC
  seuil_retard_jours: 14,                 // au-delà, défi proposé en premier
  limite_interruption_jours: 7,           // reprise possible jusqu'à début + 7
  seuil_refus: 3,                         // refus consécutifs avant alerte parent
  // --- Erreurs ---
  erreur_repetee_seuil: 2,                // même erreur_type 2 fois sur A+B : série B ratée
  erreur_retenue_seuil: 2,                // erreur « retenue » à la 2e occurrence
  seuil_rapide_ms: 2000,                  // réponse fausse plus rapide : tentative « rapide »
  // --- Séance ---
  temps_seance_min: 20,
  cloture_min: 18,
  limite_defi_min: 10,                    // un défi n'est pas proposé si le temps actif écoulé atteint cette valeur
  inactivite_s: 30,
  part_theme: 0.5,                        // part du temps actif (jusqu'à la clôture) donnée au bloc thème
  entretien_libre_taille: 6,              // exercices de l'entretien libre (Q78 b)
  entretien_libre_d2: 2,                  // dont d2 ; le reste en d3
  entretien_libre_seuil_min: 2,           // Q83 : séance servie de moins de 2 min actives : complétée par l'entretien libre
  entretien_libre_min: 3,                 // en dessous, pas d'entretien (écran E12)
  exercices_fragile: 3,                   // exercices du bloc « point fragile »
  max_revisions: 2,                       // compétences au plus dans le bloc révisions
  difficulte_max: 4,
  difficulte_min: 2,
  memoire_exercices: 30,                  // exercices d'entraînement récemment servis, exclus du choix
  // --- Difficulté adaptative (lue par le moteur depuis 3c) ---
  fenetre_difficulte: 10,
  action_difficulte_haut: 10,
  action_difficulte_bas: 6,
  difficulte_depart: 2,
  nb_decouverte: 5,                       // 5 premiers exercices répondus d'un niveau = découverte
  // --- Contenu ---
  validables_min: 30,                     // en dessous : défis A et B bloqués (alerte parent)
  validables_cible: 40,
  variantes_min: 3,                       // variantes de prérequis attendues
  series_exclues: 2,                      // une nouvelle série ne reprend rien des 2 dernières
  memoire_visites: 6,                     // exercices de visites récemment vus, exclus
  // --- Interrupteurs ---
  servir_lots_test: false,                // true : les exercices des lots synthétiques (origine « test ») sont servis
  melanger_qcm: true,                     // ordre des choix de QCM tiré à chaque affichage
  fuseau: 'Europe/Paris'
};

function typeDe(v) { return Array.isArray(v) ? 'tableau' : v === null ? 'null' : typeof v; }

// Fusionne des surcharges dans la config par défaut. Refuse toute clé inconnue ou de mauvais type
// (une faute de frappe dans la config ne doit jamais passer inaperçue). Renvoie un objet gelé.
export function chargerConfig(surcharges = {}) {
  const sortie = JSON.parse(JSON.stringify(CONFIG_DEFAUT));
  for (const [k, v] of Object.entries(surcharges)) {
    if (!(k in CONFIG_DEFAUT)) throw new Error(`config : clé inconnue « ${k} »`);
    if (typeDe(v) !== typeDe(CONFIG_DEFAUT[k])) throw new Error(`config : « ${k} » doit être de type ${typeDe(CONFIG_DEFAUT[k])}, reçu ${typeDe(v)}`);
    if (typeof v === 'object' && v !== null) {
      for (const [kk, vv] of Object.entries(v)) {
        if (!(kk in CONFIG_DEFAUT[k])) throw new Error(`config : clé inconnue « ${k}.${kk} »`);
        if (typeof vv !== 'number') throw new Error(`config : « ${k}.${kk} » doit être un nombre`);
      }
      sortie[k] = { ...CONFIG_DEFAUT[k], ...v };
    } else {
      if (typeof v === 'number' && (!Number.isFinite(v) || v < 0)) throw new Error(`config : « ${k} » doit être un nombre positif ou nul`);
      sortie[k] = v;
    }
  }
  const r = sortie.repartition_serie;
  if (r.d2 + r.d3 + r.d4 !== sortie.taille_serie) throw new Error('config : repartition_serie doit totaliser taille_serie');
  return gel(sortie);
}
function gel(o) { for (const v of Object.values(o)) if (v && typeof v === 'object') gel(v); return Object.freeze(o); }
