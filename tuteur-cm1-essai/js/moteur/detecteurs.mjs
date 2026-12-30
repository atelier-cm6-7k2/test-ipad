// Détecteurs d'erreurs : un par code du référentiel V5 (29 codes), à partir du champ « donnees » de l'exercice.
// Deux usages : (a) le validateur vérifie que chaque mauvaise réponse déclarée correspond à son code ;
// (b) le moteur classe une mauvaise réponse imprévue (classer).
// Fiabilité : « sur » = règle exacte (la réponse est comparée à une forme calculée) ;
//             « liste_fermee » = la règle du référentiel est large, on ne reconnaît qu'une liste fermée de formes calculées.
// Une réponse reconnue par zéro ou par plusieurs détecteurs reste sans code (jamais de choix arbitraire).
import { normaliser } from './normaliser.mjs';

const estEntier = Number.isInteger;
const estTexte = (x) => typeof x === 'string' && x.trim().length > 0;
const reFrac = /^(\d+)\/(\d+)$/;
const frac = (s) => { const m = reFrac.exec(String(s).trim()); return m ? { n: Number(m[1]), d: Number(m[2]) } : null; };
const memeValeur = (x, y) => x.d !== 0 && y.d !== 0 && x.n * y.d === y.n * x.d;
const FIN_ER = (v) => typeof v === 'string' && /er$/.test(v);
const EXCLUS_FUTUR = ['aller', 'envoyer'];
const futurRegulier = (inf) => FIN_ER(inf) && !EXCLUS_FUTUR.includes(inf) && !/(yer|eler|eter)$/.test(inf);

// ---------- Description des champs ----------
// type : entier (min, max) | texte | enum (valeurs)
const E = (desc, min = 0, max = 1000) => ({ type: 'entier', min, max, desc });
const T = (desc) => ({ type: 'texte', desc });
const N = (desc, valeurs) => ({ type: 'enum', valeurs, desc });
const GENRE = N('genre du sujet', ['m', 'f']);
const NOMBRE = N('nombre du sujet : s = singulier, p = pluriel', ['s', 'p']);

// ---------- Modèles ----------
// Chaque modèle : codes, champs, obligatoires (selon les données), valider(d) -> messages, juste(d), detecteurs[{code, fiabilite, reconnait(d, rep) }]
// rep = réponse déjà normalisée avec les tolérances de l'exercice ; n(x) normalise une forme calculée de la même manière.

