import { Logger } from '@nestjs/common';
import { readFileSync } from 'fs';
import { join } from 'path';
import { SelecaoFormatError } from './selecao.parser';
import { PageHttpClient, SelecaoSource } from './selecao.source';

/** Real list pages recorded on 2026-12-03, as the ISO-8859-1 bytes the platform serves. */
const bytes = (name: string): Buffer =>
  readFileSync(join(__dirname, '__fixtures__', `selecao-${name}.html`));

const RJ = 'https://selecon.example.test';
const MT = 'https://selecon-mt.example.test';
const LATIN1 = 'text/html; charset=ISO-8859-1';
const originOf = (url: string): string => new URL(url).origin;

describe('SelecaoSource', () => {
  let pages: Map<string, { body: Buffer; contentType: string } | Error>;
  let get: jest.Mock;
  let sleep: jest.Mock;
  let isAllowed: jest.Mock;
  let robotsFor: jest.Mock;

  const source = (hosts = [RJ, MT]) =>
    new SelecaoSource(
      {
        id: 'selecon',
        baseUrls: hosts,
        userAgent: 'RadarConcursosBot/1.0 (+https://example.test/about)',
        timeoutMs: 1234,
        delayMs: 500,
      },
      robotsFor,
      { get } as unknown as PageHttpClient,
      sleep,
    );

  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterAll(() => jest.restoreAllMocks());

  beforeEach(() => {
    pages = new Map([
      [
        `${RJ}/index/abertos/`,
        { body: bytes('selecon-rj-abertos'), contentType: LATIN1 },
      ],
      [
        `${MT}/index/abertos/`,
        { body: bytes('selecon-mt-abertos'), contentType: LATIN1 },
      ],
    ]);
    get = jest.fn((url: string) => {
      const page = pages.get(url);
      if (!page) return Promise.reject(new Error(`404 ${url}`));
      if (page instanceof Error) return Promise.reject(page);
      return Promise.resolve({
        data: page.body,
        headers: { 'content-type': page.contentType },
      });
    });
    sleep = jest.fn(() => Promise.resolve());
    isAllowed = jest.fn(() => Promise.resolve(true));
    robotsFor = jest.fn(() => ({ isAllowed }));
  });

  it('reads the open list of every host of the organizer', async () => {
    const vacancies = await source().fetch();

    expect(vacancies.map((vacancy) => vacancy.url)).toEqual([
      `${RJ}/informacoes/73/`,
      `${RJ}/informacoes/74/`,
      `${MT}/informacoes/105/`,
      `${MT}/informacoes/106/`,
    ]);
  });

  it('decodes the page with the charset the server declares', async () => {
    const [first] = await source([RJ]).fetch();

    expect(first?.organization).toBe('Prefeitura Municipal de São Gonçalo');
  });

  it('decodes a UTF-8 page too, should the platform switch', async () => {
    const html = new TextDecoder('iso-8859-1').decode(
      bytes('selecon-rj-abertos'),
    );
    pages.set(`${RJ}/index/abertos/`, {
      body: Buffer.from(html, 'utf8'),
      contentType: 'text/html; charset=UTF-8',
    });

    const [first] = await source([RJ]).fetch();

    expect(first?.organization).toBe('Prefeitura Municipal de São Gonçalo');
  });

  it('decodes as ISO-8859-1 when the server declares no charset', async () => {
    get.mockResolvedValue({ data: bytes('selecon-rj-abertos'), headers: {} });

    const [first] = await source([RJ]).fetch();

    expect(first?.organization).toBe('Prefeitura Municipal de São Gonçalo');
  });

  it('skips a host whose answer is not a page', async () => {
    get.mockImplementation((url: string) =>
      Promise.resolve(
        originOf(url) === RJ
          ? { data: 'not bytes', headers: null }
          : { data: bytes('selecon-mt-abertos'), headers: {} },
      ),
    );

    const vacancies = await source().fetch();

    expect(vacancies.map((vacancy) => vacancy.url)).toEqual([
      `${MT}/informacoes/105/`,
      `${MT}/informacoes/106/`,
    ]);
  });

  it('survives a client that rejects with something other than an Error', async () => {
    get.mockImplementation((url: string) =>
      originOf(url) === RJ
        ? Promise.reject(new Error('boom'))
        : // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the case under test
          Promise.reject('socket hang up'),
    );

    await expect(source().fetch()).rejects.toThrow(
      'No selecon list could be read',
    );
  });

  it('reads robots.txt once per host across runs', async () => {
    const reader = source();
    await reader.fetch();
    await reader.fetch();

    expect(robotsFor).toHaveBeenCalledTimes(2);
  });

  it('identifies itself and asks for raw bytes, with a timeout', async () => {
    await source([RJ]).fetch();

    expect(get).toHaveBeenCalledWith(`${RJ}/index/abertos/`, {
      timeout: 1234,
      responseType: 'arraybuffer',
      headers: {
        'User-Agent': 'RadarConcursosBot/1.0 (+https://example.test/about)',
        Accept: 'text/html',
      },
    });
  });

  it('pauses between two requests, not before the first', async () => {
    await source().fetch();

    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(500);
  });

  it('asks the robots.txt of each host before reading it', async () => {
    isAllowed.mockImplementation((url: string) =>
      Promise.resolve(originOf(url) !== MT),
    );

    const vacancies = await source().fetch();

    expect(robotsFor).toHaveBeenCalledWith(RJ);
    expect(robotsFor).toHaveBeenCalledWith(MT);
    expect(get).toHaveBeenCalledTimes(1);
    expect(vacancies).toHaveLength(2);
  });

  it('keeps the other hosts when one cannot be reached', async () => {
    pages.set(`${MT}/index/abertos/`, new Error('timeout'));

    expect(await source().fetch()).toHaveLength(2);
  });

  it('fails when no host could be read', async () => {
    pages.clear();

    await expect(source().fetch()).rejects.toThrow(
      'No selecon list could be read',
    );
  });

  it('fails loudly when a host changed its layout, even if another one is fine', async () => {
    pages.set(`${MT}/index/abertos/`, {
      body: Buffer.from('<html><body>Em manutenção</body></html>'),
      contentType: LATIN1,
    });

    await expect(source().fetch()).rejects.toThrow(SelecaoFormatError);
  });

  it('reports a failure when robots.txt forbids every host, without reading any', async () => {
    isAllowed.mockResolvedValue(false);

    await expect(source().fetch()).rejects.toThrow(
      'No selecon list could be read',
    );
    expect(get).not.toHaveBeenCalled();
  });
});
