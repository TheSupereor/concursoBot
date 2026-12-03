import { load } from 'cheerio';
import { ScrapedVacancy } from '../../application/ports/vacancy-source.port';
import {
  isStateCode,
  normalizeText,
  stateAfterEstado,
} from './brazilian-states';

/** The page is not the one the parser knows; failing beats silently reading nothing. */
export class IbadeFormatError extends Error {
  constructor(message: string) {
    super(`Unexpected IBADE portal page: ${message}`);
    this.name = 'IbadeFormatError';
  }
}

/** One competition card of the portal's "abertos" tab. */
export interface IbadeCard {
  /** Absolute address of the notice page (/edital/ver/{id}). */
  url: string;
  /** Process type and number, for example "Concurso Público - 001/2026". */
  process: string;
  /** Organization as written on the card, usually in capitals. */
  organization: string;
}

const NOTICE_PAGE = /\/edital\/ver\/\d+\/?$/;
const EMPTY_TAB = /NENHUM CONCURSO/;

const collapse = (text: string): string => text.replace(/\s+/g, ' ').trim();

/**
 * Reads the cards of the "abertos" tab of /edital (open for registration). The other tabs on
 * the same page are ignored. A tab the portal says is empty is normal; a page without that tab,
 * or a card without its notice link or organization, throws.
 */
export function parseIbadeOpenTab(html: string, siteUrl: string): IbadeCard[] {
  const $ = load(html);
  const pane = $('#abertos');
  if (pane.length === 0) {
    throw new IbadeFormatError('no "abertos" tab (has the layout changed?)');
  }

  const cards = pane.find('.card');
  if (cards.length === 0) {
    if (EMPTY_TAB.test(normalizeText(pane.text()))) return [];
    throw new IbadeFormatError(
      'the "abertos" tab has no competition and no empty-tab message',
    );
  }

  return cards.toArray().map((element) => {
    const entry = $(element);
    const href =
      entry
        .find('a')
        .toArray()
        .map((anchor) => $(anchor).attr('href') ?? '')
        .find((address) => NOTICE_PAGE.test(address)) ?? null;
    const [process = '', organization = ''] = entry
      .find('p')
      .toArray()
      .map((paragraph) => collapse($(paragraph).text()));

    if (href === null) {
      throw new IbadeFormatError('a card has no link to its notice');
    }
    if (!organization) {
      throw new IbadeFormatError(`the card ${href} has no organization`);
    }
    return {
      url: new URL(href, siteUrl).toString(),
      process: process.replace(/\s+-\s+/g, ' - '),
      organization,
    };
  });
}

/** A state code at the end, after "/" ("CREF22/ES") or a spaced dash ("... - ES"). */
const STATE_SUFFIX = /(?:\/|\s-\s)\s*([A-Z]{2})\s*$/;

/**
 * A card as a scraped vacancy. The deadline exists only in the notice PDF, and no role, salary
 * or openings are listed, so those stay unknown; the competition is announced once, when it
 * first appears in the open tab.
 */
export function toScrapedVacancy(card: IbadeCard): ScrapedVacancy {
  const suffix = STATE_SUFFIX.exec(card.organization)?.[1];
  const code = suffix !== undefined && isStateCode(suffix) ? suffix : null;

  return {
    url: card.url,
    title: card.process
      ? `${card.process} - ${card.organization}`
      : card.organization,
    organization: card.organization,
    // Only "Estado de ..." counts: a bare state name is often a city ("Espírito Santo do Pinhal").
    region: code ?? stateAfterEstado(card.organization),
    roles: '',
    education: [],
    openings: null,
    reserveList: false,
    salaryMax: null,
    deadline: null,
    status: 'open',
  };
}
