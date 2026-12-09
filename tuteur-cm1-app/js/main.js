// main.js : page technique (4a) et accès à l'atelier d'exercices (4b). Les vrais écrans (E1 à E12) arrivent en 4c et 4d.
import { ouvrirBase } from './db.js';
import { creerDepot, demanderPersistance, estimerStockage } from './depot.js';
import { creerHorloge } from './horloge.js';
import { creerMiseAJour } from './maj.js';
import { resumerExport, validerExport } from './format.js';
import { VERSION_APP } from './version.js';
import { afficherAtelier } from './atelier.js';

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
  racine.replaceChildren(); racine.classList.remove('large'); document.body.classList.remove('en-exercice');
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
  racine.append(carte('Atelier d’exercices (test)', el('p', { class: 'aide', texte: 'Joue des exercices réels un par un pour tester les écrans et les claviers. Rien n’est enregistré.' }), btn('Ouvrir l’atelier', async () => { globalThis.location.hash = '#atelier'; }, false)));
  racine.append(carte('État', infos, btn('Actualiser', rafraichir, true)));

  racine.append(carte('Essai d’écriture',
    el('p', { class: 'aide', texte: 'Écrit une tentative d’essai et l’état de séance dans la même transaction, puis relit la valeur.' }),
    btn('Écrire un essai', async () => {
      const t = horloge.maintenant();
      await depot.enregistrerExercice({ tentative: { seance_id: 'essai', competence_id: 'ESSAI', date: new Date(t).toISOString().slice(0, 10), ms: t }, etatMoteur: { essai: t }, seance: { id: 'essai', date: new Date(t).toISOString().slice(0, 10) } });
      const relu = await depot.lireMeta('etat_moteur'); await rafraichir();
      dire(relu && relu.essai === t ? 'Écrit et relu : ' + new Date(t).toLocaleTimeString('fr-FR') : 'Relecture différente !', relu && relu.essai === t ? 'etat-ok' : 'etat-ko');
    })));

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
        const ok = confirm(`Remplacer TOUTES les données de cet iPad par cette sauvegarde du ${r.date.slice(0, 10)} (${r.tentatives} tentatives, ${r.seances} séances) ? Une copie de sécurité de l’état actuel est faite avant.`);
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
    await route();
  } catch (e) {
    racine.replaceChildren(el('div', { class: 'bandeau' }, el('strong', { texte: 'Le stockage n’est pas disponible. ' }), el('span', { texte: e && e.message ? e.message : String(e) })));
  }
}
async function route() {
  if (globalThis.location.hash === '#atelier') await afficherAtelier({ racine, depot, horloge, version: VERSION_APP, retour: () => { globalThis.location.hash = ''; } });
  else await afficher();
}
globalThis.addEventListener('hashchange', () => { if (depot) route().catch((e) => dire(e && e.message ? e.message : String(e), 'etat-ko')); });
demarrer();
