// chargeur_lots.js : charge les lots embarqués (contenu/lots) depuis le cache de l'application et REFUSE tout lot invalide.
// Contrôles, dans l'ordre : manifeste lisible ; chaque lot : empreinte SHA-256 identique à celle du manifeste ; JSON lisible ; en-tête
// (format, version du schéma, niveau) ; exercices (champs obligatoires, types connus, jumeau existant, 4 aides, exemple travaillé, statut valide).
// La fonction de lecture est injectée (lire(chemin) -> ArrayBuffer/Uint8Array) : le navigateur y met fetch, les tests Node y mettent readFile.
export const FORMAT_LOT = 'tuteur-cm1-lot';
export const SCHEMA_LOT = 2;
export const TYPES = ['saisie_libre', 'qcm', 'vrai_faux'];          // « manipulation » : refusé tant que les gabarits n'existent pas (Q88)
const GABARITS = { saisie_libre: ['saisie_fraction', 'saisie_nombre', 'saisie_texte'], qcm: ['qcm_texte'], vrai_faux: ['vrai_faux'] };

export class ErreurLot extends Error { constructor(code, message) { super(message); this.name = 'ErreurLot'; this.code = code; } }
const refuser = (code, msg) => { throw new ErreurLot(code, msg); };
const texte = (v) => typeof v === 'string' && v.length > 0;

export async function empreinte(octets, subtle = globalThis.crypto && globalThis.crypto.subtle) {
  if (!subtle) refuser('empreinte_indisponible', 'Le contrôle d’intégrité des lots est indisponible sur cet appareil.');
  const h = new Uint8Array(await subtle.digest('SHA-256', octets));
  return Array.from(h, (b) => b.toString(16).padStart(2, '0')).join('');
}

