import type { WsEvent } from '../types';

export type WsStatusCallback = (connected: boolean) => void;
export type WsEventCallback = (event: WsEvent) => void;

interface MinimalWebSocket {
  readyState: number;
  onopen: (() => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onerror: (() => void) | null;
  onclose: (() => void) | null;
  send(data: string): void;
  close(): void;
}

export class RoomWebSocketClient {
  private ws: MinimalWebSocket | null = null;
  private url: string = '';
  private shouldReconnect = false;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private onEvent: WsEventCallback;
  private onStatus: WsStatusCallback;

  constructor(onEvent: WsEventCallback, onStatus: WsStatusCallback) {
    this.onEvent = onEvent;
    this.onStatus = onStatus;
  }

  connect(baseHttpUrl: string, roomId: string, token: string): void {
    this.disconnect();
    const wsBase = baseHttpUrl
      .replace(/^http:\/\//i, 'ws://')
      .replace(/^https:\/\//i, 'wss://')
      .replace(/\/+$/, '');
    this.url = `${wsBase}/api/rooms/${encodeURIComponent(roomId)}/ws?token=${encodeURIComponent(token)}`;
    this.shouldReconnect = true;
    this.reconnectAttempt = 0;
    this.openSocket();
  }

  private openSocket(): void {
    if (!this.shouldReconnect || !this.url) {
      return;
    }
    try {
      const socket = new WebSocket(this.url) as unknown as MinimalWebSocket;
      this.ws = socket;

      socket.onopen = () => {
        this.reconnectAttempt = 0;
        this.onStatus(true);
        this.startHeartbeat();
      };

      socket.onmessage = (msg) => {
        if (typeof msg.data !== 'string') {
          return;
        }
        try {
          const parsed = JSON.parse(msg.data) as WsEvent;
          if (parsed && parsed.type) {
            this.onEvent(parsed);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      socket.onerror = () => {
        // Error is followed by onclose
      };

      socket.onclose = () => {
        this.stopHeartbeat();
        this.onStatus(false);
        this.ws = null;
        if (this.shouldReconnect) {
          this.scheduleReconnect();
        }
      };
    } catch {
      this.onStatus(false);
      if (this.shouldReconnect) {
        this.scheduleReconnect();
      }
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    const delayMs = Math.min(1000 * Math.pow(2, this.reconnectAttempt), 15000);
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.openSocket();
    }, delayMs);
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      this.send('PING', {});
    }, 25000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  send(type: string, payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, payload }));
    }
  }

  disconnect(): void {
    this.shouldReconnect = false;
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.onStatus(false);
  }
}
