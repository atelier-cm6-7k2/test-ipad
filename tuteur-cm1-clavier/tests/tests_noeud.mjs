// Tests Node du prototype de clavier : état du clavier, mots, cibles, mesures, et règles de sécurité des fichiers.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { etatVide, appliquer, complet, manque, valeur, annonce, MAX_CHIFFRES } from '../js/etat_clavier.js';
import { motsFraction } from '../js/mots.js';
import { tirerCibles, tirerVerbes, creerSession, demarrerCible, touche, validerRefuse, valider, correction, notePrediction, resume, texteResume } from '../js/mesures.js';
import { VERBES, normaliserTexte } from '../js/verbes.js';
import { creerHorloge } from '../js/horloge.js';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0; let ko = 0;
function test(nom, fn) { try { fn(); ok++; } catch (e) { ko++; console.error(`ÉCHEC : ${nom}\n  ${String(e.message).split('\n').slice(0, 6).join('\n  ')}`); } }
// joue une suite d'actions : « 7 », « / » (barre), « < » (effacer), « n » (case numérateur), « d » (case dénominateur)
function jouer(mode, suite) {
  let e = etatVide(mode); const effets = [];
  for (const c of suite) {
    const a = /[0-9]/.test(c) ? { type: 'chiffre', d: c } : c === '/' ? { type: 'barre' } : c === '<' ? { type: 'effacer' } : c === 'n' ? { type: 'activer', champ: 'num' } : { type: 'activer', champ: 'den' };
    const r = appliquer(e, a); e = r.etat; effets.push(r.effet);
  }
  return { e, effets };
}

