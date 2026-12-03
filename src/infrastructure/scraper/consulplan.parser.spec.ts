import { readFileSync } from 'fs';
import { join } from 'path';
import {
  ConsulplanFormatError,
  parseConsulplanOpenSection,
  toScrapedVacancy,
} from './consulplan.parser';

/** The real /Concursos page, recorded on 2026-12-03 (6 open or new, 18 ongoing, 273 finished). */
const page = readFileSync(
  join(__dirname, '__fixtures__', 'consulplan-concursos.html'),
  'utf8',
);

const SITE = 'https://consulplan.example.test';
const cards = parseConsulplanOpenSection(page, SITE);

const section = (heading: string, body: string) => `
  <div class="row g-4 concursos-grid">
    <div class="title-s"><h3>${heading}</h3></div>
    <div class="row g-4">${body}</div>
  </div>`;
const card = (title: string, subtitle: string, href = '/x2026') => `
  <div class="card custom-card"><div class="card-body">
    <h5 class="card-title">${title}</h5>
    <h6 class="card-subtitle">${subtitle}</h6>
    <p><a href="${href}" class="btn">Mais Informações</a></p>
  </div></div>`;

describe('parseConsulplanOpenSection', () => {
  it('reads only the "open / new" section, not the ongoing or finished ones', () => {
    expect(cards.map((item) => item.organization)).toEqual([
      'Fundação Pública Estadual Hospital de Clínicas Gaspar Vianna (FHCGV)',
      'Prefeitura Municipal de Alvinópolis/MG',
      'Câmara Municipal de Caxambu/MG',
      'Câmara Municipal de Caratinga/MG',
      'Prefeitura Municipal de Porto Firme/MG',
      'Câmara Municipal de Simões FIlho/BA',
    ]);
  });

  it('links to the information page, never to the registration system', () => {
    expect(cards.map((item) => item.url)).toEqual([
      `${SITE}/fhcgv2026`,
      `${SITE}/pref-alvinopolis2026`,
      `${SITE}/cmc2026`,
      `${SITE}/cmcaratinga2026`,
      `${SITE}/pref-portofirme`,
      `${SITE}/cmsf2026`,
    ]);
  });

  it('returns nothing when the open section is empty', () => {
    expect(
      parseConsulplanOpenSection(
        section('Inscrições abertas / Novos', '') +
          section('Em andamento', card('Prefeitura de X/SP', 'Concurso')),
        SITE,
      ),
    ).toEqual([]);
  });

  it('fails loudly when the open section is gone', () => {
    expect(() =>
      parseConsulplanOpenSection(
        section('Em andamento', card('Prefeitura de X/SP', 'Concurso')),
        SITE,
      ),
    ).toThrow(ConsulplanFormatError);
  });

  it('fails loudly on a card without a title or an information link', () => {
    expect(() =>
      parseConsulplanOpenSection(
        section('Inscrições abertas / Novos', card(' ', 'Concurso')),
        SITE,
      ),
    ).toThrow(ConsulplanFormatError);
    expect(() =>
      parseConsulplanOpenSection(
        section(
          'Inscrições abertas / Novos',
          '<div class="card"><h5 class="card-title">X/SP</h5></div>',
        ),
        SITE,
      ),
    ).toThrow(ConsulplanFormatError);
  });
});

describe('toScrapedVacancy', () => {
  const vacancyOf = (organization: string) => {
    const item = cards.find((entry) => entry.organization === organization);
    if (!item) throw new Error(`no card ${organization}`);
    return toScrapedVacancy(item);
  };

  it('reads the state from the "/UF" suffix and keeps unknown data unknown', () => {
    expect(vacancyOf('Prefeitura Municipal de Porto Firme/MG')).toEqual({
      url: `${SITE}/pref-portofirme`,
      title: 'Concurso Público - 1/2026 - Prefeitura Municipal de Porto Firme',
      organization: 'Prefeitura Municipal de Porto Firme',
      region: 'MG',
      roles: '',
      education: [],
      openings: null,
      reserveList: false,
      salaryMax: null,
      deadline: null,
      status: 'open',
    });
  });

  it('leaves the region unknown without a suffix', () => {
    expect(
      vacancyOf(
        'Fundação Pública Estadual Hospital de Clínicas Gaspar Vianna (FHCGV)',
      ).region,
    ).toBeNull();
  });

  it('does not take a partnership note for the process type', () => {
    expect(
      vacancyOf(
        'Fundação Pública Estadual Hospital de Clínicas Gaspar Vianna (FHCGV)',
      ).title,
    ).toBe(
      'Fundação Pública Estadual Hospital de Clínicas Gaspar Vianna (FHCGV)',
    );
  });

  it('marks a suspended competition as cancelled', () => {
    const [suspended] = parseConsulplanOpenSection(
      section(
        'Inscrições abertas / Novos',
        card('Prefeitura de X/SP', 'Concurso Público - SUSPENSO'),
      ),
      SITE,
    );

    expect(suspended && toScrapedVacancy(suspended).status).toBe('cancelled');
  });

  it('reads the state from "Estado de ..." when there is no suffix', () => {
    const [state] = parseConsulplanOpenSection(
      section(
        'Inscrições abertas / Novos',
        card('Polícia Civil do Estado de Goiás', 'Concurso Público'),
      ),
      SITE,
    );

    expect(state && toScrapedVacancy(state).region).toBe('GO');
  });
});
