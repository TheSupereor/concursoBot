import { readFileSync } from 'fs';
import { join } from 'path';
import { JsonHttpClient } from './cebraspe.source';
import { CesgranrioFormatError } from './cesgranrio.parser';
import { CESGRANRIO_SOURCE_ID, CesgranrioSource } from './cesgranrio.source';

/** The real answer of the API, recorded on 2026-12-03. */
const fixture: unknown = JSON.parse(
  readFileSync(join(__dirname, '__fixtures__', 'cesgranrio-api.json'), 'utf8'),
);

const API = 'https://cesgranrio.example.test/wp-json/wp/v2/concurso';

describe('CesgranrioSource', () => {
  let get: jest.Mock;
  let isAllowed: jest.Mock;
  let now: Date;

  const source = (maxAgeDays = 30) =>
    new CesgranrioSource(
      {
        apiUrl: API,
        userAgent: 'RadarConcursosBot/1.0 (+https://example.test/about)',
        timeoutMs: 1234,
        maxAgeDays,
      },
      { isAllowed },
      { get } as unknown as JsonHttpClient,
      () => now,
    );

  beforeEach(() => {
    get = jest.fn(() => Promise.resolve({ data: fixture }));
    isAllowed = jest.fn(() => Promise.resolve(true));
    now = new Date('2026-12-03T12:00:00.000Z');
  });

  it('is the cesgranrio source', () => {
    expect(source().id).toBe(CESGRANRIO_SOURCE_ID);
  });

  it('announces only competitions in progress published within the window', async () => {
    const vacancies = await source().fetch();

    // In the window: the school admission (dropped) and IBGE 2026.
    expect(vacancies.map((vacancy) => vacancy.title)).toEqual(['IBGE 2026']);
  });

  it('ignores the old posts on the first run, however many there are', async () => {
    now = new Date('2026-10-10T12:00:00.000Z');

    const vacancies = await source().fetch();

    // Posts published after "now" do not exist yet at that time; EPPGG is 8 days old.
    expect(vacancies.map((vacancy) => vacancy.title)).toEqual([
      'Concurso EPPGG – Bahia 2026',
      'Concurso Polícia Civil do Amapá 2026',
      'SEMA-MT 2026',
    ]);
  });

  it('widens or narrows the window as configured', async () => {
    expect(await source(1).fetch()).toEqual([]);
    // 150 days: IBGE, EPPGG, Polícia Civil do Amapá, SEMA-MT and Transpetro.
    expect((await source(150).fetch()).length).toBe(5);
  });

  it('asks for the plain address, so it never changes what the site caches for others', async () => {
    await source().fetch();

    expect(get).toHaveBeenCalledWith(API, {
      timeout: 1234,
      headers: {
        'User-Agent': 'RadarConcursosBot/1.0 (+https://example.test/about)',
        Accept: 'application/json',
      },
    });
  });

  it('reads nothing and fails when robots.txt forbids the address', async () => {
    isAllowed.mockResolvedValue(false);

    await expect(source().fetch()).rejects.toThrow(/robots\.txt/);
    expect(get).not.toHaveBeenCalled();
  });

  it('fails loudly when the answer changed shape', async () => {
    get.mockResolvedValue({ data: { code: 'rest_no_route' } });

    await expect(source().fetch()).rejects.toThrow(CesgranrioFormatError);
  });
});
