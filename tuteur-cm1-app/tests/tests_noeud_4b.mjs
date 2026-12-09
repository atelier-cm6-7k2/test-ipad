// tests_noeud_4b.mjs : tests Node de l'étape 4b-2 : copies du moteur (octet par octet), contenu embarqué, chargeur de lots, parité du classement,
// figures (géométrie), déroulé d'un exercice, messages, réglages, absence d'écriture dans IndexedDB par l'atelier, taille d'installation.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, webcrypto } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { COPIES, LOTS_SOURCE } from './copies.mjs';
import { chargerLots, controlerLot, empreinte, ErreurLot, SCHEMA_LOT } from '../js/chargeur_lots.js';
import { classerReponse as classerCopie } from '../js/moteur/classification.mjs';
import { presenterExercice as presenterCopie } from '../js/moteur/qcm.mjs';
import { creerRng } from '../js/moteur/rng.mjs';
import { CONFIG_DEFAUT } from '../js/moteur/config.mjs';
import { geometrieBande, geometrieDemiDroite, descriptionFigure } from '../js/figures.js';
import { etatInitial, appliquerFlux, resultat, dureeEssai, NIVEAUX_AIDE } from '../js/flux.js';
import { MESSAGES } from '../js/messages.js';
import { DEFAUT, nettoyer, CHOIX_REGLAGES } from '../js/reglages.js';
import { etatVide, appliquer, valeur, complet } from '../js/etat_clavier.js';
import { VERSION_APP } from '../js/version.js';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const lire = (p) => readFileSync(join(RACINE, p));
let ok = 0; const ko = [];
const test = async (nom, fn) => { try { await fn(); ok++; } catch (e) { ko.push(nom); console.error(`ÉCHEC : ${nom}\n  ${String(e.message).split('\n').slice(0, 5).join('\n  ')}`); } };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const tousFichiers = (dossier = RACINE, sortie = []) => { for (const f of readdirSync(dossier)) { if (['node_modules'].includes(f)) continue; const p = join(dossier, f); if (statSync(p).isDirectory()) tousFichiers(p, sortie); else sortie.push(relative(RACINE, p)); } return sortie; };
const sources = existsSync(join(RACINE, '../moteur-cm1/src')) && existsSync(join(RACINE, '../lots-cm1')) && existsSync(join(RACINE, LOTS_SOURCE));
const lireLotsEmbarques = () => readdirSync(join(RACINE, 'contenu/lots')).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(lire('contenu/lots/' + f).toString('utf8')));
const lireDisque = async (chemin) => new Uint8Array(lire(chemin.replace(/^\.\//, '')));
const config = CONFIG_DEFAUT;

// ---------- Copies du moteur (Q77) ----------
await test('copies : chaque copie est identique à sa source, octet par octet (seuls les chemins d\'import listés diffèrent)', () => {
  assert.ok(sources, 'sources introuvables : lancer les tests depuis le dossier complet (tuteur-cm1/tuteur-cm1-app)');
  for (const c of COPIES) {
    let attendu = readFileSync(join(RACINE, c.source), 'utf8');
    for (const [avant, apres] of c.remplacements || []) { assert.ok(avant.startsWith('from \''), `${c.copie} : seul un chemin d'import peut changer`); assert.ok(attendu.includes(avant), `${c.copie} : « ${avant} » absent de la source`); attendu = attendu.split(avant).join(apres); }
    assert.ok(Buffer.from(attendu, 'utf8').equals(lire(c.copie)), `${c.copie} diffère de ${c.source}`);
    if (!(c.remplacements || []).length) assert.ok(readFileSync(join(RACINE, c.source)).equals(lire(c.copie)), `${c.copie} : copie sans changement attendue`);
  }
});
await test('copies : aucun fichier du moteur dans l\'application en dehors de la liste, et le moteur est celui qui est gelé (0.2.1)', () => {
  const connus = new Set(COPIES.map((c) => c.copie));
  for (const f of tousFichiers().filter((x) => x.startsWith('js/moteur/'))) assert.ok(connus.has(f), `fichier moteur non listé : ${f}`);
  if (sources) { const pk = JSON.parse(readFileSync(join(RACINE, '../moteur-cm1/package.json'), 'utf8')); assert.equal(pk.version, '0.2.1'); }
});

// ---------- Contenu embarqué ----------
await test('contenu : les 8 lots embarqués sont identiques aux lots sources (empreinte SHA-256) et le manifeste est exact', () => {
  const manifeste = JSON.parse(lire('contenu/manifeste.json').toString('utf8'));
  const embarques = readdirSync(join(RACINE, 'contenu/lots')).filter((f) => f.endsWith('.json')).sort();
  assert.deepEqual(embarques, ['ACC-N1.json', 'ACC-N2.json', 'ACC-N3.json', 'ACC-N4.json', 'FRA-N1.json', 'FRA-N2.json', 'FRA-N3.json', 'FRA-N4.json']);
  assert.deepEqual(manifeste.lots.map((e) => e.fichier), embarques);
  for (const e of manifeste.lots) {
    const b = lire('contenu/lots/' + e.fichier); assert.equal(sha(b), e.sha256, e.fichier); assert.equal(b.length, e.octets, e.fichier);
    if (sources) assert.ok(readFileSync(join(RACINE, LOTS_SOURCE, e.fichier)).equals(b), `${e.fichier} diffère du lot source`);
  }
  assert.equal(manifeste.lots.reduce((a, e) => a + e.exercices, 0), 392);
  if (sources) assert.deepEqual(readdirSync(join(RACINE, LOTS_SOURCE)).filter((f) => f.endsWith('.json')).sort(), embarques, 'même liste que les sources');
});
await test('contenu : uniquement des lots d\'origine réelle (expert, statut validé), aux versions de VERSIONS.md ; aucun lot d\'essai', () => {
  const attendu = { 'FRA-N1': 'FRA-N1-expert-2', 'FRA-N2': 'FRA-N2-expert-2', 'FRA-N3': 'FRA-N3-expert-1', 'FRA-N4': 'FRA-N4-expert-1', 'ACC-N1': 'ACC-N1-expert-2', 'ACC-N2': 'ACC-N2-expert-2', 'ACC-N3': 'ACC-N3-expert-2', 'ACC-N4': 'ACC-N4-expert-1' };
  for (const lot of lireLotsEmbarques()) {
    assert.equal(lot.en_tete.version_lot, attendu[lot.en_tete.niveau]); assert.match(lot.en_tete.version_lot, /^(FRA|ACC)-N[1-4]-expert-\d+$/); assert.equal(lot.en_tete.format, 'tuteur-cm1-lot'); assert.equal(lot.en_tete.schema_version, SCHEMA_LOT);
    assert.ok(!/essai|test|exemple|fictif/i.test(lot.en_tete.version_lot + ' ' + lot.en_tete.auteur), 'lot d\'essai');
    for (const ex of lot.exercices) { assert.equal(ex.statut_contenu, 'valide', ex.id); assert.equal(ex.validation.par, 'expert', ex.id); assert.match(ex.id, new RegExp('^' + lot.en_tete.niveau + '-\\d{4}$')); }
  }
});
await test('contenu : décompte par gabarit (392 exercices : 124 fractions, 24 nombres, 164 textes, 76 QCM, 4 vrai/faux) et figures (20 bandes, 12 demi-droites)', () => {
  const c = {}; const f = {};
  for (const lot of lireLotsEmbarques()) for (const ex of lot.exercices) { c[ex.gabarit] = (c[ex.gabarit] || 0) + 1; if (ex.figure) f[ex.figure.type] = (f[ex.figure.type] || 0) + 1; }
  assert.deepEqual(c, { saisie_fraction: 124, saisie_nombre: 24, saisie_texte: 164, qcm_texte: 76, vrai_faux: 4 }); assert.deepEqual(f, { bande_parts: 20, demi_droite: 12 });
});

// ---------- Chargeur ----------
await test('chargeur : charge les 8 lots (392 exercices) en vérifiant l\'empreinte et la forme', async () => {
  const { lots, manifeste } = await chargerLots({ lire: lireDisque, subtle: webcrypto.subtle });
  assert.deepEqual(Object.keys(lots).sort(), manifeste.lots.map((e) => e.niveau).sort()); assert.equal(Object.values(lots).reduce((a, l) => a + l.exercices.length, 0), 392);
});
const refus = async (code, modif, note) => {
  const { lots, manifeste } = await chargerLots({ lire: lireDisque, subtle: webcrypto.subtle });
  const entree = { ...manifeste.lots.find((e) => e.niveau === 'FRA-N1') }; const lot = JSON.parse(JSON.stringify(lots['FRA-N1'])); modif(lot, entree);
  try { controlerLot(lot, entree); } catch (e) { assert.ok(e instanceof ErreurLot, 'type d\'erreur'); assert.equal(e.code, code, note); assert.ok(e.message.includes('FRA-N1.json')); return; }
  assert.fail('aurait dû être refusé : ' + code);
};
await test('chargeur : refuse un lot invalide, avec un code et un message clair (14 défauts)', async () => {
  await refus('format_inconnu', (l) => { l.en_tete.format = 'autre'; });
  await refus('schema_inconnu', (l) => { l.en_tete.schema_version = 1; });
  await refus('schema_inconnu', (l) => { l.en_tete.schema_version = 3; });
  await refus('niveau_different', (l) => { l.en_tete.niveau = 'FRA-N2'; });
  await refus('version_differente', (l) => { l.en_tete.version_lot = 'FRA-N1-expert-1'; });
  await refus('exercices_absents', (l) => { l.exercices = []; });
  await refus('compte_different', (l) => { l.exercices.pop(); });
  await refus('type_inconnu', (l) => { l.exercices[0].type = 'manipulation'; });
  await refus('gabarit_inconnu', (l) => { l.exercices[0].gabarit = 'qcm_texte'; });
  await refus('statut_non_valide', (l) => { l.exercices[0].statut_contenu = 'redige'; });
  await refus('aides_invalides', (l) => { l.exercices[0].aides.pop(); });
  await refus('exemple_invalide', (l) => { delete l.exercices[0].exemple_travaille; });
  await refus('jumeau_inconnu', (l) => { l.exercices[0].jumeau_id = 'FRA-N1-9999'; });
  await refus('identifiant_double', (l) => { l.exercices[1].id = l.exercices[0].id; });
  await refus('figure_invalide', (l) => { l.exercices[0].figure = { type: 'bande_parts', n: 25, p: 2 }; });
  await refus('figure_inconnue', (l) => { l.exercices[0].figure = { type: 'camembert' }; });
  await refus('reponses_absentes', (l) => { l.exercices[0].reponses_acceptees = []; });
  await refus('choix_invalides', (l) => { const q = l.exercices.find((x) => x.type === 'qcm'); q.choix.forEach((c) => { c.correct = true; }); });
  await refus('vrai_faux_invalide', (l) => { const v = l.exercices.find((x) => x.type === 'vrai_faux'); delete v.reponse_attendue; });
});
await test('chargeur : fichier modifié, manquant, illisible ou manifeste abîmé = refus avec message', async () => {
  const lectureAbimee = (cible, f) => async (chemin) => { const b = await lireDisque(chemin); return chemin.endsWith(cible) ? f(b) : b; };
  const code = async (lireFn) => { try { await chargerLots({ lire: lireFn, subtle: webcrypto.subtle }); } catch (e) { assert.ok(e instanceof ErreurLot, String(e)); return e.code; } return 'accepté'; };
  assert.equal(await code(lectureAbimee('FRA-N3.json', (b) => { const c = new Uint8Array(b); c[5] ^= 1; return c; })), 'empreinte_differente');
  assert.equal(await code(lectureAbimee('ACC-N1.json', () => { throw new Error('absent'); })), 'lot_introuvable');
  assert.equal(await code(lectureAbimee('manifeste.json', () => new TextEncoder().encode('{pas du json'))), 'manifeste_illisible');
  assert.equal(await code(lectureAbimee('manifeste.json', () => new TextEncoder().encode('{"format":"autre"}'))), 'manifeste_invalide');
  assert.equal(await code(lectureAbimee('manifeste.json', () => new TextEncoder().encode('{"format":"tuteur-cm1-manifeste-lots","version":1,"lots":[]}'))), 'manifeste_invalide');
  const sansCrypto = async () => { try { await empreinte(new Uint8Array(3), null); } catch (e) { return e.code; } return 'accepté'; };
  assert.equal(await sansCrypto(), 'empreinte_indisponible');
});

// ---------- Parité du classement : la copie embarquée donne les mêmes réponses que le moteur gelé et que les lots déclarent ----------
await test('parité : sur les 392 exercices, réponses acceptées = juste, mauvaises réponses déclarées = faux avec leur code (copie embarquée)', () => {
  let n = 0; let faux = 0;
  for (const lot of lireLotsEmbarques()) for (const ex of lot.exercices) {
    if (ex.type === 'saisie_libre') {
      for (const r of ex.reponses_acceptees) { assert.equal(classerCopie(ex, r, { config }).resultat, 'juste', `${ex.id} « ${r} »`); n++; }
      for (const m of ex.mauvaises_reponses || []) { const c = classerCopie(ex, m.valeur, { config }); assert.equal(c.resultat, 'faux', `${ex.id} « ${m.valeur} »`); assert.equal(c.code, m.erreur_type, `${ex.id} « ${m.valeur} » : code`); faux++; }
    } else if (ex.type === 'qcm') {
      for (const c of ex.choix) { const r = classerCopie(ex, c.id, { config }); assert.equal(r.resultat, c.correct ? 'juste' : 'faux', ex.id); if (!c.correct) { assert.equal(r.code, c.erreur_type, `${ex.id} choix ${c.id}`); faux++; } else n++; }
    } else if (ex.type === 'vrai_faux') {
      assert.equal(classerCopie(ex, ex.reponse_attendue, { config }).resultat, 'juste', ex.id); const r = classerCopie(ex, !ex.reponse_attendue, { config }); assert.equal(r.resultat, 'faux'); assert.equal(r.code, ex.erreur_type_si_erreur); n++; faux++;
    }
  }
  assert.ok(n >= 392 && faux > 300, `n=${n}, faux=${faux}`);   // au moins une réponse juste par exercice
});
await test('parité : la copie embarquée donne exactement les mêmes classements que le moteur gelé (sources), y compris avec « rapide »', async () => {
  assert.ok(sources); const src = await import(join(RACINE, '../moteur-cm1/src/classification.mjs'));
  let n = 0;
  for (const lot of lireLotsEmbarques()) for (const ex of lot.exercices) {
    const reps = ex.type === 'saisie_libre' ? [...ex.reponses_acceptees, ...(ex.mauvaises_reponses || []).map((m) => m.valeur), 'zzz', ''] : ex.type === 'qcm' ? ex.choix.map((c) => c.id) : [true, false];
    for (const r of reps) for (const d of [null, 500, 5000]) { assert.deepEqual(classerCopie(ex, r, { dureeMs: d, config }), src.classerReponse(ex, r, { dureeMs: d, config }), `${ex.id} ${JSON.stringify(r)} ${d}`); n++; }
  }
  assert.ok(n > 3000);
});
await test('accents (ACC, tolérance « accents » fausse) : la bonne forme accentuée est juste, la même sans accent est classée faux', () => {
  let vus = 0;
  for (const lot of lireLotsEmbarques().filter((l) => l.en_tete.niveau.startsWith('ACC'))) for (const ex of lot.exercices.filter((x) => x.type === 'saisie_libre')) {
    const r = ex.reponses_acceptees[0]; const sans = r.normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (sans !== r && ex.tolerances.accents === false) { assert.equal(classerCopie(ex, r, { config }).resultat, 'juste'); assert.equal(classerCopie(ex, sans, { config }).resultat, 'faux', `${ex.id} : « ${sans} » ne doit pas être accepté`); assert.equal(classerCopie(ex, r.normalize('NFD'), { config }).resultat, 'juste', 'forme décomposée (NFD) acceptée'); vus++; }
  }
  assert.ok(vus >= 5, `${vus} exercices à accents`);
});
await test('QCM : l\'ordre des choix est tiré à l\'affichage, l\'exercice d\'origine n\'est jamais modifié, les choix restent les mêmes', () => {
  const qcm = lireLotsEmbarques().flatMap((l) => l.exercices).filter((x) => x.type === 'qcm'); const avant = JSON.stringify(qcm[0]); const ordres = new Set();
  for (let g = 1; g <= 40; g++) { const p = presenterCopie(qcm[0], { rng: creerRng(g), config }); ordres.add(p.choix.map((c) => c.id).join('')); assert.deepEqual(p.choix.map((c) => c.id).sort(), qcm[0].choix.map((c) => c.id).sort()); }
  assert.equal(JSON.stringify(qcm[0]), avant); assert.ok(ordres.size > 1, 'l\'ordre change');
  const off = presenterCopie(qcm[0], { rng: creerRng(1), config: { ...config, melanger_qcm: false } }); assert.deepEqual(off.choix, qcm[0].choix);
});

// ---------- Figures ----------
await test('figures : bande de n parts (2 à 20) : n parts égales, p coloriées à gauche, largeurs qui se recollent', () => {
  for (let n = 2; n <= 20; n++) for (let p = 0; p <= n; p++) {
    const g = geometrieBande(n, p); assert.equal(g.parts.length, n); assert.equal(g.parts.filter((x) => x.coloriee).length, p);
    g.parts.forEach((x, i) => { assert.equal(x.coloriee, i < p); assert.ok(Math.abs(x.largeur - g.largeur / n) < 1e-9); if (i) assert.ok(Math.abs(x.x - (g.parts[i - 1].x + g.parts[i - 1].largeur)) < 1e-9); });
    assert.ok(Math.abs(g.parts[0].x - g.x0) < 1e-9); assert.ok(Math.abs(g.parts[n - 1].x + g.parts[n - 1].largeur - (g.x0 + g.largeur)) < 1e-9); assert.ok(g.parts[n - 1].x + g.parts[n - 1].largeur <= g.largeurTotale);
  }
  for (const [n, p] of [[1, 0], [21, 2], [5, 6], [5, -1], [2.5, 1], ['5', 1]]) assert.throws(() => geometrieBande(n, p), RangeError);
});
await test('figures : demi-droite avec « espaces » espaces (2 à 20) : exactement espaces + 1 traits, régulièrement espacés, seules 0 et 1 étiquetées, point au bon trait', () => {
  for (let e = 2; e <= 20; e++) for (let r = 0; r <= e; r++) {
    const g = geometrieDemiDroite(e, r); assert.equal(g.traits.length, e + 1, `${e} espaces = ${e + 1} traits`);
    for (let i = 1; i < g.traits.length; i++) assert.ok(Math.abs((g.traits[i].x - g.traits[i - 1].x) - g.largeur / e) < 1e-9);
    assert.deepEqual(g.traits.map((t) => t.etiquette).filter((x) => x !== null), ['0', '1']); assert.equal(g.traits[0].etiquette, '0'); assert.equal(g.traits[e].etiquette, '1');
    assert.ok(Math.abs(g.point.x - g.traits[r].x) < 1e-9); assert.ok(g.traits[e].x <= g.largeurTotale);
  }
  for (const [e, r] of [[1, 0], [21, 1], [5, 6], [5, -1]]) assert.throws(() => geometrieDemiDroite(e, r), RangeError);
});
await test('figures : toutes les figures des lots réels sont dessinables, et la description dit le bon nombre de parts ou de traits', () => {
  let n = 0;
  for (const ex of lireLotsEmbarques().flatMap((l) => l.exercices).filter((x) => x.figure)) {
    const f = ex.figure;
    if (f.type === 'bande_parts') { geometrieBande(f.n, f.p); assert.ok(descriptionFigure(f).includes(`${f.n} parts égales`)); } else { geometrieDemiDroite(f.espaces, f.repere); assert.ok(descriptionFigure(f).includes(`${f.espaces + 1} traits`)); }
    assert.ok(!/\b(fraction|\d+\/\d+)\b/.test(descriptionFigure(f)), 'la description ne donne pas la réponse'); n++;
  }
  assert.equal(n, 32);
});

// ---------- Déroulé d'un exercice ----------
const ex1 = { type: 'saisie_libre' }; const qcm = { type: 'qcm' }; const vf = { type: 'vrai_faux' };
const J = { resultat: 'juste', code: null, source: null, fiabilite: null, compte_meme_erreur: false, rapide: false };
const F = (code = null) => ({ resultat: 'faux', code, source: code ? 'declare' : null, fiabilite: null, compte_meme_erreur: !!code, rapide: false });
const jouer = (ex, actions, t0 = 1000) => { let e = etatInitial(ex, t0); const effets = []; for (const a of actions) { const r = appliquerFlux(e, a); e = r.etat; effets.push(r.effet); } return { e, effets }; };
await test('déroulé saisie : juste du 1er coup = sans aide, message « juste »', () => {
  const { e } = jouer(ex1, [{ type: 'valider', classement: J, ms: 4000 }]); const r = resultat(e);
  assert.deepEqual([r.sans_aide, r.juste, r.passe, r.niveau_aide_max, r.tentatives, r.duree_ms], [true, true, false, 0, 1, 3000]); assert.equal(e.message, 'juste'); assert.equal(e.phase, 'termine');
});
await test('déroulé saisie : 1re erreur = erreur_1 (nouvel essai), 2e erreur = erreur_2 + indice proposé, juste ensuite = juste_apres_correction, pas « sans aide »', () => {
  let { e, effets } = jouer(ex1, [{ type: 'valider', classement: F('FRA-01'), ms: 2000 }]); assert.equal(e.message, 'erreur_1'); assert.equal(e.phase, 'repondre'); assert.equal(e.indice_propose, false);
  ({ e } = jouer(ex1, [{ type: 'valider', classement: F('FRA-01'), ms: 2000 }, { type: 'valider', classement: F(), ms: 3000 }])); assert.equal(e.message, 'erreur_2'); assert.equal(e.indice_propose, true); assert.equal(e.phase, 'repondre');
  ({ e } = jouer(ex1, [{ type: 'valider', classement: F('FRA-01'), ms: 2000 }, { type: 'valider', classement: J, ms: 3000 }])); const r = resultat(e);
  assert.equal(e.message, 'juste_apres_correction'); assert.deepEqual([r.sans_aide, r.juste, r.tentatives], [false, true, 2]); assert.deepEqual(r.classements.map((c) => c.resultat), ['faux', 'juste']); assert.equal(r.classement.resultat, 'juste');
  ({ e } = jouer(ex1, [{ type: 'valider', classement: F(), ms: 2000 }, { type: 'valider', classement: F(), ms: 3000 }, { type: 'valider', classement: J, ms: 3500 }])); assert.equal(e.message, 'juste_apres_correction'); assert.equal(resultat(e).tentatives, 3);
});
await test('déroulé : une aide rend l\'exercice « avec aide » (4 niveaux, un par appui, pas de 5e) ; juste après aide = juste_apres_indice', () => {
  const { e, effets } = jouer(ex1, [{ type: 'aide' }, { type: 'aide' }, { type: 'aide' }, { type: 'aide' }, { type: 'aide' }, { type: 'valider', classement: J, ms: 9000 }]);
  assert.deepEqual(effets.slice(0, 5), ['aide', 'aide', 'aide', 'aide', 'ignore_plus_de_niveau']); const r = resultat(e);
  assert.deepEqual([r.sans_aide, r.juste, r.niveau_aide_max, r.tentatives], [false, true, NIVEAUX_AIDE, 1]); assert.equal(e.message, 'juste_apres_indice');
  const b = jouer(ex1, [{ type: 'aide' }, { type: 'valider', classement: F(), ms: 2000 }, { type: 'valider', classement: J, ms: 3000 }]).e; assert.equal(b.message, 'juste_apres_indice'); assert.equal(resultat(b).sans_aide, false);
});
await test('déroulé : « Je passe » = non réussi, aucun code d\'erreur, message passe_ok, possible à tout moment avant la fin', () => {
  let { e } = jouer(ex1, [{ type: 'passe', ms: 5000 }]); let r = resultat(e);
  assert.deepEqual([r.sans_aide, r.juste, r.passe, r.tentatives, r.classement], [false, false, true, 0, null]); assert.equal(e.message, 'passe_ok'); assert.deepEqual(r.classements, []);
  ({ e } = jouer(ex1, [{ type: 'valider', classement: F('FRA-01'), ms: 2000 }, { type: 'aide' }, { type: 'passe', ms: 5000 }])); r = resultat(e);
  assert.deepEqual([r.juste, r.passe, r.tentatives, r.niveau_aide_max], [false, true, 1, 1]); assert.equal(r.classements.length, 1, 'la tentative faite avant reste enregistrée');
  for (const ex of [qcm, vf]) { const x = jouer(ex, [{ type: 'passe', ms: 100 }]).e; assert.equal(x.passe, true); }
});
await test('déroulé QCM et vrai/faux : UNE seule tentative ; erreur = erreur_qcm, exercice terminé, jamais « réessayer »', () => {
  for (const ex of [qcm, vf]) {
    const { e, effets } = jouer(ex, [{ type: 'valider', classement: F('FRA-13'), ms: 2500 }, { type: 'valider', classement: J, ms: 3000 }]); const r = resultat(e);
    assert.equal(e.message, 'erreur_qcm'); assert.equal(e.phase, 'termine'); assert.equal(e.indice_propose, true); assert.deepEqual(effets, ['faux_definitif', 'ignore_exercice_termine']);
    assert.deepEqual([r.juste, r.sans_aide, r.tentatives, r.classement.code], [false, false, 1, 'FRA-13']);
    const juste = jouer(ex, [{ type: 'valider', classement: J, ms: 3000 }]).e; assert.equal(resultat(juste).sans_aide, true); assert.equal(juste.message, 'juste');
  }
  const apres = jouer(qcm, [{ type: 'valider', classement: F(), ms: 2500 }, { type: 'aide' }, { type: 'aide' }]); assert.deepEqual(apres.effets, ['faux_definitif', 'aide_apres_fin', 'aide_apres_fin']); assert.equal(resultat(apres.e).niveau_aide_max, 2); assert.equal(resultat(apres.e).sans_aide, false);
});
await test('déroulé : après une réussite ou « Je passe », plus aucune action ne change le résultat ; états figés ; classement invalide ignoré', () => {
  for (const fin of [{ type: 'valider', classement: J, ms: 2000 }, { type: 'passe', ms: 2000 }]) {
    const { e } = jouer(ex1, [fin]); const avant = JSON.stringify(resultat(e));
    for (const a of [{ type: 'aide' }, { type: 'passe', ms: 9000 }, { type: 'valider', classement: F(), ms: 9000 }]) { const r = appliquerFlux(e, a); assert.equal(r.etat, e); assert.equal(r.effet, 'ignore_exercice_termine'); }
    assert.equal(JSON.stringify(resultat(e)), avant);
  }
  const e0 = etatInitial(ex1, 0); assert.ok(Object.isFrozen(e0)); assert.throws(() => { 'use strict'; e0.tentatives = 5; }, TypeError);
  assert.equal(appliquerFlux(e0, { type: 'valider', classement: { resultat: 'autre' }, ms: 1 }).effet, 'ignore_classement_invalide'); assert.equal(appliquerFlux(e0, { type: 'danse' }).effet, 'ignore_action_inconnue'); assert.equal(resultat(e0), null);
});
await test('durée : mesurée depuis le 1er affichage jusqu\'à la fin ; la durée de l\'essai repart après chaque erreur (seuil « rapide » de 2 s)', () => {
  let e = etatInitial(ex1, 10000); assert.equal(dureeEssai(e, 10900), 900);
  e = appliquerFlux(e, { type: 'valider', classement: F(), ms: 10900 }).etat; assert.equal(dureeEssai(e, 11300), 400, 'repart après l\'erreur'); assert.equal(dureeEssai(e, 5000), 0, 'jamais négative');
  e = appliquerFlux(e, { type: 'valider', classement: J, ms: 14000 }).etat; assert.equal(resultat(e).duree_ms, 4000, 'durée totale depuis le 1er affichage');
});
await test('durée et « rapide » : une erreur plus rapide que 2 s est classée rapide (sans code), plus lente elle garde son code', () => {
  const ex = lireLotsEmbarques()[0].exercices.find((x) => x.type === 'saisie_libre' && (x.mauvaises_reponses || []).some((m) => m.erreur_type)); const m = ex.mauvaises_reponses.find((y) => y.erreur_type);
  const vite = classerCopie(ex, m.valeur, { dureeMs: dureeEssai(etatInitial(ex, 0), 1500), config }); assert.deepEqual([vite.resultat, vite.code, vite.rapide], ['faux', null, true]);
  const lent = classerCopie(ex, m.valeur, { dureeMs: dureeEssai(etatInitial(ex, 0), 2500), config }); assert.deepEqual([lent.resultat, lent.code, lent.rapide], ['faux', m.erreur_type, false]);
});

// ---------- Messages (Q91) ----------
await test('messages : 1re variante de chaque message de la spec v3.1 ; aucun mot interdit, 12 mots au plus, aucune pression', () => {
  const spec = JSON.parse(lire('tests/donnees/messages_v3_1.json').toString('utf8')); const src = '../couche_plaisir_v3_1/messages/messages.json';
  if (existsSync(join(RACINE, src))) assert.ok(readFileSync(join(RACINE, src)).equals(lire('tests/donnees/messages_v3_1.json')), 'fixture identique à la spec');
  assert.deepEqual(Object.keys(MESSAGES).sort(), ['erreur_1', 'erreur_2', 'erreur_qcm', 'juste', 'juste_apres_correction', 'juste_apres_indice', 'passe_ok']);
  const interdits = new RegExp('\\b(' + spec.regles.interdits.split(';')[0].split(',').map((x) => x.trim()).join('|') + ')\\b', 'i');
  for (const [id, t] of Object.entries(MESSAGES)) {
    assert.equal(t.replace(/’/g, '\''), spec.messages[id].variantes[0].replace(/’/g, '\''), id); assert.ok(!interdits.test(t), `${id} contient un mot interdit`);
    assert.ok(t.split(/\s+/).length <= spec.regles.mots_max, id); assert.ok(!/\d|%|chrono|vite|temps/i.test(t), `${id} : pression ou chiffre`);
  }
});

// ---------- Réglages ----------
await test('réglages : valeurs validées par le PM par défaut (↓, 64 pt, relâchement) ; une valeur inconnue retombe sur le défaut', () => {
  assert.deepEqual({ ...DEFAUT }, { touche_barre: '↓', taille_touche: 64, declenchement: 'relachement', police: 'normale' });
  assert.deepEqual(nettoyer(undefined), { ...DEFAUT }); assert.deepEqual(nettoyer('x'), { ...DEFAUT }); assert.deepEqual(nettoyer({ touche_barre: '/', taille_touche: 72, police: 'grande', declenchement: 'toucher' }), { touche_barre: '/', taille_touche: 72, police: 'grande', declenchement: 'toucher' });
  assert.deepEqual(nettoyer({ touche_barre: '#', taille_touche: 80, police: 'énorme', declenchement: 'x', autre: 1 }), { ...DEFAUT }); assert.deepEqual(CHOIX_REGLAGES.taille_touche, [56, 64, 72]);
});

// ---------- Clavier (copie du clavier validé en 4b-1b) ----------
await test('clavier : suites de touches (fraction « 7/12 », limite de 3 chiffres, zéro en tête, barre sans numérateur, effacer, aucune réduction)', () => {
  const frappe = (mode, actions) => actions.reduce((e, a) => appliquer(e, a).etat, etatVide(mode));
  const ch = (d) => ({ type: 'chiffre', d }); const barre = { type: 'barre' }; const eff = { type: 'effacer' };
  assert.equal(valeur(frappe('fraction', [ch('7'), barre, ch('1'), ch('2')])), '7/12'); assert.equal(valeur(frappe('fraction', [ch('4'), barre, ch('1'), ch('0')])), '4/10', 'jamais réduit');
  assert.equal(frappe('fraction', [ch('1'), ch('2'), ch('3'), ch('4')]).num, '123'); assert.equal(frappe('fraction', [barre]).actif, 'num'); assert.equal(frappe('nombre', [ch('0'), ch('0'), ch('5')]).num, '5');
  assert.equal(complet(frappe('fraction', [ch('7'), barre])), false); assert.equal(valeur(frappe('fraction', [ch('7'), barre])), null); assert.equal(frappe('fraction', [ch('7'), barre, ch('1'), eff]).actif, 'den'); assert.equal(frappe('fraction', [ch('7'), barre, eff]).actif, 'num', 'effacer sur le dénominateur vide revient au numérateur'); assert.equal(frappe('fraction', [ch('7'), barre, eff]).num, '7');
  assert.equal(valeur(frappe('nombre', [ch('4'), ch('7')])), '47');
});

// ---------- L'atelier n'écrit rien dans IndexedDB (hors réglages) ----------
await test('atelier et composants : aucun enregistrement de tentative ni d\'état ; seule écriture : les réglages de présentation', () => {
  for (const f of ['js/atelier.js', 'js/composants.js', 'js/flux.js', 'js/chargeur_lots.js', 'js/figures.js', 'js/messages.js']) {
    const t = lire(f).toString('utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.ok(!/enregistrerExercice|ajouterSauvegardeAuto|importer|indexedDB|localStorage|sessionStorage|document\.cookie/.test(t), `écriture de données dans ${f}`);
    assert.ok(!/ecrireMeta/.test(t), `${f} écrit directement dans le stockage`);
  }
  assert.ok((lire('js/reglages.js').toString('utf8').match(/ecrireMeta/g) || []).length === 1); assert.match(lire('js/reglages.js').toString('utf8'), /ecrireMeta\(CLE, net\)/);
});
await test('texte écrit sans HTML et sans attribut style : aucun innerHTML, insertAdjacentHTML, outerHTML, setAttribute(\'style\'), style="…" ni <style> dans le code', () => {
  for (const f of tousFichiers().filter((x) => /^js\/.*\.(js|mjs)$/.test(x))) {
    const t = lire(f).toString('utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|DOMParser|createContextualFragment/.test(t), `HTML dynamique dans ${f}`);
    assert.ok(!/setAttribute\(\s*['"]style['"]|style\s*=\s*["']|<style/.test(t), `style en ligne dans ${f}`);
  }
});
await test('zone de saisie de texte : tous les attributs qui modifient ou proposent du texte sont désactivés, police d\'au moins 16 px', () => {
  const c = lire('js/composants.js').toString('utf8'); for (const a of ["autocomplete: 'off'", "autocorrect: 'off'", "autocapitalize: 'none'", "spellcheck: 'false'"]) assert.ok(c.includes(a), a);
  const css = lire('style.css').toString('utf8'); const m = css.match(/\.champ \{[^}]*font:\s*(\d+)px/); assert.ok(m && Number(m[1]) >= 16, 'police du champ'); assert.ok(!/<(textarea)/.test(c));
});

// ---------- Version, service worker, taille ----------
await test('version : l\'application, le service worker et package.json portent la même version, supérieure à 4a ; cache au nom de la version', () => {
  const sw = lire('sw.js').toString('utf8'); const pk = JSON.parse(lire('package.json').toString('utf8'));
  assert.equal(sw.match(/var VERSION = '([^']+)'/)[1], VERSION_APP); assert.equal(pk.version, VERSION_APP); assert.notEqual(VERSION_APP, '4a-1'); assert.notEqual(VERSION_APP, '4a-2'); assert.match(sw, /var CACHE = 'tuteur-cm1-cache-v' \+ VERSION;/);
});
await test('taille d\'installation : tout ce que le service worker met en cache (mesurée, non estimée)', () => {
  const sw = lire('sw.js').toString('utf8'); const liste = [...sw.slice(sw.indexOf('var FICHIERS'), sw.indexOf('];')).matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);
  let total = 0; let gz = 0; const parDossier = {};
  for (const f of liste) { const b = lire(f); total += b.length; gz += gzipSync(b).length; const d = f.includes('/') ? f.split('/').slice(0, f.startsWith('js/moteur') ? 2 : 1).join('/') : '(racine)'; parDossier[d] = (parDossier[d] || 0) + b.length; }
  console.log(`  Taille d'installation : ${liste.length} fichiers, ${total} octets (${(total / 1024).toFixed(0)} Ko) ; compressée (gzip, estimation du transfert) : ${(gz / 1024).toFixed(0)} Ko ; par dossier : ` + Object.entries(parDossier).map(([k, v]) => `${k} ${(v / 1024).toFixed(0)} Ko`).join(', '));
  assert.ok(total > 800000 && total < 1100000, `taille inattendue : ${total}`);
});

console.log(`\nTests Node 4b : ${ok} réussis, ${ko.length} échec(s).`);
process.exit(ko.length ? 1 : 0);