// Contrôle de la forme d'un lot déjà lu. Lève ErreurLot au premier défaut, avec un message qui nomme le lot et l'exercice.
export function controlerLot(lot, entree) {
  const nom = entree.fichier;
  if (lot === null || typeof lot !== 'object' || Array.isArray(lot)) refuser('lot_illisible', `${nom} : le contenu n'est pas un lot.`);
  const t = lot.en_tete;
  if (!t || typeof t !== 'object') refuser('entete_absent', `${nom} : en-tête absent.`);
  if (t.format !== FORMAT_LOT) refuser('format_inconnu', `${nom} : format « ${t.format} » inconnu (attendu : ${FORMAT_LOT}).`);
  if (t.schema_version !== SCHEMA_LOT) refuser('schema_inconnu', `${nom} : version de schéma ${t.schema_version} non prise en charge (attendu : ${SCHEMA_LOT}).`);
  if (t.niveau !== entree.niveau) refuser('niveau_different', `${nom} : le niveau du lot (${t.niveau}) ne correspond pas au manifeste (${entree.niveau}).`);
  if (t.version_lot !== entree.version_lot) refuser('version_differente', `${nom} : version du lot (${t.version_lot}) différente du manifeste (${entree.version_lot}).`);
  if (!Array.isArray(lot.exercices) || lot.exercices.length === 0) refuser('exercices_absents', `${nom} : aucun exercice.`);
  if (lot.exercices.length !== entree.exercices) refuser('compte_different', `${nom} : ${lot.exercices.length} exercices, le manifeste en annonce ${entree.exercices}.`);
  const ids = new Set();
  for (const ex of lot.exercices) {
    const ou = `${nom}, exercice ${ex && ex.id}`;
    if (!ex || !texte(ex.id)) refuser('exercice_invalide', `${nom} : exercice sans identifiant.`);
    if (ids.has(ex.id)) refuser('identifiant_double', `${ou} : identifiant en double.`); ids.add(ex.id);
    if (ex.competence_id !== entree.niveau) refuser('niveau_different', `${ou} : compétence ${ex.competence_id}, attendue ${entree.niveau}.`);
    if (!TYPES.includes(ex.type)) refuser('type_inconnu', `${ou} : type « ${ex.type} » non pris en charge.`);
    if (!GABARITS[ex.type].includes(ex.gabarit)) refuser('gabarit_inconnu', `${ou} : gabarit « ${ex.gabarit} » non pris en charge pour le type ${ex.type}.`);
    if (!texte(ex.consigne)) refuser('consigne_absente', `${ou} : consigne absente.`);
    if (ex.statut_contenu !== 'valide') refuser('statut_non_valide', `${ou} : statut « ${ex.statut_contenu} » (seuls les exercices validés sont embarqués).`);
    if (!Array.isArray(ex.aides) || ex.aides.length !== 4 || ex.aides.some((a, i) => !a || a.niveau !== i + 1 || !texte(a.texte))) refuser('aides_invalides', `${ou} : les 4 niveaux d'aide sont attendus.`);
    const w = ex.exemple_travaille; if (!w || !texte(w.enonce) || !Array.isArray(w.etapes) || w.etapes.length === 0 || !texte(w.resultat)) refuser('exemple_invalide', `${ou} : exemple travaillé incomplet.`);
    if (!texte(ex.jumeau_id)) refuser('jumeau_absent', `${ou} : jumeau absent.`);
    if (ex.type === 'saisie_libre' && (!Array.isArray(ex.reponses_acceptees) || ex.reponses_acceptees.length === 0 || !ex.tolerances)) refuser('reponses_absentes', `${ou} : réponses acceptées ou tolérances absentes.`);
    if (ex.type === 'qcm') {
      if (!Array.isArray(ex.choix) || ex.choix.length < 2 || ex.choix.length > 4 || ex.choix.some((c) => !c || !texte(c.id) || !texte(c.texte))) refuser('choix_invalides', `${ou} : 2 à 4 choix attendus.`);
      if (ex.choix.filter((c) => c.correct === true).length !== 1) refuser('choix_invalides', `${ou} : exactement un choix correct est attendu.`);
    }
    if (ex.type === 'vrai_faux' && (!texte(ex.affirmation) || typeof ex.reponse_attendue !== 'boolean')) refuser('vrai_faux_invalide', `${ou} : affirmation ou réponse attendue absente.`);
    if (ex.figure !== undefined) {
      const f = ex.figure;
      if (!f || (f.type !== 'bande_parts' && f.type !== 'demi_droite')) refuser('figure_inconnue', `${ou} : figure inconnue.`);
      const bornes = f.type === 'bande_parts' ? [[f.n, 2, 20], [f.p, 0, f.n]] : [[f.espaces, 2, 20], [f.repere, 0, f.espaces]];
      if (bornes.some(([v, a, b]) => !Number.isInteger(v) || v < a || v > b)) refuser('figure_invalide', `${ou} : valeurs de figure hors bornes.`);
    }
  }
  for (const ex of lot.exercices) if (!ids.has(ex.jumeau_id)) refuser('jumeau_inconnu', `${nom}, exercice ${ex.id} : jumeau ${ex.jumeau_id} introuvable dans le lot.`);
  return lot;
}

