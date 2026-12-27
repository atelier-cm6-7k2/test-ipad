// plaisir.mjs : la couche « Avatar, badges et trésors » (serie-2b, décisions PM 171 à 173, 179 à 181, 183 à 185). Fonctions sans écran.
// RÈGLE PRINCIPALE : réglage ÉTEINT = cette couche ne lit rien, n'écrit rien, n'affiche rien. Allumé puis éteint : ce qui est gagné est gardé, mais caché.
// Tout ce que la couche sait est dans UNE clé de `meta` (« plaisir »). Rien n'est rétroactif : seules comptent les séances terminées PENDANT que le réglage est allumé.
// La couche ne lit jamais le moteur pour décider d'un trésor : un trésor par séance terminée, un par jour au plus, dans un ordre fixe, sans aucun lien avec les résultats.
export const CLE_PLAISIR = 'plaisir';
export const NB_TRESORS = 30;

export const etatVide = () => ({ version: 1, actif: false, depuis: null, seances: [], tresors: [], badges: [], avatar: null, objets_vus: 4 });
const copie = (e) => JSON.parse(JSON.stringify(e));

// Lecture : un état jamais écrit vaut « éteint ». Aucune écriture ici.
export async function lireEtat(depot) {
  let e = null; try { e = await depot.lireMeta(CLE_PLAISIR); } catch (_) { e = null; }
  if (!e || typeof e !== 'object') return etatVide();
  return { ...etatVide(), ...e, seances: Array.isArray(e.seances) ? e.seances : [], tresors: Array.isArray(e.tresors) ? e.tresors : [], badges: Array.isArray(e.badges) ? e.badges : [] };
}
export const estActif = (etat) => !!(etat && etat.actif === true);

// Allumer : la première fois écrit la date d'allumage ; ensuite, seul « actif » change. Éteindre : seul « actif » change (rien n'est effacé).
export async function regler(depot, actif, dateLocaleStr) {
  const e = await lireEtat(depot); const n = copie(e); n.actif = actif === true;
  if (n.actif && !n.depuis) n.depuis = dateLocaleStr;
  await depot.ecrireMeta(CLE_PLAISIR, n); return n;
}

// Fin d'une séance TERMINÉE (écran de fin atteint, ou arrêt par le temps ou le plafond ; jamais une séance quittée en route, jamais l'essai).
// Éteint : ne fait RIEN et n'écrit RIEN. Allumé : note la séance une seule fois ; donne le trésor suivant s'il n'y en a pas déjà un gagné ce jour-là.
export async function enregistrerFinSeance(depot, { source, id, date }) {
  const e = await lireEtat(depot); if (!estActif(e)) return { tresor: null, nouvelle: false };
  if (e.seances.some((s) => s.id === id)) return { tresor: null, nouvelle: false };
  const n = copie(e); n.seances.push({ id, source, date }); let tresor = null;
  if (n.tresors.length < NB_TRESORS && !n.tresors.some((t) => t.date === date)) { tresor = `T${String(n.tresors.length + 1).padStart(2, '0')}`; n.tresors.push({ id: tresor, date, ouvert: false, lu: false }); }
  await depot.ecrireMeta(CLE_PLAISIR, n); return { tresor, nouvelle: true };
}

// Le trésor qui attend (gagné, pas encore ouvert) ; un seul à la fois, le plus ancien d'abord.
export const tresorEnAttente = (etat) => (estActif(etat) ? (etat.tresors.find((t) => !t.ouvert) || null) : null);
export async function marquer(depot, idTresor, champ) {
  const e = await lireEtat(depot); if (!estActif(e)) return e; const n = copie(e); const t = n.tresors.find((x) => x.id === idTresor); if (!t || t[champ] === true) return e;
  t[champ] = true; if (champ === 'lu') t.ouvert = true; await depot.ecrireMeta(CLE_PLAISIR, n); return n;
}
// Trésors visibles dans la vitrine : ouverts seulement (jamais une case vide, jamais un compteur).
export const tresorsVisibles = (etat) => (estActif(etat) ? etat.tresors.filter((t) => t.ouvert) : []);

// ---- Badges (serie-2b, partie 2) ----
// Les badges obtenus sont gardés dans la même clé ; jamais retirés ; allumé puis éteint : gardés mais cachés.
export const badgesVisibles = (etat) => (estActif(etat) ? etat.badges : []);
// Enregistre les badges annoncés (2 au plus, calculés par badgesAAnnoncer) ; éteint : n'écrit rien.
export async function noterBadges(depot, ids, date) {
  const e = await lireEtat(depot); if (!estActif(e) || !ids.length) return e;
  const n = copie(e); for (const id of ids) if (!n.badges.some((b) => b.id === id)) n.badges.push({ id, date }); await depot.ecrireMeta(CLE_PLAISIR, n); return n;
}

// ---- Avatar (serie-2b, partie 3) ----
// Éteint : n'écrit rien. Allumé : un seul enregistrement, la valeur choisie par l'enfant (et combien d'objets il a déjà vus).
export async function noterAvatar(depot, avatar, vus) {
  const e = await lireEtat(depot); if (!estActif(e)) return e;
  const n = copie(e); n.avatar = avatar; if (Number.isInteger(vus)) n.objets_vus = vus; await depot.ecrireMeta(CLE_PLAISIR, n); return n;
}
