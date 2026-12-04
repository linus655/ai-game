// Saves lobbies and running matches to a JSON file so they survive a server restart.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export function createRoomStore(file, getRooms) {
  let timer;
  function save() {
    clearTimeout(timer);
    timer = undefined;
    try {
      mkdirSync(dirname(file), { recursive: true });
      // Session tokens are hidden from clients but must be saved so players can reconnect after a restart.
      const data = getRooms().map(room => ({ ...room, sessions: room.sessions }));
      // Write to a temporary file first, so a crash never leaves a half-written state file behind.
      writeFileSync(file + '.tmp', JSON.stringify(data));
      renameSync(file + '.tmp', file);
    } catch (error) {
      console.error('Could not save game state:', error.message);
    }
  }
  return {
    save,
    scheduleSave() { timer ??= setTimeout(save, 500); },
    load() {
      try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return []; }
    },
  };
}
