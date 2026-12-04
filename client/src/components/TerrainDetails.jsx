import React from 'react';
import { assets, demolishValue, isOnline, rampFactor, upgradeCost } from '../../../shared/game.js';
import { tileDetails } from '../../../shared/terrain.js';
import { money, number } from '../lib/format.js';

function siteStatus(site, round) {
  if (site.paused) return 'Paused';
  if (!isOnline(site, round)) return site.readyRound - round === 1 ? 'Online next round' : `Online in ${site.readyRound - round} rounds`;
  const ramp = rampFactor(site, round);
  return ramp < 1 ? `Ramping up · ${Math.round(ramp * 100)}%` : 'Online';
}

export default function TerrainDetails({ terrain, player, canAct, send, inspectTile, round, centerCapacity }) {
  const site = player.placements.find(item => item.tile === terrain?.tile);
  const level = site?.asset === 'dc' ? player.centers[site.center] : null;
  const online = site && round != null && isOnline(site, round);
  return <div className="zone-detail">
    {terrain ? <>
      <h2>{terrain.name}</h2>
      <p>{number(terrain.sensitivity)}× land damage</p>
      {site && <ul className="site-list" aria-label="Facility on this tile"><li>
        <span>{assets[site.asset].name}{level && ' · L' + level}<small>{round == null ? 'Built' : siteStatus(site, round)}</small></span>
        {canAct && <button className="quiet" onClick={() => send('toggle-facility', { tile: site.tile })}>{site.paused ? 'Resume' : 'Pause'}</button>}
        {level && canAct && <button className="quiet" title={'Upgrade to level ' + (level + 1)}
          disabled={level === 5 || player.balance < upgradeCost(level + 1) || !centerCapacity || !online}
          onClick={() => send('build', { asset: 'upgrade', tile: site.tile, index: site.center })}>{level === 5 ? 'Max' : '▲ ' + money(upgradeCost(level + 1))}</button>}
        {canAct && <button className="quiet danger" title={site.builtInRound === round ? 'Undo: full refund this round' : 'Demolish for a 40% refund'}
          onClick={() => send('demolish', { tile: site.tile })}>Sell +{money(demolishValue(site, round))}</button>}
      </li></ul>}
    </> : <p>Select land on the map to inspect it.</p>}
    {player.placements.length > 0 && <label className="zone-picker">Facilities<select value={site?.tile ?? ''} onChange={event => inspectTile(event.target.value === '' ? null : Number(event.target.value))}>
      <option value="">Select a facility</option>
      {player.placements.map(item => <option key={item.tile} value={item.tile}>{assets[item.asset].name} · {tileDetails(item.tile).name}</option>)}
    </select></label>}
  </div>;
}
