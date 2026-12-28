// Mutable per-frame gameplay state shared between the 3D loop, HUD and debug/test hooks.
// Kept outside React so walking, camera orbiting and animation never trigger re-renders.
import * as THREE from 'three';
import { SPAWN_POINT } from '../config/layout';
import { playerGroundY } from '../world/terrainMath';

export type PromptKind = 'brazier' | 'shrine' | 'rest';

export interface InteractionPrompt {
  kind: PromptKind;
  id: string;
  label: string;
  hint: string;
  enabled: boolean;
}

export type CameraMode = 'follow' | 'override' | 'title' | 'cine';

export const runtime = {
  ready: false,
  frame: 0,
  fps: 0,
  fpsFrames: 0,
  fpsSince: 0,
  lastDt: 0,
  player: {
    pos: new THREE.Vector3(SPAWN_POINT.x, playerGroundY(SPAWN_POINT.x, SPAWN_POINT.z), SPAWN_POINT.z),
    yaw: Math.PI,
    vy: 0,
    grounded: true,
    speed: 0,
    velocity: new THREE.Vector3(),
    sprinting: false,
    stamina: 100,
    exhausted: false,
    landTime: 0,
    interactTime: 0,
    airTime: 0,
    inChapel: false,
    stepCount: 0,
  },
  input: {
    fwd: false,
    back: false,
    left: false,
    right: false,
    sprint: false,
    jump: false,
    interact: false,
    camLeft: false,
    camRight: false,
  },
  camera: {
    mode: 'follow' as CameraMode,
    yaw: Math.PI,
    pitch: 0.18,
    dist: 4.9,
    fov: 55,
    overridePos: new THREE.Vector3(0, 3, 30),
    overrideLook: new THREE.Vector3(0, 6, -30),
    overrideFov: 55,
    // title / cinematic camera targets driven by GSAP
    freePos: new THREE.Vector3(16, 6.5, 29),
    freeLook: new THREE.Vector3(0, 7.5, -30),
    freeFov: 50,
  },
  prompt: null as InteractionPrompt | null,
  dialogOpen: false,
  cineLock: false,
  simSpeed: 1,
  lastChapelEnter: 0,
  lastRestAt: 0,
  /** Last sampled renderer counters (draw calls, triangles, GPU resources). */
  render: { calls: 0, triangles: 0, geometries: 0, textures: 0, programs: 0 },
  stepOnce: null as ((dt: number) => void) | null,
  requestPointerLock: null as (() => void) | null,
  teleport: null as ((x: number, z: number, yaw?: number) => void) | null,
  rapierStep: null as (() => void) | null,
};

export type Runtime = typeof runtime;

export function resetRuntimePlayer(x = SPAWN_POINT.x, z = SPAWN_POINT.z, yaw = SPAWN_POINT.yaw) {
  const p = runtime.player;
  p.pos.set(x, playerGroundY(x, z), z);
  p.yaw = yaw;
  p.vy = 0;
  p.grounded = true;
  p.speed = 0;
  p.velocity.set(0, 0, 0);
  p.sprinting = false;
  p.stamina = 100;
  p.exhausted = false;
  p.landTime = 0;
  p.interactTime = 0;
  p.inChapel = false;
  runtime.camera.yaw = yaw;
  runtime.camera.pitch = 0.18;
  runtime.camera.mode = 'follow';
  runtime.prompt = null;
  runtime.input.fwd = runtime.input.back = runtime.input.left = runtime.input.right = false;
  runtime.input.sprint = runtime.input.jump = runtime.input.interact = false;
  runtime.cineLock = false;
}

export function setCameraOrbit(yaw: number, pitch: number, dist?: number) {
  runtime.camera.yaw = yaw;
  runtime.camera.pitch = Math.max(-0.35, Math.min(1.05, pitch));
  if (dist !== undefined) runtime.camera.dist = Math.max(2, Math.min(10, dist));
}
