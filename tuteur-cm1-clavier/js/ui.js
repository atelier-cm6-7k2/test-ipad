// ui.js : page du prototype (clavier de fractions et de nombres). Aucune donnée enregistrée : tout reste à l'écran.
// Le texte est écrit avec textContent (aucune insertion de HTML). La mise en forme est dans style.css, jamais en attribut (CSP stricte).
import { etatVide, appliquer, complet, manque, valeur, annonce } from './etat_clavier.js';
import { tirerCibles, tirerVerbes, creerSession, demarrerCible, touche, validerRefuse, valider, correction, notePrediction, resume, texteResume } from './mesures.js';
import { creerHorloge } from './horloge.js';

export const VERSION = '4b-1b';
const horloge = creerHorloge(() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
const racine = document.getElementById('racine');

function el(nom, props = {}, ...enfants) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(props)) { if (k === 'texte') e.textContent = v; else if (k === 'classe') e.className = v; else e.setAttribute(k, v); }
  for (const c of enfants) if (c) e.append(c);
  return e;
}
const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };

// ---------- Diagnostics de toucher (visibles dans le résumé) ----------
let session = null; const actifs = new Set(); let zoomMax = 1;
function diag() { return session ? session.diag : { multidoigts: 0, selections: 0, menus_contextuels: 0, zoom_max: 1, pointeurs_perdus: 0 }; }
document.addEventListener('pointerdown', (ev) => { actifs.add(ev.pointerId); if (actifs.size > 1 && session) diag().multidoigts += 1; }, true);
const fin = (ev) => { actifs.delete(ev.pointerId); };
document.addEventListener('pointerup', fin, true); document.addEventListener('pointercancel', (ev) => { fin(ev); if (session) diag().pointeurs_perdus += 1; }, true);
document.addEventListener('selectionchange', () => { if (session && String(document.getSelection()).length > 0 && !document.querySelector('pre.detail')) diag().selections += 1; });
document.addEventListener('contextmenu', () => { if (session) diag().menus_contextuels += 1; });
if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { zoomMax = Math.max(zoomMax, window.visualViewport.scale || 1); if (session) diag().zoom_max = zoomMax; });

function environnement() {
  const w = window.innerWidth; const h = window.innerHeight;
  return { date: new Date().toLocaleString('fr-FR'), largeur: w, hauteur: h, orientation: w >= h ? 'paysage' : 'portrait', ratio: window.devicePixelRatio,
    tactile: (navigator.maxTouchPoints || 0) > 0, installee: navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) };
}

// ---------- Accueil ----------
function accueil() {
  session = null; vider(racine); racine.className = '';
  const mode = { v: 'fraction' }; const decl = { v: 'relâchement' }; const taille = { v: 64 }; const barre = { v: '↓' };
  const groupe = (nom, valeurs, courant, onChange) => {
    const d = el('div', { classe: 'choix', role: 'radiogroup', 'aria-label': nom });
    for (const [v, t] of valeurs) {
      const i = el('input', { type: 'radio', name: nom, value: String(v) }); if (String(v) === String(courant)) i.checked = true;
      i.addEventListener('change', () => onChange(v)); d.append(el('label', {}, i, document.createTextNode(t)));
    }
    return d;
  };
  const env = environnement();
  racine.append(
    el('h1', { texte: `Test du clavier (version ${VERSION})` }),
    el('div', { classe: 'carte' },
      el('p', { texte: 'Tu vas écrire 10 fractions ou 10 nombres avec le clavier de l’écran, ou 5 verbes avec le clavier de l’iPad. Ce test mesure la rapidité et les fausses touches. Rien n’est enregistré : tout reste sur cet écran.', classe: 'aide' }),
      el('p', { texte: 'Quoi tester', classe: 'aide' }), groupe('Épreuve', [['fraction', 'Fractions (10)'], ['nombre', 'Nombres (10)'], ['texte', 'Texte avec accents (5 verbes, clavier du système)']], mode.v, (v) => { mode.v = v; }),
      el('p', { texte: 'Déclenchement d’une touche', classe: 'aide' }), groupe('Déclenchement', [['relâchement', 'au relâchement (usuel)'], ['toucher', 'au toucher (plus rapide ?)']], decl.v, (v) => { decl.v = v; }),
      el('p', { texte: 'Taille des touches (fractions et nombres)', classe: 'aide' }), groupe('Taille', [[56, '56 pt'], [64, '64 pt'], [72, '72 pt']], taille.v, (v) => { taille.v = Number(v); }),
      el('p', { texte: 'Touche barre (fractions)', classe: 'aide' }), groupe('Touche barre', [['↓', '↓ (passe au dénominateur)'], ['/', '/ (barre de fraction)']], barre.v, (v) => { barre.v = v; })),
    el('div', { classe: 'ligne' }, (() => { const b = el('button', { type: 'button', classe: 'btn', id: 'commencer', texte: 'Commencer' }); b.addEventListener('click', () => (mode.v === 'texte' ? epreuveTexte() : epreuve(mode.v, { declenchement: decl.v, touche: taille.v, barre: barre.v }))); return b; })()),
    el('p', { classe: 'aide', texte: `Écran : ${env.largeur} x ${env.hauteur}, ${env.orientation}. Application installée : ${env.installee ? 'oui' : 'non (ouvre-la depuis l’icône de l’écran d’accueil)'}.` }));
}

