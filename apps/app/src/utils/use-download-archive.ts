import { appLabels } from '@/app/labels/catalog';
import { isAbortError } from '@/app/utils/is-abort-error';
import { saveBlob } from '@/app/utils/save-blob';
import {
  ApiError,
  useApiClient,
  type JSONValue,
} from '@/app/utils/use-api-client';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

export type DownloadArchive =
  | { status: 'idle'; download: () => void }
  | { status: 'downloading'; cancel: () => void };

/**
 * Télécharge une archive servie en flux par le backend, avec son nom lu dans
 * `Content-Disposition`. Annulable : l'assemblage d'un gros zip peut durer, et
 * quitter la page interrompt la requête.
 */
export const useDownloadArchive = ({
  mutationKey,
  route,
  params,
  method = 'GET',
  errorKeysByStatus,
  onSaved,
  onSettled,
}: {
  mutationKey: readonly unknown[];
  route: string;
  /** En paramètres de requête pour un GET, en corps JSON pour un POST. */
  params?: Record<string, JSONValue>;
  /** POST quand les paramètres ne tiennent pas dans l'URL (tableaux, filtres). */
  method?: 'GET' | 'POST';
  /**
   * Le code d'erreur (`appLabels.erreursApi`) d'un statut HTTP, pour qu'un
   * refus attendu dise sa cause plutôt que le message générique.
   */
  errorKeysByStatus?: Partial<Record<number, string>>;
  /** Appelé une fois le fichier enregistré ; ni en échec, ni sur annulation. */
  onSaved?: () => void;
  /** Appelé à la fin du téléchargement, qu'il ait abouti ou non. */
  onSettled?: () => void;
}): DownloadArchive => {
  const apiClient = useApiClient();
  const abortController = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      abortController.current?.abort();
    },
    []
  );

  const { mutate, isPending } = useMutation({
    mutationKey,

    networkMode: 'always',

    /** `true` si le fichier a été enregistré, `false` si l'envoi a été annulé. */
    mutationFn: async (): Promise<boolean> => {
      const controller = new AbortController();
      abortController.current = controller;

      try {
        const { blob, filename } = await apiClient.getAsBlob(
          { route, params, signal: controller.signal },
          method
        );

        if (!filename) {
          throw new Error(
            'Archive received without a Content-Disposition name'
          );
        }
        await saveBlob(blob, filename);
        return true;
      } catch (error) {
        if (isAbortError(error)) {
          return false;
        }
        const errorKey =
          error instanceof ApiError
            ? errorKeysByStatus?.[error.statusCode]
            : undefined;
        // Lu par le toast des mutations, comme le `data.errorKey` de tRPC.
        throw errorKey && error instanceof ApiError
          ? Object.assign(error, { data: { errorKey } })
          : error;
      } finally {
        if (abortController.current === controller) {
          abortController.current = null;
        }
      }
    },

    onSuccess: (saved) => {
      if (saved) {
        onSaved?.();
      }
    },

    onSettled,

    meta: {
      error: appLabels.telechargementFichierErreur,
    },
  });

  if (isPending) {
    return {
      status: 'downloading',
      cancel: () => abortController.current?.abort(),
    };
  }

  return { status: 'idle', download: () => mutate() };
};
