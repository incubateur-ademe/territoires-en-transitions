import { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { action } from 'storybook/actions';
import { expect, fn, waitFor, within } from 'storybook/test';
import { StoryWrapper } from '../../storybook/story.wrapper';
import { BadgeFilters, FilterCategory, FilterValueWithLabel } from './index';

/** Filtres dont la valeur est aussi le libellé */
const toFilters = (...labels: string[]): FilterValueWithLabel[] =>
  labels.map((label) => ({ value: label, label }));

// Define typed category keys for better type safety
type TaskFilterKeys = 'status' | 'priority' | 'category' | 'assignee';

const meta: Meta<typeof BadgeFilters> = {
  component: BadgeFilters,
  title: 'Design System/BadgesFilters',
  parameters: {
    docs: {
      description: {
        component:
          'A component that displays filter chips organized by categories. Each category shows its title and the selected filter values as removable chips. The component is generic and supports typed category keys for better type safety.',
      },
    },
  },
  decorators: [(story) => <div className="p-4 max-w-4xl">{story()}</div>],
};

export default meta;

type Story = StoryObj<typeof BadgeFilters>;

// Sample data for stories with generic typing
const sampleFilterCategories: FilterCategory<TaskFilterKeys>[] = [
  {
    key: 'status',
    title: 'Statut',
    selectedFilters: toFilters('En cours', 'Terminé', 'En attente'),
  },
  {
    key: 'priority',
    title: 'Priorité',
    selectedFilters: toFilters('Haute', 'Moyenne'),
  },
  {
    key: 'category',
    title: 'Catégorie',
    selectedFilters: toFilters('Développement', 'Design', 'Marketing'),
  },
  {
    key: 'assignee',
    title: 'Sans pilote',
    selectedFilters: [],
    onlyShowCategory: true,
    readonly: true,
  },
];

// Interactive story with state management
const InteractiveBadgeFilters = () => {
  const [filterCategories, setFilterCategories] = useState<
    FilterCategory<TaskFilterKeys>[]
  >(sampleFilterCategories);

  const handleDeleteFilterValue = (
    categoryKey: TaskFilterKeys,
    valueToDelete: string
  ) => {
    setFilterCategories((prev) =>
      prev
        .map((category) =>
          category.key === categoryKey
            ? {
                ...category,
                selectedFilters: category.selectedFilters.filter(
                  (f) => f.value !== valueToDelete
                ),
              }
            : category
        )
        .filter(
          (category) =>
            category.onlyShowCategory || category.selectedFilters.length > 0
        )
    );
    action('onDeleteFilterValue')(categoryKey, valueToDelete);
  };

  const handleDeleteFilterCategory = (
    categoryKey: TaskFilterKeys | TaskFilterKeys[]
  ) => {
    setFilterCategories((prev) =>
      prev.filter((category) => {
        if (Array.isArray(categoryKey)) {
          return !categoryKey.includes(category.key as TaskFilterKeys);
        }
        return category.key !== categoryKey;
      })
    );
    action('onDeleteFilterCategory')(categoryKey);
  };

  const handleClearAllFilters = () => {
    const filteredCategories = filterCategories.filter(
      (category) => category.readonly
    );
    setFilterCategories(filteredCategories);
    action('onClearAllFilters')();
  };

  return (
    <StoryWrapper
      title="Interactive BadgeFilters (Typed)"
      description="Try clicking on individual filter values or category close buttons to see the component in action. This example uses typed category keys for better type safety."
    >
      <>
        <BadgeFilters<TaskFilterKeys>
          maxDisplayedCategoriesCount={2}
          filterCategories={filterCategories}
          onDeleteFilterValue={({ categoryKey, valueToDelete }) =>
            handleDeleteFilterValue(
              categoryKey as TaskFilterKeys,
              valueToDelete
            )
          }
          onDeleteFilterCategory={handleDeleteFilterCategory}
          onClearAllFilters={handleClearAllFilters}
        />
        {filterCategories.length === 0 && (
          <p className="text-sm text-gray-500 italic">
            All filters have been cleared. Refresh the page to see the filters
            again.
          </p>
        )}
      </>
    </StoryWrapper>
  );
};

export const Interactive: Story = {
  render: () => <InteractiveBadgeFilters />,
  play: async ({ canvas, userEvent }) => {
    await expect(
      canvas.getByRole('button', { name: 'Voir les autres filtres (+2)' })
    ).toHaveTextContent('+2');

    await userEvent.click(
      canvas.getByRole('button', { name: 'Supprimer tous les filtres' })
    );

    await expect(canvas.getByText('Sans pilote')).toBeVisible();
    await expect(
      canvas.queryByRole('button', { name: /Voir les autres filtres/ })
    ).not.toBeInTheDocument();
  },
  parameters: {
    docs: {
      description: {
        story:
          'This is an interactive example where you can actually remove filters and see the component update in real-time. It uses typed category keys for better type safety.',
      },
    },
  },
};

export const ReadonlyCollapsed: Story = {
  args: {
    maxDisplayedCategoriesCount: 1,
    onDeleteFilterValue: fn(),
    filterCategories: [
      {
        key: 'pilotes',
        title: 'Personne pilote',
        selectedFilters: toFilters('Camille Martin'),
        readonly: true,
      },
      {
        key: 'plans',
        title: 'Plans',
        selectedFilters: toFilters(
          'Plan climat',
          'Plan mobilité',
          'Plan biodiversité'
        ),
        readonly: true,
      },
      {
        key: 'statuts',
        title: 'Statut',
        selectedFilters: toFilters('Bloqué', 'En pause', 'En retard'),
        readonly: true,
      },
    ],
  },
  play: async ({ canvas, canvasElement, userEvent, step }) => {
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole('button', {
      name: 'Voir les autres filtres (+2)',
    });

    await expect(trigger).toHaveTextContent('+2');
    await expect(canvas.getByText('Personne pilote')).toBeVisible();
    await expect(body.queryByText('Plans')).not.toBeInTheDocument();
    await expect(body.queryByText('Statut')).not.toBeInTheDocument();

    await step('Consulter les filtres masqués au survol', async () => {
      await userEvent.hover(trigger);
      const tooltip = within(await body.findByRole('tooltip'));
      await expect(tooltip.getByText('Plans')).toBeVisible();
      await expect(tooltip.getByText('Statut')).toBeVisible();
      await expect(tooltip.getByText('Plan mobilité')).toBeVisible();
      await expect(tooltip.queryByRole('button')).not.toBeInTheDocument();

      await userEvent.unhover(trigger);
      await userEvent.keyboard('{Escape}');
      await waitFor(() =>
        expect(body.queryByRole('tooltip')).not.toBeInTheDocument()
      );
    });

    await step('Consulter les filtres masqués au clavier', async () => {
      await userEvent.tab();
      await expect(trigger).toHaveFocus();
      await expect(await body.findByRole('tooltip')).toHaveTextContent(
        'Plan climat'
      );

      await userEvent.keyboard('{Escape}');
      await waitFor(() =>
        expect(body.queryByRole('tooltip')).not.toBeInTheDocument()
      );
    });
  },
};

export const NonInteractiveExamples: Story = {
  render: () => (
    <div className="flex flex-col gap-8">
      <StoryWrapper
        title="One Category"
        description="A single category with one filter value. Only the filter close button is shown."
      >
        <BadgeFilters<TaskFilterKeys>
          filterCategories={[
            {
              key: 'priority',
              title: 'Priority',
              selectedFilters: toFilters('High'),
            },
          ]}
          onDeleteFilterValue={action('onDeleteFilterValue')}
          onDeleteFilterCategory={action('onDeleteFilterCategory')}
          onClearAllFilters={action('onClearAllFilters')}
        />
      </StoryWrapper>

      <StoryWrapper
        title="Multiple Categories"
        description="Multiple categories with filter values."
      >
        <BadgeFilters<TaskFilterKeys>
          filterCategories={[
            {
              key: 'priority',
              title: 'Priority',
              selectedFilters: toFilters('High', 'Low'),
            },
            {
              key: 'status',
              title: 'Status',
              selectedFilters: toFilters('En cours', 'En attente'),
            },
          ]}
          onDeleteFilterValue={action('onDeleteFilterValue')}
          onDeleteFilterCategory={action('onDeleteFilterCategory')}
          onClearAllFilters={action('onClearAllFilters')}
        />
      </StoryWrapper>

      <StoryWrapper
        title="Only Categories Without Value"
        description="Categories are shown as single category filter, but none have any filter values."
      >
        <BadgeFilters
          filterCategories={[
            {
              key: 'noStatus',
              title: 'Sans statut',
              selectedFilters: [],
              onlyShowCategory: true,
            },
            {
              key: 'noPriority',
              title: 'Sans priorité',
              selectedFilters: [],
              onlyShowCategory: true,
            },
          ]}
          onDeleteFilterValue={action('onDeleteFilterValue')}
          onDeleteFilterCategory={action('onDeleteFilterCategory')}
          onClearAllFilters={action('onClearAllFilters')}
        />
      </StoryWrapper>

      <StoryWrapper
        title="Without category delete"
        description="No close button on categories"
      >
        <BadgeFilters<TaskFilterKeys>
          filterCategories={[
            {
              key: 'priority',
              title: 'Priority',
              selectedFilters: toFilters('High', 'Low'),
            },
            {
              key: 'status',
              title: 'Status',
              selectedFilters: toFilters('En cours', 'En attente'),
            },
          ]}
          onDeleteFilterValue={action('onDeleteFilterValue')}
          onClearAllFilters={action('onClearAllFilters')}
        />
      </StoryWrapper>

      <StoryWrapper
        title="Without Clear All"
        description="The 'Clear all filters' button will not be shown because onClearAllFilters is not provided."
      >
        <BadgeFilters<TaskFilterKeys>
          filterCategories={[
            {
              key: 'priority',
              title: 'Priority',
              selectedFilters: toFilters('High'),
            },
            {
              key: 'status',
              title: 'Status',
              selectedFilters: toFilters('En cours', 'En attente'),
            },
          ]}
          onDeleteFilterValue={action('onDeleteFilterValue')}
          onDeleteFilterCategory={action('onDeleteFilterCategory')}
        />
      </StoryWrapper>

      <StoryWrapper
        title="Some only categories, some with values"
        description="Some categories are readonly (badges/close cannot be deleted), some are editable."
      >
        <BadgeFilters<TaskFilterKeys>
          filterCategories={[
            {
              key: 'priority',
              title: 'Sans priorité',
              selectedFilters: [],
              onlyShowCategory: true,
            },
            {
              key: 'status',
              title: 'Statut',
              selectedFilters: toFilters('En cours'),
            },
          ]}
          onDeleteFilterValue={action('onDeleteFilterValue')}
          onDeleteFilterCategory={action('onDeleteFilterCategory')}
          onClearAllFilters={action('onClearAllFilters')}
        />
      </StoryWrapper>

      <StoryWrapper title="Max displayed categories count" description="">
        <BadgeFilters<TaskFilterKeys>
          maxDisplayedCategoriesCount={2}
          filterCategories={[
            {
              key: 'priority',
              title: 'Sans priorité',
              selectedFilters: [],
              onlyShowCategory: true,
            },
            {
              key: 'status',
              title: 'Statut',
              selectedFilters: toFilters('En cours'),
            },
            {
              key: 'category',
              title: 'Catégorie',
              selectedFilters: toFilters(
                'Développement',
                'Design',
                'Marketing'
              ),
            },
            {
              key: 'assignee',
              title: 'Pilote',
              selectedFilters: toFilters('John Doe', 'Jane Doe'),
            },
          ]}
          onDeleteFilterValue={action('onDeleteFilterValue')}
          onDeleteFilterCategory={action('onDeleteFilterCategory')}
          onClearAllFilters={action('onClearAllFilters')}
        />
      </StoryWrapper>

      <StoryWrapper
        title="Some Readonly, Some Not"
        description="Some categories are readonly (badges/close cannot be deleted), some are editable."
      >
        <BadgeFilters<TaskFilterKeys>
          filterCategories={[
            {
              key: 'priority',
              title: 'Priority',
              selectedFilters: toFilters('High', 'Low'),
              readonly: true,
            },
            {
              key: 'status',
              title: 'Status',
              selectedFilters: toFilters('En cours'),
            },
          ]}
          onDeleteFilterValue={action('onDeleteFilterValue')}
          onDeleteFilterCategory={action('onDeleteFilterCategory')}
          onClearAllFilters={action('onClearAllFilters')}
        />
      </StoryWrapper>

      <StoryWrapper
        title="Readonly"
        description="All categories and badges are set to readonly. Nothing can be removed."
      >
        <BadgeFilters<TaskFilterKeys>
          filterCategories={[
            {
              key: 'priority',
              title: 'Priority',
              selectedFilters: toFilters('High', 'Low'),
              readonly: true,
            },
            {
              key: 'status',
              title: 'Status',
              selectedFilters: toFilters('En cours', 'En attente'),
              readonly: true,
            },
            {
              key: 'assignee',
              title: 'Sans pilote',
              selectedFilters: [],
              onlyShowCategory: true,
              readonly: true,
            },
          ]}
          onDeleteFilterValue={action('onDeleteFilterValue')}
        />
      </StoryWrapper>
    </div>
  ),
};
