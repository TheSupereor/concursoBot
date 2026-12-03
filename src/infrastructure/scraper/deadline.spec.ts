import { parseDeadline } from './deadline';

const isoDate = (date: Date | null) => date?.toISOString().slice(0, 10);

describe('parseDeadline', () => {
  it.each([
    ['14/12/2026', '2026-12-14'],
    ['Prorrogado até23/11/2026', '2026-11-23'],
    ['Reaberto até26/11/2026', '2026-11-26'],
    ['20/11 a21/12/2026', '2026-12-21'],
    ['23/12/2026 a21/01/2027', '2027-01-21'],
    ['09 a14/01/2027', '2027-01-14'],
  ])('uses the last day of "%s"', (text, expected) => {
    expect(isoDate(parseDeadline(text))).toBe(expected);
  });

  it.each(['Cancelado', '', 'em breve'])('has no deadline for "%s"', (text) => {
    expect(parseDeadline(text)).toBeNull();
  });

  it('rejects impossible dates instead of rolling them over', () => {
    expect(parseDeadline('31/02/2026')).toBeNull();
  });
});
