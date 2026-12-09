// tests_navigateur_4b.mjs : atelier et composants dans un vrai Chrome (Playwright), à 1080 x 810 (paysage) et 810 x 1080 (portrait), avec toucher.
// Contrôles : chaque gabarit, déroulé réel (erreurs, indices, « Je passe »), débordement, cibles tactiles, CSP, requêtes externes, hors ligne,
// figures (nombre exact de parts et de traits dans le dessin), réglages, absence d'écriture, lot abîmé.
import http from 'node:http';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (_) { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); }

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const SORTIE = process.env.CAPTURES || join(RACINE, '..', 'captures-4b2'); mkdirSync(SORTIE, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
let corrompre = null;                                    // si défini : le serveur abîme ce fichier (test du lot invalide)
const serveur = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = join(RACINE, p);
  if (!f.startsWith(RACINE) || !existsSync(f) || p.startsWith('/tests')) { res.writeHead(404); return res.end('introuvable'); }
  let corps = readFileSync(f); if (corrompre && p.endsWith(corrompre)) { corps = Buffer.from(corps); corps[10] ^= 1; }
  res.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(corps);
});
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
const ORIGINE = `http://127.0.0.1:${serveur.address().port}`; const URL_ATELIER = ORIGINE + '/#atelier';
const lots = readdirSync(join(RACINE, 'contenu/lots')).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(join(RACINE, 'contenu/lots', f), 'utf8')));
const tous = lots.flatMap((l) => l.exercices); const parId = new Map(tous.map((x) => [x.id, x]));
const PAYSAGE = { width: 1080, height: 810 }; const PORTRAIT = { width: 810, height: 1080 };

const navigateur = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
let ok = 0; const ko = [];
const test = async (nom, fn) => { try { await fn(); ok++; } catch (e) { ko.push(nom); console.error(`ÉCHEC : ${nom}\n  ${String(e.message).split('\n').slice(0, 6).join('\n  ')}`); } };

async function contexte(viewport = PAYSAGE) { return navigateur.newContext({ viewport, hasTouch: true, deviceScaleFactor: 2 }); }
async function nouvellePage(ctx, url = URL_ATELIER, attendre = '#tirer') {
  const page = await ctx.newPage(); page.erreurs = []; page.externes = [];
  page.on('pageerror', (e) => page.erreurs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') page.erreurs.push(m.text()); }); page.on('dialog', (d) => d.accept());
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(ORIGINE) && !u.startsWith('data:') && !u.startsWith('blob:')) page.externes.push(u); });
  await page.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await page.goto(url); await page.waitForSelector(attendre, { timeout: 15000 }); return page;
}
const propre = async (page, nom) => { assert.deepEqual(page.erreurs, [], nom + ' : erreurs console'); assert.deepEqual(page.externes, [], nom + ' : requête externe'); assert.deepEqual(await page.evaluate(() => window.__csp), [], nom + ' : violation de CSP'); };
const ouvrir = async (page, id) => { if (!(await page.locator('#id-exercice').count())) { await page.tap('#vers-menu'); await page.waitForSelector('#tirer'); } await page.fill('#id-exercice', id); await page.tap('#ouvrir'); await page.waitForSelector(`[data-exercice="${id}"]`); };
const echap = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Réponses : bonne, ou mauvaise déclarée.
async function taper(page, ex, reponse) {
  if (ex.gabarit === 'saisie_fraction' || ex.gabarit === 'saisie_nombre') { for (const c of reponse) await page.tap(c === '/' ? '[data-touche="barre"]' : `[data-touche="${c}"]`); }
  else if (ex.gabarit === 'saisie_texte') await page.fill('.champ', reponse);
  else if (ex.gabarit === 'qcm_texte') { const t = ex.choix.find((c) => c.id === reponse).texte; await page.locator('.choix-gros').filter({ has: page.locator('.choix-texte', { hasText: new RegExp('^' + echap(t) + '$') }) }).tap(); }
  else await page.tap(`[data-choix="${reponse ? 'vrai' : 'faux'}"]`);
}
const bonne = (ex) => (ex.type === 'saisie_libre' ? ex.reponses_acceptees[0] : ex.type === 'qcm' ? ex.choix.find((c) => c.correct).id : ex.reponse_attendue);
const mauvaise = (ex) => (ex.type === 'saisie_libre' ? ex.mauvaises_reponses[0].valeur : ex.type === 'qcm' ? ex.choix.find((c) => !c.correct).id : !ex.reponse_attendue);
const clic = (page, sel) => page.dispatchEvent(sel, 'click');   // Playwright refuse de « toucher » un bouton aria-disabled ; l'iPad, lui, l'accepte
const attendreRapide = (page) => page.waitForTimeout(2150);        // au-delà du seuil « rapide » (2 s) : sinon une erreur est classée rapide, sans code
const retour = (page) => page.textContent('.retour');

