import { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Pagination } from '.';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

const meta: Meta<typeof Pagination> = {
  component: Pagination,
  args: {
    selectedPage: 1,
    nbOfElements: 50,
    maxElementsPerPage: 10,
  },
};

export default meta;

type Story = StoryObj<typeof Pagination>;

export const Default: Story = {};

export const ManyPages: Story = {
  args: { nbOfElements: 100 },
};

export const ResponsiveAfterLoading: Story = {
  render: function Render(args) {
    const [loaded, setLoaded] = useState(false);
    const [wide, setWide] = useState(true);
    return (
      <>
        <button onClick={() => setLoaded(true)}>Charger les résultats</button>
        <button onClick={() => setWide(!wide)}>Redimensionner</button>
        <div style={{ width: wide ? 1200 : 400 }}>
          <Pagination {...args} nbOfElements={loaded ? 100 : 0} />
        </div>
      </>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Charger les résultats' })
    );
    const previous = canvas.getByTitle('Page précédente');
    await waitFor(() => expect(previous).toHaveTextContent('Précédent'));
    await userEvent.click(
      canvas.getByRole('button', { name: 'Redimensionner' })
    );
    await waitFor(() => expect(previous).not.toHaveTextContent('Précédent'));
    await userEvent.click(
      canvas.getByRole('button', { name: 'Redimensionner' })
    );
    await waitFor(() => expect(previous).toHaveTextContent('Précédent'));
  },
};
