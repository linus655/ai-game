import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assets, availableCapacity, build, buildCost, createPlayer, demolish, forecast, production, rankPlayers,
  resetToLobby, selectContinent, settleRound, startMatch, startingBalance, toggleFacility, totalRounds, upgradeCost, winners,
} from '../shared/game.js';
import { botStyles, botTurn, randomBotProfile } from '../shared/bots.js';
import { tileAt, tileDetails } from '../shared/terrain.js';

const coordinate = (lon, lat) => tileAt((lon + 180) * 4, (84 - lat) * 4);
const northAmerica = [-100, -96, -92, -88].map(lon => coordinate(lon, 42));
const europe = coordinate(13, 51);
const ocean = coordinate(-35, 38);
const noLuck = () => 0.99; // no random events, sunny and windy weather

function setup(...seats) {
  const players = seats.map(seat => createPlayer(String(seat), 'Player ' + seat, seat));
  const room = { players, rng: noLuck };
  startMatch(room);
  return room;
}

function confirmRound(room) {
  for (const player of room.players) {
    if (player.online && player.health > 0) player.ready = true;
  }
  return settleRound(room);
}

test('Every continent starts with a data center, coal plant and groundwater pump', () => {
  const room = setup(0, 1, 2, 3, 4, 5);
  for (const player of room.players) {
    assert.equal(player.balance, startingBalance);
    assert.deepEqual(player.placements.map(site => site.asset), ['dc', 'coal', 'ground']);
    assert.ok(player.placements.every(site => tileDetails(site.tile).seat === player.seat));
    assert.deepEqual(availableCapacity(player, room.round, room), { power: 4, water: 3 });
    assert.equal(production(player, room.round, room).compute, 1);
  }
  assert.equal(room.planet, 100);
  assert.equal(room.lastBuild, null);
});

test('Dirty plants deliver full power at once; clean plants ramp up over three rounds', () => {
  const room = setup(0, 1);
  const [player] = room.players;
  const neutral = {};
  const before = production(player, room.round, neutral).power;
  build(room, player, 'coal', northAmerica[0]);
  build(room, player, 'wind', northAmerica[1]);
  const power = round => Math.round((production(player, round, neutral).power - before - assets.coal.power) * 100) / 100;
  assert.equal(power(room.round), Math.round(assets.wind.power * 35) / 100);
  assert.equal(power(room.round + 1), Math.round(assets.wind.power * 65) / 100);
  assert.equal(power(room.round + 2), assets.wind.power);
  assert.ok(assets.wind.power > assets.coal.power, 'clean plants outproduce dirty ones in the long run');
  assert.ok(assets.wind.cost > assets.coal.cost && assets.solar.cost > assets.gas.cost, 'clean plants cost more');
});

test('Calm weather stops wind farms and clouds halve solar output', () => {
  const room = setup(0, 1);
  const [player] = room.players;
  build(room, player, 'wind', northAmerica[0]);
  build(room, player, 'solar', northAmerica[1]);
  const round = room.round + 2;
  const clean = weather => production(player, round, { weather: { 0: weather } }).power - assets.coal.power;
  assert.equal(clean({ sun: 'sunny', wind: 'breeze' }), assets.wind.power + assets.solar.power);
  assert.equal(clean({ sun: 'cloudy', wind: 'calm' }), assets.wind.power * 0.25 + assets.solar.power * 0.5);
  // Orders are planned against expected output, independent of the weather.
  assert.deepEqual(availableCapacity(player, round, { weather: { 0: { sun: 'cloudy', wind: 'calm' } } }), availableCapacity(player, round, {}));
});

test('Data centers need spare capacity, take a round to come online and can be upgraded', () => {
  const room = setup(0, 1);
  const [player] = room.players;
  const [dc, second] = northAmerica;
  build(room, player, 'dc', dc);
  assert.deepEqual(availableCapacity(player, room.round, room), { power: 2, water: 2 });
  assert.equal(production(player, room.round, room).compute, 1);
  assert.throws(() => build(room, player, 'upgrade', dc, 1), /unavailable/);
  confirmRound(room);
  assert.equal(production(player, room.round, room).compute, 2);
  build(room, player, 'upgrade', dc, 1);
  assert.equal(player.centers[1], 2);
  assert.equal(production(player, room.round, room).compute, 4);
  assert.throws(() => build(room, player, 'dc', second), /spare power/);
  assert.equal(room.lastBuild.cost, upgradeCost(2));
});

