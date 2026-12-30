import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';

const app = express();
app.disable('x-powered-by');
app.use('/api', (_req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  next();
});
app.use(express.static(PUBLIC_DIR));

// channelKey -> Map<clientId, { id, name, color, talking, ws }>
const channels = new Map();

function sanitizeChannel(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, '-').replace(/[^\w\-./]/g, '').slice(0, 64);
}

function sanitizeName(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ').slice(0, 32);
}

function sanitizeText(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, 500);
}

function send(ws, payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcast(channelKey, payload, excludeId = null) {
  const room = channels.get(channelKey);
  if (!room) return;
  const serialized = JSON.stringify(payload);
  for (const [id, peer] of room.entries()) {
    if (id === excludeId) continue;
    if (peer.ws.readyState === WebSocket.OPEN) {
      peer.ws.send(serialized);
    }
  }
}

function serializePeer(peer) {
  return {
    id: peer.id,
    name: peer.name,
    color: peer.color,
    talking: Boolean(peer.talking),
  };
}

function leaveCurrentChannel(client) {
  const key = client.channelKey;
  if (!key) return;
  const room = channels.get(key);
  if (room) {
    room.delete(client.id);
    if (room.size === 0) {
      channels.delete(key);
    } else {
      broadcast(key, {
        type: 'peer-left',
        peerId: client.id,
        name: client.name,
        count: room.size,
      });
    }
  }
  client.channelKey = null;
  client.channelDisplay = null;
  client.talking = false;
}

app.get('/api/health', (_req, res) => {
  let totalPeers = 0;
  for (const room of channels.values()) {
    totalPeers += room.size;
  }
  res.json({
    ok: true,
    channels: channels.size,
    peers: totalPeers,
    uptime: Math.floor(process.uptime()),
  });
});

app.get('/api/channel/:name', (req, res) => {
  const cleaned = sanitizeChannel(req.params.name);
  const key = cleaned.toLowerCase();
  const room = channels.get(key);
  res.json({
    channel: cleaned,
    exists: Boolean(room),
    peers: room ? room.size : 0,
  });
});

// SPA fallback for direct channel links (e.g. /c/team-alpha)
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  const client = {
    id: randomUUID(),
    name: `User-${Math.floor(1000 + Math.random() * 9000)}`,
    color: '#43A047',
    channelKey: null,
    channelDisplay: null,
    talking: false,
    isAlive: true,
    ws,
  };

  send(ws, {
    type: 'welcome',
    id: client.id,
    name: client.name,
  });

  ws.on('pong', () => {
    client.isAlive = true;
  });

  ws.on('message', (data) => {
    let msg;
    try {
      msg = JSON.parse(String(data));
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    switch (msg.type) {
      case 'join': {
        const display = sanitizeChannel(msg.channel);
        if (!display) {
          send(ws, { type: 'error', message: 'Please enter a valid channel name.' });
          return;
        }
        const requestedName = sanitizeName(msg.name);
        if (requestedName) client.name = requestedName;
        if (typeof msg.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.color)) {
          client.color = msg.color;
        }

        leaveCurrentChannel(client);

        const key = display.toLowerCase();
        if (!channels.has(key)) {
          channels.set(key, new Map());
        }
        const room = channels.get(key);
        const existingPeers = Array.from(room.values()).map(serializePeer);

        client.channelKey = key;
        client.channelDisplay = display;
        client.talking = false;
        room.set(client.id, client);

        send(ws, {
          type: 'joined',
          channel: display,
          self: serializePeer(client),
          peers: existingPeers,
          count: room.size,
        });

        broadcast(
          key,
          {
            type: 'peer-joined',
            peer: serializePeer(client),
            count: room.size,
          },
          client.id
        );
        break;
      }

      case 'leave': {
        leaveCurrentChannel(client);
        send(ws, { type: 'left' });
        break;
      }

      case 'rename': {
        const nextName = sanitizeName(msg.name);
        if (!nextName) return;
        client.name = nextName;
        if (typeof msg.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.color)) {
          client.color = msg.color;
        }
        if (client.channelKey) {
          broadcast(client.channelKey, {
            type: 'peer-updated',
            peer: serializePeer(client),
          });
        }
        break;
      }

      case 'talking': {
        if (!client.channelKey) return;
        client.talking = Boolean(msg.talking);
        broadcast(client.channelKey, {
          type: 'talking',
          peerId: client.id,
          name: client.name,
          talking: client.talking,
        });
        break;
      }

      case 'chat': {
        if (!client.channelKey) return;
        const text = sanitizeText(msg.text);
        if (!text) return;
        broadcast(client.channelKey, {
          type: 'chat',
          id: randomUUID(),
          peerId: client.id,
          name: client.name,
          color: client.color,
          text,
          timestamp: Date.now(),
        });
        break;
      }

      case 'soundboard': {
        if (!client.channelKey) return;
        const soundId = typeof msg.soundId === 'string' ? msg.soundId.slice(0, 32) : '';
        if (!soundId) return;
        broadcast(client.channelKey, {
          type: 'soundboard',
          peerId: client.id,
          name: client.name,
          soundId,
          timestamp: Date.now(),
        });
        break;
      }

      case 'signal': {
        if (!client.channelKey || typeof msg.targetId !== 'string') return;
        const room = channels.get(client.channelKey);
        const target = room?.get(msg.targetId);
        if (!target) return;
        send(target.ws, {
          type: 'signal',
          fromId: client.id,
          data: msg.data,
        });
        break;
      }

      default:
        break;
    }
  });

  ws.on('close', () => {
    leaveCurrentChannel(client);
  });

  ws.on('error', () => {
    leaveCurrentChannel(client);
  });
});

// Keepalive sweep every 30s
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.readyState !== WebSocket.OPEN) continue;
    ws.ping();
  }
}, 30000);

wss.on('close', () => {
  clearInterval(heartbeat);
});

server.listen(PORT, HOST, () => {
  console.log(`Walkie Cloud server listening at http://localhost:${PORT}`);
});