// Charge tous les lots listés par le manifeste. Retourne { lots: { 'FRA-N1': lot, ... }, manifeste }.
export async function chargerLots({ lire, base = './contenu/', subtle } = {}) {
  let manifeste;
  try { manifeste = JSON.parse(new TextDecoder('utf-8').decode(await lire(base + 'manifeste.json'))); } catch (e) { if (e instanceof ErreurLot) throw e; refuser('manifeste_illisible', 'Le manifeste des lots est illisible : ' + (e && e.message ? e.message : e)); }
  if (!manifeste || manifeste.format !== 'tuteur-cm1-manifeste-lots' || manifeste.version !== 1 || !Array.isArray(manifeste.lots) || manifeste.lots.length === 0) refuser('manifeste_invalide', 'Le manifeste des lots n’a pas la forme attendue.');
  const lots = {};
  for (const entree of manifeste.lots) {
    let octets;
    try { octets = await lire(base + 'lots/' + entree.fichier); } catch (e) { refuser('lot_introuvable', `${entree.fichier} : fichier introuvable ou illisible.`); }
    const vue = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
    if ((await empreinte(vue, subtle)) !== entree.sha256) refuser('empreinte_differente', `${entree.fichier} : le contenu a été modifié ou abîmé (empreinte différente).`);
    let lot; try { lot = JSON.parse(new TextDecoder('utf-8').decode(vue)); } catch (_) { refuser('lot_illisible', `${entree.fichier} : JSON illisible.`); }
    if (lots[entree.niveau]) refuser('niveau_double', `${entree.fichier} : le niveau ${entree.niveau} est déjà chargé.`);
    lots[entree.niveau] = controlerLot(lot, entree);
  }
  return { lots, manifeste };
}
// Lecture par fetch (navigateur) : chemins relatifs de l'application uniquement.
export const lireParFetch = async (chemin) => {
  if (!chemin.startsWith('./')) throw new Error('chemin non autorisé : ' + chemin);
  const r = await fetch(chemin); if (!r.ok) throw new Error('HTTP ' + r.status); return new Uint8Array(await r.arrayBuffer());
};

// serie-2b : lecture d'un fichier de la couche « plaisir » (texte ou JSON), par le même lecteur unique (chemins relatifs de l'application seulement).
export const lireTexteParFetch = async (chemin) => new TextDecoder('utf-8').decode(await lireParFetch(chemin));
export const lireJsonParFetch = async (chemin) => JSON.parse(await lireTexteParFetch(chemin));

// ---------- Données hors lots : référentiel, prérequis, messages (4c-1) ----------
// Même contrôle d'intégrité que les lots : empreinte SHA-256 du manifeste de données, puis JSON lisible, puis forme minimale.
export async function chargerDonnees({ lire, base = './contenu/', subtle } = {}) {
  let m;
  try { m = JSON.parse(new TextDecoder('utf-8').decode(await lire(base + 'manifeste_donnees.json'))); } catch (e) { refuser('manifeste_donnees_illisible', 'Le manifeste des données est illisible.'); }
  if (!m || m.format !== 'tuteur-cm1-manifeste-donnees' || m.version !== 1 || !Array.isArray(m.donnees)) refuser('manifeste_donnees_invalide', 'Le manifeste des données n’a pas la forme attendue.');
  const sortie = {};
  for (const d of m.donnees) {
    let octets; try { octets = await lire(base + d.fichier); } catch (_) { refuser('donnee_introuvable', `${d.fichier} : fichier introuvable ou illisible.`); }
    const vue = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
    if (vue.length !== d.octets || (await empreinte(vue, subtle)) !== d.sha256) refuser('empreinte_differente', `${d.fichier} : le contenu a été modifié ou abîmé (empreinte différente).`);
    try { sortie[d.cle] = JSON.parse(new TextDecoder('utf-8').decode(vue)); } catch (_) { refuser('donnee_illisible', `${d.fichier} : JSON illisible.`); }
  }
  for (const cle of ['referentiel', 'prerequis', 'messages']) if (!sortie[cle]) refuser('donnee_absente', `donnée « ${cle} » absente du manifeste.`);
  if (!sortie.referentiel.competences || !sortie.referentiel.prerequis) refuser('referentiel_invalide', 'référentiel invalide.');
  if (!sortie.prerequis.en_tete || sortie.prerequis.en_tete.format !== 'tuteur-cm1-prerequis' || !Array.isArray(sortie.prerequis.prerequis)) refuser('prerequis_invalides', 'fichier de prérequis invalide.');
  if (!sortie.messages.messages || typeof sortie.messages.messages !== 'object') refuser('messages_invalides', 'fichier de messages invalide.');
  return sortie;
}
