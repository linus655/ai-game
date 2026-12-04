import React from 'react';
import coalIcon from '../assets/coal.png';
import nuclearIcon from '../assets/nuclear.png';
import solarIcon from '../assets/solar.png';
import { buildingSprites, palette, uiIcons } from '../sprites/pixels.js';

// Artist sprites for some buildings; the rest are drawn from pixel grids in the same style.
const imageIcons = { coal: coalIcon, nuclear: nuclearIcon, solar: solarIcon };

// Turns a pixel grid into one <rect> per horizontal run of the same color.
function PixelGrid({ rows, className }) {
  const size = rows.length;
  const rects = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const key = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === key) end++;
      if (key !== '.') rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={end - x} height={1} fill={palette[key]} />);
      x = end;
    }
  });
  return <svg className={className} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" aria-hidden="true">{rects}</svg>;
}

export default function Icon({ name }) {
  if (imageIcons[name]) return <img className="sprite" src={imageIcons[name]} alt="" aria-hidden="true" draggable={false} />;
  if (buildingSprites[name]) return <PixelGrid rows={buildingSprites[name]} className="sprite" />;
  return <PixelGrid rows={uiIcons[name] ?? uiIcons.help} className="pixel-icon" />;
}
