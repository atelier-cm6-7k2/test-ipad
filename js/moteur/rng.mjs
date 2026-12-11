// rng.mjs : générateur pseudo-aléatoire injectable. Le moteur ne tire jamais au hasard de lui-même :
// les tests passent un générateur à graine, l'appli passera rngSysteme.
export function creerRng(graine = 1) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const rngSysteme = () => Math.random();
export function melanger(liste, rng) {
  const a = [...liste];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
