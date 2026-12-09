// maj.js : service worker et flux de mise à jour (repris de la page de test iPad, validée sur l'iPad réel).
// Règle : une nouvelle version ne remplace JAMAIS l'ancienne toute seule. Elle attend qu'on l'applique (zone parent, hors séance).
export function creerMiseAJour({ nav = globalThis.navigator, chemin = './sw.js', rechargerPage = () => globalThis.location.reload() } = {}) {
  const etat = { supporte: !!(nav && nav.serviceWorker), enregistre: false, miseAJourPrete: false, version: null, erreur: null };
  const ecouteurs = new Set(); let reg = null; let recharge = false;
  const prevenir = () => ecouteurs.forEach((f) => f({ ...etat }));

  function surveiller(sw) {
    if (!sw) return;
    sw.addEventListener('statechange', () => { if (sw.state === 'installed' && nav.serviceWorker.controller) { etat.miseAJourPrete = true; prevenir(); } });
  }
  async function demarrer() {
    if (!etat.supporte) { etat.erreur = 'service_worker_absent'; prevenir(); return etat; }
    nav.serviceWorker.addEventListener('controllerchange', () => { if (recharge) return; if (etat.appliquer) { recharge = true; rechargerPage(); } });
    try {
      reg = await nav.serviceWorker.register(chemin, { updateViaCache: 'none' });
      etat.enregistre = true;
      if (reg.waiting && nav.serviceWorker.controller) etat.miseAJourPrete = true;
      reg.addEventListener('updatefound', () => surveiller(reg.installing));
      surveiller(reg.installing);
      etat.version = await lireVersion();
    } catch (e) { etat.erreur = String(e && e.message || e); }
    prevenir(); return { ...etat };
  }
  async function lireVersion() {
    const sw = (reg && (reg.active || reg.waiting || reg.installing)) || (nav.serviceWorker && nav.serviceWorker.controller);
    if (!sw) return null;
    return new Promise((ok) => { const c = new MessageChannel(); const t = setTimeout(() => ok(null), 1500); c.port1.onmessage = (e) => { clearTimeout(t); ok(e.data); }; sw.postMessage({ type: 'GET_VERSION' }, [c.port2]); });
  }
  async function verifier() { if (reg) { try { await reg.update(); } catch (e) { etat.erreur = String(e && e.message || e); } } prevenir(); return { ...etat }; }
  // À appeler seulement hors séance : recharge la page quand la nouvelle version prend la main.
  function appliquer() { etat.appliquer = true; if (reg && reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' }); }
  return { etat, demarrer, verifier, appliquer, lireVersion, surPresence: (f) => { ecouteurs.add(f); return () => ecouteurs.delete(f); } };
}
