import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { Redis } from 'ioredis';
import { CONFIG, type AppConfig } from '@/config/config.js';
import type { VehiclePosition } from '../telemetry/telemetry-store.js';

const channel = (companyId: string) => `realtime:${companyId}`;

/** Carries new vehicle positions from the worker to the API. */
@Injectable()
export class RealtimeEvents implements OnApplicationShutdown {
  private readonly logger = new Logger(RealtimeEvents.name);
  private readonly publisher: Redis;

  constructor(@Inject(CONFIG) config: AppConfig) {
    this.publisher = new Redis(config.redisUrl, { lazyConnect: true });
    this.logErrors(this.publisher);
  }

  async publish(vehicle: VehiclePosition): Promise<void> {
    await this.publisher.publish(channel(vehicle.companyId), JSON.stringify(vehicle));
  }

  /**
   * Returns a function that ends the subscription. If Redis drops it instead,
   * onLost runs once and nothing more arrives, because messages may be missing.
   */
  async subscribe(
    companyId: string,
    onVehicle: (vehicle: VehiclePosition) => void,
    onLost: () => void,
  ): Promise<() => Promise<void>> {
    const subscriber = this.publisher.duplicate({ lazyConnect: false });
    this.logErrors(subscriber);
    subscriber.on('message', (_, message) => onVehicle(JSON.parse(message) as VehiclePosition));
    try {
      await subscriber.subscribe(channel(companyId));
    } catch (error) {
      subscriber.disconnect();
      throw error;
    }
    const lost = () => {
      subscriber.disconnect();
      onLost();
    };
    subscriber.once('close', lost);
    return async () => {
      subscriber.off('close', lost);
      subscriber.disconnect();
    };
  }

  onApplicationShutdown() {
    this.publisher.disconnect();
  }

  private logErrors(redis: Redis) {
    redis.on('error', (error) => this.logger.error(`Redis: ${error.message}`));
  }
}
