import { isRegion, NATIONWIDE } from '../../domain/value-objects/region';

/** Plain, comparable text: no accents, upper case. */
export const normalizeText = (text: string): string =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/** A federative unit code ("RJ"), not BR: a title naming BR does not say "nationwide". */
export const isStateCode = (token: string): boolean =>
  token !== NATIONWIDE && isRegion(token);

/** State names as normalized text, to their codes. */
const STATE_NAMES: Readonly<Record<string, string>> = {
  ACRE: 'AC',
  ALAGOAS: 'AL',
  AMAPA: 'AP',
  AMAZONAS: 'AM',
  BAHIA: 'BA',
  CEARA: 'CE',
  'DISTRITO FEDERAL': 'DF',
  'ESPIRITO SANTO': 'ES',
  GOIAS: 'GO',
  MARANHAO: 'MA',
  'MATO GROSSO DO SUL': 'MS',
  'MATO GROSSO': 'MT',
  'MINAS GERAIS': 'MG',
  PARAIBA: 'PB',
  PARANA: 'PR',
  PARA: 'PA',
  PERNAMBUCO: 'PE',
  PIAUI: 'PI',
  'RIO DE JANEIRO': 'RJ',
  'RIO GRANDE DO NORTE': 'RN',
  'RIO GRANDE DO SUL': 'RS',
  RONDONIA: 'RO',
  RORAIMA: 'RR',
  'SANTA CATARINA': 'SC',
  'SAO PAULO': 'SP',
  SERGIPE: 'SE',
  TOCANTINS: 'TO',
};

// Longest names first, so "MATO GROSSO DO SUL" wins over "MATO GROSSO".
const NAMES = Object.keys(STATE_NAMES)
  .sort((a, b) => b.length - a.length)
  .join('|');
const AFTER_ESTADO = new RegExp(`\\bESTADO D[AEO] (${NAMES})\\b`);
// "Pará" is also the preposition "para", so on its own it counts only as "do Pará".
const ANYWHERE = new RegExp(`(\\bDO )?\\b(${NAMES})\\b`, 'g');

/**
 * The state written out after "Estado de/do/da" ("Tribunal de Justiça do Estado de Pernambuco"),
 * or the Distrito Federal. Used where a bare name could be a city ("Espírito Santo do Pinhal").
 */
export function stateAfterEstado(text: string): string | null {
  const normalized = normalizeText(text);
  const named = AFTER_ESTADO.exec(normalized)?.[1];
  if (named) return STATE_NAMES[named] ?? null;
  return /\bDISTRITO FEDERAL\b/.test(normalized) ? 'DF' : null;
}

/** The first state named anywhere in the text ("Polícia Civil do Amapá" → AP). */
export function stateNamedIn(text: string): string | null {
  for (const match of normalizeText(text).matchAll(ANYWHERE)) {
    const [, of, name] = match;
    if (name === undefined || (name === 'PARA' && of === undefined)) continue;
    return STATE_NAMES[name] ?? null;
  }
  return null;
}
