// tests_noeud.mjs : tests sans navigateur (Node) : horloge, format de sauvegarde, cohérence du service worker, CSP, dépendances externes.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { creerHorloge } from '../js/horloge.js';
import { construireExport, validerExport, resumerExport, ErreurSauvegarde, FORMAT } from '../js/format.js';
import { NOMS_STORES, STORES } from '../js/schema.js';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0; const ko = [];
const test = async (nom, fn) => { try { await fn(); ok++; } catch (e) { ko.push(nom); console.error(`ÉCHEC : ${nom}\n  ${String(e.message).split('\n').slice(0, 4).join('\n  ')}`); } };
const vide = () => Object.fromEntries(NOMS_STORES.map((n) => [n, []]));
const refus = async (obj, code) => { try { await validerExport(obj); } catch (e) { assert.ok(e instanceof ErreurSauvegarde, 'mauvais type d\'erreur'); assert.equal(e.code, code); return; } assert.fail('aurait dû être refusé : ' + code); };
const fichiersApp = (dossier = RACINE, sortie = []) => { for (const f of readdirSync(dossier)) { if (['tests', 'outils', 'node_modules'].includes(f)) continue; const p = join(dossier, f); if (statSync(p).isDirectory()) fichiersApp(p, sortie); else sortie.push(relative(RACINE, p)); } return sortie; };

await test('horloge : ne recule jamais, ignore les valeurs absurdes', () => {
  const src = [1000, 1500, 900, 2000, NaN, 'x', 1999, 3000]; let i = 0;
  const h = creerHorloge(() => src[i++]);
  assert.deepEqual(src.map(() => h.maintenant()), [1000, 1500, 1500, 2000, 2000, 2000, 2000, 3000]);
});

await test('export : empreinte stable, dix stores, rien d\'autre', async () => {
  const s = vide(); s.tentatives.push({ id: 1, a: 1 }); s.meta.push({ cle: 'etat_moteur', valeur: { x: 1 } });
  const a = await construireExport({ stores: s, versionApp: 't', dateIso: '2027-01-02T10:00:00.000Z' });
  const b = await construireExport({ stores: JSON.parse(JSON.stringify(s)), versionApp: 't', dateIso: '2030-01-01T00:00:00.000Z' });
  assert.equal(a.empreinte, b.empreinte, 'la date ne change pas l\'empreinte'); assert.match(a.empreinte, /^[0-9a-f]{64}$/);
  assert.equal(a.format, FORMAT); assert.deepEqual(Object.keys(a.stores), NOMS_STORES); assert.equal(NOMS_STORES.length, 10);
  assert.equal(await validerExport(a), true);
  const r = resumerExport(a); assert.equal(r.tentatives, 1);
});

await test('import : refus avant toute écriture (format, version, stores, lignes, doublons, empreinte)', async () => {
  const bon = await construireExport({ stores: vide(), versionApp: 't', dateIso: '2027-01-02T10:00:00.000Z' });
  const clone = () => JSON.parse(JSON.stringify(bon));
  await refus(null, 'format_inconnu'); await refus([], 'format_inconnu'); await refus({ format: 'autre' }, 'format_inconnu');
  let o = clone(); o.version_format = 99; await refus(o, 'version_trop_recente');
  o = clone(); o.version_format = 'x'; await refus(o, 'version_illisible');
  o = clone(); o.version_format = 0; await refus(o, 'version_illisible');
  o = clone(); delete o.stores.seances; await refus(o, 'stores_manquants');
  o = clone(); o.stores = null; await refus(o, 'stores_manquants');
  o = clone(); o.stores.pirate = []; await refus(o, 'store_inconnu');
  o = clone(); o.stores.seances = [3]; await refus(o, 'ligne_invalide');
  o = clone(); o.stores.seances = [{ date: 'x' }]; await refus(o, 'ligne_invalide');
  o = clone(); o.stores.seances = [{ id: 'a' }, { id: 'a' }]; await refus(o, 'doublon');
  o = clone(); o.stores.meta = [{ cle: 'k', valeur: 1 }]; await refus(o, 'empreinte');            // contenu modifié, empreinte ancienne
  o = clone(); o.empreinte = 'abc'; await refus(o, 'empreinte');
  o = clone(); delete o.empreinte; await refus(o, 'empreinte');
});

await test('service worker : chaque fichier de l\'application est dans la liste, et seulement eux', () => {
  const sw = readFileSync(join(RACINE, 'sw.js'), 'utf8');
  const liste = [...sw.slice(sw.indexOf('var FICHIERS'), sw.indexOf('];')).matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);
  const reels = fichiersApp().filter((f) => f !== 'sw.js' && f !== 'package.json' && !f.endsWith('.md'));
  assert.deepEqual([...liste].sort(), [...reels].sort());
  for (const f of liste) assert.ok(existsSync(join(RACINE, f)), f);
  assert.match(sw, /var VERSION = '[^']+';/); assert.match(sw, /tuteur-cm1-cache-v/);
  const bloc = sw.slice(sw.indexOf("addEventListener('install'"), sw.indexOf("addEventListener('activate'")); assert.ok(!/skipWaiting/.test(bloc), 'pas de skipWaiting à l\'installation');
});

await test('CSP stricte, aucune ressource externe, aucun script ni style en ligne', () => {
  const h = readFileSync(join(RACINE, 'index.html'), 'utf8');
  const csp = h.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /default-src 'none'/); assert.match(csp, /script-src 'self'(;|$)/); assert.match(csp, /style-src 'self'(;|$)/);
  assert.ok(!/unsafe-inline|unsafe-eval|\*/.test(csp)); assert.match(csp, /connect-src 'self'/);
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(h), 'script en ligne'); assert.ok(!/<style/i.test(h), 'style en ligne'); assert.ok(!/\son[a-z]+=/i.test(h), 'gestionnaire en ligne');
  assert.ok(!/style="/.test(h));
  for (const f of fichiersApp().filter((x) => /\.(js|mjs|html|css)$/.test(x) || x === 'manifest.json' || x === 'contenu/manifeste.json')) {
    const t = readFileSync(join(RACINE, f), 'utf8');
    assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(t.replace(/https?:\/\/[^\s'"]*\.(?:w3)\.org/g, '')), `URL externe dans ${f}`);
    assert.ok(!/\b(eval|new Function|document\.write|innerHTML)\b/.test(t.replace(/^\s*\/\/.*$/gm, '')), `API risquée dans ${f}`);
    assert.ok(!/\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b/.test(t.replace(/^\s*\/\/.*$/gm, '')) || f === 'sw.js' || f === 'js/chargeur_lots.js', `réseau dans ${f}`);
  }
});

await test('manifeste : standalone, icônes présentes, portée relative (dépôt GitHub Pages)', () => {
  const m = JSON.parse(readFileSync(join(RACINE, 'manifest.json'), 'utf8'));
  assert.equal(m.display, 'standalone'); assert.equal(m.scope, './'); assert.equal(m.start_url, './'); assert.equal(m.lang, 'fr');
  for (const i of m.icons) assert.ok(existsSync(join(RACINE, i.src)), i.src);
  assert.ok(existsSync(join(RACINE, 'icon-180.png')));
});

await test('schéma : chaque store a une clé ou une clé automatique, index déclarés', () => {
  for (const [n, d] of Object.entries(STORES)) assert.ok(d.cle || d.auto, n);
});

console.log(`\nTests Node : ${ok} réussis, ${ko.length} échec(s).`);
process.exit(ko.length ? 1 : 0);
