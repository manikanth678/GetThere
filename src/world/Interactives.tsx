import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BRAZIERS, CHECKPOINT, SHRINE, STATUE, type BrazierDef } from '../config/layout';
import { FIRST_EMBER_QUEST } from '../game/content';
import { getBrazierLit, useGameStore } from '../store/gameStore';
import { useModel, useTexSet } from './tex';
import { boxGeo, cylGeo, mergeGeos, scaleUV, transformed } from './geo';
import { makeFlameTexture, makeSigilTexture } from './procedural';

function useFireTexture() {
  return useMemo(() => makeFlameTexture(), []);
}

/** Soft volumetric shaft: bright near the base, feathered across its width, fading to nothing above. */
function makeBeamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, 'rgba(255,205,130,0)');
  grad.addColorStop(0.07, 'rgba(255,205,130,0.85)');
  grad.addColorStop(0.4, 'rgba(255,190,110,0.4)');
  grad.addColorStop(0.78, 'rgba(255,175,95,0.12)');
  grad.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 256);
  g.globalCompositeOperation = 'destination-in';
  const hgrad = g.createLinearGradient(0, 0, 64, 0);
  hgrad.addColorStop(0, 'rgba(0,0,0,0)');
  hgrad.addColorStop(0.28, 'rgba(0,0,0,0.6)');
  hgrad.addColorStop(0.5, 'rgba(0,0,0,1)');
  hgrad.addColorStop(0.72, 'rgba(0,0,0,0.6)');
  hgrad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = hgrad;
  g.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A single brazier: stone pedestal, iron bowl, flame sprites, embers and a warm point light. */
