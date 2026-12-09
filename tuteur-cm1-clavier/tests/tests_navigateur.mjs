// tests_navigateur.mjs : le prototype dans un vrai Chrome (Playwright), en paysage 1080 x 810 et en portrait 810 x 1080, avec écran tactile.
import http from 'node:http';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (_) { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); }
const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const CAPTURES = process.env.CAPTURES || '';
if (CAPTURES) mkdirSync(CAPTURES, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const requetes = [];
const serveur = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; requetes.push(p);
  const f = join(RACINE, p);
  if (!f.startsWith(RACINE) || !existsSync(f) || p.startsWith('/tests')) { res.writeHead(404); return res.end('introuvable'); }
  res.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(readFileSync(f));
});
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
const URL_APP = `http://127.0.0.1:${serveur.address().port}/`;
const navigateur = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
let ok = 0; const ko = [];
const test = async (nom, fn) => { try { await fn(); ok++; } catch (e) { ko.push(nom); console.error(`ÉCHEC : ${nom}\n  ${String(e.message).split('\n').slice(0, 6).join('\n  ')}`); } };
const REPONSES = [['les enfants (être)', 'étaient'], ['elles (lancer)', 'lançaient'], ['vous (être)', 'étiez'], ['elles (écouter)', 'écoutaient'], ['nous (écouter)', 'écouterons']];
const TAILLES = { paysage: { width: 1080, height: 810 }, portrait: { width: 810, height: 1080 } };

async function ouvrir(taille = 'paysage') {
  const ctx = await navigateur.newContext({ viewport: TAILLES[taille], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage(); page.erreurs = []; page.csp = [];
  await page.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  page.on('pageerror', (e) => page.erreurs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') page.erreurs.push(m.text()); });
  await page.goto(URL_APP); await page.waitForSelector('#commencer'); page.ctx = ctx; return page;
}
async function appui(page, sel) { const b = await page.locator(sel).boundingBox(); assert.ok(b, `introuvable : ${sel}`); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); }
async function saisir(page, valeur) {
  const [a, b] = valeur.split('/');
  for (const d of a) await appui(page, '#k' + d);
  if (b !== undefined) { await appui(page, '#kbarre'); for (const d of b) await appui(page, '#k' + d); }
}
async function choisir(page, nom, valeur) { await page.locator(`input[name="${nom}"][value="${valeur}"]`).check(); }
async function verifierPropre(page) { assert.deepEqual(page.erreurs, []); assert.deepEqual(await page.evaluate(() => window.__csp), [], 'aucune violation de CSP'); }

for (const [orientation] of Object.entries(TAILLES)) {
  await test(`${orientation} : accueil, puis les 10 fractions saisies au doigt jusqu'au résumé (relâchement)`, async () => {
    const page = await ouvrir(orientation);
    if (CAPTURES) await page.screenshot({ path: join(CAPTURES, `accueil_${orientation}.png`) });
    await page.locator('#commencer').tap();
    await page.waitForSelector('#clavier');
    if (CAPTURES) await page.screenshot({ path: join(CAPTURES, `epreuve_${orientation}.png`) });
    for (let i = 0; i < 10; i++) { const c = await page.locator('#cible').getAttribute('data-cible'); await saisir(page, c); await appui(page, '#valider'); }
    await page.waitForSelector('#resume');
    const t = await page.locator('#resume').innerText();
    assert.match(t, /Cibles réussies : 10 sur 10/); assert.match(t, /tentatives : 10 /); assert.match(t, new RegExp(`${orientation}`)); assert.match(t, /touches 64 pt/);
    if (CAPTURES) await page.screenshot({ path: join(CAPTURES, `resume_${orientation}.png`) });
    await verifierPropre(page); await page.ctx.close();
  });
  await test(`${orientation} : touches d'au moins 56 pt, clavier et « Valider » entièrement visibles, aucun défilement, aucun débordement`, async () => {
    for (const taille of [56, 64, 72]) {
      const page = await ouvrir(orientation); await choisir(page, 'Taille', taille); await page.locator('#commencer').tap(); await page.waitForSelector('#clavier');
      const m = await page.evaluate(() => {
        const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, b: b.bottom, r: b.right }; };
        const touches = [...document.querySelectorAll('.touche:not(.vide-cellule)')].map((e) => { const b = e.getBoundingClientRect(); return [b.width, b.height]; });
        const cases = ['#case-num', '#case-den', '#valider'].map(r);
        return { touches, cases, valider: r('#valider'), clavier: r('#clavier'), sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight };
      });
      assert.equal(m.touches.length, 12); for (const [w, h] of m.touches) { assert.ok(w >= taille - 0.5 && h >= taille - 0.5, `touche ${w}x${h} < ${taille}`); }
      for (const c of m.cases) assert.ok(c.w >= 44 && c.h >= 44, 'cibles >= 44 pt');
      assert.ok(m.valider.b <= m.ih + 0.5 && m.valider.r <= m.iw + 0.5, `Valider hors écran (bas ${m.valider.b} / ${m.ih})`);
      assert.ok(m.sw <= m.iw + 0.5, `débordement horizontal ${m.sw} > ${m.iw}`); assert.ok(m.sh <= m.ih + 0.5, `défilement vertical ${m.sh} > ${m.ih} (touches ${taille})`);
      await page.ctx.close();
    }
  });
  await test(`${orientation} : déclenchement au toucher : les 10 nombres, résumé avec le réglage`, async () => {
    const page = await ouvrir(orientation); await choisir(page, 'Épreuve', 'nombre'); await choisir(page, 'Déclenchement', 'toucher'); await choisir(page, 'Taille', 72);
    await page.locator('#commencer').tap(); await page.waitForSelector('#clavier');
    for (let i = 0; i < 10; i++) { const c = await page.locator('#cible').getAttribute('data-cible'); await saisir(page, c); await appui(page, '#valider'); }
    await page.waitForSelector('#resume'); const t = await page.locator('#resume').innerText();
    assert.match(t, /nombres/); assert.match(t, /Cibles réussies : 10 sur 10/); assert.match(t, /déclenchement « toucher », touches 72 pt/); assert.match(t, /tentatives : 10 /);
    await verifierPropre(page); await page.ctx.close();
  });
}

