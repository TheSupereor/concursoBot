# Feature: Telegram Bot

## Objetivo

Interface principal do usuário. Todo fluxo de onboarding, configuração e assinatura
acontece via comandos e botões inline do Telegram.

## Comandos disponíveis

### /start

- Cadastra o usuário se ainda não existir (SignUpSubscriberUseCase), com a assinatura **inativa**
- Responde com boas-vindas, a cobertura (bancas principais, ver /fontes) e os três passos:
  /areas, /salario (opcional) e /assinar. Os alertas só chegam com a assinatura ativa.

### /areas

- Teclado inline com as áreas de `AREA_LABELS` (`src/infrastructure/telegram/labels.ts`)
- "🌐 Qualquer área" (`QUALQUER`) vem primeiro: é a única escolha que recebe concursos
  classificados como `OUTROS`, isto é, os que a banca publica sem informar o cargo
- Cada botão dispara o callback `add_area_{area}`

### Callback: `add_area_{area}`

- Pede a região: "🇧🇷 Nacional" (`BR`, todos os estados) e depois os 27 estados
- Cada botão dispara o callback `pick_region:{area}:{região}`

### Callback: `pick_region:{area}:{região}`

- Adiciona a preferência (AddPreferenceUseCase); ela herda o salário mínimo já escolhido
- Respeita o limite de 5 preferências e recusa área e região repetidas
- Confirma; se a assinatura não estiver ativa, diz que os alertas começam depois do /assinar

### /minhas_areas

- Lista as preferências com um botão "Remover" para cada área e região
- Botão dispara o callback `del_pref:{area}:{região}`, que remove só aquela preferência

### /assinar

- Cria a sessão de Checkout do Stripe com `client_reference_id = telegramId`
- Depois do pagamento (ou desistência) o Stripe devolve o usuário para o chat do bot
  (`https://t.me/<bot>`), a menos que `STRIPE_SUCCESS_URL` e `STRIPE_CANCEL_URL` estejam definidos
- A ativação chega pelo webhook `checkout.session.completed`, com uma mensagem que aponta
  para /areas (sem áreas ainda) ou /status

### /salario

- Botões de salário mínimo: qualquer valor, 3.000, 5.000, 10.000 e 15.000
- Botão dispara o callback `set_salario_{valor}`

### Callback: `set_salario_{valor}`

- Define um salário mínimo único para todas as preferências (DefineSalaryUseCase)
- Exige ao menos uma preferência cadastrada antes
- Passam as vagas com salário a partir do valor e também as que não informam salário

### /status e /fontes

- /status mostra a assinatura, as áreas com região e salário, e aponta /assinar se inativa
- /fontes lista as bancas acompanhadas

## Restrições

- Máximo 5 preferências por assinante
- Salário mínimo só pode ser definido se houver ao menos 1 preferência
- Callbacks devem responder com `answerCbQuery()` para fechar o loading
- Dados de callback só são aceitos se baterem com os padrões ancorados de `callback-data.ts`
- Não há cancelamento pelo bot ainda: precisa guardar a assinatura do Stripe (item do M3)

## Arquivos relevantes

- `src/infrastructure/telegram/telegram-bot.update.ts` — handlers de comandos e callbacks
- `src/infrastructure/telegram/labels.ts` — como áreas e regiões aparecem para o usuário
- `src/application/use-cases/` — use cases chamados por cada comando