export function Brazier({ def, lowQuality }: { def: BrazierDef; lowQuality: boolean }) {
  const lit = useGameStore((s) => getBrazierLit(s, def.id));
  const stone = useTexSet('chapel_wall', 4);
  const metal = useTexSet('metal', 4);
  const flameTex = useFireTexture();
  const flameRefs = useRef<(THREE.Sprite | null)[]>([]);
  const lightRef = useRef<THREE.PointLight>(null);
  const coalsRef = useRef<THREE.MeshStandardMaterial>(null);
  const sparkRef = useRef<THREE.Points>(null);

  const geo = useMemo(() => {
    const ring = new THREE.TorusGeometry(0.52, 0.08, 6, 12);
    ring.rotateX(Math.PI / 2);
    const bowl = new THREE.CylinderGeometry(0.62, 0.4, 0.34, 12, 1, true);
    scaleUV(bowl, 1.5, 0.4);
    const base = mergeGeos([cylGeo(0.3, 0.46, 0.85, 10, 1.6), transformed(ring, [0, 0.86, 0])]);
    const bowlGeo = mergeGeos([bowl]);
    return { base, bowlGeo };
  }, []);

  const mats = useMemo(() => {
    const stoneMat = new THREE.MeshStandardMaterial({
      map: stone.diff,
      normalMap: stone.nor,
      roughnessMap: stone.arm,
      roughness: 1,
      metalness: 0,
      color: 0xa8a398,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      map: metal.diff,
      normalMap: metal.nor,
      roughnessMap: metal.arm,
      metalnessMap: metal.arm,
      roughness: 0.9,
      metalness: 1,
      color: 0x515055,
    });
    const coalMat = new THREE.MeshStandardMaterial({
      color: 0x2a1a12,
      emissive: 0xff5a18,
      emissiveIntensity: 0.15,
      roughness: 0.95,
    });
    return { stoneMat, ironMat, coalMat };
  }, [stone, metal]);

  const sparks = useMemo(() => {
    const n = lowQuality ? 10 : 24;
    const pos = new Float32Array(n * 3);
    const seeds = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      seeds[i] = Math.random();
      pos[i * 3] = (Math.random() - 0.5) * 0.5;
      pos[i * 3 + 1] = Math.random();
      pos[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { g, seeds, n };
  }, [lowQuality]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    flameRefs.current.forEach((sp, i) => {
      if (!sp) return;
      sp.visible = lit;
      if (!lit) return;
      const s = 1 + Math.sin(t * (7 + i * 2.3) + i * 1.7) * 0.12 + Math.sin(t * 13 + i) * 0.06;
      sp.scale.set((0.85 - i * 0.14) * s, (1.45 - i * 0.2) * s, 1);
      sp.position.x = Math.sin(t * 3.1 + i * 2) * 0.06 * i;
      sp.position.y = 1.28 + i * 0.06 + Math.sin(t * 5 + i) * 0.04;
    });
    if (lightRef.current) {
      lightRef.current.intensity = lit ? (lowQuality ? 10 : 16) + Math.sin(t * 11) * 2.4 + Math.sin(t * 23) * 1.2 : 0;
    }
    if (coalsRef.current) coalsRef.current.emissiveIntensity = lit ? 1.6 + Math.sin(t * 6) * 0.3 : 0.12;
    if (sparkRef.current) {
      sparkRef.current.visible = lit;
      if (lit) {
        const pos = sparkRef.current.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < sparks.n; i++) {
          const life = (t * (0.25 + sparks.seeds[i] * 0.3) + sparks.seeds[i] * 7.0) % 1;
          pos.setXYZ(
            i,
            Math.sin(t * 2 + i * 1.7) * 0.18 * life + (sparks.seeds[i] - 0.5) * 0.3,
            1.35 + life * 2.1,
            Math.cos(t * 1.7 + i * 2.3) * 0.18 * life + (sparks.seeds[i] - 0.5) * 0.3,
          );
        }
        pos.needsUpdate = true;
      }
    }
  });

  return (
    <group position={[def.x, def.y, def.z]}>
      <mesh geometry={geo.base} material={mats.stoneMat} castShadow receiveShadow />
      <mesh geometry={geo.bowlGeo} material={mats.ironMat} position={[0, 1.02, 0]} castShadow />
      <mesh position={[0, 1.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.52, 14]} />
        <primitive object={mats.coalMat} attach="material" ref={coalsRef} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <sprite
          key={i}
          ref={(el) => {
            flameRefs.current[i] = el;
          }}
          position={[0, 1.3, 0]}
          scale={[0.8 - i * 0.14, 1.4 - i * 0.2, 1]}
        >
          <spriteMaterial map={flameTex} color={i === 0 ? '#ffdf9a' : '#ff9d3d'} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
        </sprite>
      ))}
      <points ref={sparkRef} geometry={sparks.g} visible={false}>
        <pointsMaterial color="#ffbe62" size={0.075} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation />
      </points>
      <pointLight ref={lightRef} position={[0, 1.7, 0]} color="#ff9c45" intensity={0} distance={10} decay={2} />
    </group>
  );
}

export function Braziers({ lowQuality }: { lowQuality: boolean }) {
  return (
    <group name="braziers">
      {BRAZIERS.map((b) => (
        <Brazier key={b.id} def={b} lowQuality={lowQuality} />
      ))}
    </group>
  );
}

