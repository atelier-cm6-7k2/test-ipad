// bilan_niveau.mjs : « Bilan de niveau » du parent (serie-2g, décisions PM 276 à 288). Fonctions PURES : ni DOM, ni horloge, ni base.
//  - Une ligne par matière (maths, français, logique, anglais), une colonne par niveau ; le niveau est celui de l'EXERCICE JOUÉ (pas du réglage).
//  - Une case = les 20 dernières réponses comptées de la case ; moins de 10 : « Pas assez de réponses ». Seuils : 80 % et 50 % (avis de l'expert, aucune source ne les fixe).
//  - NE COMPTENT PAS : vrai ou faux, exercices refaits, réponses notées « Énoncé pas clair », top chrono, missions, parcours d'essai, exercices supprimés ou dont la correction a changé.
//  - Passé : dans le total, pas dans les justes. Juste avec 0, 1 ou 2 indices : juste. Juste avec le 3e : dans le total, pas dans les justes.
//  - « dont avec aide » : réponses justes avec 2 ou 3 indices (affiché seulement s'il y en a).
//  - Conseil (un par matière, pour le niveau le plus joué des trois dernières semaines) : on évalue la case à chaque bloc de 10 réponses nouvelles, sur les 20 dernières.
//    Deux évaluations de suite à 80 % ou plus, sur au moins 3 jours différents : monter. Deux de suite sous 50 % : descendre. Sinon : garder. Pas de conseil avant deux évaluations.
//  - Leçon à revoir : au plus une par matière, la plus faible des leçons (notions) qui ont au moins 5 réponses parmi les 20 dernières de la matière et moins de 50 % de justes.
//  - Aucune note sur 20, aucune moyenne, aucune comparaison. Jamais côté enfant, jamais dans le fichier partagé, rien de nouveau dans la sauvegarde (tout est calculé).
import { construireCompteRendu } from './compte_rendu.mjs';
import { indexerNotions } from './serie_notions.mjs';

export const MATIERES = Object.freeze(['maths', 'francais', 'logique', 'anglais']);
export const NOMS_MATIERES = Object.freeze({ maths: 'Mathématiques', francais: 'Français', logique: 'Logique', anglais: 'Anglais' });
export const NIVEAUX_BILAN = Object.freeze([1, 2, 3]);
export const FENETRE = 20;          // réponses regardées par case
export const MINIMUM = 10;          // en dessous : pas assez de réponses
export const BLOC = 10;             // une évaluation tous les 10 réponses nouvelles
export const SEUIL_BIEN = 80;       // % : « Bien réussi »
export const SEUIL_REPRENDRE = 50;  // % : en dessous, « À reprendre »
export const JOURS_POUR_MONTER = 3;
export const JOURS_RECENTS = 21;    // « les trois dernières semaines », jour civil local, aujourd'hui compris
export const REPONSES_LECON = 5;

// Mots et phrases (décisions 282, 284, 285 ; phrases d'aide : § 7 de l'avis de l'expert). Sans rouge, sans note.
export const MOTS_BILAN = Object.freeze({ bien: 'Bien réussi', consolider: 'À consolider', reprendre: 'À reprendre', peu: 'Pas assez de réponses' });
export const PHRASES_AIDE = Object.freeze({
  bien: 'Les réponses justes sont régulières à ce niveau. Vous pouvez essayer le niveau suivant pendant une séance.',
  consolider: 'Beaucoup de réponses sont justes, mais pas encore à chaque fois. Gardez ce niveau et laissez un peu de temps. Les QCM peuvent être réussis par chance.',
  reprendre: 'Ce niveau est encore difficile en ce moment. Revenez au niveau d’avant, ou refaites avec votre enfant les exercices ratés.',
  peu: 'Il faut au moins 10 réponses sur ce niveau pour donner un repère.' });
export const PHRASE_LIMITE = 'Un repère sur les exercices de l’application, pas une évaluation scolaire.';
export const CONSEILS = Object.freeze({
  monter: 'Vous pouvez essayer le niveau suivant pendant une séance.',
  monter_haut: 'Le niveau le plus haut est bien réussi.',
  descendre: 'Revenez au niveau d’avant, ou refaites avec votre enfant les exercices ratés.',
  descendre_bas: 'Refaites avec votre enfant les exercices ratés.',
  garder: 'Gardez ce niveau.' });
