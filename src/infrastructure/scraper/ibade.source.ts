import axios from 'axios';
import {
  IVacancySource,
  ScrapedVacancy,
} from '../../application/ports/vacancy-source.port';
import { TextHttpClient } from './consulplan.source';
import {
  IbadeFormatError,
  parseIbadeOpenTab,
  toScrapedVacancy,
} from './ibade.parser';
import { RobotsPolicy } from './robots-policy';

export const IBADE_SOURCE_ID = 'ibade';

/** The page with every competition, in tabs (open, ongoing, finished, future, suspended). */
const LIST_PATH = '/edital';

export interface IbadeSourceOptions {
  /** IBADE's competition portal, for example https://portal.ibade.selecao.site. */
  portalUrl: string;
  /** Sent on every request so the organizer can see who is reading it and why. */
  userAgent: string;
  timeoutMs: number;
}

/**
 * Reads the competitions open for registration on IBADE's portal.
 *
 * One request per run returns the whole catalog; only the "abertos" tab is read. The deadline is
 * published only in the notice PDF, so a competition is announced when it first appears in that
 * tab and the vacancy table keeps it from being announced again.
 */
export class IbadeSource implements IVacancySource {
  readonly id = IBADE_SOURCE_ID;

  /** robots is required: there is no default that would skip robots.txt by omission. */
  constructor(
    private readonly options: IbadeSourceOptions,
    private readonly robots: Pick<RobotsPolicy, 'isAllowed'>,
    private readonly http: TextHttpClient = axios,
  ) {}

  async fetch(): Promise<ScrapedVacancy[]> {
    const { portalUrl, userAgent, timeoutMs } = this.options;
    const url = `${portalUrl}${LIST_PATH}`;
    if (!(await this.robots.isAllowed(url))) {
      throw new Error(`robots.txt does not allow reading ${url}`);
    }

    const response = await this.http.get(url, {
      timeout: timeoutMs,
      responseType: 'text',
      headers: { 'User-Agent': userAgent, Accept: 'text/html' },
    });
    if (typeof response.data !== 'string') {
      throw new IbadeFormatError('the answer is not an HTML page');
    }
    return parseIbadeOpenTab(response.data, portalUrl).map(toScrapedVacancy);
  }
}
