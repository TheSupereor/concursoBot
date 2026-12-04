# Radar de Concursos

[![CI](https://github.com/TheSupereor/concursoBot/actions/workflows/ci.yml/badge.svg)](https://github.com/TheSupereor/concursoBot/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Status](https://img.shields.io/badge/status-work_in_progress-orange)

A Telegram bot that watches Brazilian public-sector job postings ("concursos"), filters them by each
subscriber's preferences (area, region, minimum salary) and sends real-time alerts to paying subscribers.

> **Status: work in progress. Not ready for real users.** The project is being hardened in public,
> phase by phase. See the [progress board](#progress-board) for what works today and what does not.

## How it works

```
 Scraper (cron) ──▶ RabbitMQ ──▶ Consumer ──▶ Matching ──▶ Telegram alerts
                      │  (retry + DLQ)              ▲
 Stripe webhooks ─────┴──▶ Subscriptions ───────────┘
 Telegram commands ──────▶ Preferences / billing
```

- **Scraper** collects postings and publishes them to a queue.
- **Consumer** matches each posting against active subscribers and notifies them, idempotently.
- **Stripe** activates and cancels subscriptions through signed webhooks.
- **Bot commands:** `/start`, `/areas`, `/minhas_areas`, `/salario`, `/assinar`, `/status`, `/fontes`.

## Tech stack

NestJS · TypeScript · MySQL (TypeORM) · RabbitMQ · Telegraf · Stripe · Docker · GitHub Actions

Architecture: hexagonal (ports and adapters) with a pure domain layer, enforced in CI. See [`docs/architecture.md`](docs/architecture.md) and the [decision records](docs/adr/README.md).

## Progress board

Legend: ✅ done · 🚧 in progress · 📋 planned

| Phase                            | Status | Scope                                                                                                                                                                                   |
| -------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0. Baseline and repo hygiene     | ✅     | CI, license, commit conventions, Dockerfile, README                                                                                                                                     |
| 1. Critical fixes                | ✅     | 9 of 9 fixes done. Billing, idempotency and messaging bugs, each with a regression test                                                                                                 |
| 2. Architecture and code quality | ✅     | Naming, persistence layer, domain model, validated config and modules, strict TypeScript and lint, architecture rules in CI, docs and ADRs                                              |
| 3. Messaging and data            | ✅     | Retry queues, migrations, matching in SQL, transactional saves. Vacancy persistence moves to phase 4 with the scraper                                                                   |
| 4. Vacancy sources               | ✅     | PCI listing parser, ingestion pipeline with persisted vacancies, polite runtime (robots.txt, locking, weekly layout check). PCI was later removed: its terms forbid scraping (ADR 0016) |
| 5. Testing and CI                | ✅     | Coverage thresholds per layer, bot handlers tested, smoke test and integration tests in CI, dependency audit, CodeQL, automated releases                                                |
| 6. Security, GDPR and operations | 📋     | Hardened image, health checks, metrics, data export/erasure                                                                                                                             |
| 7. Documentation                 | 📋     | Architecture docs, ADRs in English, demo                                                                                                                                                |
| 8. Product features              | 📋     | Pause mode, digest, i18n, billing portal                                                                                                                                                |

### Launch milestones

| Milestone                 | Status | Meaning                                                                                                                               |
| ------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| M1: local stack in Docker | ✅     | `docker compose up --build` runs MySQL, RabbitMQ and the app; checked in containers with the real Telegram token and Stripe test keys |
| M2: closed beta           | 📋     | Friends and testers, Stripe in test mode                                                                                              |
| M3: paying customers      | 📋     | Hosted 24/7, Stripe live, privacy requirements met                                                                                    |

### What changed recently

- **Closed-beta blockers fixed** (found by a readiness audit):
  - `/areas` now offers "Qualquer área" first. A competition whose organizer does not say the role is classified OUTROS, and only that choice receives it; it was 9 of the 21 open competitions on 2026-12-03, and nobody could choose it.
  - The bot no longer promises alerts before payment: `/start`, the area confirmation and `/status` point to `/assinar` while the subscription is inactive, and the activation message points to `/areas` or `/status`.
  - After checkout, Stripe sends the user back to the bot's chat (`https://t.me/<bot>`) instead of the `seusite.com` placeholder. `STRIPE_SUCCESS_URL` and `STRIPE_CANCEL_URL` are optional and must be URLs.
  - Every state can be chosen as a region (10 of 27 before), an area added after `/salario` keeps the minimum salary, and the salary texts say that salaries equal to the minimum, or not published, also pass.
  - Vacancies are published as persistent messages, so a RabbitMQ restart no longer loses the ones waiting in the queue (they were already recorded, so they would never have been announced).
  - Production refuses to start without `ADMIN_TELEGRAM_ID`, and any other mode warns at start-up that the dead-letter queue is not watched.
  - The area classifier no longer tags "Juiz de Fora" as Tribunais, "Policlínica" as Policial, "escolaridade" as Educação or "Bombeiro Hidráulico" as Policial; "Defensor" now counts as Tribunais.
  - `docker-compose.yml` publishes every port on 127.0.0.1 only, so the stack is safe to run on a server.
- **Shadow-mode coverage report**: `npm run sources:coverage` counts the new competitions each source finds per week, from the `vacancies` table, and checks them against the closed-beta bar (at least 5 a week on average over 4 weeks). The first run's backlog of already-open competitions is left out. See [Measuring coverage in shadow mode](#measuring-coverage-in-shadow-mode).
- **New source: IBADE**, read from the `/edital` page of its competition portal (`portal.ibade.selecao.site`). Only the "abertos" tab (open for registration) is read; the ongoing, finished, future and suspended tabs are ignored. Each card gives the process type and number, the organization and the notice link. The deadline is published only in the notice PDF, so it stays unknown, and the state is read only from a code suffix ("CREF22/ES") or "Estado de ...". This completes the list of organizers planned in ADR 0015.
- **New source: Instituto Consulplan**, read from its single `/Concursos` page (the site's `/api/` is disallowed in `robots.txt` and never touched). Only the "Inscrições abertas / Novos" section is read; the ongoing and finished sections on the same page are ignored. The state comes from the "/UF" suffix of the organization ("Câmara Municipal de Unaí/MG"). No deadline, role or salary is published, so a competition is announced when it first appears in that section.
- **New source: Instituto AOCP**, read from the JSON API behind its website (`/api/concursos`, the "just announced" and "open for registration" lists). The API's status flag is stale (it listed a competition closed in 2020 as open), so whether registration is open comes from the registration deadline, which ingestion already checks; suspended competitions are skipped. The state comes from the organization's name ("... de Goiás - GO", "Polícia Militar de Pernambuco"). Roles, salary and openings exist in the API but are always empty, so they stay unknown.
- **New source: Cesgranrio**, read from the standard WordPress REST API of its site (`/wp-json/wp/v2/concurso`). The posts carry no registration dates, so a competition is announced when it is newly published: in progress and published within the last 30 days (`CESGRANRIO_MAX_AGE_DAYS`), which also keeps the first run from announcing years of old posts. University entrance exams, school admissions and certification exams share the post type and are filtered out. The state is read from the title ("Polícia Civil do Amapá", "SEMA-MT"). The site's cache ignores the query string, so the source asks for the plain address and validates only the fields every cached shape has. State names are now read by one shared module for every source.
- **New sources: Selecon and IBFC**, two organizers that publish on the same hosted platform (`selecao.net.br`), read by one HTML adapter. Each is its own source (`selecon` reads its Rio de Janeiro and Mato Grosso hosts, `ibfc` its own), so `/fontes` names them and they can be enabled separately. The list gives the title and registration dates only: the state is read from the title ("- RJ -", "Barra do Garças MT" or "Estado de Pernambuco") and left unknown otherwise, and the salary is always unknown, which the matching now handles. Pages are decoded with the charset the server declares (ISO-8859-1), a page in an unknown layout fails loudly, and the weekly live check covers both. Recorded pages are the test fixtures.
- **Unknown region or salary no longer guessed.** A competition whose source does not report the state or the salary used to be stored as nationwide and as paying 0, so it reached people in every state but never anyone with a salary filter. Now _nationwide_ (BR) and _region not reported_ are different values, and both reach subscribers of every state; a missing salary passes the salary filter; the alert says "região não informada", "salário não informado" or "nacional". The SQL matching drops the region or salary condition for unknown values and is still checked against the domain rule (120 combinations). A migration makes the two columns nullable and turns stored salaries of 0 into unknown. New `/fontes` lists the exam organizers the alerts come from, and `/start` says the bot follows the main organizers, not every competition in the country.
- **PCI Concursos removed.** Its terms of use forbid scraping, so the source is gone (it stays in git history) and every source must now pass a terms-of-use check, not only `robots.txt` (ADR 0016). The same check ruled out FGV and Quadrix. Coverage drops until the next exam organizers are added: Selecon and IBFC, Cesgranrio, AOCP, Consulplan and IBADE, in that order (ADR 0015). The smoke test now reads a fake Cebraspe API.
- **New source: Cebraspe**, one of the largest exam organizers, read from the JSON API behind its website instead of HTML. Competitions just announced or open for registration become alerts, with roles, total openings, maximum salary and registration deadline, and a link to the organizer's page. Every response is validated, so a format change fails loudly instead of yielding nothing, and the weekly live check now covers both sources. This is the first step away from depending on a commercial aggregator (ADR 0015).
- Phase 0 complete: Docker image and full-stack compose file, GitHub Actions pipeline, Conventional Commits, secret scanning.
- Phase 1 complete: new users start inactive, atomic notification idempotency, delivery failures propagate to retries and the DLQ, a single RabbitMQ topology, idempotent Stripe webhooks with the Telegram id on the subscription, and escaped HTML alerts.
- Phase 2 so far: kebab-case file names; domain and application layers free of TypeORM and NestJS; typed domain errors and an immutable, validated `Preference`; environment validated once at startup (zod) and injected as typed config; one Stripe client and one Telegraf client; the app split into feature modules (`src/modules`).
- **Phase 5 complete.** CI now runs the end-to-end smoke test (real MySQL and RabbitMQ), unit tests with **coverage thresholds per layer** (domain 95%, application 90%, messaging 88%, scraper 90%, Telegram 95%) with the numbers in every run summary, the architecture rules, a dependency audit, CodeQL and weekly scraper checks, and release-please keeps a release pull request up to date. See ADR 0014. The Telegram bot handlers had never been tested in isolation (50% coverage); writing their tests found and fixed three bugs: `/start` told users to type a command that does not exist (`/filtros`), the salary confirmation used invalid bold markup and unformatted numbers, and `/status` hard-coded the limit of five areas.
- **Security audit.** `npm audit` found 19 vulnerabilities in production dependencies (1 critical). The non-breaking fixes brought it to 0 critical and 5 high. What remains needs a major upgrade of NestJS and TypeORM, so the pipeline fails on critical only for now (ADR 0014). `npm audit fix` also tried to downgrade `@nestjs/common` out of step with the rest of Nest; that was reverted.
- **Milestone M1 reached**: the whole system runs with `docker compose up --build`. Checked in containers with the real Telegram token and Stripe test keys: the app boots and the token is valid, migrations run on their own, the retry queues and dead-letter queue exist without consumers, the webhook refuses unsigned calls, the image reaches external sites and a restart keeps the data. The Telegram and Stripe round trips (a real `/start`, a test payment, an alert) were verified earlier with the same code running outside the container. Two things had to be fixed on the way: the compose app service lacked the database credentials, and it must run in development mode because the image defaults to production, which refuses the guest RabbitMQ credentials.
- Phase 4 complete. The scraper behaves like a good guest by construction: honest User-Agent, `robots.txt` obeyed (RFC 9309 semantics), paced requests, one lock shared by all instances, listing metadata only with a link back to the source, and **no source enabled by default in production**. A weekly workflow (`npm run scraper:check`) reads the live site and fails if the parser stops understanding it; today it parses 602 vacancies. See ADR 0013, including the open question about reusing the site's data in a paid product.
- Phase 4: vacancies are now ingested by a use case behind an `IVacancySource` port: each gets a stable id (SHA-256 of source and address), is deduplicated in a `vacancies` table (so a restart no longer re-announces everything), is published to the queue, and alerts carry the organization, areas, salary ceiling, deadline and a link to the listing. Cancelled and expired competitions are skipped. The old scraper is gone.
- Phase 4 so far: the PCI Concursos listing parser was rewritten for the site's current markup (the old selectors matched nothing, which is why no vacancies were found), tested against a fixture and checked against the live page (all 346 listings of the Southeast page are understood). The area classifier matches whole words instead of substrings, and a vacancy now belongs to every area with evidence.
- Phase 3 complete. Saving a subscriber is transactional and keeps preference ids stable. Fixed along the way: removed preferences were silently left behind as orphan rows (the ORM option was on the wrong side of the relation); they are now deleted, and deleting a subscriber cascades.
- Phase 3: vacancies are matched to subscribers in SQL (`EXISTS` query plus two indexes) instead of loading every subscriber; an integration test against a real MySQL checks the query agrees with the domain rule over 45 combinations. New `npm run test:integration` (MySQL) also covers the claim-first idempotency and the Stripe event log with concurrency.
- Phase 3: the schema is now owned by TypeORM migrations (`synchronize` is off): an initial migration generated from the entities, `npm run migration:*` scripts and a drift check. A database created by the old setup must be recreated (`docker compose down -v`).
- Phase 3 so far: retries go through TTL queues (2s, 4s) instead of sleeping inside the handler, verified end to end against a real RabbitMQ (`npm run smoke` makes Telegram fail twice and checks the alert is delivered after the retries, with the DLQ untouched).
- Phase 2 complete. Architecture rules (`npm run arch:check`) now run in CI and fail the build if the domain or application layers import a framework or an outer layer; `docs/architecture.md` and nine ADRs in English document the design.
- TypeScript `strict` with `noUncheckedIndexedAccess`, ESLint `strict-type-checked` (no `any`, no `console`), and a logger port for the application layer. The vacancy consumer validates its payload and dead-letters malformed messages immediately; it now has tests.
- New `npm run smoke`: end-to-end test of the real app against real MySQL and RabbitMQ with a fake Telegram Bot API (`/start`, signed Stripe webhook, button callbacks, vacancy delivery, idempotency, dead-lettering).
- Declared the missing `amqplib` dependency (the app could not start on a clean install).

## Data sources and fair use

Competitions come from the exam organizers that run them, today Cebraspe, Selecon, IBFC, Cesgranrio, Instituto AOCP, Instituto Consulplan and IBADE. A source is added only when its `robots.txt` allows the path, it accepts the bot's identifying User-Agent and its terms of use do not forbid automated reading ([ADR 0016](docs/adr/0016-terms-of-use-gate.md)); blocks are never worked around. The reader identifies itself, limits its request rate and reads only listing metadata, and every alert links back to the organizer. Nothing is read in production unless an operator enables it with `SCRAPER_ENABLED_SOURCES`.

### Measuring coverage in shadow mode

Before the closed beta (M2), the sources run for 4 weeks with no active subscriber, to see how many new competitions they find. The bar: every source passing the weekly live check, and at least 5 new competitions a week on average over those 4 weeks.

1. Keep the app running for the whole period with every source enabled. In development mode (as `docker compose up` runs it) every source is on by default; in production set `SCRAPER_ENABLED_SOURCES=cebraspe,selecon,ibfc,cesgranrio,aocp,consulplan,ibade`. Nobody needs to subscribe: competitions are recorded whether or not someone gets the alert.
2. Once a week, point the `DB_*` variables at that database and run:

   ```bash
   npm run sources:coverage
   ```

   It prints one row per week (counted from the first competition recorded) and one column per source, the average so far, the sources that found nothing new, and the verdict: `MEASURING`, `MET` or `MISSED`. Everything the first run recorded was already open and is not counted as new. If the database holds older data, set the start explicitly with `npm run sources:coverage -- --since=2026-12-07`.

3. Check that the weekly "Scraper health" workflow passed for every source.

## Known limitations

- **Dependencies with known high vulnerabilities:** NestJS core, microservices and platform-express (and their body-parser and multer dependencies) and TypeORM, fixable only by a major upgrade. Tracked, and the CI audit moves to the `high` level when it lands.

These are known issues in the current code and are scheduled in the phases above:

- Bot command replies still use legacy Markdown and Portuguese strings are inline (i18n comes later).
- **Coverage is limited to seven exam organizers (Cebraspe, Selecon, IBFC, Cesgranrio, Instituto AOCP, Instituto Consulplan and IBADE)** until the next sources land; small municipal competitions are not covered. `/fontes` tells subscribers which organizers are followed.
- Test coverage is limited to the domain and one use case.

## Getting started

Requirements: Docker, and Node.js 22 (`.nvmrc`) only if you run the app outside Docker.

### Everything in Docker

```bash
cp .env.example .env     # fill in TELEGRAM_BOT_TOKEN and the Stripe test values
docker compose up --build
```

This starts MySQL, RabbitMQ, Adminer and the app; the database schema is created by the migrations at startup. The `DB_*` variables are set by the compose file, so `.env` only needs the Telegram and Stripe values.

To receive Stripe webhooks locally, forward them with the Stripe CLI and use the signing secret it prints as `STRIPE_WEBHOOK_SECRET`:

```bash
stripe listen --events checkout.session.completed,customer.subscription.deleted --forward-to localhost:3000/webhooks/stripe
```

### App on your machine, dependencies in Docker

```bash
cp .env.example .env     # also fill in the DB_* values
docker compose up -d mysql rabbitmq
npm ci
npm run start:dev
```

This local stack runs the app in development mode. The image itself defaults to production, which refuses the default RabbitMQ credentials and requires `ADMIN_TELEGRAM_ID`. Every port is published on 127.0.0.1 only; to receive Stripe webhooks from the internet, put a reverse proxy with HTTPS in front of port 3000.

Useful commands:

```bash
npm run smoke         # end-to-end test (needs `docker compose up -d mysql rabbitmq` and `npm run build`)
npm run test:ci       # unit tests with coverage
npm run lint:check
npm run arch:check    # layering rules (dependency-cruiser)
npm run test:integration # tests against a real MySQL (docker compose up -d mysql)
npm run migration:run # apply database migrations (the app also runs them at startup)
npm run typecheck
```

RabbitMQ management UI: <http://localhost:15672> (guest / guest, local only) · Adminer: <http://localhost:8080>

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Commits follow Conventional Commits. Security issues: [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
