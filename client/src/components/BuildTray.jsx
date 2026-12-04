import React, { useRef, useState } from 'react';
import { assets, buildCost } from '../../../shared/game.js';
import { buildCategories, categoryIcons, ecoClass, speedTag } from '../lib/buildings.js';
import { money } from '../lib/format.js';
import Icon from './Icon.jsx';
import { mapTileFromPointer } from './WorldMap.jsx';

export default function BuildTray({ canAct, balance, centerCapacity, selected, onSelect, onDrop, onPreview, category, onCategory, room, seat }) {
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
    <div className="build-categories" role="tablist" aria-label="Building category">
      {Object.keys(buildCategories).map(name => <button type="button" role="tab" key={name} aria-selected={category === name}
        className={category === name ? 'current' : ''} onClick={() => onCategory(name)}>
        <Icon name={categoryIcons[name]} /><span>{name}</span></button>)}
    </div>
    <div className="build-items" aria-label="Building inventory">
      {buildCategories[category].map(id => {
        const asset = assets[id];
        const cost = buildCost(id, room.events, seat);
        const details = [asset.description, asset.power && `+${asset.power} power`, asset.water && `+${asset.water} water`,
          asset.impact && `${asset.impact}% land damage/round`, asset.planet ? `${asset.planet} planet damage/round` : asset.impact && 'No planet damage',
          `${money(asset.upkeep)} running cost/round`].filter(Boolean).join(' · ');
        return <button type="button" className={`build-item ${ecoClass(asset)} ${selected === id ? 'selected' : ''}`} key={id}
          disabled={!canAct || balance < cost || (id === 'dc' && !centerCapacity)} title={details} aria-pressed={selected === id}
          onPointerDown={event => start(event, id)} onPointerMove={move}
          onPointerUp={finish} onPointerCancel={event => finish(event, true)} onLostPointerCapture={event => finish(event, true)}
          onClick={event => {
            if (suppressClick.current && event.detail !== 0) { suppressClick.current = false; return; }
            onSelect(selected === id ? null : id);
          }}>
          <Icon name={asset.icon} /><span>{asset.name}</span><b className={cost !== asset.cost ? 'changed' : ''}>{money(cost)}</b>
          <em className="build-tag">{speedTag(asset)}</em>
        </button>;
      })}
    </div>
    {category === 'Data centers' && canAct && !centerCapacity && <small className="build-requirement">Needs 2 spare power and 1 spare water. Dirty plants deliver instantly, clean plants ramp up.</small>}
    {ghost && <div className="build-ghost" style={{ left: ghost.x, top: ghost.y }} aria-hidden="true">
      <Icon name={assets[ghost.asset].icon} />{assets[ghost.asset].name}
    </div>}
  </footer>;
}
