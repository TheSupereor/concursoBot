import {
  BACKLOG_WINDOW_MS,
  measureSourceCoverage,
  SeenVacancy,
} from './source-coverage';

const START = new Date('2026-12-07T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const at = (days: number): Date => new Date(START.getTime() + days * DAY);
const seen = (source: string, days: number): SeenVacancy => ({
  source,
  firstSeenAt: at(days),
});
const SOURCES = ['cebraspe', 'ibade'];

/** n competitions from a source in the given week (1-based), mid-week. */
const inWeek = (source: string, week: number, n: number): SeenVacancy[] =>
  Array.from({ length: n }, () => seen(source, (week - 1) * 7 + 3));

describe('measureSourceCoverage', () => {
  it('has not started when nothing was ever seen', () => {
    const report = measureSourceCoverage([], { sources: SOURCES, now: at(3) });

    expect(report).toMatchObject({
      start: null,
      verdict: 'not-started',
      averagePerWeek: null,
      silentSources: SOURCES,
    });
  });

  it('leaves out the backlog the first run found', () => {
    const firstRun = [seen('cebraspe', 0), seen('ibade', 0.01)];
    const report = measureSourceCoverage(
      [
        ...firstRun,
        seen('cebraspe', BACKLOG_WINDOW_MS / DAY),
        seen('ibade', 2),
      ],
      { sources: SOURCES, now: at(3) },
    );

    expect(report.start).toEqual(START);
    expect(report.backlog).toBe(2);
    expect(report.weeks).toHaveLength(1);
    expect(report.weeks[0]).toMatchObject({
      number: 1,
      complete: false,
      bySource: { cebraspe: 1, ibade: 1 },
      total: 2,
    });
  });

  it('is still measuring until the fourth week ends', () => {
    const report = measureSourceCoverage(
      [
        seen('cebraspe', 0),
        ...inWeek('cebraspe', 1, 9),
        ...inWeek('ibade', 2, 3),
      ],
      { sources: SOURCES, now: at(20) },
    );

    expect(report.weeks.map((w) => [w.total, w.complete])).toEqual([
      [9, true],
      [3, true],
      [0, false],
    ]);
    expect(report.averagePerWeek).toBe(6);
    expect(report.verdict).toBe('measuring');
  });

  it.each([
    [5, 'met'],
    [4, 'missed'],
  ])(
    'with an average of %i a week over 4 weeks the bar is %s',
    (perWeek, verdict) => {
      const competitions = [1, 2, 3, 4].flatMap((w) =>
        inWeek('cebraspe', w, perWeek),
      );
      const report = measureSourceCoverage(
        [seen('ibade', 0), ...competitions],
        { sources: SOURCES, now: at(28) },
      );

      expect(report.averagePerWeek).toBe(perWeek);
      expect(report.verdict).toBe(verdict);
    },
  );

  it('averages only the first 4 complete weeks', () => {
    const report = measureSourceCoverage(
      [
        seen('ibade', 0),
        ...inWeek('cebraspe', 1, 20),
        ...inWeek('cebraspe', 5, 100),
      ],
      { sources: SOURCES, now: at(40) },
    );

    expect(report.weeks).toHaveLength(6);
    expect(report.averagePerWeek).toBe(5);
    expect(report.verdict).toBe('met');
  });

  it('names the sources that found nothing new', () => {
    const report = measureSourceCoverage(
      [seen('ibade', 0), ...inWeek('cebraspe', 1, 2)],
      { sources: SOURCES, now: at(8) },
    );

    expect(report.silentSources).toEqual(['ibade']);
  });

  it('starts at the given date, ignoring what was seen before it', () => {
    const report = measureSourceCoverage(
      [seen('pci', -30), seen('cebraspe', 0), seen('cebraspe', 1)],
      { sources: SOURCES, now: at(3), since: START },
    );

    expect(report.backlog).toBe(1);
    expect(report.weeks[0]?.bySource).toEqual({ cebraspe: 1, ibade: 0 });
  });

  it('still shows a source that is no longer configured', () => {
    const report = measureSourceCoverage(
      [seen('cebraspe', 0), seen('pci', 2)],
      { sources: SOURCES, now: at(3) },
    );

    expect(report.weeks[0]?.bySource).toEqual({
      cebraspe: 0,
      ibade: 0,
      pci: 1,
    });
  });

  it('has not started when the given date is still ahead', () => {
    const report = measureSourceCoverage([seen('cebraspe', 0)], {
      sources: SOURCES,
      now: at(1),
      since: at(2),
    });

    expect(report.verdict).toBe('not-started');
  });

  it('accepts another bar and window', () => {
    const report = measureSourceCoverage(
      [
        seen('ibade', 0),
        ...inWeek('cebraspe', 1, 2),
        ...inWeek('cebraspe', 2, 2),
      ],
      { sources: SOURCES, now: at(14), minimumPerWeek: 2, weeks: 2 },
    );

    expect(report).toMatchObject({
      verdict: 'met',
      minimumPerWeek: 2,
      weeksNeeded: 2,
    });
  });
});