// ---------- Épreuve ----------
function epreuve(mode, opts) {
  const cibles = tirerCibles(mode, Math.random, 10);
  session = creerSession({ mode, options: opts, cibles }); session.diag.zoom_max = zoomMax;
  let e = etatVide(mode); let attenteTemps = true;
  vider(racine); racine.className = `t${opts.touche}`;
  const progression = el('p', { classe: 'progression', id: 'progression' });
  const consigne = el('p', { classe: 'consigne', id: 'consigne' }); const cible = el('div', { classe: 'cible', id: 'cible' });
  const message = el('p', { classe: 'message', id: 'message', 'aria-live': 'polite' });
  const vive = el('p', { classe: 'sr', 'aria-live': 'polite', id: 'vive' });
  const caseNum = el('button', { type: 'button', classe: 'case', id: 'case-num', 'aria-label': 'Numérateur' });
  const caseDen = el('button', { type: 'button', classe: 'case', id: 'case-den', 'aria-label': 'Dénominateur' });
  const affichage = el('div', { classe: 'affichage', id: 'affichage' });
  if (mode === 'fraction') affichage.append(el('div', { classe: 'fraction' }, caseNum, el('div', { classe: 'barre' }), caseDen)); else affichage.append(caseNum);
  const clavier = el('div', { classe: 'clavier', id: 'clavier', role: 'group', 'aria-label': 'Clavier' });

  const maintenant = () => horloge.maintenant();
  function rafraichir() {
    for (const [c, b] of [['num', caseNum], ['den', caseDen]]) {
      const v = e[c]; b.className = `case${e.actif === c ? ' active' : ''}`; vider(b);
      b.append(v === '' ? el('span', { classe: 'vide', texte: '?' }) : document.createTextNode(v));
      b.setAttribute('aria-label', `${c === 'num' ? (mode === 'fraction' ? 'Numérateur' : 'Nombre') : 'Dénominateur'} : ${v === '' ? 'vide' : v}${e.actif === c ? ', case active' : ''}`);
    }
    btnValider.setAttribute('aria-disabled', complet(e) ? 'false' : 'true');
    vive.textContent = annonce(e);
  }
  function appuyer(kind, action) {
    const r = appliquer(e, action); e = r.etat; touche(session, kind, r.effet); message.textContent = ''; message.className = 'message'; rafraichir();
  }
  function cibleSuivante() {
    const c = demarrerCible(session, maintenant()); e = etatVide(mode);
    progression.textContent = `Cible ${session.courante + 1} sur ${session.cibles.length}`; cible.setAttribute('data-cible', c.valeur);
    vider(cible);
    if (mode === 'nombre') { consigne.textContent = 'Écris ce nombre :'; cible.append(document.createTextNode(c.valeur)); }
    else if (c.affichage === 'mots') { consigne.textContent = 'Écris cette fraction :'; cible.append(document.createTextNode(c.mots)); }
    else { consigne.textContent = 'Écris cette fraction :'; cible.append(el('span', { classe: 'pile' }, el('span', { texte: String(c.num) }), el('span', { classe: 'trait' }), el('span', { texte: String(c.den) }))); }
    rafraichir();
  }
  function tenterValider() {
    if (!complet(e)) { validerRefuse(session); message.textContent = manque(e); message.className = 'message ko'; return; }
    const r = valider(session, valeur(e), maintenant());
    if (r.fini) { resultat(); return; }
    if (r.juste) { message.textContent = ''; cibleSuivante(); vive.textContent = 'Juste. Cible suivante. ' + annonce(e); }
    else { message.textContent = 'Pas tout à fait. Regarde bien et corrige.'; message.className = 'message ko'; }
  }

  // Une touche : activation au relâchement (click, valable aussi pour VoiceOver et le clavier) ou au toucher (pointerdown).
  function brancher(b, fn) {
    let dejaPris = false;
    b.addEventListener('pointerdown', () => { if (opts.declenchement === 'toucher') { dejaPris = true; fn(); } });
    b.addEventListener('click', () => { if (dejaPris) { dejaPris = false; return; } fn(); });
  }
  const mk = (texte, classe, label, fn, id) => { const b = el('button', { type: 'button', classe: `touche ${classe || ''}`.trim(), 'aria-label': label || texte, id: id || '' }); if (!id) b.removeAttribute('id'); b.textContent = texte; brancher(b, fn); return b; };
  for (const d of ['1', '2', '3', '4', '5', '6', '7', '8', '9']) clavier.append(mk(d, '', d, () => appuyer('chiffre', { type: 'chiffre', d }), 'k' + d));
  if (mode === 'fraction') clavier.append(mk(opts.barre === '/' ? '/' : '↓', 'action', 'passer au dénominateur', () => appuyer('barre', { type: 'barre' }), 'kbarre')); else clavier.append(el('span', { classe: 'touche vide-cellule', 'aria-hidden': 'true' }));
  clavier.append(mk('0', '', '0', () => appuyer('chiffre', { type: 'chiffre', d: '0' }), 'k0'));
  clavier.append(mk('⌫', 'action', 'effacer', () => appuyer('effacer', { type: 'effacer' }), 'kefface'));
  brancher(caseNum, () => appuyer('case', { type: 'activer', champ: 'num' })); brancher(caseDen, () => appuyer('case', { type: 'activer', champ: 'den' }));
  const btnValider = el('button', { type: 'button', classe: 'btn valider', id: 'valider', texte: 'Valider', 'aria-disabled': 'true' }); brancher(btnValider, tenterValider);

  racine.append(el('div', { classe: 'epreuve' },
    el('div', {}, progression, consigne, cible, affichage, message),
    el('div', {}, clavier, btnValider)), vive);
  cibleSuivante();
}

