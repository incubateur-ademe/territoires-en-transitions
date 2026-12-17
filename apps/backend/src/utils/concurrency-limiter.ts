/**
 * Plafond d'appels simultanés. Une place libérée passe directement au premier
 * en attente, sans repasser par le compteur : aucun nouvel appelant ne peut
 * s'intercaler et dépasser la limite.
 */
export class ConcurrencyLimiter {
  private active = 0;
  private readonly waiting: Array<() => void> = [];

  constructor(private readonly limit: number) {
    // Une limite absente ou nulle ne laisserait passer aucun appel, sans erreur.
    if (!Number.isInteger(limit) || limit < 1) {
      throw new Error(`Limite d'appels simultanés invalide : ${limit}`);
    }
  }

  async run<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    signal?.throwIfAborted();
    if (this.active < this.limit) {
      this.active += 1;
    } else {
      await new Promise<void>((resolve, reject) => {
        const resume = () => {
          signal?.removeEventListener('abort', cancel);
          resolve();
        };
        const cancel = () => {
          this.waiting.splice(this.waiting.indexOf(resume), 1);
          reject(signal?.reason);
        };
        this.waiting.push(resume);
        signal?.addEventListener('abort', cancel, { once: true });
      });
    }
    try {
      // Annulé après le transfert de la place, on la passe au suivant.
      signal?.throwIfAborted();
      return await task();
    } finally {
      const next = this.waiting.shift();
      if (next) {
        next();
      } else {
        this.active -= 1;
      }
    }
  }
}
