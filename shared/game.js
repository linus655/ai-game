import { tileDetails } from './terrain.js';

export const continents = ['North America', 'Europe', 'Asia', 'South America', 'Africa', 'Oceania'];

// Money is in billions of dollars. `build` is the number of rounds until a facility is online:
// 0 = online at this round's settlement, 1 = next round, and so on.
// `impact` damages the own continent (scaled by terrain), `planet` damages the shared planet,
// `upkeep` is the running cost per active round.
export const assets = {
  dc: { name: 'Data Center', cost: 5, build: 1, upkeep: 0.2, icon: 'server', category: 'compute', description: 'Trains your model and earns income. Needs 2 power and 1 water per level.', details: 'Racks of GPUs that train your model. Each level needs 2 power and 1 water. Compute per center grows with its level (1, 3, 6, 10, 15), so upgrading usually beats building new ones. When the grid runs short, smaller centers get power first.' },
  coal: { name: 'Coal Power Plant', cost: 1.5, power: 6, impact: 3.8, planet: 1.2, upkeep: 0.3, build: 0, icon: 'coal', category: 'power', description: 'Cheap, instant power. Wrecks your continent and the planet.', details: 'The fastest, cheapest megawatts on the market. Full output immediately and rock-solid in any weather, but the smog scars your land and pumps CO2 into the shared atmosphere. Fuel costs eat into your income every round.' },
  gas: { name: 'Gas Power Plant', cost: 2.5, power: 7, impact: 2.3, planet: 0.7, upkeep: 0.5, build: 0, icon: 'gas', category: 'power', description: 'Instant power. High pollution and fuel costs.', details: 'Cleaner than coal but still fossil fuel. Instant, reliable output with moderate land damage, noticeable planet damage and the highest fuel bill. A fuel price shock makes it expensive.' },
  solar: { name: 'Solar Farm', cost: 5, power: 7, impact: 0.3, planet: 0, upkeep: 0.05, build: 0, ramp: true, weather: 'sun', icon: 'solar', category: 'power', description: 'Clean power that ramps up over 3 rounds. Day/night average output; halved when cloudy.', details: 'Panels that quietly turn sunlight into power. The rated output is a day/night average and halves when it is cloudy. Ramps up over three rounds (35% → 65% → 100%) with almost no running costs or damage.' },
  wind: { name: 'Wind Farm', cost: 6, power: 9, impact: 0.4, planet: 0, upkeep: 0.05, build: 0, ramp: true, weather: 'wind', icon: 'wind', category: 'power', description: 'Clean power that ramps up over 3 rounds. Almost nothing in calm weather, more in strong wind.', details: 'Tall turbines with the strongest clean output. Calm weather drops them to 25%, strong wind pushes them to 125%. Ramps up over three rounds and is nearly harmless to land and planet.' },
  nuclear: { name: 'Nuclear Power Plant', cost: 14, power: 18, impact: 0.8, planet: 0.1, upkeep: 0.5, waterUse: 3, build: 2, icon: 'nuclear', category: 'power', description: 'Huge, steady low-carbon output. Uses 3 water. Takes 2 rounds to build.', details: 'A huge, steady base load that ignores the weather. Takes two rounds to build and needs 3 water to cool the reactor. Expensive, but very low carbon.' },
  ground: { name: 'Groundwater Pump', cost: 1, water: 4, impact: 1.5, planet: 0.3, upkeep: 0.1, build: 0, icon: 'water', category: 'water', description: 'Cheap, instant water. Depletes reserves and damages land.', details: 'Wells that tap the aquifer for instant, cheap water. Over-pumping dries out the soil and damages your land. A drought halves the output.' },
  reuse: { name: 'Water Recycling Plant', cost: 4.5, water: 7, impact: 0.2, planet: 0, upkeep: 0.1, build: 0, ramp: true, icon: 'reuse', category: 'water', description: 'Clean water that ramps up over 3 rounds.', details: 'Treats waste water so your data centers can use it again. Ramps up over three rounds and causes almost no damage. A drought halves the output.' },
};
export const totalRounds = 10;
export const startingBalance = 15;
export const baseIncome = 2;
export const incomePerCompute = 1;
export const upgradeCost = level => level * 3;
export const centerImpact = level => level * 0.25;
export const centerPlanet = level => level * 0.1;
export const refundRate = 0.4;

