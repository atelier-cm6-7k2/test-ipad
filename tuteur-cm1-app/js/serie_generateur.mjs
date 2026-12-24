// serie_generateur.mjs : générateurs du top chrono de la « Série du week-end » (module PUR : aucune dépendance, aucun accès fichier,
// aucune horloge). Utilisé par le validateur (outils/valider_serie.mjs) ; destiné à être repris tel quel par l'application après GO du PM.
// Règles : DEPOT_expert_regles_top_chrono_2026-12-21.md (décisions PM 30) ; format : DEPOT_developpeur_format_serie (adapté).
//
// Un générateur = un couple (catégorie, niveau) = une liste de « sources » qui énumèrent des opérations.
// Chaque opération : { cle, type, affichage, reponse, score:[...] }.
//   - cle : identité de l'opération (déduplication ; a+b et b+a, a×b et b×a ont la même clé).
//   - score : tableau comparé dans l'ordre lexicographique (difficulté croissante).
// Tirage d'une série : 12 opérations toutes différentes, 4 par tiers de difficulté (3 tiers de même effectif en rang),
// mélangées, sans plus de 2 réponses identiques consécutives. Graine → série reproductible.

export const CATEGORIES = ['melange', 'addition', 'soustraction', 'multiplication', 'division', 'doubles_moities', 'complements', 'x10_x100'];
// Catégorie « Mélange » (décision PM 75) : un générateur « composé » (champ `melange` = 4 identifiants de générateurs : addition, soustraction, multiplication, division, au même niveau)
// donne 12 opérations = 3 de chaque opération (1 facile, 1 moyen, 1 difficile par opération, tiers de rang de chaque composant).
export const TYPES_MELANGE = ['addition', 'soustraction', 'multiplication', 'division'];
export const NB_OPERATIONS = 12;
export const TIERS = 3;
export const PAR_TIERS = 4;
export const MIN_PAR_TIERS_ERREUR = 4;      // en dessous : le générateur est refusé
export const MIN_PAR_TIERS_ALERTE = 6;      // en dessous : avertissement (décision PM 30 : « au moins 6 par tiers en pratique »)
export const REPONSE_MAX = 999;             // le clavier de l'écran saisit 3 chiffres au plus
export const REPONSE_MIN = 0;
export const SOURCES_TYPES = ['addition', 'soustraction', 'multiplication', 'division', 'double', 'moitie', 'complement', 'puissance10'];
export const OPERATIONS_PUISSANCE10 = ['x10', 'x100', 'div10', 'div100'];
const MAX_VALEURS_PLAGE = 100000;

export class ErreurGenerateur extends Error { constructor(code, message) { super(message); this.name = 'ErreurGenerateur'; this.code = code; } }
const refuser = (code, msg) => { throw new ErreurGenerateur(code, msg); };

// ---------- Plages ----------
// Une plage est { min, max, pas? } (entiers, pas ≥ 1), ou { valeurs: [entiers] }, ou une liste d'éléments de ces deux formes (union).
export function developperPlage(p, nom = 'plage') {
  if (Array.isArray(p)) { const s = new Set(); for (const q of p) for (const v of developperPlage(q, nom)) s.add(v); return [...s].sort((a, b) => a - b); }
  if (!p || typeof p !== 'object') refuser('plage_invalide', `${nom} : plage absente ou invalide.`);
  if (p.valeurs !== undefined) {
    if (!Array.isArray(p.valeurs) || p.valeurs.length === 0 || p.valeurs.some((v) => !Number.isInteger(v))) refuser('plage_invalide', `${nom} : « valeurs » doit être une liste non vide d'entiers.`);
    return [...new Set(p.valeurs)].sort((a, b) => a - b);
  }
  const { min, max } = p; const pas = p.pas === undefined ? 1 : p.pas;
  if (!Number.isInteger(min) || !Number.isInteger(max) || !Number.isInteger(pas) || pas < 1 || min > max) refuser('plage_invalide', `${nom} : min, max et pas doivent être des entiers avec min ≤ max et pas ≥ 1.`);
  if ((max - min) / pas + 1 > MAX_VALEURS_PLAGE) refuser('plage_trop_grande', `${nom} : plus de ${MAX_VALEURS_PLAGE} valeurs.`);
  const r = []; for (let v = min; v <= max; v += pas) r.push(v); return r;
}

