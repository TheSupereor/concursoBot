// Reads the real vacancy sources once and checks that the adapters still understand them.
//
// The sources are not documented APIs (Cebraspe's is the internal JSON API behind its website),
// so they can change without notice. The previous scraper stayed silently broken for
// months because nothing watched it. This runs weekly in CI (.github/workflows/scraper-health.yml)
// and can be run by hand:
//
//   npm run build && npm run scraper:check              # every source
//   npm run build && npm run scraper:check -- cebraspe  # one source
//
// Selecon and IBFC are read from the selecao.net.br platform, whose list pages are HTML.
//
// Requests are polite: honest User-Agent, robots.txt respected, pauses between requests.
const {
  createVacancySources,
} = require('../dist/infrastructure/scraper/vacancy-sources.factory.js');
const { isRegion } = require('../dist/domain/value-objects/region.js');
const {
  KNOWN_VACANCY_SOURCES,
} = require('../dist/shared/config/app.config.js');

const config = (enabledSources) => ({
  scraper: {
    enabledSources,
    userAgent:
      process.env.SCRAPER_USER_AGENT ||
      'RadarConcursosBot/1.0 (+https://github.com/TheSupereor/concursoBot)',
    cebraspe: {
      apiUrl: 'https://apis.cebraspe.org.br/cebraspe',
      siteUrl: 'https://www.cebraspe.org.br',
      requestDelayMs: 1000,
    },
    cesgranrio: {
      apiUrl: 'https://www.cesgranrio.org.br/wp-json/wp/v2/concurso',
      maxAgeDays: 30,
    },
    aocp: {
      siteUrl: 'https://www.institutoaocp.org.br',
      requestDelayMs: 1000,
    },
    consulplan: { siteUrl: 'https://www.institutoconsulplan.org.br' },
    ibade: { portalUrl: 'https://portal.ibade.selecao.site' },
    selecao: {
      baseUrls: {
        selecon: [
          'https://selecon.selecao.net.br',
          'https://selecon-mt.selecao.net.br',
        ],
        ibfc: ['https://ibfc.selecao.net.br'],
      },
      requestDelayMs: 1000,
    },
  },
});

const ratio = (items, predicate) =>
  items.length === 0 ? 1 : items.filter(predicate).length / items.length;

// What "healthy" means differs by source. Cebraspe lists only the competitions announced or open
// right now, which can legitimately be none: its format is validated by the adapter itself,
// which throws when the API changes.
const CHECKS = {
  cebraspe: (vacancies) => [
    ['the API answered in the known format', true, `${vacancies.length}`],
    [
      'every competition links to its page',
      ratio(vacancies, (v) =>
        v.url.startsWith('https://www.cebraspe.org.br/concursos/'),
      ) === 1,
      ratio(vacancies, (v) =>
        v.url.startsWith('https://www.cebraspe.org.br/concursos/'),
      ),
    ],
    [
      'every reported region is valid',
      ratio(vacancies, (v) => v.region === null || isRegion(v.region)) === 1,
      ratio(vacancies, (v) => v.region === null || isRegion(v.region)),
    ],
    [
      'competitions have their roles',
      ratio(vacancies, (v) => v.roles.length > 0) >= 0.5,
      ratio(vacancies, (v) => v.roles.length > 0),
    ],
  ],
};

