// serie_notions_ecran.js : écran PARENT « Vu en classe » (serie-2e, décisions PM 227 à 234). Une ligne par notion, groupées par matière : libellé, aide, trois choix (« Vu », « Pas encore vu », « À partir du… » + date),
// nombre d'exercices. En haut : le nombre total d'exercices encore proposés. Tout est enregistré dans meta (serie_notions) dès qu'on appuie ; jamais visible par l'enfant.
import { el, ajouterTexteFractions } from './composants.js';
import { chargerSerie } from './chargeur_serie.js';
import { lireParFetch } from './chargeur_lots.js';
import { TEXTES_NOTIONS as T, TEXTES_PARENT, NOMS_DOMAINES } from './serie_textes.js';
import { typo } from './messages.js';
import { dateLocale } from './session.js';
import { changerNotion, acquitter, comptesNotions, ouverte } from './serie_notions.mjs';
import { lireEtatsNotions, ecrireEtatsNotions } from './serie_notions_acces.js';

const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
export const jjmmaa = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const lendemain = (iso) => new Date(Date.parse(iso + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);
export const jjmm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');

export async function afficherNotions({ racine, depot, horloge, retour, lire = lireParFetch }) {
  let contenu;
  try { contenu = await chargerSerie({ lire }); }
  catch (e) { vider(racine); racine.append(el('section', { classe: 'carte', id: 'notions-erreur' }, el('p', { classe: 'grand etat-ko', texte: TEXTES_PARENT.carte_erreur }), el('button', { type: 'button', classe: 'btn sec', id: 'notions-retour', texte: T.retour }))); racine.querySelector('#notions-retour').addEventListener('click', () => retour()); return; }
  let etats = await lireEtatsNotions(depot, contenu);
  const msg = el('p', { classe: 'msg', id: 'msg-notions', role: 'status', 'aria-live': 'polite' });
  let clicEnregistre = false;     // un appui sur un choix de la ligne a déjà été traité : il ne sert pas aussi à « acquitter » le message
  const domainesOuverts = new Set();     // matières dont la carte est ouverte (gardé entre deux affichages)
  const saisies = {};     // code -> valeur du champ date en cours (non enregistrée)
  const enregistrer = async (n) => { clicEnregistre = true; etats = n; await ecrireEtatsNotions(depot, etats); await dessiner(); msg.textContent = T.enregistre; };
  const btn = (texte, fn, { id, pressed } = {}) => { const b = el('button', { type: 'button', classe: 'btn petit sec' + (pressed ? ' choisi' : ''), id }); b.textContent = texte; if (pressed !== undefined) b.setAttribute('aria-pressed', pressed ? 'true' : 'false'); b.addEventListener('click', () => fn()); return b; };

  async function dessiner() {
    const aujourdhui = dateLocale(horloge.maintenant());
    const c = comptesNotions({ notions: contenu.notions, ensembles: contenu.ensembles, etats, aujourdhui });
    vider(racine);
    racine.append(el('h2', { id: 'titre-notions', texte: T.titre }), el('p', { classe: 'aide', id: 'notions-intro', texte: typo(T.intro) }), el('p', { classe: 'grand', id: 'notions-restants', texte: T.restants(c.proposes) }), el('p', { classe: 'aide', texte: T.restants_peu }));
    for (const d of ['maths', 'francais']) {
      const liste = contenu.notions.filter((n) => n.domaine === d); if (!liste.length) continue;
      // serie-2h (décision PM 409) : une carte par matière, FERMÉE au départ ; « 17 leçons ouvertes sur 18 » ; les leçons et leurs dates s'ouvrent au toucher (flèche).
      const nbOuvertes = liste.filter((n) => ouverte(etats[n.code], aujourdhui)).length; const estOuvert = domainesOuverts.has(d);
      const sect = el('section', { classe: 'carte carte-notions-matiere', id: `notions-${d}` });
      const tete = el('button', { type: 'button', classe: 'progres-ligne notions-tete', id: `notions-ouvrir-${d}`, 'aria-expanded': estOuvert ? 'true' : 'false' });
      tete.append(el('span', { classe: 'pl-nom', texte: NOMS_DOMAINES[d] || d }), el('span', { classe: 'pl-nb', texte: `${nbOuvertes} leçon${nbOuvertes > 1 ? 's' : ''} ouverte${nbOuvertes > 1 ? 's' : ''} sur ${liste.length}` }), el('span', { classe: 'fleche', 'aria-hidden': 'true', texte: estOuvert ? '▾' : '▸' }));
      tete.addEventListener('click', () => { if (domainesOuverts.has(d)) domainesOuverts.delete(d); else domainesOuverts.add(d); dessiner(); });
      const corps = el('div', { classe: estOuvert ? 'notions-corps' : 'notions-corps cache', id: `notions-liste-${d}` }); sect.append(tete, corps);
      for (const n of liste) {
        const e = etats[n.code]; const cn = c.parNotion[n.code];
        const ligne = el('div', { classe: 'notion', 'data-notion': n.code, id: `notion-${n.code}` });
        ligne.append(el('h4', { texte: n.libelle }), ajouterTexteFractions(el('p', { classe: 'aide' }), typo(n.aide)), el('p', { classe: 'aide', id: `notion-nb-${n.code}`, texte: T.nombre(cn.exercices) + (cn.fermerait && ouverte(e, aujourdhui) ? ' · ' + T.fermerait(cn.fermerait) : '') }));
        ligne.append(el('div', { classe: 'ligne' },
          btn(T.vu, () => enregistrer(changerNotion(etats, n.code, 'vu')), { id: `notion-vu-${n.code}`, pressed: e.etat === 'vu' }),
          btn(T.pas_vu, () => enregistrer(changerNotion(etats, n.code, 'pas_vu')), { id: `notion-pasvu-${n.code}`, pressed: e.etat === 'pas_vu' }),
          btn(T.date, async () => { const v = saisies[n.code] || (e.etat === 'date' ? e.date : null); if (v) await enregistrer(changerNotion(etats, n.code, 'date', v)); else await enregistrer(changerNotion(etats, n.code, 'date', lendemain(aujourdhui))); }, { id: `notion-date-${n.code}`, pressed: e.etat === 'date' })));
        if (e.etat === 'date') {
          const champ = el('input', { type: 'date', classe: 'champ', id: `notion-champ-${n.code}`, 'aria-label': T.date_label(n.libelle) }); champ.value = e.date;
          champ.addEventListener('change', async () => { if (champ.value) { saisies[n.code] = champ.value; await enregistrer(changerNotion(etats, n.code, 'date', champ.value)); } else msg.textContent = T.date_invalide; });
          ligne.append(champ, el('p', { classe: 'aide', id: `notion-etat-${n.code}`, texte: ouverte(e, aujourdhui) ? `Ouverte depuis le ${jjmmaa(e.date)}.` : T.ferme_jusqua(jjmmaa(e.date)) }));
        }
        // Toucher la ligne acquitte le message « Ouvert depuis… ».
        ligne.addEventListener('click', async () => { if (clicEnregistre) return; if (etats[n.code] && !etats[n.code].acquitte) { etats = acquitter(etats, n.code); await ecrireEtatsNotions(depot, etats); } });
        corps.append(ligne);
      }
      racine.append(sect);
    }
    racine.append(el('div', { classe: 'ligne' }, btn(T.retour, () => retour(), { id: 'notions-retour' })), msg);
    clicEnregistre = false;
  }
  await dessiner();
}
