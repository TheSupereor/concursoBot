import { Logger } from '@nestjs/common';
import { readFileSync } from 'fs';
import { join } from 'path';
import { AocpFormatError } from './aocp.parser';
import { AOCP_SOURCE_ID, AocpSource } from './aocp.source';
import { JsonHttpClient } from './cebraspe.source';

/** Real answers recorded on 2026-12-03. */
const fixture = JSON.parse(
  readFileSync(join(__dirname, '__fixtures__', 'aocp-api.json'), 'utf8'),
) as Record<string, unknown>;

const SITE = 'https://aocp.example.test';
const statusUrl = (status: string) => `${SITE}/api/concursos?status=${status}`;

describe('AocpSource', () => {
  let answers: Map<string, unknown>;
  let get: jest.Mock;
  let sleep: jest.Mock;
  let isAllowed: jest.Mock;

  const source = () =>
    new AocpSource(
      {
        siteUrl: SITE,
        userAgent: 'RadarConcursosBot/1.0 (+https://example.test/about)',
        timeoutMs: 1234,
        delayMs: 500,
      },
      { isAllowed },
      { get } as unknown as JsonHttpClient,
      sleep,
    );

  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterAll(() => jest.restoreAllMocks());

  beforeEach(() => {
    answers = new Map([
      [statusUrl('NEW'), fixture.NEW],
      [statusUrl('SUBSCRIBE'), fixture.SUBSCRIBE],
    ]);
    get = jest.fn((url: string) =>
      answers.has(url)
        ? Promise.resolve({ data: answers.get(url) })
        : Promise.reject(new Error(`503 ${url}`)),
    );
    sleep = jest.fn(() => Promise.resolve());
    isAllowed = jest.fn(() => Promise.resolve(true));
  });

  it('is the aocp source', () => {
    expect(source().id).toBe(AOCP_SOURCE_ID);
  });

  it('reads the announced competitions and those open for registration', async () => {
    const vacancies = await source().fetch();

    expect(vacancies.map((vacancy) => vacancy.url)).toEqual([
      `${SITE}/concursos/730`,
      `${SITE}/concursos/729`,
      `${SITE}/concursos/714`,
      `${SITE}/concursos/701`,
      `${SITE}/concursos/724`,
    ]);
  });

  it('announces a competition listed under both statuses once', async () => {
    answers.set(statusUrl('SUBSCRIBE'), fixture.NEW);

    expect(await source().fetch()).toHaveLength(1);
  });

  it('identifies itself, with a timeout, and pauses between the two requests', async () => {
    await source().fetch();

    expect(get).toHaveBeenCalledWith(statusUrl('NEW'), {
      timeout: 1234,
      headers: {
        'User-Agent': 'RadarConcursosBot/1.0 (+https://example.test/about)',
        Accept: 'application/json',
      },
    });
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(500);
  });

  it('keeps the other status when one cannot be read', async () => {
    answers.delete(statusUrl('NEW'));

    expect(await source().fetch()).toHaveLength(4);
  });

  it('fails when no status could be read', async () => {
    answers.clear();

    await expect(source().fetch()).rejects.toThrow(
      'No Instituto AOCP list could be read',
    );
  });

  it('fails loudly when an answer changed shape', async () => {
    answers.set(statusUrl('NEW'), { error: 'moved' });

    await expect(source().fetch()).rejects.toThrow(AocpFormatError);
  });

  it('reads nothing robots.txt forbids', async () => {
    isAllowed.mockResolvedValue(false);

    await expect(source().fetch()).rejects.toThrow(
      'No Instituto AOCP list could be read',
    );
    expect(get).not.toHaveBeenCalled();
  });
});
