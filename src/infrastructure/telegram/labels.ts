import { Area, isArea } from '../../domain/value-objects/area';
import { NATIONWIDE } from '../../domain/value-objects/region';

/**
 * How each area is shown to subscribers, in the order the /areas keyboard offers them.
 * "Qualquer área" comes first: it is the only choice that also receives competitions whose
 * organizer did not say the role, and those are a large share of every source.
 */
export const AREA_LABELS: Readonly<Record<Area, string>> = {
  QUALQUER: '🌐 Qualquer área',
  TI: '💻 T.I.',
  TRIBUNAIS: '⚖️ Tribunais',
  SAUDE: '🏥 Saúde',
  EDUCACAO: '📚 Educação',
  POLICIAL: '🚔 Carreiras Policiais',
};

/** The label of an area, or the value itself when it is not a known area. */
export const areaLabel = (area: string): string =>
  isArea(area) ? AREA_LABELS[area] : area;

/** "Nacional" for the whole country, the state code otherwise. */
export const regionLabel = (region: string): string =>
  region === NATIONWIDE ? 'Nacional' : region;
