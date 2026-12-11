// seance_technique.js : page technique de l'étape 4c-1. Joue une VRAIE séance (moteur, persistance, reprise) avec des écrans minimaux en texte brut.
// Les vrais écrans de l'enfant (E1, E2, E6...) arrivent en 4c-2 et 4c-3. Cette page sert au test sur l'iPad : séance de 5 minutes, fermeture brutale, reprise, mode avion.
// Les exercices et les questions de défi sont joués avec les composants réels (clavier, indices) ; le reste est affiché en texte.
import { chargerLots, chargerDonnees, lireParFetch } from './chargeur_lots.js';
import { creerContexteMoteur } from './contexte.js';
import { creerSession } from './session.js';
import { capturerInteractions } from './interactions.js';
import { creerExercice, creerExempleTravaille, el } from './composants.js';
import { lireReglages } from './reglages.js';
import { CONFIG_DEFAUT } from './moteur/config.mjs';
import { rngSysteme } from './moteur/rng.mjs';
import { texteMessage } from './textes.js';
import { typo } from './messages.js';

const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
let sessionActive = null; let arreterCapture = null;

export async function afficherSeanceTechnique({ racine, depot, horloge, version, retour }) {
  vider(racine); racine.classList.add('large'); document.body.classList.remove('en-exercice');
  if (arreterCapture) { arreterCapture(); arreterCapture = null; }
  racine.append(el('p', { classe: 'aide', texte: 'Chargement du contenu…' }));
  let ctx; let donnees;
  try { const l = await chargerLots({ lire: lireParFetch }); donnees = await chargerDonnees({ lire: lireParFetch }); ctx = creerContexteMoteur({ lots: l.lots, donnees }); }
  catch (e) { vider(racine); racine.append(el('div', { classe: 'bandeau' }, el('strong', { texte: 'Contenu illisible. ' }), el('span', { id: 'erreur-contenu', texte: e && e.message ? e.message : String(e) }))); return; }
  const reglages = await lireReglages(depot);
  const session = creerSession({ ctx, depot, horloge, rng: rngSysteme }); sessionActive = session;
  globalThis.__seance = session;                                       // pour les tests du navigateur
  arreterCapture = capturerInteractions(session);
  const msg = el('p', { classe: 'msg', id: 'msg-seance', role: 'status', 'aria-live': 'polite' });
  const dire = (t, c = '') => { msg.textContent = t; msg.className = 'msg ' + c; };
  const msgTxt = (id) => texteMessage(donnees.messages, id);
  const action = (texte, fn, id, sec = false) => { const b = el('button', { type: 'button', classe: 'btn' + (sec ? ' sec' : ''), id, texte }); b.addEventListener('click', async () => { b.disabled = true; try { await fn(); } catch (e) { dire(`[${e && e.code ? e.code : 'erreur'}] ${e && e.message ? e.message : e}`, 'etat-ko'); b.disabled = false; } }); return b; };
  const haut = () => el('div', { classe: 'ligne haut' }, action('← Page technique', async () => { retour(); }, 'vers-technique', true), el('h2', { texte: `Séance technique (version ${version})` }));
  const ecran = (...noeuds) => { document.body.classList.remove('en-exercice'); vider(racine); racine.append(haut(), ...noeuds, msg); };
  const resume = () => { const s = session.seance(); const t = session.temps(); return s ? el('pre', { classe: 'detail', id: 'resume-seance', texte: `Séance ${s.id}  matière ${s.matiere}${s.bonus ? ' (bonus)' : ''}\nÉtapes servies : ${s.servies}\nTemps actif : ${t ? Math.round(t.actif_ms / 1000) : 0} s sur ${CONFIG_DEFAUT.cloture_min * 60} s` }) : el('p', { classe: 'aide', texte: '' }); };

  async function accueil() {
    const sit = await session.charger();
    if (sit.type === 'reprise') return ecran(el('div', { classe: 'carte' }, el('h2', { texte: 'Séance en cours' }), el('p', { texte: 'Une séance a été interrompue aujourd’hui. On la reprend là où elle s’est arrêtée.' }), resume(), action('Reprendre la séance', () => avancer(), 'reprendre')));
    if (sit.type === 'ancienne') return ecran(el('div', { classe: 'carte' }, el('h2', { texte: 'Séance d’un jour précédent' }), el('p', { texte: `La séance ${sit.seance.id} n’a jamais été terminée. On la clôture avant d’en commencer une nouvelle.` }), action('Clôturer cette séance', async () => { await session.cloturerAncienne(); await accueil(); }, 'cloturer')));
    if (sit.type === 'terminee_aujourdhui') return ecran(el('div', { classe: 'carte' }, el('h2', { texte: 'Séance du jour terminée' }), el('p', { id: 'limite-jour', texte: (sit.bonus_fait ? texteMessage(donnees.messages, 'limite_jour', 0) : (sit.seance && sit.seance.fin === 'terminee_par_enfant' ? texteMessage(donnees.messages, 'limite_jour_interrompue') : texteMessage(donnees.messages, 'limite_jour_une_seance'))) }),
      sit.bonus_fait ? el('p', { classe: 'aide', texte: 'La séance bonus a aussi été faite.' }) : action('Séance bonus (technique)', async () => { await session.commencer({ bonus: true }); await avancer(); }, 'bonus', true)));
    return ecran(el('div', { classe: 'carte' }, el('h2', { texte: 'Nouvelle séance' }), el('p', { id: 'texte-accueil', texte: msgTxt('accueil') }), el('p', { classe: 'aide', texte: `Matière du jour : ${sit.matiere === 'FRA' ? 'fractions' : 'accord sujet-verbe'}.` }),
      action('Commencer', async () => { await session.commencer(); await avancer(); }, 'commencer')));
  }

  async function avancer() {
    const s = session.seance();
    if (s && s.ordre && s.ordre.length > 1 && s.servies === 0 && !s.courante && !s.ordre_choisi) {
      return ecran(el('div', { classe: 'carte' }, el('h2', { texte: 'Ordre des blocs' }), el('p', { id: 'ordre', texte: s.ordre.join('  →  ') }),
        el('div', { classe: 'ligne' }, action('Garder cet ordre', async () => { await session.choisirOrdre(s.ordre); await marquerOrdre(); }, 'ordre-garder'), action('Inverser', async () => { await session.choisirOrdre([...s.ordre].reverse()); await marquerOrdre(); }, 'ordre-inverser', true))));
    }
    await etape();
  }
  async function marquerOrdre() { await etape(); }

  async function etape() {
    session.noter();
    const et = await session.suivante();
    if (et.kind === 'fin') return fin(et);
    const entete = el('p', { classe: 'aide', id: 'type-etape', texte: `Étape ${session.seance().servies} : ${et.kind}${et.contexte ? ' (' + et.contexte + ')' : ''}${et.competence_id ? ' ' + et.competence_id : ''}` });
    const pied = el('div', { classe: 'ligne' }, action('Terminer pour aujourd’hui', async () => { fin(await session.terminerSeance()); }, 'terminer-seance', true));
    if (et.kind === 'exercice' || et.kind === 'defi_question') {
      document.body.classList.add('en-exercice'); vider(racine);
      const c = creerExercice({ ex: et.exercice, config: CONFIG_DEFAUT, rng: rngSysteme, horloge, reglages, surEvenement: () => {}, montrerReponse: et.kind === 'exercice',
        surFin: async (resultat) => { try { if (et.kind === 'exercice') await session.terminerExercice(resultat); else await session.terminerQuestionDefi(resultat); await etape(); } catch (e) { dire(`[${e && e.code ? e.code : 'erreur'}] ${e && e.message ? e.message : e}`, 'etat-ko'); } } });
      racine.append(el('div', { classe: 'barre-atelier' }, entete, resume()), c.noeud, pied, msg); c.focus(); return;
    }
    if (et.kind === 'exemple') {
      document.body.classList.add('en-exercice'); vider(racine);
      const src = et.source; racine.append(entete, creerExempleTravaille({ ex: src, reglages, surCompris: async () => { try { await session.terminerExemple(); await etape(); } catch (e) { dire(e.message, 'etat-ko'); } } }).noeud, msg); return;
    }
    if (et.kind === 'prerequis') {
      const champ = el('input', { type: 'text', classe: 'champ', id: 'reponse-prerequis', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Ta réponse' });
      return ecran(entete, el('div', { classe: 'carte' }, el('p', { classe: 'consigne', id: 'question-prerequis', texte: typo(et.question) }), champ,
        el('div', { classe: 'ligne' }, action('Valider', async () => { await session.terminerPrerequis({ reponse: champ.value }); await etape(); }, 'valider-prerequis'), action('Je passe', async () => { await session.terminerPrerequis({ passe: true }); await etape(); }, 'passer-prerequis', true))), pied);
    }
    if (et.kind === 'defi') {
      return ecran(entete, el('div', { classe: 'carte' }, el('h2', { texte: 'Un défi ?' }), el('p', { texte: `Défi ${et.type_defi} sur ${et.competence_id}. ${msgTxt('gardien_indice')}` }),
        el('div', { classe: 'ligne' }, action('Oui', async () => { await session.repondreProposition(true); await etape(); }, 'defi-oui'), action('Pas maintenant', async () => { await session.repondreProposition(false); await etape(); }, 'defi-non', true))), pied);
    }
    return ecran(entete, el('pre', { classe: 'detail', texte: JSON.stringify(et, null, 1) }), pied);
  }

  function fin(f) {
    arreterCapture && arreterCapture(); arreterCapture = null;
    const texte = f.raison === 'entretien_libre' ? texteMessage(donnees.messages, 'entretien_libre_fin') : msgTxt('au_revoir');
    ecran(el('div', { classe: 'carte' }, el('h2', { texte: 'Séance terminée' }), el('p', { id: 'texte-fin', texte }),
      el('pre', { classe: 'detail', id: 'fin-detail', texte: `Raison : ${f.raison}\nTemps actif : ${Math.round(f.temps_actif_ms / 1000)} s\nNiveaux ouverts : ${(f.ouvertures || []).join(', ') || 'aucun'}\nCartes gardées pour l’étape 5 : ${(f.messages_fin || []).length}` }),
      action('Fermer', async () => { retour(); }, 'fermer')));
  }
  await accueil();
}
export const sessionTechnique = () => sessionActive;
