import { readFileSync } from 'fs';
import { join } from 'path';
import {
  IbadeFormatError,
  parseIbadeOpenTab,
  toScrapedVacancy,
} from './ibade.parser';

/** The real /edital page of the IBADE portal, recorded on 2026-12-03 (2 open competitions). */
const page = readFileSync(
  join(__dirname, '__fixtures__', 'ibade-edital.html'),
  'utf8',
);

const SITE = 'https://ibade.example.test';
const cards = parseIbadeOpenTab(page, SITE);

const EMPTY =
  '<div class="text-center"><p>NENHUM CONCURSO PÚBLICO OU<br>PROCESSO SELETIVO ENCONTRADO</p></div>';
const tab = (id: string, body: string) =>
  `<div class="tab-pane" id="${id}">${body}</div>`;
const card = (process: string, organization: string, href: string) => `
  <div class="card"><div class="card-body">
    <p class="text-secondary">${process}</p>
    <p class="text-18">${organization}</p>
    <a href="${href}" class="btn detalhes-edital">Inscrições Abertas</a>
  </div></div>`;

describe('parseIbadeOpenTab', () => {
  it('reads only the "abertos" tab, not the ongoing or finished ones', () => {
    expect(cards).toEqual([
      {
        url: 'https://portal.ibade.selecao.site/edital/ver/131',
        process: 'Processo Seletivo Simplificado - 001/2026',
        organization: 'PREFEITURA MUNICIPAL DE HUMAITÁ',
      },
      {
        url: 'https://portal.ibade.selecao.site/edital/ver/130',
        process: 'Concurso Público - 001/2026',
        organization:
          'INSTITUTO DE PREVIDÊNCIA E ASSISTÊNCIA DOS SERVIDORES DO MUNICÍPIO DE PORTO VELHO – IPAM',
      },
    ]);
  });

  it('makes a relative link absolute', () => {
    const [item] = parseIbadeOpenTab(
      tab('abertos', card('Concurso Público', 'CREF22/ES', '/edital/ver/9')),
      SITE,
    );

    expect(item?.url).toBe(`${SITE}/edital/ver/9`);
  });

  it('returns nothing when the portal says the tab is empty', () => {
    expect(parseIbadeOpenTab(tab('abertos', EMPTY), SITE)).toEqual([]);
  });

  it.each([
    ['the open tab is gone', tab('andamento', EMPTY)],
    ['the tab is neither a list nor empty', tab('abertos', '<p>Em breve</p>')],
    [
      'a card has no link to its notice',
      tab('abertos', card('Concurso Público', 'X', '/outra/1')),
    ],
    [
      'a card has no organization',
      tab('abertos', card('Concurso Público', ' ', '/edital/ver/1')),
    ],
  ])('fails loudly when %s', (_, html) => {
    expect(() => parseIbadeOpenTab(html, SITE)).toThrow(IbadeFormatError);
  });
});

describe('toScrapedVacancy', () => {
  it('keeps the region unknown when the name does not say it', () => {
    expect(cards[0] && toScrapedVacancy(cards[0])).toEqual({
      url: 'https://portal.ibade.selecao.site/edital/ver/131',
      title:
        'Processo Seletivo Simplificado - 001/2026 - PREFEITURA MUNICIPAL DE HUMAITÁ',
      organization: 'PREFEITURA MUNICIPAL DE HUMAITÁ',
      region: null,
      roles: '',
      education: [],
      openings: null,
      reserveList: false,
      salaryMax: null,
      deadline: null,
      status: 'open',
    });
  });

  it.each([
    ['CREF22/ES', 'ES'],
    ['GOVERNO DO ESTADO DE RONDÔNIA', 'RO'],
    ['PREFEITURA MUNICIPAL DE SERRA - ES', 'ES'],
    ['PREFEITURA MUNICIPAL DE ESPÍRITO SANTO DO PINHAL', null],
  ])('%s → region %s', (organization, region) => {
    expect(
      toScrapedVacancy({
        url: `${SITE}/edital/ver/1`,
        process: 'Concurso Público',
        organization,
      }).region,
    ).toBe(region);
  });

  it('normalizes the double space some process names carry', () => {
    const [item] = parseIbadeOpenTab(
      tab(
        'abertos',
        card('Concurso Público  - 002/2026', 'X', '/edital/ver/2'),
      ),
      SITE,
    );

    expect(item?.process).toBe('Concurso Público - 002/2026');
  });
});
