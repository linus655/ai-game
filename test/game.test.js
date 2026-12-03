import test from 'node:test';
import assert from 'node:assert/strict';
import { assets, availableCapacity, build, createPlayer, production, rankPlayers, selectContinent, settleRound, startMatch, toggleFacility, totalRounds } from '../server/game.js';
import { tileAt, tileDetails } from '../server/terrain.js';

const coordinate = (lon, lat) => tileAt((lon + 180) * 4, (84 - lat) * 4);
const northAmerica = [-100, -96, -92, -88].map(lon => coordinate(lon, 42));
const europe = coordinate(13, 51);
const ocean = coordinate(-35, 38);

function setup(...seats) {
  const players = seats.map(seat => createPlayer(String(seat), 'Player ' + seat, seat));
  const room = { players };
  startMatch(room);
  return room;
}

function confirmRound(room) {
  for (const player of room.players) {
    if (player.online && player.health > 0) player.ready = true;
  }
  return settleRound(room);
}

test('Every continent starts with a working data center, coal plant and groundwater pump', () => {
  const room = setup(0, 1, 2, 3, 4, 5);
  for (const player of room.players) {
    assert.equal(player.balance, 4);
    assert.deepEqual(player.placements.map(site => site.asset), ['dc', 'coal', 'ground']);
    assert.ok(player.placements.every(site => tileDetails(site.tile).seat === player.seat));
    assert.deepEqual(availableCapacity(player, room.round), { power: 3, water: 3 });
    assert.equal(production(player, room.round).compute, 1);
  }
  assert.equal(room.lastBuild, undefined);
});

test('Data center orders reserve existing power and water; new facilities activate next round', () => {
  const room = setup(0, 1);
  const [player] = room.players;
  const [dc, solar, second, water] = northAmerica;
  build(room, player, 'dc', dc);
  assert.deepEqual(availableCapacity(player, room.round), { power: 1, water: 2 });
  build(room, player, 'solar', solar);
  assert.equal(production(player, room.round).power, 5);
  assert.equal(production(player, room.round).compute, 1);
  assert.throws(() => build(room, player, 'dc', second), /spare power/);
  assert.equal(player.balance, 2);

  confirmRound(room);
  assert.equal(player.parameters, 100);
  assert.equal(production(player, room.round).power, 7);
  assert.equal(production(player, room.round).compute, 2);
  assert.deepEqual(availableCapacity(player, room.round), { power: 3, water: 2 });
  toggleFacility(player, player.placements.find(site => site.asset === 'ground').tile);
  build(room, player, 'reuse', water);
  assert.throws(() => build(room, player, 'dc', second), /spare water/);
  confirmRound(room);
  build(room, player, 'dc', second);
  assert.deepEqual(room.lastBuild, { sequence: 4, seat: 0, tile: second, asset: 'dc', level: undefined, cost: 1, round: 3 });
});

