// session.js : ORCHESTRATEUR de séance. Seul module qui appelle le moteur. Aucun accès au DOM ni à l'horloge du système :
// l'horloge (monotone) et le hasard sont injectés, le stockage passe par le dépôt (une transaction par pas de séance).
//
// Règles :
//  - un pas de séance (exercice, prérequis, proposition, question de défi, exemple, fin) = UNE écriture (tout ou rien) ;
//  - si l'écriture échoue, l'état en mémoire est remis comme avant (jamais d'état sans écriture) ;
//  - un pas déjà enregistré ne l'est pas deux fois : l'étape courante est vidée par le moteur, un second appel est ignoré ;
//  - la date de la séance est celle du début (minuit en cours de séance ne la change pas) ; tous les appels du moteur utilisent cette date ;
//  - jamais d'instant décroissant envoyé au moteur.
import * as M from './moteur/index.mjs';

export class ErreurSession extends Error { constructor(code, message) { super(message); this.name = 'ErreurSession'; this.code = code; } }
const exiger = (cond, code, message) => { if (!cond) throw new ErreurSession(code, message); };

const deux = (n) => String(n).padStart(2, '0');
// Date locale (celle de l'iPad) au format AAAA-MM-JJ.
export function dateLocale(ms) { const d = new Date(ms); return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`; }
export const autreMatiere = (m) => (m === 'FRA' ? 'ACC' : 'FRA');
// Les lignes de séance de l'étape 4a (« essai d'écriture ») n'ont ni blocs ni instant de début : ce ne sont pas des séances.
const vraieSeance = (s) => !!s && typeof s.debut_ms === 'number' && !!s.blocs;
const CONTEXTE_DEFI = { A: 'gardien', B: 'gardien', R1: 'revision', C1: 'visite', C2: 'visite', ENTRETIEN: 'visite' };

// Les prérequis n'ont pas de gabarit (question-réponse) : on le déduit de la forme de la réponse attendue (décision PM Q-C4).
export function gabaritPrerequis(etape) {
  const r = String((etape.reponses_acceptees || [])[0] ?? '').trim();
  // Question à réponse oui / non (toutes les réponses acceptées sont « oui » ou « non », exactement) : deux boutons, jamais de saisie libre (PM, test iPad 4c-4).
  const acc = (etape.reponses_acceptees || []).map((x) => String(x).trim().toLowerCase());
  if (acc.length && acc.every((x) => x === 'oui' || x === 'non')) return 'oui_non';
  if (/^\d+\s*\/\s*\d+$/.test(r)) return 'saisie_fraction';
  if (/^\d+$/.test(r)) return 'saisie_nombre';
  return 'saisie_texte';
}

export function creerSession({ ctx, depot, horloge, rng }) {
  let etat = null; let seance = null;
  const dernierInstant = () => (seance && seance.interactions.length ? seance.interactions[seance.interactions.length - 1] : -Infinity);
  // Instant donné au moteur : jamais avant la dernière interaction enregistrée (changement d'heure du système, reprise après fermeture).
  const maintenant = () => Math.max(horloge.maintenant(), dernierInstant());

  // Exécute un pas : `fn` modifie etat/seance et renvoie ce qu'il faut écrire ; si l'écriture échoue, tout est remis comme avant.
  async function pas(fn) {
    const avant = { etat, seance };
    try {
      const { ecriture, resultat } = fn();
      await depot.enregistrerPas({ etatMoteur: etat, seance, ...ecriture });
      return resultat;
    } catch (e) { etat = avant.etat; seance = avant.seance; throw e; }
  }

  // ---- journaux d'événements du moteur (statuts, défis terminés, refus, erreurs retenues) ----
  const journaux = (out, date, seanceId) => ({
    statuts: (out.statuts || []).map((x) => ({ ...x, date: x.date_locale, seance_id: seanceId })),
    defis: (out.defis_termines || []).map((x) => ({ id: `${seanceId}|${x.competence_id}|${x.type_defi}|${x.essai}`, ...x, date, seance_id: seanceId })),
    erreursRetenues: (out.erreurs_retenues || []).map((x) => ({ cle: `${x.competence_id}|${x.erreur_type}`, ...x, date, seance_id: seanceId })),
  });
  const fusion = (...js) => ({ statuts: js.flatMap((j) => j.statuts || []), defis: js.flatMap((j) => j.defis || []), erreursRetenues: js.flatMap((j) => j.erreursRetenues || []), refus: js.flatMap((j) => j.refus || []) });
  // Messages : « avec_defi » s'affichent tout de suite ; « fin_de_seance » (cartes) sont gardés dans la séance (décision PM Q-C13).
  const trier = (messages) => ({ immediats: (messages || []).filter((m) => m.moment !== 'fin_de_seance'), differes: (messages || []).filter((m) => m.moment === 'fin_de_seance') });
  const garderDifferes = (differes) => { if (differes.length) seance = { ...seance, messages_fin: [...(seance.messages_fin || []), ...differes] }; };
  const evenements = (outs) => {
    const tous = outs.flatMap((o) => o.messages || []); const t = trier(tous);
    return { statuts: outs.flatMap((o) => o.statuts || []), messages: t.immediats, differes: t.differes, alertes: outs.flatMap((o) => o.alertes || []), ouvertures: outs.flatMap((o) => o.ouvertures || []),
      defis_termines: outs.flatMap((o) => o.defis_termines || []), erreurs_retenues: outs.flatMap((o) => o.erreurs_retenues || []), action_difficulte: (outs.find((o) => o.action_difficulte) || {}).action_difficulte || null, demarre: (outs.find((o) => o.demarre) || {}).demarre || null };
  };
  const enrichir = (et) => {
    if (!et) return null;
    if (et.kind === 'exercice' || et.kind === 'defi_question') return { ...et, exercice: ctx.contenu.parId.get(et.item_id) };
    if (et.kind === 'exemple') return { ...et, source: ctx.contenu.parId.get(et.source_id) };
    if (et.kind === 'prerequis') return { ...et, gabarit: gabaritPrerequis(et) };
    return { ...et };
  };
  const courante = (kind) => { exiger(seance && !seance.fin, 'pas_de_seance', 'aucune séance en cours'); const et = seance.courante; return et && et.kind === kind ? et : null; };

  // ---- Chargement et situation (à l'ouverture de l'application) ----
  async function charger() {
    const date = dateLocale(horloge.maintenant());
    // Un « essai d'écriture » de l'étape 4a a pu laisser une fausse valeur dans etat_moteur : seul un état de la forme du moteur est repris.
    const lu = await depot.lireMeta('etat_moteur');
    etat = lu && lu.niveaux && lu.prerequis && typeof lu.version_etat === 'number' ? lu : M.etatInitial(ctx, { date });
    const id = await depot.lireMeta('seance_en_cours');
    seance = id ? ((await depot.lireSeance(id)) || null) : null;
    if (seance && seance.fin) seance = null;                                    // ne devrait pas arriver : le pointeur est effacé avec la fin
    return situation();
  }
  async function matiereSuivante() { const d = await depot.lireMeta('derniere_matiere'); return d ? autreMatiere(d) : 'FRA'; }
  async function situation() {
    const aujourdhui = dateLocale(horloge.maintenant());
    if (seance) return seance.date === aujourdhui ? { type: 'reprise', seance } : { type: 'ancienne', seance };
    const duJour = (await depot.lireSeancesDuJour(aujourdhui)).filter(vraieSeance);
    const normale = duJour.find((s) => !s.bonus);
    if (normale) return { type: 'terminee_aujourdhui', seance: normale, bonus_fait: duJour.some((s) => s.bonus) };
    return { type: 'nouvelle', matiere: await matiereSuivante() };
  }

  // Une séance restée ouverte un jour précédent est clôturée (défi en cours interrompu : D09), puis une nouvelle séance peut commencer (décision PM Q-C7).
  async function cloturerAncienne() {
    exiger(seance && !seance.fin, 'pas_de_seance', 'aucune séance à clôturer');
    exiger(seance.date !== dateLocale(horloge.maintenant()), 'seance_du_jour', 'cette séance est celle du jour : on la reprend');
    return finir({ raison: 'abandon_ancienne', interrompre: Object.values(etat.niveaux).filter((n) => n.matiere === seance.matiere && n.defi && n.defi.etat === 'EN_COURS').map((n) => n.competence_id) });
  }

  // ---- Début de séance ----
  async function commencer({ bonus = false } = {}) {
    exiger(!seance, 'seance_ouverte', 'une séance est déjà ouverte');
    const now = horloge.maintenant(); const date = dateLocale(now);
    const duJour = (await depot.lireSeancesDuJour(date)).filter(vraieSeance);
    const normale = duJour.find((s) => !s.bonus);
    let matiere;
    if (bonus) {
      exiger(normale && normale.fin, 'bonus_sans_seance', 'la séance bonus suppose une séance terminée aujourd\'hui');
      exiger(!duJour.some((s) => s.bonus), 'limite_jour', 'une séance bonus a déjà eu lieu aujourd\'hui');
      matiere = autreMatiere(normale.matiere);
    } else {
      exiger(!normale, 'limite_jour', 'la séance du jour a déjà eu lieu');
      matiere = await matiereSuivante();
    }
    const id = `S-${date}-${duJour.length + 1}`;
    const avant = { etat, seance };
    try {
      const o = M.ouvrirSeance(ctx, etat, { id, date, matiere, maintenantMs: now, bonus });
      etat = o.etat; seance = o.seance;
      // Le moteur réactive un défi interrompu (D10) à l'ouverture de n'importe quelle séance : son invitation ne concerne l'enfant que si la séance porte sur la matière du défi.
      const concerne = (m) => !m.competence_id || !etat.niveaux[m.competence_id] || etat.niveaux[m.competence_id].matiere === matiere;
      const t = trier((o.messages || []).filter(concerne)); garderDifferes(t.differes);
      await depot.enregistrerPas({ etatMoteur: etat, seance, meta: bonus ? { seance_en_cours: id } : { seance_en_cours: id, derniere_matiere: matiere }, ...fusion(journaux(o, date, id)) });
      return { seance, matiere, messages: t.immediats, alertes: o.alertes || [], reprises: o.reprises || [], annules: o.annules || [] };
    } catch (e) { etat = avant.etat; seance = avant.seance; throw e; }
  }

  async function choisirOrdre(ordre) {
    exiger(seance && !seance.fin, 'pas_de_seance', 'aucune séance en cours');
    return pas(() => { seance = M.choisirOrdre(seance, ordre); return { ecriture: {}, resultat: seance.ordre }; });
  }

  // Chaque action de l'enfant : en mémoire seulement (écrit avec le pas suivant). Les instants ne reculent jamais.
  function noter() {
    if (!seance || seance.fin) return false;
    seance = M.noterInteraction(seance, maintenant()); return true;
  }

  // ---- Étape suivante ----
  async function suivante() {
    exiger(seance && !seance.fin, 'pas_de_seance', 'aucune séance en cours');
    if (seance.courante) return enrichir(seance.courante);                       // reprise : même étape, sans nouvelle interaction
    const now = maintenant();
    const avant = { etat, seance };
    try {
      const r = M.prochaineEtape(ctx, etat, seance, { rng, maintenantMs: now });
      etat = r.etat; seance = r.seance;
      if (r.etape.kind === 'fin') return await finir(r.etape);
      await depot.enregistrerPas({ etatMoteur: etat, seance });
      return enrichir(r.etape);
    } catch (e) { etat = avant.etat; seance = avant.seance; throw e; }
  }

  // Fin de séance : défis en cours interrompus (D09), niveaux ouverts (T01), pointeur de séance effacé : le tout dans UNE écriture.
  async function finir(etape) {
    const now = maintenant(); const date = seance.date;
    const avant = { etat, seance };
    try {
      let e = etat; const outs = [];
      for (const id of etape.interrompre || []) { const r = M.interrompreDefi(ctx, e, id, { date }); e = r.etat; outs.push(r); }
      const f = M.finDeSeance(ctx, e, { date }); etat = f.etat; outs.push(f);
      const temps = M.tempsSeance(ctx, seance);
      seance = { ...seance, courante: null, fin: etape.raison, fin_ms: now, temps_actif_ms: temps.actif_ms, fin_detail: { vide: !!etape.vide, raison_vide: etape.raison_vide || null, complement_non_propose: etape.complement_non_propose || null, ouvertures: f.ouvertures } };
      await depot.enregistrerPas({ etatMoteur: etat, seance, meta: { seance_en_cours: null }, ...fusion(...outs.map((o) => journaux(o, date, seance.id))) });
      const ev = evenements(outs);
      return { kind: 'fin', raison: etape.raison, vide: !!etape.vide, raison_vide: etape.raison_vide || null, complement_non_propose: etape.complement_non_propose || null, message: etape.message || null,
        ouvertures: f.ouvertures, interrompus: etape.interrompre || [], messages_fin: seance.messages_fin || [], temps_actif_ms: temps.actif_ms, evenements: ev };
    } catch (e) { etat = avant.etat; seance = avant.seance; throw e; }
  }

  // L'enfant choisit de terminer (bouton « Terminer pour aujourd'hui ») : l'étape en cours, non terminée, est abandonnée sans effet sur l'état.
  async function terminerSeance() {
    exiger(seance && !seance.fin, 'pas_de_seance', 'aucune séance en cours');
    const interrompre = Object.values(etat.niveaux).filter((n) => n.matiere === seance.matiere && n.defi && n.defi.etat === 'EN_COURS').map((n) => n.competence_id);
    return finir({ raison: 'terminee_par_enfant', interrompre });
  }

  // ---- Un exercice terminé (résultat de flux.js) ----
  async function terminerExercice(resultat) {
    const et = courante('exercice'); if (!et) return { doublon: true };
    const ex = ctx.contenu.parId.get(et.item_id); const now = maintenant(); const date = seance.date;
    return pas(() => {
      const a = { competence_id: et.competence_id, item_id: et.item_id, type: ex.type, difficulte: ex.difficulte, jumeau: !!et.jumeau, contexte: et.contexte, sans_aide: resultat.sans_aide === true, date };
      const r1 = M.enregistrerExercice(ctx, etat, a); const r2 = M.noterDifficulte(ctx, r1.etat, { ...a, usage: r1.usage });
      const faux = (resultat.classements || []).find((c) => c.resultat === 'faux'); let e = r2.etat; const outs = [r1, r2];
      if (faux) { const r3 = M.noterErreur(ctx, e, et.competence_id, faux, { contexte: et.contexte }); e = r3.etat; outs.push(r3); }
      const f = M.etapeTerminee(ctx, e, seance, { maintenantMs: now, accepte: true });
      etat = f.etat; seance = f.seance;
      const ev = evenements(outs); garderDifferes(ev.differes);
      return { ecriture: { tentatives: [ligneTentative({ et, ex, resultat, usage: r1.usage, now, date })], ...fusion(...outs.map((o) => journaux(o, date, seance.id))) }, resultat: ev };
    });
  }
  // Forme tolérée : règle appliquée à l'essai ACCEPTÉ (chaîne courte). Champ absent si aucune tolérance (anciennes tentatives : identiques).
  function tolerancePosee(resultat) {
    const cl = resultat.classements || []; const t = resultat.tolerances || [];
    for (let i = 0; i < cl.length; i++) if (cl[i].resultat === 'juste' && t[i]) return { tolerance: String(t[i]) };
    return {};
  }
  function ligneTentative({ et, ex, resultat, usage, now, date, contexte = et.contexte, bloc = et.bloc, gabarit = ex && ex.gabarit, item_id = et.item_id, competence_id = et.competence_id }) {
    const cl = resultat.classements || [];
    return { seance_id: seance.id, etape_no: seance.servies, date, ms: now, competence_id, item_id, type: ex ? ex.type : 'saisie_libre', gabarit, difficulte: ex ? ex.difficulte : null, jumeau: !!et.jumeau, contexte, bloc: bloc || null, usage: usage || null,
      juste: !!resultat.juste, passe: !!resultat.passe, sans_aide: resultat.sans_aide === true, niveau_aide_max: resultat.niveau_aide_max || 0, nb_essais: resultat.tentatives || cl.length, duree_ms: resultat.duree_ms ?? null,
      essais: cl.map((c, i) => ({ reponse: (resultat.reponses || [])[i] ?? null, resultat: c.resultat, code: c.code || null, rapide: !!c.rapide, compte: !!c.compte_meme_erreur })),
      ...tolerancePosee(resultat) };
  }

  // ---- Une question de prérequis (texte libre ; pas d'indice ; « Je passe » = non réussi : décision PM Q-C4) ----
  async function terminerPrerequis({ reponse = null, passe = false } = {}) {
    const et = courante('prerequis'); if (!et) return { doublon: true };
    const now = maintenant(); const date = seance.date;
    return pas(() => {
      const juste = !passe && reponse !== null && M.verifierPrerequis(et, String(reponse));
      const r = M.enregistrerPrerequis(ctx, etat, et.code, { juste_sans_indice: juste, date, seanceId: seance.id });
      const f = M.etapeTerminee(ctx, r.etat, seance, { maintenantMs: now, accepte: true });
      etat = f.etat; seance = f.seance;
      const ligne = ligneTentative({ et, ex: null, now, date, contexte: 'prerequis', bloc: 'revisions', gabarit: gabaritPrerequis(et), item_id: et.code, competence_id: et.des,
        resultat: { juste, passe, sans_aide: juste, niveau_aide_max: 0, tentatives: passe && reponse === null ? 0 : 1, duree_ms: null, classements: reponse === null ? [] : [{ resultat: juste ? 'juste' : 'faux', code: null, rapide: false, compte_meme_erreur: false }], reponses: reponse === null ? [] : [String(reponse)] } });
      return { ecriture: { tentatives: [ligne], ...fusion(journaux(r, date, seance.id)) }, resultat: { juste, ...evenements([r]) } };
    });
  }

  // ---- Proposition de défi : accepter ou « pas maintenant » ----
  async function repondreProposition(oui) {
    const et = courante('defi'); if (!et) return { doublon: true };
    const now = maintenant(); const date = seance.date;
    return pas(() => {
      const p = M.proposerDefi(ctx, etat, et.competence_id);
      const r = M.repondreProposition(ctx, p.etat, et.competence_id, oui === true, { date, rng });
      const f = M.etapeTerminee(ctx, r.etat, seance, { maintenantMs: now, accepte: oui === true });
      etat = f.etat; seance = f.seance;
      const ev = evenements([r]); garderDifferes(ev.differes);
      const refus = oui === true ? [] : [{ competence_id: et.competence_id, type_defi: et.type_defi, date, seance_id: seance.id, refus: etat.niveaux[et.competence_id].defi ? etat.niveaux[et.competence_id].defi.refus : null }];
      return { ecriture: { ...fusion(journaux(r, date, seance.id)), refus }, resultat: ev };
    });
  }

  // ---- Une question de défi terminée (résultat de flux.js). « Je passe » : non réussi, sans code d'erreur propre (décision PM Q-C6). ----
  async function terminerQuestionDefi(resultat) {
    const et = courante('defi_question'); if (!et) return { doublon: true };
    const ex = ctx.contenu.parId.get(et.item_id); const now = maintenant(); const date = seance.date;
    return pas(() => {
      const codes = M.codesComptes(resultat.classements || []);
      const r = M.enregistrerQuestionDefi(ctx, etat, et.competence_id, { item_id: et.item_id, sans_aide: resultat.sans_aide === true, codes }, { date });
      const f = M.etapeTerminee(ctx, r.etat, seance, { maintenantMs: now, accepte: true });
      etat = f.etat; seance = f.seance;
      const ev = evenements([r]); garderDifferes(ev.differes);
      const ligne = ligneTentative({ et, ex, resultat, usage: 'validation', now, date, contexte: CONTEXTE_DEFI[et.type_defi], bloc: 'defis' });
      return { ecriture: { tentatives: [ligne], ...fusion(journaux(r, date, seance.id)) }, resultat: { ...ev, defi_termine: r.termine === true } };
    });
  }

  // ---- Exemple travaillé vu (le moteur passe ensuite au jumeau) ----
  async function terminerExemple() {
    const et = courante('exemple'); if (!et) return { doublon: true };
    const now = maintenant();
    return pas(() => { const f = M.etapeTerminee(ctx, etat, seance, { maintenantMs: now, accepte: true }); etat = f.etat; seance = f.seance; return { ecriture: {}, resultat: { ok: true } }; });
  }

  return {
    charger, situation, commencer, cloturerAncienne, choisirOrdre, noter, suivante, terminerExercice, terminerPrerequis, repondreProposition, terminerQuestionDefi, terminerExemple, terminerSeance,
    temps: () => (seance ? M.tempsSeance(ctx, seance) : null), etat: () => etat, seance: () => seance, maintenant, ctx,
  };
}
