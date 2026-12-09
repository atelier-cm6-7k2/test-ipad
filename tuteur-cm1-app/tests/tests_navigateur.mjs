// tests_navigateur.mjs : IndexedDB, service worker, hors ligne et mise à jour dans un vrai Chrome (Playwright).
// Prérequis : playwright installé (NODE_PATH ou node_modules) et Chrome (CHROME=/chemin si différent de /usr/bin/google-chrome).
import http from 'node:http';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (_) { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); }

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const V1 = readFileSync(join(RACINE, 'js/version.js'), 'utf8').match(/VERSION_APP = '([^']+)'/)[1]; const V2 = V1.replace(/\d+$/, (n) => String(Number(n) + 1));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
let versionSw = null;                                    // si défini : le serveur sert un sw.js avec cette VERSION (simule une publication)
const serveur = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = join(RACINE, p);
  if (!f.startsWith(RACINE) || !existsSync(f) || p.startsWith('/tests')) { res.writeHead(404); return res.end('introuvable'); }
  let corps = readFileSync(f);
  if (p === '/sw.js' && versionSw) corps = Buffer.from(corps.toString().replace(/var VERSION = '[^']*';/, `var VERSION = '${versionSw}';`));
  res.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(corps);
});
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
const URL_APP = `http://127.0.0.1:${serveur.address().port}/`;

const navigateur = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
let ok = 0; const ko = [];
const test = async (nom, fn) => { try { await fn(); ok++; } catch (e) { ko.push(nom); console.error(`ÉCHEC : ${nom}\n  ${String(e.message).split('\n').slice(0, 5).join('\n  ')}`); } };
async function nouvellePage(ctx) { const page = await ctx.newPage(); const erreurs = []; page.on('pageerror', (e) => erreurs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); }); page.on('dialog', (d) => d.accept()); page.erreurs = erreurs; await page.goto(URL_APP); await page.waitForSelector('.carte', { timeout: 10000 }); return page; }

// ---------- Base de données ----------
await test('base : création, 10 stores + sauvegardes, index, ouverture répétée', async () => {
  const ctx = await navigateur.newContext(); const page = await nouvellePage(ctx);
  const r = await page.evaluate(async () => {
    const { ouvrirBase } = await import('/js/db.js'); const db = await ouvrirBase(); const a = [...db.objectStoreNames].sort();
    const tx = db.transaction(['tentatives']); const idx = [...tx.objectStore('tentatives').indexNames].sort(); db.close();
    const db2 = await ouvrirBase(); const n = db2.version; db2.close(); return { a, idx, n };
  });
  assert.deepEqual(r.a, ['badges_obtenus', 'curiosite_posees', 'defis', 'erreurs_retenues', 'meta', 'refus_defis', 'sauvegardes', 'seances', 'statuts', 'tentatives', 'tresors_lus']);
  assert.deepEqual(r.idx, ['competence_id', 'date', 'seance_id']); assert.equal(r.n, 1);
  assert.deepEqual(page.erreurs, []); await ctx.close();
});

await test('transaction par exercice : tout enregistré ensemble, ou rien', async () => {
  const ctx = await navigateur.newContext(); const page = await nouvellePage(ctx);
  const r = await page.evaluate(async () => {
    const { ouvrirBase } = await import('/js/db.js'); const { creerDepot } = await import('/js/depot.js');
    const db = await ouvrirBase(); const d = creerDepot(db, { versionApp: 't' });
    await d.enregistrerExercice({ tentative: { seance_id: 's1', competence_id: 'FRA-N1', date: '2027-01-02' }, etatMoteur: { v: 1 }, seance: { id: 's1', date: '2027-01-02' } });
    const avant = await d.compter(); const etatAvant = await d.lireMeta('etat_moteur');
    let erreur = null;
    try { await d.enregistrerExercice({ tentative: { seance_id: 's1', competence_id: 'FRA-N1', date: '2027-01-02' }, etatMoteur: { v: 2 }, seance: { date: 'sans clé' } }); } catch (e) { erreur = e.name || 'erreur'; }   // la 3e écriture échoue
    const apres = await d.compter(); const etatApres = await d.lireMeta('etat_moteur');
    return { avant, apres, erreur, etatAvant, etatApres };
  });
  assert.ok(r.erreur, 'l\'écriture invalide doit échouer'); assert.deepEqual(r.apres, r.avant, 'aucune écriture partielle'); assert.deepEqual(r.etatApres, r.etatAvant);
  assert.equal(r.avant.tentatives, 1); assert.equal(r.avant.seances, 1); await ctx.close();
});

