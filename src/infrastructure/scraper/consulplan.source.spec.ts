import { readFileSync } from 'fs';
import { join } from 'path';
import { ConsulplanFormatError } from './consulplan.parser';
import {
  CONSULPLAN_SOURCE_ID,
  ConsulplanSource,
  TextHttpClient,
} from './consulplan.source';

/** The real /Concursos page, recorded on 2026-12-03. */
const page = readFileSync(
  join(__dirname, '__fixtures__', 'consulplan-concursos.html'),
  'utf8',
);

const SITE = 'https://consulplan.example.test';

describe('ConsulplanSource', () => {
  let get: jest.Mock;
  let isAllowed: jest.Mock;

  const source = () =>
    new ConsulplanSource(
      {
        siteUrl: SITE,
        userAgent: 'RadarConcursosBot/1.0 (+https://example.test/about)',
        timeoutMs: 1234,
      },
      { isAllowed },
      { get } as unknown as TextHttpClient,
    );

  beforeEach(() => {
    get = jest.fn(() => Promise.resolve({ data: page }));
    isAllowed = jest.fn(() => Promise.resolve(true));
  });

  it('is the consulplan source', () => {
    expect(source().id).toBe(CONSULPLAN_SOURCE_ID);
  });

  it('announces the competitions open or new, read in one request', async () => {
    const vacancies = await source().fetch();

    expect(vacancies).toHaveLength(6);
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith(`${SITE}/Concursos`, {
      timeout: 1234,
      responseType: 'text',
      headers: {
        'User-Agent': 'RadarConcursosBot/1.0 (+https://example.test/about)',
        Accept: 'text/html',
      },
    });
  });

  it('reads nothing and fails when robots.txt forbids the page', async () => {
    isAllowed.mockResolvedValue(false);

    await expect(source().fetch()).rejects.toThrow(/robots\.txt/);
    expect(get).not.toHaveBeenCalled();
  });

  it('fails loudly when the page changed layout', async () => {
    get.mockResolvedValue({ data: '<html><body>Manutenção</body></html>' });

    await expect(source().fetch()).rejects.toThrow(ConsulplanFormatError);
  });

  it('fails loudly when the answer is not text', async () => {
    get.mockResolvedValue({ data: { concursos: [] } });

    await expect(source().fetch()).rejects.toThrow(ConsulplanFormatError);
  });
});