export const MODELES = {
  fraction_coloriee: {
    codes: ['FRA-01', 'FRA-13'],
    resume: 'Fraction d\'une bande dont n parts sont égales et p coloriées.',
    champs: { n: E('nombre total de parts égales', 2, 20), p: E('parts coloriées (1 à n-1)', 1, 19) },
    valider: (d) => (d.p >= d.n ? ['p doit être plus petit que n'] : []),
    juste: (d) => `${d.p}/${d.n}`,
    detecteurs: [
      { code: 'FRA-01', fiabilite: 'sur', regle: 'réponse = p/(n-p) (coloriées sur blanches)', reconnait: (d, r, n) => r === n(`${d.p}/${d.n - d.p}`) },
      { code: 'FRA-13', fiabilite: 'sur', regle: 'réponse = n/p (renversée)', reconnait: (d, r, n) => r === n(`${d.n}/${d.p}`) }
    ],
    exemple: { type: 'saisie_libre', gabarit: 'saisie_fraction', consigne: 'Quelle fraction de la bande est coloriée ?', figure: { type: 'bande_parts', n: 5, p: 2 }, acceptees: ['2/5'], mauvaises: [['2/3', 'FRA-01'], ['5/2', 'FRA-13']], donnees: { modele: 'fraction_coloriee', n: 5, p: 2 } }
  },
  comparaison_a_un: {
    codes: ['FRA-14'],
    resume: 'Une fraction est-elle plus petite que 1, égale à 1 ou plus grande que 1 ? (QCM, saisie ou vrai/faux).',
    champs: { numerateur: E('numérateur', 1, 100), denominateur: E('dénominateur', 2, 100), affirme: { ...N('vrai/faux seulement : ce que dit l\'affirmation', ['plus_petit', 'egal', 'plus_grand']), optionnel: true } },
    valider: () => [],
    juste: (d) => (d.numerateur < d.denominateur ? 'plus_petit' : d.numerateur === d.denominateur ? 'egal' : 'plus_grand'),
    detecteurs: [
      { code: 'FRA-14', fiabilite: 'sur', regle: 'numérateur >= dénominateur et réponse « plus petit(e) que 1 » (ou « vrai » à une affirmation « plus petit »)', reconnait: (d, r) => d.numerateur >= d.denominateur && (r.startsWith('plus petit') || (d.affirme === 'plus_petit' && r === 'vrai')) }
    ],
    exemple: { type: 'qcm', gabarit: 'qcm_texte', consigne: 'La fraction 5/4 est-elle plus petite que 1, égale à 1 ou plus grande que 1 ?', choix: [['plus petite que 1', 'FRA-14'], ['égale à 1', null], ['plus grande que 1', null, true]], donnees: { modele: 'comparaison_a_un', numerateur: 5, denominateur: 4 } }
  },
  point_demi_droite: {
    codes: ['FRA-02'],
    resume: 'Fraction repérée sur une demi-droite graduée de 0 à 1 : `espaces` espaces égaux, point après `position` espaces.',
    champs: { espaces: E('nombre d\'espaces égaux entre 0 et 1', 2, 20), position: E('nombre d\'espaces jusqu\'au point (1 à espaces-1)', 1, 19) },
    valider: (d) => (d.position >= d.espaces ? ['position doit être plus petit que espaces'] : []),
    juste: (d) => `${d.position}/${d.espaces}`,
    detecteurs: [
      { code: 'FRA-02', fiabilite: 'sur', regle: 'dénominateur = espaces + 1 (on compte les traits)', reconnait: (d, r, n) => r === n(`${d.position}/${d.espaces + 1}`) }
    ],
    exemple: { type: 'saisie_libre', gabarit: 'saisie_fraction', consigne: 'Le point est placé après 1 espace sur la demi-droite graduée de 0 à 1. Quelle fraction représente-t-il ?', figure: { type: 'demi_droite', espaces: 3, repere: 1 }, acceptees: ['1/3'], mauvaises: [['1/4', 'FRA-02']], donnees: { modele: 'point_demi_droite', espaces: 3, position: 1 } }
  },
  entier_plus_fraction: {
    codes: ['FRA-03'],
    resume: 'Écrire « entier + numerateur/denominateur » en une seule fraction : ?/denominateur.',
    champs: { entier: E('entier de départ', 1, 20), numerateur: E('numérateur de la fraction ajoutée', 1, 19), denominateur: E('dénominateur', 2, 20) },
    valider: (d) => (d.numerateur >= d.denominateur ? ['numerateur doit être plus petit que denominateur'] : []),
    juste: (d) => String(d.entier * d.denominateur + d.numerateur),
    formesJustes: (d) => [String(d.entier * d.denominateur + d.numerateur), `${d.entier * d.denominateur + d.numerateur}/${d.denominateur}`],
    detecteurs: [
      { code: 'FRA-03', fiabilite: 'sur', regle: 'réponse = entier + numérateur (l\'entier est ajouté au numérateur)', reconnait: (d, r, n) => r === n(String(d.entier + d.numerateur)) || r === n(`${d.entier + d.numerateur}/${d.denominateur}`) }
    ],
    exemple: { type: 'saisie_libre', gabarit: 'saisie_nombre', consigne: 'Complète : 2 + 1/3 = ?/3', acceptees: ['7'], mauvaises: [['3', 'FRA-03']], donnees: { modele: 'entier_plus_fraction', entier: 2, numerateur: 1, denominateur: 3 } }
  },
  encadrement: {
    codes: ['FRA-04'],
    resume: 'Encadrer numerateur/denominateur entre deux entiers consécutifs (réponse écrite « a et b »).',
    champs: { numerateur: E('numérateur', 3, 200), denominateur: E('dénominateur', 2, 20) },
    valider: (d) => (d.numerateur <= d.denominateur ? ['numerateur doit être plus grand que denominateur (fraction supérieure à 1)'] : []),
    juste: (d) => `${Math.floor(d.numerateur / d.denominateur)} et ${Math.floor(d.numerateur / d.denominateur) + 1}`,
    detecteurs: [
      { code: 'FRA-04', fiabilite: 'sur', regle: 'bornes = numérateur et numérateur + 1', reconnait: (d, r, n) => r === n(`${d.numerateur} et ${d.numerateur + 1}`) }
    ],
    exemple: { type: 'saisie_libre', gabarit: 'saisie_texte', consigne: '16/3 est entre ? et ? (écris : a et b)', acceptees: ['5 et 6'], mauvaises: [['16 et 17', 'FRA-04']], donnees: { modele: 'encadrement', numerateur: 16, denominateur: 3 } }
  },
  decomposition: {
    codes: ['FRA-15'],
    resume: 'Compléter numerateur/denominateur = entier + ?/denominateur.',
    champs: { numerateur: E('numérateur', 3, 200), denominateur: E('dénominateur (2 ou plus)', 2, 20), entier: E('entier écrit dans l\'égalité', 1, 20) },
    valider: (d) => (d.numerateur - d.entier * d.denominateur < 1 ? ['numerateur doit dépasser entier x denominateur'] : []),
    juste: (d) => String(d.numerateur - d.entier * d.denominateur),
    detecteurs: [
      { code: 'FRA-15', fiabilite: 'sur', regle: 'réponse = numérateur - entier (on soustrait l\'entier au lieu de ses parts)', reconnait: (d, r, n) => d.denominateur > 1 && r === n(String(d.numerateur - d.entier)) }
    ],
    exemple: { type: 'saisie_libre', gabarit: 'saisie_nombre', consigne: 'Complète : 7/3 = 2 + ?/3', acceptees: ['1'], mauvaises: [['5', 'FRA-15']], donnees: { modele: 'decomposition', numerateur: 7, denominateur: 3, entier: 2 } }
  },
  plus_grande_fraction: {
    codes: ['FRA-05', 'FRA-06', 'FRA-07'],
    resume: 'Quelle fraction est la plus grande : a/b ou c/d ? (la réponse est une fraction)',
    champs: { a: E('numérateur de la 1re fraction', 1, 100), b: E('dénominateur de la 1re fraction', 2, 100), c: E('numérateur de la 2e fraction', 1, 100), d: E('dénominateur de la 2e fraction', 2, 100) },
    valider: (d) => (d.a * d.d === d.c * d.b ? ['les deux fractions ont la même valeur'] : []),
    juste: (d) => (d.a * d.d > d.c * d.b ? `${d.a}/${d.b}` : `${d.c}/${d.d}`),
    detecteurs: [
      { code: 'FRA-05', fiabilite: 'sur', regle: 'numérateurs égaux : la réponse est la fraction au plus grand dénominateur', reconnait: (d, r, n) => d.a === d.c && d.b !== d.d && r === n(d.b > d.d ? `${d.a}/${d.b}` : `${d.c}/${d.d}`) },
      { code: 'FRA-06', fiabilite: 'sur', regle: 'dénominateurs égaux : la réponse est la fraction au plus petit numérateur', reconnait: (d, r, n) => d.b === d.d && d.a !== d.c && r === n(d.a < d.c ? `${d.a}/${d.b}` : `${d.c}/${d.d}`) },
      {
        code: 'FRA-07', fiabilite: 'sur', regle: 'dénominateurs multiples, le plus grand numérateur est sur la plus petite fraction : la réponse est la fraction au plus grand numérateur',
        reconnait: (d, r, n) => {
          if (d.a === d.c || d.b === d.d) return false;
          if (d.b % d.d !== 0 && d.d % d.b !== 0) return false;
          const gdNum = d.a > d.c ? { n: d.a, d: d.b, autre: { n: d.c, d: d.d } } : { n: d.c, d: d.d, autre: { n: d.a, d: d.b } };
          const plusPetite = gdNum.n * gdNum.autre.d < gdNum.autre.n * gdNum.d;
          return plusPetite && r === n(`${gdNum.n}/${gdNum.d}`);
        }
      }
    ],
    exemple: { type: 'saisie_libre', gabarit: 'saisie_fraction', consigne: 'Quelle fraction est la plus grande : 3/4 ou 5/8 ?', acceptees: ['3/4'], mauvaises: [['5/8', 'FRA-07']], donnees: { modele: 'plus_grande_fraction', a: 3, b: 4, c: 5, d: 8 } }
  },
  operation_fractions: {
    codes: ['FRA-08', 'FRA-09', 'FRA-10', 'FRA-11'],
    resume: 'Addition ou soustraction de a/b et c/d.',
    champs: { op: N('opération', ['+', '-']), a: E('numérateur de la 1re fraction', 1, 100), b: E('dénominateur de la 1re', 2, 100), c: E('numérateur de la 2e', 1, 100), d: E('dénominateur de la 2e', 2, 100) },
    valider: (d) => (d.op === '-' && d.a * d.d <= d.c * d.b ? ['en soustraction, a/b doit être plus grand que c/d'] : []),
    juste: (d) => (d.op === '+' ? `${d.a * d.d + d.c * d.b}/${d.b * d.d}` : `${d.a * d.d - d.c * d.b}/${d.b * d.d}`),
    comparerParValeur: true,
    detecteurs: [
      { code: 'FRA-08', fiabilite: 'sur', regle: 'addition : réponse = (a+c)/(b+d)', reconnait: (d, r, n) => d.op === '+' && r === n(`${d.a + d.c}/${d.b + d.d}`) },
      { code: 'FRA-09', fiabilite: 'sur', regle: 'addition, dénominateurs différents : (a+c)/b ou (a+c)/d', reconnait: (d, r, n) => d.op === '+' && d.b !== d.d && (r === n(`${d.a + d.c}/${d.b}`) || r === n(`${d.a + d.c}/${d.d}`)) },
      { code: 'FRA-10', fiabilite: 'sur', regle: 'soustraction : réponse = (a-c)/(b+d)', reconnait: (d, r, n) => d.op === '-' && r === n(`${d.a - d.c}/${d.b + d.d}`) },
      { code: 'FRA-11', fiabilite: 'sur', regle: 'soustraction, dénominateurs différents : (a-c)/b ou (a-c)/d', reconnait: (d, r, n) => d.op === '-' && d.b !== d.d && (r === n(`${d.a - d.c}/${d.b}`) || r === n(`${d.a - d.c}/${d.d}`)) }
    ],
    exemple: { type: 'saisie_libre', gabarit: 'saisie_fraction', consigne: 'Calcule : 3/4 - 1/8', acceptees: ['5/8'], mauvaises: [['2/8', 'FRA-11'], ['2/12', 'FRA-10']], donnees: { modele: 'operation_fractions', op: '-', a: 3, b: 4, c: 1, d: 8 } }
  },
  fraction_de_quantite: {
    codes: ['FRA-12'],
    resume: 'Calculer 1/denominateur d\'une quantité.',
    champs: { denominateur: E('dénominateur (la fraction est 1/denominateur)', 2, 20), quantite: E('quantité (multiple du dénominateur)', 2, 500) },
    valider: (d) => (d.quantite % d.denominateur !== 0 ? ['quantite doit être un multiple de denominateur'] : []),
    juste: (d) => String(d.quantite / d.denominateur),
    detecteurs: [
      { code: 'FRA-12', fiabilite: 'sur', regle: 'réponse = quantité - dénominateur', reconnait: (d, r, n) => r === n(String(d.quantite - d.denominateur)) }
    ],
    exemple: { type: 'saisie_libre', gabarit: 'saisie_nombre', consigne: 'Calcule 1/4 de 12.', acceptees: ['3'], mauvaises: [['8', 'FRA-12']], donnees: { modele: 'fraction_de_quantite', denominateur: 4, quantite: 12 } }
  },

  // ----- Accord sujet-verbe -----
  accord_tu: {
    codes: ['ACC-PRE-01', 'ACC-PRE-02'],
    resume: 'Verbe au présent avec le sujet tu. PRE-02 pour pouvoir et vouloir, PRE-01 pour tous les autres verbes.',
    champs: { verbe: T('infinitif du verbe (en r, en minuscules)'), forme_juste: T('forme juste avec tu (finit par s ou x)') },
    valider: (d) => {
      const m = [];
      if (!/r$/.test(d.verbe)) m.push('verbe : infinitif attendu');
      if (!/[sx]$/.test(d.forme_juste)) m.push('forme_juste doit finir par s ou x (sujet tu)');
      return m;
    },
    juste: (d) => d.forme_juste,
    detecteurs: [
      { code: 'ACC-PRE-01', fiabilite: 'sur', regle: 'verbe autre que pouvoir et vouloir : réponse = forme juste sans s final', reconnait: (d, r, n) => !['pouvoir', 'vouloir'].includes(d.verbe) && /s$/.test(d.forme_juste) && r === n(d.forme_juste.slice(0, -1)) },
      { code: 'ACC-PRE-02', fiabilite: 'liste_fermee', regle: 'pouvoir : peus, peut ; vouloir : veus, veut (liste fermée)', reconnait: (d, r, n) => (d.verbe === 'pouvoir' && [n('peus'), n('peut')].includes(r)) || (d.verbe === 'vouloir' && [n('veus'), n('veut')].includes(r)) }
    ],
    exemple: { type: 'saisie_libre', gabarit: 'saisie_texte', consigne: 'Écris le verbe au présent : Tu (parler)', acceptees: ['parles'], mauvaises: [['parle', 'ACC-PRE-01']], donnees: { modele: 'accord_tu', verbe: 'parler', forme_juste: 'parles' } }
  },
  accord_pluriel: {
    codes: ['ACC-PRE-03', 'ACC-PRE-04'],
    resume: 'Verbe au présent avec un sujet pluriel sans nom distracteur (ils, elles, GN pluriel simple).',
    champs: { sujet: T('sujet tel qu\'il est écrit (ex. Ils)'), forme_juste: T('forme juste au pluriel (3e personne, finit par nt)'), forme_singulier: T('forme du verbe avec il ou elle'), forme_tu: { ...T('forme avec tu, si elle diffère de forme_singulier + s (ex. finis pour finir)'), optionnel: true } },
    valider: (d) => {
      const m = [];
      if (!/nt$/.test(d.forme_juste)) m.push('forme_juste : 3e personne du pluriel attendue (finit par nt)');
      if (d.forme_singulier === d.forme_juste) m.push('forme_singulier doit différer de forme_juste');
      return m;
    },
    juste: (d) => d.forme_juste,
    detecteurs: [
      { code: 'ACC-PRE-03', fiabilite: 'sur', regle: 'réponse = forme du singulier (il, elle)', reconnait: (d, r, n) => r === n(d.forme_singulier) },
      { code: 'ACC-PRE-04', fiabilite: 'liste_fermee', regle: 'forme du singulier + s, ou forme_tu (liste fermée)', reconnait: (d, r, n) => r !== n(d.forme_singulier) && (r === n(d.forme_singulier + 's') || (estTexte(d.forme_tu) && r === n(d.forme_tu))) }
    ],
    exemple: { type: 'saisie_libre', gabarit: 'saisie_texte', consigne: 'Écris le verbe au présent : Ils (jouer)', acceptees: ['jouent'], mauvaises: [['joue', 'ACC-PRE-03'], ['joues', 'ACC-PRE-04']], donnees: { modele: 'accord_pluriel', sujet: 'Ils', forme_juste: 'jouent', forme_singulier: 'joue' } }
  },
  accord_distracteur: {
    codes: ['ACC-PRE-05'],
    resume: 'Sujet avec un nom distracteur de nombre différent (exclure sujets coordonnés, « la plupart des », « une foule de »).',
    champs: { sujet: T('groupe nominal sujet'), noyau_nombre: NOMBRE, distracteur_nombre: NOMBRE, forme_juste: T('forme juste (accordée avec le nom noyau)'), forme_distracteur: T('forme accordée avec le nom distracteur') },
    valider: (d) => {
      const m = [];
      if (d.noyau_nombre === d.distracteur_nombre) m.push('noyau_nombre et distracteur_nombre doivent différer');
      if (d.forme_juste === d.forme_distracteur) m.push('forme_juste et forme_distracteur doivent différer');
      return m;
    },
    juste: (d) => d.forme_juste,
    detecteurs: [
      { code: 'ACC-PRE-05', fiabilite: 'sur', regle: 'réponse = forme accordée avec le nom distracteur', reconnait: (d, r, n) => r === n(d.forme_distracteur) }
    ],
    exemple: { type: 'saisie_libre', gabarit: 'saisie_texte', consigne: 'Écris le verbe au présent : Le chien des voisins (aboyer)', acceptees: ['aboie'], mauvaises: [['aboient', 'ACC-PRE-05']], donnees: { modele: 'accord_distracteur', sujet: 'Le chien des voisins', noyau_nombre: 's', distracteur_nombre: 'p', forme_juste: 'aboie', forme_distracteur: 'aboient' } }
  },
  imparfait: {
    codes: ['ACC-IMP-01', 'ACC-IMP-02'],
    resume: 'Verbe à l\'imparfait. IMP-02 avec le sujet vous (forme_presente obligatoire) ; IMP-01 quand la forme juste finit par aient.',
    champs: { sujet: T('sujet tel qu\'il est écrit (ex. ils, vous)'), forme_juste: T('forme juste à l\'imparfait'), forme_presente: { ...T('forme au présent avec vous (obligatoire si le sujet est vous)'), optionnel: true } },
    valider: (d) => {
      const m = [];
      if (normaliser(d.sujet) === 'vous') {
        if (!/iez$/.test(d.forme_juste)) m.push('sujet vous : forme_juste doit finir par iez');
        if (!estTexte(d.forme_presente)) m.push('sujet vous : forme_presente obligatoire');
      }
      return m;
    },
    juste: (d) => d.forme_juste,
    detecteurs: [
      { code: 'ACC-IMP-01', fiabilite: 'liste_fermee', regle: 'forme juste en aient : la même forme en ait (liste fermée)', reconnait: (d, r, n) => /aient$/.test(d.forme_juste) && r === n(d.forme_juste.slice(0, -5) + 'ait') },
      { code: 'ACC-IMP-02', fiabilite: 'sur', regle: 'sujet vous : réponse = forme du présent', reconnait: (d, r, n) => normaliser(d.sujet) === 'vous' && estTexte(d.forme_presente) && r === n(d.forme_presente) }
    ],
    exemple: { type: 'saisie_libre', gabarit: 'saisie_texte', consigne: 'Écris le verbe à l\'imparfait : Avant, vous (chanter)', acceptees: ['chantiez'], mauvaises: [['chantez', 'ACC-IMP-02']], donnees: { modele: 'imparfait', sujet: 'vous', forme_juste: 'chantiez', forme_presente: 'chantez' } }
  },
  futur: {
    codes: ['ACC-FUT-01', 'ACC-FUT-02'],
    resume: 'Verbe au futur. FUT-01 : 1er groupe régulier, sujet autre que ils et elles. FUT-02 : sujet ils ou elles.',
    champs: { sujet: T('sujet tel qu\'il est écrit (ex. il, ils)'), infinitif: T('infinitif'), forme_juste: T('forme juste au futur (sujet autre que ils et elles : commence par l\'infinitif ; sujet ils ou elles : finit par ront, verbes irréguliers et en -ir compris)') },
    valider: (d) => {
      const m = [];
      if (['ils', 'elles'].includes(normaliser(d.sujet))) {
        if (!/ront$/.test(d.forme_juste)) m.push('sujet ils ou elles : forme_juste doit finir par « ront »');
      } else if (!d.forme_juste.startsWith(d.infinitif)) m.push('forme_juste doit commencer par l\'infinitif (verbes réguliers seulement)');
      return m;
    },
    juste: (d) => d.forme_juste,
    detecteurs: [
      { code: 'ACC-FUT-01', fiabilite: 'sur', regle: '1er groupe régulier : le e de l\'infinitif est absent (jou-ra) ; exclut aller, envoyer, -yer, -eler, -eter', reconnait: (d, r, n) => !['ils', 'elles'].includes(normaliser(d.sujet)) && futurRegulier(d.infinitif) && d.forme_juste.startsWith(d.infinitif) && r === n(d.infinitif.slice(0, -2) + 'r' + d.forme_juste.slice(d.infinitif.length)) },
      { code: 'ACC-FUT-02', fiabilite: 'liste_fermee', regle: 'sujet ils ou elles, forme juste en ront : la même forme en rons (liste fermée)', reconnait: (d, r, n) => ['ils', 'elles'].includes(normaliser(d.sujet)) && /ront$/.test(d.forme_juste) && r === n(d.forme_juste.slice(0, -1) + 's') }
    ],
    exemple: { type: 'saisie_libre', gabarit: 'saisie_texte', consigne: 'Écris le verbe au futur : Demain, il (jouer)', acceptees: ['jouera'], mauvaises: [['joura', 'ACC-FUT-01']], donnees: { modele: 'futur', sujet: 'il', infinitif: 'jouer', forme_juste: 'jouera' } }
  },
  passe_compose_avoir: {
    codes: ['ACC-PCA-01', 'ACC-PCA-02'],
    resume: 'Passé composé avec avoir, sans COD placé avant le verbe (l\'expert l\'exclut à la rédaction).',
    champs: { infinitif: T('infinitif'), participe: T('participe passé juste (invariable)'), sujet_genre: GENRE, sujet_nombre: NOMBRE },
    valider: (d) => {
      const m = [];
      if (FIN_ER(d.infinitif) && d.infinitif !== 'aller' && d.participe !== d.infinitif.slice(0, -2) + 'é') m.push('1er groupe : participe attendu = radical + é');
      return m;
    },
    juste: (d) => d.participe,
    detecteurs: [
      { code: 'ACC-PCA-01', fiabilite: 'liste_fermee', regle: 'participe + marques du sujet (e, s ou es), liste fermée', reconnait: (d, r, n) => { const suf = (d.sujet_genre === 'f' ? 'e' : '') + (d.sujet_nombre === 'p' ? 's' : ''); return suf !== '' && r === n(d.participe + suf); } },
      { code: 'ACC-PCA-02', fiabilite: 'sur', regle: '1er groupe : réponse = infinitif en er', reconnait: (d, r, n) => FIN_ER(d.infinitif) && d.infinitif !== 'aller' && r === n(d.infinitif) }
    ],
    exemple: { type: 'saisie_libre', gabarit: 'saisie_texte', consigne: 'Écris le verbe au passé composé : Elles ont (chanter)', acceptees: ['chanté'], mauvaises: [['chantées', 'ACC-PCA-01']], donnees: { modele: 'passe_compose_avoir', infinitif: 'chanter', participe: 'chanté', sujet_genre: 'f', sujet_nombre: 'p' } }
  },
  passe_compose_etre: {
    codes: ['ACC-PCE-01', 'ACC-PCE-02', 'ACC-PCE-03'],
    resume: 'Passé composé avec être : l\'accord se fait avec le sujet. Le code dépend des marques manquantes (table d\'attribution du référentiel).',
    champs: { participe: T('participe passé au masculin singulier (ex. arrivé)'), sujet_genre: GENRE, sujet_nombre: NOMBRE },
    valider: (d) => (d.sujet_genre === 'm' && d.sujet_nombre === 's' ? ['sujet masculin singulier : aucune erreur d\'accord à détecter, exercice sans intérêt pour ces codes'] : []),
    juste: (d) => d.participe + (d.sujet_genre === 'f' ? 'e' : '') + (d.sujet_nombre === 'p' ? 's' : ''),
    detecteurs: ['ACC-PCE-01', 'ACC-PCE-02', 'ACC-PCE-03'].map((code, k) => ({
      code, fiabilite: 'sur',
      regle: ['sujet féminin, réponse sans e (avec s si pluriel)', 'sujet pluriel, réponse sans s (avec e si féminin)', 'sujet féminin pluriel, réponse sans e ni s'][k],
      reconnait: (d, r, n) => {
        for (const suf of ['', 'e', 's', 'es']) {
          if (r !== n(d.participe + suf)) continue;
          const f = d.sujet_genre === 'f'; const p = d.sujet_nombre === 'p';
          const aE = suf.includes('e'); const aS = suf.includes('s');
          if ((!f && aE) || (!p && aS)) return false; // marque en trop : non classée
          const manqueE = f && !aE; const manqueS = p && !aS;
          if (code === 'ACC-PCE-01') return manqueE && !manqueS;
          if (code === 'ACC-PCE-02') return !manqueE && manqueS;
          return manqueE && manqueS;
        }
        return false;
      }
    })),
    exemple: { type: 'saisie_libre', gabarit: 'saisie_texte', consigne: 'Écris le verbe au passé composé : Les filles sont (arriver)', acceptees: ['arrivées'], mauvaises: [['arrivés', 'ACC-PCE-01'], ['arrivée', 'ACC-PCE-02'], ['arrivé', 'ACC-PCE-03']], donnees: { modele: 'passe_compose_etre', participe: 'arrivé', sujet_genre: 'f', sujet_nombre: 'p' } }
  }
};

