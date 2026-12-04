import React, { useState } from 'react';
import logoImage from '../assets/logo.png';
import Icon from './Icon.jsx';
import { deadTree, healthyTree } from './WorldMap.jsx';

const tutorialSteps = [
  ['Welcome to AI Company', 'Build the biggest AI model on your continent in 10 rounds, without destroying your land or the planet. Play with 2–6 people, or add bots and play solo.'],
  ['Power, water, compute', 'Data centers train your model. Each level needs 2 power and 1 water. New data centers come online one round after you build them. Upgrades are expensive but compute grows faster than cost.'],
  ['Dirty vs clean energy', 'Coal, gas and groundwater pumps are cheap and deliver full output right away, but they wreck your continent and pollute the planet. Solar, wind and recycling cost more and ramp up over 3 rounds (35% → 65% → 100%), but end up stronger and cleaner.'],
  ['Weather and events', 'Solar farms deliver a day/night average and only half when cloudy. Wind farms barely run in calm weather. Random events like droughts, fuel price shocks or subsidies change each round. Check the forecast before you lock in.'],
  ['Continent and planet', 'Every continent has its own health. The planet is shared: all players pollute it. Below 50% planet health every continent takes extra climate damage; at 0% the planet collapses and everyone loses. A continent at 0% is eliminated.'],
  ['Rounds', 'Plan at your own pace, then press End round. The round settles once everyone has locked in or the host’s round timer runs out. Wrong purchase? Demolish it for a full refund in the same round, 40% later. Most parameters after round 10 wins.'],
];

// Sprites shown above each step.
const stepArt = [
  [<img key="logo" src={logoImage} alt="" />],
  [<Icon key="dc" name="server" />, <Icon key="wind" name="wind" />, <Icon key="reuse" name="reuse" />],
  [<Icon key="coal" name="coal" />, <Icon key="solar" name="solar" />],
  [<Icon key="solar" name="solar" />, <Icon key="wind" name="wind" />],
  [<img key="alive" src={healthyTree} alt="" />, <img key="dead" src={deadTree} alt="" />],
  [<Icon key="nuclear" name="nuclear" />, <Icon key="gas" name="gas" />, <Icon key="water" name="water" />],
];

export default function Tutorial({ onClose }) {
  const [step, setStep] = useState(0);
  const [title, text] = tutorialSteps[step];
  return <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="tutorial-title" onClick={onClose}>
    <div className="modal panel" onClick={event => event.stopPropagation()}>
      <div className="modal-art" aria-hidden="true">{stepArt[step]}</div>
      <small className="modal-step">How to play · {step + 1}/{tutorialSteps.length}</small>
      <h2 id="tutorial-title">{title}</h2>
      <p>{text}</p>
      <div className="modal-dots" aria-hidden="true">{tutorialSteps.map((_, index) => <i key={index} className={index === step ? 'on' : ''} />)}</div>
      <div className="modal-actions">
        <button className="quiet" onClick={onClose}>Skip</button>
        {step > 0 && <button className="secondary" onClick={() => setStep(step - 1)}>Back</button>}
        {step < tutorialSteps.length - 1
          ? <button className="primary" onClick={() => setStep(step + 1)}>Next</button>
          : <button className="primary" onClick={onClose}>Let's play</button>}
      </div>
    </div>
  </div>;
}
