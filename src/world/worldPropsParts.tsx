// Hand-placed world dressing around the Awakening District: ruined cloister fragments, a broken
// watchtower, procedural dead trees, Poly Haven rocks & fallen boughs, the Ashen Graveyard and the
// fallen city of Aetherion below the cliff.
import { useMemo } from 'react';
import * as THREE from 'three';
import { CHAPEL, GRAVEYARD, pathX } from '../config/layout';
import { plateauR, terrainHeight } from './terrainMath';
import { useModel, useModelRaw, useTexSet, type TexSet } from './tex';
import { archBandGeometry, boxGeo, cylGeo, mergeGeos, scaleUV, transformed, wallGeometry } from './geo';
import { pbrStone, stoneRepeat } from './stone';

function pbr(set: TexSet, opts: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({
    map: set.diff,
    normalMap: set.nor,
    roughnessMap: set.arm,
    aoMap: set.arm,
    roughness: 1,
    metalness: 0,
    ...opts,
  });
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

// ---------------------------------------------------------------------------------------------
// Ruins
// ---------------------------------------------------------------------------------------------
export function Ruins() {
  const wall = useTexSet('castle_ruin', 8, stoneRepeat('castle_ruin'));
  const cobble = useTexSet('cobble', 4);
  const mat = useMemo(
    () =>
      pbrStone(wall, {
        // Ruins turn their shaded sides toward the spawn path: a slightly lighter base, stronger
        // sky IBL, less grime and a faint cool bounce emissive lift their shadow side without
        // changing the sunlit faces or touching the chapel / graveyard.
        color: 0xdcd9ce,
        envMapIntensity: 0.68,
        side: THREE.DoubleSide,
        emissive: 0x121a26,
        emissiveIntensity: 0.55,
        moss: 0.48,
        dirt: 0.62,
        variation: 0.85,
        mossRange: [0.62, 0.85],
      }),
    [wall],
  );
  const floorMat = useMemo(() => pbr(cobble, { color: 0x9d988e, envMapIntensity: 0.4 }), [cobble]);

  const geo = useMemo(() => {
    const wallGeos: THREE.BufferGeometry[] = [];
    const floorGeos: THREE.BufferGeometry[] = [];

    // --- Western cloister fragment, half-swallowed by the cliff
    {
      const px = -24.5;
      const pz = -19;
      const py = terrainHeight(px, pz) - 0.15;
      const rot = 0.42;
      const place = (g: THREE.BufferGeometry, lx = 0, ly = 0, lz = 0, rx = 0, ry = 0, rz = 0) => {
        const c = Math.cos(rot);
        const s = Math.sin(rot);
        const wx = px + lx * c + lz * s;
        const wz = pz - lx * s + lz * c;
        wallGeos.push(transformed(g, [wx, py + ly, wz], [rx, ry + rot, rz]));
      };
      place(
        wallGeometry(13.5, 8.6, 1.1, [
          { cx: 2.6, bottom: 0.1, w: 2.5, springH: 3.4, rise: 2.1 },
          { cx: 6.75, bottom: 0.1, w: 2.5, springH: 3.4, rise: 2.1 },
          { cx: 10.9, bottom: 0.1, w: 2.2, springH: 3.2, rise: 1.9 },
        ], 2.4, 9),
        -6.75,
        0,
        0,
      );
      // stepped broken top to suggest collapse
      place(boxGeo(4.2, 5.2, 1.15, 2.4), -4.4, 11.2, 0);
      place(boxGeo(3.1, 3.0, 1.15, 2.4), -2.1, 10.1, 0);
      place(boxGeo(2.2, 1.6, 1.15, 2.4), 0.4, 9.4, 0);
      // returning wall with one arch, mostly broken away
      place(
        wallGeometry(8.5, 6.4, 1.05, [{ cx: 2.6, bottom: 0.1, w: 2.2, springH: 2.9, rise: 1.8 }], 2.4, 8),
        -6.75,
        0,
        0,
        0,
        Math.PI / 2,
        0,
      );
      place(boxGeo(4.0, 3.4, 1.0, 2.4), 1.0, 8.1, 0, 0, Math.PI / 2, 0);
      // freestanding arch + fallen stones
      place(archBandGeometry(3.1, 0, 2.1, 0.58, 2.4), 11.8, 5.4, 0, 0, 0, 0.04);
      place(boxGeo(0.8, 5.4, 0.95, 2.2), 10.0, 2.7, 0, 0, 0, 0.03);
      place(boxGeo(0.8, 4.7, 0.95, 2.2), 13.55, 2.35, 0, 0, 0, -0.07);
      place(boxGeo(1.4, 0.6, 1.0, 2.2), 14.4, 0.3, 1.1, 0.1, 0.6, 0.2);
      place(boxGeo(0.9, 0.5, 0.8, 2.2), 11.5, 0.25, -1.2, -0.15, 0.3, 0.1);
      // paving
      for (let i = 0; i < 5; i++) {
        const g = boxGeo(4.6, 0.16, 2.2, 2.6);
        const c = Math.cos(rot);
        const s = Math.sin(rot);
        const lx = -6.2 + (i % 2) * 2.1;
        const lz = -3.6 + i * 1.9;
        floorGeos.push(transformed(g, [px + lx * c + lz * s, py + 0.1, pz - lx * s + lz * c], [0, rot + (i - 2) * 0.03, 0]));
      }
    }

    // --- Eastern watchtower stump
    {
      const tx = 29.5;
      const tz = -29.5;
      const ty = terrainHeight(tx, tz) - 0.4;
      const tower = cylGeo(3.7, 4.3, 13.5, 16, 2.4, true);
      // jagged crown: cut the top vertices unevenly
      const p = tower.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) > 4) {
          const cut = Math.sin(p.getX(i) * 1.7 + 1.2) * 2.2 + Math.cos(p.getZ(i) * 2.1) * 1.8 + 1.5;
          p.setY(i, p.getY(i) - Math.max(0, cut + 1.2));
        }
      }
      tower.computeVertexNormals();
      wallGeos.push(transformed(tower, [tx, ty + 6.75, tz]));
      // stone cap pieces
      wallGeos.push(transformed(boxGeo(3.4, 0.55, 1.4, 2.2), [tx - 2.4, ty + 9.2, tz + 1.2], [0, 0.8, 0.12]));
      wallGeos.push(transformed(boxGeo(2.2, 0.5, 1.3, 2.2), [tx + 0.8, ty + 7.3, tz - 2.5], [0, -0.5, -0.08]));
      wallGeos.push(transformed(boxGeo(1.8, 0.6, 1.5, 2.2), [tx - 5.8, ty + 0.3, tz + 1.6], [0.05, 0.4, 0.1]));
      wallGeos.push(transformed(boxGeo(1.3, 0.5, 1.1, 2.2), [tx - 3.6, ty + 0.25, tz + 4.6], [0, 1.2, -0.14]));
      // slit window frame on the south face
      wallGeos.push(transformed(boxGeo(1.35, 0.35, 0.5, 1.6), [tx - 0.2, ty + 6.4, tz + 4.05]));
    }

    // --- Scattered standing stones and broken wall stubs
    const stubs: { x: number; z: number; w: number; h: number; d: number; ry: number; rz?: number }[] = [
      { x: -27, z: 5, w: 6.2, h: 3.4, d: 1.0, ry: 0.7, rz: 0.04 },
      { x: -30, z: 7.5, w: 2.6, h: 2.0, d: 0.95, ry: 1.5, rz: -0.05 },
      { x: 28, z: 18, w: 4.4, h: 2.6, d: 0.9, ry: -0.5, rz: 0.06 },
      { x: 33, z: 14, w: 3.4, h: 1.7, d: 0.9, ry: 0.2, rz: -0.08 },
      { x: 36, z: -12, w: 5.2, h: 4.0, d: 1.0, ry: 1.25, rz: 0.05 },
      { x: -12, z: -47, w: 4.0, h: 2.4, d: 1.0, ry: 0.2, rz: -0.06 },
      { x: 14, z: -45, w: 3.6, h: 1.8, d: 0.95, ry: -0.4, rz: 0.05 },
      { x: -36, z: -4, w: 2.0, h: 4.6, d: 1.0, ry: 0.9, rz: 0.02 },
    ];
    for (const s of stubs) {
      const y = terrainHeight(s.x, s.z) - 0.25;
      wallGeos.push(transformed(boxGeo(s.w, s.h, s.d, 2.4), [s.x, y + s.h / 2, s.z], [0, s.ry, s.rz ?? 0]));
    }

    return { wallGeo: mergeGeos(wallGeos), floorGeo: floorGeos.length ? mergeGeos(floorGeos) : null };
  }, []);

  return (
    <group name="ruins">
      <mesh geometry={geo.wallGeo} material={mat} castShadow receiveShadow />
      {geo.floorGeo && <mesh geometry={geo.floorGeo} material={floorMat} receiveShadow />}
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// Dead trees (procedural, bark-textured)
// ---------------------------------------------------------------------------------------------
function buildTreeGeometry(seed: number, height: number, lean = 0.12): THREE.BufferGeometry {
  const r = rng(seed);
  const geos: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const grow = (base: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const g = new THREE.CylinderGeometry(rad * 0.58, rad, len, depth > 3 ? 8 : 5, 1, true);
    scaleUV(g, Math.max(1, rad * 6), len / 1.3);
    // gentle bend inside each limb
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const bend = (r() - 0.5) * 0.25 * len;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) + len / 2;
      const t = y / len;
      pos.setX(i, pos.getX(i) + bend * t * t);
    }
    g.computeVertexNormals();
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
    const mid = base.clone().addScaledVector(dir, len / 2);
    const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
    geos.push(g.applyMatrix4(m));

    const tip = base.clone().addScaledVector(dir, len);
    if (depth <= 0) return;
    const n = depth >= 3 ? 2 : r() > 0.42 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const az = r() * Math.PI * 2;
      const spread = depth >= 3 ? 0.62 + r() * 0.3 : 0.45 + r() * 0.55;
      const side = new THREE.Vector3(Math.cos(az), 0, Math.sin(az)).multiplyScalar(spread);
      const nd = dir.clone().multiplyScalar(0.72).add(side).add(new THREE.Vector3(0, depth >= 3 ? 0.28 : 0.05, 0)).normalize();
      grow(tip, nd, len * (0.6 + r() * 0.2), rad * 0.58, depth - 1);
    }
  };
  const trunkDir = new THREE.Vector3(lean, 1, -lean * 0.6).normalize();
  // root flare
  const root = new THREE.CylinderGeometry(height * 0.05, height * 0.085, 0.9, 8, 1, true);
  scaleUV(root, 2, 0.8);
  geos.push(transformed(root, [0, 0.35, 0]));
  grow(new THREE.Vector3(0, 0.5, 0), trunkDir, height * 0.31, height * 0.045, 5);
  // root tendrils
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + r();
    const d = new THREE.Vector3(Math.cos(a), -0.22, Math.sin(a)).normalize();
    const g = new THREE.CylinderGeometry(height * 0.02, height * 0.036, 1.25, 5, 1, true);
    scaleUV(g, 1.5, 0.8);
    const q = new THREE.Quaternion().setFromUnitVectors(up, d);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * 0.65, 0.25, Math.sin(a) * 0.65), q, new THREE.Vector3(1, 1, 1));
    geos.push(g.applyMatrix4(m));
  }
  return mergeGeos(geos);
}

