// Things that happened during a tick. The renderer turns these into FX and the
// audio layer into sounds; the sim never draws or plays anything itself.

export type SimEventType =
  | 'moveOrder' // ground right-click (green ring)
  | 'attackMoveOrder' // attack-move with no target in range (red ring)
  | 'attackOrder' // an enemy was targeted (red ring on the enemy)
  | 'nearMiss' // ground right-click close to an enemy (yellow X)
  | 'cancel' // moved during wind-up
  | 'fire' // projectile released
  | 'hit' // projectile landed
  | 'kill' // enemy died; value = score
  | 'damage' // player took damage (contact or bolt); value = amount
  | 'dashWindup' // a dasher started showing its lane
  | 'enemyShot' // a spitter released a bolt
  | 'boltBlocked' // a bolt hit a pillar or wall
  | 'runEnd'; // value = 1 survived, 0 caught

export interface SimEvent {
  type: SimEventType;
  x: number;
  y: number;
  value: number;
  /** Tick the event happened on. */
  tick: number;
}
