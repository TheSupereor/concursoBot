import { readFileSync } from 'fs';
import { join } from 'path';
import {
  CesgranrioFormatError,
  CesgranrioPost,
  isOngoingCompetition,
  parseCesgranrioPosts,
  publishedAt,
  toScrapedVacancy,
} from './cesgranrio.parser';

/**
 * The real answer of /wp-json/wp/v2/concurso, recorded on 2026-12-03. It is the trimmed shape the
 * site's cache served that day (only some fields); the full shape has more fields, never fewer.
 */
const fixture: unknown = JSON.parse(
  readFileSync(join(__dirname, '__fixtures__', 'cesgranrio-api.json'), 'utf8'),
);

const posts = parseCesgranrioPosts(fixture);
const byId = (id: number): CesgranrioPost => {
  const post = posts.find((item) => item.id === id);
  if (!post) throw new Error(`no post ${id}`);
  return post;
};

describe('parseCesgranrioPosts', () => {
  it('reads every post of the answer', () => {
    expect(posts).toHaveLength(37);
  });

  it('decodes the HTML entities of the title', () => {
    expect(byId(2303).title).toBe('Concurso EPPGG – Bahia 2026');
    expect(byId(2214).title).toBe('Concurso Polícia Civil do Amapá 2026');
  });

  it('accepts the full shape of a post, with fields it does not use', () => {
    const [full] = parseCesgranrioPosts([
      {
        id: 1,
        date: '2026-11-23T15:50:33',
        date_gmt: '2026-11-23T18:50:33',
        link: 'https://www.cesgranrio.org.br/concurso/x/',
        title: { rendered: 'X 2026' },
        content: { rendered: '<p>…</p>', protected: false },
        class_list: ['post-1', 'page_category-em-andamento'],
      },
    ]);

    expect(full?.categories).toEqual(['em-andamento']);
  });

  it.each([
    ['an object instead of a list', { posts: [] }],
    ['a post without a link', [{ id: 1, date_gmt: '2026-11-23T18:50:33' }]],
    [
      'a post without its classes, which carry the category',
      [
        {
          id: 1,
          date_gmt: '2026-11-23T18:50:33',
          link: 'https://www.cesgranrio.org.br/concurso/x/',
          title: { rendered: 'X' },
        },
      ],
    ],
    [
      'a date that is not a date',
      [
        {
          id: 1,
          date_gmt: 'ontem',
          link: 'https://www.cesgranrio.org.br/concurso/x/',
          title: { rendered: 'X' },
          class_list: [],
        },
      ],
    ],
  ])('fails loudly on %s', (_, body) => {
    expect(() => parseCesgranrioPosts(body)).toThrow(CesgranrioFormatError);
  });
});

describe('publishedAt', () => {
  it('reads the publication date as UTC', () => {
    expect(publishedAt(byId(2328))).toEqual(
      new Date('2026-11-05T13:23:05.000Z'),
    );
  });
});

describe('isOngoingCompetition', () => {
  it('keeps competitions in progress', () => {
    expect(isOngoingCompetition(byId(2328))).toBe(true);
    expect(isOngoingCompetition(byId(2214))).toBe(true);
  });

  it('drops finished competitions', () => {
    expect(isOngoingCompetition(byId(1930))).toBe(false);
  });

  it.each([
    [1916, 'a university entrance exam'],
    [2403, 'a school admission'],
  ])('drops post %d, %s', (id) => {
    expect(isOngoingCompetition(byId(id))).toBe(false);
  });

  it('drops a certification exam', () => {
    const post: CesgranrioPost = {
      ...byId(2328),
      title: 'Exame de Suficiência CFC 2026',
    };
    expect(isOngoingCompetition(post)).toBe(false);
  });
});

describe('toScrapedVacancy', () => {
  it('links to the competition page and keeps unknown data unknown', () => {
    expect(toScrapedVacancy(byId(2328))).toEqual({
      url: 'https://www.cesgranrio.org.br/concurso/ibge-2026/',
      title: 'IBGE 2026',
      organization: 'IBGE',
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
    [2214, 'Polícia Civil do Amapá', 'AP'],
    [2303, 'EPPGG', 'BA'],
    [2177, 'SEMA-MT', 'MT'],
    [2163, 'Transpetro', null],
    [1930, 'Caixa Econômica Federal', null],
  ])('post %d: %s, region %s', (id, organization, region) => {
    expect(toScrapedVacancy(byId(id))).toMatchObject({ organization, region });
  });
});
