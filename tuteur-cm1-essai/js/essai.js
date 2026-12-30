// essai.js : repère « VERSION D'ESSAI » (accueil de l'enfant et accueil des parents, jamais pendant un exercice). Copie d'essai seulement.
const ACCUEILS = '#commencer, #reprendre, #parents, #quitter-parent, #titre-parent, #titre-premiere-visite';
function maj() {
  let b = document.getElementById('repere-essai');
  const voir = !!document.querySelector(ACCUEILS) && !document.querySelector('[id^="ordre-"], #suite-bloc, #suite-message, [data-exercice]');
  if (voir && !b) { b = document.createElement('div'); b.id = 'repere-essai'; b.setAttribute('role', 'note'); b.textContent = 'VERSION D’ESSAI'; document.body.prepend(b); }
  else if (!voir && b) b.remove();
}
new MutationObserver(maj).observe(document.documentElement, { childList: true, subtree: true }); maj();