export const events = {
  drought: { name: 'Drought', scope: 'continent', description: 'Water output is halved this round.' },
  investor: { name: 'Investor boost', scope: 'continent', description: 'A venture fund invested $4B.' },
  fuelShock: { name: 'Fuel price shock', scope: 'global', description: 'Coal and gas cost 50% more to build and triple their running costs this round.' },
  subsidy: { name: 'Green subsidy', scope: 'global', description: 'Solar, wind, nuclear and recycling are 30% cheaper this round.' },
  chipBoom: { name: 'Chip boom', scope: 'global', description: 'All compute is 25% more effective this round.' },
  heatwave: { name: 'Heatwave', scope: 'global', description: 'Every continent loses an extra 2% health at settlement.' },
};
const eventIds = Object.keys(events);
// Clean plants start weak and reach full output in their third active round.
export const rampSteps = [0.35, 0.65, 1];
export const rampFactor = (site, round) => assets[site.asset].ramp ? rampSteps[Math.min(rampSteps.length - 1, Math.max(0, round - (site.readyRound ?? 0)))] : 1;
export const weatherKinds = {
  sun: { sunny: { label: 'Sunny', factor: 1 }, cloudy: { label: 'Cloudy', factor: 0.5 } },
  wind: { windy: { label: 'Strong wind', factor: 1.25 }, breeze: { label: 'Breezy', factor: 1 }, calm: { label: 'Calm', factor: 0.25 } },
};
export function weatherFactor(kind, conditions, seat) {
  const state = conditions?.weather?.[seat]?.[kind];
  return state ? weatherKinds[kind][state].factor : 1;
}
function drawWeather(room) {
  const rng = room.rng ?? Math.random;
  const weather = {};
  for (const player of room.players) {
    const sunRoll = rng(), windRoll = rng();
    weather[player.seat] = { sun: sunRoll < 0.3 ? 'cloudy' : 'sunny', wind: windRoll < 0.25 ? 'calm' : windRoll < 0.75 ? 'breeze' : 'windy' };
  }
  return weather;
}
const green = new Set(['solar', 'wind', 'nuclear', 'reuse']);
const fossil = new Set(['coal', 'gas']);

// Each starter facility occupies developed land, with the same impact on every continent.
const starterSites = [
  [3460, 4536, 2374],
  [2437, 2804, 3880],
  [4461, 3735, 3385],
  [8698, 8885, 9954],
  [6943, 6576, 8019],
  [9698, 9331, 8443],
];
const starterAssets = ['dc', 'coal', 'ground'];
const round2 = value => Math.round(value * 100) / 100;
const hits = (event, seat) => event && (event.seat == null || event.seat === seat);
const activeEvent = (eventList, id, seat) => (eventList || []).some(event => event.id === id && hits(event, seat));

export function createPlayer(id, name, seat, bot = false) {
  return { id, name, seat, bot, balance: startingBalance, centers: [], placements: [], parameters: 0, health: 100, online: true, ready: false };
}

export function rankPlayers(players) {
  return [...players].sort((a, b) => Number(b.health > 0) - Number(a.health > 0) || b.parameters - a.parameters || b.health - a.health);
}

export function selectContinent(room, player, seat) {
  if (room.phase !== 'lobby') throw Error('Continent selection is closed.');
  if (!Number.isInteger(seat) || !continents[seat]) throw Error('Choose a valid continent.');
  if (room.players.some(other => other !== player && other.seat === seat)) throw Error('That continent is already taken.');
  player.seat = seat;
}

export function placementImpact(asset, terrain, level = 1) {
  const base = asset === 'dc' ? centerImpact(level) : assets[asset].impact;
  return round2(base * terrain.sensitivity);
}

export function buildCost(type, eventList, seat) {
  let cost = assets[type].cost;
  if (fossil.has(type) && activeEvent(eventList, 'fuelShock', seat)) cost *= 1.5;
  if (green.has(type) && activeEvent(eventList, 'subsidy', seat)) cost *= 0.7;
  return round2(cost);
}

export const isOnline = (site, round) => (site.readyRound ?? 0) <= round;

