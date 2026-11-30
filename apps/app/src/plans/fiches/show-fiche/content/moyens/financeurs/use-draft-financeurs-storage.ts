import { useUser } from '@tet/api/users';
import useLocalStorage from 'react-use/lib/useLocalStorage';
import type { DraftFinanceurRowFormValues } from './types';
import { draftFinanceurRowFormSchema } from './types';

const STORAGE_KEY_PREFIX = 'tet_financeurs_draft';

export type DraftFinanceursRecord = Record<string, DraftFinanceurRowFormValues>;

// Par utilisateur : sur un poste partagé, le compte suivant ne doit pas
// retrouver les montants saisis sur une fiche qu'il n'a pas le droit de lire.
const getStorageKey = (userId: string, ficheId: number): string => {
  return `${STORAGE_KEY_PREFIX}_${userId}_${ficheId}`;
};

/** Supprime tous les brouillons de financeurs du navigateur (déconnexion). */
export function clearDraftFinanceursStorage(): void {
  try {
    const keys = Object.keys(window.localStorage).filter((key) =>
      key.startsWith(STORAGE_KEY_PREFIX)
    );
    for (const key of keys) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // stockage indisponible (navigation privée…) : rien à purger
  }
}

function deserializeDraftFinanceurs(stored: string): DraftFinanceursRecord {
  try {
    const parsed = JSON.parse(stored);
    if (
      parsed === null ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed)
    ) {
      return {};
    }
    const record: DraftFinanceursRecord = {};
    for (const [key, item] of Object.entries(parsed)) {
      const result = draftFinanceurRowFormSchema.safeParse(item);
      if (result.success && result.data.draftId === key) {
        record[key] = result.data;
      }
    }
    return record;
  } catch {
    return {};
  }
}

export const useDraftFinanceursStorage = (ficheId: number) => {
  const { id: userId } = useUser();
  const key = getStorageKey(userId, ficheId);
  const [record, setRecord] = useLocalStorage<DraftFinanceursRecord>(key, {}, {
    raw: false,
    serializer: (value) => JSON.stringify(value),
    deserializer: deserializeDraftFinanceurs,
  });

  return [record ?? {}, setRecord] as const;
};
