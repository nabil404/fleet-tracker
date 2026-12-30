import type { IncomingMessage } from 'node:http';
import { Inject, Logger } from '@nestjs/common';
import {
  WebSocketGateway,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
} from '@nestjs/websockets';
import type { RealtimeMessage, PublicVehicle } from '@tracker/types/realtime';
import { WebSocket } from 'ws';
import { CONFIG, type AppConfig } from '@/config/config.js';
import { TelemetryStore, type VehiclePosition } from '../telemetry/telemetry-store.js';
import { RealtimeEvents } from './realtime-events.js';

const REFUSED = 1008;
const SERVER_ERROR = 1011;

/** Shows the demo company's vehicles. Milestone 3 adds login and real companies. */
@WebSocketGateway({ path: '/realtime' })
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly clients = new Set<WebSocket>();
  /** One Redis subscription, shared by all clients while there are any. */
  private subscription?: Promise<() => Promise<void>>;

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly realtime: RealtimeEvents,
    private readonly store: TelemetryStore,
  ) {}

  async handleConnection(client: WebSocket, request: IncomingMessage) {
    // Browsers let any site open a WebSocket here, so check where the page came from.
    const { origin } = request.headers;
    if (!origin || !this.config.webOrigins.includes(origin)) {
      client.close(REFUSED);
      return;
    }

    this.clients.add(client);
    try {
      // Subscribe before reading, so no position falls between the two.
      this.subscription ??= this.realtime.subscribe(
        this.config.demoCompanyId,
        (vehicle) => this.broadcast({ type: 'position', vehicle: toPublic(vehicle) }),
        () => this.closeAll(),
      );
      await this.subscription;
      const vehicles = await this.store.latestForCompany(this.config.demoCompanyId);
      send(client, { type: 'snapshot', vehicles: vehicles.map(toPublic) });
    } catch (error) {
      this.logger.error(`Could not start a realtime connection: ${(error as Error).message}`);
      client.close(SERVER_ERROR);
    }
  }

  async handleDisconnect(client: WebSocket) {
    if (!this.clients.delete(client) || this.clients.size > 0) return;
    const subscription = this.subscription;
    this.subscription = undefined;
    // A subscription that failed to start has nothing to stop.
    const stop = await subscription?.catch(() => undefined);
    await stop?.();
  }

  /** Without updates the page must not look live. It reconnects and gets a new snapshot. */
  private closeAll() {
    this.subscription = undefined;
    for (const client of this.clients) client.close(SERVER_ERROR);
    this.clients.clear();
  }

  private broadcast(message: RealtimeMessage) {
    for (const client of this.clients) send(client, message);
  }
}

function send(client: WebSocket, message: RealtimeMessage) {
  if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(message));
}

function toPublic({ companyId: _companyId, ...vehicle }: VehiclePosition): PublicVehicle {
  return vehicle;
}
