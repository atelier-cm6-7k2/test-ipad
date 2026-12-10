// index.mjs : façade du moteur (aucune interface graphique).
import { chargerConfig } from './config.mjs';
import { creerReferentiel } from './referentiel.mjs';
import { indexerContenu } from './contenu.mjs';

export { chargerConfig, CONFIG_DEFAUT } from './config.mjs';
export * from './dates.mjs';
export { creerRng, rngSysteme, melanger } from './rng.mjs';
export { ErreurMoteur } from './erreurs.mjs';
export { etatInitial, nbItemsRepondus, STATUTS } from './etat.mjs';
export { enregistrerExercice, finDeSeance, ouvrirNiveau } from './statuts.mjs';
export { debutSeance, defisProposables, proposerDefi, repondreProposition, enregistrerQuestionDefi, interrompreDefi } from './defis.mjs';
export { prerequisAPoser, verifierPrerequis, enregistrerPrerequis } from './prerequis.mjs';
export { classerReponse, codesComptes, erreurRepetee } from './classification.mjs';
export { noterErreur } from './erreurs_retenues.mjs';
export { definirEntretienLibre, entretienActif, entretienDisponible, tirerEntretien, niveauxEntretien } from './entretien.mjs';
export { alertesParent, niveauxRestants } from './alertes.mjs';
export { presenterExercice } from './qcm.mjs';
export { indexerContenu, servis, validables } from './contenu.mjs';

// Contexte du moteur : référentiel, configuration, contenu.
export function creerContexte({ ref, lots, prerequis, config: surcharges }) {
  return { ref: creerReferentiel(ref), config: chargerConfig(surcharges), contenu: indexerContenu({ lots, prerequis }) };
}

// Composition d'une série A/B (utilisée aussi par les tests) : renvoie des identifiants ou null.
import { composerSerie as _cs } from './contenu.mjs';
export const composerSerieTest = (ctx, niveau, exclus, rng) => _cs(ctx.contenu, niveau, ctx.config, exclus, rng);

export { noterDifficulte, exempleVu } from './difficulte.mjs';
export { choisirExercice } from './choix.mjs';
export { tempsActifMs, etatTemps } from './temps.mjs';
export { ouvrirSeance, choisirOrdre, prochaineEtape, etapeTerminee, tempsSeance, noterInteraction, niveauTheme, pointFragile, definirTheme, BLOCS_LIBRES } from './seance.mjs';