const bornes = (o, nom) => {
  if (o === undefined) return null;
  if (!o || !Number.isInteger(o.min) || !Number.isInteger(o.max) || o.min > o.max) refuser('contrainte_invalide', `${nom} : { min, max } entiers attendus.`);
  return o;
};
const dansBornes = (v, b) => !b || (v >= b.min && v <= b.max);

// Nombre de retenues d'une addition posée (unités, dizaines, centaines) et d'emprunts d'une soustraction posée.
export function retenues(a, b) { let r = 0, c = 0; while (a > 0 || b > 0 || c > 0) { const s = (a % 10) + (b % 10) + c; c = s >= 10 ? 1 : 0; r += c; a = Math.floor(a / 10); b = Math.floor(b / 10); } return r; }
export function emprunts(a, b) { let e = 0, c = 0; while (a > 0 || b > 0) { const x = (a % 10) - c, y = b % 10; if (x < y) { c = 1; e += 1; } else c = 0; a = Math.floor(a / 10); b = Math.floor(b / 10); } return e; }
const chiffres = (n) => String(Math.abs(n)).length;

// ---------- Énumération d'une source ----------
// Exclusions universelles (décision PM 30) : ×0, ×1, ÷1, +0, −0, quotient égal à 1. Elles sont appliquées ici et comptées dans `exclues`.
export function enumererSource(src, nom = 'source') {
  if (!src || typeof src !== 'object') refuser('source_invalide', `${nom} : source absente.`);
  const ops = []; let exclues = 0;
  const ajouter = (o) => ops.push(o);
  switch (src.type) {
    case 'addition': {
      const A = developperPlage(src.a, `${nom}.a`), B = developperPlage(src.b, `${nom}.b`);
      const ret = bornes(src.retenues, `${nom}.retenues`); const smax = src.resultat_max;
      for (const a of A) for (const b of B) {
        if (a === 0 || b === 0) { exclues++; continue; }
        const r = retenues(a, b); const s = a + b;
        if (!dansBornes(r, ret) || (smax !== undefined && s > smax)) continue;
        const [x, y] = a >= b ? [a, b] : [b, a];
        ajouter({ cle: `+:${y}:${x}`, type: 'addition', affichage: `${a} + ${b}`, reponse: s, score: [r, s] });
      }
      break;
    }
    case 'soustraction': {
      const A = developperPlage(src.a, `${nom}.a`), B = developperPlage(src.b, `${nom}.b`);
      const emp = bornes(src.emprunts, `${nom}.emprunts`); const rmin = src.resultat_min === undefined ? 0 : src.resultat_min;
      for (const a of A) for (const b of B) {
        if (b === 0) { exclues++; continue; }
        if (b > a || a - b < rmin) continue;
        const e = emprunts(a, b);
        if (!dansBornes(e, emp)) continue;
        ajouter({ cle: `-:${a}:${b}`, type: 'soustraction', affichage: `${a} − ${b}`, reponse: a - b, score: [e, a] });
      }
      break;
    }
    case 'multiplication': {
      const A = developperPlage(src.a, `${nom}.a`), B = developperPlage(src.b, `${nom}.b`); const pmax = src.resultat_max;
      for (const a of A) for (const b of B) {
        if (a === 0 || b === 0 || a === 1 || b === 1) { exclues++; continue; }
        const p = a * b; if (pmax !== undefined && p > pmax) continue;
        const [x, y] = a >= b ? [a, b] : [b, a];
        ajouter({ cle: `*:${y}:${x}`, type: 'multiplication', affichage: `${a} × ${b}`, reponse: p, score: [p] });
      }
      break;
    }
    case 'division': {
      const D = developperPlage(src.diviseurs, `${nom}.diviseurs`), Q = developperPlage(src.quotients, `${nom}.quotients`);
      for (const d of D) for (const q of Q) {
        if (d === 0 || d === 1 || q === 1) { exclues++; continue; }
        if (q === 0) { exclues++; continue; }
        const n = d * q;
        ajouter({ cle: `/:${n}:${d}`, type: 'division', affichage: `${n} ÷ ${d}`, reponse: q, score: [n] });
      }
      break;
    }
    case 'double': {
      for (const n of developperPlage(src.n, `${nom}.n`)) { if (n <= 1) { exclues++; continue; } ajouter({ cle: `d:${n}`, type: 'double', affichage: `double de ${n}`, reponse: 2 * n, score: [n] }); }
      break;
    }
    case 'moitie': {
      for (const n of developperPlage(src.n, `${nom}.n`)) {
        if (n % 2 !== 0) refuser('moitie_impair', `${nom} : la moitié de ${n} n'est pas entière.`);
        if (n / 2 === 1) { exclues++; continue; }
        ajouter({ cle: `m:${n}`, type: 'moitie', affichage: `moitié de ${n}`, reponse: n / 2, score: [n] });
      }
      break;
    }
    case 'complement': {
      const cible = src.cible; if (!Number.isInteger(cible) || cible < 2) refuser('source_invalide', `${nom} : « cible » entier ≥ 2 attendu.`);
      for (const n of developperPlage(src.n, `${nom}.n`)) {
        if (n <= 0) { exclues++; continue; }
        if (n >= cible) refuser('complement_hors_cible', `${nom} : le nombre ${n} ne peut pas être complété à ${cible}.`);
        ajouter({ cle: `c:${cible}:${n}`, type: 'complement', affichage: `${n} + ? = ${cible}`, reponse: cible - n, score: [n] });
      }
      break;
    }
    case 'puissance10': {
      if (!OPERATIONS_PUISSANCE10.includes(src.operation)) refuser('source_invalide', `${nom} : operation « ${src.operation} » inconnue (${OPERATIONS_PUISSANCE10.join(', ')}).`);
      const f = src.operation.endsWith('100') ? 100 : 10; const mult = src.operation.startsWith('x');
      for (const n of developperPlage(src.n, `${nom}.n`)) {
        if (n <= 0) { exclues++; continue; }
        if (!mult) { if (n % f !== 0) refuser('division_non_exacte', `${nom} : ${n} n'est pas divisible par ${f}.`); if (n / f === 1) { exclues++; continue; } }
        ajouter({ cle: `p:${src.operation}:${n}`, type: 'puissance10', affichage: mult ? `${n} × ${f}` : `${n} ÷ ${f}`, reponse: mult ? n * f : n / f, score: [chiffres(n), n] });
      }
      break;
    }
    default: refuser('source_type_inconnu', `${nom} : type de source « ${src.type} » inconnu (${SOURCES_TYPES.join(', ')}).`);
  }
  return { ops, exclues };
}

