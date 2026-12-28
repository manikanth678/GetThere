// The Wanderer — an original, hand-built armoured knight. Every plate, strap and joint is
// constructed procedurally in code from PBR Poly Haven materials and animated procedurally
// (idle / walk / run / sprint / jump / land / interact) with no external rig or animation files.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../store/gameStore';
import { useModel, useTexSet } from '../world/tex';
import { boxGeo, cylGeo } from '../world/geo';
import { wind } from '../world/Cloth';
import { runtime } from './runtime';

const CLOAK_LEN = 1.52;

export default function CharacterRig() {
  const metal = useTexSet('metal', 8);
  const cloth = useTexSet('cloth', 4);
  const estoc = useModel('antique_estoc');

  const helmOn = useGameStore((s) => !!s.inventory['great-helm']?.equipped);
  const cuirassOn = useGameStore((s) => !!s.inventory['plate-cuirass']?.equipped);
  const cloakOn = useGameStore((s) => !!s.inventory['tattered-cloak']?.equipped);
  const handsOn = useGameStore((s) => !!s.inventory['vambraces']?.equipped);
  const feetOn = useGameStore((s) => !!s.inventory['greaves']?.equipped);
  const weaponOn = useGameStore((s) => !!s.inventory['antique-estoc']?.equipped);
  const ringOn = useGameStore((s) => !!s.inventory['ember-sigil']?.equipped);

  const mats = useMemo(() => {
    const base = {
      map: metal.diff,
      normalMap: metal.nor,
      roughnessMap: metal.arm,
      metalnessMap: metal.arm,
      aoMap: metal.arm,
      normalScale: new THREE.Vector2(0.85, 0.85),
      envMapIntensity: 1.15,
    };
    const steel = new THREE.MeshStandardMaterial({ ...base, color: 0x9aa2b0, metalness: 1, roughness: 0.58 });
    const darkSteel = new THREE.MeshStandardMaterial({ ...base, color: 0x555c69, metalness: 1, roughness: 0.72 });
    const brass = new THREE.MeshStandardMaterial({ ...base, color: 0xc8964c, metalness: 1, roughness: 0.48, envMapIntensity: 1.4 });
    const leather = new THREE.MeshStandardMaterial({
      map: cloth.diff,
      normalMap: cloth.nor,
      roughness: 0.92,
      metalness: 0,
      color: 0x5c4130,
      envMapIntensity: 0.35,
    });
    const strap = new THREE.MeshStandardMaterial({ map: cloth.diff, normalMap: cloth.nor, roughness: 0.95, metalness: 0, color: 0x3c2a1e, envMapIntensity: 0.3 });
    const tabard = new THREE.MeshStandardMaterial({ map: cloth.diff, normalMap: cloth.nor, roughness: 0.96, metalness: 0, color: 0x6f5a3c, envMapIntensity: 0.3 });
    const darkCloth = new THREE.MeshStandardMaterial({ map: cloth.diff, normalMap: cloth.nor, roughness: 0.98, metalness: 0, color: 0x4c4438, envMapIntensity: 0.3 });
    const eye = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.4, metalness: 0.2 });
    const glow = new THREE.MeshStandardMaterial({ color: 0xffc46b, emissive: 0xff8a28, emissiveIntensity: 2.6, metalness: 0.6, roughness: 0.3 });
    return { steel, darkSteel, brass, leather, strap, tabard, darkCloth, eye, glow };
  }, [metal, cloth]);

  const G = useMemo(() => {
    const box = (w: number, h: number, d: number, t = 0.42) => boxGeo(w, h, d, t);
    const cyl = (rt: number, rb: number, h: number, rad = 10, t = 0.38, open = false) => cylGeo(rt, rb, h, rad, t, open);
    // cloak with ragged hem
    const cloak = new THREE.PlaneGeometry(0.98, CLOAK_LEN, 10, 18);
    cloak.translate(0, -CLOAK_LEN / 2, 0);
    const cp = cloak.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i);
      const y = cp.getY(i);
      const v = -y / CLOAK_LEN;
      const xn = x / 0.49;
      // narrow at the collar, flare toward the hem
      cp.setX(i, x * (0.72 + 0.34 * v));
      if (v > 0.9) {
        const jag = 0.1 + 0.1 * Math.abs(Math.sin(x * 18.0 + 1.3)) + (Math.sin(x * 37.0) > 0.2 ? 0.07 : 0);
        cp.setY(i, -CLOAK_LEN + jag * (v - 0.9) * 10);
      }
      // folds
      cp.setZ(i, Math.sin(xn * 5.5) * 0.028 * (0.25 + v));
    }
    cloak.computeVertexNormals();

    const tabardPanel = new THREE.PlaneGeometry(0.24, 0.5, 2, 5);
    const tp = tabardPanel.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < tp.count; i++) {
      const y = tp.getY(i);
      if (y < -0.2) {
        const x = tp.getX(i);
        tp.setY(i, y - (Math.abs(x) < 0.04 ? 0.05 : Math.abs(x) > 0.09 ? 0.03 : 0));
      }
    }
    tabardPanel.computeVertexNormals();

    const visorSlit = box(0.205, 0.034, 0.04, 0.2);
    return {
      pelvis: box(0.4, 0.2, 0.27),
      belt: box(0.46, 0.085, 0.33, 0.3),
      buckle: box(0.1, 0.1, 0.035, 0.2),
      fauld: cyl(0.25, 0.32, 0.2, 12, 0.42, true),
      torsoCore: cyl(0.31, 0.22, 0.44, 12, 0.4),
      breast: new THREE.SphereGeometry(0.27, 18, 12),
      plackart1: box(0.4, 0.1, 0.34),
      plackart2: box(0.35, 0.085, 0.315),
      backPlate: box(0.44, 0.36, 0.08, 0.42),
      ridge: box(0.032, 0.4, 0.045, 0.2),
      medallion: new THREE.CylinderGeometry(0.058, 0.058, 0.026, 10),
      tasset: box(0.175, 0.25, 0.055, 0.34),
      tassetSide: box(0.06, 0.22, 0.2, 0.34),
      collar: cyl(0.17, 0.235, 0.13, 10, 0.36, true),
      gorget: new THREE.TorusGeometry(0.19, 0.052, 8, 16),
      mantle: cyl(0.3, 0.41, 0.19, 14, 0.42, true),
      pauldron: new THREE.SphereGeometry(0.142, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.6),
      pauldronRim: new THREE.TorusGeometry(0.13, 0.02, 6, 14),
      lame: box(0.25, 0.06, 0.27, 0.3),
      rivet: new THREE.SphereGeometry(0.016, 6, 5),
      upperArm: cyl(0.076, 0.068, 0.29, 8, 0.34),
      elbow: new THREE.SphereGeometry(0.09, 10, 8),
      forearm: cyl(0.09, 0.068, 0.27, 8, 0.3),
      vambraceFin: box(0.025, 0.25, 0.1, 0.22),
      hand: box(0.095, 0.115, 0.115, 0.22),
      knuckle: box(0.1, 0.045, 0.12, 0.22),
      ring: new THREE.TorusGeometry(0.046, 0.013, 6, 14),
      thigh: cyl(0.108, 0.088, 0.36, 8, 0.34),
      cuisse: box(0.16, 0.27, 0.065, 0.34),
      knee: new THREE.SphereGeometry(0.102, 10, 8),
      kneeFin: box(0.03, 0.18, 0.09, 0.2),
      shin: cyl(0.088, 0.07, 0.36, 8, 0.34),
      greave: box(0.115, 0.28, 0.06, 0.32),
      foot: box(0.14, 0.12, 0.32, 0.3),
      toe: box(0.145, 0.085, 0.13, 0.26),
      helmBody: cyl(0.148, 0.166, 0.32, 12, 0.36),
      helmDome: new THREE.SphereGeometry(0.149, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      helmFace: box(0.245, 0.205, 0.07, 0.32),
      helmSlit: visorSlit,
      helmBand: new THREE.TorusGeometry(0.166, 0.018, 6, 18),
      helmCrest: box(0.03, 0.1, 0.36, 0.26),
      breathe: new THREE.CylinderGeometry(0.009, 0.009, 0.03, 6),
      noseGuard: box(0.028, 0.19, 0.035, 0.2),
      chainAventail: cyl(0.175, 0.24, 0.2, 12, 0.3, true),
      cloak,
      tabardPanel,
      strap: box(0.055, 0.64, 0.028, 0.28),
      cloakClasp: new THREE.SphereGeometry(0.045, 8, 6),
    };
  }, []);

  const cloakMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      map: cloth.diff,
      normalMap: cloth.nor,
      roughnessMap: cloth.arm,
      roughness: 1,
      metalness: 0,
      color: 0x6e5a3d,
      side: THREE.DoubleSide,
      envMapIntensity: 0.35,
    });
    const uniforms = {
      uWindTime: wind.time,
      uSpeed: { value: 0 },
      uAir: { value: 0 },
    };
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader =
        /* glsl */ `
uniform float uWindTime;
uniform float uSpeed;
uniform float uAir;
varying float vCloakV;
` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          /* glsl */ `#include <begin_vertex>
  float cV = clamp(-position.y / ${CLOAK_LEN.toFixed(2)}, 0.0, 1.0);
  float cB = cV * cV;
  float cRun = clamp(uSpeed / 6.4, 0.0, 1.3);
  float cW1 = sin(uWindTime * 2.2 + position.y * 2.7 + position.x * 2.0);
  float cW2 = sin(uWindTime * 5.0 + position.y * 6.2 + position.x * 3.1);
  transformed.z -= cB * (0.1 + cRun * (0.34 + 0.08 * sin(position.y * 3.2 + uWindTime * 4.0))) + (cW1 * 0.115 + cW2 * 0.032) * cB * (0.55 + 0.6 * cRun);
  transformed.x += (sin(uWindTime * 1.4 + position.y * 1.9) * 0.055 + sin(uWindTime * 0.8 + position.y * 2.5) * 0.05 * cRun) * cB;
  transformed.y += abs(cW1) * 0.05 * cB * (0.35 + cRun) + cRun * cB * 0.14 + uAir * cB * 0.12;
  vCloakV = cV;
`,
        );
    };
    m.customProgramCacheKey = () => 'getthere-character-cloak-v2';
    return { mat: m, uniforms };
  }, [cloth]);

  const hips = useRef<THREE.Group>(null!);
  const torso = useRef<THREE.Group>(null!);
  const head = useRef<THREE.Group>(null!);
  const armL = useRef<THREE.Group>(null!);
  const armR = useRef<THREE.Group>(null!);
  const foreL = useRef<THREE.Group>(null!);
  const foreR = useRef<THREE.Group>(null!);
  const legL = useRef<THREE.Group>(null!);
  const legR = useRef<THREE.Group>(null!);
  const shinL = useRef<THREE.Group>(null!);
  const shinR = useRef<THREE.Group>(null!);
  const footL = useRef<THREE.Group>(null!);
  const footR = useRef<THREE.Group>(null!);
  const phase = useRef(0);
  const airBlend = useRef(0);

  useFrame((state, dt) => {
    const p = runtime.player;
    const d = Math.min(dt, 0.05);
    const speed = p.speed;
    const moveW = Math.min(1, speed / 3.6);
    const sprintW = Math.max(0, Math.min(1, (speed - 4.4) / 2.2));
    const idle = 1 - Math.min(1, speed / 1.3);
    const t = state.clock.elapsedTime;

    if (speed > 0.15) phase.current += d * (speed * 1.58 + 0.32);
    const ph = phase.current;
    const sw = Math.sin(ph);
    const sw2 = Math.sin(ph + Math.PI);

    // air / ground blend
    airBlend.current = THREE.MathUtils.lerp(airBlend.current, p.grounded ? 0 : 1, 1 - Math.exp(-d * 14));
    const air = airBlend.current;
    const gnd = 1 - air;

    const land = Math.max(0, Math.min(1, p.landTime / 0.22));
    const interactK = p.interactTime > 0 ? Math.sin(Math.min(1, Math.max(0, 1 - p.interactTime / 0.75)) * Math.PI) : 0;

    // ---------- legs ----------
    const legAmp = (0.4 + 0.34 * sprintW) * moveW;
    const legSwingL = -sw * legAmp;
    const legSwingR = -sw2 * legAmp;
    const kneeBendL = (Math.max(0, Math.sin(ph + 1.15)) * (0.72 + 0.42 * sprintW) + 0.08) * moveW;
    const kneeBendR = (Math.max(0, Math.sin(ph + Math.PI + 1.15)) * (0.72 + 0.42 * sprintW) + 0.08) * moveW;
    const idleLegL = 0.03 + Math.sin(t * 1.1) * 0.012;
    const idleLegR = 0.03 - Math.sin(t * 1.1) * 0.012;

    legL.current.rotation.x = legSwingL * gnd + -0.62 * air + idleLegL * idle + land * 0.35;
    legR.current.rotation.x = legSwingR * gnd + 0.28 * air + idleLegR * idle + land * 0.3;
    legL.current.rotation.z = -0.035 - 0.02 * idle;
    legR.current.rotation.z = 0.035 + 0.02 * idle;
    shinL.current.rotation.x = Math.max(0, kneeBendL * gnd + 0.92 * air + land * 0.55 + idle * 0.06 + Math.max(0, -legSwingL) * 0.25 * gnd);
    shinR.current.rotation.x = Math.max(0, kneeBendR * gnd + 0.42 * air + land * 0.55 + idle * 0.06 + Math.max(0, -legSwingR) * 0.25 * gnd);
    footL.current.rotation.x = (-0.1 + sw * 0.16 * moveW) * gnd - 0.25 * air + land * 0.1;
    footR.current.rotation.x = (-0.1 - sw * 0.16 * moveW) * gnd - 0.25 * air + land * 0.1;

    // ---------- hips / torso ----------
    const bob = Math.abs(Math.sin(ph)) * 0.042 * moveW - land * 0.14 + Math.sin(t * 1.5) * 0.008 * idle;
    hips.current.position.y = 0.94 + bob;
    hips.current.rotation.z = sw * 0.035 * moveW + Math.sin(t * 0.9) * 0.012 * idle;
    hips.current.rotation.y = sw * 0.08 * moveW;
    torso.current.rotation.x = 0.055 * moveW + 0.17 * sprintW + Math.sin(t * 1.5) * 0.012 * idle + interactK * 0.2 + air * 0.1;
    torso.current.rotation.y = -sw * 0.11 * moveW;
    torso.current.rotation.z = -sw * 0.025 * moveW;

    // ---------- arms ----------
    const armAmp = (0.42 + 0.38 * sprintW) * moveW;
    const armBaseZ = 0.16 + 0.05 * idle;
    const armLX = sw * armAmp * gnd + (0.22 * idle + Math.sin(t * 1.5) * 0.025 * idle) + air * -0.75 - interactK * 0.15;
    const armRX = -interactK * 1.25 + -sw * armAmp * gnd * 0.85 + (-0.12 * idle + Math.sin(t * 1.5 + 1.0) * 0.025 * idle) + air * -0.45 + land * 0.35;
    armL.current.rotation.x = armLX;
    armR.current.rotation.x = armRX - 0.18; // right hand rests near the sword strap
    armL.current.rotation.z = -armBaseZ * (1 - air * 0.5) - air * 0.55;
    armR.current.rotation.z = armBaseZ * (1 - air * 0.5) + air * 0.55 + land * 0.08;
    armL.current.rotation.y = 0.08;
    armR.current.rotation.y = -0.12;
    foreL.current.rotation.x = -(0.3 + 0.34 * sprintW + 0.15 * Math.max(0, sw) * moveW + air * 0.5 + interactK * 0.25);
    foreR.current.rotation.x = -(0.34 + 0.3 * sprintW + 0.12 * idle + interactK * 0.6 - land * 0.2);
    // right arm reaches straight out during interaction
    foreR.current.rotation.z = -interactK * 0.2;

    // ---------- head ----------
    head.current.rotation.x = -torso.current.rotation.x * 0.72 + Math.sin(t * 0.8) * 0.018 * idle + land * 0.12;
    head.current.rotation.y = -torso.current.rotation.y * 0.6 + Math.sin(t * 0.42) * 0.06 * idle;
    head.current.rotation.z = -sw * 0.02 * moveW;

    // ---------- cloth shader uniforms ----------
    cloakMat.uniforms.uSpeed.value = speed;
    cloakMat.uniforms.uAir.value = air;
  });

  return (
    <group name="wanderer-rig">
      <group ref={hips} position={[0, 0.94, 0]}>
        {/* pelvis & belt */}
        <mesh geometry={G.pelvis} material={mats.darkCloth} castShadow receiveShadow />
        <mesh geometry={G.fauld} material={mats.darkSteel} position={[0, -0.05, 0]} rotation={[Math.PI, 0, 0]} castShadow receiveShadow />
        <mesh geometry={G.belt} material={mats.strap} position={[0, 0.09, 0]} castShadow />
        <mesh geometry={G.buckle} material={mats.brass} position={[0, 0.09, 0.17]} castShadow />

        {/* tassets */}
        {[-1, 1].map((sx) => (
          <group key={sx}>
            <mesh geometry={G.tasset} material={mats.steel} position={[sx * 0.155, -0.11, 0.145]} rotation={[-0.12, 0, sx * 0.08]} castShadow receiveShadow />
            <mesh geometry={G.tasset} material={mats.darkSteel} position={[sx * 0.215, -0.1, 0.02]} rotation={[-0.04, sx * 1.2, sx * 0.18]} castShadow />
            <mesh geometry={G.tassetSide} material={mats.darkSteel} position={[sx * 0.255, -0.06, -0.02]} rotation={[0, 0, sx * 0.1]} castShadow />
          </group>
        ))}

        {/* legs */}
        {[
          { ref: legL, shin: shinL, foot: footL, sx: -1 },
          { ref: legR, shin: shinR, foot: footR, sx: 1 },
        ].map(({ ref, shin, foot, sx }) => (
          <group key={sx} ref={ref} position={[sx * 0.155, -0.035, 0]}>
            <mesh geometry={G.thigh} material={mats.leather} position={[0, -0.185, 0]} castShadow receiveShadow />
            <mesh geometry={G.cuisse} material={mats.steel} position={[0, -0.17, 0.062]} castShadow receiveShadow />
            <mesh geometry={G.knee} material={mats.steel} position={[0, -0.385, 0.02]} castShadow />
            <mesh geometry={G.kneeFin} material={mats.brass} position={[0, -0.385, 0.105]} rotation={[0.15, 0, 0]} castShadow />
            <group ref={shin} position={[0, -0.385, 0]}>
              <mesh geometry={G.shin} material={feetOn ? mats.steel : mats.leather} position={[0, -0.185, 0]} castShadow receiveShadow />
              {feetOn && <mesh geometry={G.greave} material={mats.steel} position={[0, -0.175, 0.056]} castShadow receiveShadow />}
              <mesh geometry={G.toe} material={mats.brass} position={[0, -0.355, 0.14]} castShadow />
              <group ref={foot} position={[0, -0.41, 0.02]}>
                <mesh geometry={G.foot} material={feetOn ? mats.darkSteel : mats.leather} position={[0, -0.015, 0.075]} castShadow receiveShadow />
                <mesh geometry={G.toe} material={feetOn ? mats.steel : mats.leather} position={[0, -0.035, 0.21]} rotation={[0.18, 0, 0]} castShadow />
              </group>
            </group>
          </group>
        ))}

        {/* torso */}
        <group ref={torso} position={[0, 0.06, 0]}>
          <mesh geometry={G.torsoCore} material={cuirassOn ? mats.steel : mats.leather} position={[0, 0.2, 0]} scale={[1, 1, 0.72]} castShadow receiveShadow />
          {cuirassOn && (
            <>
              <mesh geometry={G.breast} material={mats.steel} position={[0, 0.31, 0.055]} scale={[1.0, 0.94, 0.64]} castShadow receiveShadow />
              <mesh geometry={G.ridge} material={mats.brass} position={[0, 0.3, 0.222]} rotation={[0.12, 0, 0]} castShadow />
              <mesh geometry={G.plackart1} material={mats.darkSteel} position={[0, 0.11, 0.075]} rotation={[0.08, 0, 0]} castShadow />
              <mesh geometry={G.plackart2} material={mats.steel} position={[0, 0.045, 0.09]} rotation={[0.1, 0, 0]} castShadow />
              <mesh geometry={G.backPlate} material={mats.darkSteel} position={[0, 0.27, -0.17]} castShadow />
              <mesh geometry={G.medallion} material={mats.brass} position={[0, 0.36, 0.208]} rotation={[Math.PI / 2 - 0.16, 0, 0]} castShadow />
              {[0.13, 0.23, 0.33, 0.43].map((yy, i) => (
                <mesh key={i} geometry={G.rivet} material={mats.brass} position={[0.215 - i * 0.02, yy, 0.14 - i * 0.012]} castShadow />
              ))}
            </>
          )}
          {/* tabard hanging beneath the plackart */}
          {cuirassOn && (
            <>
              <mesh geometry={G.tabardPanel} material={mats.tabard} position={[0, -0.14, 0.155]} rotation={[-0.08, 0, 0]} castShadow />
              <mesh geometry={G.tabardPanel} material={mats.tabard} position={[0, -0.12, -0.16]} rotation={[0.12, Math.PI, 0]} castShadow />
            </>
          )}

          {/* collar & gorget */}
          <mesh geometry={G.mantle} material={mats.darkCloth} position={[0, 0.45, 0]} rotation={[0.08, 0, 0]} castShadow receiveShadow />
          <mesh geometry={G.gorget} material={mats.darkSteel} position={[0, 0.5, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow />
          <mesh geometry={G.collar} material={mats.steel} position={[0, 0.47, 0]} castShadow />

          {/* sword strap across the chest */}
          <mesh geometry={G.strap} material={mats.strap} position={[0.01, 0.25, 0.205]} rotation={[0.06, 0, -0.68]} castShadow />
          <mesh geometry={G.buckle} material={mats.brass} position={[-0.07, 0.36, 0.23]} rotation={[0, 0, -0.68]} castShadow />
          <mesh geometry={G.cloakClasp} material={mats.brass} position={[-0.2, 0.45, 0.15]} scale={[1.15, 1, 0.7]} castShadow />
          <mesh geometry={G.cloakClasp} material={mats.brass} position={[0.2, 0.45, 0.15]} scale={[1.15, 1, 0.7]} castShadow />

          {/* head */}
          <group ref={head} position={[0, 0.55, 0]}>
            <mesh geometry={G.chainAventail} material={mats.darkCloth} position={[0, 0.03, -0.015]} scale={[1, 1, 0.9]} castShadow />
            {helmOn ? (
              <group>
                <mesh geometry={G.helmBody} material={mats.steel} position={[0, 0.18, 0]} castShadow receiveShadow />
                <mesh geometry={G.helmDome} material={mats.steel} position={[0, 0.34, 0]} scale={[1, 0.86, 1.02]} castShadow />
                <mesh geometry={G.helmFace} material={mats.darkSteel} position={[0, 0.15, 0.135]} rotation={[-0.04, 0, 0]} castShadow />
                <mesh geometry={G.helmSlit} material={mats.eye} position={[0, 0.205, 0.172]} />
                <mesh geometry={G.noseGuard} material={mats.steel} position={[0, 0.15, 0.176]} castShadow />
                <mesh geometry={G.helmBand} material={mats.brass} position={[0, 0.345, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow />
                <mesh geometry={G.helmCrest} material={mats.brass} position={[0, 0.42, -0.01]} rotation={[0.08, 0, 0]} castShadow />
                {/* breathing holes */}
                {[-0.06, -0.03, 0, 0.03, 0.06].map((x) => (
                  <mesh key={x} geometry={G.breathe} material={mats.eye} position={[x * 1.05, 0.075, 0.172]} rotation={[Math.PI / 2, 0, 0]} />
                ))}
                {/* brass brow trim */}
                <mesh geometry={G.buckle} material={mats.brass} position={[0, 0.238, 0.176]} scale={[1.95, 0.15, 0.7]} />
                {/* side rivets */}
                {[-1, 1].map((sx) => (
                  <group key={sx}>
                    <mesh geometry={G.rivet} material={mats.brass} position={[sx * 0.15, 0.24, 0.01]} scale={[1.1, 1.1, 1.1]} />
                    <mesh geometry={G.rivet} material={mats.brass} position={[sx * 0.155, 0.13, 0.01]} scale={[1.1, 1.1, 1.1]} />
                  </group>
                ))}
              </group>
            ) : (
              <group>
                <mesh geometry={G.chainAventail} material={mats.darkCloth} position={[0, 0.18, 0]} scale={[1.02, 1.25, 0.98]} castShadow />
                <mesh geometry={G.helmDome} material={mats.leather} position={[0, 0.3, 0]} scale={[0.98, 0.95, 1.02]} castShadow />
              </group>
            )}
          </group>

          {/* arms */}
          <group ref={armL} position={[-0.355, 0.42, 0]}>
            <mesh geometry={G.upperArm} material={mats.leather} position={[0, -0.15, 0]} castShadow receiveShadow />
            <group position={[-0.04, 0.03, 0]} rotation={[0, 0, 0.22]}>
              <mesh geometry={G.pauldron} material={mats.steel} scale={[1.06, 0.8, 1.1]} castShadow receiveShadow />
              <mesh geometry={G.pauldronRim} material={mats.brass} position={[0, -0.04, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.06, 1.1, 0.8]} castShadow />
              <mesh geometry={G.lame} material={mats.darkSteel} position={[-0.025, -0.115, 0]} rotation={[0, 0, 0.3]} castShadow />
              <mesh geometry={G.rivet} material={mats.brass} position={[-0.1, 0.085, 0.075]} />
              <mesh geometry={G.rivet} material={mats.brass} position={[-0.115, 0.07, -0.05]} />
            </group>
            <group ref={foreL} position={[0, -0.31, 0]}>
              <mesh geometry={G.elbow} material={mats.steel} position={[0, 0, -0.015]} scale={[1, 1, 1.1]} castShadow />
              <mesh geometry={G.upperArm} material={handsOn ? mats.darkSteel : mats.leather} position={[0, -0.005, 0]} scale={[1.04, 0.34, 1.04]} castShadow />
              <mesh geometry={G.forearm} material={handsOn ? mats.steel : mats.leather} position={[0, -0.145, 0]} castShadow receiveShadow />
              {handsOn && <mesh geometry={G.vambraceFin} material={mats.darkSteel} position={[-0.078, -0.15, 0]} rotation={[0, 0, 0.1]} castShadow />}
              <mesh geometry={G.hand} material={mats.leather} position={[0, -0.33, 0.015]} castShadow />
              <mesh geometry={G.knuckle} material={handsOn ? mats.darkSteel : mats.leather} position={[0, -0.325, 0.055]} castShadow />
              {ringOn && <mesh geometry={G.ring} material={mats.glow} position={[0.045, -0.34, 0.04]} rotation={[0, 0.5, 0]} />}
            </group>
          </group>

          <group ref={armR} position={[0.355, 0.42, 0]}>
            <mesh geometry={G.upperArm} material={mats.leather} position={[0, -0.15, 0]} castShadow receiveShadow />
            <group position={[0.04, 0.03, 0]} rotation={[0, 0, -0.22]}>
              <mesh geometry={G.pauldron} material={mats.steel} scale={[1.06, 0.8, 1.1]} castShadow receiveShadow />
              <mesh geometry={G.pauldronRim} material={mats.brass} position={[0, -0.04, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.06, 1.1, 0.8]} castShadow />
              <mesh geometry={G.lame} material={mats.darkSteel} position={[0.025, -0.115, 0]} rotation={[0, 0, -0.3]} castShadow />
              <mesh geometry={G.rivet} material={mats.brass} position={[0.1, 0.085, 0.075]} />
              <mesh geometry={G.rivet} material={mats.brass} position={[0.115, 0.07, -0.05]} />
            </group>
            <group ref={foreR} position={[0, -0.31, 0]}>
              <mesh geometry={G.elbow} material={mats.steel} position={[0, 0, -0.015]} scale={[1, 1, 1.1]} castShadow />
              <mesh geometry={G.upperArm} material={handsOn ? mats.darkSteel : mats.leather} position={[0, -0.005, 0]} scale={[1.04, 0.34, 1.04]} castShadow />
              <mesh geometry={G.forearm} material={handsOn ? mats.steel : mats.leather} position={[0, -0.145, 0]} castShadow receiveShadow />
              {handsOn && <mesh geometry={G.vambraceFin} material={mats.darkSteel} position={[0.078, -0.15, 0]} rotation={[0, 0, -0.1]} castShadow />}
              <mesh geometry={G.hand} material={mats.leather} position={[0, -0.33, 0.015]} castShadow />
              <mesh geometry={G.knuckle} material={handsOn ? mats.darkSteel : mats.leather} position={[0, -0.325, 0.055]} castShadow />
            </group>
          </group>

          {/* cloak */}
          {cloakOn && (
            <group position={[0, 0.47, -0.19]} rotation={[-0.1, 0, 0]}>
              <mesh geometry={G.cloak} material={cloakMat.mat} castShadow receiveShadow frustumCulled={false} />
            </group>
          )}

          {/* estoc on the back */}
          {weaponOn && (
            <group position={[0.08, 0.26, -0.275]} rotation={[0, 0, 0.42]}>
              <group rotation={[-Math.PI / 2, 0, 0]} scale={0.85}>
                <primitive object={estoc} />
              </group>
            </group>
          )}
        </group>
      </group>
    </group>
  );
}
