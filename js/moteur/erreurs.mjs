// Erreur du moteur : mauvais usage (appel hors règle). Jamais utilisée pour une réponse fausse de l'enfant.
export class ErreurMoteur extends Error {
  constructor(code, message) { super(message); this.name = 'ErreurMoteur'; this.code = code; }
}
export const exiger = (cond, code, message) => { if (!cond) throw new ErreurMoteur(code, message); };
