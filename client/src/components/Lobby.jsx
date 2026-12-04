import React, { useState } from 'react';
import { botStyles } from '../../../shared/bots.js';
import { continents } from '../../../shared/game.js';
import { copyText } from '../lib/clipboard.js';
import Chat from './Chat.jsx';
import Icon from './Icon.jsx';
import WorldMap, { colors } from './WorldMap.jsx';

export default function Lobby({ room, me, spectator, connected, send, error }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState('');
  const present = room?.players.filter(player => player.online || player.bot) ?? [];
  const ready = present.length >= 2 && present.every(player => player.seat !== null);
  const host = !!me && me.id === room?.host;
  function choose(seat) {
    if (room && me && connected && !room.players.some(player => player.id !== me.id && player.seat === seat)) {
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
            return <button key={continent} className={me?.seat === seat ? 'choice selected' : 'choice'}
              disabled={!me || !connected || !!occupant && occupant.id !== me.id} aria-pressed={me?.seat === seat} onClick={() => choose(seat)}>
              <i style={{ background: colors[seat] }} /><span>{continent}<small>{occupant ? occupant.id === me?.id ? 'Your continent' : occupant.name : 'Available'}</small></span>
            </button>;
          })}
        </div>}
      </section>
      <aside className="panel sidebar">
        {!room ? <>
          <div className="side-heading"><Icon name="users" /><span>Multiplayer <small>2–6 players · bots available</small></span></div>
          <form className="entry" onSubmit={event => { event.preventDefault(); send('join', { name, code }); }}>
            <label>Player name<input value={name} onChange={event => setName(event.target.value)} maxLength={20} placeholder="Your name" required /></label>
            <button type="button" className="primary" disabled={!connected || !name.trim()} onClick={() => send('create', { name })}>Create lobby</button>
            <div className="divider">or join</div>
            <label>Lobby code<input value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="000000" /></label>
            <div className="entry-row">
              <button className="secondary" disabled={!connected || !name.trim() || code.length !== 6}>Join</button>
              <button type="button" className="secondary" disabled={!connected || code.length !== 6} onClick={() => send('spectate', { code, name })}>
                <Icon name="eye" /> Watch</button>
            </div>
          </form>
        </> : <>
          <div className="lobby-code"><div><small>Lobby code</small><strong>{room.code}</strong></div><button className="quiet" onClick={async () => {
            setCopied(await copyText(room.code) ? 'Copied' : 'Copy failed');
            setTimeout(() => setCopied(''), 1800);
          }}>{copied || 'Copy'}</button></div>
          <div className="side-heading"><Icon name="users" /><span>{present.length} / 6 players{room.spectators?.length ? <small>{room.spectators.length} watching</small> : null}</span></div>
          <ul className="lobby-players">
            {room.players.map(player => <li key={player.id}>
              <span>{player.bot && <Icon name="bot" />}{player.name}{player.id === me?.id ? ' (you)' : ''}</span>
              <small>{!player.online && !player.bot ? 'Offline' : continents[player.seat] ?? 'Choosing'}{player.bot && botStyles[player.style] ? ' · ' + botStyles[player.style].label : ''}</small>
              {host && player.id !== me.id && <button className="kick" title={'Remove ' + player.name} aria-label={'Remove ' + player.name}
                onClick={() => send('kick', { id: player.id })}>×</button>}
            </li>)}
          </ul>
          {host && <div className="host-controls">
            <button className="secondary" disabled={!connected || room.players.length >= 6} onClick={() => send('add-bot')}><Icon name="bot" /> Add bot</button>
            <label>Round timer<select value={room.timer || 0} onChange={event => send('set-timer', { seconds: Number(event.target.value) })}>
              {[0, 60, 90, 120, 180].map(value => <option key={value} value={value}>{value ? value + 's' : 'Off'}</option>)}
            </select></label>
          </div>}
          {!host && room.timer > 0 && <p className="lobby-note">Round timer: {room.timer}s</p>}
          <Chat room={room} connected={connected} send={send} />
          <div className="side-action">
            <p>{spectator ? 'You are watching this lobby.' : present.length < 2 ? 'Share the code or add a bot.' : !ready ? 'Each player must choose a continent.' : host ? 'Everyone is ready.' : 'Waiting for the host to start.'}</p>
            {host && <button className="primary" disabled={!connected || !ready} onClick={() => send('start')}>Start match</button>}
          </div>
        </>}
        {error && <p className="error" role="alert">{error}</p>}
      </aside>
    </div>
  </main>;
}
