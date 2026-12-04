import { SubscriberNotFoundError } from '../errors/subscriber-not-found.error';
import { ISubscriberRepository } from '../../domain/ports/subscriber-repository.port';
import { Preference } from '../../domain/value-objects/preference';

export interface AddPreferenceResult {
  /** Whether alerts reach the subscriber now; when not, the bot points them to /assinar. */
  subscriptionActive: boolean;
}

export class AddPreferenceUseCase {
  constructor(private readonly subscriberRepository: ISubscriberRepository) {}

  async execute(
    telegramId: string,
    area: string,
    region: string = 'BR',
  ): Promise<AddPreferenceResult> {
    const subscriber =
      await this.subscriberRepository.searchByTelegramId(telegramId);
    if (!subscriber) {
      throw new SubscriberNotFoundError(telegramId);
    }

    // An area added after /salario keeps the minimum salary the subscriber already chose.
    subscriber.addPreference(
      new Preference(area, region, subscriber.minimumSalary),
    );
    await this.subscriberRepository.save(subscriber);
    return { subscriptionActive: subscriber.isActive };
  }
}
