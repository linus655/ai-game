import { useEffect, useRef, useState } from 'react';

export default function useGame() {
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
        const saved = JSON.parse(sessionStorage.getItem('ai-company') || 'null');
        if (saved?.spectator) ws.send(JSON.stringify({ type: 'spectate', code: saved.code, name: saved.name }));
        else if (saved) ws.send(JSON.stringify({ ...saved, type: 'resume' }));
      };
      ws.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        if (message.type === 'session') sessionStorage.setItem('ai-company', JSON.stringify(message));
        if (message.type === 'state') setState(message);
        if (message.type === 'error') setError(message.message);
        if (message.type === 'expired' || message.type === 'kicked') {
          sessionStorage.removeItem('ai-company');
          setState(null);
          setError(message.type === 'kicked' ? 'The host removed you from the lobby.' : 'Your previous lobby has closed.');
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
