// seance_enfant.js : les écrans de l'enfant, étape 4c-2 (adresse #seance).
// E1 accueil, E2 choix de l'ordre des blocs, annonce de bloc, exercices (E3/E4/E5 de 4b), exemple travaillé, prérequis (E6), proposition de défi (E7, simple, 4c-3 le complète), fin provisoire.
// Aucun chrono, aucune barre « Étape k sur N » (décision PM Q-C9), aucun bouton technique. Le texte vient des messages de la spec v3.1 (première variante, sans pseudo : Q-C10).
import { chargerLots, chargerDonnees, lireParFetch } from './chargeur_lots.js';
import { creerContexteMoteur } from './contexte.js';
import { creerSession } from './session.js';
import { capturerInteractions } from './interactions.js';
import { creerExercice, creerExempleTravaille, creerClavier, creerChampTexte, creerChoix, brancher, el, illustration } from './composants.js';
import { lireReglages } from './reglages.js';
import { CONFIG_DEFAUT } from './moteur/config.mjs';
import { rngSysteme } from './moteur/rng.mjs';
import { lignesCarte } from './carte.mjs';
import { texteMessage, definirVariante, varianteDepuisSeances, MA_CARTE } from './textes.js';
import { typo, BOUTONS } from './messages.js';
import { TEXTES_ENFANT } from './serie_textes.js';
import { lireEtat, estActif, tresorEnAttente, enregistrerFinSeance } from './plaisir.mjs';
import { TEXTES_PLAISIR } from './plaisir_ecrans.js';
import { evaluerBadges, blocBadgesFin } from './plaisir_badges.js';
import { dateLocale } from './session.js';

const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
const NOM_MATIERE = { FRA: 'Les fractions', ACC: 'L’accord sujet-verbe' };
const NOM_BLOC = { revisions: 'Révisions', theme: 'Thème de la semaine', fragile: 'Point à renforcer', defis: 'Un défi', entretien: 'Entretien libre' };
const TITRE_DEFI = { A: 'Défi du Gardien', B: 'Défi du Gardien', C1: 'Visite du Gardien', C2: 'Visite du Gardien', R1: 'Révision' };   // libellés de messages.json (boutons)
const MESSAGE_BLOC = { revisions: 'bloc_revisions', theme: 'bloc_theme', fragile: 'bloc_fragile', entretien: 'entretien_libre_debut' };
let arreterCapture = null;

