// serie_chrono.js : le top chrono de la série. 12 calculs (générés par un générateur à graine enregistrée), un par écran, au clavier de l'écran (3 chiffres au plus).
// Règles (décisions PM 27, 30 ; cadrage expert) : le chrono compte vers le HAUT, il est FACULTATIF (« Pas aujourd'hui »), il ne dit jamais « faux » : aucune correction n'est montrée
// pendant le top chrono, et l'enfant ne voit jamais le nombre d'erreurs. Le temps n'est montré qu'à la fin ; pendant le top chrono seulement si le parent l'a permis, et jamais lu par VoiceOver
// (aria-hidden, aucune région vivante). Le temps est un temps ÉCOULÉ, moins le temps où la page était masquée (veille de l'iPad, autre application).
import { el, creerClavier, brancher, illustration } from './composants.js';
import { enumererGenerateur, tirerSerie } from './serie_generateur.mjs';
import { typo } from './messages.js';
import { TEXTES_ENFANT } from './serie_textes.js';

// options : { etape: { generateur_id, graine }, generateurs: Map, reglages, horloge, visible, surInteraction(ms), surFin(bilan), documentRef }
// bilan : { saute, temps_ms, operations: [{ cle, affichage, reponse, donnee, juste }], repondues, erreurs }
export function creerTopChrono({ etape, generateurs, reglages, horloge, visible = false, surInteraction, surFin, documentRef = globalThis.document }) {
  const gen = generateurs.get(etape.generateur_id);
  const serie = tirerSerie(enumererGenerateur(gen, generateurs), etape.graine);
  const operations = serie.operations; const n = operations.length;
  const racine = el('section', { classe: `exercice serie chrono f-${reglages.police}`, 'data-chrono': gen.id });
  const note = () => { if (surInteraction) surInteraction(horloge.maintenant()); };
  let termine = false; let debut_ms = null; let pause_ms = 0; let masque_depuis = null; let minuteur = null;
  const donnees = []; let debut_calcul = null;   // serie-2c : temps passé sur chaque calcul (compte rendu du parent)

  const vider = () => { while (racine.firstChild) racine.removeChild(racine.firstChild); };
  const bouton = (texte, classe, fn, id) => { const b = el('button', { type: 'button', classe: `btn ${classe || ''}`.trim(), id }); b.textContent = texte; brancher(b, fn, reglages.declenchement); return b; };
  const ecoule = () => Math.max(0, horloge.maintenant() - debut_ms - pause_ms - (masque_depuis !== null ? horloge.maintenant() - masque_depuis : 0));

  const visibilite = () => {
    if (debut_ms === null || termine) return;
    if (documentRef.hidden) { if (masque_depuis === null) masque_depuis = horloge.maintenant(); }
    else if (masque_depuis !== null) { pause_ms += horloge.maintenant() - masque_depuis; masque_depuis = null; }
  };
  documentRef.addEventListener('visibilitychange', visibilite);
  const nettoyer = () => { if (minuteur) { clearInterval(minuteur); minuteur = null; } documentRef.removeEventListener('visibilitychange', visibilite); };

  function conclure(saute) {
    if (termine) return; termine = true; const temps_ms = saute ? 0 : ecoule(); nettoyer(); note();
    const repondues = donnees.filter((d) => d.donnee !== null).length;
    const erreurs = donnees.filter((d) => d.donnee !== null && !d.juste).length;
    if (surFin) surFin({ saute, temps_ms, operations: donnees, repondues, erreurs });
  }

  const passage = (oui) => { racine.className = oui ? `ecran-enfant chrono-intro f-${reglages.police}` : `exercice serie chrono f-${reglages.police}`; const b = documentRef && documentRef.body; if (b && b.classList) { if (oui) b.classList.remove('en-exercice'); else b.classList.add('en-exercice'); } };   // l'introduction est un écran de passage (centré, décor possible) ; les calculs sont des écrans d'exercice
  function accueil() {
    vider(); passage(true);
    racine.append(illustration('chrono-introduction'), el('h1', { id: 'titre-chrono', texte: TEXTES_ENFANT.chrono_titre }), el('p', { classe: 'grand', texte: typo(TEXTES_ENFANT.chrono_intro) }),
      el('div', { classe: 'colonne' }, bouton(TEXTES_ENFANT.commencer, '', () => { debut_ms = horloge.maintenant(); note(); calcul(0); }, 'commencer-chrono'), bouton(TEXTES_ENFANT.chrono_pas_aujourdhui, 'sec', () => conclure(true), 'sauter-chrono')));
  }

  function calcul(i) {
    if (i >= n) return conclure(false);
    vider(); passage(false); const op = operations[i]; debut_calcul = horloge.maintenant();
    const compteur = el('p', { classe: 'aide', id: 'compteur-chrono', texte: TEXTES_ENFANT.chrono_compteur(i + 1, n) });
    const affichage = el('p', { classe: 'operation-chrono', id: 'operation-chrono', texte: typo(op.affichage) });
    const info = el('p', { classe: 'retour retour-serie info', role: 'status' });
    let saisie;
    const valider = bouton(TEXTES_ENFANT.valider, 'valider', () => { if (!saisie.complet()) { info.textContent = TEXTES_ENFANT.chrono_reponse_vide; note(); return; } enregistrer(i, op, Number(saisie.valeur())); }, 'valider-chrono');
    saisie = creerClavier({ mode: 'nombre', reglages, chiffresMax: 3, surChange: () => { if (saisie) { valider.setAttribute('aria-disabled', saisie.complet() ? 'false' : 'true'); note(); } } });
    valider.setAttribute('aria-disabled', 'true');
    const passe = bouton(TEXTES_ENFANT.je_passe, 'sec passe', () => enregistrer(i, op, null), 'passer-chrono');
    const haut = [compteur];
    if (visible) { const t = el('p', { classe: 'temps-chrono', id: 'temps-chrono', 'aria-hidden': 'true' }); const maj = () => { const s = Math.floor(ecoule() / 1000); t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }; maj(); if (minuteur) clearInterval(minuteur); minuteur = setInterval(maj, 500); haut.push(t); }
    else if (minuteur) { clearInterval(minuteur); minuteur = null; }
    racine.append(...haut, affichage, info, el('div', { classe: 'reponse' }, saisie.noeud, el('div', { classe: 'actions' }, valider, passe)));
  }

  function enregistrer(i, op, donnee) {
    if (termine) return;
    donnees.push({ cle: op.cle, affichage: op.affichage, reponse: op.reponse, donnee, juste: donnee === null ? null : donnee === op.reponse, temps_ms: debut_calcul === null ? null : Math.max(0, horloge.maintenant() - debut_calcul) });
    note(); calcul(i + 1);
  }

  accueil();
  return { noeud: racine, graine: serie.graine, operations, arreter: nettoyer };
}