export const DETECTABLES = new Set(Object.values(MODELES).flatMap((m) => m.codes));
export const MODELE_DU_CODE = Object.fromEntries(Object.entries(MODELES).flatMap(([nom, m]) => m.codes.map((c) => [c, nom])));

// ---------- Validation du champ donnees ----------

function champValide(spec, v) {
  if (spec.type === 'entier') return estEntier(v) && v >= spec.min && v <= spec.max;
  if (spec.type === 'texte') return estTexte(v);
  if (spec.type === 'enum') return spec.valeurs.includes(v);
  return false;
}

// Retourne une liste de [code_regle, message]. Ne regarde que les données elles-mêmes.
export function validerChampsDonnees(donnees) {
  const r = [];
  if (donnees === null || typeof donnees !== 'object' || Array.isArray(donnees)) return [['V-DON-02', 'donnees : objet obligatoire']];
  const m = MODELES[donnees.modele];
  if (!m) return [['V-DON-02', `donnees.modele inconnu : ${donnees.modele} (modèles : ${Object.keys(MODELES).join(', ')})`]];
  for (const [nom, spec] of Object.entries(m.champs)) {
    if (!(nom in donnees)) { if (!spec.optionnel) r.push(['V-DON-03', `donnees.${nom} manquant (${spec.desc})`]); continue; }
    if (!champValide(spec, donnees[nom])) r.push(['V-DON-04', `donnees.${nom} invalide (${spec.desc})`]);
  }
  for (const k of Object.keys(donnees)) if (k !== 'modele' && !(k in m.champs)) r.push(['V-DON-05', `donnees.${k} : champ inconnu pour le modèle ${donnees.modele}`]);
  if (r.length === 0) for (const msg of m.valider(donnees)) r.push(['V-DON-06', `donnees : ${msg}`]);
  return r;
}

