import { load } from 'cheerio';
import { ScrapedVacancy } from '../../application/ports/vacancy-source.port';
import {
  isStateCode,
  normalizeText,
  stateAfterEstado,
} from './brazilian-states';

/** The page is not the one the parser knows; failing beats silently reading nothing. */
export class ConsulplanFormatError extends Error {
  constructor(message: string) {
    super(`Unexpected Instituto Consulplan page: ${message}`);
    this.name = 'ConsulplanFormatError';
  }
}

/** One competition card of the "open / new" section. */
export interface ConsulplanCard {
  /** Absolute address of the competition's information page. */
  url: string;
  /** As written on the card, usually ending in "/UF" ("Câmara Municipal de Unaí/MG"). */
  organization: string;
  /** Process type ("Concurso Público - 1/2026"), or a note such as a partnership notice. */
  subtitle: string;
}

const OPEN_SECTION = /^INSCRICOES ABERTAS/;
const MORE_INFORMATION = /MAIS INFORMA/;

const collapse = (text: string): string => text.replace(/\s+/g, ' ').trim();

/**
 * Reads the cards of the "Inscrições abertas / Novos" section of /Concursos. The ongoing and
 * finished sections on the same page are ignored. An empty section is normal; a page without
 * that section, or a card without a title or information link, throws.
 */
export function parseConsulplanOpenSection(
  html: string,
  siteUrl: string,
): ConsulplanCard[] {
  const $ = load(html);
  const section = $('.concursos-grid')
    .filter((_, grid) =>
      OPEN_SECTION.test(
        normalizeText(collapse($(grid).find('h3').first().text())),
      ),
    )
    .first();
  if (section.length === 0) {
    throw new ConsulplanFormatError(
      'no "Inscrições abertas / Novos" section (has the layout changed?)',
    );
  }

  return section
    .find('.card')
    .toArray()
    .map((element) => {
      const entry = $(element);
      const organization = collapse(entry.find('.card-title').text());
      const link = entry
        .find('a')
        .filter((_, anchor) =>
          MORE_INFORMATION.test(normalizeText($(anchor).text())),
        )
        .attr('href');
      if (!organization) {
        throw new ConsulplanFormatError('a card has no title');
      }
      if (!link) {
        throw new ConsulplanFormatError(
          `the card of ${organization} has no information link`,
        );
      }
      return {
        url: new URL(link, siteUrl).toString(),
        organization,
        subtitle: collapse(entry.find('.card-subtitle').text()),
      };
    });
}

const STATE_SUFFIX = /\/\s*([A-Z]{2})\s*$/;
const SUSPENDED = /\b(?:SUSPENS|CANCELAD|ANULAD|REVOGAD)/;

/**
 * A card as a scraped vacancy. The page publishes no deadline, role, salary or openings, so
 * those stay unknown; the card is announced once, when it first appears in the open section.
 */
export function toScrapedVacancy(card: ConsulplanCard): ScrapedVacancy {
  const suffix = STATE_SUFFIX.exec(card.organization)?.[1];
  const code = suffix !== undefined && isStateCode(suffix) ? suffix : null;
  const organization = code
    ? card.organization.replace(STATE_SUFFIX, '').trim()
    : card.organization;
  // A subtitle starting with "*" is a note ("divulgação em parceria"), not the process type.
  const processType = card.subtitle.startsWith('*') ? '' : card.subtitle;

  return {
    url: card.url,
    title: processType ? `${processType} - ${organization}` : organization,
    organization,
    region: code ?? stateAfterEstado(card.organization),
    roles: '',
    education: [],
    openings: null,
    reserveList: false,
    salaryMax: null,
    deadline: null,
    status: SUSPENDED.test(normalizeText(card.subtitle)) ? 'cancelled' : 'open',
  };
}
