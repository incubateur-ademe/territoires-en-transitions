'use client';

import { Card } from '@tet/ui';
import classNames from 'classnames';
import { useEffect, useState } from 'react';
import {
  ficheCollectiviteSommaireLabels,
  type FicheCollectiviteSection,
} from './fiche-collectivite-sections.utils';

const BANDE_SECTION_ACTIVE = '-160px 0px -55% 0px';

export const FicheCollectiviteSommaire = ({
  sections,
  className,
}: {
  sections: FicheCollectiviteSection[];
  className?: string;
}) => {
  const [active, setActive] = useState(sections[0]);

  useEffect(() => {
    const visibles = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting) visibles.add(target.id);
          else visibles.delete(target.id);
        }
        const premiere = sections.find((section) => visibles.has(section));
        if (premiere) setActive(premiere);
      },
      { rootMargin: BANDE_SECTION_ACTIVE }
    );
    for (const section of sections) {
      const element = document.getElementById(section);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, [sections]);

  return (
    <Card
      className={classNames('p-4 gap-2 font-normal', className)}
      dataTest="fiche-collectivite.sommaire"
    >
      <nav aria-labelledby="fiche-collectivite-sommaire-titre">
        <p
          id="fiche-collectivite-sommaire-titre"
          className="mb-1 text-xs font-bold uppercase text-grey-7"
        >
          Sommaire
        </p>
        <ul className="m-0 p-0 list-none flex flex-col gap-1">
          {sections.map((section) => (
            <li key={section} className="m-0 p-0">
              <a
                href={`#${section}`}
                aria-current={section === active ? 'location' : undefined}
                onClick={() => setActive(section)}
                className={classNames(
                  'block bg-none after:hidden rounded-r px-3 py-1.5 text-sm border-l-2 transition-colors',
                  section === active
                    ? 'border-primary-9 bg-primary-1 font-bold text-primary-9'
                    : 'border-transparent text-primary-8 hover:bg-primary-1'
                )}
              >
                {ficheCollectiviteSommaireLabels[section]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </Card>
  );
};
