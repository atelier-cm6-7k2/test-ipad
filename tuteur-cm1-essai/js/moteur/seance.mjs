// seance.mjs : composition et déroulement d'une séance (3 blocs), temps actif, clôture.
// La séance est un objet JSON séparé de l'état d'apprentissage. Toutes les fonctions sont pures ; l'horloge et le hasard sont injectés.
//
// Blocs : révisions (échauffement, toujours en premier), thème, défis du Gardien ou visite (remplace le bloc fragile s'il est accepté),
// point fragile. L'enfant choisit l'ORDRE des blocs thème, défis, fragile (jamais leur contenu).
import { exiger } from './erreurs.mjs';
import { cloner, nouvelleSortie } from './etat.mjs';
import { debutSeance, defisProposables } from './defis.mjs';
import { prerequisAPoser } from './prerequis.mjs';
import { servis } from './contenu.mjs';
import { choisirExercice } from './choix.mjs';
import { etatTemps } from './temps.mjs';
import { exempleVu } from './difficulte.mjs';
import { entretienDisponible, tirerEntretien } from './entretien.mjs';

const EN_APPRENTISSAGE = ['a_decouvrir', 'en_construction'];
export const BLOCS_LIBRES = ['theme', 'defis', 'fragile'];

// Niveau travaillé par le bloc thème : niveaux ouverts de la matière encore à découvrir ou en construction ;
// ceux qui contiennent le thème choisi par le parent passent en premier, puis le rang le plus bas (hypothèses H8, H11).
export function niveauTheme(ctx, etat, matiere) {
  const t = etat.theme_parent;
  const c = Object.values(etat.niveaux).filter((n) => n.matiere === matiere && n.ouvert && EN_APPRENTISSAGE.includes(n.statut)
    && servis(ctx.contenu, n.competence_id, ctx.config).some((e) => e.usages.includes('entrainement') || e.usages.includes('decouverte')));
  const lie = (n) => (t && servis(ctx.contenu, n.competence_id, ctx.config).some((e) => (e.themes || []).includes(t)) ? 0 : 1);
  c.sort((a, b) => lie(a) - lie(b) || a.rang - b.rang);
  return c.length ? c[0].competence_id : null;
}

// Point fragile : l'erreur « retenue » la plus répétée (H12) sur un niveau ouvert de la matière, avec du contenu servable.
export function pointFragile(ctx, etat, matiere) {
  const res = [];
  for (const [k, s] of Object.entries(etat.erreurs)) {
    if (!s.retenue) continue;
    const [niveau, code] = k.split('|');
    const n = etat.niveaux[niveau];
    if (!n || n.matiere !== matiere || !n.ouvert || n.statut === 'a_decouvrir') continue;
    if (!servis(ctx.contenu, niveau, ctx.config).some((e) => e.usages.includes('entrainement') && (e.code_ref === code || (e.expose || []).includes(code)))) continue;
    res.push({ competence_id: niveau, code, n: s.n, k });
  }
  res.sort((a, b) => b.n - a.n || (a.k < b.k ? -1 : 1));
  return res[0] || null;
}

export function definirTheme(etat, theme) {
  const e = cloner(etat); e.theme_parent = theme; return { etat: e, ...nouvelleSortie() };
}

// Ouvre la séance : D01, D10, D11 (debutSeance) puis composition des blocs. `maintenantMs` : instant de départ.
// bonus = deuxième séance facultative de la journée, sur l'autre matière : thème et point fragile seulement, contexte « bonus » (H13).
export function ouvrirSeance(ctx, etat, { id, date, matiere, maintenantMs, bonus = false }) {
  const c = ctx.config;
  const r = debutSeance(ctx, etat, { date });
  const e = r.etat;
  const mien = (n) => n.matiere === matiere;
  const blocs = {};
  // Révisions : R1 prêtes (2 compétences au plus, les plus en retard d'abord), puis questions de prérequis (H14).
  const etapes = [];
  if (!bonus) {
    const r1 = Object.values(e.niveaux).filter((n) => mien(n) && n.defi && n.defi.etat === 'PRET' && n.defi.type === 'R1').sort((a, b) => (a.defi.prete < b.defi.prete ? -1 : a.defi.prete > b.defi.prete ? 1 : a.competence_id < b.competence_id ? -1 : 1)).slice(0, c.max_revisions);
    for (const n of r1) etapes.push({ kind: 'defi', competence_id: n.competence_id, type_defi: 'R1' });
    for (const q of prerequisAPoser(ctx, e, { seanceId: id })) if (e.niveaux[q.des].matiere === matiere) etapes.push({ kind: 'prerequis', ...q });
  }
  blocs.revisions = { etat: etapes.length ? 'a_faire' : 'omis', etapes };
  blocs.theme = { etat: niveauTheme(ctx, e, matiere) ? 'a_faire' : 'omis', debut_ms: null };
  const defisDus = bonus ? [] : Object.values(e.niveaux).filter((n) => mien(n) && n.defi && n.defi.etat === 'PRET' && n.defi.type !== 'R1');
  blocs.defis = { etat: defisDus.length ? 'a_faire' : 'omis' };
  const pf = pointFragile(ctx, e, matiere);
  blocs.fragile = { etat: pf ? 'a_faire' : 'omis', cible: pf, faits: 0 };
  const ordre = BLOCS_LIBRES.filter((b) => blocs[b].etat !== 'omis');
  const seance = { id, date, matiere, bonus, debut_ms: maintenantMs, interactions: [maintenantMs], ordre, blocs, courante: null, fin: null, servies: 0, refus_defi: false, entretien: null };
  const { etat: _x, ...events } = r;
  return { etat: e, seance, ...events };
}