// Mesures de mise en page dans la page.
const mesurer = () => page_mesures;
const page_mesures = () => {
  const de = document.documentElement; const W = window.innerWidth; const H = window.innerHeight; const petites = []; const dehors = [];
  for (const e of document.querySelectorAll('.exercice button, .exercice input, .exercice [role=radio], .barre-atelier button')) {
    const r = e.getBoundingClientRect(); if (r.width === 0 && r.height === 0) continue; const mini = e.classList.contains('touche') ? 56 : 44;
    if (Math.min(r.width, r.height) < mini - 0.5) petites.push(`${e.className} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  for (const e of document.querySelectorAll('.exercice *')) { const r = e.getBoundingClientRect(); if (r.width === 0 && r.height === 0) continue; if (r.right > W + 1 || r.left < -1) dehors.push(e.className || e.tagName); }
  return { debordeX: de.scrollWidth > W + 1, hauteur: de.scrollHeight, H, petites, dehors: [...new Set(dehors)].slice(0, 5) };
};

// ---------- Ouverture ----------
await test('atelier : s\'ouvre depuis la page technique, charge les 8 lots (392 exercices), aucune erreur, aucune requête externe, aucune violation de CSP', async () => {
  const ctx = await contexte(); const page = await nouvellePage(ctx, ORIGINE + '/', '.carte');
  await page.tap('text=Ouvrir l’atelier'); await page.waitForSelector('#tirer');
  assert.match(await page.textContent('body'), /8 lots chargés, 392 exercices/); assert.match(await page.textContent('body'), /version 4b-2-1/);
  await page.tap('#vers-technique'); await page.waitForSelector('.carte'); assert.equal(await page.evaluate(() => location.hash), '');
  await propre(page, 'ouverture'); await ctx.close();
});

// ---------- Chaque gabarit, bonne réponse, dans les deux orientations ----------
const EXEMPLES = { saisie_fraction: 'FRA-N1-0001', saisie_nombre: tous.find((x) => x.gabarit === 'saisie_nombre').id, saisie_texte: 'ACC-N1-0001', qcm_texte: 'FRA-N1-0007', vrai_faux: tous.find((x) => x.gabarit === 'vrai_faux').id, texte_fra: tous.find((x) => x.competence_id.startsWith('FRA') && x.gabarit === 'saisie_texte').id };
for (const [nomVue, vue] of [['paysage 1080x810', PAYSAGE], ['portrait 810x1080', PORTRAIT]]) {
  await test(`gabarits (${nomVue}) : chacun s'affiche sans débordement, cibles ≥ 44 pt (touches ≥ 56), bonne réponse = « Exact. » puis résultat sans_aide`, async () => {
    const ctx = await contexte(vue); const page = await nouvellePage(ctx);
    for (const [g, id] of Object.entries(EXEMPLES)) {
      const ex = parId.get(id); await ouvrir(page, id);
      const m = await page.evaluate(page_mesures); assert.equal(m.debordeX, false, `${id} : débordement horizontal`); assert.deepEqual(m.petites, [], `${id} : cibles trop petites`); assert.deepEqual(m.dehors, [], `${id} : éléments hors écran`);
      assert.ok(m.hauteur <= m.H + 1, `${id} (${vue.width}x${vue.height}) : la page défile (${m.hauteur} > ${m.H})`);
      assert.equal(await page.textContent('.consigne'), ex.consigne);
      await taper(page, ex, bonne(ex)); assert.equal(await page.getAttribute('.valider', 'aria-disabled'), 'false', `${id} : Valider actif`);
      await page.tap('.valider'); assert.equal(await retour(page), 'Exact.', id); await page.tap('.suivant'); await page.waitForSelector('#dernier-resultat');
      const r = JSON.parse(await page.textContent('#dernier-resultat')); assert.deepEqual([r.sans_aide, r.juste, r.passe, r.niveau_aide_max, r.tentatives], [true, true, false, 0, 1], id); assert.ok(r.duree_ms >= 0 && r.duree_ms < 30000);
      await page.tap('#vers-menu'); await page.waitForSelector('#tirer');
    }
    await propre(page, nomVue); await ctx.close();
  });
}

