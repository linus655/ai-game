import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { assets, availableCapacity, continents, placementImpact, production, rankPlayers, totalRounds } from '../server/game.js';
import WorldMap, { colors, ContinentMap, mapTileFromPointer } from './map.jsx';
import { mapHeight, mapWidth, tileDetails } from '../server/terrain.js';
import './style.css';

const paths = {
  server: 'M3 4h18v6H3z M3 14h18v6H3z M6 7h3m-3 10h3m6-10h3m-3 10h3',
  solar: 'M4 8h16l2 11H2z M8 8l-1 11m9-11 1 11M3 14h18M12 2v3M5 3l2 2m12-2-2 2',
  wind: 'M12 11v11m-4 0h8M12 9V2l3 5-3 2-7 4 2-5 5 1 7 4-5 1-2-5',
  coal: 'M3 21V10h5v5l5-3v3l7-3v9zM3 7h5M5 4h5m5 13h2',
  gas: 'M12 22c-5 0-8-4-7-8 0-2 2-5 4-6v4c4-3 4-7 4-10 5 5 7 9 7 13 0 4-3 7-8 7z',
  nuclear: 'M5 3h14c-2 7-2 11 2 18H3c4-7 4-11 2-18z M7 12h10',
  water: 'M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13zM8 16c0 2 2 3 4 3',
  reuse: 'M4 10a8 8 0 0 1 14-4l2 2m0-5v5h-5m5 6a8 8 0 0 1-14 4l-2-2m0 5v-5h5',
  globe: 'M2 12h20M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 2c-6 6-6 14 0 20 6-6 6-14 0-20',
  bolt: 'M13 2 4 14h7l-1 8 10-12h-8z',
  coin: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM9 15h5v-3H9V9h6m-3-3v3m0 6v3',
  users: 'M3 21v-3l3-3h6l3 3v3M6 4h6v7H6zM17 5h4v6h-4m0 4h2l3 3v3',
};
function Icon({ name }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true"><path d={paths[name]} /></svg>;
}
const number = value => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value);
const money = value => number(value) + 'M';
const parameters = millions => millions >= 1000 ? number(millions / 1000) + 'B' : number(millions) + 'M';

function useGame() {
  const socket = useRef(null);
  const [connected, setConnected] = useState(false);
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let disposed = false, retry;
    function connect() {
      const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/game');
      socket.current = ws;
      ws.onopen = () => {
        setConnected(true);
        const saved = sessionStorage.getItem('ai-company');
        if (saved) ws.send(JSON.stringify({ ...JSON.parse(saved), type: 'resume' }));
      };
      ws.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        if (message.type === 'session') sessionStorage.setItem('ai-company', JSON.stringify(message));
        if (message.type === 'state') setState(message);
        if (message.type === 'error') setError(message.message);
        if (message.type === 'expired') {
          sessionStorage.removeItem('ai-company');
          setState(null);
          setError('Your previous lobby has expired.');
        }
      };
      ws.onclose = () => {
        if (disposed) return;
        setConnected(false);
        retry = setTimeout(connect, 1000);
      };
    }
    connect();
    return () => { disposed = true; clearTimeout(retry); socket.current?.close(); };
  }, []);
  function send(type, fields = {}) {
    if (socket.current?.readyState !== WebSocket.OPEN) return;
    setError('');
    socket.current.send(JSON.stringify({ type, ...fields }));
    if (type === 'leave') {
      sessionStorage.removeItem('ai-company');
      setState(null);
    }
  }
  return { connected, state, error, send };
}

function Chat({ room, connected, send }) {
  const [message, setMessage] = useState('');
  const end = useRef(null);
  useEffect(() => {
    const log = end.current?.parentElement;
    if (log) log.scrollTop = log.scrollHeight;
  }, [room.chat.at(-1)?.id]);
  return <div className="chat">
    <div className="messages" role="log">
      {!room.chat.length && <p>No messages yet.</p>}
      {room.chat.map(item => <p key={item.id}><b style={{ color: colors[item.seat] }}>{item.name}</b> {item.message}</p>)}
      <div ref={end} />
    </div>
    <form onSubmit={event => {
      event.preventDefault();
      if (!message.trim()) return;
      send('chat', { message });
      setMessage('');
    }}>
      <input aria-label="Message" placeholder="Message …" maxLength={240} value={message} onChange={event => setMessage(event.target.value)} />
      <button className="secondary" disabled={!connected || !message.trim()}>Send</button>
    </form>
  </div>;
}

