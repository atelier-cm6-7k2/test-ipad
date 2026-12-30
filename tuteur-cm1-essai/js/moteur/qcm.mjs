// qcm.mjs : présentation d'un exercice à l'enfant. L'ordre des choix d'un QCM est tiré à chaque affichage ;
// l'exercice stocké n'est jamais modifié (copie).
import { melanger } from './rng.mjs';

export function presenterExercice(ex, { rng, config }) {
  const copie = JSON.parse(JSON.stringify(ex));
  if (copie.type === 'qcm' && config.melanger_qcm) copie.choix = melanger(copie.choix, rng);
  return copie;
}