test('Pollution and collapse only affect the continent that produces it', () => {
  const room = setup(0, 1);
  const [polluter, rival] = room.players;
  for (const site of rival.placements) toggleFacility(rival, site.tile);
  const damage = production(polluter, room.round).healthLoss;
  confirmRound(room);
  assert.equal(polluter.health, 100 - damage);
  assert.equal(rival.health, 100);

  polluter.health = damage / 2;
  const balance = polluter.balance;
  confirmRound(room);
  assert.equal(polluter.health, 0);
  assert.equal(polluter.balance, balance);
  assert.equal(rival.health, 100);
  assert.equal(rival.balance, 8);
  assert.throws(() => build(room, polluter, 'solar', northAmerica[0]), /continent has collapsed/);
  assert.equal(room.phase, 'playing');
  assert.equal(room.round, 3);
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

test('The match ends early once every continent has collapsed', () => {
  const room = setup(0, 1);
  for (const [index, player] of room.players.entries()) {
    build(room, player, 'coal', index === 0 ? northAmerica[0] : europe);
    player.health = 1;
  }
  assert.equal(confirmRound(room), true);
  assert.equal(room.phase, 'finished');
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
  assert.deepEqual(players.map(player => player.seat), [4, 0]);
});

test('Construction allows any own land tile and rejects ocean, occupied tiles and other continents', () => {
  const room = setup(0, 1);
  const [player] = room.players;
  const [first, second] = northAmerica;
  assert.throws(() => build(room, player, 'dc', ocean), /Choose land/);
  assert.throws(() => build(room, player, 'dc', europe), /Choose land/);
  build(room, player, 'dc', first);
  assert.throws(() => build(room, player, 'solar', first), /already occupied/);
  assert.throws(() => build(room, player, 'upgrade', second, 1), /unavailable/);
  assert.throws(() => build(room, player, 'upgrade', first, 1), /unavailable/);
  confirmRound(room);
  assert.throws(() => build(room, player, 'upgrade', first, 1), /spare power/);
  build(room, player, 'wind', second);
  confirmRound(room);
  build(room, player, 'upgrade', first, 1);
  assert.equal(player.centers[1], 2);
  assert.equal(player.placements.length, 5);
});

test('The same solar farm damages sensitive coast more than developed land', () => {
  const sites = new Map();
  for (let tile = 0; tile < 13140; tile++) {
    const site = tileDetails(tile);
    if (site?.seat === 1 && ![2437, 2804, 3880].includes(site.tile) && !sites.has(site.kind)) sites.set(site.kind, site.tile);
  }
  const clean = setup(1, 0);
  const sensitive = setup(1, 0);
  const [first] = clean.players;
  const [second] = sensitive.players;
  build(clean, first, 'solar', sites.get('developed'));
  build(sensitive, second, 'solar', sites.get('wetland'));
  confirmRound(clean);
  confirmRound(sensitive);
  assert.equal(first.health, second.health);
  confirmRound(clean);
  confirmRound(sensitive);
  assert.equal(production(first, clean.round).power, production(second, sensitive.round).power);
  assert.ok(first.health > second.health);
});

test('Planning does not change health or train models until all active players confirm', () => {
  const room = setup(0, 1);
  const [first, second] = room.players;
  assert.equal(first.balance, 4);
  build(room, first, 'coal', northAmerica[0]);
  assert.equal(first.health, 100);
  assert.equal(first.parameters, 0);
  first.ready = true;
  assert.equal(settleRound(room), false);
  assert.equal(first.health, 100);
  second.ready = true;
  assert.equal(settleRound(room), true);
  assert.ok(first.health < 100);
  assert.equal(room.round, 2);
  assert.equal(first.ready, false);

  const health = first.health;
  for (const site of first.placements) toggleFacility(first, site.tile);
  assert.equal(confirmRound(room), true);
  assert.equal(first.health, health);
  assert.equal(production(first, room.round).power, 0);
});

test('Ten confirmed rounds complete the match', () => {
  const room = setup(0, 1);
  for (let round = 1; round <= totalRounds; round++) {
    assert.equal(room.round, round);
    assert.equal(confirmRound(room), true);
  }
  assert.equal(room.phase, 'finished');
  assert.equal(room.players[0].balance, 29);
  assert.equal(settleRound(room), false);
});

test('Every building deducts its price immediately and pays no income during planning', () => {
  for (const [asset, { cost }] of Object.entries(assets)) {
    const room = setup(0, 1);
    const [buyer, rival] = room.players;
    build(room, buyer, asset, northAmerica[0]);
    assert.equal(buyer.balance, 4 - cost, asset);
    assert.equal(rival.balance, 4, asset);
    assert.equal(room.lastBuild.cost, cost, asset);
    assert.equal(settleRound(room), false);
    assert.equal(buyer.balance, 4 - cost, asset);
  }
});

test('A confirmed round can settle when the last waiting player disconnects', () => {
  const room = setup(0, 1);
  const [first, second] = room.players;
  first.ready = true;
  assert.equal(settleRound(room), false);
  second.online = false;
  assert.equal(settleRound(room), true);
  assert.equal(room.round, 2);
  assert.equal(first.balance, 6.5);
  assert.equal(settleRound(room), false);
  assert.equal(first.balance, 6.5);
});
