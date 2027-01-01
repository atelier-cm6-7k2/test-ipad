// compte_rendu.mjs : le compte rendu de séance de la série, pour le PARENT seulement (serie-2c, décisions PM 188 à 192). Fonctions PURES : aucun stockage, aucune horloge, aucun DOM.
//  - copieDe : ce qui a été affiché à l'enfant (consigne, choix dans l'ordre, bonne réponse, figure, texte) ; rangé dans la séance dès serie-2c (190), pour qu'une correction du contenu ne change pas un ancien compte rendu.
//  - construireCompteRendu : traduit une séance enregistrée (nouvelle ou ancienne, sans copie) en lignes lisibles. Pour une ancienne séance, l'exercice est relu dans le contenu actuel ; s'il a changé depuis, la ligne le dit.
//  - htmlCompteRendu : fichier HTML autonome pour la feuille de partage. Tout texte tapé passe par esc() : jamais interprété comme du HTML. Aucun prénom.
import { corriger } from './serie_correction.js';
import { usageIndices, texteIndices, texteUsageIndices } from './serie_indices.mjs';

export const CLE_NOTES = 'serie_notes';
// Notes du parent (serie-2c, décision PM 195) : rangées dans meta (donc dans la sauvegarde), jamais montrées à l'enfant, jamais dans le fichier partagé.
export const ETATS_NOTE = Object.freeze({ revu: 'Revu ensemble', a_retravailler: 'À retravailler', pas_clair: 'Énoncé pas clair' });
export const NOTE_MAX = 200;
export const cleNote = (seanceId, exerciceId) => `${seanceId}|${exerciceId}`;
export function normaliserNotes(brut) {
  const out = {}; if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return out;
  for (const [k, v] of Object.entries(brut)) { if (!v || typeof v !== 'object') continue; const etat = Object.keys(ETATS_NOTE).includes(v.etat) ? v.etat : null; const texte = typeof v.texte === 'string' ? v.texte.slice(0, NOTE_MAX) : ''; if (!etat && !texte.trim()) continue; out[k] = { etat, texte, exercice: typeof v.exercice === 'string' ? v.exercice : k.split('|')[1], seance_debut_ms: Number.isFinite(v.seance_debut_ms) ? v.seance_debut_ms : 0, seance_date: typeof v.seance_date === 'string' ? v.seance_date : '' }; }
  return out;
}
// Change l'état (ou le texte) d'une note ; revient sans la note si elle est vide. Fonction pure.
export function changerNote(notes, { seance, exerciceId, etat, texte }) {
  const n = normaliserNotes(notes); const cle = cleNote(seance.id, exerciceId); const avant = n[cle] || { etat: null, texte: '' };
  const prochain = { etat: etat === undefined ? avant.etat : (etat === avant.etat ? null : etat), texte: texte === undefined ? avant.texte : String(texte).slice(0, NOTE_MAX) };
  if (!prochain.etat && !prochain.texte.trim()) delete n[cle]; else n[cle] = { ...prochain, exercice: exerciceId, seance_debut_ms: seance.debut_ms, seance_date: seance.date };
  return n;
}
const NOMS_DOMAINES = { maths: 'Mathématiques', francais: 'Français', logique: 'Logique', anglais: 'Anglais' };
export const nomDomaine = (d) => NOMS_DOMAINES[d] || (d ? String(d) : 'Autre');

// Ce qui est affiché : copie légère et autonome (aucune référence à l'exercice vivant).
export function copieDe(ex, choixAffiches = null, texte = null) {
  let attendue = null; try { attendue = corriger(ex, null).attendue; } catch (_) { attendue = null; }   // une mission sur papier n'a pas de réponse attendue
  const c = { type: ex.type, consigne: ex.consigne, attendue };
  if (ex.type === 'vrai_faux') c.affirmation = ex.affirmation;
  if (ex.figure && ex.figure.type !== undefined) c.figure = JSON.parse(JSON.stringify(ex.figure));
  if (ex.unite) c.unite = ex.unite;
  if (ex.lang) c.lang = ex.lang;
  if (ex.type === 'qcm') c.choix = (choixAffiches || ex.choix).map((x) => ({ id: x.id, texte: x.texte, ...(x.figure ? { figure: JSON.parse(JSON.stringify(x.figure)) } : {}), ...(x.correct === true ? { correct: true } : {}) }));
  if (texte) c.texte = { id: texte.id, titre: texte.titre, paragraphes: [...texte.paragraphes] };
  return c;
}

