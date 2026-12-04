import React, { useEffect, useRef, useState } from 'react';
import { colors } from './WorldMap.jsx';

export default function Chat({ room, connected, send }) {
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
