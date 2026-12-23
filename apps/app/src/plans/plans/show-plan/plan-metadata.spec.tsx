import { useCurrentCollectivite } from '@tet/api/collectivites';
import { Plan } from '@tet/domain/plans';
import { render, screen } from '@testing-library/react';
import { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { useListPlanTypes } from '../use-list-plan-types';
import { PlanMetadata } from './plan-metadata';

vi.mock('@tet/api/collectivites', () => ({
  useCurrentCollectivite: vi.fn(),
}));

vi.mock('../use-list-plan-types', () => ({
  useListPlanTypes: (): ReturnType<typeof useListPlanTypes> => ({
    data: [],
    options: [],
    isLoading: false,
  }),
}));

vi.mock('../use-plan-creation-capabilities', () => ({
  usePlanCreationCapabilities: () => ({
    canCreateType: () => true,
    getDisabledReason: () => undefined,
  }),
}));

vi.mock('./plan-calendar.inline-editable-field', () => ({
  PlanCalendarInlineEditableField: () => null,
}));

vi.mock('@/app/collectivites/tags/personne-tag.dropdown', () => ({
  default: () => null,
}));

vi.mock('../components/france-icon.svg', () => ({
  default: () => null,
}));

vi.mock('@tet/ui', async (importActual) => {
  const actual = await importActual<typeof import('@tet/ui')>();
  const { createElement } = await import('react');
  return {
    ...actual,
    Tooltip: ({ label, children }: { label: string; children: ReactNode }) =>
      createElement(
        'span',
        null,
        createElement('span', { role: 'tooltip' }, label),
        children
      ),
  };
});

const mockedUseCurrentCollectivite = vi.mocked(useCurrentCollectivite);

const planWithOneBudgetedFicheOutOfThree = {
  id: 1,
  collectiviteId: 10,
  type: null,
  axes: [
    { depth: 0, fiches: [10] },
    { depth: 1, fiches: [20] },
    { depth: 2, fiches: [20] },
  ],
  pilotes: [],
  referents: [],
  totalFiches: 3,
  budget: {
    investissement: {
      HT: { budgetReel: { total: 200, nbFiches: 1 } },
    },
  },
} as unknown as Plan;

const renderPlanMetadata = ({
  canReadFichesRestreintes,
  actionsCount,
  sousActionsCount,
}: {
  canReadFichesRestreintes: boolean;
  actionsCount?: number;
  sousActionsCount?: number;
}) => {
  mockedUseCurrentCollectivite.mockReturnValue({
    hasCollectivitePermission: () => canReadFichesRestreintes,
  } as unknown as ReturnType<typeof useCurrentCollectivite>);

  render(
    <PlanMetadata
      plan={planWithOneBudgetedFicheOutOfThree}
      actionsCount={actionsCount}
      sousActionsCount={sousActionsCount}
      isReadOnly
      updatePlan={vi.fn()}
    />
  );
};

const getBudgetTooltips = () =>
  screen.getAllByRole('tooltip').map((tooltip) => tooltip.textContent);

const budgetCalculInfo =
  "Le budget total tient compte de 1/3 des fiches du plan.\nUne sous-action ne compte que si elle est directement rattachée au plan ou à l'un de ses axes.\nLes fiches sans budget dépensé HT renseigné sont exclues du calcul.";

describe('PlanMetadata', () => {
  it("distingue les actions des sous-actions dans l'en-tête du plan", () => {
    renderPlanMetadata({
      canReadFichesRestreintes: true,
      actionsCount: 1,
      sousActionsCount: 4,
    });

    expect(screen.getByText('Action :').parentElement?.textContent).toBe(
      'Action : 1'
    );
    expect(screen.getByText('Sous-actions :').parentElement?.textContent).toBe(
      'Sous-actions : 4'
    );
  });

  it('compte chaque action une seule fois en attendant les statistiques du plan', () => {
    renderPlanMetadata({ canReadFichesRestreintes: true });

    expect(screen.getByText('Actions :').parentElement?.textContent).toBe(
      'Actions : 2'
    );
    expect(screen.queryByText(/^Sous-actions? :/)).toBeNull();
  });

  it("précise au non-membre que les actions en accès restreint sont exclues des budgets, y compris quand aucun budget n'est visible", () => {
    renderPlanMetadata({ canReadFichesRestreintes: false });
    expect(getBudgetTooltips()).toEqual([
      `${budgetCalculInfo}\nLes fiches en accès restreint sont également exclues.`,
      "Aucun budget dépensé HT n'est visible pour le moment.\nLes actions en accès restreint ne sont pas incluses.",
    ]);
  });

  it("n'évoque pas les actions en accès restreint pour qui peut les lire", () => {
    renderPlanMetadata({ canReadFichesRestreintes: true });
    expect(getBudgetTooltips()).toEqual([
      budgetCalculInfo,
      'Complétez les budgets dépensés HT dans les actions pour voir le total ici.',
    ]);
  });
});