// ---------- Épreuve « texte » : clavier du système (Q85) ----------
function epreuveTexte() {
  const cibles = tirerVerbes(Math.random);
  session = creerSession({ mode: 'texte', options: { declenchement: 'clavier système', touche: 0 }, cibles }); session.diag.zoom_max = zoomMax;
  vider(racine); racine.className = 'texte';
  const progression = el('p', { classe: 'progression', id: 'progression' });
  const consigne = el('p', { classe: 'consigne', id: 'consigne' });
  const message = el('p', { classe: 'message', id: 'message', 'aria-live': 'polite' });
  // Champ de saisie : tout ce qui peut modifier ou proposer du texte est désactivé, pour mesurer le clavier tel qu'il est.
  const champ = el('input', { type: 'text', id: 'champ', classe: 'champ', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done', inputmode: 'text', 'aria-label': 'Ta réponse' });
  champ.addEventListener('input', (ev) => { if (session && session.cur && String(ev.inputType || '').startsWith('delete')) correction(session); message.textContent = ''; });
  champ.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); tenter(); } });
  const btnValider = el('button', { type: 'button', classe: 'btn valider', id: 'valider', texte: 'Valider' });
  // Case de Haytam, après chaque cible réussie.
  const choix = { v: null };
  const panneau = el('div', { classe: 'carte cache', id: 'prediction' });
  const radios = el('div', { classe: 'choix', role: 'radiogroup', 'aria-label': 'La barre de prédiction proposait la bonne forme' });
  for (const [v, t] of [['oui', 'oui'], ['non', 'non'], ['absente', 'barre absente']]) {
    const i = el('input', { type: 'radio', name: 'prediction', value: v, id: 'pred-' + v });
    i.addEventListener('change', () => { choix.v = v; suite.setAttribute('aria-disabled', 'false'); });
    radios.append(el('label', {}, i, document.createTextNode(t)));
  }
  const suite = el('button', { type: 'button', classe: 'btn', id: 'suite', texte: 'Suite', 'aria-disabled': 'true' });
  panneau.append(el('p', { classe: 'aide', texte: 'Pour Haytam : la barre de prédiction proposait-elle la bonne forme ?' }), radios, suite);
  let fini = false;
  function cibleSuivante() {
    const c = demarrerCible(session, horloge.maintenant());
    progression.textContent = `Verbe ${session.courante + 1} sur ${session.cibles.length}`; consigne.textContent = c.consigne;
    champ.value = ''; champ.disabled = false; btnValider.setAttribute('aria-disabled', 'false'); panneau.className = 'carte cache'; message.textContent = '';
    choix.v = null; for (const i of radios.querySelectorAll('input')) i.checked = false; suite.setAttribute('aria-disabled', 'true');
    champ.focus();
  }
  function tenter() {
    if (panneau.className.indexOf('cache') < 0) return;
    if (champ.value.trim() === '') { validerRefuse(session); message.textContent = 'Écris ton verbe, puis appuie sur Valider.'; message.className = 'message ko'; champ.focus(); return; }
    const r = valider(session, champ.value, horloge.maintenant());
    if (r.juste) { fini = r.fini; champ.disabled = true; btnValider.setAttribute('aria-disabled', 'true'); message.textContent = 'Juste.'; message.className = 'message ok'; panneau.className = 'carte'; }
    else { message.textContent = 'Pas tout à fait. Regarde bien les accents et corrige.'; message.className = 'message ko'; champ.focus(); }
  }
  btnValider.addEventListener('click', tenter);
  suite.addEventListener('click', () => { if (choix.v === null) return; notePrediction(session, choix.v); if (fini) resultat(); else cibleSuivante(); });
  racine.append(el('div', { classe: 'epreuve' }, el('div', {}, progression, consigne, champ, message, el('div', { classe: 'ligne' }, btnValider), panneau)));
  cibleSuivante();
}