test('Pollution hurts the own continent; the shared planet takes damage from everyone', () => {
  const room = setup(0, 1);
  const [polluter, rival] = room.players;
  for (const site of rival.placements) toggleFacility(rival, site.tile);
  build(room, polluter, 'coal', northAmerica[0]);
  const damage = forecast(room, polluter).healthLoss;
  confirmRound(room);
  assert.equal(polluter.health, 100 - damage);
  assert.equal(rival.health, 100, 'an idle clean continent is not damaged');
  assert.ok(room.planet < 100);
});

test('A dying planet adds climate damage to every continent and ends the match at zero', () => {
  const room = setup(0, 1);
  const [first] = room.players;
  for (const player of room.players) for (const site of player.placements) toggleFacility(player, site.tile);
  room.planet = 40;
  assert.equal(forecast(room, first).healthLoss, 1);
  room.planet = 0.01;
  build(room, first, 'coal', northAmerica[0]);
  confirmRound(room);
  assert.equal(room.phase, 'finished');
  assert.equal(room.planet, 0);
  assert.deepEqual(winners(room), [], 'nobody wins on a dead planet');
});

test('Continents slowly recover when they cause almost no damage', () => {
  const room = setup(0, 1);
  const [player] = room.players;
  for (const site of player.placements) toggleFacility(player, site.tile);
  player.health = 80;
  confirmRound(room);
  assert.equal(player.health, 81);
});

test('Collapse eliminates a player, who keeps their score but ranks last', () => {
  const room = setup(0, 1);
  const [polluter, rival] = room.players;
  polluter.health = 1;
  const balance = polluter.balance;
  confirmRound(room);
  assert.equal(polluter.health, 0);
  assert.equal(polluter.balance, balance);
  assert.throws(() => build(room, polluter, 'solar', northAmerica[0]), /continent has collapsed/);
  assert.equal(rankPlayers(room.players)[0], rival);
});

test('AI progress ranks surviving players ahead of funds and uses health to break ties', () => {
  const { players } = setup(0, 1, 2, 3);
  const [rich, fragile, healthy, eliminated] = players;
  Object.assign(rich, { parameters: 2, balance: 1000 });
  Object.assign(fragile, { parameters: 10, health: 60 });
  Object.assign(healthy, { parameters: 10, health: 70 });
  Object.assign(eliminated, { parameters: 99, health: 0 });
  assert.deepEqual(rankPlayers(players), [healthy, fragile, rich, eliminated]);
});

test('Lobby users must claim different continents before the match starts', () => {
  const players = [createPlayer('a', 'A', null), createPlayer('b', 'B', null)];
  const room = { phase: 'lobby', players };
  assert.throws(() => startMatch(room), /choose a continent/);
  selectContinent(room, players[0], 4);
  assert.throws(() => selectContinent(room, players[1], 4), /already taken/);
  selectContinent(room, players[1], 0);
  startMatch(room);
  assert.throws(() => selectContinent(room, players[1], 1), /selection is closed/);
});

test('Construction allows any own land tile and rejects ocean, occupied tiles and other continents', () => {
  const room = setup(0, 1);
  const [player] = room.players;
  const [first] = northAmerica;
  assert.throws(() => build(room, player, 'dc', ocean), /Choose land/);
  assert.throws(() => build(room, player, 'dc', europe), /Choose land/);
  build(room, player, 'dc', first);
  assert.throws(() => build(room, player, 'solar', first), /already occupied/);
  assert.throws(() => build(room, player, 'nope', northAmerica[1]), /Unknown building/);
});

test('Sensitive terrain takes more damage from the same facility', () => {
  const sites = new Map();
  for (let tile = 0; tile < 13140; tile++) {
    const site = tileDetails(tile);
    if (site?.seat === 1 && !sites.has(site.kind)) sites.set(site.kind, site.tile);
  }
  const room = setup(1, 0);
  const [player] = room.players;
  build(room, player, 'coal', sites.get('developed'));
  const developed = forecast(room, player).healthLoss;
  demolish(room, player, sites.get('developed'));
  build(room, player, 'coal', sites.get('wetland'));
  assert.ok(forecast(room, player).healthLoss > developed);
});

test('Demolishing refunds the full price in the same round and 40% later', () => {
  const room = setup(0, 1);
  const [player] = room.players;
  build(room, player, 'wind', northAmerica[0]);
  demolish(room, player, northAmerica[0]);
  assert.equal(player.balance, startingBalance);
  const coal = player.placements.find(site => site.asset === 'coal');
  demolish(room, player, coal.tile);
  assert.equal(player.balance, startingBalance + assets.coal.cost * 0.4);
  assert.ok(!player.placements.includes(coal));
  assert.throws(() => demolish(room, player, coal.tile), /no facility/);
});