// ---------- Détection ----------

export function detecterTous(donnees, reponseNormalisee, tol) {
  const m = MODELES[donnees && donnees.modele];
  if (!m) return [];
  const n = (x) => normaliser(x, tol);
  return m.detecteurs.filter((d) => d.reconnait(donnees, reponseNormalisee, n)).map((d) => ({ code: d.code, fiabilite: d.fiabilite }));
}

// Classe une réponse à un exercice de type saisie_libre.
// Retour : { resultat: 'juste' | 'faux', code, source: 'declare' | 'auto' | null, fiabilite, compte_meme_erreur }
// options.rapide = true : tentative fausse en moins de 2 secondes (décision PM Q27) : exclue de toute détermination de cause, code nul.
export function classer(ex, reponse, options = {}) {
  const tol = ex.tolerances;
  const r = normaliser(reponse, tol);
  if ((ex.reponses_acceptees || []).some((a) => normaliser(a, tol) === r)) return { resultat: 'juste', code: null, source: null, fiabilite: null, compte_meme_erreur: false };
  if (options.rapide === true) return { resultat: 'faux', code: null, source: null, fiabilite: null, compte_meme_erreur: false };
  const dec = (ex.mauvaises_reponses || []).find((m) => normaliser(m.valeur, tol) === r);
  if (dec) return { resultat: 'faux', code: dec.erreur_type, source: 'declare', fiabilite: null, compte_meme_erreur: dec.erreur_type !== null };
  if (ex.donnees) {
    const trouves = detecterTous(ex.donnees, r, tol);
    if (trouves.length === 1) return { resultat: 'faux', code: trouves[0].code, source: 'auto', fiabilite: trouves[0].fiabilite, compte_meme_erreur: trouves[0].fiabilite === 'sur' };
  }
  return { resultat: 'faux', code: null, source: null, fiabilite: null, compte_meme_erreur: false };
}

