/**
 * `npm run sources:coverage [-- --since=YYYY-MM-DD]`: new competitions per week per source, read
 * from the vacancies table of the database in the DB_* variables. Read-only.
 */
import {
  measureSourceCoverage,
  SeenVacancy,
} from '../../application/source-coverage';
import { KNOWN_VACANCY_SOURCES } from '../../shared/config/app.config';
import { formatCoverageReport } from './source-coverage.report';

function sinceArgument(args: readonly string[]): Date | undefined {
  const value = args
    .find((a) => a.startsWith('--since='))
    ?.slice('--since='.length);
  if (value === undefined) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`--since is not a date: ${value}`);
  }
  return date;
}

async function main(): Promise<void> {
  const since = sinceArgument(process.argv.slice(2));
  // Loaded here, so a missing DB_* variable is reported as one line rather than a stack trace.
  const { default: dataSource } = await import('../persistence/data-source');
  await dataSource.initialize();
  try {
    const rows = await dataSource.query<
      { source: string; firstSeenAt: Date }[]
    >('SELECT source, firstSeenAt FROM vacancies');
    const seen: SeenVacancy[] = rows.map((r) => ({
      source: r.source,
      firstSeenAt: new Date(r.firstSeenAt),
    }));
    const report = measureSourceCoverage(seen, {
      sources: KNOWN_VACANCY_SOURCES,
      now: new Date(),
      since,
    });
    process.stdout.write(`${formatCoverageReport(report)}
`);
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}
`,
  );
  process.exit(1);
});
