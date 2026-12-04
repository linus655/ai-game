import React from 'react';
import { number } from '../lib/format.js';

// Segmented pixel bar. The color steps from green to yellow to red as health drops.
export default function HealthBar({ label, value, warn, icon }) {
  const level = value <= warn ? 'low' : value <= 65 ? 'mid' : 'high';
  return <div className={'local-health ' + level}>
    {icon}
    <small>{label}</small>
    <div className="health-track" role="progressbar" aria-label={label + ' health'} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div style={{ width: value + '%' }} />
    </div>
    <small>{number(value)}%</small>
  </div>;
}
