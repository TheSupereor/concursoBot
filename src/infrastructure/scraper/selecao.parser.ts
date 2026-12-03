import { load } from 'cheerio';
import { ScrapedVacancy } from '../../application/ports/vacancy-source.port';
import { isRegion, NATIONWIDE } from '../../domain/value-objects/region';
import { parseDeadline } from './deadline';

/** The page is not the list the parser knows; failing beats silently reading nothing. */
export class SelecaoFormatError extends Error {
  constructor(message: string) {
    super(`Unexpected selecao.net.br page: ${message}`);
    this.name = 'SelecaoFormatError';
  }
}

/** One competition as listed on a selecao.net.br host. */
export interface SelecaoListing {
  /** Absolute address of the competition's information page. */
  url: string;
  /** The title as one line, its parts joined by " - ". */
  title: string;
  /** The title's parts: its lines, and the pieces between spaced dashes. */
  segments: string[];
  /** "dd/mm/aaaa a dd/mm/aaaa", when the list shows the registration period. */
  registration: string | null;
}

const INFORMATION_PAGE = /^\/informacoes\/\d+\/?$/;
const BLOCK_ELEMENTS = 'p, h1, h2, h3, h4, h5, h6, br, div, li, tr, td';
const REGISTRATION =
  /Inscri[çc][õo]es\s+de\s+(\d{2}\/\d{2}\/\d{4})\s+a\s+(\d{2}\/\d{2}\/\d{4})/i;

const collapse = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** Plain, comparable text: no accents, upper case. */
const normalize = (text: string): string =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/**
 * The parts of a title. Organizers write it either as one line with spaced dashes (Selecon:
 * "Concurso Público - Prefeitura ... - RJ - Cargo") or as several HTML lines (IBFC). Hyphens
 * inside words ("PMPR-2025") are kept.
 */
export function segmentsOf(titleHtml: string): string[] {
  // The parser builds the tree and decodes entities; block elements become line breaks.
  const $ = load(titleHtml, null, false);
  $(BLOCK_ELEMENTS).each((_, element) => {
    $(element).before('\n').after('\n');
  });
  return $.root()
    .text()
    .split('\n')
    .flatMap((line) => line.split(/\s[-–]\s/))
    .map(collapse)
    .filter((segment) => segment.length > 0);
}

/**
 * Reads the competitions on one list page. An empty list is normal; a page that is neither a
 * list nor the platform's "nothing here" message, or an entry without a link or title, throws.
 */
export function parseSelecaoList(
  html: string,
  baseUrl: string,
): SelecaoListing[] {
  const $ = load(html);
  const entries = $('a.lista-concurso');

  if (entries.length === 0) {
    if ($('.nenhum').length > 0) return [];
    throw new SelecaoFormatError(
      'no competition and no empty-list message (has the layout changed?)',
    );
  }

  // The markup nests block elements and links inside the entry's link, so the HTML parser
  // splits one entry into several elements with the same address (only the first holds the
  // title). The pieces are put back together by address.
  const pieces = new Map<string, { titleHtml: string; text: string }>();
  entries.each((_, element) => {
    const entry = $(element);
    const href = entry.attr('href') ?? '';
    if (!INFORMATION_PAGE.test(href)) {
      throw new SelecaoFormatError(`entry links to "${href}"`);
    }
    const piece = pieces.get(href) ?? { titleHtml: '', text: '' };
    piece.titleHtml ||= entry.find('.texto_cliente').html() ?? '';
    piece.text += ` ${entry.text()}`;
    pieces.set(href, piece);
  });

  return [...pieces].map(([href, { titleHtml, text }]) => {
    const segments = segmentsOf(titleHtml);
    if (segments.length === 0) {
      throw new SelecaoFormatError(`entry ${href} has no title`);
    }
    const period = REGISTRATION.exec(collapse(text));
    return {
      url: new URL(href, baseUrl).toString(),
      title: segments.join(' - '),
      segments,
      registration: period ? `${period[1]} a ${period[2]}` : null,
    };
  });
}

const STATE_NAMES: Readonly<Record<string, string>> = {
  ACRE: 'AC',
  ALAGOAS: 'AL',
  AMAPA: 'AP',
  AMAZONAS: 'AM',
  BAHIA: 'BA',
  CEARA: 'CE',
  'ESPIRITO SANTO': 'ES',
  GOIAS: 'GO',
  MARANHAO: 'MA',
  'MATO GROSSO DO SUL': 'MS',
  'MATO GROSSO': 'MT',
  'MINAS GERAIS': 'MG',
  PARAIBA: 'PB',
  PARANA: 'PR',
  PARA: 'PA',
  PERNAMBUCO: 'PE',
  PIAUI: 'PI',
  'RIO DE JANEIRO': 'RJ',
  'RIO GRANDE DO NORTE': 'RN',
  'RIO GRANDE DO SUL': 'RS',
  RONDONIA: 'RO',
  RORAIMA: 'RR',
  'SANTA CATARINA': 'SC',
  'SAO PAULO': 'SP',
  SERGIPE: 'SE',
  TOCANTINS: 'TO',
};

