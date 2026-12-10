// habillage.mjs : « Souligne / Entoure » affiché sur l'écran (décision PM du 10/12). Fonction pure, sans DOM.
// marqueDeAide(texteAide, consigne) → { mode: 'souligne' | 'entoure', debut, fin } ou null.
//  - debut/fin : positions dans la consigne affichée (texte brut, avant la mise en forme typographique).
//  - Le mot marqué est lu dans la consigne elle-même, jamais dans un champ du lot : le groupe qui précède la parenthèse du verbe.
//  - « Souligne/Entoure le sujet », « …le petit mot sujet », « …le sujet et compte » : le sujet (groupe nominal complet si plusieurs mots).
//  - « Entoure le verbe qui aide » : l'auxiliaire (avoir ou être) juste avant la parenthèse ; le sujet n'est pas marqué.
//  - Aucun repère sûr : null, et l'indice reste affiché en texte seul (rien n'est deviné).
const AUXILIAIRES = ['ai', 'as', 'a', 'avons', 'avez', 'ont', 'suis', 'es', 'est', 'sommes', 'êtes', 'etes', 'sont'];
const norm = (s) => s.toLowerCase();

export function modeDeAide(texte) {
  const t = String(texte);
  if (/^\s*Souligne\b/.test(t)) return 'souligne';
  if (/^\s*Entoure\b/.test(t)) return 'entoure';
  return null;
}
export function cibleDeAide(texte) {
  const t = String(texte);
  if (/verbe qui aide/.test(t)) return 'auxiliaire';
  if (/\bsujet\b/.test(t)) return 'sujet';
  return null;
}

export function marqueDeAide(texteAide, consigne) {
  const mode = modeDeAide(texteAide), cible = cibleDeAide(texteAide);
  if (!mode || !cible) return null;
  const c = String(consigne);
  const p = c.indexOf('(');
  if (p < 0) return null;
  const avant = c.slice(0, p);
  const debutPhrase = Math.max(avant.lastIndexOf(':') + 1, avant.lastIndexOf(',') + 1);
  // mots du groupe précédant la parenthèse, avec leurs positions
  const mots = []; const re = /[^\s]+/g; const zone = c.slice(debutPhrase, p); let m;
  while ((m = re.exec(zone))) mots.push({ t: m[0], d: debutPhrase + m.index, f: debutPhrase + m.index + m[0].length });
  if (!mots.length) return null;
  const nettoie = (w) => w.t.replace(/[.,;:!?]+$/g, '');
  if (cible === 'auxiliaire') {
    const der = mots[mots.length - 1];
    if (!AUXILIAIRES.includes(norm(nettoie(der)))) return null;
    return { mode, debut: der.d, fin: der.f };
  }
  // sujet : tout le groupe, sauf un auxiliaire final (« Elles ont (chanter) » : sujet = « Elles »)
  let fin = mots.length;
  if (fin >= 2 && AUXILIAIRES.includes(norm(nettoie(mots[fin - 1])))) fin -= 1;
  const gr = mots.slice(0, fin);
  if (!gr.length) return null;
  return { mode, debut: gr[0].d, fin: gr[gr.length - 1].f };
}