export const TEXTE_SANS_COPIE = 'Texte actuel de l’exercice ; il a pu être reformulé depuis.';
export const dureeTexte = (ms) => { if (typeof ms !== 'number' || ms < 0) return ''; const s = Math.round(ms / 1000); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`; };
const med = (a) => { const t = [...a].sort((x, y) => x - y); return t.length ? t[Math.floor(t.length / 2)] : 0; };

function reponseEnTexte(copie, r) {
  if (r.passe) return null;
  if (copie.type === 'qcm') { const c = (copie.choix || []).find((x) => x.id === r.reponse); return c ? c.texte : null; }
  if (copie.type === 'vrai_faux') return r.reponse === true ? 'Vrai' : r.reponse === false ? 'Faux' : null;
  return r.reponse === null || r.reponse === undefined ? null : String(r.reponse) + (copie.unite ? ` ${copie.unite}` : '');
}

// ctx : { exercices: Map(id -> exercice), textes: Map(id -> texte), etiquettes: Map(code -> {libelle, domaine}) }
// serie-2h : phrase du compte rendu d'une mini-leçon, ex. « Mini-leçon : Division, lue en 40 s, 2 justes sur 2 ».
export const phraseLecon = (l) => `Mini-leçon : ${l.titre || 'leçon'}${l.finie ? `${l.lu_s !== null ? `, lue en ${l.lu_s} s` : ''}${l.justes !== null ? `, ${l.justes} juste${l.justes > 1 ? 's' : ''} sur ${l.sur}` : ''}` : ', non terminée'}.`;
export function construireCompteRendu(seance, { exercices = new Map(), textes = new Map(), etiquettes = new Map(), themesCulture = new Map() } = {}) {
  const lignes = []; let n = 0;
  for (const r of seance.emplacements || []) {
    const et = etiquettes.get(r.etiquette) || null; const base = { numero: ++n, emplacement: r.emplacement, type: r.type, etiquette: r.etiquette || null, libelle: et ? et.libelle : (r.etiquette || ''), domaine: et ? et.domaine : null, niveau: r.niveau, id_note: cleNote(seance.id, r.id || r.generateur_id || r.emplacement), exercice_id: r.id || null };
    if (r.type === 'top_chrono') {
      const ops = (r.operations || []).map((o) => ({ affichage: o.affichage, attendue: o.reponse, donnee: o.donnee, juste: o.juste, temps_ms: typeof o.temps_ms === 'number' ? o.temps_ms : null }));
      const m = med(ops.map((o) => o.temps_ms).filter((t) => typeof t === 'number')); const seuil = Math.max(15000, 2 * m);
      lignes.push({ ...base, genre: 'chrono', categorie: r.categorie, saute: !!r.saute, temps_ms: r.temps_ms, repondues: r.repondues, erreurs: r.erreurs, statut: r.saute ? 'passe' : (r.erreurs > 0 ? 'faux' : 'juste'), operations: ops.map((o) => ({ ...o, lent: typeof o.temps_ms === 'number' && o.temps_ms >= seuil })) });
      continue;
    }
    if (r.type === 'mini_lecon') { lignes.push({ ...base, genre: 'lecon', lecon_id: r.lecon_id, titre: r.lecon_titre || r.lecon_id || '', finie: r.finie === true, lu_s: Number.isFinite(r.lu_ms) ? Math.round(r.lu_ms / 1000) : null, justes: Number.isInteger(r.justes) ? r.justes : null, sur: Number.isInteger(r.sur) ? r.sur : 2, statut: 'lecon' }); continue; }       // serie-2h : ne compte dans aucun bilan
    const ex = exercices.get(r.id) || null;
    if (r.type === 'mission_papier') { const c = r.copie || (ex ? copieDe(ex) : null); lignes.push({ ...base, genre: 'mission', consigne: c ? c.consigne : null, faite: r.mission_faite === true, sans_copie: !r.copie && !!ex, modifie: !r.copie && !ex, statut: 'mission' }); continue; }
    const avecCopie = !!r.copie; let copie = r.copie || null; let modifie = false;
    if (!copie) {
      if (!ex) modifie = true;
      else {
        copie = copieDe(ex, null, ex.texte_id ? textes.get(ex.texte_id) || null : null);
        // L'exercice a-t-il changé depuis ? Le choix rangé n'existe plus, ou la même réponse ne serait plus corrigée de la même façon.
        if (ex.type === 'qcm' && !r.passe && r.reponse !== null && !ex.choix.some((c) => c.id === r.reponse)) modifie = true;
        else if (!r.passe) { try { if (corriger(ex, r.reponse).juste !== (r.juste === true)) modifie = true; } catch (_) { modifie = true; } }
      }
    }
    const statut = r.passe ? 'passe' : r.juste === true ? 'juste' : 'faux';
    lignes.push({ ...base, genre: 'exercice', copie, copie_gardee: avecCopie, sans_copie: !avecCopie && !!copie, modifie, statut, refait: r.refait === true, indices: Number.isInteger(r.indices) && r.indices > 0 ? Math.min(3, r.indices) : 0, reponse: copie ? reponseEnTexte(copie, r) : (r.reponse === undefined || r.reponse === null ? null : String(r.reponse)), attendue: copie ? copie.attendue : null, duree_ms: typeof r.debut_ms === 'number' && typeof r.fin_ms === 'number' ? r.fin_ms - r.debut_ms : null, texte_id: r.texte_id || null, ecoute: false });
  }
  const parDomaine = {};
  for (const l of lignes) if (l.genre === 'exercice') { const d = nomDomaine(l.domaine); const x = (parDomaine[d] ||= { justes: 0, total: 0, passes: 0 }); x.total++; if (l.statut === 'juste') x.justes++; if (l.statut === 'passe') x.passes++; }
  const prevus = seance.plan && Array.isArray(seance.plan.etapes) ? seance.plan.etapes.length : lignes.length;
  // serie-2g (décision PM 326) : le Moment découverte, à part, à la fin. Il ne compte ni dans les domaines, ni dans « à revoir », ni dans le niveau.
  const culture = (Array.isArray(seance.culture) ? seance.culture : []).map((r, i) => { const c = r.copie || {}; const choisie = (c.choix || []).find((x) => x.id === r.reponse || x.texte === r.reponse);
    return { numero: i + 1, id: r.id, theme: themesCulture.get(r.etiquette) || r.etiquette || '', niveau: r.niveau || null, consigne: c.consigne || '', choisie: choisie ? choisie.texte : (r.reponse === null || r.reponse === undefined ? null : String(r.reponse)), attendue: c.attendue === undefined ? null : c.attendue, statut: r.juste === true ? 'juste' : 'faux' }; });
  return { id: seance.id, date: seance.date, mode: seance.mode || 'essai', fin: seance.fin || null, interrompue: !seance.fin && !seance.fin_ms, prevus, joues: lignes.length, actif_ms: seance.temps_actif_ms || 0, lignes, par_domaine: parDomaine, culture, a_revoir: lignes.filter((l) => l.statut === 'faux' || (l.genre === 'exercice' && l.statut === 'passe')).length, a_revoir_exercices: lignes.filter((l) => l.genre === 'exercice' && (l.statut === 'faux' || l.statut === 'passe')).length, chrono_a_revoir: lignes.some((l) => l.genre === 'chrono' && l.statut === 'faux'), indices_usage: usageIndices(seance) };
}
export const filtrerARevoir = (cr) => ({ ...cr, lignes: cr.lignes.filter((l) => l.genre === 'exercice' ? l.statut !== 'juste' : l.genre === 'chrono' ? (l.statut !== 'juste') : false) });

// ---- Fichier à partager (HTML autonome) ----
export const esc = (t) => String(t === null || t === undefined ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const LIB = { juste: 'Juste', faux: 'Faux', passe: 'Passé', mission: 'Mission sur papier' };
// serie-2f (décision PM 263) : couleurs du compte rendu, POUR LE PARENT SEULEMENT. Le mot et un signe restent toujours : la couleur n'est jamais seule. Contraste texte / fond : 4,5 au moins (vérifié par test).
// Rien de tout cela ne sert côté enfant : la règle « pas de rouge » reste entière dans ses écrans (style_enfant.css, serie_exercice.js).
export const SIGNES_CR = Object.freeze({ juste: '✓', faux: '✗', passe: '–' });
export const COULEURS_CR = Object.freeze({
  juste: Object.freeze({ texte: '#14532d', fond: '#dcf2e3', trait: '#2e8b57' }),
  faux: Object.freeze({ texte: '#8f1d1d', fond: '#fbe3e3', trait: '#c53030' }),
  passe: Object.freeze({ texte: '#34495e', fond: '#e3eaf1', trait: '#6b8299' }) });
const sg = (statut) => `<span class="sg" aria-hidden="true">${SIGNES_CR[statut] || ''}</span> `;
export const LIBELLE_REPRISE = 'réussi à la reprise';
export function htmlCompteRendu(cr, { titreDate = '' } = {}) {
  const p = [];
  p.push(`<h1>Compte rendu de séance ${esc(titreDate)}</h1>`);
  p.push(`<p class="aide">Ce fichier contient des données de l’enfant. Gardez-le dans la famille : ne le mettez ni dans un projet partagé, ni dans un zip, ni sur GitHub.</p>`);
  p.push(`<p>Temps actif : ${esc(dureeTexte(cr.actif_ms) || 'non mesuré')}. ${cr.interrompue ? `Séance interrompue : ${cr.joues} étape${cr.joues > 1 ? 's' : ''} sur ${cr.prevus}.` : 'Séance terminée.'}</p>`);
  if (cr.indices_usage && cr.indices_usage.avec > 0) p.push(`<p>${esc(texteUsageIndices(cr.indices_usage.ouverts, cr.indices_usage.avec))}</p>`);
  p.push('<ul>' + Object.entries(cr.par_domaine).map(([d, x]) => `<li>${esc(d)} : ${x.justes} juste${x.justes > 1 ? 's' : ''} sur ${x.total}${x.passes ? `, ${x.passes} passé${x.passes > 1 ? 's' : ''}` : ''}</li>`).join('') + '</ul>');
  for (const l of cr.lignes) {
    p.push(`<section class="ex ${l.genre === 'mission' || l.genre === 'lecon' ? '' : esc(l.statut)}"><h2>${l.numero}. ${esc(l.libelle || (l.genre === 'chrono' ? 'Top chrono' : l.genre === 'lecon' ? 'Mini-leçon' : 'Mission'))}${l.niveau ? ` · niveau ${esc(l.niveau)}` : ''}</h2>`);
    if (l.genre === 'chrono') {
      p.push(`<p>${l.saute ? 'Passé (« Pas aujourd’hui »).' : `Temps : ${esc(dureeTexte(l.temps_ms))} · ${l.repondues} réponse${l.repondues > 1 ? 's' : ''}, ${l.erreurs} erreur${l.erreurs > 1 ? 's' : ''}.`}</p>`);
      if (!l.saute) p.push('<ol>' + l.operations.map((o) => { const st = o.donnee === null ? 'passe' : o.juste === false ? 'faux' : 'juste'; return `<li class="${st}">${sg(st)}${esc(o.affichage)} = ${esc(o.donnee === null ? '(passé)' : o.donnee)}${o.juste === false ? ` (attendu : ${esc(o.attendue)})` : ''}${o.temps_ms !== null ? ` · ${esc(dureeTexte(o.temps_ms))}` : ''}${o.lent ? ' · lent' : ''}</li>`; }).join('') + '</ol>');
    } else if (l.genre === 'lecon') p.push(`<p>${esc(phraseLecon(l))}</p>`);
    else if (l.genre === 'mission') p.push(`<p>${esc(l.consigne)}</p>${l.sans_copie ? `<p class="note">${esc(TEXTE_SANS_COPIE)}</p>` : ''}<p>${l.faite ? 'Faite.' : 'Pas faite.'}</p>`);
    else {
      const c = l.copie;
      if (l.modifie) p.push('<p class="note">Exercice modifié depuis cette séance : ce qui est affiché peut ne plus être ce que l’enfant a vu.</p>');
      if (c && c.texte) p.push(`<details><summary>Texte : ${esc(c.texte.titre)}</summary>${c.texte.paragraphes.map((x) => `<p>${esc(x)}</p>`).join('')}</details>`);
      if (c) { p.push(`<p><strong>${esc(c.consigne)}</strong></p>`); if (c.affirmation) p.push(`<p>${esc(c.affirmation)}</p>`); if (c.choix) p.push('<ul>' + c.choix.map((x) => { const choisi = x.texte === l.reponse && l.statut !== 'passe'; const bon = x.texte === c.attendue; const st = choisi ? l.statut : (bon && l.statut === 'faux' ? 'juste' : null); return st ? `<li class="${choisi ? 'rep ' + st : 'ok-seul'}">${sg(st)}${esc(x.texte)}${choisi ? ' ← réponse de l’enfant' : ' ✓ bonne réponse'}</li>` : `<li>${esc(x.texte)}</li>`; }).join('') + '</ul>'); if (c.figure) p.push('<p class="aide">(une figure accompagne cet exercice)</p>'); }
      if (l.sans_copie) p.push(`<p class="note">${esc(TEXTE_SANS_COPIE)}</p>`);
      p.push(`<p class="rep ${l.statut}">${sg(l.statut)}Réponse de l’enfant : ${esc(l.reponse === null ? '(aucune)' : l.reponse)}</p><p${l.statut === 'faux' ? ' class="ok-seul"' : ''}>Bonne réponse : ${esc(l.attendue === null ? 'non disponible' : l.attendue)}</p><p class="st ${l.statut}">${sg(l.statut)}${LIB[l.statut]}${l.refait && l.statut === 'juste' ? ` (${LIBELLE_REPRISE})` : ''}${l.indices > 0 ? `, ${texteIndices(l.indices)}` : ''}${l.duree_ms !== null ? ` · ${esc(dureeTexte(l.duree_ms))}` : ''}</p>`);
    }
    // Les notes du parent ne sont JAMAIS écrites dans le fichier partagé (décision 195 : elles restent dans l'application).
    p.push('</section>');
  }
  if (Array.isArray(cr.culture) && cr.culture.length) {
    p.push('<h2>Culture</h2><p class="aide">Moment découverte : ne compte pas dans le niveau.</p>');
    for (const q of cr.culture) p.push(`<section class="ex ${esc(q.statut)}"><h3>${q.numero}. ${esc(q.theme)}${q.niveau ? ` · niveau ${esc(q.niveau)}` : ''}</h3><p><strong>${esc(q.consigne)}</strong></p><p class="rep ${esc(q.statut)}">${sg(q.statut)}Réponse de l’enfant : ${esc(q.choisie === null ? '(aucune)' : q.choisie)}</p>${q.statut === 'faux' ? `<p class="ok-seul">Bonne réponse : ${esc(q.attendue === null ? 'non disponible' : q.attendue)}</p>` : ''}</section>`);
  }
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Compte rendu de séance</title><style>body{font:18px/1.45 -apple-system,system-ui,sans-serif;max-width:46rem;margin:1rem auto;padding:0 1rem;color:#1B2A38}h1{font-size:1.5rem}h2{font-size:1.1rem;margin:0 0 .3rem}.ex{border:1px solid #9fb0bd;border-radius:10px;padding:.7rem 1rem;margin:.8rem 0;break-inside:avoid}.aide,.note{color:#44596b}.note{background:#f4ebd5;padding:.3rem .6rem;border-radius:6px}.sg{font-weight:700}.ex.juste{border-left:6px solid #2e8b57}.ex.faux{border-left:6px solid #c53030}.ex.passe{border-left:6px solid #6b8299}.rep{padding:.25rem .6rem;border-radius:8px;font-weight:600}.rep.juste,.st.juste,li.juste{color:#14532d}.rep.faux,.st.faux,li.faux{color:#8f1d1d}.rep.passe,.st.passe,li.passe{color:#34495e}.rep.juste{background:#dcf2e3}.rep.faux{background:#fbe3e3}.rep.passe{background:#e3eaf1}.ok-seul{color:#14532d;font-weight:600}.st{font-weight:600}li.faux{background:#fbe3e3;font-weight:600}.n-juste{color:#14532d;font-weight:600}.n-revoir{color:#8f1d1d;font-weight:600}</style></head><body>${p.join('\n')}</body></html>`;
}
