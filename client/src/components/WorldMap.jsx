import React, { useEffect, useMemo, useRef } from 'react';
import { assets, continents } from '../../../shared/game.js';
import { continentViews, landAt, localX, mapHeight, mapWidth, terrainKindAt, tileAt, tileDetails, tileSize } from '../../../shared/terrain.js';
import deadTree from '../assets/tree-dead.gif';
import healthyTree from '../assets/tree-healthy.gif';

// Player colors, taken from the sprite palette: panel blue, hazard yellow, leaf green, chimney red, copper, steel.
export const colors = ['#63b3e3', '#f2d43c', '#7fbf6a', '#e65a4a', '#d0904f', '#dce4eb'];
const anchors = [[-103, 45], [19, 52], [100, 38], [-60, -14], [20, 7], [135, -24]];
const codes = ['NA', 'EU', 'AS', 'SA', 'AF', 'OZ'];
const worldView = { x: 0, y: 0, width: mapWidth, height: mapHeight };

// The map is drawn in chunky blocks of 4 × 4 map pixels, like the sprites.
const block = 4;
const rgb = hex => hex.slice(1).match(/../g).map(value => parseInt(value, 16));
const mix = (a, b, amount) => a.map((value, i) => Math.round(value + (b[i] - value) * amount));
const playerColors = colors.map(rgb);
const ink = rgb('#1e2442');
const sea = { deep: rgb('#12466b'), ripple: rgb('#1b5a85'), shallow: rgb('#2f7aa6') };
// Terrain colors from the EASY_AI globe: greens for living land, slate for built-up land.
const terrainColors = {
  developed: rgb('#9eafbe'), dry: rgb('#a8b35a'), grass: rgb('#54913f'),
  forest: rgb('#3d7a3a'), wetland: rgb('#7dbd9a'), highland: rgb('#7d8f72'),
};
const burntColors = {
  developed: rgb('#6b5a52'), dry: rgb('#6e4430'), grass: rgb('#5a3a2a'),
  forest: rgb('#4a2a20'), wetland: rgb('#4a3a35'), highland: rgb('#5a4038'),
};
const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

export function mapTileFromPointer(element, x, y) {
  const view = continentViews[Number(element.dataset.landMap)];
  const bounds = element.getBoundingClientRect();
  if (!view || !bounds.width || !bounds.height) return null;
  return tileAt(view.x + (x - bounds.left) * view.width / bounds.width,
    view.y + (y - bounds.top) * view.height / bounds.height);
}

function MapCanvas({ view, seat, active, onSelect, collapsed = false }) {
  const ref = useRef(null);
  const width = Math.ceil(view.width / block), height = Math.ceil(view.height / block);
  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    const bitmap = ctx.createImageData(width, height);
    const regionAt = (bx, by) => {
      const region = landAt(view.x + bx * block + block / 2, view.y + by * block + block / 2);
      return region < 0 || (seat != null && region !== seat) ? -1 : region;
    };
    for (let by = 0; by < height; by++) {
      for (let bx = 0; bx < width; bx++) {
        const region = regionAt(bx, by);
        const neighbors = [regionAt(bx + 1, by), regionAt(bx - 1, by), regionAt(bx, by + 1), regionAt(bx, by - 1)];
        let color;
        if (region < 0) {
          // Shallow water along the coast, scattered ripples further out.
          color = neighbors.some(item => item >= 0) ? sea.shallow : hash(bx, by) % 23 === 0 ? sea.ripple : sea.deep;
        } else {
          const coast = neighbors.some(item => item < 0);
          if (seat == null) {
            color = playerColors[region];
            if (active != null && region !== active) color = mix(color, ink, 0.35);
          } else {
            // Terrain is decided per game tile, so the colors match the tiles you build on.
            const px = view.x + bx * block, py = view.y + by * block;
            const tx = Math.floor(px / tileSize), ty = Math.floor(py / tileSize);
            const kind = terrainKindAt(tx * tileSize + tileSize / 2, ty * tileSize + tileSize / 2);
            color = (collapsed ? burntColors : terrainColors)[kind];
            if ((tx + ty) % 2) color = mix(color, [255, 255, 255], 0.06);
          }
          if (coast) color = mix(color, ink, 0.45);
        }
        const offset = (by * width + bx) * 4;
        bitmap.data.set([...color, 255], offset);
      }
    }
    ctx.putImageData(bitmap, 0, 0);
  }, [view, seat, active, collapsed, width, height]);
  function selectLand(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = view.x + (event.clientX - bounds.left) * view.width / bounds.width;
    const y = view.y + (event.clientY - bounds.top) * view.height / bounds.height;
    const region = landAt(x, y);
    if (region >= 0) onSelect(region);
  }
  return <canvas ref={ref} width={width} height={height} onClick={onSelect ? selectLand : undefined} aria-hidden="true" />;
}

export default function WorldMap({ room, active, onSelect, formatParameters }) {
  return <div className="map continent-map" style={{ aspectRatio: mapWidth / mapHeight }}>
    <MapCanvas view={worldView} active={active} onSelect={onSelect} />
    {anchors.map(([lon, lat], seat) => {
      const player = room?.players.find(item => item.seat === seat);
      return <button key={seat} className={`continent-marker ${active === seat ? 'selected' : ''} ${player?.health === 0 ? 'failed-continent' : ''}`}
        style={{ left: (lon + 180) / 3.6 + '%', top: (84 - lat) * 400 / mapHeight + '%', '--region': colors[seat] }}
        onClick={() => onSelect(seat)} disabled={!!formatParameters && !player}
        aria-label={[continents[seat], player?.name, formatParameters && player && formatParameters(player.parameters) + ' parameters'].filter(Boolean).join(' · ')}
        aria-pressed={active === seat}>
        <span className="continent-marker-title">{formatParameters && player ? player.name : continents[seat]}</span>
        <span className="continent-marker-code" aria-hidden="true">{codes[seat]}</span>
        {formatParameters && player && <span className="world-model">{player.health === 0 ? 'Collapsed' : <>{formatParameters(player.parameters)} <span>params</span></>}</span>}
      </button>;
    })}
  </div>;
}