const compScore = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] ?? 0) - (b[i] ?? 0); if (d !== 0) return d; } return 0; };

// ---------- Énumération d'un générateur ----------
// Retourne { operations (triées par difficulté croissante, sans doublon), tiers:[[...],[...],[...]], exclues }.
// `tous` : Map id → générateur (seulement pour un générateur « mélange », qui référence ses 4 composants).
export function enumererGenerateur(gen, tous = null) {
  if (gen && gen.melange !== undefined) return enumererMelange(gen, tous);
  if (!gen || !Array.isArray(gen.sources) || gen.sources.length === 0) refuser('generateur_invalide', `${gen && gen.id} : au moins une source est attendue.`);
  const vues = new Map(); let exclues = 0;
  gen.sources.forEach((src, i) => {
    const r = enumererSource(src, `${gen.id}.sources[${i}]`); exclues += r.exclues;
    for (const o of r.ops) if (!vues.has(o.cle)) vues.set(o.cle, o);
  });
  const operations = [...vues.values()].sort((a, b) => compScore(a.score, b.score) || (a.cle < b.cle ? -1 : a.cle > b.cle ? 1 : 0));
  const N = operations.length; const tiers = [[], [], []];
  operations.forEach((o, i) => tiers[Math.min(TIERS - 1, Math.floor((i * TIERS) / N))].push(o));
  return { operations, tiers, exclues };
}

