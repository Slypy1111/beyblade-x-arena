import type { ServerResponse } from 'node:http';
import type { SurfaceKind } from '@beyblade-x-arena/sync-protocol';
import type { RealtimeBroadcastPayload } from './types.js';

export interface SocketLike {
  readyState: number;
  send(data: string): void;
  close?(code?: number, reason?: string): void;
}

interface WsSubscriber {
  id: string;
  tournamentId: string;
  surface: SurfaceKind;
  socket: SocketLike;
}

interface SseSubscriber {
  id: string;
  tournamentId: string;
  response: ServerResponse;
  heartbeatTimer: NodeJS.Timeout;
}

const WS_OPEN = 1;

export class RealtimeHub {
  private subscriberSeq = 0;
  private readonly wsSubscribers = new Map<string, WsSubscriber>();
  private readonly sseSubscribers = new Map<string, SseSubscriber>();

  registerWebSocket(params: {
    tournamentId: string;
    surface: SurfaceKind;
    socket: SocketLike;
  }): string {
    this.subscriberSeq += 1;
    const id = `ws-${this.subscriberSeq}`;
    this.wsSubscribers.set(id, {
      id,
      tournamentId: params.tournamentId,
      surface: params.surface,
      socket: params.socket,
    });
    return id;
  }

  updateWebSocketTournament(id: string, tournamentId: string): void {
    const sub = this.wsSubscribers.get(id);
    if (sub) {
      sub.tournamentId = tournamentId;
    }
  }

  unregisterWebSocket(id: string): void {
    this.wsSubscribers.delete(id);
  }

  registerSse(params: { tournamentId: string; response: ServerResponse }): string {
    this.subscriberSeq += 1;
    const id = `sse-${this.subscriberSeq}`;
    const heartbeatTimer = setInterval(() => {
      if (params.response.writableEnded) {
        this.unregisterSse(id);
        return;
      }
      try {
        params.response.write(`: keepalive ${Date.now()}\n\n`);
      } catch {
        this.unregisterSse(id);
      }
    }, 20_000);
    heartbeatTimer.unref?.();

    this.sseSubscribers.set(id, {
      id,
      tournamentId: params.tournamentId,
      response: params.response,
      heartbeatTimer,
    });
    return id;
  }

  unregisterSse(id: string): void {
    const sub = this.sseSubscribers.get(id);
    if (sub) {
      clearInterval(sub.heartbeatTimer);
      this.sseSubscribers.delete(id);
    }
  }

  broadcast(tournamentId: string, payload: RealtimeBroadcastPayload): number {
    const serialized = JSON.stringify(payload);
    let delivered = 0;

    for (const [id, sub] of this.wsSubscribers.entries()) {
      if (sub.tournamentId !== tournamentId && sub.tournamentId !== '*') continue;
      if (sub.socket.readyState !== WS_OPEN) {
        this.wsSubscribers.delete(id);
        continue;
      }
      try {
        sub.socket.send(serialized);
        delivered += 1;
      } catch {
        this.wsSubscribers.delete(id);
      }
    }

    const eventIdLine =
      payload.type === 'EVENT' ? `id: ${payload.event.eventSeq}\n` : '';
    const sseFrame = `${eventIdLine}event: message\ndata: ${serialized}\n\n`;

    for (const [id, sub] of this.sseSubscribers.entries()) {
      if (sub.tournamentId !== tournamentId && sub.tournamentId !== '*') continue;
      if (sub.response.writableEnded) {
        this.unregisterSse(id);
        continue;
      }
      try {
        sub.response.write(sseFrame);
        delivered += 1;
      } catch {
        this.unregisterSse(id);
      }
    }

    return delivered;
  }

  getConnectionCounts(): { ws: number; sse: number } {
    return {
      ws: this.wsSubscribers.size,
      sse: this.sseSubscribers.size,
    };
  }

  getConnectionCount(): number {
    return this.wsSubscribers.size + this.sseSubscribers.size;
  }

  closeAll(): void {
    for (const [id, sub] of this.wsSubscribers.entries()) {
      try {
        sub.socket.close?.(1001, 'Server shutting down');
      } catch {
        // ignore close errors during shutdown
      }
      this.wsSubscribers.delete(id);
    }
    for (const [id, sub] of this.sseSubscribers.entries()) {
      clearInterval(sub.heartbeatTimer);
      try {
        if (!sub.response.writableEnded) {
          sub.response.end();
        }
      } catch {
        // ignore close errors during shutdown
      }
      this.sseSubscribers.delete(id);
    }
  }
}