// ---------- Cohérence des données avec la réponse acceptée ----------

// Retourne une liste de [code_regle, message].
export function validerDonnees(ex) {
  const out = [];
  if (ex.type === 'manipulation') return out;
  if (!ex.donnees) return [['V-DON-01', `donnees obligatoire pour un exercice de type ${ex.type} (code ${ex.code_ref} détectable)`]];
  const champs = validerChampsDonnees(ex.donnees);
  if (champs.length) return champs;
  const d = ex.donnees;
  const m = MODELES[d.modele];
  if (!m.codes.includes(ex.code_ref)) out.push(['V-DON-07', `modèle ${d.modele} incompatible avec code_ref ${ex.code_ref} (codes du modèle : ${m.codes.join(', ')})`]);
  for (const c of ex.expose || []) if (!m.codes.includes(c)) out.push(['V-DON-07', `expose contient ${c}, étranger au modèle ${d.modele}`]);
  const fig = ex.figure;
  if (fig && fig.type === 'bande_parts' && d.modele === 'fraction_coloriee' && (fig.n !== d.n || fig.p !== d.p)) out.push(['V-DON-08', 'figure.bande_parts ne correspond pas à donnees (n, p)']);
  if (fig && fig.type === 'demi_droite' && d.modele === 'point_demi_droite' && (fig.espaces !== d.espaces || fig.repere !== d.position)) out.push(['V-DON-08', 'figure.demi_droite ne correspond pas à donnees (espaces, position)']);
  const tol = ex.tolerances;
  const n = (x) => normaliser(x, tol);
  const juste = m.juste(d);
  const attendues = (m.formesJustes ? m.formesJustes(d) : [juste]).map(n);
  const vraie = frac(juste);
  const parValeur = ['fraction_coloriee', 'point_demi_droite', 'plus_grande_fraction', 'operation_fractions'].includes(d.modele);
  const conforme = (a) => attendues.includes(n(a)) || (parValeur && vraie && frac(n(a)) && memeValeur(frac(n(a)), vraie));
  if (ex.type === 'saisie_libre' && Array.isArray(ex.reponses_acceptees) && d.modele !== 'comparaison_a_un') {
    for (const a of ex.reponses_acceptees) if (!conforme(a)) out.push(['V-DON-09', `réponse acceptée « ${a} » incohérente avec donnees (réponse calculée : ${juste})`]);
    if (!ex.reponses_acceptees.some(conforme)) out.push(['V-DON-09', `aucune réponse acceptée ne correspond à la réponse calculée (${juste})`]);
  }
  if (ex.type === 'qcm' && Array.isArray(ex.choix)) {
    const bon = ex.choix.find((c) => c.correct);
    if (bon && d.modele === 'comparaison_a_un') {
      const mot = { plus_petit: 'petit', egal: 'egal', plus_grand: 'grand' }[juste];
      if (!n(bon.texte).includes(mot)) out.push(['V-DON-09', `choix correct incohérent avec donnees (attendu : ${juste})`]);
    } else if (bon && !conforme(bon.texte)) out.push(['V-DON-09', `choix correct « ${bon.texte} » incohérent avec donnees (réponse calculée : ${juste})`]);
  }
  if (ex.type === 'vrai_faux' && d.modele === 'comparaison_a_un') {
    if (!d.affirme) out.push(['V-DON-03', 'donnees.affirme obligatoire pour un vrai/faux (ce que dit l\'affirmation)']);
    else if (ex.reponse_attendue !== (d.affirme === juste)) out.push(['V-DON-09', `reponse_attendue incohérente : l'affirmation « ${d.affirme} » est ${d.affirme === juste ? 'vraie' : 'fausse'} pour ${d.numerateur}/${d.denominateur}`]);
  }
  if (ex.type === 'vrai_faux' && d.modele !== 'comparaison_a_un') out.push(['V-DON-07', `le modèle ${d.modele} ne s'emploie pas en vrai/faux (seul comparaison_a_un le permet)`]);
  return out;
}

