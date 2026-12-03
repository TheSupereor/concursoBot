import { readFileSync } from 'fs';
import { join } from 'path';
import {
  parseSelecaoList,
  regionFromSegments,
  SelecaoFormatError,
  SelecaoListing,
  segmentsOf,
  toScrapedVacancy,
} from './selecao.parser';

/**
 * Real pages recorded on 2026-12-03, kept as the ISO-8859-1 bytes the platform serves. The IBFC
 * "em andamento" list stands in for an open one, which was empty that day: the markup is the same.
 */
const page = (name: string): string =>
  new TextDecoder('iso-8859-1').decode(
    readFileSync(join(__dirname, '__fixtures__', `selecao-${name}.html`)),
  );

const SELECON_RJ = 'https://selecon.selecao.net.br';
const SELECON_MT = 'https://selecon-mt.selecao.net.br';
const IBFC = 'https://ibfc.selecao.net.br';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const byUrl = (listings: SelecaoListing[], url: string) => {
  const listing = listings.find((item) => item.url === url);
  if (!listing) throw new Error(`no listing ${url}`);
  return toScrapedVacancy(listing);
};

describe('parseSelecaoList', () => {
  describe('Selecon theme', () => {
    const rj = parseSelecaoList(page('selecon-rj-abertos'), SELECON_RJ);
    const mt = parseSelecaoList(page('selecon-mt-abertos'), SELECON_MT);

    it('reads every competition on the list, with an absolute link', () => {
      expect(rj.map((item) => item.url)).toEqual([
        `${SELECON_RJ}/informacoes/73/`,
        `${SELECON_RJ}/informacoes/74/`,
      ]);
      expect(mt).toHaveLength(2);
    });

    it('splits the title into organization, state and role', () => {
      expect(byUrl(rj, `${SELECON_RJ}/informacoes/73/`)).toEqual({
        url: `${SELECON_RJ}/informacoes/73/`,
        title:
          'Concurso Público - Prefeitura Municipal de São Gonçalo - RJ - Guarda Municipal Nível II',
        organization: 'Prefeitura Municipal de São Gonçalo',
        region: 'RJ',
        roles: 'Guarda Municipal Nível II',
        education: [],
        openings: null,
        reserveList: false,
        salaryMax: null,
        deadline: day('2026-12-15'),
        status: 'open',
      });
    });

    it('takes the last registration day, not the fee exemption period', () => {
      expect(byUrl(mt, `${SELECON_MT}/informacoes/105/`).deadline).toEqual(
        day('2027-01-07'),
      );
    });

    it('reads a state written after the organization without a dash', () => {
      const vacancy = byUrl(mt, `${SELECON_MT}/informacoes/106/`);

      expect(vacancy.region).toBe('MT');
      expect(vacancy.organization).toBe(
        'Prefeitura Municipal de Barra do Garças',
      );
      expect(vacancy.roles).toBe('Médico da Estratégia Saúde da Família');
    });

    it('leaves the deadline unknown when the list only says registration is open', () => {
      expect(byUrl(mt, `${SELECON_MT}/informacoes/106/`).deadline).toBeNull();
    });

    it('uses the whole title as the role when it names none', () => {
      const vacancy = byUrl(mt, `${SELECON_MT}/informacoes/105/`);

      expect(vacancy.organization).toBe(
        'Secretaria Municipal de Educação, Esporte e Lazer Barra do Garças',
      );
      expect(vacancy.region).toBe('MT');
      expect(vacancy.roles).toBe('');
    });
  });

  describe('IBFC theme', () => {
    const ibfc = parseSelecaoList(page('ibfc-em-andamento'), IBFC);
    const at = (id: number) => byUrl(ibfc, `${IBFC}/informacoes/${id}/`);
    const titled = (pattern: RegExp) => {
      const listing = ibfc.find((item) => pattern.test(item.title));
      if (!listing) throw new Error(`no listing titled ${String(pattern)}`);
      return toScrapedVacancy(listing);
    };

    it('reads every competition and decodes the HTML entities', () => {
      expect(ibfc).toHaveLength(10);
      expect(at(497).organization).toBe(
        'Instituto Brasileiro de Formação e Capacitação',
      );
      expect(at(497).deadline).toEqual(day('2026-12-01'));
    });

    it('keeps the region unknown when the title names no state', () => {
      expect(at(497).region).toBeNull();
      expect(titled(/IBGE/).region).toBeNull();
    });

    it('reads the state from its full name', () => {
      expect(titled(/Pernambuco/).region).toBe('PE');
      expect(titled(/Bahia/).region).toBe('BA');
      expect(titled(/Espírito Santo/).region).toBe('ES');
      expect(titled(/Bombeiros/).region).toBe('PR');
    });

    it('separates lines of a rich title into organization and role', () => {
      const firefighters = titled(/Bombeiros/);

      expect(firefighters.organization).toBe('Corpo de Bombeiros Militar');
      expect(firefighters.roles).toBe('Soldado CBMPR-2025');
      expect(titled(/Pernambuco/).organization).toBe(
        'Tribunal de Justiça do Estado de Pernambuco',
      );
    });
  });

  it('returns nothing for a list the platform says is empty', () => {
    expect(parseSelecaoList(page('ibfc-abertos-empty'), IBFC)).toEqual([]);
  });

  it('fails loudly on a page that is neither a list nor an empty list', () => {
    expect(() =>
      parseSelecaoList('<html><body><p>Manutenção</p></body></html>', IBFC),
    ).toThrow(SelecaoFormatError);
  });

  it('fails loudly on an entry that does not link to its information page', () => {
    const html =
      '<a href="/outra/1/" class="lista-concurso"><span class="texto_cliente">X</span></a>';

    expect(() => parseSelecaoList(html, IBFC)).toThrow(SelecaoFormatError);
  });

  it('fails loudly on an entry without a title', () => {
    const html =
      '<a href="/informacoes/1/" class="lista-concurso"><span class="texto_cliente"> </span></a>';

    expect(() => parseSelecaoList(html, IBFC)).toThrow(SelecaoFormatError);
  });

  it('marks a cancelled or suspended competition as cancelled', () => {
    const html =
      '<a href="/informacoes/9/" class="lista-concurso"><span class="texto_cliente">Concurso Público - Prefeitura de X - SP - SUSPENSO</span></a>';
    const [listing] = parseSelecaoList(html, IBFC);

    expect(listing && toScrapedVacancy(listing).status).toBe('cancelled');
  });
});

