// main.js : page technique (4a), séance technique (4c-1), séance de l'enfant et zone parent. L'atelier d'exercices (4b) est retiré de la version pilote (décision PM 19/12).
import { ouvrirBase } from './db.js';
import { creerDepot, demanderPersistance, estimerStockage } from './depot.js';
import { creerHorloge } from './horloge.js';
import { creerMiseAJour } from './maj.js';
import { resumerExport, validerExport } from './format.js';
import { VERSION_APP } from './version.js';
import { afficherSeanceTechnique } from './seance_technique.js';
import { afficherSeanceEnfant } from './seance_enfant.js';
import { afficherTresor, afficherVitrine, afficherAvatar } from './plaisir_ecrans.js';
import { afficherSerie } from './serie.js';
import { INTITULE_CARTE } from './serie_textes.js';
import { preparerEtatTest } from './etat_test.js';
import { afficherZoneParent } from './zone_parent.js';
import { CLE_PERSISTANCE } from './parent.mjs';

const racine = document.getElementById('racine');
const horloge = creerHorloge();
const maj = creerMiseAJour();
const el = (tag, attrs = {}, ...enfants) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'class') n.className = v; else if (k === 'texte') n.textContent = v; else n.setAttribute(k, v); } for (const c of enfants) n.append(c); return n; };
const carte = (titre, ...contenu) => el('section', { class: 'carte' }, el('h2', { texte: titre }), ...contenu);
const msg = el('p', { class: 'msg', role: 'status', 'aria-live': 'polite' });
const dire = (t, classe = '') => { msg.textContent = t; msg.className = 'msg ' + classe; };
const btn = (texte, f, sec = false) => { const b = el('button', { type: 'button', class: 'btn' + (sec ? ' sec' : ''), texte }); b.addEventListener('click', async () => { b.disabled = true; try { await f(); } catch (e) { dire(e && e.message ? e.message : String(e), 'etat-ko'); } finally { b.disabled = false; } }); return b; };

let depot = null;

