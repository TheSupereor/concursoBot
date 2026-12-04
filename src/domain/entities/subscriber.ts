import {
  DuplicatePreferenceError,
  NoPreferencesError,
  PreferenceLimitReachedError,
} from '../errors/domain.error';
import { Preference } from '../value-objects/preference';
import { Salary } from '../value-objects/salary';
import { Vacancy } from './vacancy';

export const MAX_PREFERENCES = 5;

/** Aggregate root: preferences are only changed through the subscriber. */
export class Subscriber {
  private preferences: Preference[] = [];
  private active: boolean;

  constructor(
    public readonly telegramId: string,
    isActive: boolean = false,
  ) {
    this.active = isActive;
  }

  get isActive(): boolean {
    return this.active;
  }

  /**
   * The minimum salary the subscriber chose. It is one value for every preference (see
   * applyMinimumSalary), so a preference added later must start from it; none means 0.
   */
  get minimumSalary(): Salary {
    return this.preferences.reduce(
      (highest, p) =>
        p.minimumSalary.value > highest.value ? p.minimumSalary : highest,
      new Salary(0),
    );
  }

  activateSubscription(): void {
    this.active = true;
  }

  cancelSubscription(): void {
    this.active = false;
  }

  addPreference(preference: Preference): void {
    if (this.preferences.length >= MAX_PREFERENCES) {
      throw new PreferenceLimitReachedError(MAX_PREFERENCES);
    }
    if (this.preferences.some((p) => p.hasSameTargetAs(preference))) {
      throw new DuplicatePreferenceError(preference.area, preference.region);
    }
    this.preferences.push(preference);
  }

  removePreference(area: string, region: string): void {
    this.preferences = this.preferences.filter(
      (p) => !(p.area === area && p.region === region),
    );
  }

  /** Applies one minimum salary to every current preference. */
  applyMinimumSalary(salary: Salary): void {
    if (this.preferences.length === 0) {
      throw new NoPreferencesError();
    }
    this.preferences = this.preferences.map((p) => p.withMinimumSalary(salary));
  }

  /** Business rule: is this vacancy worth an alert for this subscriber? */
  hasInterest(vacancy: Vacancy): boolean {
    if (!this.active) return false;

    // Interested when at least one preference matches.
    return this.preferences.some(
      (pref) =>
        (pref.area === 'QUALQUER' || vacancy.areas.includes(pref.area)) &&
        vacancy.isOpenIn(pref.region) &&
        vacancy.paysAtLeast(pref.minimumSalary),
    );
  }

  getPreferences(): Preference[] {
    return [...this.preferences];
  }
}