export function build(room, player, type, tile, index) {
  if (player.health === 0) throw Error('Your continent has collapsed.');
  const terrain = tileDetails(tile);
  if (!terrain || terrain.seat !== player.seat) throw Error('Choose land on your own continent.');
  let cost, level, site;
  if (type === 'upgrade') {
    site = player.placements.find(item => item.tile === tile && item.center === index);
    if (!Number.isInteger(index) || !site || !isOnline(site, room.round) || player.centers[index] >= 5) throw Error('This upgrade is unavailable.');
    level = player.centers[index] + 1;
    cost = upgradeCost(level);
  } else {
    if (!Object.hasOwn(assets, type)) throw Error('Unknown building.');
    if (player.placements.some(item => item.tile === tile)) throw Error('This tile is already occupied.');
    cost = buildCost(type, room.events, player.seat);
  }
  if (player.balance < cost) throw Error('Insufficient funds.');
  if (type === 'dc' || type === 'upgrade') {
    const capacity = availableCapacity(player, room.round, room);
    if (capacity.power < 2 || capacity.water < 1) throw Error('You need 2 spare power and 1 spare water from facilities already online.');
  }
  player.balance = round2(player.balance - cost);
  if (type === 'upgrade') {
    player.centers[index]++;
    site.paid = round2((site.paid ?? 0) + cost);
  } else {
    site = { tile, asset: type, builtInRound: room.round, readyRound: room.round + assets[type].build, paid: cost };
    if (type === 'dc') {
      site.center = player.centers.length;
      player.centers.push(1);
    }
    player.placements.push(site);
  }
  room.lastBuild = {
    sequence: (room.lastBuild?.sequence ?? 0) + 1,
    seat: player.seat,
    tile,
    asset: type === 'upgrade' ? 'dc' : type,
    level,
    cost,
    round: room.round,
  };
}

export function demolishValue(site, round) {
  return round2((site.paid ?? 0) * (site.builtInRound === round ? 1 : refundRate));
}

export function demolish(room, player, tile) {
  if (player.health === 0) throw Error('Your continent has collapsed.');
  const site = player.placements.find(item => item.tile === tile);
  if (!site) throw Error('There is no facility on this tile.');
  player.balance = round2(player.balance + demolishValue(site, room.round));
  player.placements = player.placements.filter(item => item !== site);
}

export function startMatch(room) {
  if (room.players.length < 2) throw Error('At least two players are required.');
  if (room.players.some(player => player.seat === null)) throw Error('Every player must choose a continent.');
  for (const player of room.players) {
    Object.assign(player, { balance: startingBalance, parameters: 0, health: 100, ready: false, centers: [1] });
    player.placements = starterSites[player.seat].map((tile, index) => ({
      tile,
      asset: starterAssets[index],
      builtInRound: 0,
      readyRound: 0,
      paid: assets[starterAssets[index]].cost,
      ...(index === 0 ? { center: 0 } : {}),
    }));
  }
  room.phase = 'playing';
  room.round = 1;
  room.planet = 100;
  room.events = [];
  room.eventLog = [];
  room.weather = drawWeather(room);
  room.lastBuild = null;
}

export function resetToLobby(room) {
  if (room.phase !== 'finished') throw Error('The match is still running.');
  room.players = room.players.filter(player => player.online || player.bot);
  for (const player of room.players) {
    Object.assign(player, createPlayer(player.id, player.name, player.seat, player.bot), { online: player.online });
  }
  room.phase = 'lobby';
  delete room.round;
  room.planet = 100;
  room.events = [];
  room.eventLog = [];
  room.weather = {};
  room.lastBuild = null;
}

export function toggleFacility(player, tile) {
  const site = player.placements.find(item => item.tile === tile);
  if (!site || player.health === 0) throw Error('This facility is unavailable.');
  site.paused = !site.paused;
}

// Orders are checked against expected output (ramp-up included, weather excluded).
export function availableCapacity(player, round, conditions = {}) {
  const { power, water, powerDemand, waterDemand } = production(player, round, { events: conditions.events });
  const queuedLevels = player.placements.reduce((sum, site) =>
    sum + (site.asset === 'dc' && !site.paused && !isOnline(site, round) ? player.centers[site.center] : 0), 0);
  return { power: round2(power - powerDemand - queuedLevels * 2), water: round2(water - waterDemand - queuedLevels) };
}