function Lobby({ room, me, connected, send, error }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  const online = room?.players.filter(player => player.online) ?? [];
  const ready = online.length >= 2 && online.every(player => player.seat !== null);
  const host = me?.id === room?.host;
  function choose(seat) {
    if (room && connected && !room.players.some(player => player.id !== me.id && player.seat === seat)) {
      send('select-continent', { seat });
    }
  }

  return <main className="lobby">
    <h1>Lobby</h1>
    <div className="layout">
      <section className="panel lobby-map" aria-label="Choose a continent">
        <WorldMap room={room} active={me?.seat} onSelect={choose} />
        {room && <div className="continent-choices">
          {continents.map((continent, seat) => {
            const occupant = room.players.find(player => player.seat === seat);
            return <button key={continent} className={me.seat === seat ? 'choice selected' : 'choice'}
              disabled={!connected || !!occupant && occupant.id !== me.id} aria-pressed={me.seat === seat} onClick={() => choose(seat)}>
              <i style={{ background: colors[seat] }} /><span>{continent}<small>{occupant ? occupant.id === me.id ? 'Your continent' : occupant.name : 'Available'}</small></span>
            </button>;
          })}
        </div>}
      </section>
      <aside className="panel sidebar">
        {!room ? <>
          <div className="side-heading"><Icon name="users" /><span>Multiplayer <small>2–6 players</small></span></div>
          <form className="entry" onSubmit={event => { event.preventDefault(); send('join', { name, code }); }}>
            <label>Player name<input value={name} onChange={event => setName(event.target.value)} maxLength={20} placeholder="Your name" required /></label>
            <button type="button" className="primary" disabled={!connected || !name.trim()} onClick={() => send('create', { name })}>Create lobby</button>
            <div className="divider">or join</div>
            <label>Lobby code<input value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="000000" /></label>
            <button className="secondary" disabled={!connected || !name.trim() || code.length !== 6}>Join with code</button>
          </form>
        </> : <>
          <div className="lobby-code"><div><small>Lobby code</small><strong>{room.code}</strong></div><button className="quiet" onClick={async () => {
            try { await navigator.clipboard.writeText(room.code); setCopied(true); } catch { setCopied(false); }
          }}>{copied ? 'Copied' : 'Copy'}</button></div>
          <div className="side-heading"><Icon name="users" /><span>{online.length} / 6 connected</span></div>
          <ul className="lobby-players">
            {room.players.map(player => <li key={player.id}>
              <span>{player.name}{player.id === me.id ? ' (you)' : ''}</span>
              <small>{!player.online ? 'Offline' : continents[player.seat] ?? 'Choosing a continent'}</small>
            </li>)}
          </ul>
          <Chat room={room} connected={connected} send={send} />
          <div className="side-action">
            <p>{online.length < 2 ? 'Share the code to invite another player.' : !ready ? 'Each player must choose a continent.' : host ? 'Everyone is ready.' : 'Waiting for the host to start.'}</p>
            {host && <button className="primary" disabled={!connected || !ready} onClick={() => send('start')}>Start match</button>}
          </div>
        </>}
        {error && <p className="error" role="alert">{error}</p>}
      </aside>
    </div>
  </main>;
}

const buildCategories = {
  'Data centers': ['dc'],
  'Power plants': ['solar', 'wind', 'coal', 'gas', 'nuclear'],
  'Water facilities': ['ground', 'reuse'],
};

