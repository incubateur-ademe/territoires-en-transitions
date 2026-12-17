'use client';

import type { VueNationaleEmprise } from '@tet/domain/demarches';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { CadrageCarte } from './vue-nationale-carte.cadrage';
import { projeter } from './vue-nationale-carte.projection';

const ECART_TERRITOIRE = 12;
const MARGE_BORD = 8;
const PLACE_CONTROLES = 58;

type Props = {
  cadrage: CadrageCarte;
  emprise: VueNationaleEmprise;
  children: ReactNode;
};

export const VueNationaleCarteAncrage = ({
  cadrage,
  emprise,
  children,
}: Props) => {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const ancre = projeter([(emprise.ouest + emprise.est) / 2, emprise.nord]);

    const placer = () => {
      const element = ref.current;
      if (!element) return;
      const point = cadrage.versEcran(ancre);
      if (!point) {
        element.style.visibility = 'hidden';
        return;
      }
      const taille = cadrage.getTaille();
      element.style.maxWidth = `${
        taille.largeur - MARGE_BORD - PLACE_CONTROLES
      }px`;
      const { offsetWidth: largeur, offsetHeight: hauteur } = element;
      const x = Math.max(
        MARGE_BORD,
        Math.min(
          point.x - largeur / 2,
          taille.largeur - largeur - PLACE_CONTROLES
        )
      );
      const y = Math.max(MARGE_BORD, point.y - ECART_TERRITOIRE - hauteur);
      const visible =
        point.x >= 0 &&
        point.x <= taille.largeur &&
        point.y >= 0 &&
        point.y <= taille.hauteur;
      element.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      element.style.visibility = visible ? 'visible' : 'hidden';
    };

    placer();
    return cadrage.abonner(placer);
  }, [cadrage, emprise]);

  return (
    <div ref={ref} className="absolute top-0 left-0 z-[1000] invisible">
      {children}
    </div>
  );
};
