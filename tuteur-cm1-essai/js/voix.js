// voix.js : voix anglaise de l'iPad (serie-2a, décisions PM 168, 169). `speechSynthesis` du navigateur, JAMAIS de lecture automatique : on ne parle qu'à l'appui sur « Écouter » (ou sur « Tester »).
// Aucune voix anglaise, ou une erreur : rien ne bloque, l'exercice reste jouable à l'écrit. Une voix installée sur l'iPad (hors ligne) est préférée à une voix du réseau. Aucun réseau n'est utilisé par ce code.
export const LANGUE_PAR_DEFAUT = 'en-GB';
const estAnglaise = (v) => !!v && typeof v.lang === 'string' && /^en([-_]|$)/i.test(v.lang);

// La synthèse vocale du navigateur, ou null (pas de prise en charge).
export const syntheseDuNavigateur = (w = (typeof window !== 'undefined' ? window : null)) => (w && w.speechSynthesis && typeof w.SpeechSynthesisUtterance === 'function' ? { synth: w.speechSynthesis, Enonce: w.SpeechSynthesisUtterance } : null);

// Voix anglaises, la meilleure d'abord : installée sur l'appareil, puis en-GB, puis en-US, puis le nom (ordre stable).
export function voixAnglaises(liste) {
  const v = Array.from(liste || []).filter(estAnglaise);
  const rang = (x) => [x.localService === true ? 0 : 1, /^en[-_]GB$/i.test(x.lang) ? 0 : /^en[-_]US$/i.test(x.lang) ? 1 : 2, String(x.name || '')];
  return v.sort((a, b) => { const ra = rang(a); const rb = rang(b); for (let i = 0; i < ra.length; i++) { if (ra[i] < rb[i]) return -1; if (ra[i] > rb[i]) return 1; } return 0; });
}
export const meilleureVoix = (liste) => voixAnglaises(liste)[0] || null;

// Attend la liste des voix (iPad : elle arrive après un instant, par l'évènement « voiceschanged »). Résout toujours (liste vide si rien après `delaiMs`).
export function attendreVoix(env, delaiMs = 1500, setTimeoutFn = setTimeout, clearTimeoutFn = clearTimeout) {
  return new Promise((resoudre) => {
    if (!env) return resoudre([]);
    let fini = false; let minuteur = null;
    const fin = () => { if (fini) return; fini = true; if (minuteur) clearTimeoutFn(minuteur); try { env.synth.removeEventListener && env.synth.removeEventListener('voiceschanged', lire); } catch (_) { /* rien */ } let l = []; try { l = env.synth.getVoices() || []; } catch (_) { l = []; } resoudre(l); };
    const lire = () => { let l = []; try { l = env.synth.getVoices() || []; } catch (_) { l = []; } if (l.length) fin(); };
    try { env.synth.addEventListener && env.synth.addEventListener('voiceschanged', lire); } catch (_) { /* rien */ }
    lire(); if (!fini) minuteur = setTimeoutFn(fin, delaiMs);
  });
}

// Dit `texte` en anglais. Retourne true si la lecture a démarré, false sinon (jamais d'exception). Une lecture en cours est arrêtée d'abord.
export function dire(env, texte, voix = null) {
  try {
    if (!env || typeof texte !== 'string' || !texte.trim()) return false;
    env.synth.cancel();
    const e = new env.Enonce(texte);
    e.lang = voix && voix.lang ? voix.lang : LANGUE_PAR_DEFAUT; if (voix) e.voice = voix; e.rate = 0.85; e.volume = 1; e.pitch = 1;
    e.onerror = () => { /* l'exercice reste jouable */ };
    env.synth.speak(e); return true;
  } catch (_) { return false; }
}
export function arreter(env) { try { if (env) env.synth.cancel(); } catch (_) { /* rien */ } }
