import { InvalidVacancyError } from '../errors/domain.error';
import { NATIONWIDE } from '../value-objects/region';
import { Salary } from '../value-objects/salary';

/** Extra facts about a vacancy that alerts show but matching does not use. */
export interface VacancyDetails {
  /** Public page of the listing, so the alert can link to it. */
  url?: string;
  organization?: string;
  /** Last day to register. */
  deadline?: Date | null;
}

export class Vacancy {
  /** Every area the vacancy belongs to (a city hall can hire a teacher and an IT analyst). */
  readonly areas: readonly string[];

  constructor(
    public readonly id: string,
    public readonly job: string,
    area: string | readonly string[],
    /**
     * A state (SP, RJ…), NATIONWIDE when the competition is open in every state, or null when
     * the source did not say where it is.
     */
    public readonly region: string | null,
    /** Highest salary on offer, or null when the source did not publish one. */
    public readonly salary: Salary | null,
    public readonly details: VacancyDetails = {},
  ) {
    this.areas = typeof area === 'string' ? [area] : [...area];
    if (this.areas.length === 0) {
      throw new InvalidVacancyError('a vacancy needs at least one area');
    }
  }

  /** The strongest area, for messages that show only one. */
  get area(): string {
    return this.areas[0] as string;
  }

  get isNationwide(): boolean {
    return this.region === NATIONWIDE;
  }

  /**
   * Whether someone following `region` should hear about it. A nationwide competition is open
   * in every state, and one whose region is not reported might be anywhere: missing it costs
   * more than an extra alert, so both reach every region.
   */
  isOpenIn(region: string): boolean {
    return (
      region === NATIONWIDE ||
      this.region === null ||
      this.region === NATIONWIDE ||
      this.region === region
    );
  }

  /** Whether it pays at least `minimum`. An unpublished salary is not ruled out. */
  paysAtLeast(minimum: Salary): boolean {
    return this.salary === null || this.salary.isBiggerThanOrEqual(minimum);
  }
}