export const texteLecon = (libelle) => `À revoir : ${libelle}`;

// Couleurs du bilan, POUR LE PARENT SEULEMENT. Pas de rouge. Vert et gris-bleu : ceux du compte rendu (serie-2f). Orange doux pour « À consolider ». Contraste texte / fond ≥ 4,5 (vérifié par test).
export const COULEURS_BILAN = Object.freeze({
  bien: Object.freeze({ texte: '#14532d', fond: '#dcf2e3', trait: '#2e8b57' }),
  consolider: Object.freeze({ texte: '#6b3a00', fond: '#fdebd3', trait: '#d9822b' }),
  reprendre: Object.freeze({ texte: '#34495e', fond: '#e3eaf1', trait: '#6b8299' }),
  peu: Object.freeze({ texte: '#44596b', fond: '#f1f4f7', trait: '#9fb0bd' }) });

const jours = (d) => { const [a, m, j] = d.split('-').map(Number); return Math.floor(Date.UTC(a, m - 1, j) / 86400000); };

// Réponses qui comptent dans le bilan, dans l'ordre où elles ont été données.
// Chaque réponse : { matiere, niveau, date, juste (compte dans les justes), aide (juste avec 2 ou 3 indices), exercice, etiquette }.
export function reponsesDuBilan(seances, ctx, notes = {}) {
  const sortie = [];
  for (const s of [...seances].sort((a, b) => a.debut_ms - b.debut_ms)) {
    if (!s || s.mode === 'essai' || !s.date || !Array.isArray(s.emplacements)) continue;
    for (const l of construireCompteRendu(s, ctx).lignes) {
      if (l.genre !== 'exercice') continue;                           // top chrono et missions ne comptent pas
      if (l.refait || l.modifie) continue;                            // exercice refait ; exercice supprimé ou dont la correction a changé
      if (!l.copie || l.copie.type === 'vrai_faux') continue;         // vrai ou faux : trop de chance
      if (!MATIERES.includes(l.domaine) || !NIVEAUX_BILAN.includes(l.niveau)) continue;       // la culture et tout ce qui n'a ni matière ni niveau n'entrent jamais ici
      const n = notes[l.id_note]; if (n && n.etat === 'pas_clair') continue;   // « Énoncé pas clair » : ne compte pas
      const indices = l.indices || 0;
      const juste = l.statut === 'juste' && indices <= 2;
      sortie.push({ matiere: l.domaine, niveau: l.niveau, date: s.date, juste, aide: l.statut === 'juste' && indices >= 2, exercice: l.exercice_id, etiquette: l.etiquette });
    }
  }
  return sortie;
}

// Mot d'une case d'après le nombre de justes sur le total. Comparaisons exactes (entiers), jamais d'arrondi : 79 % reste « À consolider », 80 % est « Bien réussi ».
export function motDe(justes, total) {
  if (total < MINIMUM) return 'peu';
  if (justes * 100 >= SEUIL_BIEN * total) return 'bien';
  if (justes * 100 >= SEUIL_REPRENDRE * total) return 'consolider';
  return 'reprendre';
}

// Une case : { niveau, total, justes, aide, mot } sur les 20 dernières réponses (liste chronologique).
export function evaluerCase(reps, niveau) {
  const f = reps.slice(-FENETRE); const justes = f.filter((r) => r.juste).length;
  return { niveau, total: f.length, justes, aide: f.filter((r) => r.aide).length, mot: motDe(justes, f.length), reponses_totales: reps.length };
}

