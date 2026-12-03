import { Logger } from '@nestjs/common';
import axios from 'axios';
import {
  IVacancySource,
  ScrapedVacancy,
} from '../../application/ports/vacancy-source.port';
import { RobotsPolicy } from './robots-policy';
import {
  parseSelecaoList,
  SelecaoFormatError,
  toScrapedVacancy,
} from './selecao.parser';

export const SELECON_SOURCE_ID = 'selecon';
export const IBFC_SOURCE_ID = 'ibfc';

/** The list of competitions open for registration, on every host of the platform. */
const OPEN_LIST_PATH = '/index/abertos/';

export interface SelecaoSourceOptions {
  /** Source id: the organizer, for example "selecon". */
  id: string;
  /** The organizer's hosts on the platform, for example https://ibfc.selecao.net.br. */
  baseUrls: readonly string[];
  /** Sent on every request so the organizer can see who is reading it and why. */
  userAgent: string;
  timeoutMs: number;
  /** Pause between two requests, to stay gentle with the platform. */
  delayMs: number;
}

/** The part of an HTTP client this source uses (axios satisfies it). */
export interface PageHttpClient {
  get(
    url: string,
    config: {
      timeout: number;
      responseType: 'arraybuffer';
      headers: Record<string, string>;
    },
  ): Promise<{ data: unknown; headers: unknown }>;
}

type RobotsFor = (origin: string) => Pick<RobotsPolicy, 'isAllowed'>;

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Reads the competitions an organizer lists on the selecao.net.br platform (Selecon, IBFC).
 *
 * The pages are HTML, served as ISO-8859-1, and decoded with the charset the server declares.
 * A host that cannot be reached is skipped and the others are kept; a page in an unknown layout
 * fails the whole source, so a format change is noticed instead of yielding nothing.
 */
export class SelecaoSource implements IVacancySource {
  readonly id: string;
  private readonly logger: Logger;
  private readonly robots = new Map<string, Pick<RobotsPolicy, 'isAllowed'>>();
  private requested = false;

  /** robotsFor is required: there is no default that would skip robots.txt by omission. */
  constructor(
    private readonly options: SelecaoSourceOptions,
    private readonly robotsFor: RobotsFor,
    private readonly http: PageHttpClient = axios,
    private readonly sleep: (ms: number) => Promise<void> = wait,
  ) {
    this.id = options.id;
    this.logger = new Logger(`SelecaoSource:${options.id}`);
  }

  async fetch(): Promise<ScrapedVacancy[]> {
    this.requested = false;
    const vacancies: ScrapedVacancy[] = [];
    let hostsRead = 0;
    let formatError: SelecaoFormatError | null = null;

    for (const baseUrl of this.options.baseUrls) {
      const url = new URL(OPEN_LIST_PATH, baseUrl).toString();
      try {
        const html = await this.read(baseUrl, url);
        if (html === null) continue;
        const listings = parseSelecaoList(html, baseUrl);
        hostsRead++;
        vacancies.push(...listings.map(toScrapedVacancy));
      } catch (error) {
        if (error instanceof SelecaoFormatError) formatError = error;
        this.logger.warn(`Could not read ${url}: ${messageOf(error)}`);
      }
    }

    if (formatError) throw formatError;
    if (hostsRead === 0) {
      throw new Error(`No ${this.id} list could be read`);
    }
    return vacancies;
  }

  /** The decoded page, or null when robots.txt does not allow the request. */
  private async read(baseUrl: string, url: string): Promise<string | null> {
    if (!(await this.robotsOf(baseUrl).isAllowed(url))) {
      this.logger.warn(`robots.txt does not allow reading ${url}; skipping it`);
      return null;
    }
    // Pause only between two real requests.
    if (this.requested) await this.sleep(this.options.delayMs);
    this.requested = true;

    const response = await this.http.get(url, {
      timeout: this.options.timeoutMs,
      responseType: 'arraybuffer',
      headers: { 'User-Agent': this.options.userAgent, Accept: 'text/html' },
    });
    return decode(response.data, contentTypeOf(response.headers));
  }

  private robotsOf(baseUrl: string): Pick<RobotsPolicy, 'isAllowed'> {
    const origin = new URL(baseUrl).origin;
    let robots = this.robots.get(origin);
    if (!robots) {
      robots = this.robotsFor(origin);
      this.robots.set(origin, robots);
    }
    return robots;
  }
}

function contentTypeOf(headers: unknown): string {
  if (typeof headers !== 'object' || headers === null) return '';
  const value = (headers as Record<string, unknown>)['content-type'];
  return typeof value === 'string' ? value : '';
}

/** Bytes to text with the declared charset; the platform's pages are ISO-8859-1 when it says none. */
function decode(data: unknown, contentType: string): string {
  if (!(data instanceof ArrayBuffer) && !ArrayBuffer.isView(data)) {
    throw new Error('the response is not a byte buffer');
  }
  const charset = /charset=([\w-]+)/i.exec(contentType)?.[1] ?? 'iso-8859-1';
  return new TextDecoder(charset).decode(data);
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : 'unknown error';