function BuildTray({ canAct, balance, centerCapacity, selected, onSelect, onDrop, onPreview, category, onCategory }) {
  const drag = useRef(null);
  const suppressClick = useRef(false);
  const [ghost, setGhost] = useState(null);

  function start(event, asset) {
    if (event.button !== 0 || !event.isPrimary) return;
    suppressClick.current = false;
    drag.current = { id: event.pointerId, asset, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function targetTile(event) {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-land-map]');
    return target ? mapTileFromPointer(target, event.clientX, event.clientY) : null;
  }
  function move(event) {
    const current = drag.current;
    if (!current || event.pointerId !== current.id) return;
    if (!current.moved && Math.hypot(event.clientX - current.x, event.clientY - current.y) < 6) return;
    if (!current.moved) onSelect(current.asset);
    current.moved = true;
    onPreview(targetTile(event));
    setGhost({ asset: current.asset, x: event.clientX, y: event.clientY });
  }
  function finish(event, cancelled = false) {
    const current = drag.current;
    if (!current || event.pointerId !== current.id) return;
    drag.current = null;
    setGhost(null);
    onPreview(null);
    if (!current.moved) return;
    suppressClick.current = true;
    if (cancelled) return;
    const tile = targetTile(event);
    if (tile != null) onDrop(current.asset, tile);
  }

  return <footer className="build-tray">
    <label>Buildings<select value={category} onChange={event => onCategory(event.target.value)}>
      {Object.keys(buildCategories).map(name => <option key={name}>{name}</option>)}
    </select></label>
    <div className="build-items" aria-label="Building inventory">
      {buildCategories[category].map(id => {
        const asset = assets[id];
        return <button type="button" className={'build-item ' + (selected === id ? 'selected' : '')} key={id}
          disabled={!canAct || balance < asset.cost || (id === 'dc' && !centerCapacity)} title={asset.description} aria-pressed={selected === id}
          onPointerDown={event => start(event, id)} onPointerMove={move}
          onPointerUp={finish} onPointerCancel={event => finish(event, true)} onLostPointerCapture={event => finish(event, true)}
          onClick={event => {
            if (suppressClick.current && event.detail !== 0) { suppressClick.current = false; return; }
            onSelect(selected === id ? null : id);
          }}>
          <Icon name={asset.icon} /><span>{asset.name}</span><b>{money(asset.cost)}</b>
        </button>;
      })}
    </div>
    {category === 'Data centers' && canAct && !centerCapacity && <small className="build-requirement">Needs 2 spare power and 1 spare water online. New utilities activate next round.</small>}
    {ghost && <div className="build-ghost" style={{ left: ghost.x, top: ghost.y }} aria-hidden="true">
      <Icon name={assets[ghost.asset].icon} />{assets[ghost.asset].name}
    </div>}
  </footer>;
}

function TerrainDetails({ terrain, player, canAct, send, inspectTile, planningRound, centerCapacity }) {
  const site = player.placements.find(item => item.tile === terrain?.tile);
  const level = player.centers[site?.center];
  return <div className="zone-detail">
    {terrain ? <>
      <h2>{terrain.name}</h2>
      <p>{number(terrain.sensitivity)}× environmental impact</p>
      {site && <ul className="site-list" aria-label="Facility on this tile"><li>
        <span>{assets[site.asset].name}{level && ' · L' + level}<small>{site.paused ? 'Paused' : site.builtInRound === planningRound ? 'Activates next round' : 'Built'}</small></span>
        {canAct && <button className="quiet" onClick={() => send('toggle-facility', { tile: site.tile })}>{site.paused ? 'Restart' : 'Pause'}</button>}
        {level && canAct && <button className="quiet" disabled={level === 5 || player.balance < level + 1 || !centerCapacity || site.builtInRound === planningRound}
          onClick={() => send('build', { asset: 'upgrade', tile: site.tile, index: site.center })}>{level === 5 ? 'Max level' : 'Upgrade · ' + money(level + 1)}</button>}
      </li></ul>}
    </> : <p>Select land on the map to inspect its terrain.</p>}
    {player.placements.length > 0 && <label className="zone-picker">Built facilities<select value={site?.tile ?? ''} onChange={event => inspectTile(event.target.value === '' ? null : Number(event.target.value))}>
      <option value="">Select a facility</option>
      {player.placements.map(item => <option key={item.tile} value={item.tile}>{assets[item.asset].name} · {tileDetails(item.tile).name}</option>)}
    </select></label>}
  </div>;
}

function Match({ room, me, connected, error, send }) {
  const [view, setView] = useState(me.seat);
  const [tile, setTile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [panel, setPanel] = useState('points');
  const [category, setCategory] = useState('Data centers');
  const [placement, setPlacement] = useState(null);
  const [placementError, setPlacementError] = useState('');
  const wheel = useRef(0);
  const player = room.players.find(item => item.seat === view) ?? me;
  const terrain = tileDetails(tile);
  const candidate = tileDetails(preview);
  const output = production(player, room.round);
  const capacity = availableCapacity(player, room.round);
  const ownCapacity = player.id === me.id ? capacity : availableCapacity(me, room.round);
  const centerCapacity = ownCapacity.power >= 2 && ownCapacity.water >= 1;
  const ranking = rankPlayers(room.players);
  const [leader] = ranking;
  const winners = ranking.filter(item => item.health > 0 && item.parameters === leader.parameters && item.health === leader.health);
  const playing = room.phase === 'playing';
  const canAct = playing && connected && !me.ready && me.health > 0;
  const readyPlayers = room.players.filter(item => item.online && item.health > 0);
  const waitingFor = readyPlayers.filter(item => !item.ready);
  const readyCount = readyPlayers.length - waitingFor.length;
  const roundStatus = !connected ? 'Reconnecting to the match…'
    : me.ready && waitingFor.length ? 'Waiting for ' + waitingFor.map(item => item.name).join(', ') : '';
  function plan(type, fields) { send(type, { ...fields, round: room.round }); }
  const owned = view === me.seat;
  const lastPurchase = room.lastBuild?.seat === me.seat && room.lastBuild.round === room.round && playing
    ? room.lastBuild.cost : null;

  function goTo(seat) {
    setView(seat);
    setPlacement(null);
    setPlacementError('');
    setTile(null);
    setPreview(null);
  }
  function startPlacement(asset) {
    if (asset && !owned) goTo(me.seat);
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
    else if (event.deltaY < 0 && view === null) goTo(me.seat);
    else return;
    wheel.current = Date.now();
  }

  return <main className="match">
    <section className="match-hud" aria-label="Continent and resources">
      <div className="match-location">
        <h1>{view === null ? 'World map' : continents[player.seat]}</h1>
        {view !== null && <div className="local-health">
          <div className="health-track" role="progressbar" aria-label="Continent health" aria-valuenow={player.health} aria-valuemin={0} aria-valuemax={100}>
            <div style={{ width: player.health + '%', background: player.health <= 35 ? '#e38a72' : undefined }} />
          </div>
          <small>{number(player.health)}% health</small>
        </div>}
      </div>
      <div className="match-resources">
        <div><small>{view === null ? 'Your model' : 'Model parameters'}</small><strong>{parameters(player.parameters)}</strong></div>
        <div><small>Your cash</small><strong>{money(me.balance)}</strong>
          {lastPurchase != null && <small className="build-expense" role="status">−{money(lastPurchase)} spent</small>}
        </div>
        <div><small>Spare power</small><strong>{Math.max(0, capacity.power)}</strong></div>
        <div><small>Spare water</small><strong>{Math.max(0, capacity.water)}</strong></div>
        <div><small>Round {room.round}/{totalRounds}</small><strong>{playing ? me.ready ? 'Locked in' : 'Planning' : 'Finished'}</strong></div>
      </div>
    </section>
    <section className="match-map" aria-label="Map controls" onWheel={scrollMap}>
      <div className="map-toolbar">
        <div className="map-navigation">
          <button className="secondary" disabled={view === null} onClick={() => goTo(null)}>− World map</button>
          <button className="secondary" disabled={owned} onClick={() => goTo(me.seat)}>My continent</button>
          {playing && me.health > 0 && <button className="primary ready-button" disabled={!canAct} onClick={() => {
            setPlacement(null);
            setPreview(null);
            plan('ready');
          }}>{me.ready ? 'Locked in' : 'End round'} <span>{readyCount}/{readyPlayers.length}</span></button>}
        </div>
        {playing && roundStatus && <p className="round-status" role="status">{roundStatus}</p>}
      </div>
      {view === null ? <div className="continent-viewport">
        <div className="continent-stage world-stage" style={{ '--ratio': mapWidth / mapHeight }}>
          <WorldMap room={room} active={me.seat} formatParameters={parameters}
            onSelect={seat => { if (room.players.some(item => item.seat === seat)) goTo(seat); }} />
        </div>
      </div> : <ContinentMap player={player} active={tile} preview={preview} placement={placement}
        onSelect={id => placement && owned ? place(placement, id) : inspectTile(id)} onPreview={setPreview}
        latest={room.lastBuild} planningRound={playing ? room.round : null} renderIcon={id => <Icon key={id} name={assets[id].icon} />} />}
      {placement && owned && <p className="placement-hint" role="status">{candidate?.seat === me.seat
        ? `${candidate.name} · −${number(placementImpact(placement, candidate))}% health per active round${placement === 'dc' ? ' when online' : ''}`
        : `Drop ${assets[placement].name} on any free land tile.`}</p>}
    </section>
    <aside className="match-panel" aria-label="Match controls">
      <div className="tabs match-tabs">
        {[['points', 'Resources'], ['ranking', 'Ranking'], ['chat', 'Chat']].map(([key, label]) => <button key={key} className={panel === key ? 'current' : ''} aria-pressed={panel === key}
          onClick={() => setPanel(key)}>{label}</button>)}
      </div>
      <div className="match-panel-content">
        {!playing && <p className="match-result" role="status">{winners.length ? 'Winner: ' + winners.map(item => item.name).join(', ') : 'All continents have collapsed.'}</p>}
        {playing && me.health === 0 && <p className="match-result" role="status">Your continent has collapsed.</p>}
        {(placementError || error) && <p className="error" role="alert">{placementError || error}</p>}
        {panel === 'points' && (view === null ? <p>Select an occupied continent to inspect its terrain and facilities.</p> :
          <>
            {playing && player.health > 0 && <p className="round-forecast"><strong>Round forecast</strong>
              <span>{output.healthLoss >= player.health ? 'Continent collapse projected at settlement.'
                : `At settlement: ${money(output.income)} income · +${parameters(output.compute * 100)} params · −${number(output.healthLoss)}% health`}</span>
            </p>}
            <TerrainDetails terrain={terrain} player={player} canAct={canAct && owned} send={plan} inspectTile={inspectTile} centerCapacity={centerCapacity} planningRound={playing ? room.round : null} />
          </>)}
        {panel === 'ranking' && <ol className="model-ranking">
          {ranking.map(item => <li key={item.id}>
            <button className="quiet" onClick={() => goTo(item.seat)}>{item.name}<small>{continents[item.seat]} · {item.health > 0 ? number(item.health) + '% health' : 'Collapsed'}</small></button>
            <strong>{parameters(item.parameters)} params</strong>
          </li>)}
        </ol>}
        {panel === 'chat' && <Chat room={room} connected={connected} send={send} />}
      </div>
    </aside>
    <BuildTray canAct={canAct} balance={me.balance} centerCapacity={centerCapacity} selected={placement} onSelect={startPlacement} onDrop={place} onPreview={setPreview}
      category={category} onCategory={name => { setCategory(name); startPlacement(null); }} />
  </main>;
}

function App() {
  const { connected, state, error, send } = useGame();
  const room = state?.room;
  const me = room?.players.find(player => player.id === state.id);
  const inMatch = me && room.phase !== 'lobby';
  return <div className={inMatch ? 'app in-match' : 'app'}>
    <header className="top">
      <div className="brand"><div className="logo"><Icon name="server" /></div><div><strong>AI COMPANY</strong><small>Multiplayer strategy game</small></div></div>
      <div className="top-right"><span className="connection"><i className={connected ? 'on' : ''} />{connected ? 'Connected' : 'Connecting'}</span>{room && <button className="quiet" disabled={!connected} onClick={() => send('leave')}>Leave</button>}</div>
    </header>
    {inMatch ? <Match room={room} me={me} connected={connected} error={error} send={send} /> : <Lobby room={room} me={me} connected={connected} error={error} send={send} />}
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);
