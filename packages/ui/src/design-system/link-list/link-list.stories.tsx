import { RiFileExcel2Line, RiMegaphoneLine } from '@remixicon/react';
import { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { LinkList, LinkListItem } from './link-list';

const meta: Meta<typeof LinkList> = {
  component: LinkList,
};

export default meta;

type Story = StoryObj<typeof LinkList>;

export const Default: Story = {
  args: {
    children: (
      <>
        <LinkListItem
          href="#"
          icon={<RiFileExcel2Line />}
          title="Importer un plan"
          description="Importer le plan d'action d'une collectivité depuis un fichier Excel"
        />
        <LinkListItem
          href="#"
          icon={<RiMegaphoneLine />}
          title="Bannière"
          description="Afficher un message à tous les utilisateurs de TeT"
        />
      </>
    ),
  },
};

export const SansCadreEtDense: Story = {
  args: {
    framed: false,
    size: 'sm',
    children: (
      <>
        <LinkListItem onClick={fn()} title="1. Mobilité douce" />
        <LinkListItem onClick={fn()} title="2. Rénovation des bâtiments" />
      </>
    ),
  },
};