export function choisirOrdre(seance, ordre) {
  const attendu = BLOCS_LIBRES.filter((b) => seance.blocs[b].etat !== 'omis');
  exiger(ordre.length === attendu.length && attendu.every((b) => ordre.includes(b)), 'ordre_invalide', `ordre attendu : une permutation de ${attendu.join(', ')}`);
  const s = cloner(seance); s.ordre = [...ordre]; return s;
}

export const tempsSeance = (ctx, seance, maintenantMs = null) => etatTemps(seance.interactions, ctx.config, maintenantMs);

// Prochaine étape. Renvoie { etat, seance, etape } ; `etape.kind` vaut :
//  'prerequis' | 'defi' (proposition) | 'defi_question' | 'exemple' | 'exercice' | 'fin' ({ raison: 'cloture' | 'blocs_termines', interrompre: [...] }).
// Idempotent tant que l'étape courante n'est pas terminée (etapeTerminee).
export function prochaineEtape(ctx, etat, seance, { rng, maintenantMs }) {
  const c = ctx.config;
  if (seance.courante) return { etat, seance, etape: seance.courante };
  const s = cloner(seance); let e = etat;
  s.interactions.push(maintenantMs);
  const t = etatTemps(s.interactions, c);
  const donner = (etape) => { s.courante = etape; s.servies = (s.servies || 0) + 1; return { etat: e, seance: s, etape }; };
  const finir = (raison, interrompre = [], extra = {}) => { s.fin = raison; return { etat: e, seance: s, etape: { kind: 'fin', raison, interrompre, ...extra } }; };
  // Un défi en cours : on finit la question ; à la clôture, plus de nouvelle question et le défi est interrompu (D09).
  const enCours = Object.values(e.niveaux).filter((n) => n.matiere === s.matiere && n.defi && n.defi.etat === 'EN_COURS');
  if (enCours.length) {
    if (t.cloture) return finir('cloture', enCours.map((n) => n.competence_id));
    const n = enCours[0]; const d = n.defi;
    return donner({ kind: 'defi_question', competence_id: n.competence_id, type_defi: d.type, item_id: d.exercices[d.reponses.length], numero: d.reponses.length + 1, total: d.exercices.length });
  }
  if (t.cloture) return finir('cloture');
  const ctxExo = s.bonus ? 'bonus' : null;
  for (const b of ['revisions', ...s.ordre]) {
    const bl = s.blocs[b];
    if (['omis', 'fait', 'remplace', 'reporte'].includes(bl.etat)) continue;
    if (b === 'revisions') {
      while (bl.etapes.length) {
        const et = bl.etapes.shift();
        if (et.kind === 'defi' && !(e.niveaux[et.competence_id].defi && e.niveaux[et.competence_id].defi.etat === 'PRET')) continue;
        bl.etat = 'en_cours';
        return donner({ ...et, bloc: b, contexte: et.kind === 'prerequis' ? 'prerequis' : 'revision' });
      }
      bl.etat = 'fait'; continue;
    }
    if (b === 'theme') {
      if (bl.debut_ms === null) bl.debut_ms = t.actif_ms;
      bl.etat = 'en_cours';
      if (t.actif_ms - bl.debut_ms >= c.part_theme * c.cloture_min * 60000) { bl.etat = 'fait'; continue; }
      const niveau = niveauTheme(ctx, e, s.matiere);
      const ch = niveau ? choisirExercice(ctx, e, { competence_id: niveau, rng, theme: e.theme_parent }) : { aucun: 'aucun_niveau' };
      if (ch.aucun) { bl.etat = 'fait'; continue; }
      return donner(etapeExercice(ch, b, ctxExo || 'theme'));
    }
    if (b === 'defis') {
      if (!t.defis_possibles) { bl.etat = 'reporte'; continue; }                 // reporté (D04), pas un refus
      const p = defisProposables(ctx, e, { date: s.date, tempsActifMin: t.actif_min }).proposables.find((x) => e.niveaux[x.competence_id].matiere === s.matiere && x.type_defi !== 'R1');
      if (!p) { bl.etat = 'fait'; continue; }
      bl.etat = 'en_cours';
      return donner({ kind: 'defi', competence_id: p.competence_id, type_defi: p.type_defi, bloc: b, contexte: p.type_defi === 'A' || p.type_defi === 'B' ? 'gardien' : 'visite', message: p.message });
    }
    if (b === 'fragile') {
      bl.etat = 'en_cours';
      if (bl.faits >= c.exercices_fragile) { e = clore_fragile(e, bl); bl.etat = 'fait'; continue; }
      const ch = choisirExercice(ctx, e, { competence_id: bl.cible.competence_id, rng, code: bl.cible.code });
      if (ch.aucun) { e = clore_fragile(e, bl); bl.etat = 'fait'; continue; }
      return donner(etapeExercice(ch, b, ctxExo || 'fragile'));
    }
  }
  // Q78 b : séance entièrement vide (rien servi) : entretien libre si possible, sinon écran E12 (raison_vide).
  let raisonVide = null;
  if (!s.bonus) {
    // Q83 : séance vide, OU séance courte (moins de entretien_libre_seuil_min minutes actives, pauses exclues) sans défi refusé.
    const courte = (s.servies || 0) > 0 && !s.refus_defi && t.actif_min < c.entretien_libre_seuil_min;
    if (!s.entretien && ((s.servies || 0) === 0 || courte)) {
      const d = entretienDisponible(ctx, e, s.matiere, s.date);
      if (!d.possible) raisonVide = d.raison;
      else {
        const tir = tirerEntretien(ctx, e, s.matiere, rng);
        if (tir.aucun) raisonVide = tir.aucun;
        else { s.entretien = { items: tir.items, faits: 0 }; e = cloner(e); e.entretien_libre = { actif: true, ...(e.entretien_libre || {}), dernier_jour: s.date }; }
      }
    }
    if (s.entretien) {
      const en = s.entretien;
      if (en.faits < en.items.length) {
        const it = en.items[en.faits];
        return donner({ kind: 'exercice', competence_id: it.competence_id, item_id: it.item_id, difficulte: it.difficulte, jumeau: false, usage: 'entretien_libre', bloc: 'entretien', contexte: 'entretien_libre', numero: en.faits + 1, total: en.items.length });
      }
      return finir('entretien_libre', [], { message: 'entretien_libre_fin' });
    }
  }
  return finir('blocs_termines', [], (s.servies || 0) === 0 ? { vide: true, raison_vide: raisonVide || 'rien_a_servir' } : (raisonVide ? { complement_non_propose: raisonVide } : {}));
}