// Générateur « mélange » : 4 composants (addition, soustraction, multiplication, division) de même niveau ; tiers = concaténation des tiers de chaque composant.
function enumererMelange(gen, tous) {
  if (!Array.isArray(gen.melange) || gen.melange.length !== TYPES_MELANGE.length || gen.melange.some((id) => typeof id !== 'string')) refuser('melange_invalide', `${gen.id} : « melange » doit lister ${TYPES_MELANGE.length} identifiants de générateurs.`);
  if (!tous || typeof tous.get !== 'function') refuser('melange_invalide', `${gen.id} : la liste des générateurs est nécessaire pour composer un mélange.`);
  const vus = new Set(); const composants = [];
  for (const id of gen.melange) {
    const c = tous.get(id);
    if (!c) refuser('melange_composant_inconnu', `${gen.id} : le générateur « ${id} » est inconnu (ou invalide).`);
    if (c.melange !== undefined) refuser('melange_invalide', `${gen.id} : « ${id} » est lui-même un mélange.`);
    if (!TYPES_MELANGE.includes(c.categorie) || vus.has(c.categorie)) refuser('melange_invalide', `${gen.id} : il faut exactement un générateur par opération (${TYPES_MELANGE.join(', ')}) ; « ${id} » est de catégorie ${c.categorie}.`);
    if (c.niveau !== gen.niveau) refuser('melange_invalide', `${gen.id} : « ${id} » est du niveau ${c.niveau}, le mélange est du niveau ${gen.niveau}.`);
    vus.add(c.categorie); composants.push({ id, categorie: c.categorie, ...enumererGenerateur(c) });
  }
  const operations = composants.flatMap((c) => c.operations);
  const tiers = [0, 1, 2].map((t) => composants.flatMap((c) => c.tiers[t]));
  return { operations, tiers, exclues: composants.reduce((n, c) => n + c.exclues, 0), composants };
}

// ---------- Tirage reproductible ----------
export function graineEnEntier(graine) {            // chaîne ou entier → entier 32 bits (FNV-1a)
  if (Number.isInteger(graine)) return graine >>> 0;
  let h = 0x811c9dc5; const s = String(graine);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
export function creerAleatoire(graine) {            // mulberry32
  let a = graineEnEntier(graine);
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const echanger = (liste, rnd) => { const l = [...liste]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
export const aTroisReponsesIdentiquesDeSuite = (ops) => ops.some((o, i) => i >= 2 && o.reponse === ops[i - 1].reponse && o.reponse === ops[i - 2].reponse);
export const MAX_MELANGES = 100;

// `enumeration` : résultat de enumererGenerateur (à réutiliser pour de nombreux tirages).
export function tirerSerie(enumeration, graine) {
  const rnd = creerAleatoire(graine);
  const choisies = [];
  if (enumeration.composants) {                       // mélange : 1 opération de chaque tiers de chaque composant (3 par opération, 12 en tout)
    for (const c of enumeration.composants) for (const t of c.tiers) { if (t.length < 1) refuser('tiers_trop_petit', `un tiers du composant ${c.id} est vide.`); choisies.push(echanger(t, rnd)[0]); }
  } else for (const t of enumeration.tiers) {
    if (t.length < PAR_TIERS) refuser('tiers_trop_petit', `un tiers contient ${t.length} opérations, ${PAR_TIERS} sont nécessaires.`);
    choisies.push(...echanger(t, rnd).slice(0, PAR_TIERS));
  }
  let ordre = echanger(choisies, rnd); let melanges = 1;
  while (aTroisReponsesIdentiquesDeSuite(ordre)) { if (melanges >= MAX_MELANGES) refuser('melange_impossible', `plus de 2 réponses identiques de suite après ${MAX_MELANGES} mélanges.`); ordre = echanger(choisies, rnd); melanges++; }
  return { graine, operations: ordre.map((o) => ({ cle: o.cle, affichage: o.affichage, reponse: o.reponse })), melanges };
}
