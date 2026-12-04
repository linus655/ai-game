import { encodedRows, mapHeight, mapWidth } from './map-data.js';

export { mapHeight, mapWidth };
export const tileSize = 8;
const columns = mapWidth / tileSize;
const land = new Uint8Array(mapWidth * mapHeight);
for (const [y, row] of encodedRows.entries()) {
  let x = 0;
  for (const [_, count, code] of row.matchAll(/(\d+)([a-g])/g)) {
    const end = x + Number(count);
    land.fill(code.charCodeAt(0) - 97, y * mapWidth + x, y * mapWidth + end);
    x = end;
  }
}

export function landAt(x, y) {
  if (y < 0 || y >= mapHeight) return -1;
  const col = ((Math.floor(x) % mapWidth) + mapWidth) % mapWidth;
  return land[Math.floor(y) * mapWidth + col] - 1;
}

export function tileAt(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || y < 0 || y >= mapHeight) return null;
  const col = ((Math.floor(x / tileSize) % columns) + columns) % columns;
  return Math.floor(y / tileSize) * columns + col;
}

export const terrains = {
  developed: { name: 'Developed Land', sensitivity: .65, note: 'Already built-up land. The safest place for heavy industry.' },
  dry: { name: 'Dry Plains', sensitivity: .9, note: 'Sparse, hardy land. Slightly below average damage.' },
  grass: { name: 'Grasslands', sensitivity: 1, note: 'Open fields with average sensitivity.' },
  forest: { name: 'Forest', sensitivity: 1.65, note: 'Valuable ecosystems that suffer badly from pollution.' },
  wetland: { name: 'Sensitive Coast', sensitivity: 2.2, note: 'Fragile shores and wetlands. Avoid dirty plants here.' },
  highland: { name: 'Highlands', sensitivity: 1.2, note: 'Rugged terrain, a little more sensitive than average.' },
};

export function terrainKindAt(x, y) {
  const periodicX = x * Math.PI * 2 / mapWidth;
  const texture = Math.sin(periodicX * 17 + y / 26) + Math.cos(periodicX * 31 - y / 37);
  const coast = landAt(x + 8, y) < 0 || landAt(x - 8, y) < 0 || landAt(x, y + 8) < 0 || landAt(x, y - 8) < 0;
  if (coast && texture > -.75) return 'wetland';
  if (texture > 1.35) return 'highland';
  if (texture > .35) return 'forest';
  if (texture < -1.15) return 'developed';
  if (texture < -.35) return 'dry';
  return 'grass';
}

export function tileDetails(tile) {
  if (!Number.isInteger(tile) || tile < 0 || tile >= columns * (mapHeight / tileSize)) return null;
  const x = tile % columns * tileSize + tileSize / 2;
  const y = Math.floor(tile / columns) * tileSize + tileSize / 2;
  const seat = landAt(x, y);
  if (seat < 0) return null;
  const kind = terrainKindAt(x, y);
  return { tile, x, y, seat, kind, ...terrains[kind] };
}

const wraps = seat => seat === 2 || seat === 5;
export const localX = (seat, x) => seat === 0 && x > 1200 ? x - mapWidth : wraps(seat) && x < 200 ? x + mapWidth : x;

export const continentViews = Array.from({ length: 6 }, () => ({
  minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity,
}));
for (let y = 0; y < mapHeight; y++) {
  for (let x = 0; x < mapWidth; x++) {
    const seat = land[y * mapWidth + x] - 1;
    if (seat < 0) continue;
    const bounds = continentViews[seat];
    const px = localX(seat, x);
    bounds.minX = Math.min(bounds.minX, px);
    bounds.maxX = Math.max(bounds.maxX, px);
    bounds.minY = Math.min(bounds.minY, y);
    bounds.maxY = Math.max(bounds.maxY, y);
  }
}
for (const bounds of continentViews) {
  const padding = 18;
  Object.assign(bounds, {
    x: bounds.minX - padding, y: bounds.minY - padding,
    width: bounds.maxX - bounds.minX + padding * 2 + 1,
    height: bounds.maxY - bounds.minY + padding * 2 + 1,
  });
}
