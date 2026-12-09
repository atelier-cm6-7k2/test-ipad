// copier_contenu.mjs : régénère les copies embarquées (moteur, clavier, lots) depuis leurs sources, puis le manifeste.
// Usage : node outils/copier_contenu.mjs   (depuis le dossier de l'application, à côté de moteur-cm1, lots-cm1, lots-reels, tuteur-cm1-clavier)
// Les tests (tests/tests_noeud.mjs) comparent ensuite chaque copie à sa source, octet par octet.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { COPIES, LOTS_SOURCE } from '../tests/copies.mjs';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
for (const c of COPIES) {
  let t = readFileSync(join(RACINE, c.source), 'utf8');
  for (const [avant, apres] of c.remplacements || []) { if (!t.includes(avant)) throw new Error(`${c.copie} : texte à remplacer introuvable : ${avant}`); t = t.split(avant).join(apres); }
  writeFileSync(join(RACINE, c.copie), t);
}
const dossierLots = join(RACINE, LOTS_SOURCE); mkdirSync(join(RACINE, 'contenu/lots'), { recursive: true });
const entrees = [];
for (const f of readdirSync(dossierLots).filter((x) => x.endsWith('.json')).sort()) {
  const brut = readFileSync(join(dossierLots, f)); writeFileSync(join(RACINE, 'contenu/lots', f), brut);
  const lot = JSON.parse(brut.toString('utf8'));
  entrees.push({ fichier: f, niveau: lot.en_tete.niveau, version_lot: lot.en_tete.version_lot, exercices: lot.exercices.length, octets: brut.length, sha256: createHash('sha256').update(brut).digest('hex') });
}
writeFileSync(join(RACINE, 'contenu/manifeste.json'), JSON.stringify({ format: 'tuteur-cm1-manifeste-lots', version: 1, lots: entrees }, null, 1) + '\n');
console.log(`${COPIES.length} copies, ${entrees.length} lots, ${entrees.reduce((a, e) => a + e.exercices, 0)} exercices.`);
