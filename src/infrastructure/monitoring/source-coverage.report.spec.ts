import { measureSourceCoverage } from '../../application/source-coverage';
import { formatCoverageReport } from './source-coverage.report';

const START = new Date('2026-12-07T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const at = (days: number): Date => new Date(START.getTime() + days * DAY);
const SOURCES = ['cebraspe', 'ibade'];

const seenIn = (source: string, days: number, n = 1) =>
  Array.from({ length: n }, () => ({ source, firstSeenAt: at(days) }));

describe('formatCoverageReport', () => {
  it('says when nothing was recorded yet', () => {
    const text = formatCoverageReport(
      measureSourceCoverage([], { sources: SOURCES, now: at(1) }),
    );

    expect(text).toMatch(/^NOT STARTED/);
  });

  it('shows one row per week, the average and what is left', () => {
    const text = formatCoverageReport(
      measureSourceCoverage(
        [
          ...seenIn('cebraspe', 0, 40),
          ...seenIn('cebraspe', 2, 6),
          ...seenIn('cebraspe', 9),
        ],
        { sources: SOURCES, now: at(10) },
      ),
    );

    expect(text.split('\n')).toEqual([
      'Shadow mode since 2026-12-07 12:00 UTC; 40 competitions already open on the first run are not counted as new.',
      '',
      'week  from        cebraspe  ibade  total',
      '1     2026-12-07         6      0      6',
      '2*    2026-12-14         1      0      1',
      '* still running, not counted yet',
      '',
      'Average: 6.0 new competitions a week over 1 of 4 weeks (bar: 5).',
      'No new competition yet: ibade.',
      'Verdict: MEASURING, 3 more weeks to go.',
      'The bar also needs every source passing the weekly live check (the "Scraper health" workflow).',
    ]);
  });

  it('says when no week is complete yet', () => {
    const text = formatCoverageReport(
      measureSourceCoverage(seenIn('ibade', 0), {
        sources: SOURCES,
        now: at(2),
      }),
    );

    expect(text).toContain(
      'No complete week yet (bar: 5 new competitions a week over 4 weeks).',
    );
    expect(text).toContain('No new competition yet: cebraspe, ibade.');
  });

  it.each([
    [5, 'Verdict: MET.'],
    [1, 'Verdict: MISSED.'],
  ])('gives the verdict after 4 weeks (%i a week)', (perWeek, verdict) => {
    const competitions = [3, 10, 17, 24].flatMap((d) =>
      seenIn('cebraspe', d, perWeek),
    );
    const text = formatCoverageReport(
      measureSourceCoverage([...seenIn('ibade', 0), ...competitions], {
        sources: SOURCES,
        now: at(28),
      }),
    );

    expect(text).toContain(verdict);
  });

  it('counts one week left in the singular', () => {
    const text = formatCoverageReport(
      measureSourceCoverage(seenIn('ibade', 0), {
        sources: SOURCES,
        now: at(22),
      }),
    );

    expect(text).toContain('Verdict: MEASURING, 1 more week to go.');
  });
});