// ---------- Résumé ----------
function resultat() {
  const texte = texteResume(session, environnement()); const m = resume(session);
  vider(racine); racine.className = '';
  const pre = el('pre', { classe: 'detail', id: 'resume' }); pre.textContent = texte;
  const etat = el('p', { classe: 'aide', id: 'copie', 'aria-live': 'polite' });
  const copier = el('button', { type: 'button', classe: 'btn', id: 'copier', texte: 'Copier le résumé' });
  copier.addEventListener('click', async () => { try { await navigator.clipboard.writeText(texte); etat.textContent = 'Résumé copié.'; } catch (_) { const r = document.createRange(); r.selectNodeContents(pre); const s = document.getSelection(); s.removeAllRanges(); s.addRange(r); etat.textContent = 'Copie automatique impossible : le texte est sélectionné, utilise « Copier » du menu.'; } });
  const refaire = el('button', { type: 'button', classe: 'btn sec', id: 'refaire', texte: 'Recommencer' }); refaire.addEventListener('click', accueil);
  racine.append(el('h1', { texte: 'Résumé du test' }), el('p', { classe: 'aide', texte: `${m.reussies} cibles sur ${m.cibles}. Copie le résumé et envoie-le avec tes remarques (touches ratées, gêne, zoom, lisibilité).` }), pre, el('div', { classe: 'ligne' }, copier, refaire), etat);
  session = null;
}
accueil();
