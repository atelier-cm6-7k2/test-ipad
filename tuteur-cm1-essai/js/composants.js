// composants.js : composants de l'enfant, réutilisés tels quels en 4c : énoncé, figure, saisie fraction / nombre (clavier de l'écran),
// saisie texte (clavier du système), QCM, vrai/faux, retour, aides. Le texte est toujours écrit par textContent (jamais de HTML).
// La mise en forme est dans style.css ; les tailles dépendent de classes (t56, t64, t72, f-grande...), jamais d'attributs style (CSP stricte).
import { complet, manque, valeur, annonce } from './etat_clavier.js';
import { etatVide, appliquer } from './etat_clavier_serie.js';
import { creerClavierLettres } from './clavier_lettres.js';
import { appliquerFlux, etatInitial, dureeEssai, resultat as resultatFlux, NIVEAUX_AIDE } from './flux.js';
import { dessinerFigure } from './figures.js';
import { DESSINS } from './habillage_svg.js';
import { MESSAGES, BOUTONS, typo, reponseEtait } from './messages.js';
import { classerReponse } from './moteur/classification.mjs';
import { adapterReponse } from './tolerances.mjs';
import { marqueDeAide } from './habillage.mjs';
import { presenterExercice } from './moteur/qcm.mjs';

// serie-2g (étape fractions) : une fraction écrite « 3/4 » ne se coupe jamais en fin de ligne. Le texte est écrit comme avant (textContent identique) ; chaque fraction est seulement enveloppée dans un <span class="fraction"> (white-space: nowrap).
export function ajouterTexteFractions(noeud, texte) {
  const t = String(texte == null ? '' : texte); const re = /\d+\/\d+/g; let i = 0; let m;
  while ((m = re.exec(t)) !== null) { if (m.index > i) noeud.append(document.createTextNode(t.slice(i, m.index))); const f = document.createElement('span'); f.className = 'fraction'; f.textContent = m[0]; noeud.append(f); i = m.index + m[0].length; }
  if (i < t.length || !t.length) noeud.append(document.createTextNode(t.slice(i)));
  return noeud;
}
export function el(nom, props = {}, ...enfants) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(props)) { if (k === 'texte') e.textContent = v; else if (k === 'classe') e.className = v; else e.setAttribute(k, v); }
  for (const c of enfants) if (c) e.append(c);
  return e;
}
// Bande d'illustration (serie-1g, décisions 100 à 102) : le dessin du concepteur est inséré en ligne (une seule copie par écran, construit par createElementNS) ; emplacement sans dessin : div vide, invisible.
// La classe hab-anime déclenche les animations de style_enfant.css (une fois, 1 s au plus, désactivées si l'iPad demande de réduire les animations).
const NS_SVG = 'http://www.w3.org/2000/svg';
function noeudSvg([balise, attrs, enfants, texte]) {
  const e = document.createElementNS(NS_SVG, balise);
  for (const [k, v] of Object.entries(attrs)) { if (k === 'xmlns' || k === 'role' || k === 'aria-labelledby') continue; e.setAttribute(k, v); }
  if (texte) e.textContent = texte;
  for (const c of enfants) e.append(noeudSvg(c));
  return e;
}
export function illustration(nom) {
  const d = document.createElement('div'); d.className = 'illustration'; d.setAttribute('data-illustration', nom); d.setAttribute('aria-hidden', 'true');
  const arbre = DESSINS[nom];
  if (arbre) { const svg = noeudSvg(arbre); svg.setAttribute('focusable', 'false'); d.append(svg); d.classList.add('hab-anime'); }
  return d;
}
const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };

// Activation d'une touche : au relâchement (click : valable aussi pour VoiceOver et le clavier) ou au toucher (pointerdown, sans double prise).
export function brancher(b, fn, declenchement) {
  let dejaPris = false;
  b.addEventListener('pointerdown', (ev) => { if (declenchement === 'toucher' && ev.pointerType !== 'mouse') { dejaPris = true; fn(); } });
  b.addEventListener('click', () => { if (dejaPris) { dejaPris = false; return; } fn(); });
}

