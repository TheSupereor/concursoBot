import { Vacancy } from '../../domain/entities/vacancy';

/**
 * Escapes text for Telegram's HTML parse mode, where only &, < and > are special.
 * Vacancy fields come from scraped pages and must never be interpreted as markup.
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Same as escapeHtml, plus the quote that would end an HTML attribute. */
const escapeAttribute = (text: string): string =>
  escapeHtml(text).replace(/"/g, '&quot;');

/** Returns the address only when it is a plain web link; anything else is not worth linking. */
function safeWebUrl(address: string | undefined): string | null {
  if (!address) return null;
  try {
    const url = new URL(address);
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

const formatMoney = (value: number): string =>
  value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/** Day/month/year of a date that represents a calendar day (stored as UTC midnight). */
const formatDay = (date: Date): string =>
  [
    String(date.getUTCDate()).padStart(2, '0'),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    date.getUTCFullYear(),
  ].join('/');

/** HTML message for a new vacancy. Every dynamic value is escaped. */
export function formatVacancyAlert(vacancy: Vacancy): string {
  const { organization, deadline, url } = vacancy.details;
  const link = safeWebUrl(url);
  // Unknown values are said plainly: the alert reached the subscriber because nothing ruled
  // the competition out, and they should know what to check in the notice.
  const salary =
    vacancy.salary && vacancy.salary.value > 0
      ? `até R$ ${formatMoney(vacancy.salary.value)}`
      : 'não informado';
  const region =
    vacancy.region === null
      ? 'não informada'
      : vacancy.isNationwide
        ? 'nacional (todos os estados)'
        : escapeHtml(vacancy.region);

  return [
    '🚨 <b>Novo concurso encontrado!</b> 🚨',
    '',
    organization ? `<b>Órgão:</b> ${escapeHtml(organization)}` : null,
    `<b>Cargo:</b> ${escapeHtml(vacancy.job)}`,
    `<b>Áreas:</b> ${escapeHtml(vacancy.areas.join(', '))}`,
    `<b>Região:</b> ${region}`,
    `<b>Salário:</b> ${salary}`,
    deadline ? `<b>Inscrições até:</b> ${formatDay(deadline)}` : null,
    '',
    link ? `<a href="${escapeAttribute(link)}">Ver edital</a>` : null,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

/**
 * Plain-text answer to /fontes: which exam organizers the alerts come from. Coverage is stated,
 * not implied, so a subscriber without alerts does not take the silence for a broken bot.
 */
export function formatSourcesMessage(
  enabledSources: readonly string[],
  names: Readonly<Record<string, string>>,
): string {
  if (enabledSources.length === 0) {
    return [
      'No momento nenhuma fonte de concursos está ativa, então nenhum alerta novo será enviado.',
      'Isso é temporário.',
    ].join(' ');
  }
  return [
    '📡 De onde vêm os alertas',
    '',
    'Acompanho os concursos destas bancas organizadoras, direto nos sites delas:',
    ...enabledSources.map((id) => `• ${names[id] ?? id}`),
    '',
    'Concursos de outras bancas, como os de muitas prefeituras pequenas, ainda não chegam por aqui. Novas bancas entram aos poucos.',
  ].join('\n');
}
