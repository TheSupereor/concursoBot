import { z } from 'zod';
import { ScrapedVacancy } from '../../application/ports/vacancy-source.port';
import { isStateCode, normalizeText, stateNamedIn } from './brazilian-states';
import { parseDeadline } from './deadline';

/** The API answered in a shape the parser does not know; failing beats reading nothing. */
export class AocpFormatError extends Error {
  constructor(message: string) {
    super(`Unexpected Instituto AOCP API answer: ${message}`);
    this.name = 'AocpFormatError';
  }
}

/** One competition as listed by the API. */
export interface AocpCompetition {
  id: number;
  /** Organization, often with a state code at the end ("... de Goiás - GO"). */
  name: string;
  /** Free-text headline with the latest news of the competition. */
  headline: string;
  /** "dd/mm/aaaa hh:mm:ss", last moment to register. */
  registrationEnd: string | null;
  /** The organizer asked for the registration dates not to be shown. */
  hideRegistrationDates: boolean;
}

const BRAZILIAN_DATE_TIME = /^\d{2}\/\d{2}\/\d{4}( \d{2}:\d{2}(:\d{2})?)?$/;

/**
 * Only the fields the adapter uses. The API also has roles, salary and openings, but they were
 * empty in every record, and its `status` flag is stale (it lists closed competitions as open),
 * so neither is read: whether registration is open comes from the dates.
 */
const competitionSchema = z.object({
  id: z.number().int(),
  nome: z.string().min(1),
  chamada: z.string().nullable(),
  dataInscricao: z.string().regex(BRAZILIAN_DATE_TIME).nullish(),
  ocultarDataInscricao: z.boolean().nullish(),
});

const collapse = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** Validates one answer of /api/concursos?status=... */
export function parseAocpCompetitions(body: unknown): AocpCompetition[] {
  const result = z.array(competitionSchema).safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new AocpFormatError(
      `${issue?.path.join('.') ?? ''}: ${issue?.message ?? 'invalid'}`,
    );
  }
  return result.data.map((item) => ({
    id: item.id,
    name: collapse(item.nome),
    headline: collapse(item.chamada ?? ''),
    registrationEnd: item.dataInscricao ?? null,
    hideRegistrationDates: item.ocultarDataInscricao ?? false,
  }));
}

const TRAILING_STATE = /\s+-\s+([A-Z]{2})$/;
const SUSPENDED = /\b(?:SUSPENS|CANCELAD|ANULAD|REVOGAD)/;

/** "... de Goiás - GO" → GO; otherwise a state written out ("POLÍCIA MILITAR DE PERNAMBUCO"). */
function regionOf(name: string): string | null {
  const code = TRAILING_STATE.exec(name)?.[1];
  if (code !== undefined && isStateCode(code)) return code;
  return stateNamedIn(name);
}

/**
 * A competition as a scraped vacancy. The headline is the title (the organizer's own summary);
 * roles, salary and openings are unknown. A suspended or cancelled competition is marked so.
 */
export function toScrapedVacancy(
  competition: AocpCompetition,
  siteUrl: string,
): ScrapedVacancy {
  const code = TRAILING_STATE.exec(competition.name)?.[1];
  const organization =
    code !== undefined && isStateCode(code)
      ? competition.name.replace(TRAILING_STATE, '')
      : competition.name;
  const title = competition.headline || competition.name;

  return {
    url: `${siteUrl}/concursos/${competition.id}`,
    title,
    organization,
    region: regionOf(competition.name),
    roles: '',
    education: [],
    openings: null,
    reserveList: false,
    salaryMax: null,
    deadline:
      competition.registrationEnd && !competition.hideRegistrationDates
        ? parseDeadline(competition.registrationEnd)
        : null,
    status: SUSPENDED.test(normalizeText(title)) ? 'cancelled' : 'open',
  };
}
