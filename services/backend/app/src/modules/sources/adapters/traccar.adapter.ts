import { Inject, Injectable, Logger } from '@nestjs/common';
import { toFieldErrors } from '@/common/errors/field-errors';
import { CONFIG, type AppConfig } from '@/config/config';
import type { TrackerTelemetry } from '../dto/tracker-telemetry.dto';
import type { ParseResult, TelemetrySource } from '../interfaces/telemetry-source.interface';
import { toTrackerTelemetry, traccarPayloadSchema } from './traccar-payload';

const HOUR_MS = 3_600_000;
const TIMEOUT_MS = 10_000;

/** Everything we know about Traccar: the positions it forwards, and its API. */
@Injectable()
export class TraccarAdapter implements TelemetrySource {
  private readonly logger = new Logger(TraccarAdapter.name);

  constructor(@Inject(CONFIG) private readonly config: AppConfig) {}

  parse(body: unknown, now: Date): ParseResult {
    const parsed = traccarPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return { outcome: 'invalid', fields: toFieldErrors(parsed.error) };
    }
    const converted = toTrackerTelemetry(parsed.data, now);
    if (!converted.ok) {
      return {
        outcome: 'refused',
        reason: converted.reason,
        trackerUniqueId: parsed.data.device.uniqueId,
      };
    }
    return { outcome: 'accepted', telemetry: converted.telemetry };
  }

  async history(uniqueId: string, from: Date, to: Date): Promise<TrackerTelemetry[]> {
    const [device] = await this.get<{ id: number }>('/api/devices', { uniqueId });
    if (!device) return [];

    const found: TrackerTelemetry[] = [];
    // One hour at a time keeps each answer small.
    for (let start = from.getTime(); start < to.getTime(); start += HOUR_MS) {
      const positions = await this.get<unknown>('/api/positions', {
        deviceId: String(device.id),
        from: new Date(start).toISOString(),
        to: new Date(Math.min(start + HOUR_MS, to.getTime())).toISOString(),
      });
      for (const position of positions) {
        const result = this.parse({ position, device: { uniqueId } }, to);
        if (result.outcome === 'accepted') found.push(result.telemetry);
        if (result.outcome === 'invalid') {
          this.logger.warn(`Skipped a malformed position from tracker …${uniqueId.slice(-4)}`);
        }
      }
    }
    return found;
  }

  async register(uniqueId: string): Promise<void> {
    await this.request('/api/devices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uniqueId, name: `Tracker ${uniqueId.slice(-4)}` }),
    });
  }

  private async get<T>(path: string, query: Record<string, string>): Promise<T[]> {
    const search = new URLSearchParams(query).toString();
    const response = await this.request(`${path}?${search}`);
    return (await response.json()) as T[];
  }

  private async request(
    path: string,
    init: { method?: string; headers?: Record<string, string>; body?: string } = {},
  ): Promise<Response> {
    const url = new URL(path, this.config.traccarUrl);
    const response = await fetch(url, {
      ...init,
      headers: {
        ...init.headers,
        Accept: 'application/json',
        Authorization: `Bearer ${this.config.traccarToken}`,
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Traccar answered ${response.status} for ${url.pathname}`);
    return response;
  }
}
