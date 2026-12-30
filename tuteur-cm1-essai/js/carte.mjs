// carte.mjs : « Ma carte » (4e-1) : liste en lecture seule des niveaux par matière. Fonction pure, sans accès à la base ni au DOM.
// Règles PM (11/12) : une ligne « Niveau n » + le libellé de statut (5 libellés de la SPEC v3) ; un niveau fermé = « À découvrir » ;
// un statut qui redescend = « En chantier » (le moteur le range déjà en « en_construction » avec a_revoir) ; aucun compteur, aucun message de montée ou de descente.
export const MATIERES_CARTE = Object.freeze(['FRA', 'ACC']);
const NOMBRE_PAR_DEFAUT = Object.freeze({ FRA: 5, ACC: 6 });   // utilisé seulement si aucun état n'existe encore (aucune séance jouée)

export function lignesCarte({ etat, statutsAffiches, libelleNiveau }) {
  const libelle = (s) => (statutsAffiches && statutsAffiches[s]) || statutsAffiches?.a_decouvrir || 'À découvrir';
  const niveaux = Object.values((etat && etat.niveaux) || {});
  return MATIERES_CARTE.map((matiere) => {
    const deLaMatiere = niveaux.filter((n) => n.matiere === matiere).sort((a, b) => a.rang - b.rang);
    const lignes = deLaMatiere.length
      ? deLaMatiere.map((n) => ({ rang: n.rang, texte: libelleNiveau(n.rang), statut: n.ouvert ? libelle(n.statut) : libelle('a_decouvrir') }))
      : Array.from({ length: NOMBRE_PAR_DEFAUT[matiere] }, (_, i) => ({ rang: i + 1, texte: libelleNiveau(i + 1), statut: libelle('a_decouvrir') }));
    return { matiere, lignes };
  });
}
