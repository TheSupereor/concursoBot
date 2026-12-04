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
- `VacancyConsumer` — campo names padronizados para inglês (job, region, salary)
- `PreferenceOrmEntity` — orphanedRowAction: 'delete' remove preferências órfãs
- Seleção de região no bot — fluxo de dois passos: área → região → confirmação
- `NotifySubscriberUseCase.spec.ts` — atualizado com mock de INotificationLogRepository e teste de idempotência

- Comando `/status` — exibe assinatura, áreas e salários do usuário
- `DlqMonitorService` — cron a cada 5min que alerta admin no Telegram quando DLQ tem mensagens
- `GetSubscriberStatusUseCase` — retorna DTO estruturado com status do subscriber
- `.env.example` — documentadas as variáveis `RABBITMQ_MANAGEMENT_URL`, `RABBITMQ_USER`, `RABBITMQ_PASSWORD`, `ADMIN_TELEGRAM_ID`

- Bloqueios do beta fechado (auditoria de 2026-12-03): botão "Qualquer área", onboarding que aponta /assinar, checkout volta para o chat do bot, todos os estados na escolha de região, salário mínimo herdado por área nova, mensagens persistentes no RabbitMQ, `ADMIN_TELEGRAM_ID` obrigatório em produção, classificador sem os falsos positivos "Juiz de Fora", "Policlínica", "escolaridade" e "Bombeiro Hidráulico", portas do compose só em 127.0.0.1

## Incompleto / TODOs

- Cancelar pelo bot: precisa guardar o cliente e a assinatura do Stripe (hoje o cancelamento é pelo painel do Stripe)
- Antes de clientes pagantes (M3): assinatura do Stripe ligada ao assinante (pagamento duplo, `past_due`), política de privacidade e termos, `/export` e `/delete_me`, retenção de `notification_logs`, IDs do Telegram fora dos logs, `/health`, desligamento gracioso, backup testado, guia de deploy e runbook, retry que respeite o `retry_after` do Telegram, `/ajuda` com canal de suporte

## Próximos passos sugeridos

1. Definir `ADMIN_TELEGRAM_ID` no `.env` para receber o alerta de DLQ
2. Modo sombra (issue #38): deixar o app rodando 4 semanas com todas as fontes e nenhum assinante ativo, e rodar `npm run sources:coverage` toda semana; a barra do beta fechado é média ≥ 5 concursos novos por semana e o workflow "Scraper health" passando
3. Health check endpoint (`GET /health`)
4. Modo pausa de notificações (`/pausar`)
5. Resumo diário (digest) em vez de alerta imediato por vaga