describe('toScrapedVacancy', () => {
  const listing = (segments: string[]): SelecaoListing => ({
    url: 'https://x.test/informacoes/1/',
    title: segments.join(' - '),
    segments,
    registration: null,
  });

  it('takes a government as the organization when no body is named', () => {
    const vacancy = toScrapedVacancy(
      listing(['Processo Seletivo', 'Governo do Estado do Acre', 'Professor']),
    );

    expect(vacancy).toMatchObject({
      organization: 'Governo do Estado do Acre',
      region: 'AC',
      roles: 'Professor',
    });
  });

  it('falls back to the first part, then to the whole title', () => {
    expect(
      toScrapedVacancy(listing(['Concurso Público', 'Guarda Municipal']))
        .organization,
    ).toBe('Guarda Municipal');
    expect(toScrapedVacancy(listing(['Concurso Público'])).organization).toBe(
      'Concurso Público',
    );
  });
});

describe('segmentsOf', () => {
  it('splits on line breaks and spaced dashes, not on hyphens inside words', () => {
    expect(
      segmentsOf(
        '<p><b>Estado do Paran&aacute;<br/>PMPR-2025</b> - Soldado</p>',
      ),
    ).toEqual(['Estado do Paraná', 'PMPR-2025', 'Soldado']);
  });
});

describe('regionFromSegments', () => {
  it.each([
    [['Prefeitura de Itaboraí', 'RJ'], 'RJ'],
    [['Prefeitura Municipal de Cuiabá MT'], 'MT'],
    [['Governo do Estado de Mato Grosso do Sul'], 'MS'],
    [['Governo do Estado de Mato Grosso'], 'MT'],
    [['Tribunal de Justiça do Estado de São Paulo'], 'SP'],
    [['Governo do Distrito Federal'], 'DF'],
  ])('%j → %s', (segments, region) => {
    expect(regionFromSegments(segments)).toBe(region);
  });

  it.each([
    [['Tribunal Regional Federal da 5ª Região']],
    [['PREFEITURA DE PORTO SEGURO SE ORGANIZA']],
    [['Guarda Municipal Nível II']],
    [['BR']],
  ])('%j → unknown', (segments) => {
    expect(regionFromSegments(segments)).toBeNull();
  });
});
