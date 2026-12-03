# Progresso do Projeto

Última atualização: 2026-12-03

## Implementado e funcional

- **Telegram Bot** — comandos /start, /areas, /minhas_areas, /salario, /assinar, /status, /fontes
- **Região e salário desconhecidos** — vaga com região não informada (`null`) ou nacional (`BR`) chega a assinantes de qualquer estado; salário não informado passa no filtro; alerta diz o que não foi informado (issue #32)
- **Stripe Billing** — checkout session, webhooks de ativação e cancelamento
- **RabbitMQ** — fila `concursos.new` com retry exponencial e DLQ (`concursos.dlq`)
- **Notificações** — envio de vagas com rate limit (Bottleneck 35ms), idempotência via `notification_logs`
- **Filtro de salário** — definição de salário mínimo global por preferências
- **Domain** — entidades Subscriber, Vacancy, Value Objects Salary e Preference
- **Fontes de vagas** — Cebraspe (API JSON), Selecon e IBFC (HTML da plataforma selecao.net.br, issue #33), Cesgranrio (API REST do WordPress, issue #34), Instituto AOCP (API JSON, issue #35), Instituto Consulplan (página /Concursos, issue #36), IBADE (portal, aba "abertos", issue #37). O PCI Concursos foi removido porque os termos de uso proíbem scraping (ADR 0016); as próximas bancas estão nas issues do mapa "vacancy sources from exam organizers".

## Resolvido recentemente (sessão atual)

- `MysqlSubscriberRepository.save()` — implementado com cascade + orphanedRowAction: 'delete'
- `MysqlSubscriberRepository.searchByTelegramId()` — implementado
- `CancelSubscriptionUseCase` — notificação ao usuário adicionada via sendCustomAlert
- `pciConcursosScrapper.ts` — publica na fila via ClientProxy; deduplicação por hash em memória
- `VacancyConsumer` — campo names padronizados para inglês (job, region, salary)
- `SubscriberOrmEntity` — orphanedRowAction: 'delete' adicionado para remover preferências órfãs
- Seleção de região no bot — fluxo de dois passos: área → região → confirmação
- `NotifySubscriberUseCase.spec.ts` — atualizado com mock de INotificationLogRepository e teste de idempotência

- Comando `/status` — exibe assinatura, áreas e salários do usuário
- `DlqMonitorService` — cron a cada 5min que alerta admin no Telegram quando DLQ tem mensagens
- `GetSubscriberStatusUseCase` — retorna DTO estruturado com status do subscriber
- `.env.example` — documentadas as variáveis `RABBITMQ_MANAGEMENT_URL`, `RABBITMQ_USER`, `RABBITMQ_PASSWORD`, `ADMIN_TELEGRAM_ID`

## Incompleto / TODOs

- Desabilitar `synchronize: true` e criar migrations TypeORM para produção (ADR 002)
- `test/app.e2e-spec.ts` — erro de importação do supertest (pré-existente, não crítico)

## Próximos passos sugeridos

1. Desabilitar `synchronize: true` antes do primeiro deploy em produção
2. Modo sombra (issue #38): deixar o app rodando 4 semanas com todas as fontes e nenhum assinante ativo, e rodar `npm run sources:coverage` toda semana; a barra do beta fechado é média ≥ 5 concursos novos por semana e o workflow "Scraper health" passando
3. Health check endpoint (`GET /health`)
4. Modo pausa de notificações (`/pausar`)
5. Resumo diário (digest) em vez de alerta imediato por vaga
