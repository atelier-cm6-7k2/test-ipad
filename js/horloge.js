// horloge.js : la SEULE horloge de l'application. Le moteur n'a pas d'horloge : c'est ici que le temps entre.
// Garantie : maintenant() ne recule jamais (changement d'heure, réglage manuel, retour de veille).
export function creerHorloge(source = () => Date.now()) {
  let dernier = -Infinity;
  return {
    maintenant() { const t = Number(source()); if (Number.isFinite(t) && t > dernier) dernier = t; return dernier; },
    dernier() { return dernier; },
  };
}