/** Shrine of First Light: gothic stele with living runes, floating embers and an answering beam. */
export function Shrine({ lowQuality }: { lowQuality: boolean }) {
  const status = useGameStore((s) => s.quests[FIRST_EMBER_QUEST.id]?.status ?? 'available');
  const ready = useGameStore((s) => {
    const o = s.quests[FIRST_EMBER_QUEST.id]?.objectives;
    return !!o && o['brazier-court'] && o['brazier-west'] && o['brazier-east'] && s.quests[FIRST_EMBER_QUEST.id].status === 'active';
  });
  const wall = useTexSet('chapel_wall', 4);
  const sigilTex = useMemo(() => makeSigilTexture(13), []);
  const group = useRef<THREE.Group>(null);
  const shards = useRef<THREE.Group>(null);
  const runeMat = useRef<THREE.MeshBasicMaterial>(null);
  const beamTex = useMemo(() => makeBeamTexture(), []);
  const beamMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: beamTex,
        color: 0xffb45c,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
        toneMapped: false,
      }),
    [beamTex],
  );
  const beamRef = useRef<THREE.Group>(null);
  const lightRef = useRef<THREE.PointLight>(null);

  const geo = useMemo(() => {
    // stepped plinth
    const step1 = boxGeo(3.2, 0.34, 2.3, 1.8);
    const step2 = boxGeo(2.3, 0.3, 1.6, 1.8);
    // arched stele slab
    const s = new THREE.Shape();
    s.moveTo(-0.66, 0);
    s.lineTo(0.66, 0);
    s.lineTo(0.66, 2.0);
    s.quadraticCurveTo(0.62, 2.7, 0, 3.15);
    s.quadraticCurveTo(-0.62, 2.7, -0.66, 2.0);
    s.closePath();
    const stele = new THREE.ExtrudeGeometry(s, { depth: 0.62, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 });
    scaleUV(stele, 1 / 1.4, 1 / 1.4);
    const steleGeo = mergeGeos([transformed(stele, [0, 0.62, -0.31])]);
    return {
      plinthGeo: mergeGeos([transformed(step1, [0, 0.17, 0]), transformed(step2, [0, 0.49, 0])]),
      steleGeo,
    };
  }, []);

  const stoneMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: wall.diff,
        normalMap: wall.nor,
        roughnessMap: wall.arm,
        aoMap: wall.arm,
        roughness: 1,
        metalness: 0,
        color: 0x7d786d,
        envMapIntensity: 0.5,
      }),
    [wall],
  );
  const goldMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: 0xffd27a,
        emissive: 0xffa63a,
        emissiveIntensity: 2.4,
        metalness: 0.7,
        roughness: 0.3,
      }),
    [],
  );

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const energy = ready ? 1.6 : status === 'completed' ? 1.25 : status === 'active' ? 0.95 : 0.55;
    if (shards.current) {
      shards.current.rotation.y += dt * 0.5;
      shards.current.position.y = 4.25 + Math.sin(t * 1.2) * 0.12;
      shards.current.children.forEach((c, i) => {
        c.position.y = Math.sin(t * 1.6 + i * 2.1) * 0.16;
        c.rotation.x = t * 0.7 + i;
        c.rotation.z = t * 0.4;
      });
    }
    if (runeMat.current) runeMat.current.opacity = (0.72 + Math.sin(t * 2.2) * 0.2) * Math.min(1.15, energy) * (ready ? 1 : 0.8);
    if (beamRef.current) {
      const target = ready || status === 'completed' ? 1 : 0;
      beamMat.opacity = THREE.MathUtils.lerp(beamMat.opacity, target * (0.68 + Math.sin(t * 1.6) * 0.08), 1 - Math.exp(-dt * 1.8));
      beamRef.current.scale.x = beamRef.current.scale.z = (ready ? 1 : 0.72) + Math.sin(t * 1.3) * 0.04;
    }
    if (lightRef.current) lightRef.current.intensity = (lowQuality ? 9 : 14) * energy + Math.sin(t * 2) * 1.6;
    if (group.current) group.current.position.y = SHRINE.y;
  });

  return (
    <group ref={group} position={[SHRINE.x, SHRINE.y, SHRINE.z]}>
      <mesh geometry={geo.plinthGeo} material={stoneMat} castShadow receiveShadow />
      <mesh geometry={geo.steleGeo} material={stoneMat} castShadow receiveShadow />
      {/* glowing rune face (front & back) */}
      <mesh position={[0, 2.05, 0.38]}>
        <planeGeometry args={[0.9, 2.25]} />
        <meshBasicMaterial ref={runeMat} map={sigilTex} color="#ffd88a" transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 2.05, -0.38]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.9, 2.25]} />
        <meshBasicMaterial map={sigilTex} color="#ffd88a" transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* floating ember shards */}
      <group ref={shards} position={[0, 4.25, 0]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[Math.cos((i / 4) * Math.PI * 2) * 0.62, 0, Math.sin((i / 4) * Math.PI * 2) * 0.62]} scale={i === 0 ? 1.25 : 0.8}>
            <octahedronGeometry args={[0.14, 0]} />
            <primitive object={goldMat} attach="material" />
          </mesh>
        ))}
      </group>
      {/* answering beam of light: three crossed, feathered shafts */}
      <group ref={beamRef} position={[0, 11.6, 0]}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} rotation={[0, (i * Math.PI) / 3, 0]} renderOrder={3}>
            <planeGeometry args={[3.3, 16.4]} />
            <primitive object={beamMat} attach="material" />
          </mesh>
        ))}
      </group>
      <pointLight ref={lightRef} position={[0, 2.6, 1.6]} color="#ffc169" intensity={18} distance={16} decay={2} />
    </group>
  );
}