export async function afficherSeanceEnfant({ racine, depot, horloge, retour, ouvrirParent = null, ouvrirSerie = null, ouvrirTechnique = null }) {
  vider(racine); racine.classList.add('large'); document.body.classList.add('enfant'); document.body.classList.remove('en-exercice');
  if (arreterCapture) { arreterCapture(); arreterCapture = null; }
  let ctx; let donnees;
  try { const l = await chargerLots({ lire: lireParFetch }); donnees = await chargerDonnees({ lire: lireParFetch }); ctx = creerContexteMoteur({ lots: l.lots, donnees }); }
  catch (e) {
    // serie-1f (décision 91) : même si le contenu ne se charge pas, un parent peut atteindre la page technique (import, mise à jour) et la zone parent.
    const pas = (t, f, id) => { const b = el('button', { type: 'button', classe: 'btn sec', id, texte: t }); b.addEventListener('click', () => f()); return b; };
    racine.append(el('div', { classe: 'bandeau' }, el('strong', { texte: 'Le contenu n’est pas lisible. Demande à un parent. ' }), el('span', { id: 'erreur-contenu', texte: e && e.message ? e.message : String(e) })),
      el('div', { classe: 'ligne' }, ouvrirParent ? pas('Zone parent', ouvrirParent, 'erreur-zone-parent') : null, ouvrirTechnique ? pas('Page technique', ouvrirTechnique, 'erreur-page-technique') : null));
    return;
  }
  const reglages = await lireReglages(depot);
  try { const sel = await depot.lireMeta('serie_selection'); reglages.clavier_app = !(sel && sel.clavier_app === false); } catch (_) { reglages.clavier_app = true; }   // serie-2h : clavier de lettres (décision PM 404)
  const session = creerSession({ ctx, depot, horloge, rng: rngSysteme });
  globalThis.__seance = session;
  const msg = (id, rang) => texteMessage(donnees.messages, id, rang);   // rang absent : variante de la séance en cours (rotation sans écriture, voir textes.js)
  // Variante = nombre de séances terminées avant la séance en cours, modulo 3 (donnée déjà enregistrée ; aucune nouvelle écriture).
  const majVariante = async (idSeance) => { const t = await depot.lireTout(['seances']).catch(() => ({})); definirVariante(varianteDepuisSeances(t.seances, idSeance)); };
  let dernierBloc = null; let defiAnnonce = null;   // défi dont l'enfant a vu l'invitation (acceptée ou reprise)
  const INVIT = { A: 'gardien_invitation', B: 'gardien_serie_b', C1: 'visite_invitation', C2: 'visite_invitation' };
  const RAPPEL = { A: 'defi_reprise_A', B: 'defi_reprise_B', C1: 'defi_reprise_visite', C2: 'defi_reprise_visite' };   // défi déjà accepté : une phrase, aucune question
  const FOND = { terminer: 'Terminer pour aujourd’hui', oui: 'Oui', pas_aujourdhui: 'Pas aujourd’hui' };
  const bt = (k) => typo(((donnees.messages && donnees.messages.boutons) || {})[k] || FOND[k]);   // libellés de messages.json (BOUTONS de messages.js n'a que ceux des exercices)

  const ecran = (...noeuds) => { document.body.classList.add('enfant'); document.body.classList.remove('en-exercice'); vider(racine); racine.append(el('div', { classe: `ecran-enfant f-${reglages.police}` }, ...noeuds)); };
  const gros = (texte, fn, { id, sec = false } = {}) => { const b = el('button', { type: 'button', classe: `btn gros${sec ? ' sec' : ''}`, id, texte }); let pris = false; brancher(b, async () => { if (pris) return; pris = true; try { await fn(); } catch (e) { pris = false; erreur(e); } }, reglages.declenchement); return b; };
  const erreur = (e) => { console.error('seance_enfant', e && e.stack ? e.stack : e); const p = document.getElementById('msg-erreur') || el('p', { id: 'msg-erreur', classe: 'msg etat-ko', role: 'alert' }); p.textContent = `Un souci est survenu (${e && e.code ? e.code : 'erreur'}). Rien n’est perdu : demande à un parent.`; if (!p.isConnected) racine.append(p); };
  const piedTerminer = () => el('div', { classe: 'ligne pied-terminer' }, gros(bt('terminer'), async () => fin(await session.terminerSeance()), { id: 'terminer-seance', sec: true }));

  // ---- Messages du moteur affichés tout de suite (« avec_defi ») : un écran, un bouton ; rien s'il n'y en a pas ----
  const textesDe = (messages) => (messages || []).map((m) => texteMessage(donnees.messages, m.message)).filter(Boolean);
  function ecranMessages(titre, textes, suite) {
    if (!textes.length) return suite();
    return ecran(el('h1', { id: 'titre-message', texte: titre }), el('div', { classe: 'carte' }, ...textes.map((t) => el('p', { classe: 'grand texte-message', texte: t }))), gros(BOUTONS.suivant, suite, { id: 'suite-message' }), piedTerminer());
  }

  // ---- E1 : accueil ----
  // Entrée de la zone parent : un coin SANS libellé, appui long de 1,5 s (sur l'accueil seulement). Le calcul de contrôle se fait dans la zone parent.
  // serie-1j (décision 142) : un petit bouton « Parents » (44 points au moins) remplace l'appui long ; la porte de la zone parent est le code (zone_parent.js).
  const boutonParents = () => {
    if (!ouvrirParent) return null;
    const b = el('button', { type: 'button', id: 'parents', classe: 'btn-parents', texte: 'Parents' });
    b.addEventListener('click', () => ouvrirParent());
    return b;
  };
  // « Ma carte » (4e-1) : liste en lecture seule, ouverte par un bouton de l'accueil (jamais pendant un exercice). Un appui sur une ligne ne fait rien.
  const boutonCarte = () => gros(MA_CARTE.titre, () => ecranCarte(), { id: 'ma-carte', sec: true });
  // serie-1f (décision 92) : accès à la Série du week-end, visible tous les jours ; le refus du budget du jour s'affiche dans la série elle-même.
  const boutonSerie = () => (ouvrirSerie ? gros(TEXTES_ENFANT.serie_accueil, () => ouvrirSerie(), { id: 'serie-weekend', sec: true }) : null);
  // serie-2b : boutons de la couche « Avatar, badges et trésors », seulement si le parent l'a allumée (sinon rien : l'accueil est identique à serie-2a).
  let boutonsPlaisir = [];
  const lireBoutonsPlaisir = async () => { const e = await lireEtat(depot); if (!estActif(e)) return []; const b = []; if (tresorEnAttente(e)) b.push(gros(TEXTES_PLAISIR.tresor_attend, () => { globalThis.location.hash = '#tresor'; }, { id: 'tresor-attend' })); b.push(gros(TEXTES_PLAISIR.ma_vitrine, () => { globalThis.location.hash = '#vitrine'; }, { id: 'ma-vitrine', sec: true })); return b; };
  const colonneAccueil = (...b) => el('div', { classe: 'colonne boutons-accueil' }, ...b.filter(Boolean), ...boutonsPlaisir);
  async function ecranCarte() {
    const etat = await depot.lireMeta('etat_moteur').catch(() => null);
    const regions = lignesCarte({ etat, statutsAffiches: MA_CARTE.statuts, libelleNiveau: (n) => MA_CARTE.niveau.replace('{n}', n) });
    ecran(el('h1', { id: 'titre-carte', texte: MA_CARTE.titre }),
      ...regions.map((r) => el('div', { classe: 'carte region-carte', id: 'region-' + r.matiere }, el('h2', { texte: MA_CARTE.regions[r.matiere] }),
        el('ul', { classe: 'liste-carte' }, ...r.lignes.map((l) => el('li', { 'data-niveau': r.matiere + '-N' + l.rang }, el('span', { classe: 'niveau-carte', texte: l.texte }), el('span', { classe: 'statut-carte', texte: l.statut })))))),
      gros(MA_CARTE.fermer, () => accueil(), { id: 'fermer-carte', sec: true }));
  }
  async function accueil() {
    if (arreterCapture) { arreterCapture(); arreterCapture = null; }
    let sit = await session.charger();
    if (sit.type === 'ancienne') { await session.cloturerAncienne(); sit = await session.charger(); }       // décision PM Q-C7 : l'enfant n'a rien à décider
    await majVariante(sit.seance && sit.seance.id);
    boutonsPlaisir = await lireBoutonsPlaisir();
    const carteMatiere = (m) => el('div', { classe: 'carte carte-matiere', id: 'carte-matiere' }, el('p', { classe: 'etiquette', texte: 'Aujourd’hui' }), el('h2', { texte: NOM_MATIERE[m] }));
    if (sit.type === 'reprise') return ecran(illustration('accueil'), el('h1', { texte: 'On continue !' }), carteMatiere(sit.seance.matiere), gros('Reprendre', () => demarrerCapture().then(avancer), { id: 'reprendre' }), colonneAccueil(boutonCarte(), boutonSerie()), boutonParents());
    if (sit.type === 'terminee_aujourdhui') return ecran(illustration('accueil'), el('div', { classe: 'carte' }, el('p', { classe: 'grand', id: 'limite-jour', texte: sit.bonus_fait ? msg('limite_jour') : sit.seance && sit.seance.fin === 'terminee_par_enfant' ? msg('fin_arretee') : msg('limite_jour_une_seance') })), colonneAccueil(boutonCarte(), boutonSerie()), boutonParents());   // serie-1f : plus de bouton « Fermer » (l'accueil EST l'écran d'ouverture, il n'y a plus d'écran où fermer)
    return ecran(illustration('accueil'), el('h1', { id: 'texte-accueil', texte: msg('accueil') }), carteMatiere(sit.matiere), gros('Commencer', async () => { const o = await session.commencer(); demarrerCapture(); await ecranMessages('Le Gardien', textesDe((o.messages || []).filter((m) => !(o.reprises || []).some((r) => r.competence_id === m.competence_id && m.message === INVIT[r.type_defi]))), avancer); }, { id: 'commencer' }), colonneAccueil(boutonCarte(), boutonSerie()), boutonParents());   // défi repris : pas de nouvelle invitation, l'écran de rappel s'en charge
  }
  const demarrerCapture = async () => { if (arreterCapture) arreterCapture(); arreterCapture = capturerInteractions(session); };

  // ---- E2 : ordre des blocs (l'enfant choisit l'ordre, jamais le contenu) ----
  async function avancer() {
    const s = session.seance();
    if (s && s.ordre && s.ordre.length > 1 && s.servies === 0 && !s.courante) {
      const boutons = s.ordre.map((b) => gros(`Commencer par : ${NOM_BLOC[b]}`, async () => { await session.choisirOrdre([b, ...s.ordre.filter((x) => x !== b)]); await etape(); }, { id: `ordre-${b}`, sec: b !== s.ordre[0] }));
      return ecran(el('h1', { id: 'texte-ordre', texte: msg('choix_ordre') }), el('p', { classe: 'aide', texte: `Les révisions viennent toujours d’abord. Ensuite : ${s.ordre.map((b) => NOM_BLOC[b]).join(', ')}.` }), el('div', { classe: 'colonne' }, ...boutons));
    }
    await etape();
  }

  // ---- Annonce de bloc : une phrase, un bouton ----
  function annonceBloc(bloc, suite) {
    return ecran(el('h1', { id: 'titre-bloc', texte: NOM_BLOC[bloc] }), el('p', { classe: 'grand', id: 'texte-bloc', texte: msg(MESSAGE_BLOC[bloc]) }), gros(BOUTONS.suivant, suite, { id: 'suite-bloc' }), piedTerminer());
  }

  async function etape() {
    session.noter();
    const et = await session.suivante();
    if (et.kind === 'fin') return fin(et);
    const bloc = et.bloc;
    if (MESSAGE_BLOC[bloc] && bloc !== dernierBloc) { dernierBloc = bloc; return annonceBloc(bloc, async () => { session.noter(); await montrer(et); }); }
    dernierBloc = bloc; await montrer(et);
  }

  async function montrer(et) {
    const echec = (e) => erreur(e);
    if (et.kind === 'defi_question' && defiAnnonce !== `${et.competence_id}|${et.type_defi}`) {          // défi repris (D10) ou séance rouverte : on rappelle de quoi il s'agit
      defiAnnonce = `${et.competence_id}|${et.type_defi}`;
      const textes = [RAPPEL[et.type_defi], et.type_defi === 'A' || et.type_defi === 'B' ? 'gardien_indice' : null].filter(Boolean).map((id) => texteMessage(donnees.messages, id)).filter(Boolean);
      return ecranMessages(TITRE_DEFI[et.type_defi] || 'Le Gardien', textes, () => montrer(et));
    }
    if (et.kind === 'exercice' || et.kind === 'defi_question') {
      document.body.classList.add('en-exercice'); vider(racine);
      const c = creerExercice({ ex: et.exercice, config: CONFIG_DEFAUT, rng: rngSysteme, horloge, reglages, surEvenement: () => {}, montrerReponse: et.kind === 'exercice',
        surFin: async (resultat) => { try { if (et.kind === 'exercice') await session.terminerExercice(resultat); else { const r = await session.terminerQuestionDefi(resultat); if (r.defi_termine) return await ecranMessages('Le Gardien', textesDe(r.messages), etape); } await etape(); } catch (e) { echec(e); } } });
      racine.append(c.noeud, piedTerminer()); c.focus(); return;
    }
    if (et.kind === 'exemple') {
      document.body.classList.add('en-exercice'); vider(racine);
      racine.append(creerExempleTravaille({ ex: et.source, reglages, surCompris: async () => { try { await session.terminerExemple(); await etape(); } catch (e) { echec(e); } } }).noeud, piedTerminer()); return;
    }
    if (et.kind === 'prerequis') return prerequis(et);
    if (et.kind === 'defi') {
      const texte = texteMessage(donnees.messages, et.message || 'gardien_invitation') || 'Tu veux relever un défi ?';
      return ecran(el('h1', { id: 'titre-defi', texte: TITRE_DEFI[et.type_defi] || 'Un défi' }), el('div', { classe: 'carte' }, el('p', { classe: 'grand', id: 'texte-defi', 'data-type-defi': et.type_defi, texte })),
        el('div', { classe: 'colonne' },
          gros(bt('oui'), async () => { const r = await session.repondreProposition(true); defiAnnonce = `${et.competence_id}|${et.type_defi}`; await ecranMessages('Le Gardien', textesDe(r.messages), etape); }, { id: 'defi-oui' }),
          gros(bt('pas_aujourdhui'), async () => { const r = await session.repondreProposition(false); await ecranMessages('Le Gardien', textesDe(r.messages), etape); }, { id: 'defi-non', sec: true })), piedTerminer());
    }
    ecran(el('p', { texte: 'Étape inconnue.' }), piedTerminer());
  }

  // ---- E6 : question de prérequis (une seule tentative, pas d'indice ; « Je passe » compte comme non réussi : Q-C4) ----
  function prerequis(et) {
    document.body.classList.add('en-exercice'); vider(racine);
    const g = et.gabarit; let saisie = null;
    const termine = async (arg) => { try { await session.terminerPrerequis(arg); await etape(); } catch (e) { erreur(e); } };
    const bV = el('button', { type: 'button', classe: 'btn valider', 'aria-disabled': 'true', id: 'valider-prerequis', texte: 'Valider' });
    const bP = el('button', { type: 'button', classe: 'btn sec passe', id: 'passer-prerequis', texte: BOUTONS.je_passe });
    const majV = () => bV.setAttribute('aria-disabled', saisie && saisie.complet() ? 'false' : 'true');
    if (g === 'saisie_fraction' || g === 'saisie_nombre') saisie = creerClavier({ mode: g === 'saisie_fraction' ? 'fraction' : 'nombre', reglages, surChange: () => majV() });
    else if (g === 'oui_non') saisie = creerChoix({ choix: [{ id: 'oui', texte: 'Oui' }, { id: 'non', texte: 'Non' }], reglages, groupe: 'Oui ou non', surChoix: () => majV() });   // deux boutons : aucune saisie absurde possible
    else saisie = creerChampTexte({ surSaisie: () => majV(), surEntree: () => valider(), clavier: reglages.clavier_app === true, declenchement: reglages.declenchement });
    let pris = false;
    const valider = () => { if (pris || !saisie.complet()) return; pris = true; saisie.desactiver(); termine({ reponse: saisie.valeur() }); };
    brancher(bV, valider, reglages.declenchement); brancher(bP, () => { if (pris) return; pris = true; termine({ passe: true }); }, reglages.declenchement);
    majV();
    racine.append(el('section', { classe: `exercice t${reglages.taille_touche} f-${reglages.police} g-${g}`, 'data-prerequis': et.code, 'data-gabarit': g },
      el('div', { classe: 'enonce' }, el('p', { classe: 'consigne', id: 'question-prerequis', texte: typo(et.question) }), el('p', { classe: 'aide', id: 'prerequis-sans-indice', texte: texteMessage(donnees.messages, 'prerequis_sans_indice') })), saisie.noeud, el('div', { classe: 'actions ligne' }, bV, bP)), piedTerminer());
    if (saisie.focus) saisie.focus();
  }

  // ---- E9 fin de séance (4d-3) et E12 « rien à travailler » (message de l'enfant ; la raison détaillée est dans la zone parent) ----
  async function fin(f) {
    if (arreterCapture) { arreterCapture(); arreterCapture = null; }
    await majVariante(session.seance() && session.seance().id);
    dernierBloc = null;
    let texte;
    if (f.vide) texte = texteMessage(donnees.messages, 'rien_a_travailler');
    else if (f.raison === 'entretien_libre') texte = texteMessage(donnees.messages, 'entretien_libre_fin');
    else if (f.raison === 'terminee_par_enfant') texte = texteMessage(donnees.messages, 'fin_arretee');   // « Terminer pour aujourd'hui » : jamais « Mission faite »
    else texte = msg('au_revoir');
    const interrompu = (f.interrompus || []).length ? texteMessage(donnees.messages, 'defi_garde') : null;
    // E9 (4d-3) : une phrase sur ce qui a été fait (la matière, jamais de chiffre ni de score), puis la phrase de suite. Rien après une séance arrêtée par l'enfant ni un écran vide.
    const sc = session.seance(); const matiere = sc && sc.matiere;
    const fait = !f.vide && f.raison !== 'terminee_par_enfant' && f.raison !== 'entretien_libre' && (f.temps_actif_ms || 0) > 0 && matiere ? texteMessage(donnees.messages, 'fin_travaille_' + matiere) : '';
    // serie-2b (décision 180) : séance terminée = écran de fin atteint ; pas une séance arrêtée par l'enfant, ni un écran vide. Réglage éteint : rien n'est lu ni écrit.
    let boutonTresor = null; let blocBadges = null; const sc2 = session.seance();
    if (!f.vide && f.raison !== 'terminee_par_enfant' && sc2 && sc2.id) { const dj = dateLocale(horloge.maintenant()); const r = await enregistrerFinSeance(depot, { source: 'tuteur', id: sc2.id, date: dj }).catch(() => null); if (r && r.nouvelle) { const bs = await evaluerBadges(depot, { date: dj }).catch(() => []); if (bs.length) blocBadges = blocBadgesFin(bs); } if (r && r.tresor) boutonTresor = gros(TEXTES_PLAISIR.tresor_attend, () => { globalThis.location.hash = '#tresor'; }, { id: 'tresor-attend' }); }
    ecran(el('div', { classe: 'carte' }, f.raison === 'cloture' ? el('p', { classe: 'grand', id: 'texte-fin-proche', texte: msg('fin_proche') }) : null, fait ? el('p', { classe: 'grand', id: 'texte-fin-fait', texte: fait }) : null, el('p', { classe: 'grand', id: 'texte-fin', texte }), interrompu ? el('p', { classe: 'grand', id: 'texte-defi-interrompu', texte: interrompu }) : null), blocBadges, boutonTresor, gros('Fermer', async () => retour(), { id: 'fermer' }));
  }
  await accueil();
}