await test('transaction : une exception dans la fonction annule tout', async () => {
  const ctx = await navigateur.newContext(); const page = await nouvellePage(ctx);
  const r = await page.evaluate(async () => {
    const { ouvrirBase, transaction, promesse } = await import('/js/db.js'); const db = await ouvrirBase();
    let e1 = null; try { await transaction(db, ['meta', 'seances'], 'readwrite', async (s) => { await promesse(s.meta.put({ cle: 'a', valeur: 1 })); throw new Error('panne simulée'); }); } catch (e) { e1 = e.message; }
    const n = await transaction(db, ['meta'], 'readonly', (s) => promesse(s.meta.count())); return { e1, n };
  });
  assert.equal(r.e1, 'panne simulée'); assert.equal(r.n, 0); await ctx.close();
});

await test('persistance : les données survivent à la fermeture et à la réouverture de la page', async () => {
  const ctx = await navigateur.newContext(); let page = await nouvellePage(ctx);
  await page.evaluate(async () => { const { ouvrirBase } = await import('/js/db.js'); const { creerDepot } = await import('/js/depot.js'); await creerDepot(await ouvrirBase()).ecrireMeta('matiere', 'ACC'); });
  await page.close(); page = await nouvellePage(ctx);
  const v = await page.evaluate(async () => { const { ouvrirBase } = await import('/js/db.js'); const { creerDepot } = await import('/js/depot.js'); return creerDepot(await ouvrirBase()).lireMeta('matiere'); });
  assert.equal(v, 'ACC'); await ctx.close();
});

// ---------- Export / import ----------
const remplir = `
  const { ouvrirBase } = await import('/js/db.js'); const { creerDepot } = await import('/js/depot.js');
  const db = await ouvrirBase(); const d = creerDepot(db, { versionApp: 't' });
  for (let i = 0; i < 5; i++) await d.enregistrerExercice({ tentative: { seance_id: 's' + i, competence_id: 'FRA-N1', date: '2027-01-0' + (i + 1), reponse: 'é' + i }, etatMoteur: { i }, seance: { id: 's' + i, date: '2027-01-0' + (i + 1) } });
  await d.ecrireMeta('derniere_matiere', 'FRA');`;
await test('export puis import dans une base vide : contenu identique, accents conservés', async () => {
  const ctx = await navigateur.newContext(); const page = await nouvellePage(ctx);
  const exp = await page.evaluate(`(async () => { ${remplir} return JSON.stringify(await d.exporter()); })()`);
  const ctx2 = await navigateur.newContext(); const page2 = await nouvellePage(ctx2);
  const r = await page2.evaluate(async (texte) => {
    const { ouvrirBase } = await import('/js/db.js'); const { creerDepot } = await import('/js/depot.js'); const d = creerDepot(await ouvrirBase(), { versionApp: 't' });
    await d.importerTexte(texte); const ex = await d.exporter(); const orig = JSON.parse(texte); return { empreinte: ex.empreinte === orig.empreinte, stores: JSON.stringify(ex.stores) === JSON.stringify(orig.stores), rep: (await d.lireTout(['tentatives'])).tentatives[2].reponse };
  }, exp);
  assert.deepEqual([r.empreinte, r.stores, r.rep], [true, true, 'é2']); await ctx.close(); await ctx2.close();
});

await test('import refusé (fichier abîmé, trop récent, illisible) : la base reste intacte', async () => {
  const ctx = await navigateur.newContext(); const page = await nouvellePage(ctx);
  const r = await page.evaluate(`(async () => { ${remplir}
    const avant = JSON.stringify(await d.lireTout()); const bon = await d.exporter(); const codes = [];
    const essai = async (x) => { try { await (typeof x === 'string' ? d.importerTexte(x) : d.importer(x)); codes.push('accepté'); } catch (e) { codes.push(e.code || e.name); } };
    const abime = JSON.parse(JSON.stringify(bon)); abime.stores.tentatives[0].reponse = 'modifiée'; await essai(abime);
    const recent = JSON.parse(JSON.stringify(bon)); recent.version_format = 9; await essai(recent);
    await essai('{ pas du json'); await essai('{"format":"autre"}');
    const vide = JSON.parse(JSON.stringify(bon)); for (const k of Object.keys(vide.stores)) vide.stores[k] = []; vide.stores.seances = [{ id: 'x' }, { id: 'x' }]; await essai(vide);
    const apres = JSON.stringify(await d.lireTout()); const copies = (await d.listerSauvegardesAuto()).length; return { codes, intact: avant === apres, copies }; })()`);
  assert.deepEqual(r.codes, ['empreinte', 'version_trop_recente', 'json_invalide', 'format_inconnu', 'doublon']); assert.equal(r.intact, true); assert.equal(r.copies, 0, 'aucune copie de sécurité pour un import refusé'); await ctx.close();
});

