// mesures.js : mesures du prototype (temps, touches, corrections, anomalies). Fonctions pures : le temps est injecté.
// Rien n'est enregistré : tout reste à l'écran. Sert au test de Haytam sur l'iPad.
import { motsFraction } from './mots.js';
import { VERBES, normaliserTexte } from './verbes.js';

// Cibles : fractions variées (chiffres seuls, dénominateur à 2 chiffres, numérateur à 2 chiffres, les deux), nombres d'1 et 2 chiffres.
export function tirerCibles(mode, rng, n = 10) {
  const entier = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const vus = new Set(); const res = [];
  const ajouter = (valeur, extra) => { if (vus.has(valeur)) return false; vus.add(valeur); res.push({ valeur, ...extra }); return true; };
  const gabarits = mode === 'fraction'
    ? [[1, 9, 2, 9], [1, 9, 2, 9], [1, 9, 2, 9], [1, 9, 2, 9], [1, 9, 10, 12], [1, 9, 10, 12], [1, 9, 10, 12], [10, 15, 2, 9], [10, 15, 2, 9], [10, 15, 10, 12]]
    : [[1, 9], [1, 9], [1, 9], [1, 9], [10, 99], [10, 99], [10, 99], [10, 99], [10, 99], [10, 99]];
  for (let i = 0; i < n; i++) {
    const g = gabarits[i % gabarits.length];
    for (let essai = 0; essai < 200; essai++) {
      if (mode === 'fraction') { const a = entier(g[0], g[1]); const b = entier(g[2], g[3]); if (a === b) continue; if (ajouter(`${a}/${b}`, { num: a, den: b, affichage: i % 2 === 0 ? 'empile' : 'mots' })) break; }
      else { const a = entier(g[0], g[1]); if (ajouter(String(a), { num: a, affichage: 'chiffres' })) break; }
    }
  }
  for (const c of res) if (c.affichage === 'mots') c.mots = motsFraction(c.num, c.den);
  // l'ordre du tirage est celui des gabarits : on le mélange (Fisher-Yates) pour ne pas finir toujours par les plus longues
  for (let i = res.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [res[i], res[j]] = [res[j], res[i]]; }
  return res;
}

// Épreuve « texte » : les 5 verbes réels, dans un ordre mélangé.
export function tirerVerbes(rng) {
  const res = VERBES.map((v) => ({ ...v, affichage: 'texte' }));
  for (let i = res.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [res[i], res[j]] = [res[j], res[i]]; }
  return res;
}