test('Planning changes nothing until all active human players confirm', () => {
  const room = setup(0, 1);
  const [first, second] = room.players;
  build(room, first, 'coal', northAmerica[0]);
  first.ready = true;
  assert.equal(settleRound(room), false);
  assert.equal(first.health, 100);
  second.ready = true;
  assert.equal(settleRound(room), true);
  assert.ok(first.health < 100);
  assert.equal(room.round, 2);
  assert.equal(first.ready, false);
});

test('Rooms with only bots online do not advance on their own', () => {
  const room = setup(0, 1);
  room.players[0].bot = true;
  room.players[1].online = false;
  room.players[0].ready = true;
  assert.equal(settleRound(room), false);
});

test('A match with bots keeps running after the only human has collapsed', () => {
  const room = setup(0, 1);
  const [human, bot] = room.players;
  bot.bot = true;
  human.health = 0;
  bot.ready = true;
  assert.equal(settleRound(room), true);
  assert.equal(room.round, 2);
});

test('Income minus running costs is paid at settlement and building costs are paid at once', () => {
  const room = setup(0, 1);
  const [player] = room.players;
  build(room, player, 'gas', northAmerica[0]);
  assert.equal(player.balance, startingBalance - assets.gas.cost);
  const { net } = forecast(room, player);
  confirmRound(room);
  assert.equal(player.balance, startingBalance - assets.gas.cost + net);
});

test('Ten confirmed rounds complete the match', () => {
  const room = setup(0, 1);
  for (let round = 1; round <= totalRounds; round++) {
    assert.equal(room.round, round);
    assert.equal(confirmRound(room), true);
  }
  assert.equal(room.phase, 'finished');
  assert.equal(settleRound(room), false);
});

test('Events change prices and outputs', () => {
  const room = setup(0, 1);
  const [player] = room.players;
  room.events = [{ id: 'fuelShock', seat: null }];
  assert.equal(buildCost('coal', room.events, 0), assets.coal.cost * 1.5);
  room.events = [{ id: 'subsidy', seat: null }];
  assert.equal(buildCost('wind', room.events, 0), Math.round(assets.wind.cost * 70) / 100);
  room.events = [{ id: 'drought', seat: 0 }];
  assert.equal(production(player, room.round, room).water, assets.ground.water / 2);
  assert.equal(production(room.players[1], room.round, room).water, assets.ground.water);
  room.events = [{ id: 'heatwave', seat: null }];
  assert.equal(forecast(room, player).extra, 2);
});

test('Random events and weather are drawn for each new round', () => {
  const rolls = [0.1, 0.5, 0.5, 0.1, 0.1, 0.9, 0.9];
  const room = setup(0, 1);
  room.rng = () => rolls.shift() ?? 0.5;
  confirmRound(room);
  assert.equal(room.events.length, 1);
  assert.equal(room.events[0].round, 2);
  assert.ok(room.eventLog.length >= 1);
  assert.deepEqual(Object.keys(room.weather).sort(), ['0', '1']);
});

test('Bots plan their round, spend money and lock in', () => {
  const room = setup(0, 1);
  const [bot] = room.players;
  Object.assign(bot, { bot: true, style: 'balanced', skill: 1 });
  botTurn(room, bot);
  assert.equal(bot.ready, true);
  assert.ok(bot.balance < startingBalance);
  assert.ok(bot.placements.length > 3);
});

test('Bot profiles vary in style and skill', () => {
  const profiles = Array.from({ length: 40 }, () => randomBotProfile());
  assert.ok(new Set(profiles.map(profile => profile.style)).size >= 3);
  assert.ok(profiles.every(profile => profile.skill >= 0.35 && profile.skill <= 0.95));
  assert.ok(Object.keys(botStyles).length === 4);
});

test('A finished match can be replayed in the same lobby', () => {
  const room = setup(0, 1);
  room.players[1].online = false;
  for (let round = 1; round <= totalRounds; round++) confirmRound(room);
  assert.throws(() => resetToLobby({ phase: 'playing' }), /still running/);
  resetToLobby(room);
  assert.equal(room.phase, 'lobby');
  assert.equal(room.players.length, 1, 'offline players are removed');
  assert.equal(room.players[0].seat, 0, 'seats are kept');
  assert.equal(room.players[0].balance, startingBalance);
  assert.equal(room.players[0].parameters, 0);
});

test('A confirmed round can settle when the last waiting player disconnects', () => {
  const room = setup(0, 1);
  const [first, second] = room.players;
  first.ready = true;
  assert.equal(settleRound(room), false);
  second.online = false;
  assert.equal(settleRound(room), true);
  assert.equal(room.round, 2);
});