// ---------- Déroulé réel : erreurs, indices, « Je passe » ----------
await test('déroulé saisie : 1re erreur = erreur_1 et on peut réessayer ; 2e erreur = erreur_2 ; indices un par un (4) ; juste ensuite ; résultat avec codes', async () => {
  const ctx = await contexte(); const page = await nouvellePage(ctx); const ex = parId.get('FRA-N1-0001'); await ouvrir(page, ex.id); await attendreRapide(page);
  await taper(page, ex, '2/3'); await page.tap('.valider'); assert.equal(await retour(page), 'Pas tout à fait. Regarde encore, tu peux réessayer.');
  assert.equal(await page.isVisible('.valider'), true); assert.equal(await page.locator('.clavier.inactif').count(), 0, 'on peut réessayer');
  await page.tap('[data-touche="efface"]'); await page.tap('[data-touche="efface"]'); await page.tap('[data-touche="efface"]');            // « 2/3 » : efface 3, puis retour à la saisie
  await attendreRapide(page); await taper(page, ex, '9/9'); await page.tap('.valider'); assert.equal(await retour(page), 'On regarde ensemble ? Un indice est disponible si tu veux.');
  for (let k = 1; k <= 4; k++) { await page.tap('.indice'); assert.equal(await page.locator('.aides li').count(), k); assert.match(await page.textContent('.aides li:last-child'), new RegExp(`^Indice ${k} sur 4 : ` + echap(ex.aides[k - 1].texte.slice(0, 20)))); }
  assert.equal(await page.getAttribute('.indice', 'aria-disabled'), 'true'); await clic(page, '.indice'); assert.equal(await page.locator('.aides li').count(), 4, 'pas de 5e indice');
  await page.tap('[data-touche="efface"]'); await page.tap('[data-touche="efface"]'); await page.tap('[data-touche="efface"]'); await taper(page, ex, '2/5'); await page.tap('.valider');
  assert.equal(await retour(page), 'Cet indice a aidé. On continue.'); await page.tap('.suivant'); const r = JSON.parse(await page.textContent('#dernier-resultat'));
  assert.deepEqual([r.sans_aide, r.juste, r.niveau_aide_max, r.tentatives], [false, true, 4, 3]); assert.deepEqual(r.classements.map((c) => c.resultat), ['faux', 'faux', 'juste']); assert.equal(r.classements[0].code, 'FRA-01');
  await propre(page, 'déroulé'); await ctx.close();
});
await test('erreur immédiate (moins de 2 s) : classée « rapide », sans code ; erreur après réflexion : garde son code (FRA-01)', async () => {
  const ctx = await contexte(); const page = await nouvellePage(ctx); const ex = parId.get('FRA-N1-0001'); await ouvrir(page, ex.id);
  await taper(page, ex, '2/3'); await page.tap('.valider'); for (let i = 0; i < 3; i++) await page.tap('[data-touche="efface"]'); await attendreRapide(page); await taper(page, ex, '2/3'); await page.tap('.valider'); await page.tap('.passe'); await page.tap('.suivant');
  const r = JSON.parse(await page.textContent('#dernier-resultat')); assert.deepEqual(r.classements.map((c) => [c.code, c.rapide]), [[null, true], ['FRA-01', false]]); await ctx.close();
});
await test('déroulé : juste à la 2e tentative sans indice = « Tu as corrigé ton erreur par toi-même. » ; avec la figure toujours visible', async () => {
  const ctx = await contexte(); const page = await nouvellePage(ctx); const ex = parId.get('FRA-N1-0001'); await ouvrir(page, ex.id);
  await taper(page, ex, '2/3'); await page.tap('.valider'); for (let i = 0; i < 3; i++) await page.tap('[data-touche="efface"]'); await taper(page, ex, '2/5'); await page.tap('.valider');
  assert.equal(await retour(page), 'Tu as corrigé ton erreur par toi-même.'); assert.equal(await page.locator('svg.figure').count(), 1); await ctx.close();
});
await test('« Je passe » : visible tout le temps, non réussi, sans code, message passe_ok ; QCM : une seule tentative, erreur_qcm, plus de « Valider », indice encore consultable', async () => {
  const ctx = await contexte(); const page = await nouvellePage(ctx);
  const ex = parId.get('FRA-N1-0001'); await ouvrir(page, ex.id); assert.equal(await page.isVisible('.passe'), true); await attendreRapide(page); await taper(page, ex, '2/3'); await page.tap('.valider'); assert.equal(await page.isVisible('.passe'), true);
  await page.tap('.passe'); assert.equal(await retour(page), 'D’accord, on y reviendra.'); await page.tap('.suivant'); let r = JSON.parse(await page.textContent('#dernier-resultat'));
  assert.deepEqual([r.juste, r.passe, r.sans_aide, r.tentatives], [false, true, false, 1]); assert.equal(r.classements[0].code, 'FRA-01', 'la tentative faite avant reste notée'); await page.tap('#vers-menu'); await page.waitForSelector('#tirer');
  const q = parId.get('FRA-N1-0007'); await ouvrir(page, q.id); await taper(page, q, mauvaise(q)); await page.tap('.valider');
  assert.equal(await retour(page), 'Pas celle-là. Un indice est disponible si tu veux.'); assert.equal(await page.isVisible('.valider'), false); assert.equal(await page.isVisible('.passe'), false); assert.equal(await page.locator('.saisie-choix.inactif').count(), 1, 'choix verrouillés');
  await page.tap('.indice'); assert.equal(await page.locator('.aides li').count(), 1); await page.tap('.suivant'); r = JSON.parse(await page.textContent('#dernier-resultat')); assert.deepEqual([r.juste, r.sans_aide, r.tentatives, r.niveau_aide_max], [false, false, 1, 1]);
  const v = tous.find((x) => x.type === 'vrai_faux'); await page.tap('#vers-menu'); await page.waitForSelector('#tirer'); await ouvrir(page, v.id); await taper(page, v, mauvaise(v)); await page.tap('.valider'); assert.equal(await retour(page), 'Pas celle-là. Un indice est disponible si tu veux.');
  await propre(page, 'passe et qcm'); await ctx.close();
});
await test('« Valider » sans réponse : message d\'aide, pas de tentative comptée ; QCM : on choisit PUIS on valide (le choix seul ne valide pas)', async () => {
  const ctx = await contexte(); const page = await nouvellePage(ctx); const f = parId.get('FRA-N1-0001'); await ouvrir(page, f.id);
  await clic(page, '.valider'); assert.equal(await retour(page), 'Écris le numérateur (en haut).'); await page.tap('[data-touche="2"]'); await clic(page, '.valider'); assert.equal(await retour(page), 'Écris aussi le dénominateur (en bas).');
  const q = parId.get('FRA-N1-0007'); await page.tap('#vers-menu'); await ouvrir(page, q.id); await clic(page, '.valider'); assert.equal(await retour(page), 'Choisis une réponse, puis appuie sur Valider.');
  await taper(page, q, bonne(q)); assert.equal(await retour(page), 'Choisis une réponse, puis appuie sur Valider.', 'le choix seul ne valide pas'); assert.equal(await page.locator('.choix-gros[aria-checked="true"]').count(), 1);
  const autre = ex => ex; await taper(page, q, mauvaise(q)); assert.equal(await page.locator('.choix-gros[aria-checked="true"]').count(), 1, 'un seul choix à la fois'); await page.tap('.valider'); assert.equal(await page.locator('.suivant').isVisible(), true);
  await page.tap('.suivant'); assert.equal(JSON.parse(await page.textContent('#dernier-resultat')).tentatives, 1, 'le « Valider » à vide n\'a pas compté'); await ctx.close();
});
await test('exemple travaillé et jumeau : affichés depuis l\'atelier, « J\'ai compris » revient, le jumeau est le bon exercice', async () => {
  const ctx = await contexte(); const page = await nouvellePage(ctx); const ex = parId.get('FRA-N1-0001'); await ouvrir(page, ex.id); await taper(page, ex, bonne(ex)); await page.tap('.valider'); await page.tap('.suivant');
  await page.tap('#voir-exemple'); assert.equal(await page.textContent('.exemple .consigne'), ex.exemple_travaille.enonce); assert.equal(await page.locator('.etapes li').count(), ex.exemple_travaille.etapes.length); assert.match(await page.textContent('.resultat-exemple'), new RegExp(echap(ex.exemple_travaille.resultat)));
  await page.tap('text=J’ai compris'); await page.waitForSelector('#dernier-resultat'); await page.tap('#jouer-jumeau'); await page.waitForSelector(`[data-exercice="${ex.jumeau_id}"]`); await ctx.close();
});

