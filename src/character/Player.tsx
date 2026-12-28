import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CapsuleCollider, RigidBody, useRapier, type RapierCollider, type RapierContext, type RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { BRAZIERS, CHECKPOINT, SHRINE, SPAWN_POINT } from '../config/layout';
import { FIRST_EMBER_QUEST } from '../game/content';
import { useGameStore } from '../store/gameStore';
import { useUiStore } from '../store/uiStore';
import { saveNow } from '../systems/save';
import { audio } from '../systems/audio';
import { clampToPlateau, playerGroundY, terrainHeight } from '../world/terrainMath';
import { runtime, type InteractionPrompt } from './runtime';
import CharacterRig from './CharacterRig';

export const CHAR_HALF_HEIGHT = 0.56;
export const CHAR_RADIUS = 0.33;
export const CHAR_BOTTOM = CHAR_HALF_HEIGHT + CHAR_RADIUS; // capsule centre → feet

const WALK_SPEED = 3.9;
const SPRINT_SPEED = 6.8;
const GRAVITY = 20;
const JUMP_V = 6.9;

function findPrompt(px: number, pz: number): InteractionPrompt | null {
  const gs = useGameStore.getState();
  const q = gs.quests[FIRST_EMBER_QUEST.id];
  const status = q?.status ?? 'available';
  let best: (InteractionPrompt & { d: number }) | null = null;
  const consider = (p: InteractionPrompt, d: number, max: number) => {
    if (d < max && (!best || d < best.d)) best = { ...p, d };
  };

  // braziers
  for (const b of BRAZIERS) {
    const d = Math.hypot(px - b.x, pz - b.z);
    const lit = !!q?.objectives[`brazier-${b.id}`];
    const enabled = status === 'active' && !lit;
    consider(
      {
        kind: 'brazier',
        id: b.id,
        label: lit ? `${b.name} — already burning` : gs.settings.showHud ? `Kindle the ${b.name}` : `Kindle ${b.name}`,
        hint: enabled ? 'E' : '',
        enabled,
      },
      d,
      3.0,
    );
  }

  // shrine (approach from inside the nave, in front of the dais)
  {
    const d = Math.hypot(px - SHRINE.x, (pz - SHRINE.interactZ) * 0.85);
    const allLit = ['court', 'west', 'east'].every((k) => q?.objectives[`brazier-${k}`]);
    const label =
      status === 'available'
        ? 'Seek the Shrine of First Light'
        : status === 'active'
          ? allLit
            ? 'Confirm your deed at the Shrine'
            : 'Pray at the Shrine of First Light'
          : 'Shrine of First Light';
    consider({ kind: 'shrine', id: 'shrine', label, hint: 'E', enabled: true }, d, 3.4);
  }

  // checkpoint fire
  {
    const d = Math.hypot(px - CHECKPOINT.x, pz - CHECKPOINT.z);
    consider({ kind: 'rest', id: 'rest', label: 'Rest at Warden’s Rest', hint: 'E', enabled: true }, d, CHECKPOINT.radius);
  }

  const chosen = best as (InteractionPrompt & { d: number }) | null;
  if (!chosen) return null;
  const { d: _d, ...prompt } = chosen;
  void _d;
  return prompt;
}

