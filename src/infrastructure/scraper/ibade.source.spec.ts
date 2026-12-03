import { readFileSync } from 'fs';
import { join } from 'path';
import { TextHttpClient } from './consulplan.source';
import { IbadeFormatError } from './ibade.parser';
import { IBADE_SOURCE_ID, IbadeSource } from './ibade.source';

/** The real /edital page, recorded on 2026-12-03. */
const page = readFileSync(
  join(__dirname, '__fixtures__', 'ibade-edital.html'),
  'utf8',
);

const PORTAL = 'https://ibade.example.test';

describe('IbadeSource', () => {
  let get: jest.Mock;
  let isAllowed: jest.Mock;

  const source = () =>
    new IbadeSource(
      {
        portalUrl: PORTAL,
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

  it('is the ibade source', () => {
    expect(source().id).toBe(IBADE_SOURCE_ID);
  });

  it('announces the competitions open for registration, read in one request', async () => {
    const vacancies = await source().fetch();

    expect(vacancies).toHaveLength(2);
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith(`${PORTAL}/edital`, {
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

    await expect(source().fetch()).rejects.toThrow(IbadeFormatError);
  });

  it('fails loudly when the answer is not text', async () => {
    get.mockResolvedValue({ data: { editais: [] } });

    await expect(source().fetch()).rejects.toThrow(IbadeFormatError);
  });
});
