// clavier_lettres.js : serie-2h, étape 4 (décisions PM 384, 404). Clavier AZERTY dessiné par l'application pour les champs de texte de l'ENFANT (série et tuteur) :
// pas de micro, pas de suggestions, le clavier de l'iPad ne s'ouvre pas (le champ porte inputmode="none"). Lettres, accents français, apostrophe, trait d'union, espace, effacer.
// Un clavier physique marche toujours (le champ garde le focus et reçoit ses touches comme avant). Les champs du parent ne changent pas. Aucun style en ligne.
import { el, brancher } from './composants.js';

export const APOSTROPHE = '\'';      // la même que celle d'un clavier physique ; la comparaison des réponses reste celle d'aujourd'hui
export const RANGEES_LETTRES = Object.freeze([
  ['a', 'z', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['q', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'm'],
  ['w', 'x', 'c', 'v', 'b', 'n'],                              // + « effacer » (4 colonnes)
  ['é', 'è', 'ê', 'ë', 'à', 'â', 'î', 'ï', 'ô', 'û'],
  ['ù', 'ç', 'œ'],                                             // + apostrophe, trait d'union, espace (5 colonnes) : toujours 10 colonnes, à toutes les largeurs
]);
export const TOUCHES_SPECIALES = Object.freeze({ apostrophe: APOSTROPHE, trait: '-', espace: ' ' });
export const NOMS_TOUCHES = Object.freeze({ [APOSTROPHE]: 'apostrophe', '-': 'trait d’union', ' ': 'espace', effacer: 'Effacer', œ: 'œ' });

// Insère `texte` à la position du curseur (ou remplace la sélection) ; `effacer` retire la sélection ou le caractère avant le curseur. Renvoie la nouvelle valeur.
export function modifierChamp(champ, { texte = null, effacer = false } = {}) {
  const v = champ.value; let d = Number.isInteger(champ.selectionStart) ? champ.selectionStart : v.length; let f = Number.isInteger(champ.selectionEnd) ? champ.selectionEnd : v.length;
  if (effacer) { if (d === f) d = Math.max(0, d - 1); champ.value = v.slice(0, d) + v.slice(f); }
  else { champ.value = v.slice(0, d) + texte + v.slice(f); d += String(texte).length; }
  if (champ.setSelectionRange) { try { champ.setSelectionRange(d, d); } catch (_) { /* champ non texte */ } }
  return champ.value;
}

export function creerClavierLettres({ champ, surChange = () => {}, declenchement = 'relachement', maxLongueur = 60 }) {
  const racine = el('div', { classe: 'clavier-lettres', id: 'clavier-lettres', role: 'group', 'aria-label': 'Clavier de lettres' });
  const signaler = (type, donnee) => { try { champ.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: type, data: donnee || null })); } catch (_) { surChange(type); } };
  const ajouter = (noeud, libelle, aria, fn, classes = '') => {
    const b = el('button', { type: 'button', classe: `touche-lettre ${classes}`.trim(), 'aria-label': aria, 'data-touche-lettre': libelle, texte: libelle === ' ' ? '' : libelle });
    b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); });      // la touche ne prend jamais le focus : le champ le garde (clavier physique, curseur)
    b.addEventListener('mousedown', (ev) => { ev.preventDefault(); });
    brancher(b, () => { if (champ.disabled) return; fn(); if (champ.focus) champ.focus({ preventScroll: true }); }, declenchement); noeud.append(b); return b;
  };
  for (const [i, rangee] of RANGEES_LETTRES.entries()) {
    const r = el('div', { classe: `rangee-lettres rangee-${i + 1}` });
    for (const c of rangee) ajouter(r, c, c, () => { if (champ.value.length >= maxLongueur) return; modifierChamp(champ, { texte: c }); signaler('insertText', c); });
    if (i === 2) ajouter(r, 'effacer', 'Effacer', () => { if (!champ.value) return; modifierChamp(champ, { effacer: true }); signaler('deleteContentBackward'); }, 'touche-effacer').textContent = '⌫';
    if (i === 4) for (const [nom, c] of Object.entries(TOUCHES_SPECIALES)) { const bt = ajouter(r, c, NOMS_TOUCHES[c], () => { if (champ.value.length >= maxLongueur) return; modifierChamp(champ, { texte: c }); signaler('insertText', c); }, `touche-${nom}`); bt.textContent = nom === 'espace' ? 'espace' : c; }
    racine.append(r);
  }
  return { noeud: racine, desactiver: () => { racine.classList.add('inactif'); for (const b of racine.querySelectorAll('button')) b.setAttribute('aria-disabled', 'true'); } };
}
