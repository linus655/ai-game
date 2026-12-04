# AI Company

**AI Company** is a round-based multiplayer strategy game for 2 to 6 players (humans or bots). Each player runs an AI company on one continent and builds data centers, power plants and water supply. After 10 rounds the surviving player with the most model parameters wins; continent health breaks ties.

The core tension: dirty facilities (coal, gas, groundwater pumps) are cheap and deliver full output at once, but they damage the land and the shared planet. Clean facilities (solar, wind, water recycling, nuclear) cost more and need time to ramp up. If the planet reaches 0%, everyone loses.

The game runs in the browser. A Node.js server holds the game state and synchronizes all clients over WebSockets.

## Contents

- [Quick start](#quick-start)
  - [Start with Docker](#step-2a-start-with-docker)
  - [Start with Node.js](#step-2b-start-with-nodejs)
  - [Play with friends](#play-with-friends)
  - [Troubleshooting](#troubleshooting)
- [Tech stack and project structure](#tech-stack-and-project-structure)
- [Architecture](#architecture)
- [Game mechanics and balancing](#game-mechanics-and-balancing)
- [Bots and personalities](#bots-and-personalities)
- [User interface, HUD and assets](#user-interface-hud-and-assets)
- [Configuration and deployment](#configuration-and-deployment)
- [Development](#development)

## Quick start

You can run the game on any computer (Windows, macOS or Linux) in one of two ways. You only need **one** of them:

| Way | What you need to install | Best for |
| --- | --- | --- |
| **A. Docker** (recommended) | Only [Docker](https://docs.docker.com/get-docker/). Node.js is **not** needed, it runs inside the container. | Just playing or hosting the game |
| **B. Node.js** | [Node.js](https://nodejs.org/) version **20.12 or newer** (the "LTS" download is fine). | Changing the code |

### Step 1: Get the code

With Git:

```sh
git clone https://github.com/linus655/ai-game.git
cd ai-game
```

Without Git: on the GitHub page click **Code → Download ZIP**, unpack it and open a terminal in the unpacked folder.

> **Terminal?** On Windows open *PowerShell*, on macOS the *Terminal* app. Use `cd` to go into the project folder, for example `cd Downloads/ai-game`.

### Step 2A: Start with Docker

1. Install Docker:
   - **Windows / macOS:** install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and **start it** (the whale icon must be running).
   - **Linux:** install [Docker Engine](https://docs.docker.com/engine/install/) with the Compose plugin.
2. In the project folder, run:

   ```sh
   docker compose up -d
   ```

   The first start takes a few minutes: Docker downloads Node.js, installs the dependencies, runs the tests and builds the game. Later starts take seconds.
3. Open **http://localhost:3000** in your browser. Done.

| Task | Command |
| --- | --- |
| Start (builds the image the first time) | `docker compose up -d` |
| Update to the newest version | `git pull`, then `docker compose up -d --build` |
| Show the server log | `docker compose logs -f` |
| Stop | `docker compose down` |
| Stop and delete all saved games | `docker compose down -v` |

- **Port:** to use another port than 3000, create a file named `.env` next to `docker-compose.yml` containing for example `PORT=8080`, then open http://localhost:8080.
- **Saved games:** lobbies and running matches are kept in the Docker volume `game-data`, so they survive restarts and updates.
- **Security:** the server runs as the unprivileged `node` user, and `.dockerignore` keeps `.env` files, keys and git history out of the image.

### Step 2B: Start with Node.js

1. Install [Node.js](https://nodejs.org/) 20.12 or newer. Check it with `node -v`.
2. In the project folder, run:

   ```sh
   npm ci
   npm run build
   npm start
   ```

3. Open **http://localhost:5173** in your browser.

For development, run `npm ci` once and then `npm run dev`: the page reloads automatically when you change the code.

| Command | What it does |
| --- | --- |
| `npm ci` | Install the dependencies (once, and after updates) |
| `npm run dev` | Development server with hot reload (`node server/index.js --dev`) |
| `npm run build` | Build the frontend into `dist/` |
| `npm start` | Production server, serves `dist/` (build first) |
| `npm test` | Run the unit tests |
| `npm run deploy` | Build and deploy on your own Linux server (see [Production](#production)) |

To change the port or other settings, copy `.env.example` to `.env` and edit it.

### Play with friends

- **Same computer:** open a second browser window, create a lobby in one and join with the six-digit code in the other. Or click **Add bot** to play alone.
- **Same Wi-Fi / network:** your friends open `http://<your-computer's-IP>:3000` (Docker) or `:5173` (Node.js). You find your IP with `ipconfig` (Windows) or `ip addr` / System Settings (macOS, Linux). Your firewall may ask to allow the connection.
- **Over the internet:** run the game on a server or VPS and put HTTPS in front of it, for example with Caddy (see [Production](#production) and `deploy/Caddyfile.example`).

### Troubleshooting

| Problem | Solution |
| --- | --- |
| `docker: command not found` | Docker is not installed, or the terminal was opened before installing it. Install Docker and open a new terminal. |
| `Cannot connect to the Docker daemon` | Docker Desktop is not running. Start it and wait until it says it is running. |
| `port is already allocated` / `address already in use` | Another program uses the port. Set another one in `.env`, for example `PORT=8080`. |
| `npm: command not found` or `node -v` shows a version below 20.12 | Install the current Node.js LTS version from nodejs.org. |
| The page shows "File not found. Run npm run build first." | With Node.js you need to run `npm run build` before `npm start`. |
| Friends cannot connect | Use your computer's network IP instead of `localhost`, and allow the port in your firewall. |

## Tech stack and project structure

The project is a single npm package (`ai-company`, ES modules) with about 3,400 lines of code. Frontend and backend are served by the same Node.js process.

| Area | Technology |
| --- | --- |
| Frontend | React 19, Vite 6, plain CSS, pixel fonts "Press Start 2P" and "Pixelify Sans" |
| Backend | Node.js (HTTP server + `ws` 8 for WebSockets) |
| Persistence | JSON file (`data/rooms.json`) |
| Tests | Node's built-in test runner (`node --test`) |
| Hosting | Docker Compose, or a systemd service behind Caddy (HTTPS, Let's Encrypt) |

```
ai-game/
├── client/                  Browser app (React + Vite)
│   ├── index.html
│   ├── public/              Static files: favicon, app icons, web app manifest
│   └── src/
│       ├── main.jsx         Entry point
│       ├── App.jsx          Header, tutorial, switch between lobby and match
│       ├── components/      UI components (Lobby, Match, WorldMap, BuildTray, …)
│       ├── hooks/           useGame (WebSocket connection), useNow, useSoundCues
│       ├── lib/             Formatting, building stats, clipboard, sound effects
│       ├── assets/          Pixel-art sprites, tree animations and logo
│       ├── sprites/         Pixel-grid sprites and interface icons
│       └── styles/          style.css
├── server/                  Node.js server
│   ├── index.js             Entry point: wires everything together and listens
│   ├── config.js            Settings from environment variables / .env
│   ├── http.js              Serves the built client (or Vite in dev mode)
│   ├── game-server.js       Lobbies, sessions, WebSocket protocol, round timer
│   └── persistence.js       Saves and restores rooms as JSON
├── shared/                  Game rules used by both server and client
│   ├── game.js              Facilities, building, production, settlement, events, weather
│   ├── bots.js              Bot personalities and decision logic
│   ├── terrain.js           Tiles, terrain types and sensitivity
│   └── map-data.js          Encoded world map
├── test/                    Unit tests (node --test)
├── deploy/                  Deployment script and example configs for systemd and Caddy
├── Dockerfile               Multi-stage image: test + build, then a small runtime image
├── docker-compose.yml       One-command start with a volume for saved games
├── .env.example             Template for local settings
└── vite.config.js
```

The rule of thumb: code that only the browser needs goes into `client/`, code that only the server needs goes into `server/`, and anything both sides must agree on (the game rules) goes into `shared/`.

Not tracked by git (`.gitignore`): `node_modules/`, `dist/` (Vite build), `data/` (saved game state with session tokens), `.env` files, private keys and certificates, logs, and local deployment configs.

## Architecture

The server is the single source of truth: clients only send actions, the server validates them with the game logic in `shared/game.js` and then broadcasts the full room state to everyone in the room.

```mermaid
flowchart LR
  client["Browser client<br/>React app: main.jsx, map.jsx<br/>Lobby, map, HUD, build tray"]
  caddy["Caddy<br/>HTTPS, Let's Encrypt<br/>/game as WebSocket"]
  rooms[("data/rooms.json<br/>Game state")]
  subgraph node["Node.js process"]
    index["server/game-server.js<br/>Rooms, sessions, chat<br/>250 ms tick, round timer"]
    store["server/persistence.js"]
  end
  subgraph shared["shared/"]
    game["game.js, bots.js<br/>Rules, settlement<br/>Events, weather, bots"]
    terrain["terrain.js, map-data.js<br/>World map, 13,140 tiles"]
  end
  index --> game --> terrain
  index --> store
  client <-- "actions / state" --> caddy <--> index
  store <-- "save, load" --> rooms
  client -. "imports the same rules" .-> shared
```

All actions go over one WebSocket connection to `server/game-server.js`; the client uses the same rule modules from `shared/` only for previews.

### Server (`server/`)

- **HTTP (`http.js`):** In production it serves the built files from `dist/` (path check against directory traversal, immutable cache headers for `/assets/`). With `--dev`, Vite runs as middleware with hot reload.
- **WebSocket (`game-server.js`):** Endpoint `/game`, maximum message size 4 KB. Every message is JSON with a `type` field.
- **Rooms:** Stored in a `Map` keyed by a six-digit code. A room moves through the phases `lobby` → `playing` → `finished`, and back to `lobby` on a rematch.
- **Sessions:** Each player receives a secret token on joining. It lets them reconnect with `resume` after a dropped connection. Tokens are stored as a non-enumerable property and are never sent to clients.
- **Tick loop (every 250 ms):** checks the round timer, removes players who have been offline for more than 2 minutes in the lobby or on the results screen, and deletes rooms that have been empty for 30 minutes.
- **Persistence (`persistence.js`):** Every state change schedules a save after 500 ms (atomic via a `.tmp` file and `rename`). On `SIGTERM`/`SIGINT` the state is saved immediately. On startup, rooms are restored; humans start out as offline and running timers restart.

### Client messages

| `type` | Who | Effect |
| --- | --- | --- |
| `create` / `join` | anyone | Create a lobby or join one by code (name up to 20 characters, up to 6 players) |
| `resume` | anyone | Reconnect with code + token |
| `spectate` | anyone | Watch a running match (up to 20 spectators, chat only) |
| `leave` | anyone | Leave the room |
| `chat` | players, spectators | Message (up to 240 characters, the last 50 are kept) |
| `select-continent` | players | Choose a continent in the lobby |
| `add-bot`, `kick`, `set-timer`, `start`, `rematch` | host only | Manage the lobby; `kick` during a match replaces an offline player with a bot |
| `build`, `toggle-facility`, `demolish`, `ready` | players | Actions for the current round; must include the round number |

The server replies with `state` (room + own player ID), `session`, `error`, `kicked` or `expired`.

### Round flow

1. Round start: all bots plan immediately (`botTurn`) and the timer starts.
2. Planning phase: humans build, pause, demolish and press "End round".
3. Once every connected, surviving player is ready (or the timer runs out), `settleRound` settles the round: health, money, parameters, planet state.
4. After round 10, at 0% planet health, or when every continent has collapsed: phase `finished`. Otherwise new events and new weather are drawn.

A room with only bots never settles on its own: at least one connected human must be present.

### World map (`shared/terrain.js`, `shared/map-data.js`)

The map is a 1440 × 584 pixel raster built from Natural Earth geodata and run-length encoded into six continents. It is divided into 8 × 8 pixel tiles (180 × 73 = 13,140 tiles). The terrain type of each tile is derived deterministically from a sine texture plus coast detection. The same modules are imported by the server (validation) and the client (rendering).

## Game mechanics and balancing

All values live in `shared/game.js` (the `assets` object and the constants below it). Money is in billions of US dollars. Every player starts with $15B, a level 1 data center, a coal power plant and a groundwater pump on developed land.

### Facilities

| Facility | Cost ($B) | Output | Land damage | Planet damage | Upkeep ($B/round) | Build time | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Data center | 5 | needs 2 power + 1 water per level | 0.25 per level | 0.1 per level | 0.2 per level | 1 round | Upgrade to level n costs 3 × n |
| Coal power plant | 1.5 | 6 power | 3.8 | 1.2 | 0.3 | instant | Fuel shock: build +50%, upkeep ×3 |
| Gas power plant | 2.5 | 7 power | 2.3 | 0.7 | 0.5 | instant | Fuel shock like coal |
| Solar farm | 5 | 7 power | 0.3 | 0 | 0.05 | instant, ramps up | 50% when cloudy |
| Wind farm | 6 | 9 power | 0.4 | 0 | 0.05 | instant, ramps up | Calm 25%, strong wind 125% |
| Nuclear power plant | 14 | 18 power | 0.8 | 0.1 | 0.5 | 2 rounds | Uses 3 water |
| Groundwater pump | 1 | 4 water | 1.5 | 0.3 | 0.1 | instant | Drought: 50% |
| Water recycling plant | 4.5 | 7 water | 0.2 | 0 | 0.1 | instant, ramps up | Drought: 50% |

"Ramps up" means 35% output in the first active round, 65% in the second and 100% from the third on (`rampSteps`).

### Economy

- **Compute** per data center: level × (level + 1) / 2, so 1, 3, 6, 10, 15. Upgrading therefore usually beats building new centers.
- **Income** per round: $2B base income + $1B per compute unit, minus upkeep.
- **Parameters**: each compute unit adds 100M parameters per round. Parameters decide the winner.
- **Power shortage**: if the grid falls short, smaller centers are powered first; larger ones stay off.
- **Building** data centers and upgrades requires 2 spare power and 1 spare water from facilities already online (expected output, weather excluded).
- **Demolishing** refunds the full price in the round of construction and 40% later. **Pausing** switches a facility off at no cost.

### Continent and planet health

- Land damage per facility = base damage × terrain sensitivity: developed land 0.65, dry plains 0.9, grasslands 1.0, highlands 1.2, forest 1.65, sensitive coast 2.2.
- If total damage is below 0.5 points, the continent recovers 1% per round.
- Planet damage per round = sum of the planet impact of all surviving players / number of players × 2.5, so it does not depend on lobby size.
- Climate penalty for every continent: −1% per round below 50% planet health, −2.5% below 25%.
- A continent at 0% is eliminated. A planet at 0% means everyone loses.

### Randomness: events and weather

Each round has a 45% chance of an event:

| Event | Scope | Effect |
| --- | --- | --- |
| Drought | one continent | Water output halved |
| Investor boost | one continent | +$4B at once |
| Fuel price shock | global | Coal/gas 50% more expensive, upkeep ×3 |
| Green subsidy | global | Solar, wind, nuclear, recycling 30% cheaper |
| Chip boom | global | Compute +25% |
| Heatwave | global | Every continent loses an extra 2% health |

Weather is drawn per continent each round: sun 70% sunny / 30% cloudy; wind 25% calm, 50% breezy, 25% strong wind.

## Bots and personalities

Bots are computer opponents the host adds in the lobby (names: Bot Ada, Turing, Hopper, Lovelace, Shannon, Babbage, Minsky, Hinton). Each bot gets a random **style** and **skill** (0.35–0.95). Both are re-rolled on every rematch.

| Style | Behavior | Builds dirty while health is above | Clean bias | Cash reserve ($B) |
| --- | --- | --- | --- | --- |
| Tycoon | Builds dirty for fast growth and often burns out | 20% | 0.1 | 0 |
| Eco | Invests in clean energy and plays it safe | never | 0.95 | 1 |
| Balanced | Starts dirty, then switches to clean energy in time | 55% | 0.5 | 0.5 |
| Gambler | Makes erratic, partly random decisions (45% chaos) | 40% | 0.5 | 0 |

### Decision logic (`botTurn` in `shared/bots.js`)

At the start of a round a bot plans 2 to 8 steps, depending on skill. In each step:

1. Clumsy bots sometimes stop planning early.
2. Below 30% health, an attentive bot pauses a coal plant if enough power remains.
3. If power and water are spare (and at least 2 rounds are left): build a new data center, otherwise upgrade the smallest one.
4. If power is short: build coal/gas or wind/solar, depending on style. In the last 2 rounds only instant power pays off.
5. If water is short: groundwater pump or recycling plant.

Tile choice also depends on skill: skilled bots take the least sensitive free land, clumsy ones often pick a random tile. After planning, the bot locks in immediately.

If a human loses their connection during a match, the host can replace them with a bot via `kick` so the round can continue.

## User interface, HUD and assets

The interface is a React single-page app in `client/src/`. The app imports the game rules and map straight from `shared/`, so previews in the client match the server's settlement exactly.

### Visual style

The whole design follows the project's pixel-art sprites:

- **Palette:** slate metal and hazard yellow from the nuclear plant, panel blue from the solar farm, greens from the EASY_AI globe. All colors are CSS variables at the top of `client/src/styles/style.css`.
- **Background:** the night-sky gradient of the EASY_AI logo with pixel stars.
- **Surfaces:** panels and buttons use stepped pixel frames and a light top-left / dark bottom-right edge, like the shading of the sprites.
- **Sprites:** artist sprites for coal, solar and nuclear (`client/src/assets/`). Data centers, gas, wind, groundwater pumps, water recycling and the interface icons are drawn as pixel grids in the same palette (`client/src/sprites/pixels.js`).
- **Map:** drawn in chunky pixel blocks with terrain colors per game tile. Trees grow on the forests and die as the continent loses health (healthy and dead tree animations).
- **Fonts:** "Press Start 2P" for headings and numbers, "Pixelify Sans" for body text (both SIL Open Font License).

### Screens

- **Header:** logo, connection status, how to play, sound on/off, leave.
- **Lobby:** enter a name, create a lobby, join by code or watch. Choose a continent on the world map. The host adds bots, removes players, sets the round timer (off, 60–180 s) and starts once at least two players are ready.
- **Match:**
    - *HUD at the top:* continent name, bars for land and planet health, model parameters, cash, spare power, spare water, round/timer (red below 15 s).
    - *Map in the middle:* world map or your own continent with terrain shading. Buttons "World", "My continent" and "End round" with a ready counter. Event banners for the round.
    - *Side panel:* tabs Resources (forecast for the next round, weather, tile details), Ranking, Chat and Guide (reference for buildings, terrain, weather, events, bot styles).
    - *Build tray at the bottom:* buildings by category (compute, power, water). Drag and drop or tap a building onto a tile; the preview shows the land damage per round.
- **Tutorial:** a 6-step introduction on the first visit (remembered in `localStorage`), available any time from the ? button.

### More details

- **Connection:** the `useGame` hook reconnects automatically (every 1 s) and resumes the session from `sessionStorage`.
- **Map (`components/WorldMap.jsx`):** rendered pixel by pixel onto a canvas. Each continent has its own color; terrain types are shown as brightness levels.
- **Sound (`lib/sound.js`):** small retro tones synthesized live with the Web Audio API, no audio files. Mute is stored in `localStorage`.
- **Mobile and PWA:** one-screen layout for phones, web app manifest and app icons (192/512 px), theme color `#0a1628`.

## Configuration and deployment

### Environment variables

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | 5173 | HTTP and WebSocket port |
| `HOST` | 0.0.0.0 | Bind address |
| `STATE_FILE` | `data/rooms.json` | Where the game state is saved |

Set them in the environment or in a `.env` file in the project folder (template: `.env.example`).

### Production

The easiest way is [Docker](#step-2a-start-with-docker). Without Docker, the `deploy/` folder contains everything to run the game on your own Linux server:

| File | Purpose |
| --- | --- |
| `deploy/deploy.sh` | Installs dependencies, runs the tests, builds the client, copies the app to `/opt/ai-game` and restarts the `ai-game` systemd service |
| `deploy/ai-game.service.example` | systemd unit: runs the server as an unprivileged user on `127.0.0.1:3000` with a hardened sandbox |
| `deploy/Caddyfile.example` | Caddy reverse proxy with automatic HTTPS (Let's Encrypt) |

Setup on a fresh server:

1. Copy `deploy/ai-game.service.example` to `/etc/systemd/system/ai-game.service`, create the `aigame` user and run `systemctl enable ai-game`.
2. Add the block from `deploy/Caddyfile.example` to `/etc/caddy/Caddyfile` with your own domain and reload Caddy.
3. Run `./deploy/deploy.sh` (or `npm run deploy`) as root. `DEPLOY_DIR` and `SERVICE` override the install folder and service name.

Your real server configs stay on the server; the repository only contains the `.example` templates. Lobbies and running matches survive a restart, and players have 2 minutes to reconnect.

## Development

### Tests

`test/game.test.js` contains 24 tests for the game logic (`npm test`). They cover, among other things, the starting setup, clean plant ramp-up, weather, capacity checks, land and planet damage, the climate penalty, recovery, elimination, ranking, continent selection, building rules, demolition, round settlement, bots, events and rematches. Randomness can be controlled through `room.rng`, so the tests are deterministic.

### Conventions

- All game rules and balancing numbers belong in `shared/`. Client and server share this code, so the rules are never implemented twice.
- One React component per file in `client/src/components/`; helpers without JSX go into `client/src/lib/`, hooks into `client/src/hooks/`.
- Invalid game actions throw an `Error` with a readable message; the server sends that message to the client as `error`.
- No build step for the server: plain Node.js with ES modules.
- Minimal dependencies: only React, Vite, `ws` and a font.

### Open items

- [ ] There are no tests for the server (lobby, reconnect, timer, persistence) yet; only the shared game rules are tested.
- [ ] No CI is set up; tests run only locally and in `deploy/deploy.sh`.

## License

[MIT](LICENSE) © 2026 Linus Hemme. You may use, copy, modify and distribute this project, including commercially, as long as the copyright notice and license text are kept.

The fonts "Press Start 2P" and "Pixelify Sans" are installed from npm and licensed under the SIL Open Font License 1.1.