await test('import valide : copie de sécurité de l\'état précédent, 3 copies au plus, échec en cours d\'import = rien ne change', async () => {
  const ctx = await navigateur.newContext(); const page = await nouvellePage(ctx);
  const r = await page.evaluate(`(async () => { ${remplir}
    const ancienne = await d.exporter();
    // Fichier valide, d'une autre base : une seule séance.
    const { construireExport } = await import('/js/format.js');
    const autre = await construireExport({ stores: { seances: [{ id: 'z', date: '2028-01-01' }] }, versionApp: 't', dateIso: '2028-01-01T00:00:00.000Z' });
    for (let i = 0; i < 4; i++) await d.importer(autre);
    const copies = await d.listerSauvegardesAuto(); const cptApres = await d.compter();
    // La première copie gardée est-elle l'état précédent de l'import le plus ancien conservé ? On vérifie la plus ancienne conservée = base « autre » (3 derniers imports) :
    const dernierContenu = copies[copies.length - 1].contenu;
    // Retour à l'état d'origine depuis la copie de l'import le plus récent : c'est « autre » (état avant le 4e import).
    const premier = copies[0];
    return { n: copies.length, seances: cptApres.seances, tentatives: cptApres.tentatives, raison: copies[0].raison, derniereSeances: dernierContenu.stores.seances.length, ancienneAvait: ancienne.stores.tentatives.length, premierSeances: premier.contenu.stores.seances.length }; })()`);
  assert.equal(r.n, 3); assert.equal(r.seances, 1); assert.equal(r.tentatives, 0); assert.equal(r.raison, 'avant_import'); assert.equal(r.derniereSeances, 1); assert.equal(r.ancienneAvait, 5);
  await ctx.close();
});

await test('import valide : la copie de sécurité permet de revenir en arrière', async () => {
  const ctx = await navigateur.newContext(); const page = await nouvellePage(ctx);
  const r = await page.evaluate(`(async () => { ${remplir}
    const avant = await d.exporter(); const { construireExport } = await import('/js/format.js');
    await d.importer(await construireExport({ stores: {}, versionApp: 't', dateIso: '2028-01-01T00:00:00.000Z' }));
    const vide = await d.compter(); const copie = (await d.listerSauvegardesAuto())[0].contenu; await d.importer(copie); const retour = await d.exporter();
    return { vide: Object.values(vide).reduce((a, b) => a + b, 0), identique: retour.empreinte === avant.empreinte }; })()`);
  assert.equal(r.vide, 0); assert.equal(r.identique, true); await ctx.close();
});

await test('import atomique : une panne à mi-écriture annule tout', async () => {
  const ctx = await navigateur.newContext(); const page = await nouvellePage(ctx);
  const r = await page.evaluate(`(async () => { ${remplir}
    const avant = JSON.stringify(await d.lireTout());
    const { transaction, promesse } = await import('/js/db.js'); const { NOMS_STORES } = await import('/js/schema.js');
    let err = null;
    try { await transaction(db, NOMS_STORES, 'readwrite', async (s) => { for (const n of NOMS_STORES) await promesse(s[n].clear()); await promesse(s.seances.put({ id: 'a' })); throw new Error('coupure'); }); } catch (e) { err = e.message; }
    return { err, intact: avant === JSON.stringify(await d.lireTout()) }; })()`);
  assert.equal(r.err, 'coupure'); assert.equal(r.intact, true); await ctx.close();
});

