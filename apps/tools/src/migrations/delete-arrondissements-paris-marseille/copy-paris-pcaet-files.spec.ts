import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import {
  copyParisPcaetFiles,
  type PcaetFile,
} from './copy-paris-pcaet-files.mts';

const file: PcaetFile = {
  source_bucket: 'arrondissement',
  target_bucket: 'ville',
  name: 'hash',
  filename: 'plan.pdf',
  size: '6',
  target_exists: false,
};

function fixture() {
  const blobs = new Map<string, Blob>([
    ['arrondissement/hash', new Blob(['source'])],
  ]);
  const download = vi.fn(async (bucket: string, name: string) => {
    const data = blobs.get(`${bucket}/${name}`);
    return data
      ? { data, error: null }
      : { data: null, error: new Error('Absent') };
  });
  const upload = vi.fn(
    async (
      bucket: string,
      name: string,
      blob: Blob,
      options: { upsert: boolean }
    ) => {
      const key = `${bucket}/${name}`;
      if (blobs.has(key) && !options.upsert)
        return { error: new Error('Existe déjà') };
      blobs.set(key, blob);
      return { error: null };
    }
  );
  const storage = {
    from: (bucket: string) => ({
      download: (name: string) => download(bucket, name),
      upload: (name: string, blob: Blob, options: { upsert: boolean }) =>
        upload(bucket, name, blob, options),
    }),
  } as unknown as SupabaseClient['storage'];
  return { blobs, download, upload, storage };
}

describe('Copie des pièces du PCAET', () => {
  it('ne contacte pas Storage pendant un inventaire', async () => {
    const f = fixture();
    expect(await copyParisPcaetFiles([file], f.storage, false)).toBe(0);
    expect(f.download).not.toHaveBeenCalled();
    expect(f.upload).not.toHaveBeenCalled();
  });

  it('copie, relit les octets et conserve la source ; un rejeu vérifie la copie existante', async () => {
    const f = fixture();
    expect(await copyParisPcaetFiles([file], f.storage, true)).toBe(1);
    expect(await f.blobs.get('ville/hash')?.text()).toBe('source');
    expect(await f.blobs.get('arrondissement/hash')?.text()).toBe('source');
    expect(
      await copyParisPcaetFiles(
        [{ ...file, target_exists: true }],
        f.storage,
        true
      )
    ).toBe(0);
    expect(f.upload).toHaveBeenCalledTimes(1);
  });

  it('refuse une destination de même taille mais de contenu différent, sans écrasement', async () => {
    const f = fixture();
    f.blobs.set('ville/hash', new Blob(['autres']));
    await expect(
      copyParisPcaetFiles([{ ...file, target_exists: true }], f.storage, true)
    ).rejects.toThrow('Contenu différent');
    expect(await f.blobs.get('ville/hash')?.text()).toBe('autres');
    expect(f.upload).not.toHaveBeenCalled();
  });

  it("refuse une source modifiée depuis l'inventaire", async () => {
    const f = fixture();
    f.blobs.set('arrondissement/hash', new Blob(['modifiée']));
    await expect(copyParisPcaetFiles([file], f.storage, true)).rejects.toThrow(
      'taille du fichier source a changé'
    );
    expect(f.blobs.has('ville/hash')).toBe(false);
  });

  it("ne remplace pas un fichier apparu après l'inventaire", async () => {
    const f = fixture();
    f.blobs.set('ville/hash', new Blob(['concurrent']));
    await expect(copyParisPcaetFiles([file], f.storage, true)).rejects.toThrow(
      'Copie impossible'
    );
    expect(await f.blobs.get('ville/hash')?.text()).toBe('concurrent');
  });

  it('détecte une copie altérée lors de sa relecture', async () => {
    const f = fixture();
    f.upload.mockImplementationOnce(async () => {
      f.blobs.set('ville/hash', new Blob(['autres']));
      return { error: null };
    });
    await expect(copyParisPcaetFiles([file], f.storage, true)).rejects.toThrow(
      'Contenu différent'
    );
    expect(await f.blobs.get('arrondissement/hash')?.text()).toBe('source');
  });
});
