// plaisir_badges.js : évaluation des badges en fin de séance et leur annonce (serie-2b). Réglage éteint : rien n'est lu, rien n'est écrit, rien n'est affiché.
import { badgesAAnnoncer } from './badges_regles.mjs';
import { construireHistorique, indexExercices } from './plaisir_historique.mjs';
import { lireEtat, estActif, noterBadges } from './plaisir.mjs';
import { chargerLots, lireParFetch, lireJsonParFetch } from './chargeur_lots.js';
import { chargerTresors } from './plaisir_ecrans.js';
import { el } from './composants.js';
import { typo } from './messages.js';

let cache = null;   // contenu statique de la couche (noms, messages, catalogue, index des exercices)
async function contenu(lots, lireJson) {
  if (cache) return cache;
  const lire = lireJson || lireJsonParFetch;
  const [badges, messages, tresors] = await Promise.all([lire('./contenu/plaisir/badges.json'), lire('./contenu/plaisir/messages_badges.json'), chargerTresors(lire)]);
  const l = lots || (await chargerLots({ lire: lireParFetch })).lots;
  cache = { noms: Object.fromEntries(badges.badges.map((b) => [b.id, b.nom])), messages: messages.messages, categories: Object.fromEntries(tresors.map((t) => [t.id, t.categorie])), index: indexExercices(l) };
  return cache;
}
export const oublierContenu = () => { cache = null; };

// Variante de message : ordre fixe, jamais aléatoire (rang du badge parmi les obtenus, modulo 3).
export const messageBadge = (c, id, rang) => { const m = c.messages['badge_' + id]; return m ? m.variantes[rang % m.variantes.length] : ''; };

// À appeler APRÈS enregistrerFinSeance. Retourne [{id, nom, message}] (2 au plus) ou [] (éteint, ou rien de nouveau).
export async function evaluerBadges(depot, { date, lots, lireJson } = {}) {
  const etat = await lireEtat(depot); if (!estActif(etat)) return [];
  const c = await contenu(lots, lireJson);
  const donnees = await depot.lireTout(['tentatives', 'seances', 'defis', 'statuts', 'erreurs_retenues']);
  const h = construireHistorique({ plaisir: etat, donnees, index: c.index, categories: c.categories });
  const { annonces } = badgesAAnnoncer(h, etat.badges.map((b) => b.id), 2);
  if (!annonces.length) return [];
  await noterBadges(depot, annonces, date);
  const rang0 = etat.badges.length;
  return annonces.map((id, i) => ({ id, nom: c.noms[id], message: messageBadge(c, id, rang0 + i) }));
}

export const imageBadge = (id, taille = 96) => el('img', { src: `./plaisir/badges/${id}.svg`, alt: '', width: String(taille), height: String(taille), classe: 'image-badge' });
export function blocBadgesFin(annonces) {
  return el('div', { classe: 'badges-fin', id: 'badges-fin' }, ...annonces.map((b) => el('div', { classe: 'badge-fin badge-nouveau', 'data-badge': b.id }, imageBadge(b.id), el('p', { classe: 'grand nom-badge', texte: typo(b.nom) }), el('p', { classe: 'texte-badge', texte: typo(b.message) }))));
}