async function afficher() {
  racine.replaceChildren(); racine.classList.remove('large'); document.body.classList.remove('en-exercice', 'enfant');
  const infos = el('pre', { class: 'detail' });
  const rafraichir = async () => {
    const lignes = [];
    const v = await maj.lireVersion().catch(() => null);
    lignes.push('Version de l\'application : ' + (v && v.version ? v.version : 'inconnue (service worker absent)'));
    const c = await depot.compter(); lignes.push('Contenu : ' + Object.entries(c).map(([k, n]) => `${k} ${n}`).join(', '));
    const p = await demanderPersistance(); lignes.push('Stockage protégé par le système : ' + (!p.disponible ? 'non disponible' : p.accorde ? 'oui' : 'refusé'));
    const e = await estimerStockage(); if (e) lignes.push(`Espace utilisé : ${(e.utilise / 1048576).toFixed(1)} Mo sur ${(e.quota / 1048576).toFixed(0)} Mo`);
    infos.textContent = lignes.join('\n');
  };
  racine.append(carte('Accueil de l’enfant', el('p', { class: 'aide', texte: 'L’icône ouvre l’accueil de l’enfant. Cette page technique s’ouvre depuis la zone parent (bouton « Page technique »).' }), btn('Retour à l’accueil de l’enfant', async () => { globalThis.location.hash = ''; }, true)));
  racine.append(carte('Zone parent (4d-1)', el('p', { class: 'aide', texte: 'Sauvegarde, tableau des niveaux, remise à zéro, versions. Depuis l’accueil de l’enfant : bouton « Parents » (puis code à 4 chiffres).' }), btn('Ouvrir la zone parent', async () => { globalThis.location.hash = '#parent'; }, false)));
  racine.append(carte('Séance de l’enfant (4c-2)', el('p', { class: 'aide', texte: 'Les vrais écrans : accueil, ordre des blocs, exercices, révisions, point fragile, fin. Une vraie séance, enregistrée sur cet iPad.' }), btn('Ouvrir la séance', async () => { globalThis.location.hash = '#seance'; }, false)));
  racine.append(carte(INTITULE_CARTE, el('p', { class: 'aide', texte: 'Séance du week-end tirée au sort selon les choix du parent (top chrono, exercices à un seul essai, mission sur papier). Les choix se font dans la zone parent. Aucune donnée du tuteur n’est modifiée.' }), btn('Ouvrir la série', async () => { globalThis.location.hash = '#serie'; }), btn('Parcours d’essai fixe', async () => { globalThis.location.hash = '#serie-essai'; }, true)));
  racine.append(carte('Séance technique (4c-1)', el('p', { class: 'aide', texte: 'Joue une vraie séance, enregistrée sur cet iPad, avec des écrans minimaux. Les écrans de l’enfant arrivent en 4c-2.' }), btn('Ouvrir la séance technique', async () => { globalThis.location.hash = '#seance-technique'; }, false)));
  const titreEtat = el('h2', { texte: 'État' }); let appuis = 0; const outilsTest = el('section', { class: 'carte', id: 'outils-test', hidden: '' }, el('h2', { texte: 'Outils de test (cachés)' }),
    el('p', { class: 'aide', texte: 'Efface TOUTES les données de cet iPad (une copie de sécurité est gardée) et prépare un état de test où le point à renforcer existe.' }),
    btn('Préparer un état de test', async () => {
      if (!confirm('Effacer TOUTES les données de cet iPad et préparer un état de test ? Une copie de sécurité est gardée. Exportez d’abord si ce sont des données réelles.')) { dire('Annulé.', 'etat-att'); return; }
      const r = await preparerEtatTest({ depot, horloge }); await rafraichir(); dire(`État de test prêt (erreur retenue : ${r.code}). Ouvrez la séance de l’enfant : l’écran de choix de l’ordre doit apparaître.`, 'etat-ok');
    }, true),
    btn('Préparer un état de test avec un défi du Gardien', async () => {
      if (!confirm('Effacer TOUTES les données de cet iPad et préparer un état de test avec un défi du Gardien prêt ? Une copie de sécurité est gardée. Exportez d’abord si ce sont des données réelles.')) { dire('Annulé.', 'etat-att'); return; }
      await preparerEtatTest({ depot, horloge, defi: 'A' }); await rafraichir(); dire('État de test prêt (défi du Gardien, série A). Ouvrez la séance de l’enfant : le défi est proposé après les révisions.', 'etat-ok');
    }, true),
    btn('Préparer un état de test d’entretien libre', async () => {
      if (!confirm('Effacer TOUTES les données de cet iPad et préparer un état de test où il n’y a rien à travailler (entretien libre) ? Une copie de sécurité est gardée. Exportez d’abord si ce sont des données réelles.')) { dire('Annulé.', 'etat-att'); return; }
      await preparerEtatTest({ depot, horloge, defi: 'entretien' }); await rafraichir(); dire('État de test prêt (entretien libre). Ouvrez la séance de l’enfant : quelques questions de révision libre sont proposées.', 'etat-ok');
    }, true));
  titreEtat.addEventListener('click', () => { appuis += 1; if (appuis >= 5) outilsTest.hidden = false; });
  const carteEtat = carte('État', infos, btn('Actualiser', rafraichir, true)); carteEtat.replaceChild(titreEtat, carteEtat.firstChild);
  racine.append(carteEtat, outilsTest);

  const fichier = el('input', { type: 'file', accept: 'application/json,.json', 'aria-label': 'Fichier de sauvegarde à importer' });
  racine.append(carte('Sauvegarde (export et import)',
    el('p', { class: 'aide', texte: 'La sauvegarde est la vraie protection des données : exportez-la régulièrement et gardez le fichier hors de l’iPad.' }),
    el('div', { class: 'ligne' },
      btn('Exporter', async () => {
        const obj = await depot.exporter(); const texte = JSON.stringify(obj);
        const nom = 'tuteur-cm1-sauvegarde-' + obj.date.slice(0, 10) + '.json';
        const f = new File([texte], nom, { type: 'application/json' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: nom }); dire('Sauvegarde partagée : ' + nom, 'etat-ok'); return; } catch (e) { if (e && e.name === 'AbortError') { dire('Partage annulé.', 'etat-att'); return; } } }
        const u = URL.createObjectURL(f); const a = el('a', { href: u, download: nom }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000);
        dire('Sauvegarde téléchargée : ' + nom, 'etat-ok');
      })),
    el('div', { class: 'ligne' }, fichier,
      btn('Importer', async () => {
        const f = fichier.files && fichier.files[0]; if (!f) { dire('Choisissez d’abord un fichier.', 'etat-att'); return; }
        let obj; try { obj = JSON.parse(await f.text()); } catch (_) { dire('Ce fichier n’est pas lisible.', 'etat-ko'); return; }
        await validerExport(obj); const r = resumerExport(obj);
        const ok = confirm(`Remplacer TOUTES les données de cet iPad par cette sauvegarde du ${r.date.slice(0, 10)} (${r.tentatives} tentative(s), ${r.seances} séance(s)) ? Une copie de sécurité de l’état actuel est faite avant.`);
        if (!ok) { dire('Importation annulée.', 'etat-att'); return; }
        await depot.importer(obj); await rafraichir(); dire('Sauvegarde importée. Une copie de sécurité de l’état précédent a été gardée.', 'etat-ok');
      }, true))));

  const bandeau = el('div', { class: 'bandeau', hidden: '' }, el('strong', { texte: 'Une mise à jour est prête.' }), el('div', { class: 'ligne' }, btn('Mettre à jour maintenant', async () => { maj.appliquer(); dire('Mise à jour en cours, la page va se recharger.', 'etat-att'); })));
  racine.append(carte('Mise à jour', el('p', { class: 'aide', texte: 'Une nouvelle version n’est jamais installée toute seule : on l’applique ici, hors séance.' }),
    bandeau, btn('Chercher une mise à jour', async () => { const e = await maj.verifier(); dire(e.miseAJourPrete ? 'Mise à jour prête.' : 'Déjà à jour.', e.miseAJourPrete ? 'etat-att' : 'etat-ok'); }, true)));
  racine.append(msg);
  maj.surPresence((e) => { bandeau.hidden = !e.miseAJourPrete; });
  bandeau.hidden = !maj.etat.miseAJourPrete;
  await rafraichir();
}

