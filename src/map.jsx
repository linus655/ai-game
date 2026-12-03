import React, { useEffect, useMemo, useRef } from 'react';
import { assets, continents } from '../server/game.js';
import { continentViews, landAt, localX, mapHeight, mapWidth, terrainKindAt, tileAt, tileDetails, tileSize } from '../server/terrain.js';

export const colors = ['#89bb77', '#d2ad63', '#86a7a5', '#77a868', '#b69e6e', '#b07866'];
const palettes = colors.map(color => color.slice(1).match(/../g).map(value => parseInt(value, 16)));
const anchors = [[-103, 45], [19, 52], [100, 38], [-60, -14], [20, 7], [135, -24]];
const codes = ['NA', 'EU', 'AS', 'SA', 'AF', 'OZ'];
const sea = [25, 50, 57];
const terrainShades = { developed: 4, dry: 8, grass: 0, forest: -8, wetland: -4, highland: -12 };
const worldView = { x: 0, y: 0, width: mapWidth, height: mapHeight };

export function mapTileFromPointer(element, x, y) {
  const view = continentViews[Number(element.dataset.landMap)];
  const bounds = element.getBoundingClientRect();
  if (!view || !bounds.width || !bounds.height) return null;
  return tileAt(view.x + (x - bounds.left) * view.width / bounds.width,
    view.y + (y - bounds.top) * view.height / bounds.height);
}

function MapCanvas({ view, seat, active, onSelect, collapsed = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const bitmap = ctx.createImageData(view.width, view.height);
    for (let y = 0; y < view.height; y++) {
      for (let x = 0; x < view.width; x++) {
        const px = x + view.x, py = y + view.y;
        const region = landAt(px, py);
        const water = region < 0 || (seat != null && region !== seat);
        const color = water ? sea : collapsed ? [100, 54, 44] : palettes[region];
        const shade = water ? 0 : seat != null ? terrainShades[terrainKindAt(px, py)] : region === active ? 0 : -14;
        const offset = (y * view.width + x) * 4;
        bitmap.data[offset] = color[0] + shade;
        bitmap.data[offset + 1] = color[1] + shade;
        bitmap.data[offset + 2] = color[2] + shade;
        bitmap.data[offset + 3] = 255;
      }
    }

    // Blend only across raster boundaries, leaving the interior colors flat.
    const source = bitmap.data.slice();
    const stride = view.width * 4;
    for (let y = 1; y < view.height - 1; y++) {
      for (let x = 1; x < view.width - 1; x++) {
        const offset = y * stride + x * 4;
        for (let channel = 0; channel < 3; channel++) {
          const i = offset + channel;
          bitmap.data[i] = (12 * source[i] + source[i - 4] + source[i + 4]
            + source[i - stride] + source[i + stride]) / 16;
        }
      }
    }
    ctx.putImageData(bitmap, 0, 0);
  }, [view, seat, active, collapsed]);
  function selectLand(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = view.x + (event.clientX - bounds.left) * view.width / bounds.width;
    const y = view.y + (event.clientY - bounds.top) * view.height / bounds.height;
    const region = landAt(x, y);
    if (region >= 0) onSelect(region);
  }
  return <canvas ref={ref} width={view.width} height={view.height} onClick={onSelect ? selectLand : undefined} aria-hidden="true" />;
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

function Wildfire({ view, seat }) {
  const hotspots = useMemo(() => {
    const points = [];
    for (let y = 12; y < view.height; y += 24) {
      for (let x = 12; x < view.width; x += 24) {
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
