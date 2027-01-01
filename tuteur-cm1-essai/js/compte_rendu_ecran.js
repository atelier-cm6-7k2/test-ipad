// compte_rendu_ecran.js : l'écran « Compte rendu des séances » de la zone parent (serie-2c). JAMAIS atteint depuis l'écran de l'enfant : seule la zone parent l'ouvre.
// Tout texte venant de l'enfant ou du contenu est écrit par textContent (jamais comme du HTML). serie-2f (décision PM 263) : couleurs pour le PARENT seulement (vert juste, rouge faux, gris-bleu passé), toujours avec le mot et un signe ✓ ✗ – ; la règle « pas de rouge » ne vaut que dans les écrans de l’enfant, qui n’importent jamais ce fichier.
import { el, ajouterTexteFractions } from './composants.js';
import { chargerSerie } from './chargeur_serie.js';
import { lireParFetch } from './chargeur_lots.js';
import { CLE_INDEX, cleSeance } from './serie_depot.js';
import { dessinerFigureSerie, dessinerMotif } from './figures_serie.js';
import { formaterTemps } from './serie_records.js';
import { NOMS_CATEGORIES, TEXTES_INDICES } from './serie_textes.js';
import { typo } from './messages.js';
import { historiqueErreurs, aTravaillerEnsemble } from './serie_erreurs.mjs';
import { normaliserNotes, changerNote, CLE_NOTES, ETATS_NOTE, NOTE_MAX, cleNote } from './compte_rendu.mjs';
import { TEXTE_SANS_COPIE, LIBELLE_REPRISE } from './compte_rendu.mjs';
import { texteIndices } from './serie_indices.mjs';
import { SIGNES_CR } from './compte_rendu.mjs';
import { construireCompteRendu, phraseLecon, filtrerARevoir, dureeTexte, htmlCompteRendu } from './compte_rendu.mjs';

const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
const jjmm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const heure = (ms) => { const d = new Date(ms); return `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`; };
export const TEXTES_CR = Object.freeze({
  titre: 'Compte rendu des séances', ouvrir: 'Compte rendu des séances', fermer: 'Fermer', retour_liste: 'Retour à la liste', aucune: 'Aucune séance de la série pour le moment.',
  filtre: 'À revoir seulement', rappel: 'Cet écran est réservé au parent : l’enfant ne le voit jamais. Le fichier partagé contient des données de l’enfant : gardez-le dans la famille (jamais dans le projet, un zip ou GitHub).',
  partager: 'Partager ou imprimer', partage_ok: 'Le fichier est prêt.', partage_repli: 'Le partage n’est pas disponible ici : le fichier a été enregistré à la place.', modifie: 'Exercice modifié depuis cette séance : ce qui est affiché peut ne plus être ce que l’enfant a vu.',
  interrompue: (j, p) => `Séance interrompue : ${j} étape${j > 1 ? 's' : ''} sur ${p}.`, terminee: 'Séance terminée.', rien_a_revoir: 'Rien à revoir dans cette séance.', culture: 'Culture', culture_aide: 'Moment découverte : ne compte pas dans le niveau.',
  a_revoir: (n, chrono) => (n && chrono ? `${n} à revoir, et le top chrono` : n ? `${n} à revoir` : 'le top chrono à revoir') });
