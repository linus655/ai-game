import React, { useEffect, useRef, useState } from 'react';
import { botStyles } from '../../../shared/bots.js';
import {
  assets, availableCapacity, buildCost, continents, events, forecast, placementImpact, planetLoss, rankPlayers, totalRounds, weatherKinds,
  winners as findWinners,
} from '../../../shared/game.js';
import { mapHeight, mapWidth, tileDetails } from '../../../shared/terrain.js';
import useNow from '../hooks/useNow.js';
import { money, number, parameters, seconds, short } from '../lib/format.js';
import { play } from '../lib/sound.js';
import BuildingInfo from './BuildingInfo.jsx';
import BuildTray from './BuildTray.jsx';
import Chat from './Chat.jsx';
import Guide from './Guide.jsx';
import HealthBar from './HealthBar.jsx';
import Icon from './Icon.jsx';
import TerrainDetails from './TerrainDetails.jsx';
import WorldMap, { ContinentMap, deadTree, healthyTree } from './WorldMap.jsx';

export default function Match({ room, me, spectator, connected, error, send }) {
  const home = me ?? room.players[0];
  const [view, setView] = useState(home.seat);
  const [tile, setTile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [panel, setPanel] = useState('points');
  const [category, setCategory] = useState('Data centers');
  const [placement, setPlacement] = useState(null);
  const [placementError, setPlacementError] = useState('');
  const wheel = useRef(0);
  const now = useNow(!!room.deadline);
  const player = room.players.find(item => item.seat === view) ?? home;
  const terrain = tileDetails(tile);
  const candidate = tileDetails(preview);
  const playing = room.phase === 'playing';
  const output = forecast(room, player);
  const capacity = availableCapacity(player, room.round, room);
  const ownCapacity = me ? availableCapacity(me, room.round, room) : capacity;
  const centerCapacity = ownCapacity.power >= 2 && ownCapacity.water >= 1;
  const ranking = rankPlayers(room.players);
  const winners = findWinners(room);
  const host = me && me.id === room.host;
  const canAct = !!me && playing && connected && !me.ready && me.health > 0;
  const readyPlayers = room.players.filter(item => item.online && item.health > 0);
  const waitingFor = readyPlayers.filter(item => !item.ready);
  const readyCount = readyPlayers.length - waitingFor.length;
  const remaining = room.deadline ? room.deadline - now : null;
  const roundStatus = !connected ? 'Reconnecting to the match…'
    : spectator ? 'Spectating' + (waitingFor.length ? ' · waiting for ' + waitingFor.map(item => item.name).join(', ') : '')
      : me.ready && waitingFor.length ? 'Waiting for ' + waitingFor.map(item => item.name).join(', ') : '';
  const owned = !!me && view === me.seat;
  const weather = room.weather?.[player.seat];
  const lastTick = useRef(null);
  useEffect(() => {
    if (remaining == null || remaining > 10_000 || !canAct) return;
    const second = Math.ceil(remaining / 1000);
    if (second !== lastTick.current && second > 0) { lastTick.current = second; play('tick'); }
  }, [remaining, canAct]);
  function plan(type, fields) {
    send(type, { ...fields, round: room.round });
    if (type === 'ready') play('ready');
    if (type === 'demolish') play('demolish');
  }

  function goTo(seat) {
    setView(seat);
    setPlacement(null);
    setPlacementError('');
    setTile(null);
    setPreview(null);
  }
  function startPlacement(asset) {
    if (asset && !owned && me) goTo(me.seat);
    setPlacement(asset);
    setPlacementError('');
  }
  function place(asset, targetTile) {
    if (!canAct || !owned || (asset === 'dc' && !centerCapacity)) return;
    const target = tileDetails(targetTile);
    setPanel('points');
    if (!target || target.seat !== me.seat) {
      setPlacementError('Choose land on your own continent.');
      return;
    }
    setTile(targetTile);
    if (me.placements.some(site => site.tile === targetTile)) {
      setPlacementError('This tile is already occupied.');
      return;
    }
    plan('build', { asset, tile: targetTile });
    setPlacement(null);
    setPreview(null);
    setPlacementError('');
  }
  function inspectTile(targetTile) {
    const details = tileDetails(targetTile);
    setTile(details?.seat === player.seat ? targetTile : null);
    setPanel('points');
  }
  function scrollMap(event) {
    if (Math.abs(event.deltaY) < 8 || Date.now() - wheel.current < 450) return;
    if (event.deltaY > 0 && view !== null) goTo(null);
    else if (event.deltaY < 0 && view === null) goTo(home.seat);
    else return;
    wheel.current = Date.now();
  }
  const result = room.planet === 0 ? 'The planet collapsed. Everyone lost.'
    : winners.length ? 'Winner: ' + winners.map(item => item.name).join(', ') : 'All continents have collapsed.';

  return <main className={'match' + (spectator ? ' spectating' : '')}>
    <section className="match-hud" aria-label="Continent and resources">
      <div className="match-location">
        <h1>{view === null ? 'World map' : continents[player.seat]}</h1>
        <div className="bars">
          {view !== null && <HealthBar label="Land" value={player.health} warn={35}
            icon={<img className="health-icon" src={player.health > 50 ? healthyTree : deadTree} alt="" />} />}
          <HealthBar label="Planet" value={room.planet ?? 100} warn={50} icon={<Icon name="globe" />} />
        </div>
      </div>
      <div className="match-resources">
        <div title="Model parameters"><small>Model</small><strong>{parameters(player.parameters)}</strong></div>
        <div title={spectator ? 'Cash' : 'Your cash'}><small>Cash</small><strong>${short((owned || !me ? player : me).balance)}B</strong></div>
        <div title="Spare power (expected output minus demand)"><small>Power</small><strong>{short(Math.max(0, capacity.power))}</strong></div>
        <div title="Spare water (expected output minus demand)"><small>Water</small><strong>{short(Math.max(0, capacity.water))}</strong></div>
        <div title={playing ? 'Round' : 'Finished'} className={remaining != null && remaining < 15_000 ? 'urgent' : ''}>
          <small>{!playing ? 'Finished' : remaining != null ? seconds(remaining) : 'Round'}</small><strong>{room.round}/{totalRounds}</strong></div>
      </div>
    </section>
    <section className="match-map" aria-label="Map controls" onWheel={scrollMap}>
      <div className="map-toolbar">
        <div className="map-navigation">
          <button className="secondary" disabled={view === null} onClick={() => goTo(null)}>− World</button>
          <button className="secondary" disabled={view === home.seat} onClick={() => goTo(home.seat)}>{me ? 'My continent' : 'Back'}</button>
          {playing && me && me.health > 0 && <button className="primary ready-button" disabled={!canAct} onClick={() => {
            setPlacement(null);
            setPreview(null);
            plan('ready');
          }}>{me.ready ? 'Locked in' : 'End round'} <span>{readyCount}/{readyPlayers.length}</span></button>}
          {!playing && host && <button className="primary ready-button" onClick={() => send('rematch')}>Play again</button>}
        </div>
        {playing && roundStatus && <p className="round-status" role="status">{roundStatus}</p>}
        {playing && room.events?.map(event => <p key={event.id} className="event-banner" role="status">
          <Icon name="bolt" /><b>{events[event.id].name}{event.seat != null && ' · ' + continents[event.seat]}</b> {events[event.id].description}</p>)}
      </div>
      {view === null ? <div className="continent-viewport">
        <div className="continent-stage world-stage" style={{ '--ratio': mapWidth / mapHeight }}>
          <WorldMap room={room} active={home.seat} formatParameters={parameters}
            onSelect={seat => { if (room.players.some(item => item.seat === seat)) goTo(seat); }} />
        </div>
      </div> : <ContinentMap player={player} active={tile} preview={preview} placement={placement}
        onSelect={id => placement && owned ? place(placement, id) : inspectTile(id)} onPreview={setPreview}
        latest={room.lastBuild} planningRound={playing ? room.round : null} renderIcon={id => <Icon key={id} name={assets[id].icon} />} />}
      {placement && owned && <p className="placement-hint" role="status">{candidate?.seat === me.seat
        ? `${candidate.name} · −${number(placementImpact(placement, candidate))}% land health per round`
        : `Drop ${assets[placement].name} on any free land tile.`}</p>}
    </section>
    <aside className="match-panel" aria-label="Match controls">
      <div className="tabs match-tabs">
        {[['points', 'Resources'], ['ranking', 'Ranking'], ['chat', 'Chat'], ['guide', 'Guide']].map(([key, label]) => <button key={key} className={panel === key ? 'current' : ''} aria-pressed={panel === key}
          onClick={() => setPanel(key)}>{label}</button>)}
      </div>
      <div className="match-panel-content">
        {!playing && <p className="match-result" role="status">
          <img src={winners.length && (!me || winners.some(item => item.id === me.id)) ? healthyTree : deadTree} alt="" />
          <span>{result}{!host && me && <small> Waiting for the host to start a rematch.</small>}</span></p>}
        {playing && me && me.health === 0 && <p className="match-result" role="status"><img src={deadTree} alt="" /><span>Your continent has collapsed.</span></p>}
        {(placementError || error) && <p className="error" role="alert">{placementError || error}</p>}
        {panel === 'points' && placement && <BuildingInfo id={placement} cost={buildCost(placement, room.events, me.seat)} />}
        {panel === 'points' && !placement && (view === null ? <p>Select an occupied continent to inspect it. Planet damage this round: −{number(planetLoss(room))}%.</p> :
          <>
            {playing && player.health > 0 && <p className="round-forecast"><strong>Next round</strong>
              <span>{output.healthLoss >= player.health ? 'Continent collapse projected!'
                : `${output.net >= 0 ? '+' : ''}${money(output.net)} net · +${parameters(output.compute * 100)} params · ${output.healthLoss > 0 ? '−' + number(output.healthLoss) : '+' + number(-output.healthLoss)}% land`}</span>
              {weather && <span className="weather">Sun: {weatherKinds.sun[weather.sun].label} · Wind: {weatherKinds.wind[weather.wind].label}</span>}
            </p>}
            <TerrainDetails terrain={terrain} player={player} canAct={canAct && owned} send={plan} inspectTile={inspectTile} centerCapacity={centerCapacity} round={playing ? room.round : null} />
          </>)}
        {panel === 'ranking' && <ol className="model-ranking">
          {ranking.map(item => <li key={item.id}>
            <button className="quiet" onClick={() => goTo(item.seat)}>{item.bot && '⚙ '}{item.name}<small>{item.health > 0 ? number(item.health) + '% land' : 'Collapsed'}{item.bot && botStyles[item.style] ? ' · ' + botStyles[item.style].label : ''}{!item.online && !item.bot ? ' · offline' : ''}</small></button>
            <strong>{parameters(item.parameters)}</strong>
            {host && playing && !item.online && !item.bot && <button className="quiet replace" onClick={() => send('kick', { id: item.id })}>Bot</button>}
          </li>)}
        </ol>}
        {panel === 'chat' && <Chat room={room} connected={connected} send={send} />}
        {panel === 'guide' && <Guide />}
      </div>
    </aside>
    {!spectator && playing && <BuildTray canAct={canAct} balance={me.balance} centerCapacity={centerCapacity} selected={placement} onSelect={startPlacement} onDrop={place} onPreview={setPreview}
      category={category} onCategory={name => { setCategory(name); startPlacement(null); }} room={room} seat={me.seat} />}
  </main>;
}