test('fraction : 7 barre 12 donne « 7/12 », la fraction n\'est jamais réduite', () => {
  assert.equal(valeur(jouer('fraction', '7/12').e), '7/12'); assert.equal(valeur(jouer('fraction', '4/10').e), '4/10');
  assert.equal(valeur(jouer('fraction', '12/6').e), '12/6');
});
test('fraction : incomplète tant qu\'il manque une case, avec le bon message', () => {
  assert.equal(complet(etatVide('fraction')), false); assert.equal(manque(etatVide('fraction')), 'Écris le numérateur (en haut).');
  const a = jouer('fraction', '7').e; assert.equal(complet(a), false); assert.equal(manque(a), 'Écris aussi le dénominateur (en bas).'); assert.equal(valeur(a), null);
  const b = jouer('fraction', '7/').e; assert.equal(manque(b), 'Écris aussi le dénominateur (en bas).');
  assert.equal(manque(jouer('fraction', '7/2').e), null);
});
test('oubli de la barre : « 712 » reste dans le numérateur, le dénominateur manque', () => {
  const r = jouer('fraction', '712'); assert.equal(r.e.num, '712'); assert.equal(r.e.den, ''); assert.equal(complet(r.e), false);
});
test('limite de 3 chiffres par case, le 4e appui est ignoré', () => {
  const r = jouer('fraction', '1234'); assert.equal(r.e.num, '123'); assert.deepEqual(r.effets.slice(-1), ['ignore_limite']); assert.equal(MAX_CHIFFRES, 3);
  assert.equal(jouer('fraction', '1/2345').e.den, '234');
});
test('zéro en tête : « 0 » puis un chiffre remplace le zéro, « 0 » sur « 0 » est ignoré', () => {
  assert.equal(jouer('nombre', '05').e.num, '5'); assert.deepEqual(jouer('nombre', '00').effets, ['ajoute', 'ignore_zero_en_tete']); assert.equal(jouer('nombre', '00').e.num, '0');
  assert.equal(jouer('nombre', '10').e.num, '10'); assert.equal(valeur(jouer('nombre', '0').e), '0');
});
test('effacer : dernier chiffre de la case active ; sur dénominateur vide, retour au numérateur sans rien effacer', () => {
  const a = jouer('fraction', '7/12<'); assert.equal(a.e.den, '1'); assert.equal(a.e.actif, 'den');
  const b = jouer('fraction', '7/<'); assert.equal(b.e.actif, 'num'); assert.equal(b.e.num, '7'); assert.equal(b.effets.at(-1), 'retour_numerateur');
  const c = jouer('fraction', '7/<<'); assert.equal(c.e.num, ''); assert.equal(c.effets.at(-1), 'efface');
  const d = jouer('fraction', '<'); assert.equal(d.effets[0], 'ignore_rien_a_effacer');
});
test('barre : seulement si le numérateur n\'est pas vide, une seule fois, jamais en mode nombre', () => {
  assert.equal(jouer('fraction', '/').effets[0], 'ignore_barre_sans_numerateur'); assert.equal(jouer('fraction', '1//').effets[2], 'ignore_deja_denominateur');
  assert.equal(jouer('nombre', '1/').effets[1], 'ignore_pas_de_barre'); assert.equal(jouer('nombre', '1/').e.actif, 'num');
});
test('appui direct sur une case : corriger le numérateur sans tout effacer', () => {
  const r = jouer('fraction', '7/12n3'); assert.equal(r.e.num, '73'); assert.equal(r.e.den, '12'); assert.equal(valeur(r.e), '73/12');
  assert.equal(jouer('fraction', '7/12n').effets.at(-1), 'bascule_direct'); assert.equal(jouer('fraction', 'n').effets[0], 'ignore_deja_active');
  assert.equal(jouer('nombre', 'd').effets[0], 'ignore_pas_de_denominateur');
});
test('nombre : une seule case, valeur « 47 »', () => { const r = jouer('nombre', '47'); assert.equal(valeur(r.e), '47'); assert.equal(manque(etatVide('nombre')), 'Écris un nombre.'); });
test('touche inconnue ou action inconnue : état inchangé', () => {
  const e = etatVide('fraction'); assert.deepEqual(appliquer(e, { type: 'chiffre', d: 'a' }), { etat: e, effet: 'ignore_touche_inconnue' }); assert.equal(appliquer(e, { type: 'x' }).etat, e);
});
test('appliquer ne modifie jamais l\'état reçu', () => {
  const e = Object.freeze(etatVide('fraction')); const r = appliquer(e, { type: 'chiffre', d: '5' }); assert.equal(e.num, ''); assert.equal(r.etat.num, '5');
});
test('vider remet à zéro dans le même mode', () => { const r = appliquer(jouer('fraction', '7/12').e, { type: 'vider' }); assert.deepEqual(r.etat, etatVide('fraction')); });
test('annonce parlée', () => { assert.equal(annonce(jouer('fraction', '2/5').e), 'numérateur 2, dénominateur 5'); assert.equal(annonce(etatVide('fraction')), 'numérateur vide, dénominateur vide'); assert.equal(annonce(jouer('nombre', '9').e), 'nombre 9'); });
test('suites aléatoires : jamais plus de 3 chiffres, jamais de zéro en tête, valeur cohérente', () => {
  let h = 7; const r = () => ((h = (h * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let i = 0; i < 300; i++) {
    let e = etatVide(r() < 0.5 ? 'fraction' : 'nombre');
    for (let k = 0; k < 25; k++) { const x = r(); const a = x < 0.6 ? { type: 'chiffre', d: String(Math.floor(r() * 10)) } : x < 0.75 ? { type: 'effacer' } : x < 0.85 ? { type: 'barre' } : { type: 'activer', champ: r() < 0.5 ? 'num' : 'den' }; e = appliquer(e, a).etat; }
    for (const c of ['num', 'den']) { assert.ok(e[c].length <= 3); assert.ok(!/^0\d/.test(e[c])); }
    if (e.mode === 'nombre') assert.equal(e.den, '');
    if (complet(e)) assert.match(valeur(e), e.mode === 'fraction' ? /^\d{1,3}\/\d{1,3}$/ : /^\d{1,3}$/);
  }
});

test('mots : fractions dites en mots', () => {
  assert.equal(motsFraction(1, 2), 'un demi'); assert.equal(motsFraction(2, 2), 'deux demis'); assert.equal(motsFraction(3, 4), 'trois quarts'); assert.equal(motsFraction(1, 4), 'un quart');
  assert.equal(motsFraction(2, 3), 'deux tiers'); assert.equal(motsFraction(7, 12), 'sept douzièmes'); assert.equal(motsFraction(1, 12), 'un douzième'); assert.equal(motsFraction(15, 11), 'quinze onzièmes');
  assert.throws(() => motsFraction(16, 4)); assert.throws(() => motsFraction(3, 13));
});
test('cibles : 10 valeurs distinctes, variées, jamais a/a, mots seulement quand la table le permet', () => {
  for (let g = 1; g <= 40; g++) {
    let h = g; const rng = () => ((h = (h * 1103515245 + 12345) % 2147483648) / 2147483648);
    const f = tirerCibles('fraction', rng); assert.equal(f.length, 10); assert.equal(new Set(f.map((x) => x.valeur)).size, 10);
    assert.ok(f.every((x) => x.num !== x.den && /^\d+\/\d+$/.test(x.valeur) && x.num >= 1 && x.num <= 15 && x.den >= 2 && x.den <= 12));
    assert.ok(f.some((x) => x.num >= 10) && f.some((x) => x.den >= 10) && f.some((x) => x.num < 10 && x.den < 10)); assert.ok(f.filter((x) => x.affichage === 'mots').every((x) => x.mots));
    assert.equal(f.filter((x) => x.affichage === 'mots').length, 5);
    const n = tirerCibles('nombre', rng); assert.equal(new Set(n.map((x) => x.valeur)).size, 10); assert.ok(n.every((x) => +x.valeur >= 1 && +x.valeur <= 99)); assert.equal(n.filter((x) => x.valeur.length === 1).length, 4);
  }
});
test('mesures : une session complète, tentatives, effacements, « Valider » trop tôt', () => {
  const cibles = [{ valeur: '2/5', num: 2, den: 5 }, { valeur: '7/12', num: 7, den: 12 }];
  const s = creerSession({ mode: 'fraction', options: { declenchement: 'relâchement', touche: 64 }, cibles });
  let t = 1000; demarrerCible(s, t);
  touche(s, 'chiffre', 'ajoute'); touche(s, 'barre', 'bascule'); touche(s, 'chiffre', 'ajoute'); t += 4000;
  assert.deepEqual(valider(s, '2/4', t), { juste: false, fini: false });
  touche(s, 'effacer', 'efface'); touche(s, 'chiffre', 'ajoute'); t += 3000; assert.deepEqual(valider(s, '2/5', t), { juste: true, fini: false });
  demarrerCible(s, t); validerRefuse(s); touche(s, 'chiffre', 'ignore_limite'); touche(s, 'case', 'bascule_direct'); touche(s, 'effacer', 'retour_numerateur'); t += 2000;
  assert.deepEqual(valider(s, '7/12', t), { juste: true, fini: true });
  const m = resume(s);
  assert.equal(m.reussies, 2); assert.equal(m.tentatives, 3); assert.equal(m.cibles_avec_erreur, 1); assert.equal(m.touches, 8); assert.equal(m.ignorees, 1);
  assert.equal(m.effacements, 2); assert.equal(m.cases, 1); assert.equal(m.valider_refuse, 1); assert.equal(m.duree_moyenne_ms, 4500); assert.equal(m.duree_mediane_ms, 4500); assert.equal(m.duree_max_ms, 7000);
  const texte = texteResume(s, { date: 'x', largeur: 1080, hauteur: 810, orientation: 'paysage', ratio: 2, tactile: true, installee: true });
  assert.match(texte, /Cibles réussies : 2 sur 2/); assert.match(texte, /1\. 2\/5 : 7,0 s, 5 appuis/); assert.match(texte, /application installée : oui/); assert.match(texte, /déclenchement « relâchement »/);
});
test('verbes : 5 verbes réels avec accent, identiques aux lots ACC quand ils sont présents', () => {
  assert.equal(VERBES.length, 5); for (const v of VERBES) assert.match(v.valeur, /[éèêçà]/);
  const dossier = join(RACINE, '..', 'lots-reels', 'lots');
  if (!existsSync(dossier)) { console.log('  (lots-reels absents : comparaison aux lots ignorée)'); return; }
  const lots = {}; for (const f of readdirSync(dossier).filter((x) => x.startsWith('ACC-'))) for (const e of JSON.parse(readFileSync(join(dossier, f), 'utf8')).exercices) lots[e.id] = e;
  for (const v of VERBES) { const e = lots[v.id]; assert.ok(e, `${v.id} absent des lots`); assert.equal(e.gabarit, 'saisie_texte'); assert.equal(e.reponses_acceptees[0], v.valeur); assert.equal(e.consigne.replace(/'/g, '’'), v.consigne.replace(/'/g, '’')); }
});
test('verbes : le tirage garde les 5 verbes, ordre mélangé ; comparaison sans casse ni espaces mais accents exacts', () => {
  const r = tirerVerbes(() => 0.3); assert.deepEqual(r.map((x) => x.id).sort(), VERBES.map((x) => x.id).sort());
  assert.equal(normaliserTexte('  Étaient '), 'étaient'); assert.notEqual(normaliserTexte('etaient'), normaliserTexte('étaient')); assert.equal(normaliserTexte('e\u0301taient'), 'étaient');
});
test('épreuve texte : durée sans la case prédiction, corrections, prédiction oui / non / absente, résumé', () => {
  const s = creerSession({ mode: 'texte', options: { declenchement: 'clavier système', touche: 0 }, cibles: tirerVerbes(() => 0.5) });
  const cibles = s.cibles; let t = 0;
  demarrerCible(s, t); correction(s); correction(s); t += 5000;
  assert.deepEqual(valider(s, 'etaient', t), { juste: false, fini: false }); correction(s); t += 2000; assert.deepEqual(valider(s, ' ' + cibles[0].valeur.toUpperCase(), t), { juste: true, fini: false }); notePrediction(s, 'oui');
  const v = ['non', 'absente', 'oui', 'non'];
  for (let i = 1; i < 5; i++) { demarrerCible(s, t); t += 3000; const r = valider(s, cibles[i].valeur, t); assert.equal(r.fini, i === 4); notePrediction(s, v[i - 1]); }
  const m = resume(s);
  assert.equal(m.reussies, 5); assert.equal(m.tentatives, 6); assert.equal(m.corrections, 3); assert.deepEqual(m.prediction, { oui: 2, non: 2, absente: 1, non_notee: 0 }); assert.equal(m.duree_max_ms, 7000);
  const texte = texteResume(s, { date: 'x', largeur: 1080, hauteur: 810, orientation: 'paysage', ratio: 2, tactile: true, installee: false });
  assert.match(texte, /Verbes réussis : 5 sur 5/); assert.match(texte, /Corrections \(caractères supprimés\) : 3/); assert.match(texte, /oui 2, non 2, barre absente 1, non notée 0/); assert.match(texte, /1\. .* : 7,0 s, 3 correction\(s\), 2 tentative\(s\), prédiction : oui/);
  assert.throws(() => notePrediction(s, 'peut-être'));
});
test('résumé fractions : la touche barre choisie est notée', () => {
  const s = creerSession({ mode: 'fraction', options: { declenchement: 'toucher', touche: 56, barre: '/' }, cibles: [{ valeur: '1/2' }] }); demarrerCible(s, 0); valider(s, '1/2', 1000);
  assert.match(texteResume(s, { date: 'x', largeur: 1, hauteur: 1, orientation: 'paysage', ratio: 1, tactile: true, installee: false }), /touche barre « \/ »/);
});
test('champ texte : correction, majuscule, complétion et vérification orthographique désactivées dans ui.js', () => {
  const u = readFileSync(join(RACINE, 'js', 'ui.js'), 'utf8');
  for (const a of ["autocomplete: 'off'", "autocorrect: 'off'", "autocapitalize: 'none'", "spellcheck: 'false'"]) assert.ok(u.includes(a), a);
});
test('horloge : ne recule jamais', () => { let t = 10; const h = creerHorloge(() => t); assert.equal(h.maintenant(), 10); t = 5; assert.equal(h.maintenant(), 10); t = 20; assert.equal(h.maintenant(), 20); });

test('sécurité : CSP stricte, aucune ressource externe, aucun innerHTML, aucun attribut style, aucun service worker', () => {
  const html = readFileSync(join(RACINE, 'index.html'), 'utf8');
  assert.match(html, /default-src 'none'/); assert.match(html, /script-src 'self'/); assert.match(html, /style-src 'self'/); assert.match(html, /worker-src 'none'/);
  assert.ok(!/https?:\/\//.test(html.replace(/http-equiv|<!DOCTYPE/g, '')), 'aucune URL externe dans index.html'); assert.ok(!/\sstyle\s*=/.test(html));
  for (const f of readdirSync(join(RACINE, 'js'))) {
    const s = readFileSync(join(RACINE, 'js', f), 'utf8');
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function|\.style\s*=|setAttribute\('style'/.test(s), `${f} : API interdite`);
    assert.ok(!/https?:\/\/|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|indexedDB/.test(s), `${f} : aucun réseau ni stockage`);
  }
  assert.ok(!readdirSync(RACINE).includes('sw.js'));
  const css = readFileSync(join(RACINE, 'style.css'), 'utf8'); assert.ok(!/url\(\s*['"]?https?:/.test(css) && !/@import/.test(css));
});
test('manifeste : standalone, portée relative, icônes présentes', () => {
  const m = JSON.parse(readFileSync(join(RACINE, 'manifest.json'), 'utf8')); assert.equal(m.display, 'standalone'); assert.equal(m.scope, './'); assert.equal(m.start_url, './');
  for (const i of m.icons) assert.ok(readdirSync(RACINE).includes(i.src));
});
console.log(`Tests Node : ${ok} réussis, ${ko} échec(s).`); process.exit(ko ? 1 : 0);