const TREES: { seed: number; h: number; x: number; z: number; rot: number; lean: number; s?: number }[] = [
  { seed: 11, h: 8.2, x: 19, z: 16, rot: 0.6, lean: 0.18 },
  { seed: 23, h: 7.2, x: 31, z: 1.5, rot: 2.2, lean: -0.14 },
  { seed: 37, h: 9.0, x: -19, z: 13, rot: 4.0, lean: 0.1 },
  { seed: 51, h: 7.6, x: -32, z: -10, rot: 1.1, lean: -0.2 },
  { seed: 67, h: 6.6, x: 18.5, z: -36, rot: 3.1, lean: 0.12 },
  { seed: 79, h: 8.4, x: -21, z: -33, rot: 5.2, lean: 0.16 },
  { seed: 91, h: 7.4, x: 37, z: 21, rot: 2.7, lean: -0.16 },
  { seed: 103, h: 6.2, x: -10, z: 34, rot: 0.2, lean: 0.14 },
];

export function DeadTrees() {
  const bark = useTexSet('bark', 4);
  const mat = useMemo(() => pbr(bark, { color: 0x8a7d6c, envMapIntensity: 0.3, side: THREE.DoubleSide }), [bark]);
  const trees = useMemo(() => TREES.map((t) => ({ g: buildTreeGeometry(t.seed, t.h, t.lean), t })), []);
  return (
    <group name="dead-trees">
      {trees.map(({ g, t }, i) => (
        <mesh
          key={i}
          geometry={g}
          material={mat}
          position={[t.x, terrainHeight(t.x, t.z) - 0.15, t.z]}
          rotation={[0, t.rot, 0]}
          scale={t.s ?? 1}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// Rocks & fallen boughs
// ---------------------------------------------------------------------------------------------
const ROCK_SPOTS: [number, number, number, number, number][] = [
  // node index, x, z, scale, rotY
  [0, -8.5, 18, 1.5, 0.4],
  [1, 8.2, 13.5, 1.25, 2.2],
  [2, -14, -8, 1.8, 1.1],
  [3, 15.5, -12, 1.6, 0.2],
  [4, -6.2, -43, 2.3, 3.0],
  [5, 7.8, -44, 1.8, 4.1],
  [3, -38, 16, 2.2, 1.7],
  [0, 41, -1, 2.4, 0.9],
  [1, 24, 31, 1.4, 5.0],
  [2, -24, 26, 1.8, 2.8],
  [4, -4.5, 37, 1.2, 1.4],
  [5, 5.0, 40, 1.5, 0.3],
  [1, -34, -24, 2.2, 0.6],
  [2, 39, -20, 2.0, 3.6],
  [3, -2.8, 20, 0.75, 2.0],
  [2, 13, -3, 0.8, 0.9],
];

export function Rocks() {
  const src = useModelRaw('rock_moss_set_01');
  const placements = useMemo(() => {
    const nodes: THREE.Object3D[] = [];
    src.traverse((o) => {
      if (o.name.includes('rock0')) nodes.push(o);
    });
    nodes.sort((a, b) => a.name.localeCompare(b.name));
    const out: { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[]; pos: [number, number, number]; rotY: number; scale: number }[] = [];
    for (const [idx, x, z, scale, rotY] of ROCK_SPOTS) {
      const node = nodes[idx] as THREE.Mesh | undefined;
      if (!node) continue;
      const mesh = node as THREE.Mesh;
      mesh.geometry.computeBoundingBox();
      const y = terrainHeight(x, z) + scale * 0.1;
      out.push({
        geo: mesh.geometry,
        mat: mesh.material,
        pos: [x, y, z],
        rotY,
        scale,
      });
      // silence unused
      void mesh;
    }
    return out;
  }, [src]);

  return (
    <group name="rocks">
      {placements.map((p, i) => (
        <mesh key={i} geometry={p.geo} material={p.mat} position={p.pos} rotation={[0, p.rotY, 0]} scale={p.scale} castShadow receiveShadow />
      ))}
    </group>
  );
}

export function FallenBoughs() {
  const bough = useModel('dead_tree_trunk_02');
  const spots: { x: number; z: number; rot: number; s: number; tilt: number }[] = [
    { x: 21.5, z: 6, rot: 0.8, s: 1.7, tilt: 0.05 },
    { x: -15, z: -12, rot: 2.3, s: 1.9, tilt: -0.06 },
    { x: 8, z: 32, rot: 1.2, s: 1.5, tilt: 0.04 },
    { x: -25, z: -1, rot: 4.0, s: 2.0, tilt: -0.1 },
    { x: 30, z: -15, rot: 5.3, s: 1.6, tilt: 0.1 },
  ];
  return (
    <group name="fallen-boughs">
      {spots.map((s, i) => (
        <group key={i} position={[s.x, terrainHeight(s.x, s.z) + 0.25 * s.s, s.z]} rotation={[s.tilt, s.rot, 0.03]} scale={s.s}>
          <primitive object={bough.clone(true)} />
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// Ashen Graveyard
// ---------------------------------------------------------------------------------------------
export function Graveyard({ lowQuality = false }: { lowQuality?: boolean }) {
  const wall = useTexSet('castle_ruin', 6, stoneRepeat('castle_ruin'));
  const roof = useTexSet('roof', 4);
  const gateSrc = useModelRaw('large_iron_gate');
  const stoneMat = useMemo(
    () =>
      pbrStone(wall, {
        color: 0xb8bab4,
        envMapIntensity: 0.4,
        side: THREE.DoubleSide,
        moss: 0.45,
        dirt: 0.65,
        variation: 0.85,
      }),
    [wall],
  );
  const roofMat = useMemo(() => pbr(roof, { color: 0x565d70, envMapIntensity: 0.35 }), [roof]);

  const gate = useMemo(() => {
    const g = gateSrc.clone(true);
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
      if (o.name.includes('left_door')) o.rotation.y += 1.35;
      if (o.name.includes('right_door')) o.rotation.y -= 1.35;
    });
    return g;
  }, [gateSrc]);

  const geo = useMemo(() => {
    const r = rng(99);
    const stones: THREE.BufferGeometry[] = [];
    const roofs: THREE.BufferGeometry[] = [];
    const cx = GRAVEYARD.x;
    const cz = GRAVEYARD.z;
    const R = GRAVEYARD.radius;

    // --- headstones in ragged rows
    const cols = 7;
    const rows = 8;
    const headGeoBase = new THREE.BoxGeometry(0.72, 1.0, 0.2);
    scaleUV(headGeoBase, 0.55, 0.75);
    const capGeoBase = new THREE.CylinderGeometry(0.36, 0.36, 0.2, 10, 1, false, 0, Math.PI);
    capGeoBase.rotateZ(Math.PI / 2);
    capGeoBase.rotateY(Math.PI / 2);
    scaleUV(capGeoBase, 0.3, 0.3);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        if (r() < 0.18) continue;
        const lx = (i - (cols - 1) / 2) * 3.1 + (r() - 0.5) * 1.2;
        const lz = (j - (rows - 1) / 2) * 2.7 + (r() - 0.5) * 1.0;
        if (Math.hypot(lx, lz) > R - 2.2) continue;
        // keep the central aisle open
        if (Math.abs(lx) < 1.2) continue;
        const wx = cx + lx + 3.2;
        const wz = cz + lz - 1.8;
        if (plateauR(wx, wz) > 0.9) continue;
        const y = terrainHeight(wx, wz);
        const rot = (r() - 0.5) * 0.34 + (r() > 0.8 ? 0.4 : 0);
        const tilt = (r() - 0.5) * 0.22;
        const s = 0.75 + r() * 0.55;
        const broken = r() > 0.78;
        if (broken) {
          const stub = transformed(headGeoBase.clone(), [wx, y + 0.3 * s, wz], [tilt, rot, (r() - 0.5) * 0.15], [s, s * 0.6, s]);
          stones.push(stub);
        } else {
          stones.push(transformed(headGeoBase.clone(), [wx, y + 0.5 * s, wz], [tilt, rot, (r() - 0.5) * 0.1], [s, s, s]));
          stones.push(transformed(capGeoBase.clone(), [wx, y + 1.0 * s, wz], [tilt, rot, (r() - 0.5) * 0.1], [s, s, s]));
        }
        // low grave kerb
        if (r() > 0.45) {
          const kerb = boxGeo(1.0 * s, 0.16, 1.9 * s, 1.6);
          stones.push(transformed(kerb, [wx, y + 0.07, wz - 0.8 * s], [0, rot, 0]));
        }
      }
    }

    // --- two stone mausoleums
    const maus: { x: number; z: number; ry: number }[] = [
      { x: cx - 7.5, z: cz - 7.5, ry: 0.35 },
      { x: cx + 8.0, z: cz + 4.5, ry: -0.5 },
    ];
    for (const m of maus) {
      const y = terrainHeight(m.x, m.z);
      const body = boxGeo(4.4, 3.3, 5.2, 2.2);
      stones.push(transformed(body, [m.x, y + 1.65, m.z], [0, m.ry, 0]));
      // pediment
      const shape = new THREE.Shape();
      shape.moveTo(-2.5, 0);
      shape.lineTo(2.5, 0);
      shape.lineTo(0, 1.5);
      shape.closePath();
      const ped = new THREE.ExtrudeGeometry(shape, { depth: 5.5, bevelEnabled: false });
      scaleUV(ped, 0.45, 0.45);
      ped.translate(0, 0, -2.75);
      stones.push(transformed(ped, [m.x, y + 3.3, m.z], [0, m.ry + Math.PI / 2, 0]));
      // low pitched roof
      const roofG = new THREE.BoxGeometry(3.1, 0.22, 5.8);
      scaleUV(roofG, 2.2, 3.8);
      roofs.push(transformed(roofG.clone(), [m.x, y + 3.85, m.z], [0, m.ry, 0.62].map((v, i) => (i === 0 ? v : v)) as [number, number, number]));
      // dark doorway plane
      const door = new THREE.BoxGeometry(1.4, 2.4, 0.25);
      const c = Math.cos(m.ry);
      const s = Math.sin(m.ry);
      stones.push(transformed(door, [m.x + s * 2.55, y + 1.2, m.z + c * 2.55], [0, m.ry, 0]));
    }

    // --- broken perimeter wall (segments along a circle, with a gap toward the gate)
    const segs = 26;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      if (i < 2 || i === segs - 1 || i === 13) continue; // gaps
      if (r() < 0.18) continue;
      const rr = R - 0.8 + (r() - 0.5) * 0.5;
      const x = cx + Math.cos(a) * rr;
      const z = cz + Math.sin(a) * rr;
      if (plateauR(x, z) > 0.92) continue;
      const y = terrainHeight(x, z);
      const h = 0.8 + r() * 1.25;
      const len = 2 * Math.PI * rr / segs + 0.25;
      stones.push(transformed(boxGeo(0.7, h, len, 2.0), [x, y + h / 2 - 0.12, z], [0, -a + Math.PI / 2, 0]));
    }

    // --- gate pillars & lintel at the graveyard entrance
    {
      const gx = GRAVEYARD.gateX;
      const gz = GRAVEYARD.gateZ;
      const gy = terrainHeight(gx, gz);
      const dirX = cx - gx;
      const dirZ = cz - gz;
      const ry = Math.atan2(dirX, dirZ); // gate faces along entrance axis
      const px = (lx: number) => gx + Math.cos(ry) * lx;
      const pz = (lx: number) => gz - Math.sin(ry) * lx;
      for (const sx of [-1, 1]) {
        stones.push(transformed(boxGeo(1.05, 5.6, 1.05, 1.8), [px(sx * 2.75), gy + 2.8, pz(sx * 2.75)], [0, ry, 0]));
        stones.push(transformed(boxGeo(1.35, 0.4, 1.35, 1.8), [px(sx * 2.75), gy + 5.72, pz(sx * 2.75)], [0, ry, 0]));
        // broken finials
        const fin = new THREE.ConeGeometry(0.5, 1.5, 4);
        scaleUV(fin, 1, 0.8);
        stones.push(transformed(fin, [px(sx * 2.75), gy + 6.65 + (sx > 0 ? 0.25 : 0), pz(sx * 2.75)], [0, ry + Math.PI / 4, sx * 0.08]));
      }
      // broken arch over the gate
      stones.push(transformed(archBandGeometry(4.5, 0, 1.7, 0.52, 2.0), [gx, gy + 5.95, gz], [0, ry, 0]));
    }

    return { stones: mergeGeos(stones), roofs: roofs.length ? mergeGeos(roofs) : null };
  }, []);

  const gatePos: [number, number, number] = [GRAVEYARD.gateX, terrainHeight(GRAVEYARD.gateX, GRAVEYARD.gateZ), GRAVEYARD.gateZ];
  const gateDirX = GRAVEYARD.x - GRAVEYARD.gateX;
  const gateDirZ = GRAVEYARD.z - GRAVEYARD.gateZ;
  const gateYaw = Math.atan2(gateDirX, gateDirZ);

  return (
    <group name="graveyard">
      <mesh geometry={geo.stones} material={stoneMat} castShadow receiveShadow />
      {geo.roofs && <mesh geometry={geo.roofs} material={roofMat} castShadow receiveShadow />}
      <group position={gatePos} rotation={[0, gateYaw, 0]} scale={1.62}>
        <primitive object={gate} />
      </group>
      {!lowQuality && <pointLight position={[GRAVEYARD.x, 3.5, GRAVEYARD.z - 6]} color="#86a8ff" intensity={9} distance={16} decay={2} />}
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// Fallen city of Aetherion, far below and to the north
// ---------------------------------------------------------------------------------------------
const CITY_BASE_Y = -63;

function cityTower(
  buildings: THREE.BufferGeometry[],
  roofs: THREE.BufferGeometry[],
  windows: { m: THREE.Matrix4 }[],
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  spireH: number,
  ry: number,
  r: () => number,
) {
  const y0 = CITY_BASE_Y;
  buildings.push(transformed(boxGeo(w, h, d, 7.5), [x, y0 + h / 2, z], [0, ry, 0]));
  // buttress bands
  for (const t of [0.35, 0.68, 0.9]) {
    buildings.push(transformed(boxGeo(w + 0.9, 1.1, d + 0.9, 7.5), [x, y0 + h * t, z], [0, ry, 0]));
  }
  // spire
  const spG = new THREE.ConeGeometry(Math.max(w, d) * 0.68, spireH, 4);
  scaleUV(spG, 4, spireH / 6);
  roofs.push(transformed(spG, [x, y0 + h + spireH / 2, z], [0, ry + Math.PI / 4, 0]));
  // corner pinnacles
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = new THREE.ConeGeometry(w * 0.1, spireH * 0.38, 4);
      roofs.push(transformed(p, [x + sx * w * 0.48, y0 + h + spireH * 0.14, z + sz * d * 0.48], [0, Math.PI / 4, 0]));
    }
  }
  // glowing windows scattered up the visible top third
  const rows = Math.max(2, Math.floor(h / 12));
  for (let i = 0; i < rows; i++) {
    if (r() < 0.45) continue;
    const wy = y0 + h * (0.55 + 0.42 * (i / rows));
    const face = Math.floor(r() * 4);
    const across = (r() - 0.5) * 0.5;
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    let lx = 0;
    let lz = 0;
    if (face === 0) {
      lx = 0;
      lz = d / 2 + 0.12;
      lx = across * w;
    } else if (face === 1) {
      lx = 0;
      lz = -d / 2 - 0.12;
      lx = across * w;
    } else if (face === 2) {
      lx = w / 2 + 0.12;
      lz = across * d;
    } else {
      lx = -w / 2 - 0.12;
      lz = across * d;
    }
    const wx = x + lx * c + lz * s;
    const wz = z - lx * s + lz * c;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(wx, wy, wz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
      new THREE.Vector3(1, 1.8 + r() * 1.6, 1),
    );
    windows.push({ m });
  }
}

export function DistantCity({ lowQuality = false }: { lowQuality?: boolean }) {
  const stone = useTexSet('citystone', 4);
  const roof = useTexSet('roof', 4);
  const stoneMat = useMemo(() => pbr(stone, { color: 0x76808f, envMapIntensity: 0.35, roughness: 0.95 }), [stone]);
  const roofMat = useMemo(() => pbr(roof, { color: 0x3f4860, envMapIntensity: 0.3, roughness: 0.9 }), [roof]);
  const winMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.6, 1.65, 0.72),
        toneMapped: true,
        fog: true,
      }),
    [],
  );

  const city = useMemo(() => {
    const r = rng(2024);
    const buildings: THREE.BufferGeometry[] = [];
    const roofs: THREE.BufferGeometry[] = [];
    const windows: { m: THREE.Matrix4 }[] = [];

    // --- colossal landmarks that rise above the cliff line
    cityTower(buildings, roofs, windows, -62, -152, 18, 18, 96, 42, 0.25, r);
    cityTower(buildings, roofs, windows, -86, -160, 10, 10, 62, 26, -0.3, r);
    cityTower(buildings, roofs, windows, -38, -176, 9, 9, 54, 22, 0.5, r);
    cityTower(buildings, roofs, windows, 52, -140, 15, 15, 82, 34, -0.2, r);
    cityTower(buildings, roofs, windows, 74, -155, 9, 9, 58, 24, 0.4, r);
    cityTower(buildings, roofs, windows, 96, -184, 11, 11, 64, 28, 0.1, r);
    cityTower(buildings, roofs, windows, 14, -208, 13, 13, 60, 30, 0.6, r);
    cityTower(buildings, roofs, windows, -120, -200, 12, 12, 68, 30, -0.4, r);
    cityTower(buildings, roofs, windows, 148, -212, 10, 10, 56, 24, 0.3, r);
    cityTower(buildings, roofs, windows, -22, -120, 8, 8, 54, 24, 0.15, r);
    cityTower(buildings, roofs, windows, 24, -118, 7, 7, 48, 22, -0.25, r);

    // cathedral nave under the biggest tower
    buildings.push(transformed(boxGeo(26, 34, 48, 7.5), [-54, CITY_BASE_Y + 17, -126], [0, 0.3, 0]));
    roofs.push(transformed(new THREE.CylinderGeometry(0.1, 13, 48, 4), [-54, CITY_BASE_Y + 43, -126], [Math.PI / 2, 0.3, Math.PI / 4].map((v, i) => (i === 0 ? -Math.PI / 2 : v)) as [number, number, number]));
    // flying buttresses
    for (let i = 0; i < 5; i++) {
      const z = -106 - i * 9;
      for (const sx of [-1, 1]) {
        buildings.push(transformed(boxGeo(2.0, 26, 2.0, 5), [-54 + sx * 14 + Math.cos(0.3) * 0, CITY_BASE_Y + 13, z], [0, 0.3, sx * 0.18]));
      }
    }

    // --- dense lower city (mostly seen from the cliff edge and through mist)
    const count = lowQuality ? 120 : 240;
    for (let i = 0; i < count; i++) {
      const z = -78 - r() * 190;
      const spread = 40 + (-z - 78) * 0.95;
      const x = (r() - 0.5) * 2 * spread;
      if (r() < 0.2) continue;
      const w = 5 + r() * 9;
      const d = 5 + r() * 9;
      const h = 7 + r() * 19 + (r() > 0.9 ? 14 : 0);
      const ry = (r() - 0.5) * 0.6;
      buildings.push(transformed(boxGeo(w, h, d, 7.5), [x, CITY_BASE_Y + h / 2, z], [0, ry, 0]));
      if (r() > 0.35) {
        const roofG = new THREE.ConeGeometry(Math.max(w, d) * 0.72, 3 + r() * 6, 4);
        scaleUV(roofG, 3, 2);
        roofs.push(transformed(roofG, [x, CITY_BASE_Y + h + 1.8 + r() * 2, z], [0, ry + Math.PI / 4, 0]));
      }
      if (r() > 0.5) {
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(x + (r() - 0.5) * w * 0.4, CITY_BASE_Y + h * (0.5 + r() * 0.4), z + d / 2 + 0.2),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
          new THREE.Vector3(0.8, 1.8, 0.8),
        );
        windows.push({ m });
      }
    }

    // --- outer curtain wall with towers (a broken ring around the city)
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2;
      const rr = 188 + Math.sin(i * 1.7) * 16;
      const x = 5 + Math.cos(a) * rr * 1.25;
      const z = -155 + Math.sin(a) * rr;
      if (z > -95) continue;
      const h = 16 + r() * 10;
      const ry = -a;
      buildings.push(transformed(boxGeo(34, h, 4, 6), [x, CITY_BASE_Y + h / 2, z], [0, ry, 0]));
      if (i % 5 === 0) {
        buildings.push(transformed(boxGeo(11, h + 18, 11, 6), [x, CITY_BASE_Y + (h + 18) / 2, z], [0, ry, 0]));
        roofs.push(transformed(new THREE.ConeGeometry(7, 16, 4), [x, CITY_BASE_Y + h + 18 + 8, z], [0, ry + Math.PI / 4, 0]));
      }
    }

    // --- colossal broken bridge / aqueduct spanning toward the plateau
    {
      const start = new THREE.Vector3(30, -38, -68);
      const end = new THREE.Vector3(64, -54, -122);
      const segs = 5;
      for (let i = 0; i < segs; i++) {
        const t = i / segs;
        const x = start.x + (end.x - start.x) * t;
        const z = start.z + (end.z - start.z) * t;
        const y = start.y + (end.y - start.y) * t;
        const yaw = Math.atan2(end.x - start.x, end.z - start.z);
        if (i < 4) {
          buildings.push(transformed(boxGeo(6, 2.4, 13, 4), [x, y, z], [0, yaw, 0]));
          // arch pier
          buildings.push(transformed(boxGeo(3.4, 18, 3.4, 4), [x, y - 9.5, z], [0, yaw, 0]));
          // arch halves
          buildings.push(transformed(boxGeo(2.2, 7, 2.2, 4), [x + 1.6, y - 2.5, z], [0.5, yaw, 0]));
        } else {
          // broken end
          buildings.push(transformed(boxGeo(6, 2.4, 7, 4), [x, y - 1.5, z], [0.22, yaw, 0.1]));
        }
      }
    }

    const winGeo = new THREE.BoxGeometry(0.85, 1.5, 0.85);
    return { buildingGeo: mergeGeos(buildings), roofGeo: mergeGeos(roofs), winGeo, windows };
  }, [lowQuality]);

  const winRef = useMemo(() => ({ current: null as THREE.InstancedMesh | null }), []);
  return (
    <group name="fallen-city">
      {/* valley floor far below */}
      <mesh position={[0, CITY_BASE_Y - 0.5, -180]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[720, 620]} />
        <meshStandardMaterial color="#2c333f" roughness={1} metalness={0} envMapIntensity={0.15} />
      </mesh>
      <mesh geometry={city.buildingGeo} material={stoneMat} castShadow={false} receiveShadow />
      <mesh geometry={city.roofGeo} material={roofMat} />
      <instancedMesh
        ref={(el) => {
          winRef.current = el;
          if (el) {
            city.windows.forEach((w, i) => el.setMatrixAt(i, w.m));
            el.instanceMatrix.needsUpdate = true;
            el.computeBoundingSphere();
          }
        }}
        args={[city.winGeo, winMat, city.windows.length]}
        frustumCulled={false}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// Distant mountains & valley fog banks
// ---------------------------------------------------------------------------------------------
export function FarRidges() {
  // Layered silhouette ranges ringing the valley: smooth noise-driven skyline strips (unlit, fogged)
  // so the plateau never shows a hard edge against the sky.
  const layers = useMemo(() => {
    const defs = [
      { radius: 255, base: -80, hMin: 34, hMax: 88, seed: 3, color: '#1a212e', segs: 128 },
      { radius: 330, base: -84, hMin: 46, hMax: 118, seed: 11, color: '#252f40', segs: 128 },
      { radius: 430, base: -88, hMin: 60, hMax: 150, seed: 23, color: '#36435a', segs: 128 },
    ];
    const fr = [2, 3, 5, 8, 13, 21];
    return defs.map((d) => {
      const r = rng(d.seed);
      const ph = fr.map(() => r() * Math.PI * 2);
      const geo = new THREE.BufferGeometry();
      const pos: number[] = [];
      const col: number[] = [];
      const idx: number[] = [];
      const baseCol = new THREE.Color(d.color);
      const cTop = baseCol.clone().lerp(new THREE.Color('#5b6a84'), 0.42);
      const cBot = baseCol.clone().multiplyScalar(0.55);
      const N = d.segs;
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        let n = 0;
        let amp = 0.58;
        for (let k = 0; k < fr.length; k++) {
          n += Math.sin(a * fr[k] + ph[k]) * amp;
          amp *= 0.56;
        }
        const ridge = Math.pow(Math.max(0, Math.min(1, n * 0.62 + 0.5)), 1.4);
        const top = d.base + d.hMin + ridge * (d.hMax - d.hMin);
        // irregular radius so no two points line up on a perfect ring
        const rr = d.radius * (1 + Math.sin(a * 3 + ph[0]) * 0.035);
        const x = Math.sin(a) * rr;
        const z = Math.cos(a) * rr - 20;
        pos.push(x, d.base, z, x, top, z);
        col.push(cBot.r, cBot.g, cBot.b, cTop.r, cTop.g, cTop.b);
        if (i < N) {
          const k = i * 2;
          idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        }
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(idx);
      return geo;
    });
  }, []);
  return (
    <group name="far-ridges">
      {layers.map((geo, i) => (
        <mesh key={i} geometry={geo} frustumCulled={false}>
          <meshBasicMaterial vertexColors fog side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

export function ValleyMist() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d')!;
    const r = rng(5);
    // stacked soft blobs
    for (let i = 0; i < 26; i++) {
      const x = 30 + r() * 196;
      const y = 54 + r() * 34;
      const rad = 18 + r() * 34;
      const grad = g.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, 'rgba(150,165,186,0.2)');
      grad.addColorStop(0.6, 'rgba(130,145,168,0.07)');
      grad.addColorStop(1, 'rgba(120,135,160,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 128);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const banks: [number, number, number, number, number, number][] = [
    [-70, -48, -95, 110, 34, 0.85],
    [20, -50, -110, 130, 38, 0.9],
    [95, -46, -130, 120, 36, 0.8],
    [-25, -40, -72, 80, 24, 0.7],
    [65, -42, -85, 85, 26, 0.75],
    [140, -34, -190, 160, 46, 0.8],
    [-140, -36, -170, 150, 44, 0.8],
    [10, -52, -165, 170, 44, 0.85],
  ];
  return (
    <group name="valley-mist">
      {banks.map(([x, y, z, w, h, o], i) => (
        <sprite key={i} position={[x, y, z]} scale={[w, h, 1]}>
          <spriteMaterial map={tex} transparent opacity={o} depthWrite={false} color="#9aa8bd" fog={false} />
        </sprite>
      ))}
    </group>
  );
}

export { CHAPEL, pathX };
