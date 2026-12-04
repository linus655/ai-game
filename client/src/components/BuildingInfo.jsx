import React from 'react';
import { assets } from '../../../shared/game.js';
import { assetStats, ecoClass } from '../lib/buildings.js';
import Icon from './Icon.jsx';

export default function BuildingInfo({ id, cost }) {
  const asset = assets[id];
  return <div className={'building-info ' + ecoClass(asset)}>
    <div className="building-info-head"><Icon name={asset.icon} /><strong>{asset.name}</strong></div>
    <p>{asset.details}</p>
    <dl>{assetStats(asset, cost).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </div>;
}
