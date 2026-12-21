import { describe, expect, it } from 'vitest';
import { DocumentDates } from './document-dates.rules';

describe('DocumentDates', () => {
  it('lit une date Excel et une date française', () => {
    expect(DocumentDates.parseDateValue('2025-08-08T00:00:00.000Z')).toBe(
      '2025-08-08'
    );
    expect(DocumentDates.parseDateValue('1/9/2025')).toBe('2025-09-01');
    expect(DocumentDates.display('Du 2007-01-01T00:00:00Z au 2025-08-08')).toBe(
      'Du 01/01/2007 au 08/08/2025'
    );
  });

  it('ne lit un numéro de série que dans un contexte Excel explicite', () => {
    expect(DocumentDates.parseDateValue('47727')).toBeNull();
    expect(DocumentDates.parseDateValue('47727', { serial: true })).toBe(
      '2030-09-01'
    );
    expect(DocumentDates.parse('47727', 'end')).toBeNull();
    expect(DocumentDates.parse('47727', 'end', { serial: true })).toEqual({
      date: '2030-09-01',
      precision: 'day',
    });
  });

  it.each([
    ['févr. 2028', '2028-02-01', '2028-02-29', 'month'],
    ['02/2027', '2027-02-01', '2027-02-28', 'month'],
    ['T2 2027', '2027-04-01', '2027-06-30', 'quarter'],
    ['S1 2027', '2027-01-01', '2027-06-30', 'semester'],
    ['S2 2027', '2027-07-01', '2027-12-31', 'semester'],
    ['2027', '2027-01-01', '2027-12-31', 'year'],
  ])(
    'conserve les deux bornes et la précision de %s',
    (text, start, end, precision) => {
      expect(DocumentDates.parse(text, 'start')).toEqual({
        date: start,
        precision,
      });
      expect(DocumentDates.parse(text, 'end')).toEqual({
        date: end,
        precision,
      });
    }
  );

  it.each(['31/02/2026', '2026-02-29'])(
    'refuse la date impossible %s',
    (text) => {
      expect(DocumentDates.parseDateValue(text)).toBeNull();
      expect(DocumentDates.parse(text, 'end')).toBeNull();
    }
  );

  it.each(['S3 2027', 'T5 2027', '13/2027', '2025-2027', 'Fin 2026'])(
    'ne transforme pas une période invalide ou du texte libre en date : %s',
    (text) => {
      expect(DocumentDates.parse(text, 'end')).toBeNull();
    }
  );
});
