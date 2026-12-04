import React, { useState } from 'react';
import logoImage from './assets/logo.png';
import Icon from './components/Icon.jsx';
import Lobby from './components/Lobby.jsx';
import Match from './components/Match.jsx';
import Tutorial from './components/Tutorial.jsx';
import useGame from './hooks/useGame.js';
import useSoundCues from './hooks/useSoundCues.js';
import { isMuted, play, setMuted } from './lib/sound.js';

export default function App() {
  const { connected, state, error, send } = useGame();
  const [muted, setMutedState] = useState(isMuted());
  const [help, setHelp] = useState(() => !localStorage.getItem('ai-company-tutorial'));
  useSoundCues(state, error);
  const room = state?.room;
  const spectator = !!state?.spectator;
  const me = room?.players.find(player => player.id === state.id) ?? null;
  const inMatch = room && (me || spectator) && room.phase !== 'lobby';
  function closeHelp() {
    localStorage.setItem('ai-company-tutorial', '1');
    setHelp(false);
  }
  return <div className={inMatch ? 'app in-match' : 'app'}>
    <header className="top">
      <div className="brand"><div className="logo"><img src={logoImage} alt="" aria-hidden="true" draggable={false} /></div><div><strong>AI COMPANY</strong><small>Multiplayer strategy game</small></div></div>
      <div className="top-right">
        <span className="connection"><i className={connected ? 'on' : ''} />{connected ? 'Connected' : 'Connecting'}</span>
        <button className="icon-button" title="How to play" aria-label="How to play" onClick={() => setHelp(true)}><Icon name="help" /></button>
        <button className="icon-button" title={muted ? 'Sound off' : 'Sound on'} aria-label={muted ? 'Turn sound on' : 'Turn sound off'} aria-pressed={!muted}
          onClick={() => { setMuted(!muted); setMutedState(!muted); if (muted) play('build'); }}><Icon name={muted ? 'mute' : 'sound'} /></button>
        {room && <button className="quiet" disabled={!connected} onClick={() => send('leave')}>Leave</button>}
      </div>
    </header>
    {inMatch ? <Match key={room.code + (me?.id ?? 'watch')} room={room} me={me} spectator={spectator} connected={connected} error={error} send={send} />
      : <Lobby room={room} me={me} spectator={spectator} connected={connected} error={error} send={send} />}
    {help && <Tutorial onClose={closeHelp} />}
  </div>;
}
