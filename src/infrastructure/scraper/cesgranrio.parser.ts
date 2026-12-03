import { load } from 'cheerio';
import { z } from 'zod';
import { ScrapedVacancy } from '../../application/ports/vacancy-source.port';
import { isStateCode, normalizeText, stateNamedIn } from './brazilian-states';

/** The API answered in a shape the parser does not know; failing beats reading nothing. */
export class CesgranrioFormatError extends Error {
  constructor(message: string) {
    super(`Unexpected Cesgranrio API answer: ${message}`);
    this.name = 'CesgranrioFormatError';
  }
}

/** One `concurso` post of Cesgranrio's WordPress site. */
export interface CesgranrioPost {
  id: number;
  /** Publication time, as WordPress gives it in UTC (no zone suffix). */
  dateGmt: string;
  link: string;
  /** Title with its HTML entities decoded. */
  title: string;
  /** The post's `page_category` terms, for example "em-andamento" or "concluidos". */
  categories: string[];
}

const WORDPRESS_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;
const CATEGORY_CLASS = 'page_category-';

/**
 * Only the fields present in every shape of the answer. The site's cache ignores the query string,
 * so the answer can be the full post or a trimmed one, depending on who asked first.
 */
const postSchema = z.object({
  id: z.number().int(),
  date_gmt: z.string().regex(WORDPRESS_DATE),
  link: z.url(),
  title: z.object({ rendered: z.string() }),
  class_list: z.array(z.string()),
});

const decodeEntities = (html: string): string =>
  load(html, null, false).text().replace(/\s+/g, ' ').trim();

/** Validates the answer of /wp-json/wp/v2/concurso. */
export function parseCesgranrioPosts(body: unknown): CesgranrioPost[] {
  const result = z.array(postSchema).safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new CesgranrioFormatError(
      `${issue?.path.join('.') ?? ''}: ${issue?.message ?? 'invalid'}`,
    );
  }
  return result.data.map((post) => ({
    id: post.id,
    dateGmt: post.date_gmt,
    link: post.link,
    title: decodeEntities(post.title.rendered),
    categories: post.class_list
      .filter((name) => name.startsWith(CATEGORY_CLASS))
      .map((name) => name.slice(CATEGORY_CLASS.length)),
  }));
}

export const publishedAt = (post: CesgranrioPost): Date =>
  new Date(`${post.dateGmt}Z`);

/**
 * Entries that are not public competitions: university entrance exams, school admissions and
 * professional certification exams share the same post type.
 */
const NOT_A_COMPETITION = /\b(?:VESTIBULAR|COLEGIO|EXAME DE SUFICIENCIA)\b/;

/** A public competition the site lists as in progress (not finished). */
export function isOngoingCompetition(post: CesgranrioPost): boolean {
  return (
    post.categories.includes('em-andamento') &&
    !NOT_A_COMPETITION.test(normalizeText(post.title))
  );
}

/** "Concurso Polícia Civil do Amapá 2026" → "Polícia Civil do Amapá". */
function organizationOf(title: string): string {
  const [first = title] = title.split(/\s[–-]\s/);
  const name = first
    .replace(/^(?:concurso(?: p[úu]blico)?|processo seletivo)\s+/i, '')
    .replace(/\s+(?:19|20)\d{2}$/, '')
    .trim();
  return name.length > 0 ? name : title;
}

/** A state code after a hyphen ("SEMA-MT"), else a state written out ("do Amapá"). */
function regionOf(title: string): string | null {
  for (const [, code] of title.matchAll(/[-/]([A-Z]{2})\b/g)) {
    if (code !== undefined && isStateCode(code)) return code;
  }
  return stateNamedIn(title);
}

/**
 * A post as a scraped vacancy. The post body is page-builder markup, so only the title, the
 * link and the dates are used: roles, salary, openings and the deadline are unknown.
 */
export function toScrapedVacancy(post: CesgranrioPost): ScrapedVacancy {
  return {
    url: post.link,
    title: post.title,
    organization: organizationOf(post.title),
    region: regionOf(post.title),
    roles: '',
    education: [],
    openings: null,
    reserveList: false,
    salaryMax: null,
    deadline: null,
    status: 'open',
  };
}
