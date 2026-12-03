import { CoverageReport } from '../../application/source-coverage';

const day = (date: Date): string => date.toISOString().slice(0, 10);
const minute = (date: Date): string =>
  `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;

const VERDICTS: Readonly<Record<CoverageReport['verdict'], string>> = {
  'not-started':
    'NOT STARTED: no competition recorded yet. Is the scraper running?',
  measuring: 'MEASURING',
  met: 'MET',
  missed: 'MISSED',
};

/** The report as plain text, one table row per week and one column per source. */
export function formatCoverageReport(report: CoverageReport): string {
  const lines: string[] = [];
  if (report.start === null) {
    return VERDICTS['not-started'];
  }

  lines.push(
    `Shadow mode since ${minute(report.start)}; ${report.backlog} ${report.backlog === 1 ? 'competition' : 'competitions'} already open on the first run ${report.backlog === 1 ? 'is' : 'are'} not counted as new.`,
    '',
  );

  const { sources } = report;
  const header = ['week', 'from', ...sources, 'total'];
  const rows = report.weeks.map((w) => [
    `${w.number}${w.complete ? '' : '*'}`,
    day(w.start),
    ...sources.map((s) => String(w.bySource[s])),
    String(w.total),
  ]);
  const table = [header, ...rows];
  const widths = header.map((_, i) =>
    Math.max(...table.map((r) => String(r[i]).length)),
  );
  const line = (cells: string[]): string =>
    // Week and date read left to right; counts line up on the right.
    widths
      .map((width, i) =>
        i < 2
          ? String(cells[i]).padEnd(width)
          : String(cells[i]).padStart(width),
      )
      .join('  ');
  lines.push(line(header), ...rows.map(line));
  if (report.weeks.some((w) => !w.complete)) {
    lines.push('* still running, not counted yet');
  }
  lines.push('');

  const complete = Math.min(
    report.weeks.filter((w) => w.complete).length,
    report.weeksNeeded,
  );
  lines.push(
    report.averagePerWeek === null
      ? `No complete week yet (bar: ${report.minimumPerWeek} new competitions a week over ${report.weeksNeeded} weeks).`
      : `Average: ${report.averagePerWeek.toFixed(1)} new competitions a week over ${complete} of ${report.weeksNeeded} weeks (bar: ${report.minimumPerWeek}).`,
  );
  if (report.silentSources.length > 0) {
    lines.push(`No new competition yet: ${report.silentSources.join(', ')}.`);
  }
  const remaining = report.weeksNeeded - complete;
  lines.push(
    `Verdict: ${VERDICTS[report.verdict]}${report.verdict === 'measuring' ? `, ${remaining} more week${remaining === 1 ? '' : 's'} to go` : ''}.`,
    'The bar also needs every source passing the weekly live check (the "Scraper health" workflow).',
  );
  return lines.join('\n');
}
