// interactions.js : UNE SEULE capture des interactions de l'enfant (décision PM Q-C11), pour mesurer le temps actif de la séance.
// Un seul écouteur par type d'événement, sur le document, en phase de capture : aucun composant n'appelle noter() lui-même.
// Rien n'est lu des événements (ni touche, ni texte) : seul le fait qu'il y a eu une interaction compte.
export function capturerInteractions(session, cible = document) {
  const noter = () => { try { session.noter(); } catch (_) { /* une capture ne doit jamais gêner l'enfant */ } };
  const types = ['pointerdown', 'keydown', 'input'];
  for (const t of types) cible.addEventListener(t, noter, { capture: true, passive: true });
  return () => { for (const t of types) cible.removeEventListener(t, noter, { capture: true }); };
}