// A few trees grow on the continent's forests. They die off as the land loses health.
const treeCount = 9;
function Trees({ view, player }) {
  const spots = useMemo(() => {
    const candidates = [];
    for (let y = view.y; y < view.y + view.height; y += tileSize) {
      for (let x = view.x; x < view.x + view.width; x += tileSize) {
        const site = tileDetails(tileAt(x, y));
        if (site?.seat === player.seat && (site.kind === 'forest' || site.kind === 'grass')) candidates.push(site);
      }
    }
    const forests = candidates.filter(site => site.kind === 'forest');
    const pool = forests.length >= treeCount ? forests : candidates;
    const step = Math.max(1, Math.floor(pool.length / treeCount));
    return pool.filter((_, index) => index % step === Math.floor(step / 2)).slice(0, treeCount);
  }, [view, player.seat]);
  const occupied = new Set(player.placements.map(site => site.tile));
  const dead = player.health >= 95 ? 0 : Math.ceil(treeCount * (100 - player.health) / 100);
  // Trees die in a fixed order, so the same ones stay dead from round to round.
  const order = spots.map((site, index) => ({ site, rank: hash(site.tile, 7) % 1000, index })).sort((a, b) => a.rank - b.rank);
  const deadTiles = new Set(order.slice(0, dead).map(item => item.site.tile));
  return <div className="trees" aria-hidden="true">
    {spots.filter(site => !occupied.has(site.tile)).map(site => <img key={site.tile} className="map-tree" src={deadTiles.has(site.tile) ? deadTree : healthyTree} alt=""
      draggable={false} style={{ left: (localX(player.seat, site.x) - view.x) / view.width * 100 + '%', top: (site.y - view.y) / view.height * 100 + '%' }} />)}
  </div>;
}

function Wildfire({ view, seat }) {
  const hotspots = useMemo(() => {
    const points = [];
    for (let y = 16; y < view.height; y += 32) {
      for (let x = 16; x < view.width; x += 32) {
        const seed = x * 17 + y * 31;
        const px = x + seed % 13 - 6, py = y + seed % 17 - 8;
        if (landAt(view.x + px, view.y + py) === seat) {
          points.push({ x: px / view.width * 100, y: py / view.height * 100, seed });
        }
      }
    }
    return points;
  }, [view, seat]);
  return <div className="wildfire" aria-hidden="true">
    {hotspots.map(({ x, y, seed }) => <span key={seed + ':' + x + ':' + y} className="wildfire-hotspot"
      style={{ left: x + '%', top: y + '%', '--delay': -(seed % 25) / 10 + 's' }}><i /><b /></span>)}
  </div>;
}

export function ContinentMap({ player, active, preview, onSelect, onPreview, latest, renderIcon, placement, planningRound }) {
  const view = continentViews[player.seat];
  function position(tile) {
    const site = tileDetails(tile);
    return { left: (localX(player.seat, site.x) - view.x) / view.width * 100 + '%', top: (site.y - view.y) / view.height * 100 + '%' };
  }
  const highlighted = tileDetails(preview ?? active);
  const ownLand = highlighted?.seat === player.seat;
  return <div className="continent-viewport">
    <div className="continent-stage land-stage" style={{ '--ratio': view.width / view.height }}
      data-land-map={player.seat}
      onClick={event => onSelect(mapTileFromPointer(event.currentTarget, event.clientX, event.clientY))}
      onPointerMove={event => { if (placement) onPreview(mapTileFromPointer(event.currentTarget, event.clientX, event.clientY)); }}
      onPointerLeave={() => onPreview(null)}>
      <MapCanvas view={view} seat={player.seat} active={player.seat} collapsed={player.health === 0} />
      <Trees view={view} player={player} />
      {player.health === 0 && <Wildfire view={view} seat={player.seat} />}
      {ownLand && <span className={'tile-highlight' + (placement && player.placements.some(site => site.tile === highlighted.tile) ? ' occupied' : '')}
        style={{ ...position(highlighted.tile), width: tileSize / view.width * 100 + '%', height: tileSize / view.height * 100 + '%' }} />}
      {player.placements.map(site => {
        const stage = player.health === 0 ? 'ruined' : player.health <= 35 ? 'burning' : player.health <= 65 ? 'smoking' : player.health <= 80 ? 'weathered' : '';
        const recent = latest?.seat === player.seat && latest.tile === site.tile;
        return <button type="button" key={site.tile} className={`facility-marker ${stage} ${active === site.tile ? 'selected' : ''} ${site.builtInRound === planningRound ? 'planned' : ''} ${site.paused ? 'paused' : ''}`}
          style={position(site.tile)} onClick={event => { event.stopPropagation(); onSelect(site.tile); }}
          aria-label={assets[site.asset].name + (site.center == null ? '' : ' · Level ' + player.centers[site.center])}>
          {recent && <span key={latest.sequence} className="map-build-flash" aria-hidden="true" />}
          {(stage === 'smoking' || stage === 'burning' || stage === 'ruined') && <span className="facility-smoke" aria-hidden="true" />}
          {(stage === 'burning' || stage === 'ruined' || (stage === 'smoking' && !site.paused && assets[site.asset].impact >= 5)) && <span className="facility-flame" aria-hidden="true" />}
          {renderIcon(site.asset)}
        </button>;
      })}
    </div>
  </div>;
}

export { deadTree, healthyTree };
