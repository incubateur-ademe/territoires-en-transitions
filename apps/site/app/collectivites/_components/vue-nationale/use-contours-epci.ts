import {
  CONTOURS_EPCI_FICHIER,
  type VueNationaleContoursEpci,
} from '@tet/domain/demarches';
import { useQuery } from '@tanstack/react-query';

const fetchContoursEpci = async (): Promise<VueNationaleContoursEpci> => {
  const response = await fetch(`/${CONTOURS_EPCI_FICHIER}`);
  if (!response.ok) {
    throw new Error(`Contours des EPCI : HTTP ${response.status}`);
  }
  return response.json();
};

export const useContoursEpci = (enabled: boolean) =>
  useQuery({
    queryKey: ['site-contours-epci', CONTOURS_EPCI_FICHIER],
    queryFn: fetchContoursEpci,
    staleTime: Infinity,
    gcTime: Infinity,
    enabled,
  });
