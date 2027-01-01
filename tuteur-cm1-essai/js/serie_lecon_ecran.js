// serie_lecon_ecran.js : serie-2h, écrans d'une mini-leçon (décisions PM 374 à 377). Texte brut uniquement (textContent), aucun style en ligne, jamais de rouge, aucun compte à rebours, aucun bouton bloqué.
import { el } from './composants.js';
import { typo } from './messages.js';
import { creerAleatoire } from './serie_generateur.mjs';
import { TEXTES_ENFANT } from './serie_textes.js';

const DOSSIER_DESSINS = './contenu/series/lecons_dessins/';
export const corpsDeLecon = (lecon) => {
  const noeuds = [el('h1', { id: 'titre-lecon', texte: typo(lecon.titre) }), el('h2', { classe: 'lecon-retenir', texte: TEXTES_ENFANT.lecon_retenir }), el('p', { classe: 'grand', id: 'lecon-regle', texte: typo(lecon.regle) })];
  if (lecon.dessin) noeuds.push(el('img', { classe: 'lecon-dessin', id: 'lecon-dessin', src: DOSSIER_DESSINS + lecon.dessin, alt: lecon.texte_alternatif || '' }));
  const etapes = el('ol', { classe: 'lecon-exemple', id: 'lecon-exemple' }); for (const t of lecon.exemple) etapes.append(el('li', { texte: typo(t) }));
  noeuds.push(el('h2', { classe: 'lecon-retenir', texte: TEXTES_ENFANT.lecon_exemple }), etapes);
  return noeuds;
};
// Les 3 choix d'une question, dans un ordre mélangé mais stable pour cette séance (la bonne réponse n'est pas toujours la première).
export const choixMelanges = (question, graine) => { const rnd = creerAleatoire(graine); const l = question.choix.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };

// Leçon complète dans la séance : règle puis « J'ai compris », puis deux questions (un seul essai, explication après chaque réponse). surFin({ lu_ms, reponses: [bool, bool] }).
export function montrerMiniLecon({ lecon, graine, horloge, ecran, gros, note = () => {}, surFin }) {
  const debut = horloge.maintenant();
  const questions = (lu_ms) => {
    const reponses = [];
    const poser = (k) => {
      const q = lecon.questions[k]; const retour = el('p', { classe: 'retour retour-serie', id: 'lecon-retour', role: 'status', 'aria-live': 'polite' }); const suite = el('div', { classe: 'colonne' });
      const boutons = choixMelanges(q, `${graine}|${lecon.id}|${k}`).map((c) => el('button', { type: 'button', classe: 'btn choix', 'data-lecon-choix': c.id, texte: typo(c.texte) }));
      let repondu = false;
      for (const b of boutons) b.addEventListener('click', () => {
        if (repondu) return; repondu = true; note(); const c = q.choix.find((x) => x.id === b.getAttribute('data-lecon-choix')); const juste = c.correct === true; reponses.push(juste);
        retour.textContent = typo(`${juste ? `${TEXTES_ENFANT.juste} ` : ''}${q.explication}`); retour.className = `retour retour-serie ${juste ? 'juste' : 'neutre'}`;
        for (const x of boutons) x.setAttribute('aria-disabled', 'true'); b.classList.add('choisi');
        suite.append(gros(k === 0 ? TEXTES_ENFANT.suivant : TEXTES_ENFANT.continuer, () => { if (k === 0) poser(1); else surFin({ lu_ms, reponses }); }, { id: 'lecon-suite' }));
      });
      ecran(el('p', { classe: 'aide', id: 'lecon-numero', texte: TEXTES_ENFANT.lecon_question(k + 1) }), el('h1', { id: 'lecon-consigne', texte: typo(q.consigne) }), el('div', { classe: 'colonne choix-lecon' }, ...boutons), retour, suite);
    };
    poser(0);
  };
  ecran(...corpsDeLecon(lecon), gros(TEXTES_ENFANT.lecon_compris, () => { note(); questions(Math.min(600000, Math.max(0, horloge.maintenant() - debut))); }, { id: 'lecon-compris' }));
}

// « Revoir la leçon » : la leçon seule, par-dessus l'exercice, sans questions ; « Retour à l'exercice » la referme.
export function ouvrirRevoirLecon({ lecon, racine, gros, note = () => {} }) {
  const fond = el('div', { classe: 'lecon-relecture', id: 'lecon-revoir', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'titre-lecon' }, ...corpsDeLecon(lecon));
  fond.append(gros(TEXTES_ENFANT.lecon_retour, () => { note(); fond.remove(); }, { id: 'lecon-retour-exercice' }));
  racine.append(fond); return fond;
}
