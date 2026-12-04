import { useEffect, useRef } from 'react';
import { winners as findWinners } from '../../../shared/game.js';
import { play } from '../lib/sound.js';

// Sound cues derived from state changes.
export default function useSoundCues(state, error) {
  const previous = useRef(null);
  useEffect(() => { if (error) play('error'); }, [error]);
  useEffect(() => {
    const room = state?.room;
    const before = previous.current;
    previous.current = room ? { round: room.round, phase: room.phase, build: room.lastBuild?.sequence, chat: room.chat.at(-1)?.id, events: room.events?.length, placements: room.players.reduce((sum, item) => sum + item.placements.length, 0) } : null;
    if (!room || !before) return;
    const me = room.players.find(item => item.id === state.id);
    if (before.phase === 'playing' && room.phase === 'finished') {
      play(findWinners(room).some(item => item.id === state.id) ? 'win' : 'lose');
    } else if (room.phase === 'playing' && before.round !== room.round) {
      play(room.events?.length ? 'event' : 'round');
    } else if (room.lastBuild?.sequence !== before.build && room.lastBuild?.seat === me?.seat) play('build');
    else if (room.chat.at(-1)?.id !== before.chat && room.chat.at(-1)?.name !== me?.name) play('chat');
  }, [state]);
}
