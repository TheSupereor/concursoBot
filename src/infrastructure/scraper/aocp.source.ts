import { Logger } from '@nestjs/common';
import axios from 'axios';
import {
  IVacancySource,
  ScrapedVacancy,
} from '../../application/ports/vacancy-source.port';
import {
  AocpCompetition,
  AocpFormatError,
  parseAocpCompetitions,
  toScrapedVacancy,
} from './aocp.parser';
import { JsonHttpClient } from './cebraspe.source';
import { RobotsPolicy } from './robots-policy';

export const AOCP_SOURCE_ID = 'aocp';

/** Just announced, and open for registration (by the API's own, sometimes stale, flag). */
export const AOCP_STATUSES = ['NEW', 'SUBSCRIBE'] as const;

export interface AocpSourceOptions {
  /** Public site, which also serves the API under /api. */
  siteUrl: string;
  /** Sent on every request so the organizer can see who is reading it and why. */
  userAgent: string;
  timeoutMs: number;
  /** Pause between two requests, to stay gentle with the API. */
  delayMs: number;
}

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Reads the competitions Instituto AOCP lists through the JSON API behind its website.
 *
 * The API is undocumented, so every answer is validated and a changed shape fails loudly. Its
 * status flag is stale, so it only picks the lists to read: whether registration is still open
 * is decided by the registration deadline, which ingestion checks. A status that cannot be read is
 * skipped; the source fails only when neither could be read.
 */
export class AocpSource implements IVacancySource {
  readonly id = AOCP_SOURCE_ID;
  private readonly logger = new Logger(AocpSource.name);

  /** robots is required: there is no default that would skip robots.txt by omission. */
  constructor(
    private readonly options: AocpSourceOptions,
    private readonly robots: Pick<RobotsPolicy, 'isAllowed'>,
    private readonly http: JsonHttpClient = axios,
    private readonly sleep: (ms: number) => Promise<void> = wait,
  ) {}

  async fetch(): Promise<ScrapedVacancy[]> {
    const competitions = new Map<number, AocpCompetition>();
    let statusesRead = 0;
    let requested = false;
    let formatError: AocpFormatError | null = null;

    for (const status of AOCP_STATUSES) {
      const url = `${this.options.siteUrl}/api/concursos?status=${status}`;
      try {
        if (!(await this.robots.isAllowed(url))) {
          this.logger.warn(`robots.txt does not allow reading ${url}`);
          continue;
        }
        if (requested) await this.sleep(this.options.delayMs);
        requested = true;

        const response = await this.http.get(url, {
          timeout: this.options.timeoutMs,
          headers: {
            'User-Agent': this.options.userAgent,
            Accept: 'application/json',
          },
        });
        for (const competition of parseAocpCompetitions(response.data)) {
          // A competition can be listed under both statuses; announce it once.
          if (!competitions.has(competition.id)) {
            competitions.set(competition.id, competition);
          }
        }
        statusesRead++;
      } catch (error) {
        if (error instanceof AocpFormatError) formatError = error;
        this.logger.warn(`Could not read ${url}: ${messageOf(error)}`);
      }
    }

    if (formatError) throw formatError;
    if (statusesRead === 0) {
      throw new Error('No Instituto AOCP list could be read');
    }
    return [...competitions.values()].map((competition) =>
      toScrapedVacancy(competition, this.options.siteUrl),
    );
  }
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : 'unknown error';
