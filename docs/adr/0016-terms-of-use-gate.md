# 0016. Terms of use are a gate for every source; PCI Concursos removed

Status: Accepted. Supersedes ADR 0013 on which sources may be read and closes its open question.
The politeness rules of ADR 0013 (identification, `robots.txt`, pacing, opt-in in production,
failing visibly) still apply to every source.

## Context

ADR 0013 treated `robots.txt` as the permission to read a site and left one question open: whether
the data of PCI Concursos, a commercial aggregator, could be reused in a paid product. No terms of
use had been found then.

PCI Concursos now publishes terms of use (<https://www.pciconcursos.com.br/termos-de-uso>, read on
2026-12-03). They forbid "fazer raspagem (scraping) ou coleta automatizada em massa" (scraping or
mass automated collection) and ask anyone interested in commercial use to contact the site. That
answers the open question: the source cannot be used, in a closed beta or later.

`robots.txt` allowed the path the whole time. It says whether a crawler may fetch a page; it does
not say what may be done with the data. The two must be checked separately.

## Decision

- **Remove the PCI Concursos source.** The adapter, its parser, fixture, configuration
  (`PCI_BASE_URL`, `PCI_PAGE_DELAY_MS`) and live check are deleted; the code stays in git history.
  A deployment that still lists `pci-concursos` in `SCRAPER_ENABLED_SOURCES` fails at start-up
  instead of silently reading nothing.
- **Every source passes a gate before it is written**, and the result is recorded with the date
  and the link to the clause:
  1. `robots.txt` allows the paths the source reads;
  2. the project's identifying User-Agent is accepted (a block is never worked around: no browser
     User-Agent, no CAPTCHA, no login);
  3. the terms of use, when published, do not forbid automated reading or the reuse of the listings.
     Terms that say nothing pass; the alert still shows only the title, organization and a link back.
- **Exam organizers replace the aggregator.** ADR 0015 records which ones passed the gate and the
  order in which they are added.

## Consequences

- Coverage drops sharply until the organizer sources are added: PCI listed about 600 competitions,
  mostly small municipal ones; the organizers that passed list a few dozen at a time. The closed beta
  says which organizers are covered instead of implying national coverage.
- The smoke test reads a fake Cebraspe API instead of a fake PCI site, with the same checks:
  `robots.txt`, User-Agent, closed competitions skipped, one alert per competition.
- `cheerio` stays a dependency: the next organizer sources read HTML.
- Terms change. "Silent" today is not a licence forever, so the gate is re-checked when a source is
  touched, and a source is removed when its terms start forbidding it.
