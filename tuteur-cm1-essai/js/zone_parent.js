// zone_parent.js : zone parent, 4d-1 (adresse #parent). Entrée : bouton « Parents » de l'accueil, puis code à 4 chiffres (PAS une sécurité forte) ; premier accès ou code oublié : calcul de contrôle, puis choix du code.
// Contenu : rappel de sauvegarde (≥ 7 jours), export / import, protection du stockage, tableau simple des niveaux (avec les réponses acceptées en forme tolérée),
// remise à zéro (activée seulement après un export réussi dans cette visite), versions affichées.
import { el } from './composants.js';
import { creerMiseAJour } from './maj.js';
import { demanderPersistance, estimerStockage } from './depot.js';
import { validerExport, resumerExport, VERSION_FORMAT } from './format.js';
import { dateLocale } from './session.js';
import { VERSION_APP, VERSION_MOTEUR } from './version.js';
import { chargerLots, chargerDonnees, lireParFetch } from './chargeur_lots.js';
import { rngSysteme } from './moteur/rng.mjs';
import { ouvrirNiveau } from './moteur/statuts.mjs';
import { alertesParent, niveauxRestants } from './moteur/alertes.mjs';
import { creerContexteMoteur } from './contexte.js';
import { carteSerieParent } from './serie_parent.js';
import { afficherNotions } from './serie_notions_ecran.js';
import { afficherThemesSemaine } from './serie_themes.js';
import { afficherCompteRendu } from './compte_rendu_ecran.js';
import { afficherProgres } from './progres_ecran.js';
import { afficherBilanNiveau } from './bilan_niveau_ecran.js';
import { afficherThemesSemaine as afficherVue, etatLancement } from './serie_themes.js';
import { etatAccueilSerie } from './serie_parent.js';
import { TEXTES_ACCUEIL, choisirAFaire, ligneLancer, ligneResultats, ligneSauvegarde, estPremiereVisite, NOMS_NIVEAUX } from './parent_accueil.mjs';
import { icone } from './parent_icones.js';
import { TEXTES_NOTIONS, TEXTES_INDICES, TEXTES_PARENT, nomsCourts } from './serie_textes.js';
import { normaliserSelection } from './serie_tirage.js';
import { normaliserReglages } from './serie_reglages.js';
import { lireEtatsNotions, ecrireEtatsNotions, filtreDuJour } from './serie_notions_acces.js';
import { chargerSerie } from './chargeur_serie.js';
import { typo } from './messages.js';
import { lireEtat, estActif, regler as reglerPlaisir } from './plaisir.mjs';
import { compteur, seanceVideDuJour, rienATravailler, indicateursContenu, dateReculee, nomsNiveaux, calculParent, calculParentLong, CLE_CODE_PARENT, codeValide, codeEnregistre, rappelSauvegarde, tableauNiveaux, reponsesToleres, messageStockage, premiereDate, CLE_DERNIER_EXPORT, CLE_PERSISTANCE, SEUIL_RAPPEL_JOURS } from './parent.mjs';

const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
const jjmm = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '—');