// `conditions` is the room (or any object with `events` and `weather`). Without weather, output is the neutral forecast.
export function production(state, round, conditions = {}) {
  const seat = state.seat;
  const eventList = conditions.events || [];
  const drought = activeEvent(eventList, 'drought', seat);
  const fuelShock = activeEvent(eventList, 'fuelShock', seat);
  let power = 0, water = 0, impact = 0, planet = 0, upkeep = 0, plantWater = 0;
  const centers = [];
  for (const site of state.placements) {
    if (site.paused || !isOnline(site, round)) continue;
    const terrain = tileDetails(site.tile);
    if (site.asset === 'dc') {
      centers.push({ level: state.centers[site.center], terrain });
      continue;
    }
    const asset = assets[site.asset];
    const ramp = rampFactor(site, round);
    const weather = asset.weather ? weatherFactor(asset.weather, conditions, seat) : 1;
    power += (asset.power || 0) * ramp * weather;
    water += (asset.water || 0) * ramp * (drought ? 0.5 : 1);
    plantWater += asset.waterUse || 0;
    impact += placementImpact(site.asset, terrain);
    planet += asset.planet || 0;
    upkeep += asset.upkeep * (fuelShock && fossil.has(site.asset) ? 3 : 1);
  }
  // Serve smaller centers first when the grid cannot supply all centers.
  let powerLeft = power, waterLeft = water - plantWater;
  let online = 0, compute = 0;
  for (const { level, terrain } of centers.sort((a, b) => a.level - b.level)) {
    if (powerLeft < level * 2 || waterLeft < level) break;
    powerLeft -= level * 2;
    waterLeft -= level;
    online++;
    compute += level * (level + 1) / 2;
    impact += placementImpact('dc', terrain, level);
    planet += centerPlanet(level);
    upkeep += assets.dc.upkeep * level;
  }
  if (activeEvent(eventList, 'chipBoom', seat)) compute *= 1.25;
  const levels = centers.reduce((sum, { level }) => sum + level, 0);
  const income = round2(baseIncome + compute * incomePerCompute);
  return {
    power: round2(power), water: round2(water), powerDemand: levels * 2, waterDemand: levels + plantWater,
    compute: round2(compute), online, income, upkeep: round2(upkeep), net: round2(income - upkeep),
    healthLoss: round2(impact), planetLoss: round2(planet),
  };
}

// Extra continent damage once the shared planet is in trouble.
export function climatePenalty(planet) {
  return planet < 25 ? 2.5 : planet < 50 ? 1 : 0;
}

// Planet damage is the average planet impact per player, amplified, so lobby size does not matter.
export function planetLoss(room) {
  const total = room.players.filter(player => player.health > 0)
    .reduce((sum, player) => sum + production(player, room.round, room).planetLoss, 0);
  return round2(total / Math.max(1, room.players.length) * 2.5);
}

export function forecast(room, player) {
  const output = production(player, room.round, room);
  const extra = climatePenalty(room.planet ?? 100) + (activeEvent(room.events, 'heatwave', player.seat) ? 2 : 0);
  const loss = output.healthLoss + extra;
  const recovery = loss < 0.5 ? 1 : 0;
  return { ...output, healthLoss: round2(loss - recovery), extra, recovery };
}

function drawEvent(room) {
  const rng = room.rng ?? Math.random;
  if (rng() >= 0.45) return [];
  const id = eventIds[Math.floor(rng() * eventIds.length)];
  const alive = room.players.filter(player => player.health > 0);
  const seat = events[id].scope === 'continent' && alive.length ? alive[Math.floor(rng() * alive.length)].seat : null;
  return [{ id, seat, round: room.round }];
}

export function settleRound(room) {
  if (room.phase !== 'playing') return false;
  const active = room.players.filter(player => player.online && player.health > 0);
  // A connected human must be present (even an eliminated one), so bot-only rooms never run on their own.
  if (!room.players.some(player => player.online && !player.bot) || active.some(player => !player.ready)) return false;
  const planetDamage = planetLoss(room);
  for (const player of room.players) {
    if (player.health === 0) continue;
    const outcome = forecast(room, player);
    player.health = round2(Math.min(100, Math.max(0, player.health - outcome.healthLoss)));
    if (player.health === 0) continue;
    player.balance = round2(player.balance + outcome.net);
    player.parameters = round2(player.parameters + outcome.compute * 100);
  }
  room.planet = round2(Math.max(0, (room.planet ?? 100) - planetDamage));
  if (room.round === totalRounds || room.planet === 0 || room.players.every(player => player.health === 0)) {
    room.phase = 'finished';
    room.events = [];
    return true;
  }
  room.round++;
  for (const player of room.players) player.ready = false;
  room.events = drawEvent(room);
  room.weather = drawWeather(room);
  for (const event of room.events) {
    if (event.id === 'investor') {
      const lucky = room.players.find(player => player.seat === event.seat);
      if (lucky) lucky.balance = round2(lucky.balance + 4);
    }
  }
  room.eventLog = [...(room.eventLog || []), ...room.events].slice(-12);
  return true;
}

export function winners(room) {
  if (room.phase !== 'finished' || room.planet === 0) return [];
  const [leader] = rankPlayers(room.players);
  return room.players.filter(item => item.health > 0 && item.parameters === leader.parameters && item.health === leader.health);
}