function etapeExercice(ch, bloc, contexte) {
  if (ch.exemple) return { kind: 'exemple', competence_id: ch.competence_id, source_id: ch.exemple.source_id, exemple_travaille: ch.exemple.exemple_travaille, bloc, contexte };
  return { kind: 'exercice', competence_id: ch.competence_id, item_id: ch.item_id, difficulte: ch.difficulte, jumeau: ch.jumeau, usage: ch.usage, bloc, contexte };
}
// Un point fragile travaillé est « libéré » : son compteur repart de zéro (il reviendra s'il se reproduit).
function clore_fragile(e, bl) {
  const k = `${bl.cible.competence_id}|${bl.cible.code}`;
  const x = cloner(e); if (x.erreurs[k]) x.erreurs[k] = { n: 0, retenue: false };
  return x;
}

// L'étape courante est terminée (l'appelant a enregistré le résultat avec le moteur). opts : { maintenantMs, accepte }.
// Pour une proposition de défi : accepte vrai → le bloc défis est fait et remplace le bloc point fragile (H15) ; faux → refus déjà enregistré.
export function etapeTerminee(ctx, etat, seance, { maintenantMs, accepte = true }) {
  exiger(seance.courante, 'aucune_etape', 'aucune étape en cours');
  const s = cloner(seance); const et = s.courante; let e = etat;
  s.courante = null; s.interactions.push(maintenantMs);
  if (et.kind === 'defi' && !accepte) s.refus_defi = true;                   // Q83 : après un refus de défi, jamais de complément
  if (et.bloc === 'entretien') s.entretien.faits += 1;
  if (et.kind === 'exemple') e = exempleVu(ctx, e, et.competence_id).etat;
  if (et.kind === 'exercice' && et.bloc === 'fragile' && !et.jumeau) s.blocs.fragile.faits += 1;
  if (et.kind === 'defi' && et.bloc === 'defis') {
    s.blocs.defis.etat = 'fait';
    if (accepte && s.blocs.fragile.etat === 'a_faire') s.blocs.fragile.etat = 'remplace';
  }
  return { etat: e, seance: s };
}

// Chaque action de l'enfant (tap, aide, saisie) est notée pour le temps actif. Les instants sont croissants.
export function noterInteraction(seance, maintenantMs) {
  exiger(maintenantMs >= seance.interactions[seance.interactions.length - 1], 'temps_non_croissant', 'les instants doivent être croissants');
  const s = cloner(seance); s.interactions.push(maintenantMs); return s;
}
