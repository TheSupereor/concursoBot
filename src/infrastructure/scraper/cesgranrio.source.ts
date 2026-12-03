import axios from 'axios';
import {
  IVacancySource,
  ScrapedVacancy,
} from '../../application/ports/vacancy-source.port';
import { JsonHttpClient } from './cebraspe.source';
import {
  isOngoingCompetition,
  parseCesgranrioPosts,
  publishedAt,
  toScrapedVacancy,
} from './cesgranrio.parser';
import { RobotsPolicy } from './robots-policy';

export const CESGRANRIO_SOURCE_ID = 'cesgranrio';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface CesgranrioSourceOptions {
  /** The `concurso` collection of the site's WordPress REST API. */
  apiUrl: string;
  /** Sent on every request so the organizer can see who is reading it and why. */
  userAgent: string;
  timeoutMs: number;
  /** Posts published longer ago than this are old news, not new competitions. */
  maxAgeDays: number;
}

/**
 * Reads the competitions Cesgranrio announces as `concurso` posts of its WordPress site.
 *
 * "New" means newly published: the posts carry no registration dates, so only competitions in
 * progress published within the last `maxAgeDays` are announced. That also keeps the first run
 * from announcing years of old posts; afterwards the vacancy table remembers what was announced.
 * One request per run, to the plain address: WordPress returns the ten newest posts by default,
 * and the site's cache ignores the query string, so asking with parameters would change what it
 * serves to everyone else.
 */
export class CesgranrioSource implements IVacancySource {
  readonly id = CESGRANRIO_SOURCE_ID;

  /** robots is required: there is no default that would skip robots.txt by omission. */
  constructor(
    private readonly options: CesgranrioSourceOptions,
    private readonly robots: Pick<RobotsPolicy, 'isAllowed'>,
    private readonly http: JsonHttpClient = axios,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async fetch(): Promise<ScrapedVacancy[]> {
    const { apiUrl, userAgent, timeoutMs, maxAgeDays } = this.options;
    if (!(await this.robots.isAllowed(apiUrl))) {
      throw new Error(`robots.txt does not allow reading ${apiUrl}`);
    }

    const response = await this.http.get(apiUrl, {
      timeout: timeoutMs,
      headers: { 'User-Agent': userAgent, Accept: 'application/json' },
    });
    const now = this.now().getTime();
    const oldest = now - maxAgeDays * DAY_MS;

    return parseCesgranrioPosts(response.data)
      .filter((post) => {
        const published = publishedAt(post).getTime();
        return published >= oldest && published <= now;
      })
      .filter(isOngoingCompetition)
      .map(toScrapedVacancy);
  }
}
