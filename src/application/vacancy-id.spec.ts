import { vacancyId } from './vacancy-id';

describe('vacancyId', () => {
  const url = 'https://example.test/noticias/prefeitura-exemplo';

  it('is stable for the same source and address', () => {
    expect(vacancyId('source-a', url)).toBe(vacancyId('source-a', url));
  });

  it('is a fixed-size hex digest, whatever the address length', () => {
    expect(vacancyId('source-a', url)).toMatch(/^[0-9a-f]{64}$/);
    expect(vacancyId('source-a', `${url}/${'x'.repeat(2000)}`)).toMatch(
      /^[0-9a-f]{64}$/,
    );
  });

  it('differs between sources, so two sources can never collide', () => {
    expect(vacancyId('source-a', url)).not.toBe(vacancyId('source-b', url));
  });

  it('differs between addresses', () => {
    expect(vacancyId('source-a', url)).not.toBe(
      vacancyId('source-a', `${url}-2`),
    );
  });

  describe('treats cosmetic variations of the same address as one vacancy', () => {
    it.each([
      ['a trailing slash', `${url}/`],
      ['a fragment', `${url}#comentarios`],
      [
        'an upper-case host',
        'https://EXAMPLE.test/noticias/prefeitura-exemplo',
      ],
      ['tracking parameters', `${url}?utm_source=feed&utm_medium=rss`],
    ])('%s', (_label, variation) => {
      expect(vacancyId('source-a', variation)).toBe(vacancyId('source-a', url));
    });

    it('but keeps parameters that identify a different page', () => {
      expect(vacancyId('source-a', `${url}?id=1`)).not.toBe(
        vacancyId('source-a', `${url}?id=2`),
      );
    });
  });

  it('still produces an id for something that is not a valid address', () => {
    expect(vacancyId('source-a', 'not a url')).toMatch(/^[0-9a-f]{64}$/);
  });
});
