import { readFileSync } from 'fs';
import { join } from 'path';
import {
  AocpCompetition,
  AocpFormatError,
  parseAocpCompetitions,
  toScrapedVacancy,
} from './aocp.parser';

/** Real answers of /api/concursos?status=NEW and SUBSCRIBE, recorded on 2026-12-03. */
const fixture = JSON.parse(
  readFileSync(join(__dirname, '__fixtures__', 'aocp-api.json'), 'utf8'),
) as Record<'NEW' | 'SUBSCRIBE', unknown>;

const SITE = 'https://aocp.example.test';
const competitions = [
  ...parseAocpCompetitions(fixture.NEW),
  ...parseAocpCompetitions(fixture.SUBSCRIBE),
];
const vacancyOf = (id: number) => {
  const competition = competitions.find((item) => item.id === id);
  if (!competition) throw new Error(`no competition ${id}`);
  return toScrapedVacancy(competition, SITE);
};

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe('parseAocpCompetitions', () => {
  it('reads every competition of both answers', () => {
    expect(competitions.map((item) => item.id)).toEqual([
      730, 729, 714, 701, 724,
    ]);
  });

  it('accepts an empty answer, which only means nothing is listed', () => {
    expect(parseAocpCompetitions([])).toEqual([]);
  });

  it.each([
    ['an error object instead of a list', { error: 'not found' }],
    ['a record without its id', [{ nome: 'X', chamada: 'Y' }]],
    [
      'a deadline in another format',
      [
        {
          id: 1,
          nome: 'X',
          chamada: 'Y',
          dataInscricao: '2026-12-04T23:59:59',
        },
      ],
    ],
  ])('fails loudly on %s', (_, body) => {
    expect(() => parseAocpCompetitions(body)).toThrow(AocpFormatError);
  });
});

describe('toScrapedVacancy', () => {
  it('links to the competition page and reads the last registration day', () => {
    expect(vacancyOf(730)).toEqual({
      url: `${SITE}/concursos/730`,
      title:
        'Concurso Público IFG EBTT (DOCENTE) - Divulgado o Edital de Abertura.',
      organization:
        'IFG - Instituto Federal de Educação, Ciência e Tecnologia de Goiás',
      region: 'GO',
      roles: '',
      education: [],
      openings: null,
      reserveList: false,
      salaryMax: null,
      deadline: day('2027-01-14'),
      status: 'open',
    });
  });

  it('reads the state from a name written out when there is no code', () => {
    expect(vacancyOf(714).region).toBe('PE');
    expect(vacancyOf(714).organization).toBe(
      'PMPE - POLÍCIA MILITAR DE PERNAMBUCO',
    );
  });

  it('takes the deadline from the dates, not from the stale status flag', () => {
    // Listed as open for registration, but the registration ended in 2020: ingestion drops it.
    expect(vacancyOf(701).deadline).toEqual(day('2020-10-13'));
  });

  it('marks a suspended competition as cancelled', () => {
    expect(vacancyOf(701).status).toBe('cancelled');
  });

  it('leaves the deadline unknown when the organizer hides it', () => {
    const [hidden] = parseAocpCompetitions([
      {
        id: 9,
        nome: 'Prefeitura de Exemplo - SP',
        chamada: 'Concurso Público',
        dataInscricao: '10/12/2026 23:59:59',
        ocultarDataInscricao: true,
      },
    ]);

    expect(hidden && toScrapedVacancy(hidden, SITE).deadline).toBeNull();
  });

  it('leaves the region unknown when the name says nothing about it', () => {
    const competition: AocpCompetition = {
      id: 10,
      name: 'EBSERH - Empresa Brasileira de Serviços Hospitalares',
      headline: 'Concurso Público Nacional',
      registrationEnd: null,
      hideRegistrationDates: false,
    };

    expect(toScrapedVacancy(competition, SITE).region).toBeNull();
  });
});
