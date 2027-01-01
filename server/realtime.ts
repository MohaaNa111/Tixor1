import type { WebSocket, WebSocketServer } from 'ws';

interface AuthenticatedClient {
  ws: WebSocket;
  userId: string;
  isOwner: boolean;
}

const clients = new Set<AuthenticatedClient>();
let wssRef: WebSocketServer | null = null;

export function attachWebSocketServer(wss: WebSocketServer): void {
  wssRef = wss;
}

export function registerWsClient(ws: WebSocket, userId: string, isOwner: boolean): () => void {
  const client: AuthenticatedClient = { ws, userId, isOwner };
  clients.add(client);
  return () => {
    clients.delete(client);
  };
}

export function broadcastToUser(userId: string, event: string, payload: unknown): void {
  const msg = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
  for (const client of clients) {
    if (client.ws.readyState === 1 && (client.userId === userId || client.isOwner)) {
      try {
        client.ws.send(msg);
      } catch {
        // ignore broken sockets
      }
    }
  }
}

export function broadcastToOwners(event: string, payload: unknown): void {
  const msg = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
  for (const client of clients) {
    if (client.ws.readyState === 1 && client.isOwner) {
      try {
        client.ws.send(msg);
      } catch {
        // ignore
      }
    }
  }
}

export function getConnectedWsCount(): number {
  return wssRef ? clients.size : 0;
}
