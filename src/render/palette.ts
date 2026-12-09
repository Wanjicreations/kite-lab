// Every colour the game world uses, so the colour-blind setting can swap them in one
// place. STANDARD is the original look. COLORBLIND uses the Okabe–Ito colours, which
// stay distinct with red–green and blue–yellow colour blindness. It also never pairs
// red with green for "move" vs "attack", and puts a shape inside every enemy kind, so
// identity never rests on colour alone.

import type { EnemyKind } from '../config';

export interface Palette {
  enemy: Readonly<Record<EnemyKind, string>>;
  /** Shape inside every kind (dashers and spitters always have one). */
  allMarkers: boolean;
  /** Filled and empty enemy HP pips (also the minions' health bars). */
  pip: string;
  pipEmpty: string;
  /** Last-hitting: the "one shot kills" tick on a minion's health bar. */
  lastHitTick: string;
  missedText: string;
  player: string;
  playerHurt: string;
  playerEdge: string;
  projectile: string;
  range: string;
  moveLine: string;
  attackMoveLine: string;
  targetRing: string;
  hoverRing: string;
  windup: string;
  timerFill: string;
  timerReady: string;
  dasherLaneFill: string;
  dasherLaneEdge: string;
  dasherLaneProgress: string;
  spitterAim: string;
  /** Kiting: the cone a fighter is about to swing through. */
  swingFill: string;
  swingEdge: string;
  swingProgress: string;
  bolt: string;
  boltEdge: string;
  boltTrail: string;
  // Skillshot dodge
  caster: string;
  casterActive: string;
  shotLaneFill: string;
  shotLaneEdge: string;
  shotLaneProgress: string;
  blastFill: string;
  blastEdge: string;
  blastProgress: string;
  // Effects
  moveRing: string;
  attackMoveRing: string;
  attackPop: string;
  nearMiss: string;
  cancelText: string;
  damageText: string;
  killText: string;
  // HUD
  hpHigh: string;
  hpMid: string;
  hpLow: string;
}

export const STANDARD: Readonly<Palette> = {
  enemy: {
    grunt: '#d9534f',
    runner: '#f0883e',
    tank: '#a371f7',
    dasher: '#2fbfa8',
    spitter: '#db61a2',
    brawler: '#c94f3d',
    melee: '#c98a5a',
    ranged: '#8f7fd6',
    decoy: '#7d8a99',
    priority: '#f2c94c',
  },
  allMarkers: false,
  pip: '#e5534b',
  pipEmpty: 'rgba(255,255,255,0.15)',
  lastHitTick: '#ffffff',
  missedText: 'rgb(170,180,190)',
  player: '#4aa3ff',
  playerHurt: '#ff8080',
  playerEdge: '#cfe6ff',
  projectile: '#ffd76a',
  range: 'rgba(120,200,255,0.28)',
  moveLine: 'rgba(120,255,160,0.3)',
  attackMoveLine: 'rgba(255,110,110,0.35)',
  targetRing: '#ff4d4d',
  hoverRing: 'rgba(255,120,120,0.8)',
  windup: '#ffcc4d',
  timerFill: '#58a6ff',
  timerReady: '#7ee787',
  dasherLaneFill: 'rgba(47,191,168,0.12)',
  dasherLaneEdge: 'rgba(47,191,168,0.7)',
  dasherLaneProgress: 'rgba(47,191,168,0.28)',
  spitterAim: 'rgba(219,97,162,0.85)',
  swingFill: 'rgba(255,85,60,0.1)',
  swingEdge: 'rgba(255,85,60,0.75)',
  swingProgress: 'rgba(255,85,60,0.32)',
  bolt: '#ff7ac6',
  boltEdge: '#3a0d24',
  boltTrail: 'rgba(255,122,198,0.35)',
  caster: '#8b6bd9',
  casterActive: '#ff9a3c',
  shotLaneFill: 'rgba(255,154,60,0.08)',
  shotLaneEdge: 'rgba(255,154,60,0.6)',
  shotLaneProgress: 'rgba(255,154,60,0.22)',
  blastFill: 'rgba(255,90,60,0.1)',
  blastEdge: 'rgba(255,90,60,0.8)',
  blastProgress: 'rgba(255,90,60,0.28)',
  moveRing: 'rgb(110,255,150)',
  attackMoveRing: 'rgb(255,100,100)',
  attackPop: 'rgb(255,80,80)',
  nearMiss: 'rgb(255,200,60)',
  cancelText: 'rgb(255,200,60)',
  damageText: 'rgb(255,90,90)',
  killText: 'rgb(200,155,60)',
  hpHigh: '#3fb950',
  hpMid: '#d29922',
  hpLow: '#f85149',
};

// Okabe–Ito: vermillion #D55E00, orange #E69F00, reddish purple #CC79A7,
// bluish green #009E73, yellow #F0E442, sky blue #56B4E9.
export const COLORBLIND: Readonly<Palette> = {
  enemy: {
    grunt: '#d55e00',
    runner: '#e69f00',
    tank: '#cc79a7',
    dasher: '#009e73',
    spitter: '#f0e442',
    brawler: '#d55e00',
    melee: '#e69f00',
    ranged: '#cc79a7',
    decoy: '#8a96a3',
    priority: '#f0e442',
  },
  allMarkers: true,
  pip: '#f5f5f5',
  pipEmpty: 'rgba(255,255,255,0.18)',
  lastHitTick: '#56b4e9',
  missedText: 'rgb(190,190,190)',
  player: '#56b4e9',
  playerHurt: '#ffffff',
  playerEdge: '#e8f4fc',
  projectile: '#ffffff',
  range: 'rgba(86,180,233,0.3)',
  moveLine: 'rgba(86,180,233,0.45)',
  attackMoveLine: 'rgba(213,94,0,0.5)',
  targetRing: '#ffffff',
  hoverRing: 'rgba(255,255,255,0.6)',
  windup: '#f0e442',
  timerFill: '#8a96a3',
  timerReady: '#ffffff',
  dasherLaneFill: 'rgba(0,158,115,0.14)',
  dasherLaneEdge: 'rgba(0,158,115,0.8)',
  dasherLaneProgress: 'rgba(0,158,115,0.32)',
  spitterAim: 'rgba(240,228,66,0.85)',
  swingFill: 'rgba(213,94,0,0.14)',
  swingEdge: 'rgba(213,94,0,0.9)',
  swingProgress: 'rgba(213,94,0,0.38)',
  bolt: '#f0e442',
  boltEdge: '#3a3500',
  boltTrail: 'rgba(240,228,66,0.35)',
  caster: '#cc79a7',
  casterActive: '#f0e442',
  shotLaneFill: 'rgba(230,159,0,0.1)',
  shotLaneEdge: 'rgba(230,159,0,0.75)',
  shotLaneProgress: 'rgba(230,159,0,0.28)',
  blastFill: 'rgba(213,94,0,0.12)',
  blastEdge: 'rgba(213,94,0,0.9)',
  blastProgress: 'rgba(213,94,0,0.32)',
  moveRing: 'rgb(86,180,233)',
  attackMoveRing: 'rgb(213,94,0)',
  attackPop: 'rgb(255,255,255)',
  nearMiss: 'rgb(240,228,66)',
  cancelText: 'rgb(240,228,66)',
  damageText: 'rgb(230,159,0)',
  killText: 'rgb(240,228,66)',
  hpHigh: '#56b4e9',
  hpMid: '#e69f00',
  hpLow: '#d55e00',
};