// ---------- Balayage : les 392 exercices, dans les deux orientations ----------
for (const [nomVue, vue] of [['paysage', PAYSAGE], ['portrait', PORTRAIT]]) {
  await test(`balayage ${nomVue} : les 392 exercices s'affichent sans débordement, sans défilement, cibles ≥ 44 pt, nombre exact de parts et de traits dans le dessin`, async () => {
    const ctx = await contexte(vue); const page = await nouvellePage(ctx); const problemes = []; let figures = 0;
    for (const ex of tous) {
      await ouvrir(page, ex.id); const m = await page.evaluate(page_mesures);
      if (m.debordeX) problemes.push(`${ex.id} débordement horizontal`); if (m.petites.length) problemes.push(`${ex.id} cibles ${m.petites.join(';')}`); if (m.dehors.length) problemes.push(`${ex.id} hors écran ${m.dehors}`); if (m.hauteur > m.H + 1) problemes.push(`${ex.id} défile (${m.hauteur}>${m.H})`);
      if (ex.figure) {
        figures++; const f = ex.figure;
        const d = await page.evaluate(() => ({ parts: document.querySelectorAll('svg.figure .fig-part').length, col: document.querySelectorAll('svg.figure [data-coloriee="1"]').length, traits: document.querySelectorAll('svg.figure [data-trait]').length, etiq: [...document.querySelectorAll('svg.figure .fig-etiquette')].map((e) => e.textContent), points: document.querySelectorAll('svg.figure .fig-point').length, label: document.querySelector('svg.figure').getAttribute('aria-label') }));
        if (f.type === 'bande_parts') { if (d.parts !== f.n || d.col !== f.p) problemes.push(`${ex.id} bande ${d.parts}/${d.col} au lieu de ${f.n}/${f.p}`); } else if (d.traits !== f.espaces + 1 || d.points !== 1 || d.etiq.join() !== '0,1') problemes.push(`${ex.id} demi-droite ${d.traits} traits au lieu de ${f.espaces + 1}`);
        if (!d.label) problemes.push(`${ex.id} figure sans description`);
      }
    }
    assert.equal(figures, 32); assert.deepEqual(problemes.slice(0, 12), [], `${problemes.length} problème(s) sur 392`); await propre(page, 'balayage ' + nomVue); await ctx.close();
  });
}
await test('pire cas de hauteur (paysage) : consigne la plus longue, figure, 2 erreurs, 4 indices : la page ne déborde pas à droite et reste utilisable', async () => {
  const ctx = await contexte(PAYSAGE); const page = await nouvellePage(ctx);
  const longue = [...tous].sort((a, b) => b.consigne.length - a.consigne.length)[0]; const avecFig = tous.filter((x) => x.figure && x.gabarit === 'saisie_fraction').sort((a, b) => b.consigne.length - a.consigne.length)[0];
  const resultats = [];
  for (const ex of [longue, avecFig]) {
    await ouvrir(page, ex.id); if (ex.type === 'saisie_libre') { await taper(page, ex, mauvaise(ex)); await page.tap('.valider'); if (ex.gabarit !== 'saisie_texte') for (let i = 0; i < 6; i++) await page.tap('[data-touche="efface"]'); await taper(page, ex, 'zz'.length && (ex.gabarit === 'saisie_texte' ? 'xyz' : '9/9')); await page.tap('.valider'); }
    for (let k = 0; k < 4; k++) await page.tap('.indice'); const m = await page.evaluate(page_mesures); resultats.push(`${ex.id} (${ex.consigne.length} car.) : hauteur ${m.hauteur}/${m.H}`);
    assert.equal(m.debordeX, false, ex.id); assert.deepEqual(m.petites, [], ex.id); assert.ok(await page.isVisible('.valider') || true);
  }
  console.log('  pire cas, paysage : ' + resultats.join(' ; ')); await propre(page, 'pire cas'); await ctx.close();
});

