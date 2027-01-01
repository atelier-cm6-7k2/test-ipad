// regles_serie.mjs : règles de validation du contenu « série » (format tuteur-cm1-serie, schéma 1). Module PUR : aucune lecture de fichier, aucun module Node.
// Le même fichier sert à l'outil de validation (valider_serie.mjs) et à l'application (copie identique octet par octet, chargement sur l'iPad).
// Spécification : DEPOT_developpeur_format_serie_2026-12-21.md ; générateurs : DEPOT_expert_regles_top_chrono_2026-12-21.md (adaptation : DEPOT_developpeur_validateur_serie_2026-12-21.md).
// Le validateur ne vérifie PAS la justesse pédagogique, l'unicité d'une règle de suite, la qualité des distracteurs ni le respect du programme.
import {
  CATEGORIES, NB_OPERATIONS, PAR_TIERS, MIN_PAR_TIERS_ERREUR, MIN_PAR_TIERS_ALERTE, REPONSE_MAX, REPONSE_MIN,
  enumererGenerateur, tirerSerie, ErreurGenerateur, aTroisReponsesIdentiquesDeSuite,
} from './serie_generateur.mjs';

export const FORMATS = { manifeste: 'tuteur-cm1-manifeste-series', etiquettes: 'tuteur-cm1-etiquettes', themes: 'tuteur-cm1-themes', generateurs: 'tuteur-cm1-generateurs', ensemble: 'tuteur-cm1-serie', configuration: 'tuteur-cm1-configuration-series', notions: 'tuteur-cm1-notions', indices: 'tuteur-cm1-indices', mots: 'tuteur-cm1-mots', lecons: 'tuteur-cm1-lecons' };
export const ROLES = ['etiquettes', 'themes', 'generateurs', 'ensemble', 'configuration', 'notions', 'indices', 'mots_anglais', 'lecons'];
export const DOMAINES = ['maths', 'francais', 'anglais', 'logique', 'culture'];
export const STATUTS_ETIQUETTE = ['ouvert', 'plus_tard', 'exclu', 'papier'];
export const TYPES_EXERCICE = ['saisie_nombre', 'saisie_texte', 'qcm', 'vrai_faux', 'top_chrono', 'mission_papier'];
export const TYPES_CORRIGES = ['saisie_nombre', 'saisie_texte', 'qcm', 'vrai_faux'];
export const VARIANTES_QCM = ['intrus', 'analogie', 'suite', 'heure_fin', 'lecture'];
export const FORMES = ['cercle', 'carre', 'triangle', 'losange', 'etoile'];
export const REMPLISSAGES = ['plein', 'vide', 'raye'];
export const TAILLES = ['p', 'm', 'g'];
export const COULEURS = ['c1', 'c2', 'c3', 'c4', 'c5'];   // identifiants provisoires de la palette (5 couleurs) : à aligner sur la feuille de style du pilote 2
export const ROTATIONS = [0, 90, 180, 270];
export const CHAMPS_INTERDITS = ['aides', 'exemple_travaille', 'jumeau_id', 'audio', 'competence_id', 'codes_erreur'];
const LIMITES = { consigne_mots_alerte: 40, consigne_mots_erreur: 60, consigne_car_erreur: 400, indice_car: 120, texte_reponse_car: 30, reponses_texte_max: 8, choix_car: 60, unite_car: 10, affirmation_car: 200, sous_domaine_car: 40, theme_phrase_mots: 20, vf_part_max: 0.15 };
const TYPES_LECTURE = ['qcm', 'vrai_faux', 'saisie_texte'];   // serie-2a : types permis pour une question de lecture
const COMMUNS = ['id', 'type', 'etiquette', 'sous_domaine', 'niveau', 'consigne', 'indice', 'lang', 'dire_en', 'texte_id', 'ordre', 'theme_id', 'origine', 'statut_contenu', 'figure', 'verif', 'le_savais_tu'];
const PROPRES = {
  saisie_nombre: ['reponses_acceptees', 'chiffres_max', 'unite'],
  saisie_texte: ['reponses_acceptees', 'tolerances'],
  qcm: ['choix', 'melanger', 'variante', 'regle_intrus'],
  vrai_faux: ['affirmation', 'reponse_attendue'],
  top_chrono: ['generateur_id', 'nombre'],
  mission_papier: ['explication_adulte', 'duree_indicative_min'],
};
const TOLERANCES = ['casse', 'espaces', 'accents', 'decimal'];

// Copie de la normalisation du moteur (js/moteur/normaliser.mjs, lignes 4-8) : casse, espaces, accents, décimal.
export function normaliser(s, tol) {
  let r = String(s);
  if (tol.accents) r = r.normalize('NFD').replace(/[̀-ͯ]/g, ''); else r = r.normalize('NFC');
  if (tol.casse) r = r.toLowerCase();
  if (tol.espaces) r = r.replace(/\s+/g, ' ').trim().replace(/\s*\/\s*/g, '/');
  if (tol.decimal) r = r.replace(/,/g, '.');
  return r;
}
const mots = (s) => (String(s).trim() === '' ? 0 : String(s).trim().split(/\s+/).length);
const estTexte = (v) => typeof v === 'string' && v.trim().length > 0;
const estObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const entier = (v) => Number.isInteger(v);
const codeEtiquetteSansTiret = (c) => String(c).replace('-', '');

// ---------------------------------------------------------------------------------------------------------------------------------

// ---- Contrôles de calcul (champ « verif ») : évaluateur sûr d'expressions entières (+ − × ÷ et parenthèses), sans eval ----
export function evaluerCalcul(texte) {
  if (/\d\s+\d/.test(String(texte))) throw new Error('espace au milieu d\'un nombre');
  const s = String(texte).replace(/\s+/g, ''); let i = 0;
  const jeton = () => s[i];
  const echec = (m) => { throw new Error(m); };
  function facteur() {
    if (jeton() === '(') { i++; const v = somme(); if (jeton() !== ')') echec('parenthèse fermante attendue'); i++; return v; }
    const m = /^\d+/.exec(s.slice(i)); if (!m) echec(`nombre attendu à la position ${i + 1}`); i += m[0].length; return Number(m[0]);
  }
  function produit() {
    let v = facteur();
    while (['×', 'x', '*', '÷', '/'].includes(jeton())) {
      const op = s[i++]; const w = facteur();
      if (op === '÷' || op === '/') { if (w === 0) echec('division par zéro'); if (v % w !== 0) echec(`division non exacte (${v} ÷ ${w})`); v /= w; } else v *= w;
    }
    return v;
  }
  function somme() {
    let v = produit();
    while (['+', '−', '-'].includes(jeton())) { const op = s[i++]; const w = produit(); v = op === '+' ? v + w : v - w; }
    return v;
  }
  if (!s) echec('expression vide');
  const r = somme(); if (i < s.length) echec(`caractère inattendu « ${s[i]} »`);
  if (!Number.isSafeInteger(r)) echec('résultat hors limites');
  return r;
}
const RE_HEURE = /^(\d{1,2}) h (\d{2})$/;
export function lireHeure(t) { const m = RE_HEURE.exec(String(t)); if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null; return Number(m[1]) * 60 + Number(m[2]); }
export const ecrireHeure = (min) => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
const MOTS_VIDES_FUITE = new Set(['nous', 'vous', 'elle', 'elles', 'avec', 'dans', 'pour', 'quel', 'quelle']);
export const jetonsFuite = (t) => new Set((String(t).normalize('NFC').toLowerCase().match(/\d+|[a-zà-ÿ]{4,}/g) || []).filter((x) => !MOTS_VIDES_FUITE.has(x)));
const REGLE_INTRUS_CAR = 200;


// ---- Configuration de la série : COPIE de validerConfiguration (js/serie_reglages.js de l'application) ; un test de l'application et un test de l'outil contrôlent les mêmes cas ----
const valeurPermise = (v, b) => Number.isInteger(v) && v >= b.min && v <= b.max && (v - b.min) % b.pas === 0;
export function validerConfiguration(c) {
  const e = [];
  if (c === null || typeof c !== 'object' || Array.isArray(c)) return ['configuration : objet attendu.'];
  for (const k of ['duree_seance_min', 'plafond_jour_min', 'seances_par_jour', 'pause_min']) {
    const b = c.bornes && c.bornes[k];
    if (b === null || typeof b !== 'object' || !Number.isInteger(b.min) || !Number.isInteger(b.max) || !Number.isInteger(b.pas) || b.min > b.max || b.pas < 1 || b.min < 0) { e.push(`bornes.${k} : { min, max, pas } entiers attendus (min ≤ max, pas ≥ 1).`); continue; }
    if (!c.defaut || !valeurPermise(c.defaut[k], b)) e.push(`defaut.${k} : valeur permise par les bornes attendue.`);
  }
  if (c.stock_bas_seuil !== undefined && !(Number.isInteger(c.stock_bas_seuil) && c.stock_bas_seuil >= 1)) e.push('stock_bas_seuil : entier ≥ 1 attendu (nombre d\'exercices neufs en dessous duquel le parent voit « stock bas »).');
  if (!c.temps || !Number.isInteger(c.temps.inactivite_s) || c.temps.inactivite_s < 1) e.push('temps.inactivite_s : entier ≥ 1 attendu (secondes).');
  const co = c.composition;
  if (co === null || typeof co !== 'object' || !Number.isInteger(co.domaines_max) || co.domaines_max < 1 || !co.exercices_par_domaine || !Number.isInteger(co.exercices_par_domaine.min) || !Number.isInteger(co.exercices_par_domaine.max) || co.exercices_par_domaine.min < 1 || co.exercices_par_domaine.min > co.exercices_par_domaine.max
    || co.top_chrono_nombre !== 12 || !Number.isInteger(co.emplacements_top_chrono) || !Number.isInteger(co.emplacements_mission_papier)) e.push('composition : domaines_max, exercices_par_domaine {min ≤ max}, top_chrono_nombre = 12, emplacements_top_chrono et emplacements_mission_papier attendus.');
  return e;
}