export default function Player() {
  const bodyRef = useRef<RapierRigidBody>(null);
  const colliderRef = useRef<RapierCollider>(null);
  const controllerRef = useRef<ReturnType<RapierContext['world']['createCharacterController']> | null>(null);
  const charRef = useRef<THREE.Group>(null);
  const camPosRef = useRef(new THREE.Vector3(SPAWN_POINT.x, 4.5, SPAWN_POINT.z + 8));
  const camDistRef = useRef(5.2);
  const stepAccum = useRef(0);
  const distAccum = useRef(0);
  const playAccum = useRef(0);
  const staminaDelay = useRef(0);
  const pointerWasLocked = useRef(false);
  const { world, rapier } = useRapier();
  const { camera, gl } = useThree();

  const tmp = useMemo(
    () => ({
      fwd: new THREE.Vector3(),
      right: new THREE.Vector3(),
      wish: new THREE.Vector3(),
      target: new THREE.Vector3(),
      desiredCam: new THREE.Vector3(),
      offset: new THREE.Vector3(),
      look: new THREE.Vector3(),
    }),
    [],
  );

  // ---- character controller lifecycle ----
  useEffect(() => {
    const controller = world.createCharacterController(0.02);
    controller.setUp({ x: 0, y: 1, z: 0 });
    controller.enableAutostep(0.42, 0.22, true);
    controller.enableSnapToGround(0.5);
    controller.setMaxSlopeClimbAngle((52 * Math.PI) / 180);
    controller.setMinSlopeSlideAngle((36 * Math.PI) / 180);
    controller.setApplyImpulsesToDynamicBodies(false);
    controller.setCharacterMass(82);
    controller.setSlideEnabled(true);
    controllerRef.current = controller;
    return () => {
      controllerRef.current = null;
      try {
        world.removeCharacterController(controller);
      } catch {
        /* ignore */
      }
    };
  }, [world]);

  // ---- keyboard & mouse input ----
  useEffect(() => {
    const isTyping = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      const ui = useUiStore.getState();
      if (e.code === 'Escape') {
        if (ui.dialogOpen) {
          ui.setDialogOpen(false);
          audio.sfx('close');
          e.preventDefault();
          return;
        }
        if (ui.screen === 'playing') {
          if (ui.paused) {
            ui.closePause();
            audio.sfx('close');
          } else {
            ui.openPause();
            audio.sfx('open');
          }
          e.preventDefault();
        }
        return;
      }
      if (ui.screen !== 'playing' || ui.paused || ui.dialogOpen) return;
      const inp = runtime.input;
      switch (e.code) {
        case 'KeyW':
          inp.fwd = true;
          break;
        case 'KeyS':
          inp.back = true;
          break;
        case 'KeyA':
          inp.left = true;
          break;
        case 'KeyD':
          inp.right = true;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          inp.sprint = true;
          break;
        case 'Space':
          if (!e.repeat) inp.jump = true;
          e.preventDefault();
          break;
        case 'KeyE':
          if (!e.repeat) inp.interact = true;
          break;
        case 'ArrowLeft':
          inp.camLeft = true;
          e.preventDefault();
          break;
        case 'ArrowRight':
          inp.camRight = true;
          e.preventDefault();
          break;
        case 'ArrowUp':
          runtime.camera.pitch = Math.max(-0.3, runtime.camera.pitch - 0.04);
          break;
        case 'ArrowDown':
          runtime.camera.pitch = Math.min(1.05, runtime.camera.pitch + 0.04);
          break;
        default:
          break;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const inp = runtime.input;
      switch (e.code) {
        case 'KeyW':
          inp.fwd = false;
          break;
        case 'KeyS':
          inp.back = false;
          break;
        case 'KeyA':
          inp.left = false;
          break;
        case 'KeyD':
          inp.right = false;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          inp.sprint = false;
          break;
        case 'ArrowLeft':
          inp.camLeft = false;
          break;
        case 'ArrowRight':
          inp.camRight = false;
          break;
        default:
          break;
      }
    };
    const onBlur = () => {
      const inp = runtime.input;
      inp.fwd = inp.back = inp.left = inp.right = inp.sprint = inp.camLeft = inp.camRight = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== gl.domElement) return;
      const ui = useUiStore.getState();
      if (ui.screen !== 'playing' || ui.paused || ui.dialogOpen) return;
      const s = useGameStore.getState().settings;
      const sens = 0.0023 * s.sensitivity;
      runtime.camera.yaw -= e.movementX * sens;
      runtime.camera.pitch = Math.max(-0.3, Math.min(1.05, runtime.camera.pitch + e.movementY * sens * 0.9 * (s.invertY ? -1 : 1)));
    };
    const onLockChange = () => {
      const locked = document.pointerLockElement === gl.domElement;
      const ui = useUiStore.getState();
      if (!locked && pointerWasLocked.current && ui.screen === 'playing' && !ui.paused && !ui.dialogOpen) {
        ui.openPause();
      }
      pointerWasLocked.current = locked;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('pointerlockchange', onLockChange);
    runtime.requestPointerLock = () => {
      try {
        const p = gl.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
        if (p && typeof p.catch === 'function') p.catch(() => undefined);
      } catch {
        /* pointer lock is optional (e.g. headless browsers) */
      }
    };
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('pointerlockchange', onLockChange);
      runtime.requestPointerLock = null;
    };
  }, [gl]);

  // sync body to runtime position on mount (spawn / debug teleports)
  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const p = runtime.player.pos;
    body.setTranslation({ x: p.x, y: p.y + CHAR_BOTTOM, z: p.z }, true);
    body.setNextKinematicTranslation({ x: p.x, y: p.y + CHAR_BOTTOM, z: p.z });
  }, []);

  const step = useCallback(
    (dt: number) => {
      const body = bodyRef.current;
      const collider = colliderRef.current;
      const controller = controllerRef.current;
      if (!body || !collider || !controller) return;

      const p = runtime.player;
      const inp = runtime.input;
      const cam = runtime.camera;
      const gs = useGameStore.getState();
      const dtClamped = Math.min(0.05, Math.max(0.0005, dt));
      const t = gs.settings;

      // ---------- camera keyboard orbit ----------
      if (inp.camLeft) cam.yaw += 1.9 * dtClamped;
      if (inp.camRight) cam.yaw -= 1.9 * dtClamped;

      // ---------- movement input relative to camera ----------
      const cy = cam.yaw;
      tmp.fwd.set(Math.sin(cy), 0, Math.cos(cy));
      tmp.right.set(-Math.cos(cy), 0, Math.sin(cy));
      const ix = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      const iz = (inp.fwd ? 1 : 0) - (inp.back ? 1 : 0);
      tmp.wish.set(0, 0, 0).addScaledVector(tmp.fwd, iz).addScaledVector(tmp.right, ix);
      const hasInput = tmp.wish.lengthSq() > 0.0001;
      if (hasInput) tmp.wish.normalize();

      const wantsSprint = inp.sprint && hasInput && !p.exhausted;
      p.sprinting = wantsSprint;
      const targetSpeed = wantsSprint ? SPRINT_SPEED : WALK_SPEED;

      const accel = p.grounded ? 26 : 9;
      const a = Math.min(1, dtClamped * accel);
      p.velocity.x += (tmp.wish.x * targetSpeed - p.velocity.x) * a;
      p.velocity.z += (tmp.wish.z * targetSpeed - p.velocity.z) * a;
      if (!hasInput && p.grounded) {
        const f = Math.min(1, dtClamped * 18);
        p.velocity.x -= p.velocity.x * f;
        p.velocity.z -= p.velocity.z * f;
      }

      // ---------- jump & gravity ----------
      if (inp.jump) {
        inp.jump = false;
        if (p.grounded) {
          p.vy = JUMP_V;
          p.grounded = false;
          p.airTime = 0;
          audio.sfx('jump');
        }
      }
      if (p.grounded) {
        p.vy = -1.4; // constant downforce keeps the capsule glued to slopes and steps
      } else {
        p.vy = Math.max(-34, p.vy - GRAVITY * dtClamped);
        p.airTime += dtClamped;
      }

      // ---------- kinematic character controller ----------
      const cur = body.translation();
      const desired = { x: p.velocity.x * dtClamped, y: p.vy * dtClamped, z: p.velocity.z * dtClamped };
      controller.computeColliderMovement(collider, desired);
      const mv = controller.computedMovement();
      const hitGround = controller.computedGrounded();

      let nx = cur.x + mv.x;
      let ny = cur.y + mv.y;
      let nz = cur.z + mv.z;

      // keep the player inside the playable plateau (cliff lip safety net)
      const clamped = clampToPlateau({ x: nx, z: nz });
      if (clamped) {
        nx = Math.max(-60, Math.min(60, nx));
        // re-evaluate using clamped coordinates
        const cp = { x: cur.x + mv.x, z: cur.z + mv.z };
        clampToPlateau(cp);
        nx = cp.x;
        nz = cp.z;
      }
      // hard floor safety (never fall through the world)
      const groundBase = playerGroundY(nx, nz);
      const minY = groundBase + CHAR_BOTTOM - 0.35;
      if (ny < minY) {
        ny = groundBase + CHAR_BOTTOM;
        if (p.vy < -6) {
          p.landTime = 0.24;
          audio.sfx('land');
        }
        p.vy = 0;
        p.grounded = true;
      }

      const wasGrounded = p.grounded;
      if (hitGround && p.vy <= 0.01) {
        if (!wasGrounded && p.vy < -4.5) {
          p.landTime = 0.24;
          audio.sfx('land');
        }
        if (p.vy < 0) p.vy = 0;
        p.grounded = true;
      } else if (p.grounded && p.vy <= 0) {
        // walking off a ledge / into the air
        if (!clamped) p.grounded = false;
      }
      if (p.grounded) p.airTime = 0;

      body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
      const footY = ny - CHAR_BOTTOM;
      p.pos.set(nx, footY, nz);

      // ---------- actual speed & facing ----------
      const hdx = mv.x;
      const hdz = mv.z;
      const actualSpeed = Math.min(9, Math.hypot(hdx, hdz) / dtClamped);
      // when blocked by a wall, velocity into the wall is bled off so the pose settles
      if (hasInput && actualSpeed < 0.5 && dtClamped > 0.001) {
        p.velocity.x *= 0.7;
        p.velocity.z *= 0.7;
      }
      p.speed = p.grounded ? actualSpeed : Math.max(actualSpeed, hasInput ? targetSpeed * 0.65 : actualSpeed);
      if (hasInput) {
        const targetYaw = Math.atan2(tmp.wish.x, tmp.wish.z);
        let dy = targetYaw - p.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        p.yaw += dy * Math.min(1, dtClamped * 12);
      }
      if (p.landTime > 0) p.landTime = Math.max(0, p.landTime - dtClamped);
      if (p.interactTime > 0) p.interactTime = Math.max(0, p.interactTime - dtClamped);

      // ---------- stamina ----------
      if (wantsSprint && actualSpeed > 4.2) {
        p.stamina = Math.max(0, p.stamina - 15 * dtClamped);
        staminaDelay.current = 0.7;
        if (p.stamina <= 0.5) p.exhausted = true;
      } else {
        staminaDelay.current = Math.max(0, staminaDelay.current - dtClamped);
        if (staminaDelay.current <= 0) p.stamina = Math.min(100, p.stamina + (p.exhausted ? 15 : 22) * dtClamped);
        if (p.exhausted && p.stamina >= 30) p.exhausted = false;
      }

      // ---------- footsteps & stat accumulation ----------
      if (p.grounded && actualSpeed > 0.8) {
        stepAccum.current += actualSpeed * dtClamped;
        const stride = actualSpeed > 4.6 ? 2.2 : 1.65;
        if (stepAccum.current >= stride) {
          stepAccum.current = 0;
          p.stepCount++;
          const inStone = p.pos.z < -8.6 && Math.abs(p.pos.x) < 7 && p.pos.z > -38;
          audio.sfx(inStone ? 'step-stone' : 'step-grass');
        }
        distAccum.current += Math.hypot(hdx, hdz);
        if (distAccum.current >= 0.75) {
          gs.addDistance(distAccum.current);
          distAccum.current = 0;
        }
      }
      playAccum.current += dtClamped;
      if (playAccum.current >= 1) {
        gs.addPlayTime(playAccum.current);
        playAccum.current = 0;
      }

      // ---------- chapel threshold trigger ----------
      const insideNow = Math.abs(nx) < 6.25 && nz < -8.7 && nz > -37.3;
      if (insideNow) {
        p.inChapel = true;
        // enterChapel() is idempotent; calling it while inside also covers accepting the quest
        // from the shrine while already standing in the chapel.
        const st = useGameStore.getState();
        const pq = st.quests[FIRST_EMBER_QUEST.id];
        if ((!st.flags.visitedChapel || (pq && pq.status === 'active' && !pq.objectives.enter)) && runtime.lastChapelEnter !== runtime.frame) {
          runtime.lastChapelEnter = runtime.frame;
          st.enterChapel();
        }
      } else if (p.inChapel) {
        p.inChapel = false;
      }

      // ---------- interaction prompt & action ----------
      let prompt = findPrompt(nx, nz);
      const ui = useUiStore.getState();
      if (ui.dialogOpen || ui.screen !== 'playing' || ui.paused) prompt = null;
      runtime.prompt = prompt;
      if (inp.interact) {
        inp.interact = false;
        if (prompt && prompt.enabled && !ui.dialogOpen) {
          const store = useGameStore.getState();
          if (prompt.kind === 'brazier') {
            if (store.kindleBrazier(prompt.id as 'court' | 'west' | 'east')) {
              audio.sfx('ignite');
              p.interactTime = 0.75;
              void saveNow('quest');
            } else {
              audio.sfx('deny');
            }
          } else if (prompt.kind === 'shrine') {
            p.interactTime = 0.75;
            audio.sfx('open');
            ui.setDialogOpen(true);
            runtime.dialogOpen = true;
            if (document.pointerLockElement) document.exitPointerLock();
          } else if (prompt.kind === 'rest') {
            const now = performance.now();
            if (now - runtime.lastRestAt > 1200) {
              runtime.lastRestAt = now;
              p.interactTime = 0.75;
              store.restAtCheckpoint();
              audio.sfx('rest');
              ui.showCinematic('rest', { title: 'Warden’s Rest', subtitle: 'Strength returns to weary bones.', lines: ['Health restored'] }, 2400);
              void saveNow('rest');
            }
          }
        }
      }

      // ---------- character transform ----------
      const g = charRef.current;
      if (g) {
        g.position.set(nx, footY, nz);
        g.rotation.y = p.yaw;
      }

      // ---------- camera ----------
      if (cam.mode === 'follow') {
        // gently drift the camera back toward the player after debug teleports
        tmp.target.set(nx, footY + 1.5, nz);
        const cosP = Math.cos(cam.pitch);
        tmp.offset.set(-Math.sin(cam.yaw) * cosP, Math.sin(cam.pitch), -Math.cos(cam.yaw) * cosP);
        const maxDist = cam.dist;
        let allowed = maxDist;
        const ray = new rapier.Ray(tmp.target, tmp.offset);
        const hit = world.castRay(ray, maxDist, true, undefined, undefined, collider, body);
        if (hit && hit.timeOfImpact < allowed) allowed = Math.max(1.15, hit.timeOfImpact - 0.22);
        const groundCamY = terrainHeight(tmp.target.x + tmp.offset.x * allowed, tmp.target.z + tmp.offset.z * allowed) + 0.38;
        tmp.desiredCam.copy(tmp.target).addScaledVector(tmp.offset, allowed);
        if (tmp.desiredCam.y < groundCamY) tmp.desiredCam.y = groundCamY;
        // fast pull-in when blocked, smooth ease out
        camDistRef.current =
          allowed < camDistRef.current
            ? THREE.MathUtils.lerp(camDistRef.current, allowed, Math.min(1, dtClamped * 20))
            : THREE.MathUtils.lerp(camDistRef.current, allowed, Math.min(1, dtClamped * 5));
        tmp.desiredCam.copy(tmp.target).addScaledVector(tmp.offset, camDistRef.current);
        if (tmp.desiredCam.y < groundCamY) tmp.desiredCam.y = groundCamY;
        const k = 1 - Math.exp(-dtClamped * 16);
        camPosRef.current.lerp(tmp.desiredCam, k);
        // avoid the camera sinking under the terrain while smoothing
        const ccg = terrainHeight(camPosRef.current.x, camPosRef.current.z) + 0.38;
        if (camPosRef.current.y < ccg) camPosRef.current.y = ccg;
        camera.position.copy(camPosRef.current);
        tmp.look.copy(tmp.target);
        tmp.look.y += 0.18;
        camera.lookAt(tmp.look);
        if (Math.abs((camera as THREE.PerspectiveCamera).fov - cam.fov) > 0.01) {
          (camera as THREE.PerspectiveCamera).fov = cam.fov;
          (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
        }
      }
      void t;
    },
    [rapier, world, camera, tmp],
  );

  // expose synchronous simulation stepping for automated tests (dt fixed at 1/60)
  useEffect(() => {
    runtime.stepOnce = (dt: number) => step(dt);
    runtime.rapierStep = () => {
      try {
        world.step();
      } catch {
        /* ignore */
      }
    };
    runtime.teleport = (x: number, z: number, yaw?: number) => {
      const p = runtime.player;
      const y = playerGroundY(x, z);
      p.pos.set(x, y, z);
      if (yaw !== undefined) {
        p.yaw = yaw;
        runtime.camera.yaw = yaw;
      }
      p.vy = 0;
      p.grounded = true;
      p.speed = 0;
      p.velocity.set(0, 0, 0);
      p.landTime = 0;
      const b = bodyRef.current;
      if (b) {
        b.setTranslation({ x, y: y + CHAR_BOTTOM + 0.02, z }, true);
        b.setNextKinematicTranslation({ x, y: y + CHAR_BOTTOM + 0.02, z });
      }
      camDistRef.current = runtime.camera.dist;
      camPosRef.current.set(x - Math.sin(runtime.camera.yaw) * 4.9, y + 2.8, z - Math.cos(runtime.camera.yaw) * 4.9);
    };
    return () => {
      runtime.stepOnce = null;
      runtime.rapierStep = null;
      runtime.teleport = null;
    };
  }, [step, world]);

  // ---------- per-frame driver ----------
  const haltRef = useRef(false);
  useFrame((state, rawDt) => {
    const ui = useUiStore.getState();
    const dt = Math.min(rawDt, 0.1);
    runtime.frame++;
    // fps meter (rolling 1s window)
    const now = state.clock.elapsedTime;
    if (now - runtime.fpsSince >= 1) {
      runtime.fps = runtime.fpsFrames / (now - runtime.fpsSince);
      runtime.fpsFrames = 0;
      runtime.fpsSince = now;
    }
    runtime.fpsFrames++;
    runtime.lastDt = dt;

    const active = ui.screen === 'playing' && !ui.paused && !ui.dialogOpen;
    runtime.dialogOpen = ui.dialogOpen;
    if (active) {
      haltRef.current = false;
      step(dt * runtime.simSpeed);
    } else {
      runtime.player.speed = 0;
      runtime.player.velocity.set(0, 0, 0);
      runtime.prompt = null;
      if (ui.screen === 'cinematic' || (ui.screen === 'playing' && runtime.camera.mode === 'cine')) {
        const cam = runtime.camera;
        camera.position.copy(cam.freePos);
        camera.lookAt(cam.freeLook);
        const pc = camera as THREE.PerspectiveCamera;
        if (Math.abs(pc.fov - cam.freeFov) > 0.01) {
          pc.fov = cam.freeFov;
          pc.updateProjectionMatrix();
        }
      } else if (runtime.camera.mode === 'override') {
        const cam = runtime.camera;
        camera.position.copy(cam.overridePos);
        camera.lookAt(cam.overrideLook);
        const pc = camera as THREE.PerspectiveCamera;
        if (Math.abs(pc.fov - cam.overrideFov) > 0.01) {
          pc.fov = cam.overrideFov;
          pc.updateProjectionMatrix();
        }
      }
    }

    // override camera works while playing too; make sure it wins over follow camera
    if (active && ui.screen === 'playing' && runtime.camera.mode === 'override') {
      const cam = runtime.camera;
      camera.position.copy(cam.overridePos);
      camera.lookAt(cam.overrideLook);
      const pc = camera as THREE.PerspectiveCamera;
      if (Math.abs(pc.fov - cam.overrideFov) > 0.01) {
        pc.fov = cam.overrideFov;
        pc.updateProjectionMatrix();
      }
    }
  });

  return (
    <>
      <RigidBody
        ref={bodyRef}
        type="kinematicPosition"
        position={[SPAWN_POINT.x, SPAWN_POINT.y + CHAR_BOTTOM + 0.05, SPAWN_POINT.z]}
        colliders={false}
        canSleep={false}
        userData={{ kind: 'player' }}
      >
        <CapsuleCollider ref={colliderRef} args={[CHAR_HALF_HEIGHT, CHAR_RADIUS]} friction={0} restitution={0} />
      </RigidBody>
      <group ref={charRef} position={[SPAWN_POINT.x, SPAWN_POINT.y, SPAWN_POINT.z]} rotation={[0, Math.PI, 0]} name="player">
        <CharacterRig />
      </group>
    </>
  );
}
