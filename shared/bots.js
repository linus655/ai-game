// Computer opponents: personalities and the planning logic that runs at the start of each round.
import {
  assets, availableCapacity, build, buildCost, isOnline, toggleFacility, totalRounds, upgradeCost,
} from './game.js';
import { tileDetails } from './terrain.js';

const tilesBySeat = new Map();
function landTiles(seat) {
  if (!tilesBySeat.has(seat)) {
    const list = [];
    for (let tile = 0; tile < 13140; tile++) {
      const site = tileDetails(tile);
      if (site?.seat === seat) list.push(site);
    }
    list.sort((a, b) => a.sensitivity - b.sensitivity || a.tile - b.tile);
    tilesBySeat.set(seat, list);
  }
  return tilesBySeat.get(seat);
}
// Bot personalities: a style decides what they build, skill decides how many mistakes they make.
export const botStyles = {
  tycoon: { label: 'Tycoon', description: 'Builds dirty for fast growth and often burns out.', dirtyUntil: 20, cleanBias: 0.1, reserve: 0 },
  eco: { label: 'Eco', description: 'Invests in clean energy and plays it safe.', dirtyUntil: 101, cleanBias: 0.95, reserve: 1 },
  balanced: { label: 'Balanced', description: 'Starts dirty, then switches to clean energy in time.', dirtyUntil: 55, cleanBias: 0.5, reserve: 0.5 },
  gambler: { label: 'Gambler', description: 'Makes erratic, partly random decisions.', dirtyUntil: 40, cleanBias: 0.5, reserve: 0, random: 0.45 },
};
export function randomBotProfile(rng = Math.random) {
  const styles = Object.keys(botStyles);
  return { style: styles[Math.floor(rng() * styles.length)], skill: Math.round((0.35 + rng() * 0.6) * 100) / 100 };
}
function pickTile(player, skill, rng) {
  const tiles = landTiles(player.seat);
  const used = new Set(player.placements.map(item => item.tile));
  // Clumsy bots often pick random, more fragile tiles; skilled bots use low-sensitivity land.
  if (rng() >= skill) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const site = tiles[Math.floor(rng() * tiles.length)];
      if (!used.has(site.tile)) return site.tile;
    }
  }
  return tiles.find(site => !used.has(site.tile))?.tile;
}

export function botTurn(room, player) {
  if (player.health === 0 || room.phase !== 'playing') return;
  const rng = room.rng ?? Math.random;
  const profile = botStyles[player.style] ?? botStyles.balanced;
  const skill = player.skill ?? 0.7;
  const roundsLeft = totalRounds - room.round + 1;
  const tryBuild = (type, tile = pickTile(player, skill, rng), index) => {
    try { build(room, player, type, tile, index); return true; } catch { return false; }
  };
  const afford = type => player.balance >= buildCost(type, room.events, player.seat);
  const steps = 2 + Math.round(skill * 6);
  for (let step = 0; step < steps; step++) {
    // Mistakes: low-skill bots sometimes stop planning early.
    if (rng() > 0.55 + skill * 0.45) break;
    const cap = availableCapacity(player, room.round, room);
    const health = player.health;
    const chaotic = profile.random && rng() < profile.random;
    // Pause the dirtiest plant when the continent is in danger (only attentive bots notice).
    if (health < 30 && rng() < skill) {
      const coal = player.placements.find(site => site.asset === 'coal' && !site.paused && isOnline(site, room.round));
      if (coal && cap.power >= assets.coal.power) { toggleFacility(player, coal.tile); continue; }
    }
    if (cap.power >= 2 && cap.water >= 1 && roundsLeft >= 2 && !(chaotic && rng() < 0.5)) {
      if (player.balance >= assets.dc.cost + profile.reserve && tryBuild('dc')) continue;
      const smallest = player.placements.filter(site => site.asset === 'dc' && isOnline(site, room.round) && player.centers[site.center] < 5)
        .sort((a, b) => player.centers[a.center] - player.centers[b.center])[0];
      if (smallest && player.balance >= upgradeCost(player.centers[smallest.center] + 1) + profile.reserve
        && tryBuild('upgrade', smallest.tile, smallest.center)) continue;
      break;
    }
    const dirty = health > profile.dirtyUntil && (roundsLeft < 3 || rng() > profile.cleanBias || (room.planet ?? 100) > 80 && profile.cleanBias < 0.5);
    if (cap.power < 2 || chaotic) {
      const order = chaotic ? ['coal', 'gas', 'solar', 'wind', 'nuclear'].sort(() => rng() - 0.5)
        : dirty ? ['coal', 'gas'] : roundsLeft >= 3 ? ['wind', 'solar', 'gas'] : ['gas', 'coal'];
      if (order.some(type => afford(type) && tryBuild(type))) continue;
      if (!chaotic) break;
    }
    if (cap.water < 1) {
      const order = dirty || roundsLeft < 3 ? ['ground', 'reuse'] : ['reuse', 'ground'];
      if (order.some(type => afford(type) && tryBuild(type))) continue;
      break;
    }
    if (!chaotic) break;
  }
  player.ready = true;
}
