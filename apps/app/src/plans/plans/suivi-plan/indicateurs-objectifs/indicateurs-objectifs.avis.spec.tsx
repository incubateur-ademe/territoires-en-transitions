import { appLabels } from '@/app/labels/catalog';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type AvisBrouillon,
  IndicateursObjectifsAvis,
} from './indicateurs-objectifs.avis';

const survey = vi.hoisted(() => ({
  submissionId: 'soumission-1',
  trackShown: vi.fn(),
  trackDismissed: vi.fn(),
  sendAnswers: vi.fn(),
}));
vi.mock('@tet/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tet/ui')>()),
  useApiSurvey: () => survey,
}));
vi.mock('./use-is-element-visible', () => ({
  useIsElementVisible: () => true,
}));

const renderAvis = (brouillon: AvisBrouillon | null = null) => {
  const onChange = vi.fn();
  const onSent = vi.fn();
  const onClose = vi.fn();
  render(
    <IndicateursObjectifsAvis
      survey={null}
      questionIds={{ utile: 'q1', note: 'q2', commentaire: 'q3' }}
      properties={{}}
      brouillon={brouillon}
      onChange={onChange}
      onSent={onSent}
      onClose={onClose}
    />
  );
  return { onChange, onSent, onClose };
};

const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }));

describe('IndicateursObjectifsAvis', () => {
  beforeEach(() => vi.clearAllMocks());

  it('signale son affichage une seule fois', () => {
    renderAvis();
    click(appLabels.indicateursObjectifsAvisOui);

    expect(survey.trackShown).toHaveBeenCalledTimes(1);
  });

  it('compte comme répondu dès le pouce, puis garde chaque saisie', () => {
    const { onChange } = renderAvis();
    expect(onChange).not.toHaveBeenCalled();

    click(appLabels.indicateursObjectifsAvisOui);
    expect(onChange).toHaveBeenLastCalledWith({
      submissionId: 'soumission-1',
      utile: 'Oui',
      note: null,
      commentaire: '',
    });

    click('2');
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Clair' },
    });
    expect(onChange).toHaveBeenLastCalledWith({
      submissionId: 'soumission-1',
      utile: 'Oui',
      note: 2,
      commentaire: 'Clair',
    });
  });

  it('reprend un brouillon là où il s’était arrêté', () => {
    const { onSent } = renderAvis({
      submissionId: 'soumission-1',
      utile: 'Non',
      note: 5,
      commentaire: 'Lisible',
    });
    expect(screen.getByRole('textbox')).toHaveProperty('value', 'Lisible');

    click(appLabels.indicateursObjectifsAvisEnvoyer);
    expect(survey.sendAnswers).toHaveBeenLastCalledWith(
      { q1: 'Non', q2: 5, q3: 'Lisible' },
      { isCompleted: true }
    );
    expect(onSent).toHaveBeenCalledTimes(1);
  });

  it('envoie le pouce aussitôt, puis toutes les réponses', () => {
    renderAvis();
    click(appLabels.indicateursObjectifsAvisNon);
    expect(survey.sendAnswers).toHaveBeenLastCalledWith(
      { q1: 'Non' },
      { isCompleted: false }
    );

    click('4');
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: ' Trop de chiffres ' },
    });
    click(appLabels.indicateursObjectifsAvisEnvoyer);

    expect(survey.sendAnswers).toHaveBeenLastCalledWith(
      { q1: 'Non', q2: 4, q3: 'Trop de chiffres' },
      { isCompleted: true }
    );
    expect(
      screen.getByText(appLabels.indicateursObjectifsAvisMerci)
    ).toBeTruthy();
  });

  it('exige une note avant l’envoi, pas un commentaire', () => {
    renderAvis();
    click(appLabels.indicateursObjectifsAvisOui);
    expect(screen.getByRole('group', { name: /obligatoire/ })).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Un commentaire' },
    });
    click(appLabels.indicateursObjectifsAvisEnvoyer);
    expect(survey.sendAnswers).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: '' } });
    click('3');
    click(appLabels.indicateursObjectifsAvisEnvoyer);
    expect(survey.sendAnswers).toHaveBeenLastCalledWith(
      { q1: 'Oui', q2: 3, q3: '' },
      { isCompleted: true }
    );
  });

  it('fermer sans répondre vaut un refus, pas après un pouce', () => {
    const { onClose } = renderAvis();
    click(appLabels.indicateursObjectifsAvisFermer);
    expect(survey.trackDismissed).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);

    click(appLabels.indicateursObjectifsAvisOui);
    click(appLabels.indicateursObjectifsAvisFermer);
    expect(survey.trackDismissed).toHaveBeenCalledTimes(1);
  });
});
