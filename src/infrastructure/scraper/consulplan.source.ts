import axios from 'axios';
import {
  IVacancySource,
  ScrapedVacancy,
} from '../../application/ports/vacancy-source.port';
import {
  ConsulplanFormatError,
  parseConsulplanOpenSection,
  toScrapedVacancy,
} from './consulplan.parser';
import { RobotsPolicy } from './robots-policy';

export const CONSULPLAN_SOURCE_ID = 'consulplan';

/** The single page listing every competition; robots.txt disallows the site's /api/. */
const LIST_PATH = '/Concursos';

export interface ConsulplanSourceOptions {
  /** Public site of Instituto Consulplan. */
  siteUrl: string;
  /** Sent on every request so the organizer can see who is reading it and why. */
  userAgent: string;
  timeoutMs: number;
}

/** The part of an HTTP client this source uses: a body read as text (axios satisfies it). */
export interface TextHttpClient {
  get(
    url: string,
    config: {
      timeout: number;
      responseType: 'text';
      headers: Record<string, string>;
    },
  ): Promise<{ data: unknown }>;
}

/**
 * Reads the competitions Instituto Consulplan lists as open or new on its /Concursos page.
 *
 * One request per run returns the whole catalog. Only the "Inscrições abertas / Novos" section
 * is read. No deadline is published, so a competition is announced when it first appears there
 * and the vacancy table keeps it from being announced again.
 */
export class ConsulplanSource implements IVacancySource {
  readonly id = CONSULPLAN_SOURCE_ID;

  /** robots is required: there is no default that would skip robots.txt by omission. */
  constructor(
    private readonly options: ConsulplanSourceOptions,
    private readonly robots: Pick<RobotsPolicy, 'isAllowed'>,
    private readonly http: TextHttpClient = axios,
  ) {}

  async fetch(): Promise<ScrapedVacancy[]> {
    const { siteUrl, userAgent, timeoutMs } = this.options;
    const url = `${siteUrl}${LIST_PATH}`;
    if (!(await this.robots.isAllowed(url))) {
      throw new Error(`robots.txt does not allow reading ${url}`);
    }

    const response = await this.http.get(url, {
      timeout: timeoutMs,
      responseType: 'text',
      headers: { 'User-Agent': userAgent, Accept: 'text/html' },
    });
    if (typeof response.data !== 'string') {
      throw new ConsulplanFormatError('the answer is not an HTML page');
    }
    return parseConsulplanOpenSection(response.data, siteUrl).map(
      toScrapedVacancy,
    );
  }
}
