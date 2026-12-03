import {
  AppConfig,
  KNOWN_VACANCY_SOURCES,
} from '../../shared/config/app.config';
import { CEBRASPE_SOURCE_ID } from './cebraspe.source';
import { createVacancySources } from './vacancy-sources.factory';

const config = (enabledSources: string[]): AppConfig =>
  ({
    scraper: {
      enabledSources,
      intervalMinutes: 60,
      runOnStart: false,
      userAgent: 'TestBot/1.0',
      cebraspe: {
        apiUrl: 'https://api.example.test/cebraspe',
        siteUrl: 'https://cebraspe.example.test',
        requestDelayMs: 0,
      },
      cesgranrio: {
        apiUrl: 'https://cesgranrio.example.test/wp-json/wp/v2/concurso',
        maxAgeDays: 30,
      },
      aocp: {
        siteUrl: 'https://aocp.example.test',
        requestDelayMs: 0,
      },
      consulplan: { siteUrl: 'https://consulplan.example.test' },
      ibade: { portalUrl: 'https://ibade.example.test' },
      selecao: {
        baseUrls: {
          selecon: ['https://selecon.example.test'],
          ibfc: ['https://ibfc.example.test'],
        },
        requestDelayMs: 0,
      },
    },
  }) as unknown as AppConfig;

describe('createVacancySources', () => {
  it('builds nothing when no source is enabled', () => {
    expect(createVacancySources(config([]))).toEqual([]);
  });

  it('builds the Cebraspe source when it is enabled', () => {
    const sources = createVacancySources(config([CEBRASPE_SOURCE_ID]));

    expect(sources.map((source) => source.id)).toEqual([CEBRASPE_SOURCE_ID]);
  });

  it('builds one selecao.net.br source per organizer, each with its own id', () => {
    const sources = createVacancySources(config(['selecon', 'ibfc']));

    expect(sources.map((source) => source.id)).toEqual(['selecon', 'ibfc']);
  });

  it('fails clearly for a source it does not know', () => {
    expect(() => createVacancySources(config(['nope']))).toThrow(
      /unknown vacancy source: nope/i,
    );
  });

  it('knows every source the configuration accepts', () => {
    // The configuration validates ids against this list; each one must be buildable.
    for (const id of KNOWN_VACANCY_SOURCES) {
      expect(() => createVacancySources(config([id]))).not.toThrow();
    }
  });
});
