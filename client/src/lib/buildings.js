import { rampSteps } from '../../../shared/game.js';
import { money } from './format.js';

export const buildCategories = {
  'Data centers': ['dc'],
  'Power plants': ['coal', 'gas', 'solar', 'wind', 'nuclear'],
  'Water facilities': ['ground', 'reuse'],
};
export const categoryIcons = { 'Data centers': 'rack', 'Power plants': 'bolt', 'Water facilities': 'drop' };
export const ecoClass = asset => asset.planet >= 0.5 || asset.impact >= 1.5 ? 'dirty' : asset.ramp ? 'clean' : '';
export const speedTag = asset => asset.ramp ? 'Ramps up' : asset.build === 0 ? 'Instant' : asset.build === 1 ? 'Next round' : asset.build + ' rounds';

export const onlineText = asset => asset.ramp ? `Instant, ramps ${rampSteps.map(step => step * 100 + '%').join(' → ')}`
  : asset.build === 0 ? 'Instant, full output' : asset.build === 1 ? 'Next round' : `After ${asset.build} rounds`;
export function assetStats(asset, cost = asset.cost) {
  return [
    ['Cost', money(cost)],
    asset.power && ['Power', '+' + asset.power + (asset.weather === 'sun' ? ' (sun)' : asset.weather === 'wind' ? ' (wind)' : '')],
    asset.water && ['Water', '+' + asset.water],
    asset.waterUse && ['Uses', asset.waterUse + ' water'],
    ['Online', onlineText(asset)],
    asset.impact != null && ['Land', '−' + asset.impact + '%/round × terrain'],
    asset.planet != null && ['Planet', asset.planet ? '−' + asset.planet + '/round' : 'None'],
    ['Running', money(asset.upkeep) + '/round'],
  ].filter(Boolean);
}