const sg = (statut) => el('span', { classe: 'sg', 'aria-hidden': 'true', texte: `${SIGNES_CR[statut] || ''} ` });
const MOTS = { juste: 'Juste', faux: 'Faux', passe: 'Passé', mission: 'Mission sur papier' };

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']; const MOIS_L = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
// « Vendredi 1er janvier » (jamais « 01/01 » seul) ; l'année n'est ajoutée que pour une date d'une autre année que l'actuelle.
export function jourLong(d, annee = String(new Date().getFullYear())) { if (!d) return ''; const [a, m, j] = d.split('-').map(Number); const nom = JOURS[new Date(Date.UTC(a, m - 1, j)).getUTCDay()]; return `${nom[0].toUpperCase()}${nom.slice(1)} ${j === 1 ? '1er' : j} ${MOIS_L[m - 1]}${String(a) === annee ? '' : ' ' + a}`; }
export async function afficherCompteRendu({ racine, depot, horloge, retour, lire = lireParFetch, partager = partagerFichier }) {
  vider(racine);
  const msg = el('p', { classe: 'msg', id: 'msg-cr', role: 'status', 'aria-live': 'polite' });
  const btn = (texte, fn, { id, sec = true, pressed } = {}) => { const b = el('button', { type: 'button', classe: 'btn petit' + (sec ? ' sec' : ''), id }); b.textContent = texte; if (pressed !== undefined) b.setAttribute('aria-pressed', pressed ? 'true' : 'false'); b.addEventListener('click', () => { fn(); }); return b; };
  let contenu;
  try { contenu = await chargerSerie({ lire }); } catch (e) { racine.append(el('section', { classe: 'carte', id: 'cr-erreur' }, el('p', { classe: 'grand etat-ko', texte: 'Le contenu des séries n’a pas pu être lu.' }), btn(TEXTES_CR.fermer, retour, { id: 'cr-fermer' }))); return; }
  const exercices = new Map(); const textes = new Map();
  for (const ens of Object.values(contenu.ensembles)) { for (const x of ens.exercices) exercices.set(x.id, x); for (const t of ens.textes || []) textes.set(t.id, t); }
  const ctx = { exercices, textes, etiquettes: contenu.etiquettes, themesCulture: new Map(((contenu.culture && contenu.culture.themes) || []).map((t) => [t.code, t.libelle])) };
  const index = ((await depot.lireMeta(CLE_INDEX)) || []).slice(-60);
  const seances = []; for (const e of index) { const s = await depot.lireMeta(cleSeance(e.id)); if (s) seances.push(s); }
  seances.sort((a, b) => b.debut_ms - a.debut_ms);

  function liste() {
    vider(racine); lignesOuvertes.clear();
    const sec = el('section', { classe: 'carte', id: 'cr-liste' }, el('h2', { id: 'cr-titre', texte: TEXTES_CR.titre }), el('p', { classe: 'aide', texte: TEXTES_CR.rappel }));
    if (!seances.length) sec.append(el('p', { classe: 'grand', id: 'cr-aucune', texte: TEXTES_CR.aucune }));
    const ul = el('ul', { id: 'cr-seances', classe: 'liste-cr' });
    for (const s of seances) {
      const cr = construireCompteRendu(s, ctx); const j = cr.lignes.filter((l) => l.genre === 'exercice'); const justes = j.filter((l) => l.statut === 'juste').length;
      const b = btn(`${jourLong(s.date)} à ${heure(s.debut_ms)} : `, () => detail(s), { id: `cr-ouvrir-${s.id}` }); b.classList.add('cr-carte-seance');
      // serie-2f (263) : « 18 justes » en vert, « 4 à revoir » en rouge, avec un signe ; le reste du bouton garde sa couleur.
      b.append(el('span', { classe: 'n-juste' }, sg('juste'), `${justes} juste${justes > 1 ? 's' : ''}`), ` sur ${j.length}`, el('span', { classe: 'cr-sous-titre', texte: ` (${s.mode === 'essai' ? 'parcours d’essai' : 'tirée au sort'}, ${cr.interrompue ? 'interrompue' : 'terminée'})` }));
      // serie-2g (décision PM 291) : le top chrono ne se compte pas parmi les exercices : « 4 à revoir, et le top chrono » (et « le top chrono à revoir » s'il est seul).
      if (cr.a_revoir_exercices || cr.chrono_a_revoir) b.append(' · ', el('span', { classe: 'n-revoir' }, sg('faux'), typo(TEXTES_CR.a_revoir(cr.a_revoir_exercices, cr.chrono_a_revoir))));
      b.setAttribute('data-seance', s.id); ul.append(el('li', {}, b));
    }
    const ensemble = aTravaillerEnsemble(historiqueErreurs(seances.filter((x) => x.mode !== 'essai'), ctx, notes));
    if (ensemble.length) { const u = el('ul', { id: 'cr-ensemble' }); for (const id of ensemble) { const x = exercices.get(id); u.append(el('li', { texte: x ? `${(contenu.etiquettes.get(x.etiquette) || {}).libelle || x.etiquette} : ${typo(x.consigne)}` : id })); } sec.append(el('h3', { texte: 'À travailler ensemble' }), el('p', { classe: 'aide', texte: 'Ratés 3 fois de suite, ou passés deux fois : ils ne reviennent plus tout seuls.' }), u); }
    sec.append(ul, btn(TEXTES_CR.fermer, retour, { id: 'cr-fermer' })); racine.append(sec);
  }

  let notes = normaliserNotes(await depot.lireMeta(CLE_NOTES));
  const sauverNote = async (s, exId, patch) => { notes = changerNote(await depot.lireMeta(CLE_NOTES), { seance: s, exerciceId: exId, ...patch }); await depot.ecrireMeta(CLE_NOTES, notes); };
  // Notes du parent (195) : trois états + une phrase libre (200 caractères au plus). Écrites par textContent / value, jamais comme du HTML.
  function blocNote(s, l) {
    const exId = l.copie ? (s.emplacements.find((e) => e.emplacement === l.emplacement) || {}).id : null; if (!exId) return null;
    const cle = cleNote(s.id, exId); const n = notes[cle] || { etat: null, texte: '' };
    const boite = el('div', { classe: 'cr-note', id: `cr-note-${l.numero}` }); const ligne = el('div', { classe: 'ligne' });
    for (const [code, libelle] of Object.entries(ETATS_NOTE)) { const b = btn(libelle, async () => { await sauverNote(s, exId, { etat: code }); detail(s, filtreActif); }, { id: `cr-note-${l.numero}-${code}`, sec: (notes[cle] || {}).etat !== code, pressed: (notes[cle] || {}).etat === code }); ligne.append(b); }
    const champ = el('input', { type: 'text', classe: 'champ cr-note-texte', id: `cr-note-${l.numero}-texte`, maxlength: String(NOTE_MAX), 'aria-label': 'Votre note (200 caractères au plus)', placeholder: 'Une phrase pour vous (200 caractères au plus)' }); champ.value = n.texte;
    champ.addEventListener('change', async () => { await sauverNote(s, exId, { texte: champ.value }); msg.textContent = 'Note enregistrée.'; });
    boite.append(ligne, champ, el('p', { classe: 'aide', texte: 'Visible par vous seulement : jamais par l’enfant, jamais dans le fichier partagé.' })); return boite;
  }
  let filtreActif = false;
  function ligneExercice(l, s) {
    const c = l.copie; const carte = el('section', { classe: 'carte cr-ligne', 'data-numero': String(l.numero), 'data-statut': l.statut });
    carte.append(el('h3', { texte: `${l.numero}. ${l.libelle}${l.niveau ? ` · niveau ${l.niveau}` : ''}` }));
    if (l.modifie) carte.append(el('p', { classe: 'aide etat-att', id: `cr-modifie-${l.numero}`, texte: TEXTES_CR.modifie }));
    if (l.sans_copie) carte.append(el('p', { classe: 'aide', id: `cr-sans-copie-${l.numero}`, texte: TEXTE_SANS_COPIE }));
    if (!c) { carte.append(el('p', { classe: 'aide', texte: 'Cet exercice n’existe plus dans le contenu : seule la réponse enregistrée est connue.' }), el('p', { texte: `Réponse de l’enfant : ${l.reponse === null ? '(aucune)' : l.reponse}` }), el('p', { classe: `cr-statut st ${l.statut}` }, sg(l.statut), MOTS[l.statut])); return carte; }
    if (c.texte) { const d = el('details', { classe: 'cr-texte' }, el('summary', { texte: `Texte : ${typo(c.texte.titre)}` })); for (const p of c.texte.paragraphes) d.append(ajouterTexteFractions(el('p'), typo(p))); carte.append(d); }
    carte.append(ajouterTexteFractions(el('p', { classe: 'grand cr-consigne' }), typo(c.consigne)));
    if (c.affirmation) carte.append(el('p', { classe: 'grand', texte: typo(c.affirmation) }));
    if (c.figure) { try { carte.append(dessinerFigureSerie(c.figure)); } catch (_) { carte.append(el('p', { classe: 'aide', texte: '(figure non affichée)' })); } }
    if (c.choix) {
      const ul = el('ul', { classe: 'cr-choix' });
      for (const x of c.choix) { const choisi = x.texte === l.reponse && !l.passe; const bon = x.texte === c.attendue; const marque = choisi ? l.statut : (bon && l.statut === 'faux' ? 'juste' : null); const li = el('li', { classe: 'cr-choix-li' + (bon ? ' bon' : '') + (choisi ? ` choisi ${l.statut}` : (marque ? ' bon-seul' : '')) }); if (marque) li.append(sg(marque)); if (x.figure) { try { li.append(dessinerMotif(x.figure, { description: false })); } catch (_) { /* figure absente */ } } li.append(el('span', { texte: typo(x.texte) })); if (choisi) li.append(el('strong', { texte: ' ← réponse de l’enfant' })); if (bon) li.append(el('strong', { texte: ' ✓ bonne réponse' })); ul.append(li); }
      carte.append(ul);
    } else { carte.append(el('p', { classe: `cr-reponse rep ${l.statut}` }, sg(l.statut), `Réponse de l’enfant : ${l.reponse === null ? '(aucune)' : l.reponse}`), el('p', { classe: 'cr-attendue' + (l.statut === 'faux' ? ' ok-seul' : ''), texte: `Bonne réponse : ${l.attendue === null ? 'non disponible' : l.attendue}` })); }
    carte.append(el('p', { classe: `cr-statut st ${l.statut}` }, sg(l.statut), `${MOTS[l.statut]}${l.refait && l.statut === 'juste' ? ` (${LIBELLE_REPRISE})` : ''}${l.indices > 0 ? `, ${texteIndices(l.indices)}` : ''}${l.duree_ms !== null ? ` · ${dureeTexte(l.duree_ms)}` : ''}`));
    const bn = blocNote(s, l); if (bn) carte.append(bn);
    return carte;
  }
  function ligneChrono(l) {
    const carte = el('section', { classe: 'carte cr-ligne', 'data-numero': String(l.numero), 'data-statut': l.statut });
    carte.append(el('h3', { texte: `${l.numero}. Top chrono ${NOMS_CATEGORIES[l.categorie] || l.categorie || ''}${l.niveau ? ` · niveau ${l.niveau}` : ''}` }));
    if (l.saute) { carte.append(el('p', { texte: 'Passé (« Pas aujourd’hui »).' })); return carte; }
    carte.append(el('p', { texte: `Temps : ${formaterTemps(l.temps_ms)} · ${l.repondues} réponse${l.repondues > 1 ? 's' : ''}, ${l.erreurs} erreur${l.erreurs > 1 ? 's' : ''}.` }));
    const ol = el('ol', { classe: 'cr-operations' });
    for (const o of l.operations) { const st = o.donnee === null ? 'passe' : o.juste === false ? 'faux' : 'juste'; ol.append(el('li', { classe: st }, sg(st), `${o.affichage} = ${o.donnee === null ? '(passé)' : o.donnee}${o.juste === false ? ` (attendu : ${o.attendue})` : ''}${o.temps_ms !== null ? ` · ${dureeTexte(o.temps_ms)}` : ''}${o.lent ? ' · lent' : ''}`)); }
    carte.append(ol); return carte;
  }

  // serie-2h (décision PM 409) : chaque réponse montre l'essentiel (numéro, thème, juste / à revoir) ; la question, la réponse et les notes s'ouvrent au toucher (flèche).
  const lignesOuvertes = new Set();     // numéros de lignes ouvertes (gardés quand l'écran se redessine après une note) ; vidé au retour à la liste
  function replier(carte) {
    const num = carte.getAttribute('data-numero'); const debutOuvert = lignesOuvertes.has(num);
    const garde = new Set([carte.querySelector('h3'), carte.querySelector('.cr-statut')]); const corps = el('div', { classe: debutOuvert ? 'cr-corps' : 'cr-corps cache' });
    for (const n of [...carte.children]) if (!garde.has(n)) corps.append(n);
    const bt = el('button', { type: 'button', classe: 'progres-ligne notions-tete cr-ouvrir-ligne', 'aria-expanded': debutOuvert ? 'true' : 'false' }); const fl = el('span', { classe: 'fleche', 'aria-hidden': 'true', texte: debutOuvert ? '▾' : '▸' }); bt.append(el('span', { classe: 'pl-nom', texte: 'Voir la question et la réponse' }), fl);
    bt.addEventListener('click', () => { const ouvert = corps.classList.toggle('cache') === false; if (ouvert) lignesOuvertes.add(num); else lignesOuvertes.delete(num); bt.setAttribute('aria-expanded', ouvert ? 'true' : 'false'); fl.textContent = ouvert ? '▾' : '▸'; });
    carte.append(bt, corps); return carte;
  }
  function detail(s, seulementARevoir = false) {
    vider(racine); filtreActif = seulementARevoir;
    const complet = construireCompteRendu(s, ctx); const cr = seulementARevoir ? filtrerARevoir(complet) : complet;
    const sec = el('section', { classe: 'carte', id: 'cr-detail', 'data-seance': s.id }, el('h2', { id: 'cr-titre', texte: `Séance du ${jjmm(s.date)} à ${heure(s.debut_ms)}` }));
    sec.append(el('p', { id: 'cr-resume', texte: `Temps actif : ${dureeTexte(complet.actif_ms) || 'non mesuré'}. ${complet.interrompue ? TEXTES_CR.interrompue(complet.joues, complet.prevus) : TEXTES_CR.terminee}` }));
    if (complet.indices_usage && complet.indices_usage.avec > 0) sec.append(el('p', { id: 'cr-indices', texte: TEXTES_INDICES.usage(complet.indices_usage.ouverts, complet.indices_usage.avec) }));
    const ul = el('ul', { id: 'cr-domaines' }); for (const [d, x] of Object.entries(complet.par_domaine)) ul.append(el('li', { texte: `${d} : ${x.justes} juste${x.justes > 1 ? 's' : ''} sur ${x.total}${x.passes ? `, ${x.passes} passé${x.passes > 1 ? 's' : ''}` : ''}` })); sec.append(ul);
    sec.append(el('div', { classe: 'ligne' }, btn(TEXTES_CR.filtre, () => detail(s, !seulementARevoir), { id: 'cr-filtre', sec: !seulementARevoir, pressed: seulementARevoir }), btn(TEXTES_CR.partager, async () => { const r = await partager({ nom: `compte-rendu-${s.date}.html`, html: htmlCompteRendu(complet, { titreDate: `du ${jjmm(s.date)}` }) }); msg.textContent = r === 'partage' ? TEXTES_CR.partage_ok : TEXTES_CR.partage_repli; }, { id: 'cr-partager' })), msg, el('p', { classe: 'aide', texte: TEXTES_CR.rappel }));
    racine.append(sec);
    if (!cr.lignes.length && seulementARevoir) racine.append(el('p', { classe: 'grand', id: 'cr-rien', texte: TEXTES_CR.rien_a_revoir }));
    for (const l of cr.lignes) racine.append(l.genre === 'chrono' ? replier(ligneChrono(l)) : l.genre === 'lecon' ? el('section', { classe: 'carte cr-ligne cr-lecon', 'data-numero': String(l.numero) }, el('h3', { texte: `${l.numero}. Mini-leçon` }), el('p', { classe: 'grand', texte: typo(phraseLecon(l)) })) : l.genre === 'mission' ? el('section', { classe: 'carte cr-ligne', 'data-numero': String(l.numero) }, el('h3', { texte: `${l.numero}. Mission sur papier` }), ...(l.sans_copie ? [el('p', { classe: 'aide', texte: TEXTE_SANS_COPIE })] : []), el('p', { classe: 'grand', texte: typo(l.consigne || '(consigne non disponible)') }), el('p', { texte: l.faite ? 'Faite.' : 'Pas faite.' })) : replier(ligneExercice(l, s)));
    if (!seulementARevoir && cr.culture && cr.culture.length) {       // serie-2g (326) : « Culture », à la fin, couleurs habituelles, hors niveau
      const bloc = el('section', { classe: 'carte', id: 'cr-culture' }, el('h2', { texte: TEXTES_CR.culture }), el('p', { classe: 'aide', id: 'cr-culture-aide', texte: typo(TEXTES_CR.culture_aide) }));
      for (const q of cr.culture) bloc.append(el('section', { classe: 'cr-ligne cr-culture-ligne', 'data-statut': q.statut }, el('h3', { texte: `${q.numero}. ${q.theme}${q.niveau ? ` · niveau ${q.niveau}` : ''}` }), el('p', { classe: 'grand cr-consigne', texte: typo(q.consigne) }),
        el('p', { classe: `cr-reponse rep ${q.statut}` }, sg(q.statut), `Réponse de l’enfant : ${q.choisie === null ? '(aucune)' : q.choisie}`), ...(q.statut === 'faux' ? [el('p', { classe: 'cr-attendue ok-seul', texte: `Bonne réponse : ${q.attendue === null ? 'non disponible' : q.attendue}` })] : [])));
      racine.append(bloc);
    }
    racine.append(btn(TEXTES_CR.retour_liste, liste, { id: 'cr-retour-liste' }));
  }
  liste();
}

// Partage : feuille de partage de l'iPad si elle accepte un fichier, sinon enregistrement du fichier (repli). Retourne 'partage' ou 'enregistre'.
export async function partagerFichier({ nom, html }, env = globalThis) {
  const fichier = typeof env.File === 'function' ? new env.File([html], nom, { type: 'text/html' }) : null;
  const nav = env.navigator;
  if (fichier && nav && typeof nav.canShare === 'function' && typeof nav.share === 'function') { try { if (nav.canShare({ files: [fichier] })) { await nav.share({ files: [fichier], title: 'Compte rendu de séance' }); return 'partage'; } } catch (e) { if (e && e.name === 'AbortError') return 'partage'; } }
  const url = env.URL.createObjectURL(fichier || new env.Blob([html], { type: 'text/html' })); const a = env.document.createElement('a'); a.href = url; a.download = nom; env.document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => env.URL.revokeObjectURL(url), 4000); return 'enregistre';
}
