import type { IncomingMessage } from 'node:http';
import { Inject, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import {
  WebSocketGateway,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
} from '@nestjs/websockets';
import { AuthService } from '@thallesp/nestjs-better-auth';
import type { PublicVehicle, RealtimeCloseCode, RealtimeMessage } from '@tracker/types/realtime';
import { fromNodeHeaders } from 'better-auth/node';
import { WebSocket } from 'ws';
import { CONFIG, type AppConfig } from '@/config/config';
import { DB, type Database } from '@/db/database';
import type { Auth } from '../auth/auth.config';
import { activeCompany } from '../company/memberships';
import { TelemetryStore, type VehiclePosition } from '../telemetry/telemetry-store';
import { RealtimeEvents } from './realtime-events';

const REFUSED = 1008;
const SERVER_ERROR = 1011;
const NO_SESSION: RealtimeCloseCode = 4401;
const NO_COMPANY: RealtimeCloseCode = 4403;
const RECHECK_MS = 60_000;

/** The browsers that show one company, with one Redis subscription between them. */
type Room = { clients: Set<WebSocket>; subscription: Promise<() => Promise<void>> };
type Connection = { companyId: string; headers: Headers };

/** Shows each signed-in person their own company's vehicles. */
@WebSocketGateway({ path: '/realtime' })
export class RealtimeGateway
  implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnApplicationShutdown
{
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly rooms = new Map<string, Room>();
  private readonly connections = new Map<WebSocket, Connection>();
  private timer?: NodeJS.Timeout;

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    @Inject(DB) private readonly db: Database,
    private readonly auth: AuthService<Auth>,
    private readonly realtime: RealtimeEvents,
    private readonly store: TelemetryStore,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.recheck(), RECHECK_MS);
    this.timer.unref();
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  async handleConnection(client: WebSocket, request: IncomingMessage) {
    // Browsers let any site open a WebSocket here, so check where the page came from.
    const { origin } = request.headers;
    if (!origin || !this.config.webOrigins.includes(origin)) {
      client.close(REFUSED);
      return;
    }

    try {
      const headers = fromNodeHeaders(request.headers);
      const access = await this.accessFor(headers);
      // It may have gone during the check. handleDisconnect has then already run.
      if (client.readyState !== WebSocket.OPEN) return;
      if ('refused' in access) {
        client.close(access.refused);
        return;
      }
      const { companyId } = access;
      this.connections.set(client, { companyId, headers });
      // Subscribe before reading, so no position falls between the two.
      const room = this.roomFor(companyId);
      room.clients.add(client);
      await room.subscription;
      const vehicles = await this.store.latestForCompany(companyId);
      send(client, { type: 'snapshot', vehicles: vehicles.map(toPublic) });
    } catch (error) {
      this.logger.error(`Could not start a realtime connection: ${(error as Error).message}`);
      client.close(SERVER_ERROR);
    }
  }

  async handleDisconnect(client: WebSocket) {
    const connection = this.connections.get(client);
    this.connections.delete(client);
    const room = connection && this.rooms.get(connection.companyId);
    if (!room?.clients.delete(client) || room.clients.size > 0) return;
    this.rooms.delete(connection!.companyId);
    // A subscription that failed to start has nothing to stop.
    const stop = await room.subscription.catch(() => undefined);
    await stop?.();
  }

  /** Ends connections whose person signed out, timed out or left the company since. */
  async recheck(): Promise<void> {
    await Promise.all(
      [...this.connections].map(async ([client, { companyId, headers }]) => {
        try {
          const access = await this.accessFor(headers);
          if ('refused' in access) client.close(access.refused);
          // The person switched company. The page reconnects and gets the other one.
          else if (access.companyId !== companyId) client.close(SERVER_ERROR);
        } catch (error) {
          this.logger.error(`Could not recheck a connection: ${(error as Error).message}`);
          client.close(SERVER_ERROR);
        }
      }),
    );
  }

  private async accessFor(
    headers: Headers,
  ): Promise<{ companyId: string } | { refused: RealtimeCloseCode }> {
    const current = await this.auth.api.getSession({ headers });
    if (!current) return { refused: NO_SESSION };
    const company = await activeCompany(this.db, current.session);
    return company ? { companyId: company.id } : { refused: NO_COMPANY };
  }

  private roomFor(companyId: string): Room {
    const existing = this.rooms.get(companyId);
    if (existing) return existing;
    const clients = new Set<WebSocket>();
    const room: Room = {
      clients,
      subscription: this.realtime.subscribe(
        companyId,
        (vehicle) => {
          for (const client of clients) {
            send(client, { type: 'position', vehicle: toPublic(vehicle) });
          }
        },
        () => this.closeRoom(companyId, room),
      ),
    };
    this.rooms.set(companyId, room);
    return room;
  }

  /** Without updates the page must not look live. It reconnects and gets a new snapshot. */
  private closeRoom(companyId: string, room: Room) {
    if (this.rooms.get(companyId) === room) this.rooms.delete(companyId);
    for (const client of room.clients) client.close(SERVER_ERROR);
    room.clients.clear();
  }
}

function send(client: WebSocket, message: RealtimeMessage) {
  if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(message));
}

function toPublic({ companyId: _companyId, ...vehicle }: VehiclePosition): PublicVehicle {
  return vehicle;
}
