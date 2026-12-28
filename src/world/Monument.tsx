import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { radialTexture } from './geo';

export const MONUMENT_POS: [number, number, number] = [150, 168, -560];

/** Soft beam texture: bright at v=0 (near the monument), fading to nothing at v=1. */
function beamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(64, 256);
  for (let y = 0; y < 256; y++) {
    const v = y / 255;
    const along = Math.pow(1 - v, 1.7) * (0.55 + 0.45 * Math.sin(Math.min(1, v * 1.5) * Math.PI));
    for (let x = 0; x < 64; x++) {
      const u = Math.abs(x / 63 - 0.5) * 2;
      const across = Math.pow(Math.max(0, 1 - u), 2.2);
      const a = Math.max(0, Math.min(1, along * across));
      const i = (y * 64 + x) * 4;
      img.data[i] = 255;
      img.data[i + 1] = 214;
      img.data[i + 2] = 140;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * The Aurelian Crown — an original colossal golden monument dominating the sky above fallen
 * Aetherion: a fractured crown-ring around a faceted spire, trailing rays and luminous dust.
 */
export default function Monument({ lowQuality = false }: { lowQuality?: boolean }) {
  const group = useRef<THREE.Group>(null);
  const ringA = useRef<THREE.Mesh>(null);
  const ringB = useRef<THREE.Mesh>(null);
  const ringC = useRef<THREE.Mesh>(null);
  const spire = useRef<THREE.Mesh>(null);
  const halo = useRef<THREE.Sprite>(null);

  const gold = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: 0xffd071,
        emissive: 0xffa437,
        emissiveIntensity: 2.0,
        metalness: 0.85,
        roughness: 0.3,
        fog: false,
      }),
    [],
  );
  const goldDim = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: 0xf0b75a,
        emissive: 0xe08c28,
        emissiveIntensity: 1.15,
        metalness: 0.8,
        roughness: 0.38,
        fog: false,
      }),
    [],
  );

  const geo = useMemo(() => {
    const ringGeo = new THREE.TorusGeometry(122, 6.2, 10, lowQuality ? 90 : 150);
    // irregular hand-forged silhouette
    const p = ringGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const a = Math.atan2(y, x);
      const w = Math.sin(a * 7.0) * 2.2 + Math.sin(a * 3.0 + 1.3) * 3.0;
      const len = Math.hypot(x, y) || 1;
      p.setXYZ(i, x + (x / len) * w, y + (y / len) * w, z + Math.sin(a * 5.0) * 2.5);
    }
    ringGeo.computeVertexNormals();

    const inner = new THREE.TorusGeometry(86, 3.4, 8, lowQuality ? 70 : 110);
    const outerArc = new THREE.TorusGeometry(158, 2.4, 6, lowQuality ? 70 : 110, Math.PI * 1.38);

    // faceted spire (lathe, 7 radial segments for a carved crystalline silhouette)
    const pts: THREE.Vector2[] = [];
    const prof: [number, number][] = [
      [-205, 0.01],
      [-150, 4],
      [-100, 11],
      [-55, 15],
      [-10, 12],
      [30, 9],
      [70, 13],
      [90, 8],
      [150, 4],
      [235, 0.01],
    ];
    for (const [y, r] of prof) pts.push(new THREE.Vector2(r, y));
    const spireGeo = new THREE.LatheGeometry(pts, 7);

    const spikeGeo = new THREE.ConeGeometry(5.5, 78, 4);
    const shardGeo = new THREE.OctahedronGeometry(3.4, 0);
    return { ringGeo, inner, outerArc, spireGeo, spikeGeo, shardGeo };
  }, [lowQuality]);

  const spriteTex = useMemo(() => radialTexture(256, [[0, 'rgba(255,236,190,0.95)'], [0.25, 'rgba(255,196,96,0.55)'], [0.6, 'rgba(230,150,60,0.16)'], [1, 'rgba(230,150,60,0)']]), []);
  const beamTex = useMemo(() => beamTexture(), []);

  const spikes = useMemo(() => {
    const arr: { pos: [number, number, number]; rotZ: number; scale: number }[] = [];
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.2;
      const r = 122 + Math.sin(i * 2.7) * 4;
      arr.push({
        pos: [Math.cos(a) * r, Math.sin(a) * r, 0],
        rotZ: a - Math.PI / 2,
        scale: 0.75 + 0.45 * Math.abs(Math.sin(i * 1.9 + 0.6)),
      });
    }
    return arr;
  }, []);

  const shards = useMemo(() => {
    const arr: { pos: [number, number, number]; rot: [number, number, number]; s: number }[] = [];
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 70 + rnd() * 120;
      arr.push({
        pos: [Math.cos(a) * r, Math.sin(a) * r * 0.85, (rnd() - 0.5) * 40],
        rot: [rnd() * 3, rnd() * 3, rnd() * 3],
        s: 0.6 + rnd() * 1.8,
      });
    }
    return arr;
  }, []);

  const rays = useMemo(() => {
    // beams fan out from the crown toward the plateau; each plane's bright end sits at the crown
    const len = lowQuality ? 360 : 480;
    const arr: { pos: [number, number, number]; quat: THREE.Quaternion; w: number; op: number }[] = [];
    const count = lowQuality ? 5 : 9;
    const worldMon = new THREE.Vector3(...MONUMENT_POS);
    const camApprox = new THREE.Vector3(0, 4, 30);
    for (let i = 0; i < count; i++) {
      const spread = (i - (count - 1) / 2) * 0.11;
      const base = camApprox.clone().sub(worldMon).normalize();
      const dir = base.applyAxisAngle(new THREE.Vector3(0, 1, 0), spread);
      dir.y -= 0.05 + (i % 3) * 0.035;
      dir.normalize();
      const yAxis = dir.clone().negate(); // plane's +Y (bright end) points back to the crown
      const toCam = camApprox.clone().sub(worldMon.clone().addScaledVector(dir, len * 0.5)).normalize();
      const zAxis = toCam.clone().addScaledVector(yAxis, -toCam.dot(yAxis)).normalize();
      const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
      const m = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
      const quat = new THREE.Quaternion().setFromRotationMatrix(m);
      // local bright end (+Y) must land at the crown: mesh centre = crown + dir * len/2
      const rel = dir.clone().multiplyScalar(len * 0.5);
      arr.push({
        pos: [rel.x, 6 + rel.y, rel.z],
        quat,
        w: 20 + (i % 4) * 8,
        op: 0.085 + (i % 3) * 0.03,
      });
    }
    return { arr, len };
  }, [lowQuality]);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    if (group.current) group.current.position.y = MONUMENT_POS[1] + Math.sin(t * 0.16) * 3.5;
    if (ringA.current) ringA.current.rotation.z = t * 0.012;
    if (ringB.current) ringB.current.rotation.z = -t * 0.02;
    if (ringC.current) {
      ringC.current.rotation.z = t * 0.008 + 0.4;
      ringC.current.rotation.y = Math.sin(t * 0.07) * 0.18;
    }
    if (spire.current) spire.current.rotation.y = t * 0.03;
    if (halo.current) {
      const s = 430 + Math.sin(t * 0.5) * 22;
      halo.current.scale.set(s, s, 1);
    }
    gold.emissiveIntensity = 1.45 + Math.sin(t * 0.7) * 0.14;
    void dt;
  });

  return (
    <group ref={group} position={MONUMENT_POS} name="aurelian-crown">
      {/* halo glow sprite */}
      <sprite ref={halo} scale={[430, 430, 1]} position={[0, 10, 30]} renderOrder={2}>
        <spriteMaterial map={spriteTex} color={0xffb055} transparent opacity={0.36} blending={THREE.AdditiveBlending} depthWrite={false} depthTest fog={false} />
      </sprite>

      {/* crown rings, tilted toward the viewer */}
      <group rotation={[0.16, -0.25, 0.1]}>
        <mesh ref={ringA} geometry={geo.ringGeo} material={gold} />
        <mesh ref={ringB} geometry={geo.inner} material={goldDim} rotation={[0.35, 0.4, 0.3]} />
        <mesh ref={ringC} geometry={geo.outerArc} material={gold} rotation={[0.3, 0.9, -0.3]} />

        {/* crown spikes around the ring */}
        {spikes.map((s, i) => (
          <mesh key={i} geometry={geo.spikeGeo} material={gold} position={s.pos} rotation={[0, 0, s.rotZ]} scale={[s.scale, s.scale, s.scale]} />
        ))}

        {/* drifting shards */}
        {shards.map((s, i) => (
          <mesh key={i} geometry={geo.shardGeo} material={goldDim} position={s.pos} rotation={s.rot} scale={s.s} />
        ))}

        {/* hanging filigree arcs beneath the crown */}
        {[-1.1, -0.55, 0, 0.55, 1.1].map((r, i) => (
          <mesh key={i} geometry={geo.inner} material={goldDim} position={[0, -96 - Math.abs(r) * 8, 0]} rotation={[0.2, r, 0]} scale={[0.72, 0.5 + i * 0.05, 0.72]} />
        ))}
      </group>

      {/* central spire */}
      <mesh ref={spire} geometry={geo.spireGeo} material={gold} position={[0, 6, 0]} />

      {/* god rays streaming toward the district */}
      {rays.arr.map((r, i) => (
        <mesh key={i} position={r.pos} quaternion={r.quat}>
          <planeGeometry args={[r.w, rays.len]} />
          <meshBasicMaterial
            map={beamTex}
            color={0xffc978}
            transparent
            opacity={r.op}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
            fog={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}