/** Warden's Rest: fire pit checkpoint on the pilgrim path. */
export function RestSite() {
  const firePit = useModel('stone_fire_pit');
  const wood = useTexSet('wood', 4);
  const flameTex = useFireTexture();
  const lightRef = useRef<THREE.PointLight>(null);
  const flameRef = useRef<THREE.Sprite>(null);

  const logs = useMemo(() => {
    const a = boxGeo(1.1, 0.14, 0.14, 0.9);
    return mergeGeos([
      transformed(a, [0, 0.25, 0], [0, 0.5, 0.25]),
      transformed(a, [0, 0.25, 0], [0, -0.7, -0.2]),
      transformed(a, [0, 0.3, 0], [0, 1.5, 0.1]),
    ]);
  }, []);
  const woodMat = useMemo(() => new THREE.MeshStandardMaterial({ map: wood.diff, normalMap: wood.nor, roughness: 1, color: 0x6e5a48 }), [wood]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (lightRef.current) lightRef.current.intensity = 9 + Math.sin(t * 9) * 1.6 + Math.sin(t * 21) * 0.8;
    if (flameRef.current) {
      const s = 1 + Math.sin(t * 8) * 0.12;
      flameRef.current.scale.set(1.05 * s, 1.7 * s, 1);
    }
  });

  return (
    <group position={[CHECKPOINT.x, CHECKPOINT.y, CHECKPOINT.z]}>
      <primitive object={firePit} scale={1.15} />
      <mesh geometry={logs} material={woodMat} castShadow />
      <sprite ref={flameRef} position={[0, 0.95, 0]} scale={[1.05, 1.7, 1]}>
        <spriteMaterial map={flameTex} color="#ffc36a" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
      </sprite>
      <pointLight ref={lightRef} position={[0, 1.5, 0]} color="#ff9e4a" intensity={9} distance={11} decay={2} />
    </group>
  );
}

/** Weathered gothic statue on a plinth (Poly Haven CC0 model). */
export function WeepingSentinel() {
  const statue = useModel('gothic_statue');
  const wall = useTexSet('chapel_wall', 4);
  const stoneMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: wall.diff, normalMap: wall.nor, roughnessMap: wall.arm, roughness: 1, metalness: 0, color: 0x9a958a }),
    [wall],
  );
  return (
    <group position={[STATUE.x, STATUE.y, STATUE.z]}>
      <mesh position={[0, 1.05, 0]} material={stoneMat} castShadow receiveShadow>
        <boxGeometry args={[1.9, 2.1, 1.9]} />
      </mesh>
      <mesh position={[0, 2.2, 0]} material={stoneMat} castShadow receiveShadow>
        <boxGeometry args={[2.2, 0.3, 2.2]} />
      </mesh>
      <primitive object={statue} position={[0, 2.45, 0.3]} scale={1.45} rotation={[0, Math.PI, 0]} />
    </group>
  );
}
