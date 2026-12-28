// World layout for Phase 1 — the Awakening District. Shared by renderers, colliders, quest
// logic, minimap and tests so every system agrees where things are.
import { CHAPEL_FLOOR_Y, SPAWN, terrainHeight, pathX } from '../world/terrainMath';

export const CHAPEL = {
  centerX: 0,
  zFront: -8.0,
  zBack: -38.0,
  innerHalfW: 6.5,
  outerHalfW: 7.8,
  wallH: 13.0,
  facadeH: 16.5,
  towerH: 22.0,
  doorHalfW: 2.2,
  doorH: 8.0,
  floorY: CHAPEL_FLOOR_Y,
  columnXs: [-4.6, 4.6],
  columnZs: [-13.4, -18.6, -23.8, -29.0],
  columnH: 9.6,
  columnR: 0.52,
};

export const SHRINE = {
  x: 0,
  y: CHAPEL_FLOOR_Y + 0.16,
  z: -34.0,
  interactZ: -31.4,
  radius: 3.6,
};

export const DAIS = {
  xMin: -3.8,
  xMax: 3.8,
  zMin: -37.2,
  zMax: -31.2,
  top: CHAPEL_FLOOR_Y + 0.16,
};

export type BrazierId = 'court' | 'west' | 'east';
export interface BrazierDef {
  id: BrazierId;
  name: string;
  x: number;
  z: number;
  y: number;
}
export const BRAZIERS: BrazierDef[] = [
  { id: 'court', name: 'Courtyard Brazier', x: -5.4, z: -1.6, y: terrainHeight(-5.4, -1.6) },
  { id: 'west', name: 'Western Nave Brazier', x: -2.9, z: -12.2, y: CHAPEL_FLOOR_Y },
  { id: 'east', name: 'Eastern Nave Brazier', x: 2.9, z: -12.2, y: CHAPEL_FLOOR_Y },
];

export const CHECKPOINT = {
  id: 'rest',
  name: "Warden's Rest",
  x: 11.5,
  z: 5.2,
  y: terrainHeight(11.5, 5.2),
  radius: 3.2,
};

export const STATUE = { x: -12.5, z: 2.2, y: terrainHeight(-12.5, 2.2) };
export const GRAVEYARD = { x: 26, z: 9, radius: 15, gateX: 17.5, gateZ: 22 };

export const SPAWN_POINT = {
  x: SPAWN.x,
  z: SPAWN.z,
  y: terrainHeight(SPAWN.x, SPAWN.z),
  yaw: Math.PI, // model faces +Z; π faces north toward the chapel
};

export const VIEWPOINTS = {
  vista: { pos: [SPAWN.x - 1.5, 2.4, SPAWN.z + 5.5], look: [1.5, 8.5, -60], fov: 55 },
  sanctuary: { pos: [0.9, 2.35, -21.5], look: [-0.2, 2.2, -34.5], fov: 58 },
  closeup: { pos: [SPAWN.x - 1.85, 1.52, SPAWN.z + 2.75], look: [SPAWN.x, 1.02, SPAWN.z], fov: 36 },
};

export interface BoxColliderDef {
  type: 'box';
  pos: [number, number, number];
  half: [number, number, number];
  rotY?: number;
  tag?: string;
}
export interface CylinderColliderDef {
  type: 'cylinder';
  pos: [number, number, number];
  radius: number;
  halfHeight: number;
  tag?: string;
}
export type ColliderDef = BoxColliderDef | CylinderColliderDef;

/** Static colliders for the chapel, shrine, braziers, checkpoint and key ruins. */
export const COLLIDERS: ColliderDef[] = [
  // facade left / right of door
  { type: 'box', pos: [-5.0, 8.25, CHAPEL.zFront - 0.3], half: [2.9, 8.25, 0.75], tag: 'facade' },
  { type: 'box', pos: [5.0, 8.25, CHAPEL.zFront - 0.3], half: [2.9, 8.25, 0.75], tag: 'facade' },
  // lintel above the door
  { type: 'box', pos: [0, 12.2, CHAPEL.zFront - 0.3], half: [2.3, 4.3, 0.75], tag: 'facade' },
  // side walls (continuous)
  {
    type: 'box',
    pos: [-CHAPEL.innerHalfW - 0.65, 6.5, -23.0],
    half: [0.65, 6.5, 15.2],
    tag: 'side-wall',
  },
  {
    type: 'box',
    pos: [CHAPEL.innerHalfW + 0.65, 6.5, -23.0],
    half: [0.65, 6.5, 15.2],
    tag: 'side-wall',
  },
  // apse wall
  { type: 'box', pos: [0, 8.25, CHAPEL.zBack - 0.3], half: [7.8, 8.25, 0.75], tag: 'apse' },
  // columns
  ...CHAPEL.columnXs.flatMap((x) =>
    CHAPEL.columnZs.map(
      (z): BoxColliderDef => ({
        type: 'box',
        pos: [x, CHAPEL.floorY + CHAPEL.columnH * 0.5, z],
        half: [0.62, CHAPEL.columnH * 0.5, 0.62],
        tag: 'column',
      }),
    ),
  ),
  // shrine plinth
  { type: 'box', pos: [SHRINE.x, SHRINE.y + 0.55, SHRINE.z], half: [1.45, 0.6, 1.05], tag: 'shrine' },
  { type: 'box', pos: [SHRINE.x, SHRINE.y + 1.6, SHRINE.z - 0.15], half: [0.72, 1.1, 0.45], tag: 'shrine' },
  // braziers
  ...BRAZIERS.map(
    (b): CylinderColliderDef => ({
      type: 'cylinder',
      pos: [b.x, b.y + 0.7, b.z],
      radius: 0.55,
      halfHeight: 0.7,
      tag: 'brazier',
    }),
  ),
  // checkpoint fire pit
  { type: 'cylinder', pos: [CHECKPOINT.x, CHECKPOINT.y + 0.35, CHECKPOINT.z], radius: 1.05, halfHeight: 0.35, tag: 'rest' },
  // statue plinth
  { type: 'box', pos: [STATUE.x, STATUE.y + 1.1, STATUE.z], half: [0.95, 1.15, 0.95], tag: 'statue' },
];

/** World-to-minimap helpers (map shows the plateau top). */
export const MINIMAP_BOUNDS = { minX: -62, maxX: 62, minZ: -52, maxZ: 50 };

export function describeLocation(x: number, z: number): string {
  if (Math.abs(x) < 7 && z < -8 && z > -38.5) return 'Chapel of First Light';
  if (z > 14) return 'Pilgrims’ Approach';
  if (x > 14 && z > -2) return 'Ashen Graveyard';
  return 'Awakening District';
}

export { pathX };