await test('une touche = un chiffre : pas de double prise en compte, dans les deux déclenchements', async () => {
  for (const decl of ['relâchement', 'toucher']) {
    const page = await ouvrir(); await choisir(page, 'Déclenchement', decl); await page.locator('#commencer').tap(); await page.waitForSelector('#clavier');
    await appui(page, '#k7'); assert.equal((await page.locator('#case-num').innerText()).trim(), '7', decl);
    await appui(page, '#k7'); assert.equal((await page.locator('#case-num').innerText()).trim(), '77', decl); await page.ctx.close();
  }
});
await test('appuis très rapides : chaque appui compte, la limite de 3 chiffres est respectée et comptée', async () => {
  const page = await ouvrir(); await page.locator('#commencer').tap(); await page.waitForSelector('#clavier');
  const b = {}; for (const d of ['1', '2', '3', '4']) b[d] = await page.locator('#k' + d).boundingBox();
  for (const d of ['1', '2', '3', '4']) await page.touchscreen.tap(b[d].x + 10, b[d].y + 10);        // sans pause
  assert.equal((await page.locator('#case-num').innerText()).trim(), '123'); await page.ctx.close();
});
await test('« Valider » trop tôt : message, aucune validation, comptage dans le résumé ; mauvaise réponse : nouvel essai', async () => {
  const page = await ouvrir(); await page.locator('#commencer').tap(); await page.waitForSelector('#clavier');
  const c0 = await page.locator('#cible').getAttribute('data-cible');
  await appui(page, '#valider'); assert.match(await page.locator('#message').innerText(), /numérateur/); assert.equal(await page.locator('#progression').innerText(), 'Cible 1 sur 10');
  await appui(page, '#k1'); await appui(page, '#valider'); assert.match(await page.locator('#message').innerText(), /dénominateur/);
  await appui(page, '#kefface'); await saisir(page, c0.split('/')[0] === '9' ? '8/9' : '9/8');                                          // une fraction fausse
  await appui(page, '#valider'); assert.match(await page.locator('#message').innerText(), /Pas tout à fait/); assert.equal(await page.locator('#progression').innerText(), 'Cible 1 sur 10');
  assert.equal((await page.locator('#message').getAttribute('aria-live')), 'polite');
  for (let i = 0; i < 10; i++) {
    const c = await page.locator('#cible').getAttribute('data-cible');
    await appui(page, '#case-num'); for (let k = 0; k < 4; k++) await appui(page, '#kefface'); await appui(page, '#case-den'); for (let k = 0; k < 4; k++) await appui(page, '#kefface');
    await appui(page, '#case-num'); await saisir(page, c); await appui(page, '#valider');
  }
  await page.waitForSelector('#resume'); const t = await page.locator('#resume').innerText();
  assert.match(t, /Cibles réussies : 10 sur 10/); assert.match(t, /tentatives : 11 \(cibles avec au moins une erreur : 1\)/); assert.match(t, /« Valider » appuyé trop tôt : 2/); assert.match(t, /changements de case par appui direct/);
  await page.ctx.close();
});
await test('corrections : effacer, retour au numérateur, appui direct sur une case', async () => {
  const page = await ouvrir(); await page.locator('#commencer').tap(); await page.waitForSelector('#clavier');
  await saisir(page, '7/12'); await appui(page, '#kefface'); assert.equal((await page.locator('#case-den').innerText()).trim(), '1');
  await appui(page, '#kefface'); await appui(page, '#kefface'); assert.ok((await page.locator('#case-den').getAttribute('class')).includes('active') === false);       // retour au numérateur
  assert.ok((await page.locator('#case-num').getAttribute('class')).includes('active'));
  await appui(page, '#case-den'); await appui(page, '#k5'); assert.equal((await page.locator('#case-den').innerText()).trim(), '5'); assert.equal((await page.locator('#case-num').innerText()).trim(), '7');
  assert.match(await page.locator('#case-num').getAttribute('aria-label'), /Numérateur : 7/); assert.match(await page.locator('#case-den').getAttribute('aria-label'), /case active/);
  await page.ctx.close();
});
await test('rotation en cours de saisie : la saisie est conservée, le clavier reste entièrement visible', async () => {
  const page = await ouvrir('paysage'); await page.locator('#commencer').tap(); await page.waitForSelector('#clavier'); await saisir(page, '7/12');
  await page.setViewportSize(TAILLES.portrait); await page.waitForTimeout(150);
  assert.equal((await page.locator('#case-num').innerText()).trim(), '7'); assert.equal((await page.locator('#case-den').innerText()).trim(), '12');
  const m = await page.evaluate(() => { const b = document.querySelector('#valider').getBoundingClientRect(); return { b: b.bottom, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth }; });
  assert.ok(m.b <= m.ih + 0.5 && m.sw <= m.iw + 0.5);
  if (CAPTURES) await page.screenshot({ path: join(CAPTURES, 'rotation_portrait.png') });
  await page.setViewportSize(TAILLES.paysage); await page.waitForTimeout(150); assert.equal((await page.locator('#case-den').innerText()).trim(), '12'); await verifierPropre(page); await page.ctx.close();
});
await test('deux doigts posés en même temps : comptés comme anomalie dans le résumé', async () => {
  const page = await ouvrir(); await page.locator('#commencer').tap(); await page.waitForSelector('#clavier');
  await page.evaluate(() => { for (const id of [101, 102]) document.dispatchEvent(new PointerEvent('pointerdown', { pointerId: id, bubbles: true })); for (const id of [101, 102]) document.dispatchEvent(new PointerEvent('pointerup', { pointerId: id, bubbles: true })); });
  for (let i = 0; i < 10; i++) { const c = await page.locator('#cible').getAttribute('data-cible'); await saisir(page, c); await appui(page, '#valider'); }
  await page.waitForSelector('#resume'); assert.match(await page.locator('#resume').innerText(), /appuis à plusieurs doigts 1 /); await page.ctx.close();
});
await test('touche barre réglable : « / » à la place de « ↓ », même fonctionnement, notée dans le résumé', async () => {
  const page = await ouvrir(); assert.equal(await page.locator('input[name="Touche barre"]:checked').getAttribute('value'), '↓');
  await choisir(page, 'Touche barre', '/'); await page.locator('#commencer').tap(); await page.waitForSelector('#clavier');
  assert.equal((await page.locator('#kbarre').innerText()).trim(), '/'); assert.equal(await page.locator('#kbarre').getAttribute('aria-label'), 'passer au dénominateur');
  for (let i = 0; i < 10; i++) { const c = await page.locator('#cible').getAttribute('data-cible'); await saisir(page, c); await appui(page, '#valider'); }
  await page.waitForSelector('#resume'); assert.match(await page.locator('#resume').innerText(), /touche barre « \/ »/);
  const p2 = await ouvrir(); await p2.locator('#commencer').tap(); await p2.waitForSelector('#clavier'); assert.equal((await p2.locator('#kbarre').innerText()).trim(), '↓');
  await page.ctx.close(); await p2.ctx.close();
});
for (const orientation of Object.keys(TAILLES)) {
  await test(`${orientation} : épreuve texte : 5 verbes avec accents, champ sans aide du système, prédiction notée à chaque cible`, async () => {
    const page = await ouvrir(orientation); await choisir(page, 'Épreuve', 'texte'); await page.locator('#commencer').tap(); await page.waitForSelector('#champ');
    const attrs = await page.locator('#champ').evaluate((e) => ({ ac: e.getAttribute('autocomplete'), acr: e.getAttribute('autocorrect'), cap: e.getAttribute('autocapitalize'), sp: e.getAttribute('spellcheck'), fs: parseFloat(getComputedStyle(e).fontSize) }));
    assert.deepEqual([attrs.ac, attrs.acr, attrs.cap, attrs.sp], ['off', 'off', 'none', 'false']); assert.ok(attrs.fs >= 16, 'police >= 16 px : pas de zoom automatique de Safari');
    assert.equal(await page.locator('#clavier').count(), 0, 'pas de clavier maison dans cette épreuve');
    if (CAPTURES) await page.screenshot({ path: join(CAPTURES, `texte_${orientation}.png`) });
    const vus = [];
    for (let i = 0; i < 5; i++) {
      const consigne = await page.locator('#consigne').innerText();
      const verbe = REPONSES.find(([k]) => consigne.includes(k))[1];
      vus.push(verbe);
      if (i === 0) { await page.locator('#valider').tap(); assert.match(await page.locator('#message').innerText(), /Écris ton verbe/); await page.locator('#champ').fill('xx'); await page.locator('#champ').press('Backspace'); await page.locator('#valider').tap(); assert.match(await page.locator('#message').innerText(), /Pas tout à fait/); await page.locator('#champ').fill(''); }
      await page.locator('#champ').fill(verbe); await page.locator('#valider').tap();
      await page.waitForSelector('#prediction:not(.cache)'); assert.equal(await page.locator('#champ').isDisabled(), true);
      await page.locator('#suite').dispatchEvent('click'); assert.equal(await page.locator('#prediction').getAttribute('class').then((c) => c.includes('cache')), false, 'Suite refusée tant que rien n\'est choisi');
      await page.locator('#pred-' + ['oui', 'non', 'absente', 'oui', 'non'][i]).check(); await page.locator('#suite').tap();
    }
    await page.waitForSelector('#resume'); const t = await page.locator('#resume').innerText();
    assert.equal(new Set(vus).size, 5); assert.match(t, /texte, clavier système/); assert.match(t, /Verbes réussis : 5 sur 5/); assert.match(t, /oui 2, non 2, barre absente 1, non notée 0/); assert.match(t, /Corrections \(caractères supprimés\) : [1-9]/);
    await verifierPropre(page); await page.ctx.close();
  });
}
await test('hors tests : l\'application ne fait aucune requête externe et ne charge que ses fichiers', async () => {
  const externes = requetes.filter((p) => !['/', '/index.html', '/style.css', '/manifest.json', '/icon-180.png', '/icon-192.png', '/icon-512.png', '/favicon.ico'].includes(p) && !p.startsWith('/js/'));
  assert.deepEqual(externes, []);
});
await navigateur.close(); serveur.close();
console.log(`Tests navigateur : ${ok} réussis, ${ko.length} échec(s).`); process.exit(ko.length ? 1 : 0);
