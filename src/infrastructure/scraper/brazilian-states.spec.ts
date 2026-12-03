import {
  isStateCode,
  normalizeText,
  stateAfterEstado,
  stateNamedIn,
} from './brazilian-states';

describe('normalizeText', () => {
  it('removes accents and upper-cases', () => {
    expect(normalizeText('Amapá, São Paulo')).toBe('AMAPA, SAO PAULO');
  });
});

describe('isStateCode', () => {
  it.each(['RJ', 'MT', 'DF'])('%s is a state', (code) => {
    expect(isStateCode(code)).toBe(true);
  });

  it.each(['BR', 'rj', 'XX', 'BB'])('%s is not', (code) => {
    expect(isStateCode(code)).toBe(false);
  });
});

describe('stateAfterEstado', () => {
  it.each([
    ['Tribunal de Justiça do Estado de Pernambuco', 'PE'],
    ['Governo do Estado de Mato Grosso do Sul', 'MS'],
    ['Governo do Estado de Mato Grosso', 'MT'],
    ['Governo do Distrito Federal', 'DF'],
  ])('%s → %s', (text, state) => {
    expect(stateAfterEstado(text)).toBe(state);
  });

  it('ignores a bare name, which may be a city', () => {
    expect(stateAfterEstado('Prefeitura de Espírito Santo do Pinhal')).toBe(
      null,
    );
  });
});

describe('stateNamedIn', () => {
  it.each([
    ['Concurso Polícia Civil do Amapá 2026', 'AP'],
    ['Concurso EPPGG – Bahia 2026', 'BA'],
    ['Colégio da Polícia Militar do Rio de Janeiro', 'RJ'],
    ['Banco do Estado do Rio Grande do Sul', 'RS'],
    ['Universidade Federal do Pará', 'PA'],
  ])('%s → %s', (text, state) => {
    expect(stateNamedIn(text)).toBe(state);
  });

  it.each([['IBGE 2026'], ['Seleção para analistas'], ['Banco da Amazônia']])(
    '%s names no state',
    (text) => {
      expect(stateNamedIn(text)).toBeNull();
    },
  );
});