// ---------- Contrôle des réponses déclarées contre les détecteurs ----------
// Retourne une liste de [code_regle, message, gravite] ; gravite 'erreur' ou 'avertissement'.
export function controlerDetection(ex) {
  const out = [];
  if (ex.type === 'manipulation' || !ex.donnees || validerChampsDonnees(ex.donnees).length) return out;
  const tol = ex.tolerances;
  const n = (x) => normaliser(x, tol);
  const m = MODELES[ex.donnees.modele];
  const reconnus = (rep) => detecterTous(ex.donnees, n(rep), tol);

  // La bonne réponse ne doit déclencher aucun détecteur (sinon exercice à rejeter)
  let bonnes = [];
  if (ex.type === 'saisie_libre') bonnes = ex.reponses_acceptees || [];
  else if (ex.type === 'qcm') bonnes = (ex.choix || []).filter((c) => c.correct).map((c) => c.texte);
  else if (ex.type === 'vrai_faux') bonnes = [ex.reponse_attendue === true ? 'vrai' : 'faux'];
  for (const b of bonnes) {
    const t = reconnus(b);
    if (t.length) out.push(['V-DET-03', `la bonne réponse « ${b} » est reconnue comme une erreur (${t.map((x) => x.code).join(', ')}) : exercice à rejeter`, 'erreur']);
  }
  // Mauvaises réponses déclarées
  let fausses = [];
  if (ex.type === 'saisie_libre') fausses = (ex.mauvaises_reponses || []).filter((x) => x && typeof x.valeur === 'string').map((x) => [x.valeur, x.erreur_type]);
  else if (ex.type === 'qcm') fausses = (ex.choix || []).filter((c) => !c.correct).map((c) => [c.texte, c.erreur_type]);
  else if (ex.type === 'vrai_faux') fausses = [[ex.reponse_attendue === true ? 'faux' : 'vrai', ex.erreur_type_si_erreur]];
  for (const [val, code] of fausses) {
    const t = reconnus(val).map((x) => x.code);
    if (code !== null && code !== undefined) {
      if (!m.codes.includes(code)) continue; // déjà signalé ailleurs
      if (!t.includes(code)) out.push(['V-DET-01', `la réponse « ${val} » est déclarée ${code} mais le détecteur de ${code} ne la reconnaît pas (règle : ${m.detecteurs.find((x) => x.code === code).regle})`, 'erreur']);
      else if (t.length > 1) out.push(['V-DET-02', `la réponse « ${val} » est reconnue par plusieurs détecteurs (${t.join(', ')}) : signatures non exclusives`, 'erreur']);
    } else if (t.length) {
      out.push(['V-DET-04', `la réponse « ${val} » est déclarée sans code mais reconnue comme ${t.join(', ')}`, 'avertissement']);
    }
  }
  return out;
}
