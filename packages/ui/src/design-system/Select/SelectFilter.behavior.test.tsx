import '@testing-library/jest-dom/vitest';

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SelectFilter, SelectFilterNoneOption } from './SelectFilter';

const options = [
  { value: 1, label: 'Alice' },
  { value: 2, label: 'Bob' },
];

const renderSelectFilter = ({
  values,
  noneOption,
}: {
  values?: number[];
  noneOption?: Partial<SelectFilterNoneOption>;
}) => {
  const onChange = vi.fn();
  const onNoneChange = vi.fn();
  render(
    <SelectFilter
      options={options}
      values={values}
      onChange={onChange}
      noneOption={{
        label: 'Sans pilote',
        selected: false,
        onChange: onNoneChange,
        ...noneOption,
      }}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: 'ouvrir le menu' }));
  return { onChange, onNoneChange };
};

const option = (label: string) => screen.getByRole('button', { name: label });

describe('SelectFilter — option « Sans X »', () => {
  it('la propose en tête de liste', () => {
    renderSelectFilter({});

    const labels = screen
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label'));
    expect(labels.indexOf('Sans pilote')).toBeLessThan(labels.indexOf('Alice'));
  });

  it('bascule son booléen sans changer les valeurs de la liste', () => {
    const { onChange, onNoneChange } = renderSelectFilter({ values: [1] });

    fireEvent.click(option('Sans pilote'));

    expect(onNoneChange).toHaveBeenCalledExactlyOnceWith(true);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ne transmet pas l’option « Sans X » parmi les valeurs choisies', () => {
    const { onChange } = renderSelectFilter({
      values: [1],
      noneOption: { selected: true },
    });

    fireEvent.click(option('Bob'));

    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ selectedValue: 2, values: [1, 2] })
    );
  });

  it('la désélectionne avec « Désélectionner les options »', () => {
    const { onChange, onNoneChange } = renderSelectFilter({
      noneOption: { selected: true },
    });

    fireEvent.click(option('Désélectionner les options'));

    expect(onNoneChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ selectedValue: 'tous' });
  });
});