// ---------- Clavier de fractions / de nombres (état : etat_clavier.js, validé en 4b-1b) ----------
export function creerClavier({ mode, reglages, surChange, surTouche, chiffresMax }) {
  let e = etatVide(mode, chiffresMax);   // chiffresMax absent : 3 chiffres, comme avant
  const caseNum = el('button', { type: 'button', classe: 'case', id: 'case-num' }); const caseDen = el('button', { type: 'button', classe: 'case', id: 'case-den' });
  const affichage = el('div', { classe: 'affichage' });
  if (mode === 'fraction') affichage.append(el('div', { classe: 'fraction' }, caseNum, el('div', { classe: 'barre' }), caseDen)); else affichage.append(caseNum);
  const vive = el('p', { classe: 'sr', 'aria-live': 'polite' });
  const clavier = el('div', { classe: 'clavier', role: 'group', 'aria-label': 'Clavier' });
  let actif = true;
  function rafraichir() {
    for (const [c, b] of [['num', caseNum], ['den', caseDen]]) {
      const v = e[c]; b.className = `case${e.actif === c ? ' active' : ''}`; vider(b);
      b.append(v === '' ? el('span', { classe: 'vide', texte: '?' }) : document.createTextNode(v));
      b.setAttribute('aria-label', `${c === 'num' ? (mode === 'fraction' ? 'Numérateur' : 'Nombre') : 'Dénominateur'} : ${v === '' ? 'vide' : v}${e.actif === c ? ', case active' : ''}`);
    }
    vive.textContent = annonce(e); surChange && surChange(e);
  }
  function appuyer(kind, action) { if (!actif) return; const r = appliquer(e, action); e = r.etat; surTouche && surTouche(kind, r.effet); rafraichir(); }
  const mk = (texte, classe, label, fn, id) => { const b = el('button', { type: 'button', classe: `touche ${classe || ''}`.trim(), 'aria-label': label || texte, 'data-touche': id }); b.textContent = texte; brancher(b, fn, reglages.declenchement); return b; };
  for (const d of ['1', '2', '3', '4', '5', '6', '7', '8', '9']) clavier.append(mk(d, '', d, () => appuyer('chiffre', { type: 'chiffre', d }), d));
  if (mode === 'fraction') clavier.append(mk(reglages.touche_barre === '/' ? '/' : '↓', 'action', 'passer au dénominateur', () => appuyer('barre', { type: 'barre' }), 'barre')); else clavier.append(el('span', { classe: 'touche vide-cellule', 'aria-hidden': 'true' }));
  clavier.append(mk('0', '', '0', () => appuyer('chiffre', { type: 'chiffre', d: '0' }), '0'));
  clavier.append(mk('⌫', 'action', 'effacer', () => appuyer('effacer', { type: 'effacer' }), 'efface'));
  brancher(caseNum, () => appuyer('case', { type: 'activer', champ: 'num' }), reglages.declenchement); brancher(caseDen, () => appuyer('case', { type: 'activer', champ: 'den' }), reglages.declenchement);
  rafraichir();
  return { noeud: el('div', { classe: 'saisie saisie-clavier' }, affichage, clavier, vive), etat: () => e, valeur: () => valeur(e), complet: () => complet(e), manque: () => manque(e), desactiver: () => { actif = false; clavier.classList.add('inactif'); } };
}