// source : { fichiers: Map(nom → { texte, sha256 }) }, manifeste_series.json compris (son sha256 n'est pas utilisé). Les empreintes sont calculées par l'appelant (Node ou navigateur).
export function validerContenu(source, { tirages = 500 } = {}) {
  const erreurs = []; const avertissements = [];
  const err = (code, fichier, message, id) => erreurs.push({ code, fichier, id: id || null, message });
  const avert = (code, fichier, message, id) => avertissements.push({ code, fichier, id: id || null, message });
  const stats = { ensembles: 0, exercices: 0, par_type: {}, par_etiquette_niveau: {}, generateurs: [], themes: 0, etiquettes: 0 };
  const rendre = () => ({ ok: erreurs.length === 0, erreurs, avertissements, stats });

  // ---- Manifeste ----
  const fManifeste = 'manifeste_series.json';
  const F = source.fichiers;
  if (!F.has(fManifeste)) { err('manifeste_invalide', fManifeste, 'manifeste absent.'); return rendre(); }
  let man; try { man = JSON.parse(F.get(fManifeste).texte); } catch (e) { err('manifeste_invalide', fManifeste, 'JSON illisible : ' + e.message); return rendre(); }
  if (!estObjet(man) || man.format !== FORMATS.manifeste || man.version !== 1 || !entier(man.version_contenu_series) || !Array.isArray(man.fichiers) || man.fichiers.length === 0) { err('manifeste_invalide', fManifeste, `format « ${FORMATS.manifeste} », version 1, version_contenu_series entière et liste de fichiers non vide attendus.`); return rendre(); }
  if (man.composition !== undefined) {
    const c = man.composition;
    const okC = estObjet(c) && entier(c.minutes_actives) && c.minutes_actives > 0 && entier(c.domaines_max) && c.domaines_max > 0 && estObjet(c.exercices_par_domaine) && entier(c.exercices_par_domaine.min) && entier(c.exercices_par_domaine.max) && c.exercices_par_domaine.min <= c.exercices_par_domaine.max && entier(c.top_chrono_emplacements) && entier(c.mission_papier_emplacements);
    if (!okC) err('manifeste_invalide', fManifeste, 'composition : minutes_actives, domaines_max, exercices_par_domaine {min,max}, top_chrono_emplacements, mission_papier_emplacements (entiers) attendus.');
  }
  const presents = [...F.keys()].filter((f) => f !== fManifeste).sort();
  const listes = new Set();
  const lus = {};            // fichier → objet JSON
  const parRole = { etiquettes: [], themes: [], generateurs: [], ensemble: [], configuration: [], notions: [], indices: [], mots_anglais: [], lecons: [] };
  for (const e of man.fichiers) {
    if (!estObjet(e) || !estTexte(e.fichier) || !ROLES.includes(e.role) || !/^[0-9a-f]{64}$/.test(e.sha256 || '')) { err('manifeste_invalide', fManifeste, `entrée de fichier invalide : ${JSON.stringify(e)}.`); continue; }
    if (listes.has(e.fichier)) { err('manifeste_invalide', fManifeste, `fichier listé deux fois : ${e.fichier}.`); continue; }
    listes.add(e.fichier); parRole[e.role].push(e);
    if (!presents.includes(e.fichier)) { err('fichier_absent', e.fichier, 'fichier listé dans le manifeste mais absent du dossier.'); continue; }
    const lu = F.get(e.fichier);
    if (lu.sha256 !== e.sha256) { err('empreinte_differente', e.fichier, 'empreinte SHA-256 différente de celle du manifeste.'); continue; }
    try { lus[e.fichier] = JSON.parse(lu.texte); } catch (x) { err('fichier_illisible', e.fichier, 'JSON illisible : ' + x.message); }
  }
  for (const f of presents) if (!listes.has(f)) err('fichier_non_liste', f, 'fichier présent dans le dossier mais absent du manifeste.');
  for (const r of ['etiquettes', 'themes', 'generateurs']) if (parRole[r].length !== 1) err('manifeste_invalide', fManifeste, `un seul fichier de rôle « ${r} » est attendu (trouvé : ${parRole[r].length}).`);
  for (const r of ['notions', 'indices', 'mots_anglais', 'lecons']) if (parRole[r].length > 1) err('manifeste_invalide', fManifeste, `au plus un fichier de rôle « ${r} » est attendu (trouvé : ${parRole[r].length}).`);
  if (parRole.configuration.length > 1) err('manifeste_invalide', fManifeste, `au plus un fichier de rôle « configuration » est attendu (trouvé : ${parRole.configuration.length}).`);
  const idsEnsembles = new Set();
  for (const e of parRole.ensemble) { if (!estTexte(e.id_ensemble) || !entier(e.version_ensemble) || !entier(e.exercices)) err('manifeste_invalide', e.fichier, 'entrée d\'ensemble : id_ensemble, version_ensemble et exercices attendus.'); else if (idsEnsembles.has(e.id_ensemble)) err('manifeste_invalide', e.fichier, `id_ensemble en double : ${e.id_ensemble}.`); else idsEnsembles.add(e.id_ensemble); }

  const enTete = (fichier, attendu, format) => {
    const d = lus[fichier]; if (d === undefined) return null;
    const t = d && d.en_tete;
    if (!estObjet(t) || t.format !== format || t.schema_version !== 1) { err('en_tete_invalide', fichier, `en-tête : format « ${format} » et schema_version 1 attendus.`); return null; }
    return d;
  };

  // ---- Texte : contrôles de caractères communs ----
  const REGEX_EMOJI = /\p{Extended_Pictographic}/u, REGEX_CTRL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
  const REGEX_EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/, REGEX_URL = /(https?:\/\/|www\.)\S+/i, REGEX_TEL = /(?:\+?\d{2}[ .-]?)?\b0\d(?:[ .-]?\d{2}){4}\b/;
  const verifierTexte = (valeur, fichier, id, champ) => {
    if (typeof valeur !== 'string') return;
    if (valeur !== valeur.normalize('NFC')) err('caractere_interdit', fichier, `${champ} : texte non normalisé (forme composée NFC attendue).`, id);
    if (REGEX_CTRL.test(valeur)) err('caractere_interdit', fichier, `${champ} : caractère de contrôle.`, id);
    if (REGEX_EMOJI.test(valeur)) err('caractere_interdit', fichier, `${champ} : emoji ou pictogramme.`, id);
    if (/[<>]/.test(valeur)) err('caractere_interdit', fichier, `${champ} : « < » ou « > » interdit.`, id);
    if (REGEX_EMAIL.test(valeur) || REGEX_URL.test(valeur) || REGEX_TEL.test(valeur)) err('donnee_personnelle', fichier, `${champ} : adresse, lien ou numéro de téléphone interdit.`, id);
  };
  const parcourirTextes = (v, fichier, id, chemin) => {
    if (typeof v === 'string') verifierTexte(v, fichier, id, chemin);
    else if (Array.isArray(v)) v.forEach((x, i) => parcourirTextes(x, fichier, id, `${chemin}[${i}]`));
    else if (estObjet(v)) for (const [k, x] of Object.entries(v)) parcourirTextes(x, fichier, id, `${chemin}.${k}`);
  };

  // Configuration de la série (durée de séance, plafond du jour, séances, pause, composition) : mêmes règles que js/serie_reglages.js de l'application.
  let configSerie = null;
  const fCf = parRole.configuration[0] && parRole.configuration[0].fichier;
  if (fCf && lus[fCf] !== undefined) {
    const d = enTete(fCf, null, FORMATS.configuration);
    if (d) { const ec = validerConfiguration(d); for (const m of ec) err('configuration_invalide', fCf, m); if (!ec.length) configSerie = d; }
  }

  // ---- Étiquettes ----
  const etiquettes = new Map();
  const fEt = parRole.etiquettes[0] && parRole.etiquettes[0].fichier;
  if (fEt) {
    const d = enTete(fEt, null, FORMATS.etiquettes);
    if (d) {
      if (!Array.isArray(d.etiquettes) || d.etiquettes.length === 0) err('etiquettes_invalides', fEt, 'liste « etiquettes » non vide attendue.');
      else for (const e of d.etiquettes) {
        const ou = e && e.code;
        if (!estObjet(e) || !/^[A-Z]-[A-Z]{2,4}$/.test(e.code || '') || !estTexte(e.libelle) || !DOMAINES.includes(e.domaine) || !STATUTS_ETIQUETTE.includes(e.statut)) { err('etiquettes_invalides', fEt, `étiquette invalide : ${JSON.stringify(e)}.`, ou); continue; }
        if (e.statut !== 'ouvert' && !estTexte(e.raison)) err('etiquettes_invalides', fEt, 'une étiquette qui n\'est pas « ouvert » doit porter une « raison ».', e.code);
        if (e.sur_coche !== undefined && typeof e.sur_coche !== 'boolean') err('etiquettes_invalides', fEt, '« sur_coche » doit être un booléen.', e.code);
        if (etiquettes.has(e.code)) err('etiquettes_invalides', fEt, 'code d\'étiquette en double.', e.code); else etiquettes.set(e.code, e);
        parcourirTextes(e, fEt, e.code, 'etiquette');
      }
      stats.etiquettes = etiquettes.size;
    }
  }

  // ---- Thèmes ----
  const themes = new Set();
  const fTh = parRole.themes[0] && parRole.themes[0].fichier;
  if (fTh) {
    const d = enTete(fTh, null, FORMATS.themes);
    if (d) {
      if (!Array.isArray(d.themes)) err('theme_invalide', fTh, 'liste « themes » attendue.');
      else for (const t of d.themes) {
        if (!estObjet(t) || !/^TH-[A-Z0-9]+$/.test(t.id || '') || !estTexte(t.titre)) { err('theme_invalide', fTh, `thème invalide : ${JSON.stringify(t)}.`, t && t.id); continue; }
        if (themes.has(t.id)) err('theme_invalide', fTh, 'identifiant de thème en double.', t.id); else themes.add(t.id);
        const i = t.introduction;
        if (!Array.isArray(i) || i.length !== 2 || i.some((p) => !estTexte(p))) err('introduction_invalide', fTh, 'l\'introduction doit contenir exactement 2 phrases (liste de 2 textes).', t.id);
        else for (const p of i) { if (mots(p) > LIMITES.theme_phrase_mots) err('introduction_invalide', fTh, `phrase de plus de ${LIMITES.theme_phrase_mots} mots.`, t.id); if (/[.!?…]\s+\S/.test(p.trim())) err('introduction_invalide', fTh, 'chaque élément doit être UNE phrase.', t.id); }
        parcourirTextes(t, fTh, t.id, 'theme');
      }
      stats.themes = themes.size;
    }
  }

  // ---- Générateurs ----
  const generateurs = new Map();
  const fGe = parRole.generateurs[0] && parRole.generateurs[0].fichier;
  if (fGe) {
    const d = enTete(fGe, null, FORMATS.generateurs);
    if (d) {
      if (!Array.isArray(d.generateurs)) err('generateur_invalide', fGe, 'liste « generateurs » attendue.');
      else {
        const couples = new Set();
        // Les générateurs « mélange » (composés de 4 autres) sont vérifiés en dernier : leurs composants doivent déjà être validés.
        const estMelange = (g) => estObjet(g) && g.melange !== undefined;
        for (const g of [...d.generateurs.filter((x) => !estMelange(x)), ...d.generateurs.filter(estMelange)]) {
          const id = g && g.id;
          if (!estObjet(g) || !/^GEN-[A-Z0-9-]+$/.test(id || '')) { err('generateur_invalide', fGe, `identifiant de générateur invalide : ${JSON.stringify(id)}.`, id); continue; }
          if (generateurs.has(id)) { err('generateur_invalide', fGe, 'identifiant de générateur en double.', id); continue; }
          if (!CATEGORIES.includes(g.categorie) || ![1, 2, 3].includes(g.niveau) || !estTexte(g.etiquette) || !estTexte(g.description)) { err('generateur_invalide', fGe, `categorie (${CATEGORIES.join(', ')}), niveau 1 à 3, etiquette et description attendus.`, id); continue; }
          if (etiquettes.size && !etiquettes.has(g.etiquette)) err('etiquette_inconnue', fGe, `étiquette « ${g.etiquette} » du générateur inconnue.`, id);
          else if (etiquettes.size && etiquettes.get(g.etiquette).statut !== 'ouvert') err('etiquette_statut', fGe, `étiquette « ${g.etiquette} » non ouverte.`, id);
          const couple = `${g.categorie}/${g.niveau}`; if (couples.has(couple)) err('generateur_invalide', fGe, `deux générateurs pour le couple (catégorie, niveau) ${couple}.`, id); couples.add(couple);
          parcourirTextes(g, fGe, id, 'generateur');
          let enu;
          try { enu = enumererGenerateur(g, generateurs); } catch (x) { if (x instanceof ErreurGenerateur) { err('generateur_invalide', fGe, `${x.code} : ${x.message}`, id); continue; } throw x; }
          const nb = enu.operations.length;
          const hors = enu.operations.filter((o) => !entier(o.reponse) || o.reponse < REPONSE_MIN || o.reponse > REPONSE_MAX);
          if (hors.length) err('generateur_reponse_hors_plage', fGe, `${hors.length} opération(s) ont une réponse hors de ${REPONSE_MIN} à ${REPONSE_MAX} (exemple : ${hors[0].affichage} = ${hors[0].reponse}).`, id);
          const tailles = enu.tiers.map((t) => t.length);
          if (nb < NB_OPERATIONS) err('generateur_invalide', fGe, `${nb} opérations distinctes seulement : ${NB_OPERATIONS} sont nécessaires.`, id);
          if (Math.min(...tailles) < MIN_PAR_TIERS_ERREUR) err('generateur_tiers_trop_petit', fGe, `un tiers de difficulté contient moins de ${MIN_PAR_TIERS_ERREUR} opérations (${tailles.join('/')}).`, id);
          else if (Math.min(...tailles) < MIN_PAR_TIERS_ALERTE) avert('generateur_tiers_petit', fGe, `un tiers de difficulté contient moins de ${MIN_PAR_TIERS_ALERTE} opérations (${tailles.join('/')}).`, id);
          if (!hors.length && Math.min(...tailles) >= MIN_PAR_TIERS_ERREUR) {
            let defauts = 0, maxMelanges = 0;
            for (let k = 0; k < tirages; k++) {
              let s; try { s = tirerSerie(enu, `${id}#${k}`); } catch (x) { if (x instanceof ErreurGenerateur) { defauts++; continue; } throw x; }
              const cles = new Set(s.operations.map((o) => o.cle));
              const profil = enu.tiers.map((t) => { const ks = new Set(t.map((o) => o.cle)); return s.operations.filter((o) => ks.has(o.cle)).length; });
              const parComposant = enu.composants ? enu.composants.map((c) => { const ks = new Set(c.operations.map((o) => o.cle)); return s.operations.filter((o) => ks.has(o.cle)).length; }) : [];
              if (s.operations.length !== NB_OPERATIONS || cles.size !== NB_OPERATIONS || profil.some((n) => n !== PAR_TIERS) || parComposant.some((n) => n !== NB_OPERATIONS / 4) || aTroisReponsesIdentiquesDeSuite(s.operations)) defauts++;
              maxMelanges = Math.max(maxMelanges, s.melanges);
            }
            const rejeu = JSON.stringify(tirerSerie(enu, 'graine-test').operations) === JSON.stringify(tirerSerie(enu, 'graine-test').operations);
            if (defauts) err('generateur_tirage_invalide', fGe, `${defauts} tirage(s) sur ${tirages} violent la règle (12 distinctes, 4 par tiers, 3 par opération pour un mélange, pas 3 mêmes réponses de suite).`, id);
            if (!rejeu) err('generateur_tirage_invalide', fGe, 'le tirage n\'est pas reproductible à graine égale.', id);
            stats.generateurs.push({ id, categorie: g.categorie, niveau: g.niveau, operations: nb, tiers: tailles, exclues: enu.exclues, melanges_max: maxMelanges });
          }
          generateurs.set(id, g);
        }
      }
    }
  }

  // ---- Ensembles et exercices ----
  const idsExercices = new Map();            // id → fichier
  const textesVus = new Set();
  const exercicesParEnsemble = new Map();
  const comptesEtNiveau = new Map();
  let nbVF = 0, vfVrai = 0, nbCorriges = 0;
  for (const entree of parRole.ensemble) {
    const f = entree.fichier; const d = enTete(f, entree, FORMATS.ensemble); if (!d) continue;
    const t = d.en_tete;
    if (t.id_ensemble !== entree.id_ensemble) err('en_tete_invalide', f, `id_ensemble « ${t.id_ensemble} » ≠ manifeste « ${entree.id_ensemble} ».`);
    if (t.version_ensemble !== entree.version_ensemble) err('en_tete_invalide', f, `version_ensemble ${t.version_ensemble} ≠ manifeste ${entree.version_ensemble}.`);
    if (!estTexte(t.titre)) err('en_tete_invalide', f, 'titre absent.');
    if (t.theme_id !== undefined && !themes.has(t.theme_id)) err('theme_inconnu', f, `theme_id « ${t.theme_id} » inconnu.`);
    if (!Array.isArray(d.exercices) || d.exercices.length === 0) { err('exercices_absents', f, 'aucun exercice.'); continue; }
    if (d.exercices.length !== entree.exercices) err('compte_different', f, `${d.exercices.length} exercices, le manifeste en annonce ${entree.exercices}.`);
    stats.ensembles++;
    const locaux = new Map();
    for (const ex of d.exercices) {
      const id = ex && ex.id;
      if (!estObjet(ex) || !estTexte(id)) { err('exercice_invalide', f, 'exercice sans identifiant.'); continue; }
      stats.exercices++;
      if (idsExercices.has(id)) err('identifiant_double', f, `identifiant déjà utilisé dans ${idsExercices.get(id)}.`, id); else idsExercices.set(id, f);
      locaux.set(id, ex);
      validerExercice(ex, f, d);
    }
    exercicesParEnsemble.set(f, { entree, d, locaux });
    validerTextes(d, f, locaux);
  }


  // serie-2a (décisions PM 165, 166, 169) : textes de lecture d'un ensemble, `texte_id` et `ordre` des questions, `dire_en`.
  function validerTextes(d, f, locaux) {
    const textes = d.textes;
    if (textes !== undefined && (!Array.isArray(textes) || textes.length === 0)) { err('textes_invalides', f, 'textes : liste non vide attendue.'); return; }
    const ids = new Set(); const questions = new Map();
    for (const t of textes || []) {
      const E = (code, msg) => err(code, f, msg, estObjet(t) ? t.id : null);
      if (!estObjet(t)) { err('texte_invalide', f, 'texte : objet attendu.'); continue; }
      parcourirTextes(t, f, t.id, 'texte');
      for (const k of Object.keys(t)) if (!['id', 'titre', 'paragraphes', 'niveau'].includes(k)) E('champ_inconnu', `texte : champ « ${k} » inconnu.`);
      if (!/^TX-\d{4}$/.test(t.id || '')) E('texte_invalide', 'identifiant de texte : forme « TX-nnnn » attendue.');
      else if (ids.has(t.id) || textesVus.has(t.id)) E('identifiant_double', 'identifiant de texte déjà utilisé.'); else { ids.add(t.id); textesVus.add(t.id); }
      if (!estTexte(t.titre) || t.titre.length > 80) E('texte_invalide', 'titre : texte de 1 à 80 caractères attendu.');
      if (![1, 2, 3].includes(t.niveau)) E('niveau_invalide', 'niveau 1, 2 ou 3 attendu.');
      if (!Array.isArray(t.paragraphes) || t.paragraphes.length < 1 || t.paragraphes.length > 6 || !t.paragraphes.every((p) => estTexte(p) && !/[<>]/.test(p))) E('texte_invalide', 'paragraphes : 1 à 6 textes bruts (sans « < » ni « > ») attendus.');
      else { const nb = t.paragraphes.reduce((n, p) => n + mots(p), 0); if (nb < 50 || nb > 140) avert('texte_longueur', f, `texte de ${nb} mots (60 à 120 attendus).`, t.id); }
      questions.set(t.id, []);
    }
    for (const ex of locaux.values()) {
      if (ex.texte_id === undefined && ex.ordre === undefined) continue;
      const E = (code, msg) => err(code, f, msg, ex.id);
      if (ex.texte_id === undefined || ex.ordre === undefined) { E('texte_lien_invalide', 'texte_id et ordre vont ensemble.'); continue; }
      if (!questions.has(ex.texte_id)) { E('texte_inconnu', `texte_id « ${ex.texte_id} » absent de cet ensemble.`); continue; }
      if (!TYPES_LECTURE.includes(ex.type)) E('texte_lien_invalide', `une question de lecture est un qcm, un vrai_faux ou une saisie_texte (pas « ${ex.type} »).`);
      if (ex.etiquette !== 'F-COM') E('texte_lien_invalide', 'une question de lecture porte l\'étiquette F-COM.');
      if (![1, 2, 3].includes(ex.ordre)) E('texte_lien_invalide', 'ordre : 1, 2 ou 3 attendu.');
      questions.get(ex.texte_id).push(ex);
    }
    for (const t of textes || []) {
      if (!estObjet(t) || !questions.has(t.id)) continue; const qs = questions.get(t.id);
      if (qs.length !== 3 || new Set(qs.map((q) => q.ordre)).size !== 3 || !qs.every((q) => [1, 2, 3].includes(q.ordre))) err('texte_questions', f, `le texte doit avoir exactement 3 questions d'ordre 1, 2 et 3 (${qs.length} trouvée(s)).`, t.id);
      if (qs.some((q) => q.niveau !== t.niveau)) err('texte_questions', f, 'les questions ont le niveau du texte.', t.id);
    }
    for (const ex of locaux.values()) if (ex.etiquette === 'F-COM' && ex.texte_id === undefined && TYPES_CORRIGES.includes(ex.type)) err('texte_lien_invalide', f, 'un exercice F-COM doit porter un texte_id et un ordre.', ex.id);
  }

  // Champs facultatifs « verif » (recalcul) et « regle_intrus » (texte réservé au parent).
  function verifierChamps(ex, E) {
    if (ex.regle_intrus !== undefined) {
      if (ex.type !== 'qcm' || ex.variante !== 'intrus') E('regle_intrus_invalide', 'regle_intrus : réservé à un QCM de variante « intrus ».');
      else if (!estTexte(ex.regle_intrus) || ex.regle_intrus.length > REGLE_INTRUS_CAR) E('regle_intrus_invalide', `regle_intrus : texte de 1 à ${REGLE_INTRUS_CAR} caractères (lu par le parent seulement, jamais montré à l'enfant).`);
    }
    if (ex.verif === undefined) return;
    const v = ex.verif;
    if (!estObjet(v)) { E('verif_invalide', 'verif : objet attendu.'); return; }
    if (!['saisie_nombre', 'qcm'].includes(ex.type)) { E('verif_invalide', 'verif : réservé aux saisies de nombre et aux QCM.'); return; }
    const cles = Object.keys(v); const calc = cles.includes('calcul'); const heure = cles.some((k) => ['depart', 'duree_min', 'arrivee'].includes(k));
    if (calc === heure || cles.some((k) => !['calcul', 'depart', 'duree_min', 'arrivee'].includes(k))) { E('verif_invalide', 'verif : soit { calcul }, soit { depart, duree_min, arrivee }.'); return; }
    // nombre ou texte de la réponse attendue
    const bonChoix = ex.type === 'qcm' && Array.isArray(ex.choix) ? ex.choix.filter((c) => estObjet(c) && c.correct === true) : [];
    const reponse = ex.type === 'saisie_nombre' ? (Array.isArray(ex.reponses_acceptees) && ex.reponses_acceptees.length === 1 ? ex.reponses_acceptees[0] : null) : (bonChoix.length === 1 ? bonChoix[0].texte : null);
    if (reponse === null || reponse === undefined) { E('verif_invalide', 'verif : une seule réponse attendue (une seule valeur acceptée, ou un seul choix correct) est nécessaire.'); return; }
    if (calc) {
      if (!estTexte(v.calcul)) { E('verif_invalide', 'verif.calcul : texte attendu, par exemple « 9 × 48 ».'); return; }
      let r; try { r = evaluerCalcul(v.calcul); } catch (x) { E('verif_calcul', `verif.calcul « ${v.calcul} » : ${x.message}.`); return; }
      const m = /^(\d+)(?:\s.*)?$/.exec(String(reponse).trim());
      if (r < 0 || !m || Number(m[1]) !== r) E('verif_calcul', `le calcul « ${v.calcul} » donne ${r}, la réponse attendue est « ${reponse} ».`);
    } else {
      const d = lireHeure(v.depart), a = lireHeure(v.arrivee);
      if (d === null || a === null || !entier(v.duree_min) || v.duree_min < 0) { E('verif_invalide', 'verif : depart et arrivee au format « 9 h 40 » (0 h 00 à 23 h 59), duree_min entier ≥ 0.'); return; }
      const calcule = d + v.duree_min;
      if (calcule > 23 * 60 + 59) { E('verif_heure', `départ ${v.depart} + ${v.duree_min} min dépasse minuit.`); return; }
      if (calcule !== a) E('verif_heure', `départ ${v.depart} + ${v.duree_min} min = ${ecrireHeure(calcule)}, mais arrivee = « ${v.arrivee} ».`);
      if (String(reponse).trim() !== ecrireHeure(calcule)) E('verif_heure', `l'heure calculée est « ${ecrireHeure(calcule)} », la réponse attendue est « ${reponse} ».`);
    }
  }

  function validerExercice(ex, f, ens) {
    const id = ex.id; const E = (code, msg) => err(code, f, msg, id); const A = (code, msg) => avert(code, f, msg, id);
    parcourirTextes(ex, f, id, 'exercice');
    for (const c of CHAMPS_INTERDITS) if (ex[c] !== undefined) E('champ_interdit', `champ « ${c} » interdit dans le format série.`);
    if (!TYPES_EXERCICE.includes(ex.type)) { E('type_inconnu', `type « ${ex.type} » inconnu (${TYPES_EXERCICE.join(', ')}).`); return; }
    stats.par_type[ex.type] = (stats.par_type[ex.type] || 0) + 1;
    const permis = new Set([...COMMUNS, ...PROPRES[ex.type]]);
    for (const k of Object.keys(ex)) if (!permis.has(k) && !CHAMPS_INTERDITS.includes(k)) E('champ_inconnu', `champ « ${k} » inconnu pour le type ${ex.type}.`);

    verifierChamps(ex, E);
    if (ex.dire_en !== undefined && (!estTexte(ex.dire_en) || ex.dire_en.length > 120 || /[<>]/.test(ex.dire_en))) E('dire_en_invalide', 'dire_en : texte de 1 à 120 caractères, sans « < » ni « > ».');
    // champs communs
    const et = etiquettes.get(ex.etiquette);
    if (ex.etiquette === undefined) E('etiquette_absente', 'étiquette absente.');
    else if (!et) E('etiquette_inconnue', `étiquette « ${ex.etiquette} » absente de la liste.`);
    else if (ex.type === 'mission_papier') { if (!['ouvert', 'papier'].includes(et.statut)) E('etiquette_statut', `mission papier sur une étiquette « ${et.statut} » (seuls « ouvert » et « papier » sont permis).`); }
    else if (et.statut !== 'ouvert') E('etiquette_statut', `exercice corrigé sur une étiquette « ${et.statut} » (${ex.etiquette} : ${et.raison || ''}).`);
    const attendu = ex.etiquette ? new RegExp(`^S-${codeEtiquetteSansTiret(ex.etiquette)}-(\\d{4}|TC\\d{2})$`) : /^S-[A-Z]+-(\d{4}|TC\d{2})$/;
    if (!attendu.test(id)) E('identifiant_invalide', `identifiant : forme « S-<étiquette sans tiret>-nnnn » attendue (top chrono : « -TCnn »).`);
    if (ex.type === 'top_chrono' ? !/-TC\d{2}$/.test(id) : /-TC\d{2}$/.test(id)) E('identifiant_invalide', 'le suffixe « TCnn » est réservé aux top chrono.');
    if (![1, 2, 3].includes(ex.niveau)) E('niveau_invalide', 'niveau 1, 2 ou 3 attendu.');
    if (!estTexte(ex.sous_domaine) || ex.sous_domaine.length > LIMITES.sous_domaine_car) E('champ_manquant', `sous_domaine : texte de 1 à ${LIMITES.sous_domaine_car} caractères attendu.`);
    if (!estTexte(ex.consigne)) E('champ_manquant', 'consigne absente.');
    else { const m = mots(ex.consigne); if (m > LIMITES.consigne_mots_erreur || ex.consigne.length > LIMITES.consigne_car_erreur) E('consigne_trop_longue', `consigne de ${m} mots et ${ex.consigne.length} caractères (maximum ${LIMITES.consigne_mots_erreur} mots, ${LIMITES.consigne_car_erreur} caractères).`); else if (m > LIMITES.consigne_mots_alerte) A('consigne_trop_longue', `consigne de ${m} mots (recommandé : ${LIMITES.consigne_mots_alerte} au plus).`); }
    if (ex.origine !== 'original') E('origine_invalide', 'origine « original » attendue.');
    if (ex.statut_contenu !== 'valide') E('statut_non_valide', 'statut_contenu « valide » attendu.');
    if (ex.lang !== undefined && !['fr', 'en'].includes(ex.lang)) E('champ_invalide', 'lang : « fr » ou « en ».');
    const themeEff = ex.theme_id !== undefined ? ex.theme_id : ens.en_tete.theme_id;
    if (ex.theme_id !== undefined && !themes.has(ex.theme_id)) E('theme_inconnu', `theme_id « ${ex.theme_id} » inconnu.`);
    void themeEff;
    // serie-2g (décisions PM 325, 343) : « Le savais-tu ? » est réservé aux questions de culture (QCM, 30 mots au plus) et obligatoire pour elles ; pas d'indice sur une question de culture.
    if (et && et.domaine === 'culture') {
      if (ex.type !== 'qcm') E('culture_invalide', 'une question de culture est un QCM.');
      if (!estTexte(ex.le_savais_tu)) E('le_savais_tu_absent', 'le_savais_tu : une ou deux phrases attendues pour une question de culture.');
      else if (mots(ex.le_savais_tu) > 30 || /[<>]/.test(ex.le_savais_tu)) E('le_savais_tu_invalide', `le_savais_tu : 30 mots au plus, sans « < » ni « > » (${mots(ex.le_savais_tu)} mots).`);
      if (ex.indice !== undefined) E('champ_inconnu', 'pas d\'indice pour une question de culture.');
    } else if (ex.le_savais_tu !== undefined) E('champ_inconnu', 'le_savais_tu : réservé aux questions de culture.');
    if (ex.indice !== undefined) {
      if (ex.type === 'top_chrono' || ex.type === 'mission_papier') E('champ_inconnu', `pas d'indice pour le type ${ex.type}.`);
      else if (!estTexte(ex.indice) || ex.indice.length > LIMITES.indice_car) E('indice_invalide', `indice : texte de 1 à ${LIMITES.indice_car} caractères attendu.`);
    }
    const cle = `${ex.etiquette}|${ex.niveau}`;
    if (TYPES_CORRIGES.includes(ex.type)) { nbCorriges++; comptesEtNiveau.set(cle, (comptesEtNiveau.get(cle) || 0) + 1); stats.par_etiquette_niveau[cle] = (stats.par_etiquette_niveau[cle] || 0) + 1; }
    // figure
    if (ex.figure !== undefined) validerFigure(ex);
    // par type
    switch (ex.type) {
      case 'saisie_nombre': {
        const r = ex.reponses_acceptees;
        if (!Array.isArray(r) || r.length === 0) { E('reponse_invalide', 'reponses_acceptees : liste non vide attendue.'); break; }
        const cm = ex.chiffres_max === undefined ? 3 : ex.chiffres_max;
        if (!entier(cm) || cm < 1 || cm > 6) E('champ_invalide', 'chiffres_max : entier de 1 à 6.'); else if (cm > 3) A('chiffres_max_non_supporte', 'chiffres_max > 3 : le clavier actuel du tuteur est limité à 3 chiffres (modification prévue dans le socle, après GO).');
        for (const x of r) {
          if (typeof x !== 'string' || !/^(0|[1-9]\d*)$/.test(x)) E('reponse_invalide', `réponse « ${x} » : entier positif ou nul, sans espace, virgule, point ni zéro en tête.`);
          else if (entier(cm) && x.length > cm) E('chiffres_max_insuffisant', `réponse « ${x} » plus longue que chiffres_max (${cm}).`);
        }
        if (new Set(r).size !== r.length) E('reponses_equivalentes', 'réponses acceptées en double.');
        if (ex.unite !== undefined && (!estTexte(ex.unite) || ex.unite.length > LIMITES.unite_car)) E('champ_invalide', `unite : 1 à ${LIMITES.unite_car} caractères.`);
        if (ex.figure && ex.figure.type !== 'suite_nombres') E('figure_invalide', 'une saisie de nombre n\'accepte que la figure « suite_nombres ».');
        verifierIndiceSansReponse(ex, r, true, E);
        break;
      }
      case 'saisie_texte': {
        const r = ex.reponses_acceptees; const tol = ex.tolerances;
        if (!estObjet(tol) || TOLERANCES.some((k) => typeof tol[k] !== 'boolean') || Object.keys(tol).some((k) => !TOLERANCES.includes(k))) { E('tolerances_incompletes', `tolerances : les 4 clés booléennes ${TOLERANCES.join(', ')} sont obligatoires (accents:false = accents exigés).`); break; }
        if (tol.decimal) E('tolerances_incompletes', 'decimal doit être false en saisie de texte.');
        if (!Array.isArray(r) || r.length === 0 || r.length > LIMITES.reponses_texte_max) { E('reponse_invalide', `reponses_acceptees : 1 à ${LIMITES.reponses_texte_max} réponses attendues.`); break; }
        for (const x of r) if (!estTexte(x) || x.length > LIMITES.texte_reponse_car) E('reponse_invalide', `réponse « ${x} » : 1 à ${LIMITES.texte_reponse_car} caractères attendus.`);
        const vues = new Map();
        for (const x of r) { if (typeof x !== 'string') continue; const n = normaliser(x, tol); if (vues.has(n)) E('reponses_equivalentes', `« ${x} » et « ${vues.get(n)} » sont équivalentes avec les tolérances actives.`); else vues.set(n, x); }
        const aposDroite = r.some((x) => typeof x === 'string' && x.includes("'")), aposCourbe = r.some((x) => typeof x === 'string' && x.includes('’'));
        if ((aposDroite || aposCourbe) && !(aposDroite && aposCourbe)) A('apostrophe_unique', 'réponse avec apostrophe : lister aussi l\'autre forme (« \' » et « ’ »), ou éviter l\'apostrophe (décision PM 32).');
        verifierIndiceSansReponse(ex, r, false, E);
        break;
      }
      case 'qcm': validerQcm(ex, E, A); break;
      case 'vrai_faux':
        if (!estTexte(ex.affirmation) || ex.affirmation.length > LIMITES.affirmation_car) E('vrai_faux_invalide', `affirmation : 1 à ${LIMITES.affirmation_car} caractères attendus.`);
        if (typeof ex.reponse_attendue !== 'boolean') E('vrai_faux_invalide', 'reponse_attendue : booléen attendu.');
        if (ex.figure !== undefined) E('figure_invalide', 'pas de figure pour un vrai ou faux.');
        nbVF++; if (ex.reponse_attendue === true) vfVrai++;
        break;
      case 'top_chrono': {
        if (ex.nombre !== NB_OPERATIONS) E('top_chrono_nombre', `nombre doit valoir ${NB_OPERATIONS}.`);
        const g = generateurs.get(ex.generateur_id);
        if (!estTexte(ex.generateur_id) || !g) E('generateur_inconnu', `generateur_id « ${ex.generateur_id} » inconnu.`);
        else { if (g.niveau !== ex.niveau) E('generateur_incoherent', `niveau ${ex.niveau} ≠ niveau ${g.niveau} du générateur.`); if (g.etiquette !== ex.etiquette) E('generateur_incoherent', `étiquette « ${ex.etiquette} » ≠ « ${g.etiquette} » du générateur.`); }
        if (ex.figure !== undefined) E('figure_invalide', 'pas de figure pour un top chrono.');
        break;
      }
      case 'mission_papier':
        if (ex.explication_adulte !== undefined && typeof ex.explication_adulte !== 'boolean') E('champ_invalide', 'explication_adulte : booléen.');
        if (ex.duree_indicative_min !== undefined && (!entier(ex.duree_indicative_min) || ex.duree_indicative_min < 1 || ex.duree_indicative_min > 120)) E('champ_invalide', 'duree_indicative_min : entier de 1 à 120.');
        if (ex.figure !== undefined) E('figure_invalide', 'pas de figure pour une mission papier.');
        break;
      default: break;
    }
  }

  function verifierIndiceSansReponse(ex, reponses, numerique, E) {
    if (typeof ex.indice !== 'string') return;
    const idc = ex.indice.toLowerCase();
    for (const r of reponses) {
      if (typeof r !== 'string' || r === '') continue;
      const rl = r.toLowerCase();
      const trouve = numerique ? new RegExp(`(^|[^\\d])${rl}([^\\d]|$)`).test(idc) && rl.length >= 2 : rl.length >= 3 && idc.includes(rl);
      if (trouve) { E('indice_invalide', `l'indice contient la réponse « ${r} ».`); return; }
    }
  }

  function signatureMotif(m) { return JSON.stringify([m.forme, m.remplissage, m.taille, m.rotation || 0, m.nombre || 1]); }
  function validerMotif(m, E, nom, { complet = true } = {}) {
    if (!estObjet(m)) { E('figure_invalide', `${nom} : motif attendu.`); return false; }
    const permis = new Set(['type', 'forme', 'remplissage', 'taille', 'rotation', 'nombre', 'couleur']);
    for (const k of Object.keys(m)) if (!permis.has(k)) E('figure_invalide', `${nom} : champ « ${k} » hors vocabulaire.`);
    if (!FORMES.includes(m.forme)) E('figure_invalide', `${nom} : forme parmi ${FORMES.join(', ')}.`);
    if (!REMPLISSAGES.includes(m.remplissage)) E('figure_invalide', `${nom} : remplissage parmi ${REMPLISSAGES.join(', ')}.`);
    if (!TAILLES.includes(m.taille)) E('figure_invalide', `${nom} : taille parmi ${TAILLES.join(', ')}.`);
    if (m.rotation !== undefined && !ROTATIONS.includes(m.rotation)) E('figure_invalide', `${nom} : rotation parmi ${ROTATIONS.join(', ')}.`);
    if (m.nombre !== undefined && !(entier(m.nombre) && m.nombre >= 1 && m.nombre <= 3)) E('figure_invalide', `${nom} : nombre de 1 à 3.`);
    if (m.couleur !== undefined && !COULEURS.includes(m.couleur)) E('figure_invalide', `${nom} : couleur parmi ${COULEURS.join(', ')}.`);
    void complet; return true;
  }

  function validerFigure(ex) {
    const f = ex.figure; const id = ex.id; const fich = idsExercices.get(id);
    const Ef = (code, msg) => err(code, fich, msg, id);
    if (!estObjet(f)) { Ef('figure_invalide', 'figure : objet attendu.'); return; }
    if (!['suite_nombres', 'suite_motifs'].includes(f.type)) { Ef('figure_inconnue', `figure « ${f.type} » inconnue (suite_nombres, suite_motifs).`); return; }
    if (!estTexte(f.alt)) Ef('alt_absent', 'texte alternatif (alt) obligatoire.');
    if (f.type === 'suite_nombres') {
      if (ex.type !== 'saisie_nombre') Ef('figure_invalide', 'suite_nombres : réservée à une saisie de nombre.');
      const t = f.termes;
      if (!Array.isArray(t) || t.length < 3 || t.length > 8 || t.filter((x) => x === null).length !== 1 || t.some((x) => x !== null && !entier(x))) { Ef('figure_invalide', 'termes : 3 à 8 entiers avec exactement un null.'); return; }
      if (f.regle_verif === undefined) { avert('regle_non_verifiable', fich, 'suite sans regle_verif : la règle n\'est pas contrôlée automatiquement.', id); return; }
      const r = f.regle_verif; const idx = t.indexOf(null); const n = t.length;
      if (!estObjet(r)) { Ef('suite_incoherente', 'regle_verif : objet attendu.'); return; }
      let suivant, precedent;                         // suivant(k, v) : terme k+1 à partir du terme k ; precedent(v) : terme 0 à partir du terme 1
      if (r.genre === 'arithmetique' && entier(r.pas)) { suivant = (k, v) => v + r.pas; precedent = (v) => v - r.pas; }
      else if (r.genre === 'geometrique' && entier(r.raison) && r.raison >= 2) { suivant = (k, v) => v * r.raison; precedent = (v) => (v % r.raison === 0 ? v / r.raison : NaN); }
      else if (r.genre === 'alternance' && entier(r.pas_1) && entier(r.pas_2)) { suivant = (k, v) => v + (k % 2 === 0 ? r.pas_1 : r.pas_2); precedent = (v) => v - r.pas_1; }
      else if (r.genre === 'ecarts_progression' && entier(r.premier_ecart) && entier(r.increment) && r.increment !== 0) { suivant = (k, v) => v + r.premier_ecart + k * r.increment; precedent = (v) => v - r.premier_ecart; }
      else { Ef('suite_incoherente', 'regle_verif : genre arithmetique {pas}, geometrique {raison ≥ 2}, ecarts_progression {premier_ecart, increment ≠ 0} ou alternance {pas_1, pas_2}.'); return; }
      const calc = [...t];
      calc[idx] = idx > 0 ? suivant(idx - 1, t[idx - 1]) : precedent(t[1]);
      let ok = Number.isInteger(calc[idx]);
      for (let k = 0; k + 1 < n && ok; k++) if (calc[k + 1] !== suivant(k, calc[k])) ok = false;
      if (!ok) Ef('suite_incoherente', 'regle_verif : la suite ne suit pas la règle déclarée.');
      else if (!Array.isArray(ex.reponses_acceptees) || ex.reponses_acceptees.length !== 1 || ex.reponses_acceptees[0] !== String(calc[idx])) Ef('suite_incoherente', `la règle donne ${calc[idx]} pour le terme manquant ; reponses_acceptees doit être exactement [« ${calc[idx]} »].`);
    } else {
      if (ex.type !== 'qcm') Ef('figure_invalide', 'suite_motifs : réservée à un QCM.');
      const c = f.cases;
      if (!Array.isArray(c) || c.length < 3 || c.length > 8 || c.filter((x) => x === null).length !== 1) { Ef('figure_invalide', 'cases : 3 à 8 cases avec exactement un null (la case manquante).'); return; }
      const Eg = (code, msg) => Ef(code, msg);
      c.forEach((m, i) => { if (m !== null) validerMotif(m, Eg, `cases[${i}]`); });
    }
  }

  function validerQcm(ex, E, A) {
    const ch = ex.choix;
    if (ex.variante !== undefined && !VARIANTES_QCM.includes(ex.variante)) E('champ_invalide', `variante parmi ${VARIANTES_QCM.join(', ')}.`);
    if (ex.melanger !== undefined && typeof ex.melanger !== 'boolean') E('champ_invalide', 'melanger : booléen.');
    if (ex.figure && ex.figure.type !== 'suite_motifs') E('figure_invalide', 'un QCM n\'accepte que la figure « suite_motifs ».');
    if (!Array.isArray(ch) || ch.length < 2 || ch.length > 4) { E('choix_invalides', '2 à 4 choix attendus.'); return; }
    const ids = new Set(), textes = new Set(); let corrects = 0; const sigs = []; let avecFigure = 0;
    for (const c of ch) {
      if (!estObjet(c) || !estTexte(c.id)) { E('choix_invalides', 'choix sans identifiant.'); return; }
      const permis = new Set(['id', 'texte', 'correct', 'figure']); for (const k of Object.keys(c)) if (!permis.has(k)) E('champ_inconnu', `choix « ${c.id} » : champ « ${k} » inconnu.`);
      if (ids.has(c.id)) E('choix_invalides', `identifiant de choix « ${c.id} » en double.`); ids.add(c.id);
      if (!estTexte(c.texte) || c.texte.length > LIMITES.choix_car) E('choix_invalides', `choix « ${c.id} » : texte de 1 à ${LIMITES.choix_car} caractères obligatoire (lu par VoiceOver pour une figure).`);
      else { const n = c.texte.trim().toLowerCase(); if (textes.has(n)) E('choix_invalides', `deux choix de même texte : « ${c.texte} ».`); textes.add(n); }
      if (c.correct !== undefined && typeof c.correct !== 'boolean') E('choix_invalides', `choix « ${c.id} » : « correct » doit être un booléen.`);
      if (c.correct === true) corrects++;
      if (c.figure !== undefined) { avecFigure++; if (!estObjet(c.figure) || c.figure.type !== 'motif') E('figure_invalide', `choix « ${c.id} » : figure de type « motif » attendue.`); else { validerMotif(c.figure, E, `choix « ${c.id} »`); sigs.push(signatureMotif(c.figure)); } }
    }
    if (corrects !== 1) E('choix_invalides', `exactement un choix correct est attendu (trouvé : ${corrects}).`);
    if (avecFigure > 0 && avecFigure !== ch.length) E('choix_invalides', 'tous les choix ou aucun doivent porter une figure.');
    if (avecFigure === ch.length && new Set(sigs).size !== sigs.length) E('choix_figure_couleur_seule', 'deux choix ne diffèrent que par la couleur (ou sont identiques) : la couleur ne doit jamais porter seule la différence.');
    void A;
  }

  // ---- Parcours ----
  for (const [f, { d, locaux }] of exercicesParEnsemble) {
    if (d.parcours === undefined) continue;
    const E = (msg, code = 'parcours_invalide') => err(code, f, msg);
    if (!Array.isArray(d.parcours) || d.parcours.length === 0) { E('parcours : liste non vide attendue.'); continue; }
    if (d.parcours.length > 6) E(`${d.parcours.length} emplacements : 6 au plus.`);
    const numeros = new Set(); const domainesParSeance = {};
    for (const p of d.parcours) {
      if (!estObjet(p) || ![1, 2].includes(p.seance) || !entier(p.emplacement) || p.emplacement < 1 || p.emplacement > 6 || !['exercices', 'top_chrono', 'mission_papier'].includes(p.type) || !Array.isArray(p.ids) || p.ids.length === 0) { E(`emplacement invalide : ${JSON.stringify(p)}.`); continue; }
      if (numeros.has(p.emplacement)) E(`numéro d'emplacement ${p.emplacement} en double.`); numeros.add(p.emplacement);
      if (p.type !== 'exercices' && p.ids.length !== 1) E(`emplacement ${p.emplacement} : un seul identifiant pour le type ${p.type}.`);
      for (const id of p.ids) {
        const ex = locaux.get(id);
        if (!ex) { E(`emplacement ${p.emplacement} : exercice « ${id} » introuvable dans l'ensemble.`); continue; }
        const ok = p.type === 'exercices' ? TYPES_CORRIGES.includes(ex.type) : ex.type === p.type;
        if (!ok) E(`emplacement ${p.emplacement} : exercice « ${id} » de type ${ex.type} incompatible avec l'emplacement « ${p.type} ».`);
        const dom = etiquettes.get(ex.etiquette) && etiquettes.get(ex.etiquette).domaine;
        if (dom) (domainesParSeance[p.seance] ||= new Set()).add(dom);
      }
    }
    const maxDom = (configSerie && configSerie.composition.exercices_par_domaine.max) || (man.composition && man.composition.exercices_par_domaine && man.composition.exercices_par_domaine.max) || 5;
    const nbParDomaine = {}; const seanceDe = new Map();
    for (const p of d.parcours) if (estObjet(p) && Array.isArray(p.ids)) for (const id of p.ids) {
      seanceDe.set(id, p.seance); const ex = locaux.get(id); const dom = ex && etiquettes.get(ex.etiquette) && etiquettes.get(ex.etiquette).domaine;
      if (dom && p.type === 'exercices') { const k = `${p.seance}|${dom}`; nbParDomaine[k] = (nbParDomaine[k] || 0) + 1; }
    }
    for (const [k, n] of Object.entries(nbParDomaine)) if (n > maxDom) { const [s0, dom] = k.split('|'); avert('composition', f, `séance ${s0}, domaine ${dom} : ${n} exercices (plus de ${maxDom}).`); }
    // fuite croisée : la réponse d'un exercice apparaît dans l'énoncé, l'indice ou les choix d'un autre exercice de la même séance
    const textesDe = (b) => [b.consigne, b.affirmation, b.indice, ...(Array.isArray(b.choix) ? b.choix.map((c) => c && c.texte) : []), b.figure && b.figure.alt].filter((t) => typeof t === 'string').join(' ');
    for (const [ida, sa] of seanceDe) {
      const a = locaux.get(ida); if (!a || !['saisie_nombre', 'saisie_texte', 'qcm'].includes(a.type)) continue;
      const ra = new Set();
      for (const r of Array.isArray(a.reponses_acceptees) ? a.reponses_acceptees : []) for (const j of jetonsFuite(r)) ra.add(j);
      for (const c of Array.isArray(a.choix) ? a.choix : []) if (c && c.correct === true) for (const j of jetonsFuite(c.texte)) ra.add(j);
      for (const [idb, sb] of seanceDe) {
        if (idb === ida || sb !== sa) continue; const b = locaux.get(idb); if (!b) continue;
        const tb = jetonsFuite(textesDe(b)); const comm = [...ra].filter((j) => tb.has(j)).sort();
        if (comm.length) avert('fuite_croisee', f, `jetons « ${comm.join(', ')} » de la réponse aussi dans l'énoncé, l'indice ou les choix de ${idb} : à relire.`, ida);
      }
    }
    for (const [s, set] of Object.entries(domainesParSeance)) if (set.size > ((configSerie && configSerie.composition.domaines_max) || (man.composition && man.composition.domaines_max) || 3)) err('domaine_trop_charge', f, `séance ${s} : ${set.size} domaines (3 au plus).`);
  }

  // ---- serie-2e : notions « Vu en classe » (décisions PM 227 à 234) et trois indices (235 à 249) ----
  const exInfo = new Map();      // id → exercice (pour les contrôles croisés)
  for (const { d } of exercicesParEnsemble.values()) for (const ex of d.exercices) if (estObjet(ex) && estTexte(ex.id)) exInfo.set(ex.id, ex);
  const fNo = parRole.notions[0] && parRole.notions[0].fichier;
  if (fNo && lus[fNo] !== undefined) {
    const d = enTete(fNo, null, FORMATS.notions);
    if (d) {
      const codes = new Set(); const liste = Array.isArray(d.notions) ? d.notions : null;
      if (!liste || !liste.length) err('notions_invalides', fNo, 'notions : liste non vide attendue.');
      else for (const n of liste) {
        const id = estObjet(n) && estTexte(n.code) ? n.code : null;
        if (!id || !/^N-[A-Z0-9-]{1,40}$/.test(id)) { err('notions_invalides', fNo, 'notion sans code valide (N-… en majuscules).'); continue; }
        if (codes.has(id)) err('identifiant_double', fNo, 'code de notion déjà utilisé.', id); codes.add(id);
        if (!estTexte(n.libelle) || n.libelle.length > 60) err('notions_invalides', fNo, 'libelle : texte de 1 à 60 caractères attendu.', id);
        if (!estTexte(n.aide) || n.aide.length > 60) err('notions_invalides', fNo, 'aide : texte de 1 à 60 caractères attendu.', id);
        if (n.domaine !== 'maths' && n.domaine !== 'francais') err('notions_invalides', fNo, 'domaine : « maths » ou « francais » attendu.', id);
        if (n.defaut !== 'vu' && n.defaut !== 'pas_vu') err('notions_invalides', fNo, 'defaut : « vu » ou « pas_vu » attendu.', id);
        parcourirTextes([n.libelle, n.aide], fNo, id, 'notion');
        if (!Array.isArray(n.couvre) || !Array.isArray(n.exercices) || (n.couvre.length === 0 && n.exercices.length === 0)) err('notions_invalides', fNo, 'couvre et exercices : listes attendues, au moins un élément en tout.', id);
        else {
          for (const c of n.couvre) {
            if (!estObjet(c) || !etiquettes.has(c.etiquette) || !estTexte(c.sous_domaine)) { err('notions_invalides', fNo, `couvre : étiquette connue et sous_domaine attendus (${JSON.stringify(c)}).`, id); continue; }
            if (![...exInfo.values()].some((x) => x.etiquette === c.etiquette && x.sous_domaine === c.sous_domaine)) avert('notion_sans_exercice', fNo, `couvre ${c.etiquette} / ${c.sous_domaine} : aucun exercice.`, id);
          }
          for (const x of n.exercices) { const e = exInfo.get(x); if (!e) err('notions_invalides', fNo, `exercices : identifiant inconnu « ${x} ».`, id); else if (e.type === 'top_chrono') err('notions_invalides', fNo, `exercices : le top chrono n'est jamais filtré (${x}).`, id); }
        }
      }
    }
  }
  const fIn = parRole.indices[0] && parRole.indices[0].fichier;
  if (fIn && lus[fIn] !== undefined) {
    const d = enTete(fIn, null, FORMATS.indices);
    if (d) {
      if (!estObjet(d.indices) || !Object.keys(d.indices).length) err('indices_invalides', fIn, 'indices : objet non vide attendu (identifiant → 3 textes).');
      else for (const [id, l] of Object.entries(d.indices)) {
        const e = exInfo.get(id); if (!e) { err('indices_invalides', fIn, 'identifiant d\'exercice inconnu.', id); continue; }
        if (!['saisie_nombre', 'saisie_texte', 'qcm', 'vrai_faux'].includes(e.type)) { err('indices_invalides', fIn, `pas d'indice pour le type ${e.type}.`, id); continue; }
        if (!Array.isArray(l) || l.length !== 3 || l.some((t) => !estTexte(t))) { err('indices_invalides', fIn, 'exactement trois textes non vides attendus.', id); continue; }
        l.forEach((t, i) => {
          if (t.length > LIMITES.indice_car) err('indices_invalides', fIn, `indice ${i + 1} : ${t.length} caractères (${LIMITES.indice_car} au plus).`, id);
          if (/[×÷−+=]/.test(t)) err('indices_invalides', fIn, `indice ${i + 1} : aucun signe de calcul (× ÷ − + =) permis.`, id);
          verifierTexte(t, fIn, id, `indice ${i + 1}`);
        });
        const ra = new Set();
        for (const r of Array.isArray(e.reponses_acceptees) ? e.reponses_acceptees : []) for (const j of jetonsFuite(r)) ra.add(j);
        for (const c of Array.isArray(e.choix) ? e.choix : []) if (c && c.correct === true) for (const j of jetonsFuite(c.texte)) ra.add(j);
        const ti = jetonsFuite(l.join(' ')); const comm = [...ra].filter((j) => ti.has(j)).sort();
        if (comm.length) avert('indice_fuite', fIn, `jetons « ${comm.join(', ')} » de la réponse aussi dans les indices : à relire.`, id);
      }
    }
  }

  // ---- serie-2h : « Les 3 mots du jour » (décisions PM 378, 402). 6 groupes de 3 mots ; chaque groupe a une étiquette d'anglais et, dans les ensembles, 3 questions de niveau 1 et 3 de niveau 2 ----
  const fMo = parRole.mots_anglais[0] && parRole.mots_anglais[0].fichier;
  if (fMo && lus[fMo] !== undefined) {
    const d = enTete(fMo, null, FORMATS.mots);
    if (d) {
      const liste = Array.isArray(d.groupes) ? d.groupes : null; const ids = new Set();
      if (!liste || !liste.length) err('mots_invalides', fMo, 'groupes : liste non vide attendue.');
      else for (const g of liste) {
        const id = estObjet(g) && estTexte(g.id) ? g.id : null;
        if (!id || !/^G-[A-Z0-9-]{1,20}$/.test(id)) { err('mots_invalides', fMo, 'groupe sans identifiant valide (G-… en majuscules).'); continue; }
        if (ids.has(id)) err('mots_invalides', fMo, 'identifiant de groupe en double.', id); ids.add(id);
        if (!estTexte(g.titre) || g.titre.length > 40) err('mots_invalides', fMo, 'titre : texte de 1 à 40 caractères attendu.', id);
        const et = etiquettes.get(g.etiquette); if (!et || et.domaine !== 'anglais') err('mots_invalides', fMo, `étiquette « ${g.etiquette} » : une étiquette d'anglais connue est attendue.`, id);
        if (!Array.isArray(g.mots) || g.mots.length !== 3) { err('mots_invalides', fMo, 'exactement 3 mots attendus par groupe.', id); continue; }
        for (const w of g.mots) { if (!estObjet(w) || !estTexte(w.en) || !estTexte(w.fr) || w.en.length > 20 || w.fr.length > 24) err('mots_invalides', fMo, 'mot : « en » et « fr » (texte court) attendus.', id); else { verifierTexte(w.en, fMo, id, 'mot anglais'); verifierTexte(w.fr, fMo, id, 'mot français'); if (w.dire_en !== undefined && !estTexte(w.dire_en)) err('mots_invalides', fMo, 'dire_en : texte attendu.', id); } }
        for (const niv of [1, 2]) { const n = [...exInfo.values()].filter((e) => e.etiquette === g.etiquette && e.niveau === niv && e.type === 'qcm').length; if (n !== 3) err('mots_invalides', fMo, `étiquette ${g.etiquette}, niveau ${niv} : ${n} question(s) QCM, 3 attendues.`, id); }
      }
    }
  }

  // ---- serie-2h : mini-leçons (décisions PM 374 à 377, 391 à 395). Une règle, un exemple résolu, un dessin (facultatif), deux questions à trois choix dont un seul bon ----
  const fLe = parRole.lecons[0] && parRole.lecons[0].fichier;
  if (fLe && lus[fLe] !== undefined) {
    const d = enTete(fLe, null, FORMATS.lecons);
    if (d) {
      const codesNotions = new Set(); { const fN = parRole.notions[0] && parRole.notions[0].fichier; const dn = fN && lus[fN] !== undefined ? lus[fN] : null; if (dn && Array.isArray(dn.notions)) for (const n of dn.notions) if (estObjet(n) && estTexte(n.code)) codesNotions.add(n.code); }
      const liste = Array.isArray(d.lecons) ? d.lecons : null; const ids = new Set(); const notionsVues = new Set();
      if (!liste || !liste.length) err('lecons_invalides', fLe, 'lecons : liste non vide attendue.');
      else for (const l of liste) {
        const id = estObjet(l) && estTexte(l.id) ? l.id : null;
        if (!id || !/^LE-[A-Z0-9-]{1,40}$/.test(id)) { err('lecons_invalides', fLe, 'leçon sans identifiant valide (LE-… en majuscules).'); continue; }
        if (ids.has(id)) err('identifiant_double', fLe, 'identifiant de leçon déjà utilisé.', id); ids.add(id);
        const court = (v, max, champ) => { if (!estTexte(v) || v.length > max) err('lecons_invalides', fLe, `${champ} : texte de 1 à ${max} caractères attendu.`, id); else verifierTexte(v, fLe, id, champ); };
        court(l.titre, 40, 'titre'); court(l.regle, 260, 'regle');
        if (!Array.isArray(l.exemple) || l.exemple.length < 2 || l.exemple.length > 5) err('lecons_invalides', fLe, 'exemple : 2 à 5 lignes attendues.', id); else for (const x of l.exemple) court(x, 120, 'exemple');
        if (l.dessin !== undefined && l.dessin !== null) { if (!/^[a-z0-9-]+\.svg$/.test(String(l.dessin))) err('lecons_invalides', fLe, 'dessin : nom de fichier .svg attendu.', id); if (!estTexte(l.texte_alternatif)) err('lecons_invalides', fLe, 'texte_alternatif : obligatoire avec un dessin.', id); else court(l.texte_alternatif, 200, 'texte_alternatif'); }
        if (!estTexte(l.notion) || (codesNotions.size && !codesNotions.has(l.notion))) err('lecons_invalides', fLe, `notion « ${l.notion} » : code de notion connu attendu.`, id); else { if (notionsVues.has(l.notion)) err('lecons_invalides', fLe, 'deux leçons pour la même notion.', id); notionsVues.add(l.notion); }
        if (!Array.isArray(l.questions) || l.questions.length !== 2) { err('lecons_invalides', fLe, 'exactement 2 questions attendues.', id); continue; }
        for (const q of l.questions) {
          court(q.consigne, 120, 'consigne'); court(q.explication, 160, 'explication');
          if (!Array.isArray(q.choix) || q.choix.length !== 3) { err('lecons_invalides', fLe, 'question : exactement 3 choix attendus.', id); continue; }
          if (new Set(q.choix.map((c) => c && c.id)).size !== 3 || q.choix.filter((c) => c && c.correct === true).length !== 1) err('lecons_invalides', fLe, 'question : 3 identifiants différents et un seul bon choix.', id);
          for (const c of q.choix) court(c && c.texte, 60, 'choix');
        }
      }
    }
  }
  // ---- Règles d'ensemble de contenu ----
  if (nbVF > 0) {
    if (nbVF / Math.max(1, nbCorriges) > LIMITES.vf_part_max) avert('vrai_faux_trop_frequent', null, `vrai ou faux = ${nbVF} sur ${nbCorriges} exercices corrigés (> ${LIMITES.vf_part_max * 100} %).`);
    if (nbVF >= 4 && (vfVrai === 0 || vfVrai === nbVF)) avert('vrai_faux_desequilibre', null, 'toutes les réponses attendues des vrai ou faux sont identiques.');
  }
  for (const [cle, n] of comptesEtNiveau) if (n < 3) avert('stock_etiquette', null, `étiquette/niveau ${cle} : ${n} exercice(s) corrigé(s) seulement (3 au moins recommandés).`);
  return rendre();
}

