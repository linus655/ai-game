# AI Company

A round-based strategy game for two to six players. The frontend uses React and Vite. A Node.js server manages game state and synchronizes it over WebSockets.

## Getting started

```sh
npm ci
npm run dev
```

Open the address printed by the server, usually `http://localhost:5173`. To test multiplayer, open a second browser window or tab and join with the six-digit lobby code. Other devices on the same network can connect using the server computer's IP address and port 5173.

## Hosting

Run `npm run build` and then `npm start` for production. The default port is 5173. To use port 8080, start the app with `PORT=8080 npm start`. HTTP and the WebSocket endpoint at `/game` share the same port. If you use an HTTPS reverse proxy, forward WebSocket upgrades along with HTTP traffic. Lobbies are stored in memory and disappear when the server restarts.

## Game rules

- Create or join a lobby using its six-digit code. Each player selects a unique continent in the lobby. The host can start once at least two players are connected and everyone has chosen.
- The match starts on your continent. Zoom out with the mouse wheel or World map button to see live model sizes and inspect other occupied continents. Drag any building from the bottom toolbar onto an empty land tile on your continent. On mobile, you can also select a building and tap a tile. Select a placed building or choose it from the Facilities dropdown to inspect or upgrade it.
- Every land tile has a simulated terrain type. Terrain affects ongoing environmental damage, and the placement preview shows the expected health loss at the end of the round. Sensitive coast and forest have a larger impact than developed land. The detailed coastlines use [Natural Earth 1:50m data](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries/).
- Everyone starts with 4 million in funds, a level 1 data center, a coal power plant, and a groundwater pump already online. New facilities start operating the following round. Queued data centers reserve 2 spare power and 1 spare water each from utilities already online. A level 1 data center costs 1 million. Upgrades cost the target level in millions, up to level 5.
- An active data center requires two units of power and one unit of water per level. Smaller centers receive resources first. Each nuclear power plant also uses two units of water.
- Plan at your own pace. End round locks in your changes. The round settles only when all connected, surviving players lock in. Income, AI parameters, and environmental damage are applied together at settlement. Income is 2M plus 0.5M for each active data center. One unit of compute adds 100 million parameters. You can pause facilities before settlement to stop resource production and environmental damage.
- A continent that reaches 0% health shuts down and its player is eliminated. After ten rounds, the surviving player with the largest model wins. Higher continent health breaks ties.
