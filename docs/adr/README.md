# Architecture Decision Records

Short records of the decisions that shaped the project, with their context and trade-offs.
Format: context, decision, consequences. A decision is never edited away; a new record
supersedes it.

| #                                                  | Decision                                                               | Status                                                             |
| -------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [0001](0001-hexagonal-architecture.md)             | Hexagonal architecture with layers and feature modules                 | Accepted                                                           |
| [0002](0002-telegram-id-as-primary-key.md)         | `telegramId` as the subscriber primary key                             | Accepted                                                           |
| [0003](0003-schema-management.md)                  | The schema is owned by migrations                                      | Accepted, supersedes `synchronize` in development                  |
| [0004](0004-bottleneck-rate-limiting.md)           | Bottleneck for Telegram rate limiting                                  | Accepted                                                           |
| [0005](0005-rabbitmq-retry-and-dlq.md)             | RabbitMQ with retries and a dead-letter queue                          | Accepted                                                           |
| [0006](0006-claim-first-idempotency.md)            | Claim-first idempotency for notifications                              | Accepted                                                           |
| [0007](0007-orm-entities-in-infrastructure.md)     | ORM entities live in infrastructure                                    | Accepted, supersedes the old "ORM entities in the domain" decision |
| [0008](0008-validated-typed-config.md)             | Environment validated once and injected as typed config                | Accepted                                                           |
| [0009](0009-architecture-rules-in-ci.md)           | Architecture rules enforced in CI                                      | Accepted                                                           |
| [0010](0010-matching-in-sql.md)                    | Match subscribers in SQL, domain rule stays the source of truth        | Accepted                                                           |
| [0011](0011-transactional-save-with-stable-ids.md) | Transactional save with stable preference ids                          | Accepted                                                           |
| [0012](0012-vacancy-ingestion.md)                  | Vacancy ingestion: stable ids, publish before recording, several areas | Accepted                                                           |
| [0013](0013-vacancy-source-policy.md)              | Vacancy source policy: polite by construction, opt-in in production    | Superseded by 0016 on source choice, politeness rules still apply  |
| [0014](0014-ci-quality-gates.md)                   | CI quality gates                                                       | Accepted, audit level below target                                 |
| [0015](0015-official-vacancy-sources.md)           | Official gazettes as vacancy sources, replacing HTML scraping          | Accepted, updated: Cebraspe done, FGV and PCI out                  |
| [0016](0016-terms-of-use-gate.md)                  | Terms of use are a gate for every source; PCI Concursos removed        | Accepted, supersedes part of 0013                                  |