// Conseil d'une case : 'monter' | 'garder' | 'descendre' | null (pas encore deux évaluations). Pas de dépendance à l'horloge.
export function conseilDeCase(reps) {
  const m = Math.floor(reps.length / BLOC); if (m < 2) return null;
  const evalue = (k) => { const fin = k * BLOC; const f = reps.slice(Math.max(0, fin - FENETRE), fin); const justes = f.filter((r) => r.juste).length; return motDe(justes, f.length); };
  const e1 = evalue(m - 1); const e2 = evalue(m);
  if (e1 === 'bien' && e2 === 'bien') {
    const concernees = reps.slice(Math.max(0, m * BLOC - FENETRE - BLOC), m * BLOC);        // les réponses des deux évaluations
    return new Set(concernees.map((r) => r.date)).size >= JOURS_POUR_MONTER ? 'monter' : 'garder';
  }
  if (e1 === 'reprendre' && e2 === 'reprendre') return 'descendre';
  return 'garder';
}
export function texteConseil(code, niveau) {
  if (code === 'monter') return niveau >= 3 ? CONSEILS.monter_haut : CONSEILS.monter;
  if (code === 'descendre') return niveau <= 1 ? CONSEILS.descendre_bas : CONSEILS.descendre;
  return CONSEILS.garder;
}

// Niveau le plus joué des trois dernières semaines ; égalité : celui dont la dernière réponse est la plus récente. Aucune réponse récente : null.
export function niveauLePlusJoue(reps, aujourdhui) {
  const auj = jours(aujourdhui); const compte = new Map();
  reps.forEach((r, i) => { const age = auj - jours(r.date); if (age < 0 || age >= JOURS_RECENTS) return; const x = compte.get(r.niveau) || { n: 0, dernier: -1 }; x.n++; x.dernier = i; compte.set(r.niveau, x); });
  let meilleur = null; for (const [niveau, x] of compte) if (!meilleur || x.n > meilleur.n || (x.n === meilleur.n && x.dernier > meilleur.dernier)) meilleur = { niveau, ...x };
  return meilleur ? meilleur.niveau : null;
}

// Leçon à revoir d'une matière : parmi les 20 dernières réponses de la matière, la leçon la plus faible qui a au moins 5 réponses et moins de 50 % de justes.
// Une réponse compte pour chacune des leçons qui couvrent son exercice. Égalité : plus de réponses, puis ordre des codes.
export function leconARevoir(repsMatiere, { notions = [], ensembles = {} } = {}) {
  if (!notions.length) return null;
  const parExercice = indexerNotions(notions, ensembles).parExercice; const comptes = new Map();
  for (const r of repsMatiere.slice(-FENETRE)) for (const code of parExercice.get(r.exercice) || []) { const x = comptes.get(code) || { total: 0, justes: 0 }; x.total++; if (r.juste) x.justes++; comptes.set(code, x); }
  const candidats = [...comptes].filter(([, x]) => x.total >= REPONSES_LECON && x.justes * 100 < SEUIL_REPRENDRE * x.total).map(([code, x]) => ({ code, ...x }));
  candidats.sort((a, b) => (a.justes * b.total) - (b.justes * a.total) || b.total - a.total || (a.code < b.code ? -1 : 1));
  if (!candidats.length) return null;
  const n = notions.find((x) => x.code === candidats[0].code); return { code: candidats[0].code, libelle: n ? n.libelle : candidats[0].code, justes: candidats[0].justes, total: candidats[0].total };
}

// Bilan complet. `seances` : séances de la série (toutes). ctx : { exercices, textes, etiquettes } ; contenu : { notions, ensembles }.
export function construireBilan(seances, ctx, contenu, aujourdhui, notes = {}) {
  const reps = reponsesDuBilan(seances, ctx, notes);
  const matieres = MATIERES.map((matiere) => {
    const deLaMatiere = reps.filter((r) => r.matiere === matiere);
    const cases = NIVEAUX_BILAN.map((niveau) => evaluerCase(deLaMatiere.filter((r) => r.niveau === niveau), niveau));
    const niveauConseil = niveauLePlusJoue(deLaMatiere, aujourdhui); let conseil = null;
    if (niveauConseil !== null) { const code = conseilDeCase(deLaMatiere.filter((r) => r.niveau === niveauConseil)); if (code) conseil = { niveau: niveauConseil, code, texte: texteConseil(code, niveauConseil) }; }
    return { matiere, nom: NOMS_MATIERES[matiere], cases, conseil, lecon: leconARevoir(deLaMatiere, contenu), reponses: deLaMatiere.length };
  });
  return { matieres, reponses: reps.length };
}