async function demarrer() {
  try {
    const db = await ouvrirBase();
    depot = creerDepot(db, { versionApp: VERSION_APP, horloge });
    await maj.demarrer();
    // Protection du stockage demandée à chaque ouverture ; la réponse est notée (jamais supposée) et lue dans la zone parent.
    demanderPersistance().then((p) => depot.ecrireMeta(CLE_PERSISTANCE, { ...p, date: new Date(horloge.maintenant()).toISOString() })).catch(() => {});
    fileRoutes = fileRoutes.then(() => route());
    await fileRoutes;
  } catch (e) {
    racine.replaceChildren(el('div', { class: 'bandeau' }, el('strong', { texte: 'Le stockage n’est pas disponible. ' }), el('span', { texte: e && e.message ? e.message : String(e) })));
  }
}
async function route() {
  document.body.classList.remove('parent', 'enfant', 'en-exercice');   // la zone parent masque l'en-tête technique ; les autres écrans le retrouvent
  const h = globalThis.location.hash;
  if (h === '#technique') { await afficher(); return; }          // serie-1f (décision 91) : la page technique a sa propre adresse
  if (h === '' || h === '#' || h === '#seance') await afficherSeanceEnfant({ racine, depot, horloge, retour: () => { globalThis.location.hash = ''; }, ouvrirParent: () => { globalThis.location.hash = '#parent'; }, ouvrirSerie: () => { globalThis.location.hash = '#serie'; }, ouvrirTechnique: () => { globalThis.location.hash = '#technique'; } });
  else if (h === '#tresor' || h === '#vitrine' || h === '#avatar') { const ctx = { racine, depot, horloge, retour: () => { globalThis.location.hash = ''; }, lireJson: undefined }; await (h === '#tresor' ? afficherTresor(ctx) : h === '#avatar' ? afficherAvatar(ctx) : afficherVitrine(ctx)); }
  else if (h === '#serie') await afficherSerie({ racine, depot, horloge, retour: () => { globalThis.location.hash = ''; } });
  else if (h === '#serie-essai') await afficherSerie({ racine, depot, horloge, mode: 'essai', retour: () => { globalThis.location.hash = ''; } });
  else if (h === '#parent') await afficherZoneParent({ racine, depot, horloge, maj, retour: () => { globalThis.location.hash = ''; globalThis.location.reload(); },   // serie-1j (144) : rechargement à la sortie, pour repartir sans pile « annuler » d'iOS (champs tapés dans la zone parent)
     ouvrirTechnique: () => { globalThis.location.hash = '#technique'; } });
  else if (h === '#seance-technique') await afficherSeanceTechnique({ racine, depot, horloge, version: VERSION_APP, retour: () => { globalThis.location.hash = '#technique'; } });
  else await afficher();                                                  // adresse inconnue : page technique (jamais une page blanche)
}
// Les changements d'adresse sont traités l'un après l'autre : un écran encore en cours de chargement ne peut pas écraser celui qui le suit (serie-1f : l'accueil charge le contenu avant de s'afficher).
let fileRoutes = Promise.resolve();
globalThis.addEventListener('hashchange', () => { if (depot) fileRoutes = fileRoutes.then(() => route()).catch((e) => dire(e && e.message ? e.message : String(e), 'etat-ko')); });
demarrer();