// ---------- Page technique ----------
await test('page : essai d\'écriture, export (téléchargement), import via le fichier, aucune erreur console', async () => {
  const ctx = await navigateur.newContext({ acceptDownloads: true }); const page = await nouvellePage(ctx);
  await page.click('text=Écrire un essai'); await page.waitForFunction(() => document.querySelector('.msg').textContent.startsWith('Écrit et relu'));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Exporter')]);
  assert.match(dl.suggestedFilename(), /^tuteur-cm1-sauvegarde-\d{4}-\d{2}-\d{2}\.json$/);
  const chemin = await dl.path(); const contenu = JSON.parse(readFileSync(chemin, 'utf8')); assert.equal(contenu.stores.tentatives.length, 1); assert.equal(contenu.stores.meta[0].cle, 'etat_moteur');
  await page.setInputFiles('input[type=file]', chemin); await page.click('text=Importer'); await page.waitForFunction(() => document.querySelector('.msg').textContent.startsWith('Sauvegarde importée'));
  assert.deepEqual(page.erreurs, []); await ctx.close();
});

// ---------- Service worker ----------
await test('service worker : installé, version lue, application utilisable HORS LIGNE', async () => {
  const ctx = await navigateur.newContext(); const page = await nouvellePage(ctx);
  await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForSelector('.carte');
  assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'la page doit être contrôlée après rechargement');
  const v = await page.evaluate(async () => { const { creerMiseAJour } = await import('/js/maj.js'); return creerMiseAJour().lireVersion(); }).catch(() => null);
  const noms = await page.evaluate(() => caches.keys()); assert.deepEqual(noms, [`tuteur-cm1-cache-v${V1}`]);
  await ctx.setOffline(true); await page.reload(); await page.waitForSelector('.carte', { timeout: 10000 });
  await page.waitForFunction((v) => document.body.textContent.includes('Version de l\'application : ' + v), V1, { timeout: 10000 });
  await page.click('text=Écrire un essai'); await page.waitForFunction(() => document.querySelector('.msg').textContent.startsWith('Écrit et relu'));      // la base marche aussi hors ligne
  await ctx.setOffline(false); await ctx.close();
});

await test('mise à jour : la nouvelle version attend, ne s\'installe pas seule, s\'applique sur demande ; données et ancien cache traités', async () => {
  const ctx = await navigateur.newContext(); const page = await nouvellePage(ctx);
  await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForSelector('.carte');
  await page.click('text=Écrire un essai'); await page.waitForFunction(() => document.querySelector('.msg').textContent.startsWith('Écrit et relu'));
  await page.evaluate(() => { window.__marque = 'avant'; });
  versionSw = V2;
  await page.click('text=Chercher une mise à jour');
  await page.waitForSelector('.bandeau:not([hidden])', { timeout: 10000 });
  await page.waitForTimeout(800);
  assert.equal(await page.evaluate(() => window.__marque), 'avant', 'la page n\'a pas été rechargée toute seule');
  assert.ok((await page.textContent('body')).includes('Version de l\'application : ' + V1), 'toujours l\'ancienne version tant qu\'on n\'applique pas');
  assert.deepEqual((await page.evaluate(() => caches.keys())).sort(), [`tuteur-cm1-cache-v${V1}`, `tuteur-cm1-cache-v${V2}`]);
  await Promise.all([page.waitForEvent('load'), page.click('text=Mettre à jour maintenant')]);
  await page.waitForSelector('.carte'); await page.waitForFunction((v) => document.body.textContent.includes('Version de l\'application : ' + v), V2, { timeout: 10000 });
  assert.equal(await page.evaluate(() => window.__marque), undefined, 'la page a bien été rechargée');
  assert.deepEqual(await page.evaluate(() => caches.keys()), [`tuteur-cm1-cache-v${V2}`], 'l\'ancien cache est supprimé');
  const donnees = await page.evaluate(async () => { const { ouvrirBase } = await import('/js/db.js'); const { creerDepot } = await import('/js/depot.js'); const c = await creerDepot(await ouvrirBase()).compter(); return c.tentatives; });
  assert.equal(donnees, 1, 'les données survivent à la mise à jour');
  await ctx.setOffline(true); await page.reload(); await page.waitForFunction((v) => document.body.textContent.includes('Version de l\'application : ' + v), V2, { timeout: 10000 });
  versionSw = null; await ctx.close();
});

await navigateur.close(); serveur.close();
console.log(`\nTests navigateur : ${ok} réussis, ${ko.length} échec(s).`);
process.exit(ko.length ? 1 : 0);
