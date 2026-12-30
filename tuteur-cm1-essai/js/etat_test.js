// etat_test.js : outil caché de la page technique (décision PM du 10/12) : fabrique un état de test où le point fragile existe,
// pour voir l'écran de choix de l'ordre (E2) et le bloc « point à renforcer » dans le navigateur et sur l'iPad.
// DANGER : efface toutes les données de l'appareil. Une copie de sécurité est gardée avant (hors export), et l'appel exige une confirmation.
import { chargerLots, chargerDonnees, lireParFetch } from './chargeur_lots.js';
import { creerContexteMoteur } from './contexte.js';
import { etatInitial, nouveauDefi } from './moteur/etat.mjs';
import { dateLocale } from './session.js';

// Pur : un état de moteur où FRA-N1 est « en construction » avec une erreur retenue 3 fois (thème + point fragile à faire).
// defi : 'entretien' (niveau consolidé, rien à servir), ou 'A' | 'B' (statut « réussi avec aide ») ou 'C1' (statut « autonome ») : un défi du Gardien prêt dès l'ouverture de la séance (4c-3).
export function fabriquerEtatTest(ctx, { date, defi = null }) {
  const etat = etatInitial(ctx, { date });
  const n = etat.niveaux['FRA-N1']; n.statut = 'en_construction'; n.ouvert = true; n.ouvert_le = date;
  if (defi === 'entretien') {          // rien à servir : niveau « consolidé », défi lointain → séance vide → entretien libre (E13)
    n.statut = 'consolide'; n.L = date; n.au_date = date; n.defi = nouveauDefi('ENTRETIEN', '2099-01-01');
  } else if (defi) {
    n.statut = defi === 'C1' ? 'autonome' : 'reussi_avec_aide'; n.L = date; n.echecs = { A: 0, B: 0 };
    if (defi === 'C1') n.au_date = date;
    if (defi === 'B') n.a_fin = date;
    n.defi = nouveauDefi(defi, date);
  }
  const ex = ctx.contenu.parId; let code = null;
  for (const e of ex.values()) { if (e.competence_id === 'FRA-N1' && e.usages.includes('entrainement') && (e.expose || []).length && e.statut_contenu === 'valide') { code = e.expose[0]; break; } }
  if (!code) throw new Error('aucun code exposé dans FRA-N1');
  etat.erreurs[`FRA-N1|${code}`] = { n: 3, retenue: true };
  return { etat, code };
}

export async function preparerEtatTest({ depot, horloge, defi = null }) {
  const l = await chargerLots({ lire: lireParFetch }); const donnees = await chargerDonnees({ lire: lireParFetch });
  const ctx = creerContexteMoteur({ lots: l.lots, donnees });
  const { etat, code } = fabriquerEtatTest(ctx, { date: dateLocale(horloge.maintenant()), defi });
  await depot.reinitialiser('avant_etat_de_test');
  await depot.enregistrerPas({ etatMoteur: etat, meta: { derniere_matiere: 'ACC' } });      // la matière du jour sera FRA
  return { code };
}
