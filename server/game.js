import { tileDetails } from './terrain.js';

export const continents = ['North America', 'Europe', 'Asia', 'South America', 'Africa', 'Oceania'];
export const assets = {
  dc: { name: 'Data Center', cost: 1, icon: 'server', description: 'Produces AI compute and earns income.' },
  solar: { name: 'Solar Farm', cost: 1, power: 2, impact: 0.3, icon: 'solar', description: '+2 power · low environmental impact' },
  wind: { name: 'Wind Farm', cost: 2, power: 4, impact: 0.4, icon: 'wind', description: '+4 power · low environmental impact' },
  coal: { name: 'Coal Power Plant', cost: 1, power: 5, impact: 7, icon: 'coal', description: '+5 power · very high environmental impact' },
  gas: { name: 'Gas Power Plant', cost: 2, power: 7, impact: 5, icon: 'gas', description: '+7 power · high environmental impact' },
  nuclear: { name: 'Nuclear Power Plant', cost: 4, power: 12, impact: 3, icon: 'nuclear', description: '+12 power · requires extra water' },
  ground: { name: 'Groundwater Pump', cost: 1, water: 4, impact: 2.5, icon: 'water', description: '+4 water · depletes reserves' },
  reuse: { name: 'Water Recycling Plant', cost: 2, water: 6, impact: 0.3, icon: 'reuse', description: '+6 water · low environmental impact' },
};
export const totalRounds = 10;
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
const roundNumber = value => Math.round(value * 100) / 100;

export function createPlayer(id, name, seat) {
  return { id, name, seat, balance: 4, centers: [], placements: [], parameters: 0, health: 100, online: true, ready: false };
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
  const base = asset === 'dc' ? level * .5 : assets[asset].impact;
  return roundNumber(base * terrain.sensitivity);
}

export function build(room, player, type, tile, index) {
  if (player.health === 0) throw Error('Your continent has collapsed.');
  const terrain = tileDetails(tile);
  if (!terrain || terrain.seat !== player.seat) throw Error('Choose land on your own continent.');
  let cost, level;
  if (type === 'upgrade') {
    const center = player.placements.find(site => site.tile === tile && site.center === index);
    if (!Number.isInteger(index) || !center || center.builtInRound === room.round || player.centers[index] >= 5) throw Error('This upgrade is unavailable.');
    level = player.centers[index] + 1;
    cost = level;
  } else {
    if (!Object.hasOwn(assets, type)) throw Error('Unknown building.');
    if (player.placements.some(site => site.tile === tile)) throw Error('This tile is already occupied.');
    cost = assets[type].cost;
  }
  if (player.balance < cost) throw Error('Insufficient funds.');
  if (type === 'dc' || type === 'upgrade') {
    const capacity = availableCapacity(player, room.round);
    if (capacity.power < 2 || capacity.water < 1) throw Error('You need 2 spare power and 1 spare water from facilities already online.');
  }
  player.balance -= cost;
  if (type === 'upgrade') player.centers[index]++;
  else {
    const site = { tile, asset: type, builtInRound: room.round };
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

export function startMatch(room) {
  if (room.players.length < 2) throw Error('At least two connected players are required.');
  if (room.players.some(player => player.seat === null)) throw Error('Every player must choose a continent.');
  for (const player of room.players) {
    player.centers = [1];
    player.placements = starterSites[player.seat].map((tile, index) => ({
      tile,
      asset: starterAssets[index],
      builtInRound: 0,
      ...(index === 0 ? { center: 0 } : {}),
    }));
  }
  room.phase = 'playing';
  room.round = 1;
}

export function toggleFacility(player, tile) {
  const site = player.placements.find(item => item.tile === tile);
  if (!site || player.health === 0) throw Error('This facility is unavailable.');
  site.paused = !site.paused;
}

export function availableCapacity(player, round) {
  const { power, water, powerDemand, waterDemand } = production(player, round);
  const queuedLevels = player.placements.reduce((sum, site) =>
    sum + (site.asset === 'dc' && site.builtInRound === round ? player.centers[site.center] : 0), 0);
  return { power: power - powerDemand - queuedLevels * 2, water: water - waterDemand - queuedLevels };
}

export function production(state, round) {
  let power = 0, water = 0, impact = 0, nuclearWater = 0;
  const centers = [];
  for (const site of state.placements) {
    if (site.paused || site.builtInRound >= round) continue;
    const terrain = tileDetails(site.tile);
    if (site.asset === 'dc') {
      centers.push({ level: state.centers[site.center], terrain });
    } else {
      const asset = assets[site.asset];
      power += asset.power || 0;
      water += asset.water || 0;
      if (site.asset === 'nuclear') nuclearWater += 2;
      impact += placementImpact(site.asset, terrain);
    }
  }
  // Serve smaller centers first when the grid cannot supply all centers.
  let powerLeft = power, waterLeft = water - nuclearWater;
  let online = 0, compute = 0;
  for (const { level, terrain } of centers.sort((a, b) => a.level - b.level)) {
    if (powerLeft < level * 2 || waterLeft < level) break;
    powerLeft -= level * 2;
    waterLeft -= level;
    online++;
    compute += level * (level + 1) / 2;
    impact += placementImpact('dc', terrain, level);
  }
  const levels = centers.reduce((sum, { level }) => sum + level, 0);
  return { power, water, powerDemand: levels * 2, waterDemand: levels + nuclearWater, compute, online, income: 2 + online * .5, healthLoss: roundNumber(impact) };
}

export function settleRound(room) {
  if (room.phase !== 'playing') return false;
  const active = room.players.filter(player => player.online && player.health > 0);
  if (!active.length || active.some(player => !player.ready)) return false;
  for (const player of room.players) {
    if (player.health === 0) continue;
    const output = production(player, room.round);
    player.health = roundNumber(Math.max(0, player.health - output.healthLoss));
    if (player.health === 0) continue;
    player.balance += output.income;
    player.parameters += output.compute * 100;
  }
  if (room.round === totalRounds || room.players.every(player => player.health === 0)) {
    room.phase = 'finished';
  } else {
    room.round++;
    for (const player of room.players) player.ready = false;
  }
  return true;
}