export function creerSession({ mode, options = {}, cibles }) {
  return { mode, options, cibles, courante: -1, resultats: [], diag: { multidoigts: 0, selections: 0, menus_contextuels: 0, zoom_max: 1, pointeurs_perdus: 0 } };
}
export function demarrerCible(s, t) {
  s.courante += 1;
  s.cur = { debut: t, touches: 0, ignorees: 0, effacements: 0, cases: 0, valider_refuse: 0, tentatives: 0, chiffres: 0, corrections: 0 };
  return s.cibles[s.courante];
}
const EFFETS_EFFACEMENT = ['efface', 'retour_numerateur'];
// kind : 'chiffre' | 'effacer' | 'barre' | 'case' ; effet : valeur renvoyée par appliquer().
export function touche(s, kind, effet) {
  const c = s.cur; c.touches += 1;
  if (String(effet).startsWith('ignore')) c.ignorees += 1;
  if (kind === 'effacer' && EFFETS_EFFACEMENT.includes(effet)) c.effacements += 1;
  if (kind === 'case' && effet === 'bascule_direct') c.cases += 1;
  if (kind === 'chiffre' && !String(effet).startsWith('ignore')) c.chiffres += 1;
}
// Épreuve texte : une suppression de caractère dans le champ = une correction.
export const correction = (s) => { s.cur.corrections += 1; };
// Case de Haytam après chaque cible réussie : 'oui' | 'non' | 'absente' (barre de prédiction pas affichée).
export function notePrediction(s, v) {
  if (!['oui', 'non', 'absente'].includes(v)) throw new Error('prediction inconnue');
  s.resultats[s.resultats.length - 1].prediction = v;
}
export const validerRefuse = (s) => { s.cur.valider_refuse += 1; };
// Renvoie { juste, fini } ; à la 1re réponse juste, la cible est terminée.
export function valider(s, valeurSaisie, t) {
  const c = s.cur; c.tentatives += 1;
  const cibleCourante = s.cibles[s.courante];
  const juste = s.mode === 'texte' ? normaliserTexte(valeurSaisie) === normaliserTexte(cibleCourante.valeur) : valeurSaisie === cibleCourante.valeur;
  if (juste) { s.resultats.push({ cible: s.cibles[s.courante].valeur, duree_ms: t - c.debut, ...c }); delete s.cur; }
  return { juste, fini: juste && s.resultats.length === s.cibles.length };
}
const somme = (a, f) => a.reduce((x, y) => x + f(y), 0);
const mediane = (a) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
export function resume(s) {
  const r = s.resultats; const d = r.map((x) => x.duree_ms);
  return {
    mode: s.mode, cibles: s.cibles.length, reussies: r.length,
    tentatives: somme(r, (x) => x.tentatives), touches: somme(r, (x) => x.touches), ignorees: somme(r, (x) => x.ignorees),
    effacements: somme(r, (x) => x.effacements), cases: somme(r, (x) => x.cases), valider_refuse: somme(r, (x) => x.valider_refuse),
    duree_moyenne_ms: r.length ? somme(r, (x) => x.duree_ms) / r.length : 0, duree_mediane_ms: mediane(d), duree_max_ms: d.length ? Math.max(...d) : 0,
    cibles_avec_erreur: r.filter((x) => x.tentatives > 1).length, corrections: somme(r, (x) => x.corrections || 0),
    prediction: { oui: r.filter((x) => x.prediction === 'oui').length, non: r.filter((x) => x.prediction === 'non').length, absente: r.filter((x) => x.prediction === 'absente').length, non_notee: r.filter((x) => !x.prediction).length }, diag: { ...s.diag }
  };
}
const sec = (ms) => (ms / 1000).toFixed(1).replace('.', ',') + ' s';
const NOM_MODE = { fraction: 'fractions', nombre: 'nombres', texte: 'texte, clavier système' };
function texteResumeTexte(s, env, m) {
  const L = [];
  L.push(`Prototype clavier 4b-1b (${NOM_MODE.texte}), ${env.date}`);
  L.push(`Écran : fenêtre ${env.largeur} x ${env.hauteur}, ${env.orientation}, ratio ${env.ratio}, tactile ${env.tactile ? 'oui' : 'non'}, application installée : ${env.installee ? 'oui' : 'non'}`);
  L.push(`Verbes réussis : ${m.reussies} sur ${m.cibles} ; tentatives : ${m.tentatives} (verbes avec au moins une erreur : ${m.cibles_avec_erreur})`);
  L.push(`Temps par verbe : moyenne ${sec(m.duree_moyenne_ms)}, médiane ${sec(m.duree_mediane_ms)}, maximum ${sec(m.duree_max_ms)} (le temps de la case « prédiction » n'est pas compté)`);
  L.push(`Corrections (caractères supprimés) : ${m.corrections} ; « Valider » appuyé champ vide : ${m.valider_refuse}`);
  L.push(`Barre de prédiction proposait la bonne forme : oui ${m.prediction.oui}, non ${m.prediction.non}, barre absente ${m.prediction.absente}, non notée ${m.prediction.non_notee}`);
  L.push(`Anomalies : appuis à plusieurs doigts ${m.diag.multidoigts} ; sélections de texte ${m.diag.selections} ; menus contextuels ${m.diag.menus_contextuels} ; zoom maximal ${m.diag.zoom_max.toFixed(2)} ; touches perdues ${m.diag.pointeurs_perdus}`);
  L.push('Détail :');
  s.resultats.forEach((x, i) => L.push(`  ${i + 1}. ${x.cible} : ${sec(x.duree_ms)}, ${x.corrections} correction(s), ${x.tentatives} tentative(s), prédiction : ${x.prediction || 'non notée'}`));
  return L.join('\n');
}
export function texteResume(s, env) {
  const m = resume(s);
  if (s.mode === 'texte') return texteResumeTexte(s, env, m);
  const L = [];
  L.push(`Prototype clavier 4b-1b (${NOM_MODE[s.mode]}), ${env.date}`);
  L.push(`Écran : fenêtre ${env.largeur} x ${env.hauteur}, ${env.orientation}, ratio ${env.ratio}, tactile ${env.tactile ? 'oui' : 'non'}, application installée : ${env.installee ? 'oui' : 'non'}`);
  L.push(`Réglages : déclenchement « ${s.options.declenchement} », touches ${s.options.touche} pt${s.mode === 'fraction' ? `, touche barre « ${s.options.barre || '↓'} »` : ''}`);
  L.push(`Cibles réussies : ${m.reussies} sur ${m.cibles} ; tentatives : ${m.tentatives} (cibles avec au moins une erreur : ${m.cibles_avec_erreur})`);
  L.push(`Temps par cible : moyenne ${sec(m.duree_moyenne_ms)}, médiane ${sec(m.duree_mediane_ms)}, maximum ${sec(m.duree_max_ms)}`);
  L.push(`Appuis : ${m.touches} (dont ignorés par le clavier : ${m.ignorees}) ; effacements : ${m.effacements} ; changements de case par appui direct : ${m.cases} ; « Valider » appuyé trop tôt : ${m.valider_refuse}`);
  L.push(`Anomalies : appuis à plusieurs doigts ${m.diag.multidoigts} ; sélections de texte ${m.diag.selections} ; menus contextuels ${m.diag.menus_contextuels} ; zoom maximal ${m.diag.zoom_max.toFixed(2)} ; touches perdues ${m.diag.pointeurs_perdus}`);
  L.push('Détail :');
  s.resultats.forEach((x, i) => L.push(`  ${i + 1}. ${x.cible} : ${sec(x.duree_ms)}, ${x.touches} appuis, ${x.effacements} effacement(s), ${x.tentatives} tentative(s)${x.valider_refuse ? `, Valider trop tôt ${x.valider_refuse} fois` : ''}`));
  return L.join('\n');
}
