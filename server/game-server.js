// Lobbies, sessions and the WebSocket protocol. The server owns the game state:
// clients only send actions, which are checked by the shared game rules and answered with the full room state.
import { randomInt, randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { botTurn, randomBotProfile } from '../shared/bots.js';
import {
  build, continents, createPlayer, demolish, resetToLobby, selectContinent, settleRound, startMatch, toggleFacility,
} from '../shared/game.js';

const timerOptions = [0, 60, 90, 120, 180];
const botNames = ['Ada', 'Turing', 'Hopper', 'Lovelace', 'Shannon', 'Babbage', 'Minsky', 'Hinton'];
const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
let store;

/**
 * Handles WebSocket upgrades on /game and restores saved rooms.
 * Other upgrade requests are left to `passThrough` (the Vite dev server's hot reload) or rejected.
 */
export function attachGameServer(server, { store: roomStore, passThrough = false }) {
  store = roomStore;
  loadState();
  server.on('upgrade', (req, socket, head) => {
    if (req.url === '/game') wss.handleUpgrade(req, socket, head, client => handleConnection(client));
    else if (!passThrough) socket.destroy();
  });
  setInterval(tick, 250).unref();
}

export const allRooms = () => [...rooms.values()];

const rooms = new Map();
const connections = new Map(); // player id -> socket
const watchers = new Map(); // room code -> Set of spectator sockets
const send = (socket, data) => {
  if (socket.readyState === 1) socket.send(JSON.stringify(data));
};
const hidden = (room, key, value) => Object.defineProperty(room, key, { value, enumerable: false, writable: true, configurable: true });

// ---------- Persistence ----------
function loadState() {
  const data = store.load();
  const now = Date.now();
  for (const saved of data) {
    const { sessions = {}, ...room } = saved;
    hidden(room, 'sessions', sessions);
    room.spectators = [];
    for (const player of room.players) {
      player.online = !!player.bot;
      if (!player.bot) player.disconnectedAt = now;
    }
    if (room.phase === 'playing' && room.timer) room.deadline = now + room.timer * 1000;
    rooms.set(room.code, room);
  }
  if (rooms.size) console.log(`Restored ${rooms.size} lobbies`);
}

// ---------- Room helpers ----------
function broadcast(room) {
  for (const player of room.players) {
    const socket = connections.get(player.id);
    if (socket) send(socket, { type: 'state', room, id: player.id });
  }
  for (const socket of watchers.get(room.code) ?? []) send(socket, { type: 'state', room, id: null, spectator: true });
  store.scheduleSave();
}

function roundStarted(room) {
  for (const player of room.players) {
    if (player.bot && player.health > 0) botTurn(room, player);
  }
  room.deadline = room.timer ? Date.now() + room.timer * 1000 : null;
}

function advance(room) {
  if (settleRound(room)) {
    if (room.phase === 'playing') roundStarted(room);
    else room.deadline = null;
    return true;
  }
  return false;
}

function removePlayer(room, player) {
  room.players = room.players.filter(item => item !== player);
  delete room.sessions[player.id];
  connections.delete(player.id);
  if (!room.players.some(item => !item.bot)) {
    rooms.delete(room.code);
    for (const socket of watchers.get(room.code) ?? []) send(socket, { type: 'expired' });
    watchers.delete(room.code);
    return false;
  }
  if (room.host === player.id) room.host = (room.players.find(item => !item.bot && item.online) || room.players.find(item => !item.bot)).id;
  return true;
}

function leave(socket) {
  const room = rooms.get(socket.code);
  if (socket.spectator) {
    watchers.get(socket.code)?.delete(socket);
    if (room) {
      room.spectators = room.spectators.filter(item => item.id !== socket.spectatorId);
      broadcast(room);
    }
    socket.code = socket.spectator = socket.spectatorId = undefined;
    return;
  }
  const player = room?.players.find(item => item.id === socket.playerId);
  if (!player || connections.get(player.id) !== socket) return;
  connections.delete(player.id);
  socket.code = socket.playerId = undefined;
  if (room.phase === 'lobby' || room.phase === 'finished') {
    if (!removePlayer(room, player)) return;
  } else {
    player.online = false;
    player.disconnectedAt = Date.now();
    advance(room);
  }
  broadcast(room);
}

function requireHost(room, player) {
  if (room.host !== player.id) throw Error('Only the host can do that.');
}

function joinRoom(socket, room, name) {
  const id = randomUUID();
  room.players.push(createPlayer(id, name, null));
  const token = randomUUID();
  room.sessions[id] = token;
  connections.set(id, socket);
  socket.playerId = id;
  socket.code = room.code;
  send(socket, { type: 'session', code: room.code, token });
}

const cleanName = value => typeof value === 'string' ? value.trim().slice(0, 20) : '';

function handleConnection(socket) {
  socket.on('error', () => socket.close());
  socket.on('close', () => {
    const room = rooms.get(socket.code);
    if (socket.spectator) return leave(socket);
    const player = room?.players.find(item => item.id === socket.playerId);
    if (player && connections.get(player.id) === socket) {
      connections.delete(player.id);
      player.online = false;
      player.disconnectedAt = Date.now();
      advance(room);
      broadcast(room);
    }
  });
  socket.on('message', raw => {
    try {
      const msg = JSON.parse(raw);
      let room = rooms.get(socket.code);
      if (msg.type === 'resume') {
        room = rooms.get(msg.code);
        const player = room?.players.find(info => typeof msg.token === 'string' && room.sessions[info.id] === msg.token);
        if (!player) return send(socket, { type: 'expired' });
        connections.get(player.id)?.close();
        socket.code = room.code;
        socket.playerId = player.id;
        connections.set(player.id, socket);
        player.online = true;
        delete player.disconnectedAt;
        broadcast(room);
        return;
      }
      if (msg.type === 'spectate') {
        if (socket.playerId || socket.spectator) throw Error('You are already in a game.');
        room = rooms.get(msg.code);
        if (!room) throw Error('This lobby does not exist.');
        socket.spectator = true;
        socket.spectatorId = randomUUID();
        socket.code = room.code;
        if (!watchers.has(room.code)) watchers.set(room.code, new Set());
        watchers.get(room.code).add(socket);
        room.spectators = [...(room.spectators || []), { id: socket.spectatorId, name: cleanName(msg.name) || 'Guest' }].slice(-20);
        send(socket, { type: 'session', code: room.code, spectator: true, name: cleanName(msg.name) });
        broadcast(room);
        return;
      }
      if (msg.type === 'create' || msg.type === 'join') {
        if (socket.playerId || socket.spectator) throw Error('You are already in a game.');
        const name = cleanName(msg.name);
        if (!name) throw Error('Enter a player name.');
        if (msg.type === 'create') {
          let code;
          do { code = String(randomInt(100000, 1000000)); } while (rooms.has(code));
          room = { code, host: null, phase: 'lobby', players: [], spectators: [], lastBuild: null, chat: [], timer: 0, deadline: null };
          hidden(room, 'sessions', {});
          rooms.set(code, room);
        } else {
          room = rooms.get(msg.code);
          if (!room) throw Error('This lobby does not exist.');
          if (room.phase !== 'lobby') throw Error('This match is already running. You can watch it instead.');
          if (room.players.length >= 6) throw Error('The lobby is full.');
        }
        joinRoom(socket, room, name);
        room.host ??= socket.playerId;
        broadcast(room);
        return;
      }
      if (msg.type === 'leave') return leave(socket);
      if (socket.spectator) {
        if (!room) throw Error('This lobby has closed.');
        if (msg.type !== 'chat') throw Error('Spectators can only chat.');
        const message = typeof msg.message === 'string' ? msg.message.trim().slice(0, 240) : '';
        const name = room.spectators.find(item => item.id === socket.spectatorId)?.name ?? 'Guest';
        if (message) room.chat = [...room.chat.slice(-49), { id: randomUUID(), seat: null, name: name + ' (watching)', message }];
        broadcast(room);
        return;
      }
      const player = room?.players.find(item => item.id === socket.playerId);
      if (!player || connections.get(player.id) !== socket) throw Error('Join a lobby first.');
      switch (msg.type) {
        case 'chat': {
          const message = typeof msg.message === 'string' ? msg.message.trim().slice(0, 240) : '';
          if (message) room.chat = [...room.chat.slice(-49), { id: randomUUID(), seat: player.seat, name: player.name, message }];
          break;
        }
        case 'select-continent':
          selectContinent(room, player, msg.seat);
          break;
        case 'add-bot': {
          requireHost(room, player);
          if (room.phase !== 'lobby') throw Error('Bots can only join in the lobby.');
          if (room.players.length >= 6) throw Error('The lobby is full.');
          const seat = continents.findIndex((_, index) => !room.players.some(item => item.seat === index));
          const used = new Set(room.players.map(item => item.name));
          const name = 'Bot ' + (botNames.find(item => !used.has('Bot ' + item)) ?? room.players.length);
          room.players.push(Object.assign(createPlayer(randomUUID(), name, seat, true), randomBotProfile()));
          break;
        }
        case 'kick': {
          requireHost(room, player);
          const target = room.players.find(item => item.id === msg.id);
          if (!target || target === player) throw Error('This player cannot be removed.');
          if (room.phase === 'playing') {
            // During a match, an offline player's continent is handed to a bot so the round can go on.
            if (target.bot) throw Error('Bots stay until the match ends.');
            if (target.online) throw Error('Players can only be replaced by a bot while they are offline.');
            Object.assign(target, { bot: true, online: true, name: 'Bot ' + target.name }, randomBotProfile());
            delete room.sessions[target.id];
            if (!target.ready && target.health > 0) botTurn(room, target);
            advance(room);
            break;
          }
          const targetSocket = connections.get(target.id);
          removePlayer(room, target);
          if (targetSocket) {
            send(targetSocket, { type: 'kicked' });
            targetSocket.code = targetSocket.playerId = undefined;
          }
          break;
        }
        case 'set-timer':
          requireHost(room, player);
          if (!timerOptions.includes(msg.seconds)) throw Error('Invalid timer.');
          room.timer = msg.seconds;
          if (room.phase === 'playing') room.deadline = room.timer ? Date.now() + room.timer * 1000 : null;
          break;
        case 'start':
          requireHost(room, player);
          if (room.phase !== 'lobby') throw Error('The match has already started.');
          if (room.players.filter(item => item.online || item.bot).length < 2) throw Error('At least two players are required. Add a bot to play solo.');
          if (room.players.some(item => (item.online || item.bot) && item.seat === null)) throw Error('Every player must choose a continent.');
          for (const item of room.players) if (!item.online && !item.bot) delete room.sessions[item.id];
          room.players = room.players.filter(item => item.online || item.bot);
          startMatch(room);
          roundStarted(room);
          break;
        case 'rematch':
          requireHost(room, player);
          for (const item of room.players) if (!item.online && !item.bot) delete room.sessions[item.id];
          resetToLobby(room);
          for (const item of room.players) if (item.bot) Object.assign(item, randomBotProfile());
          room.deadline = null;
          break;
        default: {
          if (room.phase !== 'playing' || msg.round !== room.round) throw Error('This planning round is closed.');
          if (player.ready || player.health === 0) throw Error('You cannot make further changes this round.');
          if (msg.type === 'build') build(room, player, msg.asset, msg.tile, msg.index);
          else if (msg.type === 'toggle-facility') toggleFacility(player, msg.tile);
          else if (msg.type === 'demolish') demolish(room, player, msg.tile);
          else if (msg.type === 'ready') {
            player.ready = true;
            advance(room);
          } else throw Error('Unknown action.');
        }
      }
      broadcast(room);
    } catch (error) {
      send(socket, { type: 'error', message: error instanceof SyntaxError ? 'Invalid message.' : error.message });
    }
  });
}

// Round timers, reconnect grace periods and cleanup of abandoned rooms.
function tick() {
  const now = Date.now();
  for (const room of rooms.values()) {
    // Round timer: lock in everyone who has not finished planning.
    if (room.phase === 'playing' && room.deadline && now >= room.deadline) {
      for (const player of room.players) if (player.online && player.health > 0) player.ready = true;
      if (!advance(room)) room.deadline = null;
      broadcast(room);
    }
    if (room.phase !== 'playing') {
      const expired = room.players.filter(player => !player.online && !player.bot && now - player.disconnectedAt >= 120_000);
      if (expired.length) {
        let alive = true;
        for (const player of expired) alive = removePlayer(room, player);
        if (!alive) continue;
        broadcast(room);
      }
    }
    if (room.players.some(player => player.online && !player.bot) || watchers.get(room.code)?.size) room.emptySince = undefined;
    else if (!room.emptySince) room.emptySince = now;
    else if (now - room.emptySince > 30 * 60_000) {
      rooms.delete(room.code);
      store.scheduleSave();
    }
  }
}