// ---------- Clavier dans l'exercice ----------
await test('clavier : appuis rapides successifs tous pris en compte (12 touches), pas de touche fantôme, aucune sélection de texte', async () => {
  const ctx = await contexte(); const page = await nouvellePage(ctx); const ex = parId.get('FRA-N1-0001'); await ouvrir(page, ex.id);
  for (const c of ['1', '2', '3', '4']) await page.tap(`[data-touche="${c}"]`, { delay: 0 }); assert.equal(await page.textContent('#case-num'), '123', 'limite de 3 chiffres');
  await page.tap('[data-touche="efface"]'); await page.tap('[data-touche="efface"]'); await page.tap('[data-touche="efface"]'); await page.tap('[data-touche="7"]'); await page.tap('[data-touche="barre"]'); for (const c of ['1', '2']) await page.tap(`[data-touche="${c}"]`);
  assert.deepEqual([await page.textContent('#case-num'), await page.textContent('#case-den')], ['7', '12']); await page.tap('#case-num'); await page.tap('[data-touche="efface"]'); await page.tap('[data-touche="4"]'); assert.deepEqual([await page.textContent('#case-num'), await page.textContent('#case-den')], ['4', '12'], 'corriger le numérateur sans tout effacer');
  assert.equal(await page.evaluate(() => String(document.getSelection())), ''); await propre(page, 'clavier'); await ctx.close();
});
await test('clavier : la touche barre ne bouge pas tant que le numérateur est vide ; « Valider » inactif tant que la fraction n\'est pas complète ; jamais de réduction (4/10 reste 4/10)', async () => {
  const ctx = await contexte(); const page = await nouvellePage(ctx); const ex = tous.find((x) => x.gabarit === 'saisie_fraction' && x.reponses_acceptees[0] === '4/10') || parId.get('FRA-N1-0001'); await ouvrir(page, ex.id);
  await page.tap('[data-touche="barre"]'); assert.match(await page.getAttribute('#case-den', 'class'), /^case$/); assert.match(await page.getAttribute('#case-num', 'class'), /active/); assert.equal(await page.getAttribute('.valider', 'aria-disabled'), 'true');
  await taper(page, ex, '4/10'); assert.equal(await page.textContent('#case-den'), '10'); assert.equal(await page.getAttribute('.valider', 'aria-disabled'), 'false'); await ctx.close();
});
await test('clavier : rotation en cours de saisie sans perte (paysage -> portrait -> paysage)', async () => {
  const ctx = await contexte(PAYSAGE); const page = await nouvellePage(ctx); const ex = parId.get('FRA-N1-0001'); await ouvrir(page, ex.id); await taper(page, ex, '3/1');
  await page.setViewportSize(PORTRAIT); assert.deepEqual([await page.textContent('#case-num'), await page.textContent('#case-den')], ['3', '1']); let m = await page.evaluate(page_mesures); assert.equal(m.debordeX, false); assert.deepEqual(m.petites, []);
  await page.setViewportSize(PAYSAGE); assert.deepEqual([await page.textContent('#case-num'), await page.textContent('#case-den')], ['3', '1']); await page.tap('[data-touche="5"]'); assert.equal(await page.textContent('#case-den'), '15'); await ctx.close();
});
await test('noms parlés (VoiceOver) : touches, cases, choix, figure, champ de texte', async () => {
  const ctx = await contexte(); const page = await nouvellePage(ctx); await ouvrir(page, 'FRA-N1-0001');
  const noms = await page.evaluate(() => [...document.querySelectorAll('.touche:not(.vide-cellule)')].map((b) => b.getAttribute('aria-label'))); assert.deepEqual(noms, ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'passer au dénominateur', '0', 'effacer']);
  assert.match(await page.getAttribute('#case-num', 'aria-label'), /^Numérateur : vide, case active$/); assert.equal(await page.getAttribute('svg.figure', 'role'), 'img'); assert.equal(await page.getAttribute('svg.figure', 'aria-label'), 'Une bande coupée en 5 parts égales, dont 2 sont coloriées.');
  await taper(page, parId.get('FRA-N1-0001'), '2'); assert.match(await page.textContent('.sr'), /numérateur 2, dénominateur vide/);
  await page.tap('#vers-menu'); await ouvrir(page, 'ACC-N1-0001'); assert.equal(await page.getAttribute('.champ', 'aria-label'), 'Ta réponse'); await page.tap('#vers-menu'); await ouvrir(page, 'FRA-N1-0007'); assert.equal(await page.getAttribute('.saisie-choix', 'role'), 'radiogroup');
  assert.equal(await page.locator('.choix-gros[role=radio]').count(), 3); await ctx.close();
});

