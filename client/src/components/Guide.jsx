import React from 'react';
import { botStyles } from '../../../shared/bots.js';
import { assets, events } from '../../../shared/game.js';
import { terrains } from '../../../shared/terrain.js';
import BuildingInfo from './BuildingInfo.jsx';

export default function Guide() {
  return <div className="guide">
    <h3>Buildings</h3>
    {Object.keys(assets).map(id => <BuildingInfo key={id} id={id} />)}
    <h3>Terrain</h3>
    <ul className="guide-list">{Object.values(terrains).map(item => <li key={item.name}><b>{item.name} · {item.sensitivity}×</b> {item.note}</li>)}</ul>
    <h3>Weather</h3>
    <ul className="guide-list">
      <li><b>Sun</b> Sunny 100% · Cloudy 50% solar output.</li>
      <li><b>Wind</b> Strong wind 125% · Breezy 100% · Calm 25% wind output.</li>
    </ul>
    <h3>Events</h3>
    <ul className="guide-list">{Object.values(events).map(item => <li key={item.name}><b>{item.name}</b> {item.description}</li>)}</ul>
    <h3>Bot styles</h3>
    <ul className="guide-list">{Object.values(botStyles).map(item => <li key={item.label}><b>{item.label}</b> {item.description}</li>)}</ul>
  </div>;
}
