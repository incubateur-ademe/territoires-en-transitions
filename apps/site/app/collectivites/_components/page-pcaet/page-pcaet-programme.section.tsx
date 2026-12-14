'use client';

import type { PagePcaetFiche, PagePcaetProgramme } from '@tet/domain/demarches';
import { Card } from '@tet/ui';
import { FicheCarte, PlansContenu } from '@tet/views';

export const PagePcaetProgrammeSection = ({
  programme,
}: {
  programme: PagePcaetProgramme;
}) => (
  <Card dataTest="pcaet-public.programme" className="font-normal">
    <div>
      <h2 className="mb-1 text-lg text-primary-9">Programme d’actions</h2>
      <p className="mb-0 text-sm text-grey-7">
        Consultez le programme d’actions rattaché à ce PCAET.
      </p>
    </div>
    <PlansContenu<PagePcaetFiche>
      plans={programme.plans}
      emptyTitle="Aucun programme d’actions n’est rattaché à ce PCAET."
      dataTestPrefix="pcaet-public.programme"
      axesRepliables
      renderFiches={(fiches, plan) => (
        <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 lg:grid-cols-3">
          {fiches.map((fiche) => (
            <li key={fiche.id} className="m-0 p-0">
              <FicheCarte
                fiche={fiche}
                planNom={plan.nom ?? undefined}
                dataTest={`pcaet-public.programme.fiche-${fiche.id}`}
              />
            </li>
          ))}
        </ul>
      )}
    />
  </Card>
);