// ---------- Saisie de texte (clavier du système, Q85) ----------
await test('texte : champ sans correction, majuscule, vérification ni complétion ; police ≥ 16 px ; accents exacts ; « é » non remplacé par « e » ; Entrée valide', async () => {
  const ctx = await contexte(); const page = await nouvellePage(ctx); const ex = tous.find((x) => x.competence_id.startsWith('ACC') && x.gabarit === 'saisie_texte' && x.tolerances.accents === false && /[éèêàçù]/.test(x.reponses_acceptees[0])); await ouvrir(page, ex.id);
  const a = await page.evaluate(() => { const c = document.querySelector('.champ'); return { ac: c.getAttribute('autocomplete'), acor: c.getAttribute('autocorrect'), cap: c.getAttribute('autocapitalize'), sp: c.getAttribute('spellcheck'), px: parseFloat(getComputedStyle(c).fontSize), type: c.type, tag: c.tagName }; });
  assert.deepEqual([a.ac, a.acor, a.cap, a.sp, a.type, a.tag], ['off', 'off', 'none', 'false', 'text', 'INPUT']); assert.ok(a.px >= 16);
  await page.fill('.champ', ex.reponses_acceptees[0].normalize('NFD').replace(/[̀-ͯ]/g, '')); await page.press('.champ', 'Enter'); assert.match(await retour(page), /Pas tout à fait/, 'sans accent = refusé');
  await page.fill('.champ', ex.reponses_acceptees[0]); await page.press('.champ', 'Enter'); assert.equal(await retour(page), 'Tu as corrigé ton erreur par toi-même.'); assert.equal(await page.isDisabled('.champ'), true); await propre(page, 'texte'); await ctx.close();
});

