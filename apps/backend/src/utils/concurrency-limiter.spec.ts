import { describe, expect, it } from 'vitest';
import { ConcurrencyLimiter } from './concurrency-limiter';

const tick = () => new Promise((resolve) => setTimeout(resolve, 1));

describe('ConcurrencyLimiter', () => {
  it('ne dépasse jamais la limite, même quand une place se libère', async () => {
    const limiter = new ConcurrencyLimiter(2);
    let active = 0;
    let peak = 0;
    const task = async () => {
      active += 1;
      peak = Math.max(peak, active);
      await tick();
      active -= 1;
    };

    await Promise.all(Array.from({ length: 10 }, () => limiter.run(task)));

    expect(peak).toBe(2);
  });

  it("transmet la place si l'annulation arrive juste après son attribution", async () => {
    const limiter = new ConcurrencyLimiter(1);
    const controller = new AbortController();
    const first = limiter.run(async () => 'première');
    const waiting = limiter.run(async () => 'annulée', controller.signal);
    const next = limiter.run(async () => 'suite');

    await Promise.resolve();
    controller.abort(new Error('annulée'));
    await first;
    await expect(waiting).rejects.toThrow('annulée');
    await expect(next).resolves.toBe('suite');
  });

  it('libère la place quand la tâche échoue', async () => {
    const limiter = new ConcurrencyLimiter(1);

    await expect(
      limiter.run(async () => {
        throw new Error('échec');
      })
    ).rejects.toThrow('échec');
    await expect(limiter.run(async () => 'suite')).resolves.toBe('suite');
  });

  it.each([undefined, 0, 1.5, Number.NaN])(
    'refuse une limite invalide (%s) plutôt que de bloquer tous les appels',
    (limit) => {
      expect(() => new ConcurrencyLimiter(limit as number)).toThrow(
        "Limite d'appels simultanés invalide"
      );
    }
  );
});