// ---------- Saisie texte : clavier du système (Q85). Tout ce qui peut modifier ou proposer du texte est désactivé. ----------
export function creerChampTexte({ surSaisie, surEntree, clavier = false, declenchement = 'relachement' }) {
  // serie-2h (décisions PM 384, 404) : `clavier` = clavier de lettres de l'application (inputmode="none" : celui de l'iPad ne s'ouvre pas, pas de micro, pas de suggestions). Éteint : comme avant.
  const champ = el('input', { type: 'text', classe: 'champ', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done', inputmode: clavier ? 'none' : 'text', maxlength: '60', 'aria-label': 'Ta réponse' });
  champ.addEventListener('input', (ev) => surSaisie && surSaisie(String(ev.inputType || '')));
  champ.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); surEntree && surEntree(); } });
  const noeud = el('div', { classe: `saisie saisie-texte${clavier ? ' avec-clavier-lettres' : ''}` }, champ);
  let kb = null; if (clavier) { kb = creerClavierLettres({ champ, declenchement }); noeud.append(kb.noeud); }
  return { noeud, champ, valeur: () => champ.value, complet: () => champ.value.trim() !== '', manque: () => 'Écris ta réponse, puis appuie sur Valider.', desactiver: () => { champ.disabled = true; if (kb) kb.desactiver(); }, focus: () => champ.focus({ preventScroll: true }) };
}

// ---------- QCM et vrai/faux : on choisit, puis « Valider » (Q87) ----------
export function creerChoix({ choix, reglages, surChoix, groupe }) {
  let courant = null; let actif = true;
  const boites = el('div', { classe: 'saisie saisie-choix', role: 'radiogroup', 'aria-label': groupe });
  const boutons = choix.map((c) => {
    const b = el('button', { type: 'button', classe: 'choix-gros', role: 'radio', 'aria-checked': 'false', 'data-choix': String(c.id) });
    b.append(el('span', { classe: 'coche', 'aria-hidden': 'true' }), ajouterTexteFractions(el('span', { classe: 'choix-texte' }), typo(c.texte)));
    brancher(b, () => { if (!actif) return; courant = c.id; for (const x of boutons) { const sel = x.getAttribute('data-choix') === String(courant); x.setAttribute('aria-checked', sel ? 'true' : 'false'); x.classList.toggle('choisi', sel); } surChoix && surChoix(c.id); }, reglages.declenchement);
    return b;
  });
  for (const b of boutons) boites.append(b);
  return { noeud: boites, valeur: () => courant, complet: () => courant !== null, manque: () => 'Choisis une réponse, puis appuie sur Valider.', desactiver: () => { actif = false; boites.classList.add('inactif'); } };
}

