import { RiDeleteBinLine, RiDownloadLine } from '@remixicon/react';
import { Button } from '@tet/ui';
import { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { DocumentLine } from './document-line';

export default {
  component: DocumentLine,
  args: {
    documentTitle: 'deliberation-2026.pdf',
    isMissing: false,
    children: (
      <>
        <Button
          icon={<RiDownloadLine />}
          variant="grey"
          size="xs"
          onClick={fn()}
        />
        <Button
          icon={<RiDeleteBinLine />}
          variant="grey"
          size="xs"
          onClick={fn()}
        />
      </>
    ),
  },
  decorators: [
    (Story) => (
      <div className="w-[32rem] p-4">
        <Story />
      </div>
    ),
  ],
} as Meta<typeof DocumentLine>;

type Story = StoryObj<typeof DocumentLine>;

export const Fichier: Story = {};

/** Le glyphe de tête devient le badge : le problème se lit avant le nom. */
export const FichierIntrouvable: Story = {
  args: { documentTitle: 'deliberation-perdue.pdf', isMissing: true },
};

export const NomLong: Story = {
  args: {
    documentTitle:
      'deliberation-conseil-communautaire-adoption-plan-climat-air-energie-2026.pdf',
  },
};
