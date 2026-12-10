// Things that happened during a tick. The renderer turns these into FX and the
// audio layer into sounds; the sim never draws or plays anything itself.

export type SimEventType =
  | 'moveOrder' // ground right-click (green ring); value = 1 if it was a near-miss
  | 'attackMoveOrder' // attack-move with no target in range (red ring)
  | 'attackOrder' // an enemy was targeted (red ring on the enemy)
  | 'targetClick' // a right-click landed on an enemy; at the click point (run review only)
  | 'nearMiss' // ground right-click close to an enemy (yellow X)
  | 'cancel' // moved during wind-up; at the player
  | 'fire' // projectile released
  | 'hit' // projectile landed
  | 'kill' // enemy died; value = score
  | 'damage' // player took damage (contact or bolt), at the player; value = amount
  | 'dashWindup' // a dasher started showing its lane
  | 'swingWindup' // kiting: a fighter started winding up a melee swing
  | 'whiff' // kiting: a swing missed you; at the fighter
  | 'enemyShot' // a spitter released a bolt
  | 'boltBlocked' // a bolt hit a pillar or wall
  | 'blastWarn' // skillshot dodge: a ground blast was marked
  | 'blastLanded' // skillshot dodge: a ground blast landed; value = 1 if it hit you
  | 'minionLost' // last-hitting: a minion died to the allied wave; value = 1 if your shot was late
  | 'newMark' // target focus: a unit was marked
  | 'wrongTarget' // target focus: you ordered an attack on an unmarked unit
  | 'runEnd'; // value = 1 survived, 0 caught

export interface SimEvent {
  type: SimEventType;
  x: number;
  y: number;
  value: number;
  /** Tick the event happened on. */
  tick: number;
}