// ---------- Exercice complet : énoncé, saisie, retour, aides, « Je passe », fin ----------
// options : { ex, config, rng, horloge, reglages, surEvenement(e), surFin(resultat) }
// Décision PM Q-H1 : après « Je passe », une phrase « La réponse était … » (sans le calcul), jamais dans les questions de défi (option montrerReponse).
export function reponseAttendue(ex) {
  if (ex.gabarit === 'qcm_texte') { const c = (ex.choix || []).find((x) => x.correct); return c ? c.texte : null; }
  if (ex.gabarit === 'vrai_faux' || ex.type === 'vrai_faux') return ex.reponse_attendue === true ? 'vrai' : 'faux';
  return ex.reponses_acceptees && ex.reponses_acceptees.length ? ex.reponses_acceptees[0] : null;
}
export function creerExercice({ ex, config, rng, horloge, reglages, surEvenement, surFin, montrerReponse = false }) {
  const presente = presenterExercice(ex, { rng, config });      // QCM : ordre des choix tiré ici ; l'exercice d'origine n'est pas modifié
  const gabarit = presente.gabarit;
  const racine = el('section', { classe: `exercice t${reglages.taille_touche} f-${reglages.police} g-${gabarit}`, 'data-exercice': presente.id, 'data-gabarit': gabarit });
  const msDebut = horloge.maintenant(); let flux = etatInitial(presente, msDebut); let termine = false;
  const emettre = (type, detail) => { if (surEvenement) surEvenement({ type, ms: horloge.maintenant(), exercice: presente.id, ...(detail || {}) }); };

  // Énoncé
  const consigneEl = el('p', { classe: 'consigne', texte: typo(presente.consigne) });
  // Habillage « Souligne / Entoure » : le mot visé est marqué dans la consigne (forme + trait, jamais la couleur seule) ; sans repère sûr, l'indice reste en texte.
  function afficherConsigne(marque) {
    if (!marque) { consigneEl.textContent = typo(presente.consigne); consigneEl.removeAttribute('data-marque'); return; }
    const c = presente.consigne; vider(consigneEl);
    consigneEl.append(document.createTextNode(typo(c.slice(0, marque.debut))), el('span', { classe: `marque marque-${marque.mode}`, 'data-marque': marque.mode, texte: typo(c.slice(marque.debut, marque.fin)) }), document.createTextNode(typo(c.slice(marque.fin))));
    consigneEl.setAttribute('data-marque', marque.mode);
  }
  const enonce = el('div', { classe: 'enonce' }, consigneEl);
  if (presente.type === 'vrai_faux') enonce.append(el('p', { classe: 'affirmation', texte: typo(presente.affirmation) }));
  if (presente.figure) enonce.append(dessinerFigure(presente.figure));
  const retour = el('p', { classe: 'retour', role: 'status', 'aria-live': 'polite' });
  const aides = el('ol', { classe: 'aides', 'aria-label': 'Indices' });
  enonce.append(retour, aides);

  // Saisie
  const valider = el('button', { type: 'button', classe: 'btn valider', 'aria-disabled': 'true', texte: BOUTONS.valider });
  const majValider = () => valider.setAttribute('aria-disabled', saisie.complet() ? 'false' : 'true');
  let saisie;
  if (gabarit === 'saisie_fraction' || gabarit === 'saisie_nombre') saisie = creerClavier({ mode: gabarit === 'saisie_fraction' ? 'fraction' : 'nombre', reglages, surChange: () => { if (saisie) majValider(); }, surTouche: (kind, effet) => { emettre('touche', { kind, effet }); retour.textContent = ''; retour.className = 'retour'; } });
  else if (gabarit === 'saisie_texte') saisie = creerChampTexte({ surSaisie: (t) => { emettre('saisie', { inputType: t }); majValider(); }, surEntree: () => tenterValider(), clavier: reglages.clavier_app === true, declenchement: reglages.declenchement });
  else if (gabarit === 'qcm_texte') saisie = creerChoix({ choix: presente.choix, reglages, groupe: 'Réponses possibles', surChoix: (id) => { emettre('choix', { choix: id }); majValider(); } });
  else saisie = creerChoix({ choix: [{ id: 'vrai', texte: BOUTONS.vrai }, { id: 'faux', texte: BOUTONS.faux }], reglages, groupe: 'Vrai ou faux', surChoix: (id) => { emettre('choix', { choix: id }); majValider(); } });
  majValider();

  const bIndice = el('button', { type: 'button', classe: 'btn sec indice', texte: BOUTONS.indice });
  const bPasse = el('button', { type: 'button', classe: 'btn sec passe', texte: BOUTONS.je_passe });
  const bSuivant = el('button', { type: 'button', classe: 'btn suivant cache', texte: BOUTONS.suivant });
  const actions = el('div', { classe: 'actions' }, valider, bIndice, bPasse, bSuivant);
  racine.append(enonce, el('div', { classe: 'reponse' }, saisie.noeud, actions));

  function reponseDonnee() {
    if (gabarit === 'vrai_faux') return saisie.valeur() === 'vrai';
    return saisie.valeur();                                   // fraction « a/b », nombre, texte brut, id de choix : transmis tels quels au classement
  }
  function afficherRetour() {
    retour.textContent = flux.message ? typo(MESSAGES[flux.message]) : '';
    retour.className = 'retour' + (flux.juste ? ' juste' : flux.message ? ' info' : '');
  }
  function afficherAides() {
    vider(aides);
    for (let i = 0; i < flux.aide; i++) { const a = presente.aides[i]; aides.append(el('li', {}, el('strong', { texte: typo(`Indice ${a.niveau} sur ${NIVEAUX_AIDE} : `) }), document.createTextNode(typo(a.texte)))); }
    let marque = null; for (let i = 0; i < flux.aide; i++) marque = marqueDeAide(presente.aides[i].texte, presente.consigne) || marque;
    afficherConsigne(marque);
    bIndice.textContent = flux.aide === 0 ? BOUTONS.indice : `${BOUTONS.indice} (${flux.aide} sur ${NIVEAUX_AIDE})`;
    bIndice.setAttribute('aria-disabled', flux.aide >= NIVEAUX_AIDE ? 'true' : 'false');
  }
  function afficherFin() {
    saisie.desactiver(); if (gabarit === 'saisie_fraction' || gabarit === 'saisie_nombre') saisie.noeud.classList.add('clavier-masque'); valider.classList.add('cache'); bPasse.classList.add('cache'); bSuivant.classList.remove('cache');
    if (flux.juste || flux.passe) bIndice.classList.add('cache');
    racine.classList.add('termine'); termine = true; bSuivant.focus && bSuivant.focus({ preventScroll: true });
  }
  function tenterValider() {
    if (termine || flux.phase === 'termine') return;
    if (!saisie.complet()) { retour.textContent = saisie.manque(); retour.className = 'retour info'; emettre('valider_refuse'); return; }
    const ms = horloge.maintenant();
    const brute = reponseDonnee();
    // Tolérances de forme (pronom, auxiliaire, encadrement, fraction équivalente) : le classement reçoit la réponse attendue si elle n'en diffère que par la forme ; la réponse BRUTE reste enregistrée.
    const adaptee = adapterReponse(presente, brute);
    const classement = classerReponse(presente, adaptee.reponse, { dureeMs: dureeEssai(flux, ms), config });
    const r = appliquerFlux(flux, { type: 'valider', classement, reponse: brute, ms, tolerance: adaptee.regle }); flux = r.etat;
    emettre('valider', { effet: r.effet, resultat_classement: classement.resultat, code: classement.code, tolerance: adaptee.regle });
    afficherRetour(); afficherAides();
    if (flux.phase === 'termine') afficherFin();
    else if (gabarit === 'saisie_texte' && saisie.focus) saisie.focus();
  }
  brancher(valider, tenterValider, reglages.declenchement);
  brancher(bIndice, () => { if (flux.aide >= NIVEAUX_AIDE) return; const r = appliquerFlux(flux, { type: 'aide' }); flux = r.etat; emettre('aide', { niveau: flux.aide }); afficherAides(); }, reglages.declenchement);
  brancher(bPasse, () => { if (flux.phase === 'termine') return; const ms = horloge.maintenant(); flux = appliquerFlux(flux, { type: 'passe', ms }).etat; emettre('passe'); afficherRetour(); afficherAides(); if (montrerReponse) { const r = reponseAttendue(presente); if (r !== null) enonce.append(el('p', { classe: 'reponse-etait', role: 'status', texte: typo(reponseEtait(r)) })); } afficherFin(); }, reglages.declenchement);
  bSuivant.addEventListener('click', () => { if (surFin) surFin(resultatFlux(flux), presente); });
  afficherAides();
  return { noeud: racine, exercice: presente, flux: () => flux, resultat: () => resultatFlux(flux), focus: () => { if (saisie.focus) saisie.focus(); } };
}

// ---------- Exemple travaillé : énoncé, étapes, résultat, puis « J'ai compris » ----------
export function creerExempleTravaille({ ex, reglages, surCompris }) {
  const w = ex.exemple_travaille;
  const racine = el('section', { classe: `exercice exemple f-${reglages.police}`, 'data-exemple': ex.id });
  const etapes = el('ol', { classe: 'etapes' }); for (const t of w.etapes) etapes.append(el('li', { texte: typo(t) }));
  const b = el('button', { type: 'button', classe: 'btn', texte: BOUTONS.compris }); b.addEventListener('click', () => surCompris && surCompris());
  racine.append(el('div', { classe: 'enonce' }, el('h2', { texte: 'Un exemple résolu' }), el('p', { classe: 'consigne', texte: typo(w.enonce) }), etapes, el('p', { classe: 'resultat-exemple', texte: typo('Résultat : ' + w.resultat) }), el('div', { classe: 'actions' }, b)));
  return { noeud: racine };
}
