export const number = value => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value);
export const money = value => (value < 0 ? '−$' : '$') + number(Math.abs(value)) + 'B';
// HUD values round down, so the display never shows more than you can actually spend.
export const short = value => {
  const digits = Math.abs(value) >= 10 ? 0 : 1;
  const factor = 10 ** digits;
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(Math.floor(value * factor + 1e-9) / factor);
};
export const parameters = millions => millions >= 1000 ? number(millions / 1000) + 'B' : number(millions) + 'M';
export const seconds = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