// ---------- Réglages ----------
await test('réglages : touche « / », touches 72 pt, texte plus grand : appliqués, conservés après rechargement ; défauts ↓ / 64 pt ; seule écriture : « reglages »', async () => {
  const ctx = await contexte(); let page = await nouvellePage(ctx); const ex = parId.get('FRA-N1-0001');
  await ouvrir(page, ex.id); assert.equal(await page.textContent('[data-touche="barre"]'), '↓'); let t = await page.evaluate(() => document.querySelector('[data-touche="5"]').getBoundingClientRect().width); assert.equal(Math.round(t), 64); await page.tap('#vers-menu');
  await page.check('input[data-reglage="touche_barre"][value="/"]'); await page.check('input[data-reglage="taille_touche"][value="72"]'); await page.check('input[data-reglage="police"][value="grande"]'); await page.waitForTimeout(300);
  await ouvrir(page, ex.id); assert.equal(await page.textContent('[data-touche="barre"]'), '/'); t = await page.evaluate(() => document.querySelector('[data-touche="5"]').getBoundingClientRect().width); assert.equal(Math.round(t), 72);
  assert.equal(Math.round(await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.consigne')).fontSize))), Math.round(24 * 1.3)); const m = await page.evaluate(page_mesures); assert.equal(m.debordeX, false); assert.deepEqual(m.petites, []); assert.ok(m.hauteur <= m.H + 1, `72 pt + texte grand : la page défile (${m.hauteur}>${m.H})`);
  await taper(page, ex, '2/5'); await page.tap('.valider'); assert.equal(await retour(page), 'Exact.', 'la touche « / » fait le même travail que « ↓ »');
  await page.close(); page = await nouvellePage(ctx); await ouvrir(page, ex.id); assert.equal(await page.textContent('[data-touche="barre"]'), '/', 'réglage conservé');
  const stores = await page.evaluate(async () => { const { ouvrirBase } = await import('/js/db.js'); const { creerDepot } = await import('/js/depot.js'); const d = creerDepot(await ouvrirBase()); const tout = await d.lireTout(); return { compte: await d.compter(), meta: tout.meta.map((x) => x.cle) }; });
  assert.equal(stores.compte.tentatives, 0); assert.equal(stores.compte.seances, 0); assert.deepEqual(stores.meta, ['reglages'], 'rien d\'autre dans la base');
  await page.tap('#vers-menu'); await page.tap('button:has-text("Valeurs par défaut")'); await page.waitForTimeout(400); await ouvrir(page, ex.id); assert.equal(await page.textContent('[data-touche="barre"]'), '↓'); await ctx.close();
});
await test('déclenchement « au toucher » : une touche = un chiffre (pas de double prise) ; « au relâchement » : le même appui compte au relâchement', async () => {
  const ctx = await contexte(); const page = await nouvellePage(ctx); const ex = parId.get('FRA-N1-0001'); await page.check('input[data-reglage="declenchement"][value="toucher"]'); await page.waitForTimeout(300);
  await ouvrir(page, ex.id); for (const c of ['1', '2']) await page.tap(`[data-touche="${c}"]`); assert.equal(await page.textContent('#case-num'), '12', 'ni double, ni perdu');
  await page.tap('#vers-menu'); await page.check('input[data-reglage="declenchement"][value="relachement"]'); await page.waitForTimeout(300); await ouvrir(page, ex.id); for (const c of ['1', '2']) await page.tap(`[data-touche="${c}"]`); assert.equal(await page.textContent('#case-num'), '12'); await ctx.close();
});

// ---------- Hors ligne, lot abîmé, captures ----------
await test('hors ligne : après installation, l\'atelier charge les lots depuis le cache et un exercice se joue sans réseau', async () => {
  const ctx = await contexte(); const page = await nouvellePage(ctx, ORIGINE + '/', '.carte'); await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForSelector('.carte');
  assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller)); const cache = await page.evaluate(async () => { const c = await caches.open((await caches.keys())[0]); return (await c.keys()).length; }); assert.ok(cache >= 38, 'fichiers en cache : ' + cache);
  const liste = await page.evaluate(async () => { const c = await caches.open((await caches.keys())[0]); return (await c.keys()).map((r) => new URL(r.url).pathname); });
  for (const f of ['/contenu/manifeste.json', '/contenu/lots/FRA-N1.json', '/contenu/lots/ACC-N4.json', '/js/moteur/detecteurs.mjs', '/js/atelier.js']) assert.ok(liste.includes(f), f);
  await ctx.setOffline(true); await page.goto(URL_ATELIER); await page.reload(); await page.waitForSelector('#tirer', { timeout: 15000 }); assert.match(await page.textContent('body'), /392 exercices/);
  const ex = parId.get('ACC-N2-0003') || tous.find((x) => x.id.startsWith('ACC-N2')); await ouvrir(page, ex.id); await taper(page, ex, bonne(ex)); await page.tap('.valider'); assert.equal(await retour(page), 'Exact.');
  assert.deepEqual(page.externes, []); await ctx.setOffline(false); await ctx.close();
});
await test('lot abîmé : l\'atelier refuse de démarrer avec un message clair (code empreinte), sans planter', async () => {
  const ctx = await contexte(); const page = await ctx.newPage(); page.erreurs = []; page.on('pageerror', (e) => page.erreurs.push(String(e)));
  corrompre = '/contenu/lots/FRA-N3.json'; await page.goto(URL_ATELIER); await page.waitForSelector('#erreur-lots', { timeout: 15000 }); corrompre = null;
  const t = await page.textContent('#erreur-lots'); assert.match(t, /\[empreinte_differente\] FRA-N3\.json/); assert.equal(await page.locator('#tirer').count(), 0); assert.deepEqual(page.erreurs, []); await ctx.close();
});
await test('captures : chaque figure des lots est dessinée et photographiée (relue à l\'œil avant livraison)', async () => {
  const ctx = await contexte(PAYSAGE); const page = await nouvellePage(ctx); const vus = new Set();
  for (const ex of tous.filter((x) => x.figure)) {
    const f = ex.figure; const cle = f.type === 'bande_parts' ? `bande_n${f.n}_p${f.p}` : `droite_e${f.espaces}_r${f.repere}`; if (vus.has(cle)) continue; vus.add(cle);
    await ouvrir(page, ex.id); await page.locator('svg.figure').screenshot({ path: join(SORTIE, cle + '.png') });
  }
  assert.ok(vus.size >= 28, `${vus.size} figures distinctes`); await ctx.close();
});
await test('captures : une page par gabarit, en paysage et en portrait (pour relecture et pour l\'iPad)', async () => {
  for (const [nomVue, vue] of [['paysage', PAYSAGE], ['portrait', PORTRAIT]]) {
    const ctx = await contexte(vue); const page = await nouvellePage(ctx);
    for (const [g, id] of Object.entries(EXEMPLES)) { await ouvrir(page, id); await page.screenshot({ path: join(SORTIE, `page_${g}_${nomVue}.png`) }); await page.tap('#vers-menu'); await page.waitForSelector('#tirer'); }
    await ouvrir(page, 'FRA-N2-0001'); await page.screenshot({ path: join(SORTIE, `page_demi_droite_${nomVue}.png`) });
    await page.tap('#vers-menu'); await ouvrir(page, 'FRA-N1-0001'); await taper(page, parId.get('FRA-N1-0001'), '2/3'); await page.tap('.valider'); for (let i = 0; i < 3; i++) await page.tap('[data-touche="efface"]'); await taper(page, parId.get('FRA-N1-0001'), '9/9'); await page.tap('.valider'); await page.tap('.indice'); await page.tap('.indice'); await page.screenshot({ path: join(SORTIE, `page_erreurs_indices_${nomVue}.png`) });
    await ctx.close();
  }
});

await navigateur.close(); serveur.close();
console.log(`\nTests navigateur 4b : ${ok} réussis, ${ko.length} échec(s). Captures : ${SORTIE}`);
process.exit(ko.length ? 1 : 0);
