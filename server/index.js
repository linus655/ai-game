import { createServer } from 'node:http';
import { randomInt, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { WebSocketServer } from 'ws';
import { build, createPlayer, selectContinent, settleRound, startMatch, toggleFacility } from './game.js';

const dev = process.argv.includes('--dev');
const dist = resolve('dist');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
let vite;
const server = createServer(async (req, res) => {
  if (vite) return vite.middlewares(req, res);
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = resolve(dist, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(dist + sep)) return res.writeHead(404).end();
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' }).end(data);
  } catch {
    res.writeHead(404).end('File not found. Run npm run build first.');
  }
});
if (dev) {
  const { createServer: createVite } = await import('vite');
  vite = await createVite({ server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
}

const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
const rooms = new Map();
const send = (socket, data) => {
  if (socket.readyState === 1) socket.send(JSON.stringify(data));
};
const connections = new Map();

server.on('upgrade', (req, socket, head) => {
  if (req.url === '/game') wss.handleUpgrade(req, socket, head, client => wss.emit('connection', client));
  else if (!vite) socket.destroy();
});

function broadcast(room) {
  for (const player of room.players) {
    const socket = connections.get(player.id);
    if (!socket) continue;
    send(socket, { type: 'state', room, id: player.id });
  }
}

function leave(socket) {
  const room = rooms.get(socket.code);
  const player = room?.players.find(item => item.id === socket.playerId);
  if (!player || connections.get(player.id) !== socket) return;
  connections.delete(player.id);
  if (room.phase === 'lobby') {
    room.players = room.players.filter(item => item !== player);
    delete room.sessions[player.id];
    if (!room.players.length) rooms.delete(room.code);
    else if (room.host === player.id) room.host = room.players[0].id;
  } else {
    player.online = false;
  }
  socket.code = socket.playerId = undefined;
  settleRound(room);
  broadcast(room);
}

wss.on('connection', socket => {
  socket.on('error', () => socket.close());
  socket.on('close', () => {
    const room = rooms.get(socket.code);
    const player = room?.players.find(item => item.id === socket.playerId);
    if (player && connections.get(player.id) === socket) {
      connections.delete(player.id);
      player.online = false;
      player.disconnectedAt = Date.now();
      settleRound(room);
      broadcast(room);
    }
  });
  socket.on('message', raw => {
    try {
      const msg = JSON.parse(raw);
      let room = rooms.get(socket.code);
      if (msg.type === 'resume') {
        room = rooms.get(msg.code);
        const player = room?.players.find(info => room.sessions[info.id] === msg.token);
        if (!player || typeof msg.token !== 'string') {
          send(socket, { type: 'expired' });
          return;
        }
        connections.get(player.id)?.close();
        socket.code = room.code;
        socket.playerId = player.id;
        connections.set(player.id, socket);
        player.online = true;
        delete player.disconnectedAt;
        broadcast(room);
        return;
      }
      if (msg.type === 'create' || msg.type === 'join') {
        if (socket.playerId) throw Error('You are already in a game.');
        const name = typeof msg.name === 'string' ? msg.name.trim().slice(0, 20) : '';
        if (!name) throw Error('Enter a player name.');
        const id = randomUUID();
        if (msg.type === 'create') {
          let code;
          do { code = String(randomInt(100000, 1000000)); } while (rooms.has(code));
          room = { code, host: id, phase: 'lobby', players: [], lastBuild: null, chat: [], sessions: {} };
          rooms.set(code, room);
        } else {
          room = rooms.get(msg.code);
          if (!room || room.phase !== 'lobby') throw Error('This lobby is unavailable.');
          if (room.players.length >= 6) throw Error('The lobby is full.');
        }
        room.players.push(createPlayer(id, name, null));
        const token = randomUUID();
        // Keep reconnect credentials out of the serialized room state.
        Object.defineProperty(room, 'sessions', { enumerable: false });
        room.sessions[id] = token;
        connections.set(id, socket);
        socket.playerId = id;
        socket.code = room.code;
        send(socket, { type: 'session', code: room.code, token });
      } else {
        const player = room?.players.find(item => item.id === socket.playerId);
        if (!player || connections.get(player.id) !== socket) throw Error('Join a lobby first.');
        if (msg.type === 'leave') return leave(socket);
        if (msg.type === 'chat') {
          const message = typeof msg.message === 'string' ? msg.message.trim().slice(0, 240) : '';
          if (message) room.chat = [...room.chat.slice(-49), { id: randomUUID(), seat: player.seat, name: player.name, message }];
        } else if (msg.type === 'select-continent') {
          selectContinent(room, player, msg.seat);
        } else if (msg.type === 'start') {
          if (room.phase !== 'lobby' || room.host !== player.id || room.players.filter(item => item.online).length < 2) throw Error('At least two connected players are required.');
          if (room.players.some(item => item.online && item.seat === null)) throw Error('Every connected player must choose a continent.');
          for (const item of room.players) {
            if (!item.online) delete room.sessions[item.id];
          }
          room.players = room.players.filter(item => item.online);
          startMatch(room);
        } else {
          if (room.phase !== 'playing' || msg.round !== room.round) throw Error('This planning round is closed.');
          if (player.ready || player.health === 0) throw Error('You cannot make further changes this round.');
          if (msg.type === 'build') build(room, player, msg.asset, msg.tile, msg.index);
          else if (msg.type === 'toggle-facility') toggleFacility(player, msg.tile);
          else if (msg.type === 'ready') {
            player.ready = true;
            settleRound(room);
          } else throw Error('Unknown action.');
        }
      }
      broadcast(room);
    } catch (error) {
      send(socket, { type: 'error', message: error instanceof SyntaxError ? 'Invalid message.' : error.message });
    }
  });
});

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.phase === 'lobby') {
      const expired = room.players.filter(player => !player.online && now - player.disconnectedAt >= 120_000);
      if (expired.length) {
        for (const player of expired) delete room.sessions[player.id];
        room.players = room.players.filter(player => !expired.includes(player));
        if (!room.players.length) {
          rooms.delete(room.code);
          continue;
        }
        if (!room.players.some(player => player.id === room.host)) {
          room.host = (room.players.find(player => player.online) || room.players[0]).id;
        }
        broadcast(room);
      }
    }
    if (room.players.some(player => player.online)) room.emptySince = undefined;
    else if (!room.emptySince) room.emptySince = now;
    else if (now - room.emptySince > 30 * 60_000) {
      rooms.delete(room.code);
      continue;
    }
  }
}, 200).unref();

server.listen(Number(process.env.PORT || 5173), '0.0.0.0', () => {
  console.log('AI Company is running at http://localhost:' + server.address().port);
});
