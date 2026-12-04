// Entry point: starts the HTTP server and the WebSocket game server.
import { config } from './config.js';
import { allRooms, attachGameServer } from './game-server.js';
import { createHttpServer } from './http.js';
import { createRoomStore } from './persistence.js';

const { server, dev } = await createHttpServer(config);
const store = createRoomStore(config.stateFile, allRooms);
attachGameServer(server, { store, passThrough: dev });

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => { store.save(); process.exit(0); });
}

server.listen(config.port, config.host, () => {
  const host = config.host === '0.0.0.0' ? 'localhost' : config.host;
  console.log(`AI Company is running at http://${host}:${server.address().port}`);
});
