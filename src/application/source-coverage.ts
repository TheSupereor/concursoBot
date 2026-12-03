/**
 * Shadow-mode coverage: how many new competitions each source finds per week, measured from the
 * vacancies table while the sources run with no active subscriber. It answers the closed-beta bar
 * (issue #27): at least 5 new competitions per week on average over 4 weeks.
 */

/** One row of the vacancies table: which source found it and when it was first seen. */
export interface SeenVacancy {
  readonly source: string;
  readonly firstSeenAt: Date;
}

export interface CoverageOptions {
  /** The sources that should be running; one with no competition is listed with zeros. */
  readonly sources: readonly string[];
  readonly now: Date;
  /** When shadow mode started; defaults to the first competition ever seen. */
  readonly since?: Date;
  /** Average of new competitions per week needed to pass. */
  readonly minimumPerWeek?: number;
  /** Complete weeks the average is taken over. */
  readonly weeks?: number;
}

/** A 7-day window counted from the start of shadow mode. */
export interface CoverageWeek {
  /** 1 for the first week. */
  readonly number: number;
  readonly start: Date;
  readonly end: Date;
  /** false for the week still running; it does not count towards the average yet. */
  readonly complete: boolean;
  readonly bySource: Readonly<Record<string, number>>;
  readonly total: number;
}

export type CoverageVerdict =
  /** Nothing seen yet: shadow mode has not started. */
  | 'not-started'
  /** Fewer complete weeks than needed. */
  | 'measuring'
  | 'met'
  | 'missed';

export interface CoverageReport {
  /** null until shadow mode has started (verdict 'not-started'). */
  readonly start: Date | null;
  /** The columns: the configured sources, then any other source that found something. */
  readonly sources: readonly string[];
  /** Competitions the first run found, already open before shadow mode began; not new. */
  readonly backlog: number;
  readonly weeks: readonly CoverageWeek[];
  /** Average over the first complete weeks, up to `weeks`; null before the first one ends. */
  readonly averagePerWeek: number | null;
  readonly minimumPerWeek: number;
  readonly weeksNeeded: number;
  /** Sources that have not found a single new competition since the start. */
  readonly silentSources: readonly string[];
  readonly verdict: CoverageVerdict;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

/**
 * The first run records every competition already open, which says nothing about how many new
 * ones appear. Everything seen within this window after the start is that backlog. Runs are at
 * least an hour apart in production, so the window holds the first run only.
 */
export const BACKLOG_WINDOW_MS = 60 * 60 * 1000;

const DEFAULT_MINIMUM_PER_WEEK = 5;
const DEFAULT_WEEKS = 4;

export function measureSourceCoverage(
  seen: readonly SeenVacancy[],
  options: CoverageOptions,
): CoverageReport {
  const minimumPerWeek = options.minimumPerWeek ?? DEFAULT_MINIMUM_PER_WEEK;
  const weeksNeeded = options.weeks ?? DEFAULT_WEEKS;
  const start = options.since ?? earliest(seen);

  if (start === null || start > options.now) {
    return {
      start: null,
      sources: [...options.sources],
      backlog: 0,
      weeks: [],
      averagePerWeek: null,
      minimumPerWeek,
      weeksNeeded,
      silentSources: [...options.sources],
      verdict: 'not-started',
    };
  }

  const backlogEnd = start.getTime() + BACKLOG_WINDOW_MS;
  const counted = seen.filter((v) => v.firstSeenAt >= start);
  const fresh = counted.filter((v) => v.firstSeenAt.getTime() >= backlogEnd);
  // Sources outside the configured list (a removed one, say) still show up, so nothing is hidden.
  const sources = [
    ...options.sources,
    ...new Set(
      fresh.map((v) => v.source).filter((s) => !options.sources.includes(s)),
    ),
  ];

  const elapsed = options.now.getTime() - start.getTime();
  const weekCount = Math.floor(elapsed / WEEK_MS) + 1;
  const weeks: CoverageWeek[] = [];
  for (let i = 0; i < weekCount; i++) {
    const weekStart = start.getTime() + i * WEEK_MS;
    const weekEnd = weekStart + WEEK_MS;
    const bySource: Record<string, number> = Object.fromEntries(
      sources.map((s) => [s, 0]),
    );
    for (const v of fresh) {
      const at = v.firstSeenAt.getTime();
      if (at >= weekStart && at < weekEnd) {
        bySource[v.source] = (bySource[v.source] ?? 0) + 1;
      }
    }
    weeks.push({
      number: i + 1,
      start: new Date(weekStart),
      end: new Date(weekEnd),
      complete: weekEnd <= options.now.getTime(),
      bySource,
      total: Object.values(bySource).reduce((sum, n) => sum + n, 0),
    });
  }

  const measured = weeks.filter((w) => w.complete).slice(0, weeksNeeded);
  const averagePerWeek =
    measured.length === 0
      ? null
      : measured.reduce((sum, w) => sum + w.total, 0) / measured.length;

  let verdict: CoverageVerdict = 'measuring';
  if (measured.length === weeksNeeded && averagePerWeek !== null) {
    verdict = averagePerWeek >= minimumPerWeek ? 'met' : 'missed';
  }

  return {
    start,
    sources,
    backlog: counted.length - fresh.length,
    weeks,
    averagePerWeek,
    minimumPerWeek,
    weeksNeeded,
    silentSources: options.sources.filter(
      (s) => !fresh.some((v) => v.source === s),
    ),
    verdict,
  };
}

function earliest(seen: readonly SeenVacancy[]): Date | null {
  let first: Date | null = null;
  for (const v of seen) {
    if (first === null || v.firstSeenAt < first) first = v.firstSeenAt;
  }
  return first;
}
