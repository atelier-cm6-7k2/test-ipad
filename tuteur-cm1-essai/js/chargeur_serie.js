// chargeur_serie.js : charge le contenu « série » embarqué (contenu/series) et REFUSE tout contenu invalide.
// Mêmes règles que l'outil de validation : le noyau (regles_serie.mjs) est la copie identique de celui de l'outil. Contrôles : manifeste, empreintes SHA-256, en-têtes, étiquettes, thèmes,
// générateurs, configuration, ensembles et exercices. Aucun avertissement ne bloque ; ils sont rendus pour la page technique et le parent.
// La fonction de lecture est injectée (lire(chemin) -> ArrayBuffer/Uint8Array) : le navigateur y met fetch, les tests Node y mettent readFile.
import { empreinte } from './chargeur_lots.js';
import { validerContenu } from './regles_serie.mjs';
import { DOMAINE_CULTURE, validerRotation } from './culture.mjs';
import { validerMissions } from './plaisir_missions.mjs';

export const DOSSIER_SERIES = './contenu/series/';
const F_MANIFESTE = 'manifeste_series.json';
const TIRAGES_CHARGEMENT = 40;     // contrôle des générateurs au chargement (l'outil de l'expert en fait 500 ; ici la reproductibilité et les 12 opérations suffisent)

export class ErreurSerie extends Error { constructor(code, message, details = []) { super(message); this.name = 'ErreurSerie'; this.code = code; this.details = details; } }
const decoder = new TextDecoder('utf-8', { fatal: true });
const versVue = (o) => (o instanceof Uint8Array ? o : new Uint8Array(o));

// Retourne { manifeste, etiquettes, themes, generateurs, configuration, ensembles: { id_ensemble: {en_tete, exercices, parcours?} } (SANS la culture), culture: { questions, themes, rotation, missions }, avertissements, stats }.
export async function chargerSerie({ lire, base = DOSSIER_SERIES, subtle, tirages = TIRAGES_CHARGEMENT } = {}) {
  const fichiers = new Map();
  let man;
  try { const o = versVue(await lire(base + F_MANIFESTE)); fichiers.set(F_MANIFESTE, { texte: decoder.decode(o), sha256: '' }); man = JSON.parse(fichiers.get(F_MANIFESTE).texte); }
  catch (_) { throw new ErreurSerie('manifeste_illisible', 'Le manifeste des séries est illisible ou absent.'); }
  if (!man || !Array.isArray(man.fichiers)) throw new ErreurSerie('manifeste_invalide', 'Le manifeste des séries n’a pas la forme attendue.');
  for (const e of man.fichiers) {
    if (!e || typeof e.fichier !== 'string' || !/^[A-Za-z0-9_\-]+(\/[A-Za-z0-9_\-]+)*\.json$/.test(e.fichier)) throw new ErreurSerie('manifeste_invalide', 'Le manifeste des séries cite un nom de fichier non permis.');
    let o; try { o = versVue(await lire(base + e.fichier)); } catch (_) { throw new ErreurSerie('fichier_introuvable', `${e.fichier} : fichier introuvable ou illisible.`); }
    let texte; try { texte = decoder.decode(o); } catch (_) { throw new ErreurSerie('fichier_illisible', `${e.fichier} : texte illisible.`); }
    fichiers.set(e.fichier, { texte, sha256: await empreinte(o, subtle) });
  }
  const r = validerContenu({ fichiers }, { tirages });
  if (!r.ok) throw new ErreurSerie('contenu_refuse', `Le contenu des séries est refusé (${r.erreurs.length} erreur(s)) : ${r.erreurs.slice(0, 3).map((e) => `${e.fichier}${e.id ? ' / ' + e.id : ''} : ${e.message}`).join(' ; ')}`, r.erreurs);
  const lu = (nom) => JSON.parse(fichiers.get(nom).texte);
  const unique = (role) => { const e = man.fichiers.find((x) => x.role === role); return e ? lu(e.fichier) : null; };
  const ensembles = {};
  for (const e of man.fichiers.filter((x) => x.role === 'ensemble')) ensembles[e.id_ensemble] = lu(e.fichier);
  const notions = unique('notions'); const indices = unique('indices'); const mots = unique('mots_anglais'); const lecons = unique('lecons');      // serie-2e : « Vu en classe » et trois indices (absents = comportement de serie-2d)
  const etiq = unique('etiquettes'); const generateurs = unique('generateurs'); const themes = unique('themes');
  // serie-2g (décision PM 343) : la culture est mise à part. Elle n'entre dans AUCUN ensemble ni AUCUNE étiquette du reste de l'application : seul le Moment découverte la lit (`contenu.culture`).
  const estCulture = (ens) => ens && ens.en_tete && ens.en_tete.domaine_principal === DOMAINE_CULTURE;
  const questions = []; for (const [id, ens] of Object.entries(ensembles)) if (estCulture(ens)) { questions.push(...ens.exercices); delete ensembles[id]; }
  const etiquettes = new Map(etiq.etiquettes.filter((x) => x.domaine !== DOMAINE_CULTURE).map((x) => [x.code, x]));
  const themesCulture = etiq.etiquettes.filter((x) => x.domaine === DOMAINE_CULTURE);
  let rotation = null; let missions = null;
  if (questions.length) {
    try { rotation = JSON.parse(decoder.decode(versVue(await lire(base + '../culture/rotation_culture.json')))); missions = JSON.parse(decoder.decode(versVue(await lire(base + '../culture/missions.json')))); }
    catch (_) { throw new ErreurSerie('culture_illisible', 'Les fichiers de la culture (rotation, missions) sont illisibles ou absents.'); }
    const mal = [...validerRotation(rotation, themesCulture.map((x) => x.code)), ...validerMissions(missions)]; if (mal.length) throw new ErreurSerie('culture_refusee', `Le contenu de la culture (rotation, missions) est refusé : ${mal[0]}`, mal);
  }
  return {
    manifeste: man, configuration: unique('configuration'), notions: notions ? notions.notions : [], mots: mots ? mots.groupes : [], lecons: lecons ? lecons.lecons : [], indices: indices ? indices.indices : {}, ensembles, avertissements: r.avertissements, stats: r.stats,
    etiquettes, culture: { questions, themes: themesCulture, rotation, missions }, themes: new Map(themes.themes.map((x) => [x.id, x])), generateurs: new Map(generateurs.generateurs.map((x) => [x.id, x])),
  };
}