// The selecao.net.br adapter throws on a page in an unknown layout, so reading it at all is the
// main check. An empty open list is normal (IBFC often has none).
const selecaoChecks = (hosts) => (vacancies) => [
  ['the list pages are in the known layout', true, `${vacancies.length}`],
  [
    'every competition links to its information page',
    ratio(vacancies, (v) => hosts.test(v.url)) === 1,
    ratio(vacancies, (v) => hosts.test(v.url)),
  ],
  [
    'every reported region is valid',
    ratio(vacancies, (v) => v.region === null || isRegion(v.region)) === 1,
    ratio(vacancies, (v) => v.region === null || isRegion(v.region)),
  ],
  [
    'every competition has an organization',
    ratio(vacancies, (v) => v.organization.length > 0) === 1,
    ratio(vacancies, (v) => v.organization.length > 0),
  ],
];
// Cesgranrio announces only recent posts, so an empty result is normal; the adapter validates the
// answer itself and throws when the API changes.
CHECKS.cesgranrio = (vacancies) => [
  ['the API answered in the known format', true, `${vacancies.length}`],
  [
    'every competition links to its page',
    ratio(vacancies, (v) =>
      v.url.startsWith('https://www.cesgranrio.org.br/concurso/'),
    ) === 1,
    ratio(vacancies, (v) =>
      v.url.startsWith('https://www.cesgranrio.org.br/concurso/'),
    ),
  ],
  [
    'every reported region is valid',
    ratio(vacancies, (v) => v.region === null || isRegion(v.region)) === 1,
    ratio(vacancies, (v) => v.region === null || isRegion(v.region)),
  ],
];
// Instituto AOCP's API is undocumented; the adapter validates every answer and throws on a change.
CHECKS.aocp = (vacancies) => [
  ['the API answered in the known format', true, `${vacancies.length}`],
  [
    'every competition links to its page',
    ratio(vacancies, (v) =>
      /^https:\/\/www\.institutoaocp\.org\.br\/concursos\/\d+$/.test(v.url),
    ) === 1,
    ratio(vacancies, (v) =>
      /^https:\/\/www\.institutoaocp\.org\.br\/concursos\/\d+$/.test(v.url),
    ),
  ],
  [
    'every reported region is valid',
    ratio(vacancies, (v) => v.region === null || isRegion(v.region)) === 1,
    ratio(vacancies, (v) => v.region === null || isRegion(v.region)),
  ],
  [
    'most competitions have a registration deadline',
    ratio(vacancies, (v) => v.deadline !== null) >= 0.5,
    ratio(vacancies, (v) => v.deadline !== null),
  ],
];
// Consulplan's page has an "open / new" section that can be empty; the adapter throws when the
// section itself is gone.
CHECKS.consulplan = (vacancies) => [
  ['the page is in the known layout', true, `${vacancies.length}`],
  [
    'every competition links to its page on the site',
    ratio(vacancies, (v) =>
      v.url.startsWith('https://www.institutoconsulplan.org.br/'),
    ) === 1,
    ratio(vacancies, (v) =>
      v.url.startsWith('https://www.institutoconsulplan.org.br/'),
    ),
  ],
  [
    'every reported region is valid',
    ratio(vacancies, (v) => v.region === null || isRegion(v.region)) === 1,
    ratio(vacancies, (v) => v.region === null || isRegion(v.region)),
  ],
  [
    'most competitions name their state',
    ratio(vacancies, (v) => v.region !== null) >= 0.5,
    ratio(vacancies, (v) => v.region !== null),
  ],
];
// IBADE's "abertos" tab is often small or empty; the adapter throws when the tab itself is gone.
CHECKS.ibade = (vacancies) => [
  ['the page is in the known layout', true, `${vacancies.length}`],
  [
    'every competition links to its notice page',
    ratio(vacancies, (v) =>
      /^https:\/\/portal\.ibade\.selecao\.site\/edital\/ver\/\d+$/.test(v.url),
    ) === 1,
    ratio(vacancies, (v) =>
      /^https:\/\/portal\.ibade\.selecao\.site\/edital\/ver\/\d+$/.test(v.url),
    ),
  ],
  [
    'every reported region is valid',
    ratio(vacancies, (v) => v.region === null || isRegion(v.region)) === 1,
    ratio(vacancies, (v) => v.region === null || isRegion(v.region)),
  ],
];
CHECKS.selecon = selecaoChecks(
  /^https:\/\/selecon(-mt)?\.selecao\.net\.br\/informacoes\/\d+\/$/,
);
CHECKS.ibfc = selecaoChecks(
  /^https:\/\/ibfc\.selecao\.net\.br\/informacoes\/\d+\/$/,
);

// Numbers are shares (0 to 1); counts are passed as strings.
const format = (value) =>
  typeof value === 'number' ? `${Math.round(value * 100)}%` : value;

async function check(id) {
  const [source] = createVacancySources(config([id]));
  const vacancies = await source.fetch();

  console.log(`\n${id}: ${vacancies.length} vacancies`);
  let healthy = true;
  for (const [label, ok, value] of CHECKS[id](vacancies)) {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label} (${format(value)})`);
    if (!ok) healthy = false;
  }
  return healthy;
}

(async () => {
  const requested = process.argv.slice(2);
  const ids = requested.length > 0 ? requested : [...KNOWN_VACANCY_SOURCES];

  let failed = false;
  for (const id of ids) {
    if (!CHECKS[id]) {
      console.error(`Unknown source: ${id}`);
      failed = true;
      continue;
    }
    try {
      if (!(await check(id))) failed = true;
    } catch (error) {
      console.error(`\n${id}: check failed: ${error.message}`);
      failed = true;
    }
  }

  if (failed) {
    console.error(
      '\nA live source no longer matches what its adapter expects. Check it.',
    );
    process.exit(1);
  }
  console.log('\nAll live sources healthy.');
})();