export async function afficherZoneParent({ racine, depot, horloge, retour, ouvrirTechnique = null, rng = rngSysteme, maj = creerMiseAJour() }) {
  document.body.classList.remove('enfant', 'en-exercice'); document.body.classList.add('parent'); racine.classList.remove('large'); vider(racine);
  const msg = el('p', { classe: 'msg', id: 'msg-parent', role: 'status', 'aria-live': 'polite' });
  const dire = (t, k = '') => { msg.textContent = t; msg.className = 'msg ' + k; };
  const btn = (texte, fn, { id, sec = false, petit = false, gros = false } = {}) => { const b = el('button', { type: 'button', classe: 'btn' + (sec ? ' sec' : '') + (petit ? ' petit' : '') + (gros ? ' gros' : ''), id, texte }); let pris = false; b.addEventListener('click', async () => { if (pris) return; pris = true; try { await fn(b); } catch (e) { dire(e && e.message ? e.message : String(e), 'etat-ko'); } finally { pris = false; } }); return b; };
  const carte = (titre, id, ...c) => el('section', { classe: 'carte', id }, el('h2', { texte: titre }), ...c);

  // ---- Entrée : code à 4 chiffres (serie-1j, décision 143) ; premier accès ou code oublié : calcul de contrôle, puis choix du code ----
  const champCode = (id, libelle) => el('input', { type: 'password', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '4', autocomplete: 'off', id, 'aria-label': libelle, classe: 'champ champ-code' });
  const MENTION = 'Ce code n’est pas une sécurité forte : il évite seulement que l’enfant ouvre cette zone par hasard.';
  async function choisirCode(apres, annuler = null) {
    const c1 = champCode('code-choix-1', 'Nouveau code à 4 chiffres'); const c2 = champCode('code-choix-2', 'Le même code, une deuxième fois');
    const valider = async () => {
      if (!codeValide(c1.value) || !codeValide(c2.value)) { dire('Le code doit avoir exactement 4 chiffres.', 'etat-ko'); return; }
      if (c1.value !== c2.value) { dire('Les deux codes ne sont pas identiques. Recommencez.', 'etat-ko'); c1.value = ''; c2.value = ''; c1.focus(); return; }
      await depot.ecrireMeta(CLE_CODE_PARENT, { code: c1.value }); await apres();
    };
    c2.addEventListener('keydown', (e) => { if (e.key === 'Enter') valider(); });
    vider(racine);
    racine.append(carte('Choisissez un code', 'choix-code', el('p', { classe: 'aide', texte: 'Choisissez un code à 4 chiffres, puis saisissez-le une deuxième fois. Il remplace le calcul pour entrer dans cette zone.' }), el('p', { classe: 'aide', id: 'mention-code', texte: MENTION }), champ_(c1, 'Code'), champ_(c2, 'Code, encore une fois'),
      el('div', { classe: 'ligne' }, btn('Enregistrer le code', valider, { id: 'code-choix-valider' }), btn('Retour', async () => (annuler ? annuler() : retour()), { id: 'code-choix-retour', sec: true })), msg));
  }
  const champ_ = (c, libelle) => el('label', { classe: 'etiquette-champ' }, el('span', { texte: libelle }), c);
  async function calculDeControle(longCalcul) {
    const { question, reponse } = longCalcul ? calculParentLong(rng) : calculParent(rng);
    const champ = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', id: 'calcul-reponse', 'aria-label': 'Résultat du calcul', classe: 'champ' });
    const verifier = () => {
      if (champ.value.trim() === reponse) return choisirCode(ouvrir);
      dire('Ce n’est pas le bon résultat. Cette zone est réservée aux parents.', 'etat-ko'); champ.value = ''; champ.focus();
    };
    champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') verifier(); });
    vider(racine);
    racine.append(carte('Zone réservée aux parents', 'porte', el('p', { classe: 'aide', texte: longCalcul ? 'Code oublié : pour entrer et choisir un nouveau code, résolvez ce calcul.' : 'Pour entrer, résolvez ce calcul.' }), el('p', { classe: 'grand', id: 'calcul-question', texte: `${question} = ?` }), champ,
      el('div', { classe: 'ligne' }, btn('Entrer', verifier, { id: 'calcul-valider' }), btn('Retour', async () => retour(), { id: 'calcul-retour', sec: true })), msg));
  }
  async function porte() {
    const code = codeEnregistre(await depot.lireMeta(CLE_CODE_PARENT).catch(() => null));
    if (!code) return calculDeControle(false);
    const champ = champCode('code-saisie', 'Code à 4 chiffres');
    const verifier = () => {
      if (champ.value === code) return ouvrir();
      dire('Ce n’est pas le bon code.', 'etat-ko'); champ.value = ''; champ.focus();
    };
    champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') verifier(); });
    vider(racine);
    racine.append(carte('Zone réservée aux parents', 'porte', el('p', { classe: 'aide', texte: 'Saisissez votre code à 4 chiffres.' }), champ,
      el('div', { classe: 'ligne' }, btn('Entrer', verifier, { id: 'code-valider' }), btn('Retour', async () => retour(), { id: 'code-retour', sec: true })),
      el('div', { classe: 'ligne' }, btn('Code oublié', async () => calculDeControle(true), { id: 'code-oublie', sec: true, petit: true })), msg));
  }

  // ---- Espace parents (serie-2g, étape 6, décisions PM 305 à 310) : un accueil (un message « À faire », quatre gros boutons, « Autres réglages », « Quitter »), puis des écrans simples ----
  let exportFait = false; let donnees = null; let ecranCourant = null;
  async function lire() {
    const tout = await depot.lireTout(['tentatives', 'seances']);
    const etat = await depot.lireMeta('etat_moteur');
    return { etat: etat && etat.niveaux ? etat : null, tentatives: tout.tentatives, seances: tout.seances, seancesSerie: (await depot.lireMeta('serie_index')) || [], dernierExport: (await depot.lireMeta(CLE_DERNIER_EXPORT)) || null };       // serie-2g (303) : les séances de la série comptent pour le rappel de sauvegarde
  }
  const maintenantIso = () => new Date(horloge.maintenant()).toISOString();
  const lancerSerie = () => { globalThis.location.hash = '#serie'; globalThis.location.reload(); };

  async function exporterSauvegarde() {
    const obj = await depot.exporter(); const texte = JSON.stringify(obj); const nom = 'tuteur-cm1-sauvegarde-' + obj.date.slice(0, 10) + '.json';
    const f = new File([texte], nom, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      try { await navigator.share({ files: [f], title: nom }); }
      catch (e) { if (e && e.name === 'AbortError') { dire('Partage annulé : la sauvegarde n’est pas comptée.', 'etat-att'); return false; } return telecharger(f, nom); }
    } else return telecharger(f, nom);
    await noterExport(); dire('Sauvegarde partagée : ' + nom + '. Gardez le fichier hors de l’iPad.', 'etat-ok'); return true;
  }
  async function telecharger(f, nom) {
    const u = URL.createObjectURL(f); const a = el('a', { href: u, download: nom }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000);
    await noterExport(); dire('Sauvegarde téléchargée : ' + nom + '. Gardez le fichier hors de l’iPad.', 'etat-ok'); return true;
  }
  async function noterExport() { await depot.ecrireMeta(CLE_DERNIER_EXPORT, maintenantIso()); exportFait = true; if (ecranCourant) await ecranCourant(); }

  // Confirmation DANS la page (pas de boîte système) : renvoie true / false.
  function confirmer(zone, { texte, oui, id }) {
    return new Promise((resolve) => {
      const fin = (v) => { vider(zone); resolve(v); };
      vider(zone); zone.append(el('div', { classe: 'bandeau', role: 'alertdialog', id: id + '-boite' }, el('p', { texte, classe: 'grand' }), el('div', { classe: 'ligne' }, btn(oui, async () => fin(true), { id: id + '-oui', gros: true }), btn('Annuler', async () => fin(false), { id: id + '-non', sec: true, gros: true }))));
    });
  }

  const conteneur = el('div', { id: 'contenu-parent' });
  // Chaque écran : « Retour » en haut à gauche, un titre, puis au plus six gros boutons ou un seul réglage.
  function cadre(titre, parent, idTitre = 'titre-ecran') {
    vider(conteneur);
    conteneur.append(el('div', { classe: 'parent-haut' }, btn(TEXTES_ACCUEIL.retour, async () => { dire(''); await parent(); }, { id: 'parent-retour', sec: true, gros: true })), ...(titre ? [el('h2', { id: idTitre, classe: 'parent-titre', texte: titre })] : []), msg);
    const zone = el('div', { id: 'zone-ecran', classe: 'parent-zone' }); conteneur.append(zone); return zone;
  }
  const grosBouton = (zone, { id, verbe, etat = null, icone: ic = null, principal = false, fn }) => {
    const b = el('button', { type: 'button', classe: 'btn gros bouton-parent' + (principal ? ' principal' : ' sec'), id });
    if (ic) b.append(icone(ic)); b.append(el('span', { classe: 'bouton-texte' }, el('span', { classe: 'verbe', texte: verbe }), ...(etat ? [el('span', { classe: 'etat-bouton', id: id + '-etat', texte: etat })] : [])));
    let pris = false; b.addEventListener('click', async () => { if (pris) return; pris = true; try { dire(''); await fn(); } catch (e) { dire(e && e.message ? e.message : String(e), 'etat-ko'); } finally { pris = false; } }); zone.append(b); return b;
  };

  async function ouvrir() {
    dire(''); vider(racine); racine.classList.add('large'); racine.append(conteneur);
    const contenuOk = await chargerSerie({ lire: lireParFetch }).then(() => true).catch(() => false);
    const pv = estPremiereVisite({ selection: await depot.lireMeta('serie_selection'), reglages: await depot.lireMeta('serie_reglages'), notions: await depot.lireMeta('serie_notions') });
    if (pv && contenuOk) return premiereVisite(1);
    return accueil();
  }

  // ---- Première visite (309) : trois questions, une par écran ; « Je ne sais pas » garde la valeur conseillée ----
  async function premiereVisite(k) {
    ecranCourant = null; const contenu = await chargerSerie({ lire: lireParFetch }); const config = contenu.configuration;
    const suite = async () => { if (k < 3) return premiereVisite(k + 1); return accueil(); };
    const retourPv = async () => { if (k === 1) return retour(); return premiereVisite(k - 1); };
    const zone = cadre(`Question ${k} sur 3`, retourPv, 'titre-premiere-visite'); zone.setAttribute('data-premiere-visite', String(k));
    const sel = async (n) => normaliserSelection({ ...(await depot.lireMeta('serie_selection') || {}), ...n }, contenu);
    if (k === 1) {
      zone.append(el('p', { classe: 'grand', id: 'pv-question', texte: 'Quel niveau pour votre enfant ?' }), el('p', { classe: 'aide', id: 'pv-aide', texte: 'Valeur conseillée : niveau 1. Vous pourrez changer à tout moment.' }));
      for (const n of [1, 2, 3]) grosBouton(zone, { id: `pv-niveau-${n}`, verbe: `Niveau ${n} : ${NOMS_NIVEAUX[n]}`, fn: async () => { await depot.ecrireMeta('serie_selection', await sel({ niveau: n, niveaux: { maths: n, francais: n, logique: n, anglais: n } })); await suite(); } });
      grosBouton(zone, { id: 'pv-ne-sais-pas', verbe: 'Je ne sais pas', fn: async () => { await depot.ecrireMeta('serie_selection', await sel({})); await suite(); } });
    } else if (k === 2) {
      zone.append(el('p', { classe: 'grand', id: 'pv-question', texte: 'Combien de temps pour une séance ?' }), el('p', { classe: 'aide', id: 'pv-aide', texte: `Valeur conseillée : ${config.defaut.duree_seance_min} minutes. Vous pourrez changer à tout moment.` }));
      const ecrire = async (v) => { const lu = (await depot.lireMeta('serie_reglages')) || {}; await depot.ecrireMeta('serie_reglages', normaliserReglages({ ...lu, duree_seance_min: v }, config).reglages); await suite(); };
      for (const v of [20, 30, 50].filter((x) => { const b = config.bornes.duree_seance_min; return x >= b.min && x <= b.max && (x - b.min) % b.pas === 0; })) grosBouton(zone, { id: `pv-duree-${v}`, verbe: `${v} minutes`, fn: async () => ecrire(v) });
      grosBouton(zone, { id: 'pv-ne-sais-pas', verbe: 'Je ne sais pas', fn: async () => ecrire(config.defaut.duree_seance_min) });
    } else {
      zone.append(el('p', { classe: 'grand', id: 'pv-question', texte: 'Quelles leçons ont déjà été vues en classe ?' }), el('p', { classe: 'aide', id: 'pv-aide', texte: 'Votre enfant ne verra que ces leçons. Si vous ne savez pas, toutes les leçons déjà proposées restent ouvertes.' }));
      grosBouton(zone, { id: 'pv-lecons', verbe: 'Choisir les leçons', fn: async () => { await ecrireEtatsNotions(depot, await lireEtatsNotions(depot, contenu)); await ecranLecons(accueil); } });
      grosBouton(zone, { id: 'pv-ne-sais-pas', verbe: 'Je ne sais pas', fn: async () => { await ecrireEtatsNotions(depot, await lireEtatsNotions(depot, contenu)); await suite(); } });
    }
  }

  // ---- Accueil (305, 306) ----
  async function accueil() {
    ecranCourant = accueil; donnees = await lire(); const aujourdhui = dateLocale(horloge.maintenant());
    const etat = await etatAccueilSerie({ depot, horloge }).catch(() => null);
    const rap = rappelSauvegarde({ dernierExport: donnees.dernierExport, premiereDate: premiereDate(donnees.seances, donnees.tentatives, donnees.seancesSerie), aujourdhui });
    const recul = dateReculee({ aujourdhui, seances: donnees.seances, tentatives: donnees.tentatives, etat: donnees.etat, seancesSerie: donnees.seancesSerie });
    const textes = { date: TEXTES_ACCUEIL.date, sauvegarde: `Pensez à sauvegarder. ${rap.texte}` };
    if (etat) {
      if (etat.ouvertes.length) { const o = etat.ouvertes[0]; textes.lecons = typo(TEXTES_NOTIONS.ouvert_depuis(jjmm(o.depuis).slice(0, 5), o.libelle)); }
      textes.themes = typo(TEXTES_NOTIONS.coches_sans_effet); textes.indices = typo(TEXTES_INDICES.beaucoup);
      if (etat.bas.length) textes.bas = typo(TEXTES_PARENT.alerte_stock_bas(nomsCourts(etat.bas.map((x) => x.libelle), 4)));
    }
    const faire = choisirAFaire({ recul, sauvegarde: rap, ouvertes: etat ? etat.ouvertes : [], sansEffet: !!(etat && etat.sansEffet), beaucoupIndices: !!(etat && etat.beaucoupIndices), textes });
    const aller = { date: ecranDate, sauvegarde: ecranSauvegarde, lecons: () => ecranLecons(accueil), themes: () => ecranVue('themes', ecranExercices), indices: () => ecranVue('indices', accueil), exercices: ecranExercices };
    vider(conteneur);
    conteneur.append(el('h1', { id: 'titre-parent', classe: 'parent-titre', texte: TEXTES_ACCUEIL.titre }));
    if (faire) { const carteFaire = el('section', { classe: 'carte a-faire', id: 'a-faire' }, el('h2', { classe: 'parent-sous-titre', id: 'a-faire-titre', texte: TEXTES_ACCUEIL.a_faire_titre }), el('p', { classe: 'grand etat-att', id: 'a-faire-texte', 'data-cle': faire.cle, texte: faire.texte }));
      grosBouton(carteFaire, { id: 'a-faire-bouton', verbe: faire.bouton, fn: async () => aller[faire.vers]() }); conteneur.append(carteFaire); }
    const zone = el('div', { id: 'accueil-boutons', classe: 'accueil-boutons' }); conteneur.append(zone);
    grosBouton(zone, { id: 'p-lancer', icone: 'lancer', verbe: TEXTES_ACCUEIL.lancer, etat: etat ? ligneLancer(etat) : 'Durée et niveau', principal: true, fn: ecranLancer });
    grosBouton(zone, { id: 'p-resultats', icone: 'resultats', verbe: TEXTES_ACCUEIL.resultats, etat: etat ? ligneResultats(etat.derniere) : TEXTES_ACCUEIL.aucune_seance, fn: ecranResultats });
    grosBouton(zone, { id: 'p-exercices', icone: 'exercices', verbe: TEXTES_ACCUEIL.exercices, etat: TEXTES_ACCUEIL.etat_exercices, fn: ecranExercices });
    grosBouton(zone, { id: 'p-sauvegarde', icone: 'sauvegarder', verbe: TEXTES_ACCUEIL.sauvegarder, etat: ligneSauvegarde({ jours: rap.jours, jamais: rap.jamais }), fn: ecranSauvegarde });
    conteneur.append(el('div', { classe: 'ligne accueil-bas' }, btn(TEXTES_ACCUEIL.autres, async () => { dire(''); await ecranAutres(); }, { id: 'p-autres', sec: true, gros: true }), btn(TEXTES_ACCUEIL.quitter, async () => retour(), { id: 'quitter-parent', sec: true, gros: true })), msg);
  }

  // ---- La date de l'iPad ----
  async function ecranDate() {
    ecranCourant = ecranDate; donnees = await lire(); const aujourdhui = dateLocale(horloge.maintenant());
    const recul = dateReculee({ aujourdhui, seances: donnees.seances, tentatives: donnees.tentatives, etat: donnees.etat, seancesSerie: donnees.seancesSerie });
    const zone = cadre('La date de l’iPad', accueil);
    if (recul) zone.append(el('section', { classe: 'carte', id: 'alerte-date' }, el('p', { classe: 'grand etat-att', id: 'texte-alerte-date', texte: `La date de l’iPad (${jjmm(recul.aujourdhui)}) est antérieure à la dernière séance enregistrée (${jjmm(recul.derniere)}).` }),
      el('p', { classe: 'aide', texte: 'Vérifiez Réglages > Général > Date et heure, et activez « Régler automatiquement ». Tant que la date n’est pas corrigée, les séances et les défis peuvent se comporter de façon inattendue. Rien n’est effacé.' })));
    else zone.append(el('p', { classe: 'grand etat-ok', id: 'date-bonne', texte: 'La date de l’iPad semble correcte.' }));
  }

  // ---- Lancer une séance : rappel des réglages, « Commencer », « Changer avant de commencer » ----
  async function ecranLancer() {
    ecranCourant = ecranLancer; const zone = cadre(TEXTES_ACCUEIL.lancer, accueil);
    const contenu = await chargerSerie({ lire: lireParFetch }); const e = await etatLancement({ contenu, depot, horloge });
    const { etats } = await filtreDuJour(depot, contenu, dateLocale(horloge.maintenant()));
    const nivTexte = e.selection.niveau_mode === 'par_matiere' ? 'un niveau par matière' : `niveau ${e.selection.niveau} (${NOMS_NIVEAUX[e.selection.niveau]})`;
    const fermees = contenu.notions.filter((n) => etats[n.code] && etats[n.code].etat !== 'vu').length;
    zone.append(el('ul', { id: 'rappel-reglages', classe: 'liste-rappel' }, el('li', { id: 'rappel-duree', texte: `Durée : ${e.reglages.duree_seance_min} minutes` }), el('li', { id: 'rappel-niveau', texte: `Niveau : ${nivTexte}` }),
      el('li', { id: 'rappel-lecons', texte: fermees ? `Leçons vues en classe : ${fermees} leçon${fermees > 1 ? 's' : ''} pas encore vue${fermees > 1 ? 's' : ''}` : 'Leçons vues en classe : toutes' }), el('li', { id: 'rappel-plafond', texte: `Plafond du jour : ${e.reglages.plafond_jour_min} minutes` })));
    const b = grosBouton(zone, { id: 'serie-lancer', verbe: 'Commencer', icone: 'lancer', principal: true, fn: async () => lancerSerie() });
    if (!e.autorise) { b.setAttribute('aria-disabled', 'true'); b.disabled = true; zone.append(e.sansEffet ? el('p', { classe: 'grand etat-att', id: 'lancer-sans-effet', texte: typo(TEXTES_NOTIONS.coches_sans_effet) }) : el('p', { classe: 'grand etat-att', id: 'lancer-refus', texte: `${TEXTES_PARENT.lancer_refus} ${e.refus}` })); }
    grosBouton(zone, { id: 'changer-avant', verbe: 'Changer avant de commencer', fn: ecranExercices });
  }

  // ---- Voir les résultats : la dernière séance, toutes les séances, son niveau, progrès par thème, à travailler ensemble ----
  async function ecranResultats() {
    ecranCourant = ecranResultats; const zone = cadre(TEXTES_ACCUEIL.resultats, accueil);
    const ouvrirCr = async () => { const z = cadre('', ecranResultats); await afficherCompteRendu({ racine: z, depot, horloge, retour: ecranResultats }); };
    const ouvrirProgres = async () => { const z = cadre('', ecranResultats); await afficherProgres({ racine: z, depot, horloge, retour: ecranResultats }); };
    const ouvrirBilan = async () => { const z = cadre('', ecranResultats); await afficherBilanNiveau({ racine: z, depot, horloge, retour: ecranResultats }); };
    grosBouton(zone, { id: 'serie-compte-rendu', verbe: 'Les séances', etat: 'Dernière séance, toutes les séances, à travailler ensemble', icone: 'resultats', fn: ouvrirCr });
    grosBouton(zone, { id: 'serie-bilan', verbe: 'Son niveau', etat: 'Le bilan de niveau', fn: ouvrirBilan });
    grosBouton(zone, { id: 'serie-progres', verbe: 'Progrès par thème', fn: ouvrirProgres });
    const resume = await carteSerieParent({ depot, horloge, ouvrirThemes: null, lancer: lancerSerie, detail: true }); zone.append(resume);
  }

  // ---- Choisir les exercices : niveau, durée, leçons vues en classe, thème précis, moment découverte ----
  async function ecranVue(vue, parent) { ecranCourant = () => ecranVue(vue, parent); const zone = cadre('', parent); await afficherVue({ racine: zone, depot, horloge, retour: parent, vue }); }
  async function ecranLecons(parent) { ecranCourant = () => ecranLecons(parent); const zone = cadre('', parent); await afficherNotions({ racine: zone, depot, horloge, retour: parent }); }
  async function ecranExercices() {
    ecranCourant = ecranExercices; const zone = cadre(TEXTES_ACCUEIL.exercices, accueil);
    const etat = await etatAccueilSerie({ depot, horloge }).catch(() => null);
    const sel = etat ? etat.selection : null; const reg = etat ? etat.reglages : null;
    const themes = sel && sel.etiquettes.length ? `${sel.etiquettes.length} thème${sel.etiquettes.length > 1 ? 's' : ''} choisi${sel.etiquettes.length > 1 ? 's' : ''}` : 'Tous les thèmes';
    grosBouton(zone, { id: 'e-niveau', verbe: 'Niveau', etat: sel ? (sel.niveau_mode === 'par_matiere' ? 'Un niveau par matière' : `Niveau ${sel.niveau} : ${NOMS_NIVEAUX[sel.niveau]}`) : null, fn: () => ecranVue('niveau', ecranExercices) });
    grosBouton(zone, { id: 'e-duree', verbe: 'Durée d’une séance', etat: reg ? `${reg.duree_seance_min} minutes` : null, fn: () => ecranVue('duree', ecranExercices) });
    grosBouton(zone, { id: 'serie-notions', verbe: 'Leçons vues en classe', etat: etat ? (etat.lecons_fermees ? `${etat.lecons_fermees} pas encore vue${etat.lecons_fermees > 1 ? 's' : ''}` : 'Toutes vues') : null, fn: () => ecranLecons(ecranExercices) });
    grosBouton(zone, { id: 'serie-themes', verbe: 'Travailler un thème précis', etat: sel ? themes : null, fn: () => ecranVue('themes', ecranExercices) });
    grosBouton(zone, { id: 'e-decouverte', verbe: 'Moment découverte', etat: sel ? (sel.decouverte ? 'Allumé' : 'Éteint') : null, fn: () => ecranVue('decouverte', ecranExercices) });
  }

  // ---- Sauvegarder ----
  async function ecranSauvegarde() {
    ecranCourant = ecranSauvegarde; donnees = await lire(); const aujourdhui = dateLocale(horloge.maintenant());
    const rap = rappelSauvegarde({ dernierExport: donnees.dernierExport, premiereDate: premiereDate(donnees.seances, donnees.tentatives, donnees.seancesSerie), aujourdhui });
    const zone = cadre(TEXTES_ACCUEIL.sauvegarder, accueil);
    zone.append(el('p', { classe: 'grand', id: 'sauvegarde-sert', texte: 'La sauvegarde garde les résultats de votre enfant si l’iPad a un problème.' }), el('p', { id: 'etat-sauvegarde', classe: 'grand', texte: rap.texte }),
      el('p', { classe: 'aide', texte: 'Gardez ce fichier dans un endroit privé, en dehors de l’iPad. Il contient les réponses de votre enfant.' }));
    grosBouton(zone, { id: 'exporter', verbe: 'Sauvegarder maintenant', icone: 'sauvegarder', principal: true, fn: exporterSauvegarde });
    grosBouton(zone, { id: 'importer-ouvrir', verbe: 'Remettre une ancienne sauvegarde', fn: ecranImport });
  }
  async function ecranImport() {
    ecranCourant = ecranImport; const zone = cadre('Remettre une ancienne sauvegarde', ecranSauvegarde);
    const fichier = el('input', { type: 'file', accept: 'application/json,.json', id: 'fichier-import', 'aria-label': 'Fichier de sauvegarde à remettre' }); const zoneImport = el('div', { id: 'zone-import' });
    zone.append(el('p', { classe: 'grand', texte: 'Choisissez le fichier de sauvegarde. Il remplace tout ce qui est sur cet iPad.' }), el('div', { classe: 'ligne' }, fichier), el('div', { classe: 'ligne' }, btn('Importer', async () => {
      const f = fichier.files && fichier.files[0]; if (!f) { dire('Choisissez d’abord un fichier.', 'etat-att'); return; }
      let obj; try { obj = JSON.parse(await f.text()); } catch (_) { dire('Ce fichier n’est pas lisible.', 'etat-ko'); return; }
      try { await validerExport(obj); } catch (e) { dire(e && e.message ? e.message : 'Ce fichier n’est pas une sauvegarde valide.', 'etat-ko'); return; }
      const r = resumerExport(obj);
      const ok = await confirmer(zoneImport, { id: 'confirmer-import', oui: 'Oui, remplacer', texte: `Remplacer TOUTES les données de cet iPad par cette sauvegarde du ${jjmm(r.date.slice(0, 10))} (${compteur(r.tentatives, 'tentative', 'tentatives')}, ${compteur(r.seances, 'séance', 'séances')}) ? Une copie de sécurité de l’état actuel est gardée avant.` });
      if (!ok) { dire('Importation annulée.', 'etat-att'); return; }
      const codeAvant = await depot.lireMeta(CLE_CODE_PARENT).catch(() => undefined); await depot.importer(obj); if (codeEnregistre(codeAvant)) await depot.ecrireMeta(CLE_CODE_PARENT, codeAvant); else await depot.ecrireMeta(CLE_CODE_PARENT, null); await depot.ecrireMeta(CLE_DERNIER_EXPORT, obj.date); await ecranSauvegarde(); dire('Sauvegarde remise. Une copie de sécurité de l’état précédent a été gardée.', 'etat-ok');
    }, { id: 'importer', gros: true })), zoneImport);
  }

  // ---- Autres réglages : trois groupes (six gros boutons au plus par écran), puis « Tout effacer » tout en bas ----
  async function ecranAutres() {
    ecranCourant = ecranAutres; const zone = cadre(TEXTES_ACCUEIL.autres, accueil);
    grosBouton(zone, { id: 'a-recompenses', verbe: 'Récompenses et histoire', etat: 'Avatar, badges, trésors, missions, histoire', fn: ecranRecompenses });
    grosBouton(zone, { id: 'a-seance', verbe: 'Pendant la séance', etat: 'Indices, top chrono, erreurs refaites, mission papier, anglais', fn: ecranPendant });
    grosBouton(zone, { id: 'a-application', verbe: 'Temps, tuteur et application', etat: 'Plafond du jour, code, mise à jour', fn: ecranApplication });
    const zoneRaz = el('div', { id: 'zone-raz' });
    const bRaz = btn('Tout effacer', async () => {
      if (!exportFait) { dire('Sauvegardez d’abord : « Tout effacer » n’est possible qu’ensuite.', 'etat-att'); return; }
      const ok1 = await confirmer(zoneRaz, { id: 'confirmer-raz', oui: 'Oui, continuer', texte: 'Effacer TOUTES les données de cet iPad (séances, progression, réglages) ?' }); if (!ok1) { dire('Rien n’a été effacé.', 'etat-att'); return; }
      const ok2 = await confirmer(zoneRaz, { id: 'confirmer-raz-2', oui: 'Oui, tout effacer', texte: 'Dernière question : tout sera effacé et cela ne peut pas être annulé. Une copie de sécurité de dernier recours reste sur l’iPad. Tout effacer ?' }); if (!ok2) { dire('Rien n’a été effacé.', 'etat-att'); return; }
      await depot.reinitialiser('remise_a_zero'); exportFait = false; await ecranAutres(); dire('Tout a été effacé.', 'etat-ok');
    }, { id: 'remise-a-zero', sec: true, gros: true });
    if (!exportFait) bRaz.setAttribute('aria-disabled', 'true');
    zone.append(el('div', { classe: 'zone-effacer' }, el('p', { classe: 'aide', id: 'aide-raz', texte: exportFait ? 'La sauvegarde vient d’être faite : vous pouvez tout effacer.' : 'Pour tout effacer, faites d’abord une sauvegarde (bouton « Sauvegarder » de l’accueil).' }), el('div', { classe: 'ligne' }, bRaz), zoneRaz));
  }
  async function ecranRecompenses() {
    ecranCourant = ecranRecompenses; const zone = cadre('Récompenses et histoire', ecranAutres);
    grosBouton(zone, { id: 'r-recompenses', verbe: 'Avatar, badges, trésors et missions', fn: ecranPlaisir });
    grosBouton(zone, { id: 'r-histoire', verbe: 'Histoire (thème)', fn: () => ecranVue('histoire', ecranRecompenses) });
  }
  async function ecranPlaisir() {
    ecranCourant = ecranPlaisir; const zone = cadre('Avatar, badges, trésors et missions', ecranRecompenses);
    const pl = await lireEtat(depot); const actifPl = estActif(pl);
    zone.append(carte('Avatar, badges, trésors et missions', 'carte-plaisir',
      el('p', { classe: 'aide', id: 'aide-plaisir', texte: 'Éteint par défaut. Allumé : « Ma vitrine » apparaît sur l’accueil de l’enfant ; il y gagne un trésor par séance terminée (un par jour au plus), des badges, des missions, des trophées et des objets pour son avatar. Seules les séances terminées après l’allumage comptent. Éteint : rien n’est montré ; ce qui a été gagné est gardé et réapparaît si vous rallumez.' }),
      btn(actifPl ? 'Allumé (appuyer pour éteindre)' : 'Éteint (appuyer pour allumer)', async () => { await reglerPlaisir(depot, !actifPl, dateLocale(horloge.maintenant())); await ecranPlaisir(); }, { id: 'plaisir-actif', gros: true }),
      el('p', { classe: 'aide', id: 'etat-plaisir', texte: actifPl ? `Allumé depuis le ${pl.depuis}.` : 'Éteint.' })));
  }
  async function ecranPendant() {
    ecranCourant = ecranPendant; const zone = cadre('Pendant la séance', ecranAutres);
    grosBouton(zone, { id: 's-indices', verbe: 'Indices', fn: () => ecranVue('indices', ecranPendant) });
    grosBouton(zone, { id: 's-chrono', verbe: 'Top chrono', fn: () => ecranVue('chrono', ecranPendant) });
    grosBouton(zone, { id: 's-erreurs', verbe: 'Erreurs refaites', fn: () => ecranVue('erreurs', ecranPendant) });
    grosBouton(zone, { id: 's-mission', verbe: 'Mission sur papier', fn: () => ecranVue('mission', ecranPendant) });
    grosBouton(zone, { id: 's-anglais', verbe: 'Anglais et voix', fn: () => ecranVue('anglais', ecranPendant) });
  }
  async function ecranApplication() {
    ecranCourant = ecranApplication; const zone = cadre('Temps, tuteur et application', ecranAutres);
    grosBouton(zone, { id: 't-plafond', verbe: 'Plafond du jour', fn: () => ecranVue('plafond', ecranApplication) });
    grosBouton(zone, { id: 't-tuteur', verbe: 'Tuteur (niveaux)', fn: ecranTuteur });
    grosBouton(zone, { id: 't-clavier', verbe: 'Clavier de l’application', fn: () => ecranVue('clavier', ecranApplication) });
    grosBouton(zone, { id: 't-code', verbe: 'Changer mon code', fn: async () => { vider(racine); await choisirCode(async () => { await ouvrir(); await ecranAutres(); await ecranApplication(); }, async () => { await ouvrir(); await ecranAutres(); await ecranApplication(); }); } });
    grosBouton(zone, { id: 't-maj', verbe: 'Mettre à jour', etat: 'Chercher une mise à jour', fn: async () => { if (ouvrirTechnique) ouvrirTechnique(); else globalThis.location.hash = '#technique'; } });
    grosBouton(zone, { id: 't-technique', verbe: 'Informations techniques', fn: ecranTechnique });
  }

  // ---- Tuteur (niveaux) : l'ancien tableau « Où en est l'enfant » ----
  async function ecranTuteur() {
    ecranCourant = ecranTuteur; donnees = await lire(); const aujourdhui = dateLocale(horloge.maintenant());
    const donneesContenu = await chargerDonnees({ lire: lireParFetch }).catch(() => ({})); const statutsAffiches = donneesContenu.messages?.statuts_affiches || {};
    let alertes = []; let restants = null;
    if (donnees.etat) { try { const l = await chargerLots({ lire: lireParFetch }); const ctx = creerContexteMoteur({ lots: l.lots, donnees: donneesContenu }); alertes = alertesParent(ctx, donnees.etat); restants = niveauxRestants(ctx, donnees.etat); } catch (_) { alertes = []; restants = null; } }
    const zone = cadre('Tuteur (niveaux)', ecranApplication);
    const rien = rienATravailler({ seanceVide: seanceVideDuJour(donnees.seances, aujourdhui), etat: donnees.etat, alertes, restants, aujourdhui });
    if (rien) zone.append(carte('Aujourd’hui : rien à travailler', 'carte-rien', el('p', { classe: 'aide', texte: 'L’enfant a vu un message court et positif. Voici pourquoi il n’y avait rien à lui proposer :' }), el('ul', { id: 'raisons-rien' }, ...rien.raisons.map((r) => el('li', { 'data-raison': r.cle, texte: r.texte })))));
    const ind = indicateursContenu(restants);
    if (ind) zone.append(carte('Exercices disponibles', 'carte-contenu', el('p', { id: 'ind-restants', classe: 'grand', texte: `Niveaux restants avec exercices : ${ind.restants}` + (ind.restants ? ' (' + Object.entries(ind.par_matiere).map(([m, n]) => `${m} ${n}`).join(', ') + ')' : '') }),
      el('p', { id: 'ind-sans-contenu', classe: 'grand', texte: `Niveaux sans exercices en attente : ${ind.nombre_sans_contenu}` + (ind.nombre_sans_contenu ? ' (' + nomsNiveaux(ind.sans_contenu) + ')' : '') }),
      el('p', { classe: 'aide', texte: 'Un niveau « sans exercices » n’a pas encore d’exercices validés : l’enfant n’y est pour rien.' })));
    const lignes = tableauNiveaux({ etat: donnees.etat, tentatives: donnees.tentatives, statutsAffiches });
    const zoneOuverture = el('div', { id: 'zone-ouverture' });
    const demanderOuverture = async (n) => {
      const ok = await confirmer(zoneOuverture, { id: 'confirmer-ouverture', oui: 'Oui, ouvrir', texte: `Ouvrir « ${n.nom} » dès maintenant, sans attendre que le niveau précédent soit réussi ? L’enfant le verra à sa prochaine séance.` });
      if (!ok) { dire('Ouverture annulée.', 'etat-att'); return; }
      const lu = await depot.lireMeta('etat_moteur');
      if (!lu || !lu.niveaux || !lu.niveaux[n.id]) { dire('Aucun état à modifier.', 'etat-ko'); return; }
      const r = ouvrirNiveau({}, lu, n.id, { date: dateLocale(horloge.maintenant()) });
      await depot.ecrireMeta('etat_moteur', r.etat); await ecranTuteur(); dire(`« ${n.nom} » est ouvert.`, 'etat-ok');
    };
    const tab = el('table', { id: 'tableau-niveaux', classe: 'tableau' }, el('caption', { texte: 'Où en est l’enfant' }),
      el('thead', {}, el('tr', {}, ...['Niveau', 'Statut', 'Dernière séance', 'Forme tolérée', 'Action'].map((t) => el('th', { scope: 'col', texte: t })))),
      el('tbody', {}, ...lignes.map((n) => el('tr', { 'data-niveau': n.id }, el('th', { scope: 'row', texte: n.nom }), el('td', { classe: 'statut', texte: n.libelle + (n.ouvert_par_parent ? ' (ouvert à la main)' : '') }), el('td', { texte: jjmm(n.derniere_date) }), el('td', { texte: n.nb_toleres ? String(n.nb_toleres) : '—' }), el('td', {}, ...(n.ouvrable ? [btn('Ouvrir', () => demanderOuverture(n), { id: 'ouvrir-' + n.id, sec: true })] : []))))));
    const tol = reponsesToleres(donnees.tentatives, 10);
    zone.append(carte('Niveaux', 'carte-niveaux', lignes.length ? el('div', {}, tab, zoneOuverture) : el('p', { id: 'aucun-niveau', classe: 'aide', texte: 'Aucune séance enregistrée pour l’instant : le tableau apparaît après la première séance.' }),
      el('h3', { texte: 'Réponses acceptées en forme tolérée' }),
      el('p', { classe: 'aide', texte: 'Ces réponses ont été comptées justes, sans message à l’enfant : par exemple « ils jouent » pour « jouent », ou 4/8 pour 2/4. Les 10 plus récentes :' }),
      tol.length ? el('ul', { id: 'toleres' }, ...tol.map((t) => el('li', { texte: `${jjmm(t.date)} · ${t.competence_id} · réponse « ${t.reponse} » · ${t.regle_libelle}` }))) : el('p', { id: 'aucune-tolerance', classe: 'aide', texte: 'Aucune pour l’instant.' })));
  }

  // ---- Informations techniques : versions, protection du stockage (les mots techniques restent ici) ----
  async function ecranTechnique() {
    ecranCourant = ecranTechnique; const zone = cadre('Informations techniques', ecranApplication);
    const v = await maj.lireVersion().catch(() => null);
    const man = await lireParFetch('./contenu/manifeste.json').then((o) => JSON.parse(new TextDecoder('utf-8').decode(o))).catch(() => null); const lots = man && man.lots ? man.lots : [];
    const p = await demanderPersistance(); await depot.ecrireMeta(CLE_PERSISTANCE, { ...p, date: maintenantIso() }); const ms = messageStockage(p); const est = await estimerStockage();
    zone.append(carte('Protection du stockage', 'carte-stockage', el('p', { id: 'etat-stockage', classe: 'grand ' + (ms.ok ? 'etat-ok' : 'etat-att'), texte: ms.texte }), est ? el('p', { classe: 'aide', id: 'espace', texte: `Espace utilisé : ${(est.utilise / 1048576).toFixed(1)} Mo.` }) : null));
    zone.append(carte('Versions', 'carte-versions', el('ul', { id: 'versions' },
      el('li', { id: 'v-appli', texte: `Application : ${VERSION_APP}` }), el('li', { id: 'v-cache', texte: `Cache hors ligne : ${v && v.version ? v.version : 'inconnu'}` }), el('li', { id: 'v-moteur', texte: `Moteur : ${VERSION_MOTEUR}` }),
      el('li', { id: 'v-contenu', texte: `Contenu : ${lots.length} lots, ${lots.reduce((s2, l) => s2 + (l.exercices || 0), 0)} exercices` }), el('li', { id: 'v-format', texte: `Format de sauvegarde : ${VERSION_FORMAT}` })),
      lots.length ? el('details', {}, el('summary', { texte: 'Détail des lots' }), el('p', { classe: 'aide', id: 'v-lots', texte: lots.map((l) => l.version_lot).join(' · ') })) : null));
    zone.append(carte('Page technique', 'carte-technique', el('p', { classe: 'aide', texte: 'Importer une sauvegarde, chercher une mise à jour, séance technique et outils de test.' }), btn('Page technique', async () => { if (ouvrirTechnique) ouvrirTechnique(); else globalThis.location.hash = '#technique'; }, { id: 'ouvrir-technique', sec: true, gros: true })));
  }

  await porte();
}
