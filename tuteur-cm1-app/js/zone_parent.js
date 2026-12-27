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
import { lireEtat, estActif, regler as reglerPlaisir } from './plaisir.mjs';
import { compteur, seanceVideDuJour, rienATravailler, indicateursContenu, dateReculee, nomsNiveaux, calculParent, calculParentLong, CLE_CODE_PARENT, codeValide, codeEnregistre, rappelSauvegarde, tableauNiveaux, reponsesToleres, messageStockage, premiereDate, CLE_DERNIER_EXPORT, CLE_PERSISTANCE, SEUIL_RAPPEL_JOURS } from './parent.mjs';

const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
const jjmm = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '—');

export async function afficherZoneParent({ racine, depot, horloge, retour, ouvrirTechnique = null, rng = rngSysteme, maj = creerMiseAJour() }) {
  document.body.classList.remove('enfant', 'en-exercice'); document.body.classList.add('parent'); racine.classList.remove('large'); vider(racine);
  const msg = el('p', { classe: 'msg', id: 'msg-parent', role: 'status', 'aria-live': 'polite' });
  const dire = (t, k = '') => { msg.textContent = t; msg.className = 'msg ' + k; };
  const btn = (texte, fn, { id, sec = false, petit = false } = {}) => { const b = el('button', { type: 'button', classe: 'btn' + (sec ? ' sec' : '') + (petit ? ' petit' : ''), id, texte }); let pris = false; b.addEventListener('click', async () => { if (pris) return; pris = true; try { await fn(b); } catch (e) { dire(e && e.message ? e.message : String(e), 'etat-ko'); } finally { pris = false; } }); return b; };
  const carte = (titre, id, ...c) => el('section', { classe: 'carte', id }, el('h2', { texte: titre }), ...c);

  // ---- Entrée : code à 4 chiffres (serie-1j, décision 143) ; premier accès ou code oublié : calcul de contrôle, puis choix du code ----
  const champCode = (id, libelle) => el('input', { type: 'password', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '4', autocomplete: 'off', id, 'aria-label': libelle, classe: 'champ champ-code' });
  const MENTION = 'Ce code n’est pas une sécurité forte : il évite seulement que l’enfant ouvre cette zone par hasard.';
  async function choisirCode(apres) {
    const c1 = champCode('code-choix-1', 'Nouveau code à 4 chiffres'); const c2 = champCode('code-choix-2', 'Le même code, une deuxième fois');
    const valider = async () => {
      if (!codeValide(c1.value) || !codeValide(c2.value)) { dire('Le code doit avoir exactement 4 chiffres.', 'etat-ko'); return; }
      if (c1.value !== c2.value) { dire('Les deux codes ne sont pas identiques. Recommencez.', 'etat-ko'); c1.value = ''; c2.value = ''; c1.focus(); return; }
      await depot.ecrireMeta(CLE_CODE_PARENT, { code: c1.value }); await apres();
    };
    c2.addEventListener('keydown', (e) => { if (e.key === 'Enter') valider(); });
    vider(racine);
    racine.append(carte('Choisissez un code', 'choix-code', el('p', { classe: 'aide', texte: 'Choisissez un code à 4 chiffres, puis saisissez-le une deuxième fois. Il remplace le calcul pour entrer dans cette zone.' }), el('p', { classe: 'aide', id: 'mention-code', texte: MENTION }), champ_(c1, 'Code'), champ_(c2, 'Code, encore une fois'),
      el('div', { classe: 'ligne' }, btn('Enregistrer le code', valider, { id: 'code-choix-valider' }), btn('Retour', async () => retour(), { id: 'code-choix-retour', sec: true })), msg));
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

  // ---- Zone parent ----
  let exportFait = false; let donnees = null;
  async function lire() {
    const tout = await depot.lireTout(['tentatives', 'seances']);
    const etat = await depot.lireMeta('etat_moteur');
    return { etat: etat && etat.niveaux ? etat : null, tentatives: tout.tentatives, seances: tout.seances, dernierExport: (await depot.lireMeta(CLE_DERNIER_EXPORT)) || null };
  }
  const maintenantIso = () => new Date(horloge.maintenant()).toISOString();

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
  async function noterExport() { await depot.ecrireMeta(CLE_DERNIER_EXPORT, maintenantIso()); exportFait = true; await rafraichirAffichage(); }

  // Confirmation DANS la page (pas de boîte système) : renvoie true / false.
  function confirmer(zone, { texte, oui, id }) {
    return new Promise((resolve) => {
      const fin = (v) => { vider(zone); resolve(v); };
      vider(zone); zone.append(el('div', { classe: 'bandeau', role: 'alertdialog', id: id + '-boite' }, el('p', { texte, classe: 'grand' }), el('div', { classe: 'ligne' }, btn(oui, async () => fin(true), { id: id + '-oui' }), btn('Annuler', async () => fin(false), { id: id + '-non', sec: true }))));
    });
  }

  const conteneur = el('div', { id: 'contenu-parent' });
  async function ouvrir() { dire(''); vider(racine); racine.classList.add('large'); racine.append(el('h1', { id: 'titre-parent', texte: 'Zone parent' }), conteneur, msg); await rafraichirAffichage(); }

  async function rafraichirAffichage() {
    donnees = await lire(); const aujourdhui = dateLocale(horloge.maintenant());
    const donneesContenu = await chargerDonnees({ lire: lireParFetch }).catch(() => ({}));
    const statutsAffiches = donneesContenu.messages?.statuts_affiches || {};
    // Contexte du moteur (lecture seule : alertes et niveaux restants). Illisible : les cartes qui en dépendent n'apparaissent pas.
    let alertes = []; let restants = null;
    if (donnees.etat) { try { const l = await chargerLots({ lire: lireParFetch }); const ctx = creerContexteMoteur({ lots: l.lots, donnees: donneesContenu }); alertes = alertesParent(ctx, donnees.etat); restants = niveauxRestants(ctx, donnees.etat); } catch (_) { alertes = []; restants = null; } }
    const rap = rappelSauvegarde({ dernierExport: donnees.dernierExport, premiereDate: premiereDate(donnees.seances, donnees.tentatives), aujourdhui });
    const p = await demanderPersistance(); await depot.ecrireMeta(CLE_PERSISTANCE, { ...p, date: maintenantIso() }); const ms = messageStockage(p); const est = await estimerStockage();
    vider(conteneur);

    // D6 : la date de l'iPad a reculé (aucune alerte côté enfant ; rien n'est bloqué ni effacé).
    const recul = dateReculee({ aujourdhui, seances: donnees.seances, tentatives: donnees.tentatives, etat: donnees.etat });
    if (recul) conteneur.append(carte('La date de l’iPad semble fausse', 'alerte-date', el('p', { classe: 'grand etat-att', id: 'texte-alerte-date', texte: `La date de l’iPad (${jjmm(recul.aujourdhui)}) est antérieure à la dernière séance enregistrée (${jjmm(recul.derniere)}).` }),
      el('p', { classe: 'aide', texte: 'Vérifiez Réglages > Général > Date et heure, et activez « Régler automatiquement ». Tant que la date n’est pas corrigée, les séances et les défis peuvent se comporter de façon inattendue. Rien n’est effacé.' })));

    // D5 : « Aujourd'hui : rien à travailler » (la séance du jour est restée vide) et les deux indicateurs de contenu (Q79).
    const rien = rienATravailler({ seanceVide: seanceVideDuJour(donnees.seances, aujourdhui), etat: donnees.etat, alertes, restants, aujourdhui });
    if (rien) conteneur.append(carte('Aujourd’hui : rien à travailler', 'carte-rien', el('p', { classe: 'aide', texte: 'L’enfant a vu un message court et positif. Voici pourquoi il n’y avait rien à lui proposer :' }), el('ul', { id: 'raisons-rien' }, ...rien.raisons.map((r) => el('li', { 'data-raison': r.cle, texte: r.texte })))));
    const ind = indicateursContenu(restants);
    if (ind) conteneur.append(carte('Contenu disponible', 'carte-contenu', el('p', { id: 'ind-restants', classe: 'grand', texte: `Niveaux restants avec contenu : ${ind.restants}` + (ind.restants ? ' (' + Object.entries(ind.par_matiere).map(([m, n]) => `${m} ${n}`).join(', ') + ')' : '') }),
      el('p', { id: 'ind-sans-contenu', classe: 'grand', texte: `Niveaux sans contenu en attente : ${ind.nombre_sans_contenu}` + (ind.nombre_sans_contenu ? ' (' + nomsNiveaux(ind.sans_contenu) + ')' : '') }),
      el('p', { classe: 'aide', texte: 'Un niveau « sans contenu » n’a pas encore d’exercices validés : l’enfant n’y est pour rien.' })));

    if (rap.afficher) conteneur.append(carte('Pensez à sauvegarder', 'rappel-sauvegarde', el('p', { classe: 'grand', texte: rap.texte }), el('p', { classe: 'aide', texte: `Cela fait ${SEUIL_RAPPEL_JOURS} jours ou plus. Exportez la sauvegarde (bouton ci-dessous) et gardez le fichier hors de l’iPad.` })));

    // Série du week-end (étapes 4 à 6) : résumé, thèmes de la semaine et réglages, lancement. Une erreur de lecture du contenu des séries n'empêche jamais le reste de la zone parent.
    try {
      const ouvrirThemes = async () => { vider(conteneur); await afficherThemesSemaine({ racine: conteneur, depot, horloge, retour: async () => { await rafraichirAffichage(); }, lancer: () => { globalThis.location.hash = '#serie'; globalThis.location.reload(); } }); };
      const ouvrirNotions = async () => { vider(conteneur); await afficherNotions({ racine: conteneur, depot, horloge, retour: async () => { await rafraichirAffichage(); } }); };
      const ouvrirCompteRendu = async () => { vider(conteneur); await afficherCompteRendu({ racine: conteneur, depot, horloge, retour: async () => { await rafraichirAffichage(); } }); };
      const ouvrirProgres = async () => { vider(conteneur); await afficherProgres({ racine: conteneur, depot, horloge, retour: async () => { await rafraichirAffichage(); } }); };
      // Emplacement posé tout de suite ; la carte s'y ajoute quand le contenu des séries est lu (le reste de la zone parent n'attend pas).
      const emplacementSerie = el('div', { id: 'emplacement-serie' }); conteneur.append(emplacementSerie);
      carteSerieParent({ depot, horloge, ouvrirThemes, ouvrirNotions, ouvrirCompteRendu, ouvrirProgres, lancer: () => { globalThis.location.hash = '#serie'; globalThis.location.reload(); } }).then((c) => { emplacementSerie.append(c); }).catch((e) => { console.error('serie parent', e); });
    } catch (e) { console.error('serie parent', e); }

    // Sauvegarde
    const fichier = el('input', { type: 'file', accept: 'application/json,.json', id: 'fichier-import', 'aria-label': 'Fichier de sauvegarde à importer' });
    const zoneImport = el('div', { id: 'zone-import' });
    conteneur.append(carte('Sauvegarde', 'carte-sauvegarde', el('p', { id: 'etat-sauvegarde', classe: 'grand', texte: rap.texte }),
      el('p', { classe: 'aide', texte: 'La sauvegarde est la vraie protection des données : exportez chaque dimanche et gardez le fichier hors de l’iPad. Le fichier contient les réponses de l’enfant : ne le déposez ni dans un dépôt public, ni dans un zip partagé.' }),
      el('div', { classe: 'ligne' }, btn('Exporter la sauvegarde', exporterSauvegarde, { id: 'exporter' })),
      el('div', { classe: 'ligne' }, fichier, btn('Importer', async () => {
        const f = fichier.files && fichier.files[0]; if (!f) { dire('Choisissez d’abord un fichier.', 'etat-att'); return; }
        let obj; try { obj = JSON.parse(await f.text()); } catch (_) { dire('Ce fichier n’est pas lisible.', 'etat-ko'); return; }
        try { await validerExport(obj); } catch (e) { dire(e && e.message ? e.message : 'Ce fichier n’est pas une sauvegarde valide.', 'etat-ko'); return; }
        const r = resumerExport(obj);
        const ok = await confirmer(zoneImport, { id: 'confirmer-import', oui: 'Oui, remplacer', texte: `Remplacer TOUTES les données de cet iPad par cette sauvegarde du ${jjmm(r.date.slice(0, 10))} (${compteur(r.tentatives, 'tentative', 'tentatives')}, ${compteur(r.seances, 'séance', 'séances')}) ? Une copie de sécurité de l’état actuel est gardée avant.` });
        if (!ok) { dire('Importation annulée.', 'etat-att'); return; }
        const codeAvant = await depot.lireMeta(CLE_CODE_PARENT).catch(() => undefined); await depot.importer(obj); if (codeEnregistre(codeAvant)) await depot.ecrireMeta(CLE_CODE_PARENT, codeAvant); else await depot.ecrireMeta(CLE_CODE_PARENT, null); await depot.ecrireMeta(CLE_DERNIER_EXPORT, obj.date); await rafraichirAffichage(); dire('Sauvegarde importée. Une copie de sécurité de l’état précédent a été gardée.', 'etat-ok');
      }, { id: 'importer', sec: true })), zoneImport));

    // Stockage
    conteneur.append(carte('Protection du stockage', 'carte-stockage', el('p', { id: 'etat-stockage', classe: 'grand ' + (ms.ok ? 'etat-ok' : 'etat-att'), texte: ms.texte }), est ? el('p', { classe: 'aide', id: 'espace', texte: `Espace utilisé : ${(est.utilise / 1048576).toFixed(1)} Mo.` }) : null));

    // Tableau simple
    const lignes = tableauNiveaux({ etat: donnees.etat, tentatives: donnees.tentatives, statutsAffiches });
    const zoneOuverture = el('div', { id: 'zone-ouverture' });
    const demanderOuverture = async (n) => {
      const ok = await confirmer(zoneOuverture, { id: 'confirmer-ouverture', oui: 'Oui, ouvrir', texte: `Ouvrir « ${n.nom} » dès maintenant, sans attendre que le niveau précédent soit réussi ? L’enfant le verra à sa prochaine séance.` });
      if (!ok) { dire('Ouverture annulée.', 'etat-att'); return; }
      const lu = await depot.lireMeta('etat_moteur');
      if (!lu || !lu.niveaux || !lu.niveaux[n.id]) { dire('Aucun état à modifier.', 'etat-ko'); return; }
      const r = ouvrirNiveau({}, lu, n.id, { date: dateLocale(horloge.maintenant()) });
      await depot.ecrireMeta('etat_moteur', r.etat); await rafraichirAffichage(); dire(`« ${n.nom} » est ouvert.`, 'etat-ok');
    };
    const tab = el('table', { id: 'tableau-niveaux', classe: 'tableau' }, el('caption', { texte: 'Où en est l’enfant' }),
      el('thead', {}, el('tr', {}, ...['Niveau', 'Statut', 'Dernière séance', 'Forme tolérée', 'Action'].map((t) => el('th', { scope: 'col', texte: t })))),
      el('tbody', {}, ...lignes.map((n) => el('tr', { 'data-niveau': n.id }, el('th', { scope: 'row', texte: n.nom }), el('td', { classe: 'statut', texte: n.libelle + (n.ouvert_par_parent ? ' (ouvert à la main)' : '') }), el('td', { texte: jjmm(n.derniere_date) }), el('td', { texte: n.nb_toleres ? String(n.nb_toleres) : '—' }), el('td', {}, ...(n.ouvrable ? [btn('Ouvrir', () => demanderOuverture(n), { id: 'ouvrir-' + n.id, sec: true, petit: true })] : []))))));
    const tol = reponsesToleres(donnees.tentatives, 10);
    conteneur.append(carte('Niveaux', 'carte-niveaux', lignes.length ? el('div', {}, tab, zoneOuverture) : el('p', { id: 'aucun-niveau', classe: 'aide', texte: 'Aucune séance enregistrée pour l’instant : le tableau apparaît après la première séance.' }),
      el('h3', { texte: 'Réponses acceptées en forme tolérée' }),
      el('p', { classe: 'aide', texte: 'Ces réponses ont été comptées justes, sans message à l’enfant : par exemple « ils jouent » pour « jouent », ou 4/8 pour 2/4. Les 10 plus récentes :' }),
      tol.length ? el('ul', { id: 'toleres' }, ...tol.map((t) => el('li', { texte: `${jjmm(t.date)} · ${t.competence_id} · réponse « ${t.reponse} » · ${t.regle_libelle}` }))) : el('p', { id: 'aucune-tolerance', classe: 'aide', texte: 'Aucune pour l’instant.' })));

    // Remise à zéro
    const zoneRaz = el('div', { id: 'zone-raz' });
    const bRaz = btn('Remettre à zéro', async () => {
      if (!exportFait) { dire('Exportez d’abord la sauvegarde : la remise à zéro n’est possible qu’ensuite.', 'etat-att'); return; }
      const ok = await confirmer(zoneRaz, { id: 'confirmer-raz', oui: 'Oui, tout effacer', texte: 'Effacer TOUTES les données de cet iPad (séances, progression, réglages) ? Cette opération ne peut pas être annulée. Une copie de sécurité de dernier recours reste sur l’iPad.' });
      if (!ok) { dire('Remise à zéro annulée.', 'etat-att'); return; }
      await depot.reinitialiser('remise_a_zero'); exportFait = false; await rafraichirAffichage(); dire('Remise à zéro faite. Toutes les données ont été effacées.', 'etat-ok');
    }, { id: 'remise-a-zero', sec: true });
    if (!exportFait) bRaz.setAttribute('aria-disabled', 'true');
    conteneur.append(carte('Remise à zéro', 'carte-raz', el('p', { classe: 'aide', id: 'aide-raz', texte: exportFait ? 'La sauvegarde vient d’être exportée : la remise à zéro est possible.' : 'Pour effacer toutes les données, exportez d’abord la sauvegarde (bouton « Exporter la sauvegarde ») : ce bouton s’active ensuite.' }), el('div', { classe: 'ligne' }, bRaz), zoneRaz));

    // Versions
    const v = await maj.lireVersion().catch(() => null);
    const man = await lireParFetch('./contenu/manifeste.json').then((o) => JSON.parse(new TextDecoder('utf-8').decode(o))).catch(() => null);
    const lots = man && man.lots ? man.lots : [];
    // serie-2b (décisions 171 à 173, 183, 185) : UN seul réglage « Avatar, badges et trésors », éteint par défaut. Éteint : rien ne change à l'écran, aucune donnée écrite. Allumé puis éteint : ce qui est gagné est gardé, mais caché.
    { const pl = await lireEtat(depot); const actifPl = estActif(pl);
      conteneur.append(carte('Avatar, badges et trésors', 'carte-plaisir',
        el('p', { classe: 'aide', id: 'aide-plaisir', texte: 'Éteint par défaut. Allumé : « Ma vitrine » apparaît sur l’accueil de l’enfant ; il y gagne un trésor par séance terminée (un par jour au plus), des badges et des objets pour son avatar. Seules les séances terminées après l’allumage comptent. Éteint : rien n’est montré ; ce qui a été gagné est gardé et réapparaît si vous rallumez.' }),
        btn(actifPl ? 'Allumé (appuyer pour éteindre)' : 'Éteint (appuyer pour allumer)', async () => { await reglerPlaisir(depot, !actifPl, dateLocale(horloge.maintenant())); await ouvrir(); }, { id: 'plaisir-actif' }),
        el('p', { classe: 'aide', id: 'etat-plaisir', texte: actifPl ? `Allumé depuis le ${pl.depuis}.` : 'Éteint.' }))); }
    conteneur.append(carte('Code d’accès', 'carte-code', el('p', { classe: 'aide', texte: MENTION }), btn('Changer le code', async () => choisirCode(ouvrir), { id: 'changer-code', sec: true })));
    conteneur.append(carte('Versions', 'carte-versions', el('ul', { id: 'versions' },
      el('li', { id: 'v-appli', texte: `Application : ${VERSION_APP}` }), el('li', { id: 'v-cache', texte: `Cache hors ligne : ${v && v.version ? v.version : 'inconnu'}` }), el('li', { id: 'v-moteur', texte: `Moteur : ${VERSION_MOTEUR}` }),
      el('li', { id: 'v-contenu', texte: `Contenu : ${lots.length} lots, ${lots.reduce((s, l) => s + (l.exercices || 0), 0)} exercices` }), el('li', { id: 'v-format', texte: `Format de sauvegarde : ${VERSION_FORMAT}` })),
      lots.length ? el('details', {}, el('summary', { texte: 'Détail des lots' }), el('p', { classe: 'aide', id: 'v-lots', texte: lots.map((l) => l.version_lot).join(' · ') })) : null));
    conteneur.append(carte('Page technique', 'carte-technique', el('p', { classe: 'aide', texte: 'Importer une sauvegarde, chercher une mise à jour, séance technique et outils de test.' }), btn('Page technique', async () => { if (ouvrirTechnique) ouvrirTechnique(); else globalThis.location.hash = '#technique'; }, { id: 'ouvrir-technique', sec: true })));
    conteneur.append(el('div', { classe: 'ligne' }, btn('Quitter la zone parent', async () => retour(), { id: 'quitter-parent', sec: true })));
  }

  await porte();
}
