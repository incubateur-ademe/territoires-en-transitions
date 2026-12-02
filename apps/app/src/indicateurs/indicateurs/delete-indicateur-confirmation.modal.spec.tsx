import { appLabels } from '@/app/labels/catalog';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DeleteIndicateurConfirmationModal } from './delete-indicateur-confirmation.modal';

const renderModal = ({ enfantsCount }: { enfantsCount: number }) => {
  const onConfirm = vi.fn();
  render(
    <DeleteIndicateurConfirmationModal
      titre="Déchets"
      enfantsCount={enfantsCount}
      openState={{ isOpen: true, setIsOpen: vi.fn() }}
      onConfirm={onConfirm}
    />
  );
  return { onConfirm };
};

describe('DeleteIndicateurConfirmationModal', () => {
  it('garde la description habituelle pour un indicateur sans sous-indicateur', () => {
    renderModal({ enfantsCount: 0 });

    expect(
      screen.getByText(appLabels.suppressionIndicateurDescription)
    ).toBeDefined();
    expect(
      screen.queryByText(appLabels.indicateurSuppressionParentTitre)
    ).toBeNull();
  });

  it('annonce le nombre de sous-indicateurs et propose de les conserver ou de tout supprimer', () => {
    renderModal({ enfantsCount: 2 });

    expect(
      screen.getByText(
        appLabels.indicateurSuppressionParentSousIndicateurs({ count: 2 })
      )
    ).toBeDefined();
    expect(
      screen.queryByText(appLabels.suppressionIndicateurDescription)
    ).toBeNull();
    expect(
      screen.getByRole('radio', {
        name: appLabels.indicateurSuppressionParentConserver,
      })
    ).toHaveProperty('checked', true);
    expect(
      screen.getByRole('radio', {
        name: appLabels.indicateurSuppressionParentSupprimer,
      })
    ).toHaveProperty('checked', false);
  });

  it('annonce que la suppression touche aussi les sous-indicateurs de leurs sous-indicateurs', () => {
    renderModal({ enfantsCount: 1 });

    expect(
      screen.getByRole('radio', {
        name: 'Les supprimer aussi, ainsi que tous les sous-indicateurs en dessous, avec leurs données',
      })
    ).toBeDefined();
  });

  it('accorde le message au singulier pour un seul sous-indicateur direct', () => {
    renderModal({ enfantsCount: 1 });

    expect(
      screen.getByText('Cet indicateur a 1 sous-indicateur direct.')
    ).toBeDefined();
  });

  it('ne propose aucun choix pour un indicateur sans sous-indicateur', () => {
    renderModal({ enfantsCount: 0 });

    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('conserve les sous-indicateurs à la confirmation par défaut', () => {
    const { onConfirm } = renderModal({ enfantsCount: 2 });

    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: appLabels.supprimer }));

    expect(onConfirm).toHaveBeenCalledWith('conserver');
  });

  it('supprime aussi les sous-indicateurs quand on choisit de tout supprimer', () => {
    const { onConfirm } = renderModal({ enfantsCount: 2 });

    fireEvent.click(
      screen.getByRole('radio', {
        name: appLabels.indicateurSuppressionParentSupprimer,
      })
    );
    fireEvent.click(screen.getByRole('button', { name: appLabels.supprimer }));

    expect(onConfirm).toHaveBeenCalledWith('supprimer');
  });
});