// Longest names first, so "MATO GROSSO DO SUL" wins over "MATO GROSSO".
const STATE_NAME = new RegExp(
  `\\bESTADO D[AEO] (${Object.keys(STATE_NAMES)
    .sort((a, b) => b.length - a.length)
    .join('|')})\\b`,
);

const isStateCode = (token: string): boolean =>
  token !== NATIONWIDE && isRegion(token);

/**
 * The federative unit a title names, or null when it names none (for example a federal body,
 * whose openings can be anywhere). Read in this order: a part that is only the code ("RJ"), a
 * code ending a mixed-case part ("... Barra do Garças MT"), then a state written out after
 * "Estado de/do/da". Codes inside all-caps text are ignored: there "SE" or "TO" is often a word.
 */
export function regionFromSegments(segments: readonly string[]): string | null {
  for (const segment of segments) {
    if (isStateCode(segment)) return segment;
  }
  for (const segment of segments) {
    const last = segment.split(' ').pop() ?? '';
    if (/[a-z]/.test(segment) && segment !== last && isStateCode(last)) {
      return last;
    }
  }
  const text = normalize(segments.join(' '));
  const named = STATE_NAME.exec(text)?.[1];
  if (named) return STATE_NAMES[named] ?? null;
  return /\bDISTRITO FEDERAL\b/.test(text) ? 'DF' : null;
}

/** How the process is called ("Concurso Público", "Edital nº 001/2026"); not an organization. */
const PROCESS = /^(?:CONCURSO|PROCESSO SELETIVO|SELECAO|EDITAL|CHAMADA)\b/;
/** Words that name the body running the competition. */
const ORGANIZATION =
  /\b(?:PREFEITURA|CAMARA|SECRETARIA|TRIBUNAL|CONSELHO|UNIVERSIDADE|MINISTERIO|EMPRESA|POLICIA|CORPO DE BOMBEIROS|INSTITUTO|FUNDACAO|ASSEMBLEIA|HOSPITAL|CONSORCIO|AGENCIA|COMPANHIA|DEPARTAMENTO|AUTARQUIA|SERVICOS?|BANCO|DEFENSORIA|PROCURADORIA)\b/;
/** Context that is neither the body nor a role ("Estado do Paraná", "Poder Judiciário"). */
const CONTEXT = /^(?:ESTADO D[AEO]|GOVERNO|PODER|MUNICIPIO)\b/;
const ACRONYM = /^[A-Z0-9/]{2,8}$/;

const withoutTrailingState = (segment: string): string => {
  const words = segment.split(' ');
  const last = words[words.length - 1] ?? '';
  return words.length > 1 && isStateCode(last)
    ? words.slice(0, -1).join(' ')
    : segment;
};

/**
 * A listing as a scraped vacancy. The list gives the title and registration dates only: no
 * salary, openings or structured role, so those stay unknown.
 */
export function toScrapedVacancy(listing: SelecaoListing): ScrapedVacancy {
  const parts = listing.segments.filter(
    (segment) => !PROCESS.test(normalize(segment)) && !isStateCode(segment),
  );
  const organization =
    parts.find((segment) => ORGANIZATION.test(normalize(segment))) ??
    parts.find((segment) => CONTEXT.test(normalize(segment))) ??
    parts[0] ??
    listing.title;
  const roles = parts.filter(
    (segment) =>
      segment !== organization &&
      !ORGANIZATION.test(normalize(segment)) &&
      !CONTEXT.test(normalize(segment)) &&
      !ACRONYM.test(segment),
  );
  const cancelled = /\b(?:CANCELAD|SUSPENS|ANULAD|REVOGAD)/.test(
    normalize(listing.title),
  );

  return {
    url: listing.url,
    title: listing.title,
    organization: withoutTrailingState(organization),
    region: regionFromSegments(listing.segments),
    roles: roles.join(', '),
    education: [],
    openings: null,
    reserveList: false,
    salaryMax: null,
    deadline: listing.registration ? parseDeadline(listing.registration) : null,
    status: cancelled ? 'cancelled' : 'open',
  };
}
