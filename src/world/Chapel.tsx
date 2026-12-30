import { useMemo } from 'react';
import * as THREE from 'three';
import { CHAPEL } from '../config/layout';
import { useTexSet, type TexSet, useModel, useModelRaw } from './tex';
import {
  archBandGeometry,
  boxGeo,
  cylGeo,
  mergeGeos,
  scaleUV,
  transformed,
  wallGeometry,
  type WallOpening,
} from './geo';
import { Banner } from './Cloth';
import { makeIvyTexture, makeRoseWindow, makeStainedGlass } from './procedural';
import { pbrStone, stoneRepeat } from './stone';

function pbr(set: TexSet, opts: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({
    map: set.diff,
    normalMap: set.nor,
    roughnessMap: set.arm,
    metalnessMap: set.arm,
    aoMap: set.arm,
    roughness: 1,
    metalness: 1,
    ...opts,
  });
}

function trianglePrism(w: number, h: number, depth: number, tile: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  scaleUV(g, 1 / tile, 1 / tile);
  return g;
}

/** Opens both leaves of the castle-door model inward toward the nave. */
function openDoorLeaves(model: THREE.Group): THREE.Group {
  model.traverse((o) => {
    if (o.name === 'large_castle_door_left') o.rotation.y += 1.72;
    if (o.name === 'large_castle_door_right') o.rotation.y -= 1.72;
  });
  return model;
}

export default function Chapel({ lowQuality = false }: { lowQuality?: boolean }) {
  const wall = useTexSet('castle_wall', 8, stoneRepeat('castle_wall'));
  const ashlar = useTexSet('castle_ashlar', 8, stoneRepeat('castle_ashlar'));
  const cobble = useTexSet('cobble', 8);
  const wood = useTexSet('wood', 4);
  const metal = useTexSet('metal', 4);
  const cloth = useTexSet('cloth', 4);
  const doorSrc = useModelRaw('large_castle_door');
  const doorModel = useMemo(() => {
    const clone = doorSrc.clone(true);
    clone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    return openDoorLeaves(clone);
  }, [doorSrc]);
  const candleModel = useModel('brass_candleholders');
  const chandelierModel = useModel('lantern_chandelier_01');

  const stained = useMemo(() => makeStainedGlass(5), []);
  const stainedAlt = useMemo(() => makeStainedGlass(17), []);
  const rose = useMemo(() => makeRoseWindow(9), []);
  const ivy = useMemo(() => makeIvyTexture(3), []);

  const mats = useMemo(() => {
    // Three castle-stone sets: weathered brick for the main walls, dressed ashlar for trims/arches.
    const wallMat = pbrStone(wall, {
      color: 0xdad8d0,
      envMapIntensity: 0.55,
      moss: 0.9,
      dirt: 0.9,
      variation: 0.85,
      mossRange: [0.6, 0.84],
    });
    const trimMat = pbrStone(ashlar, {
      color: 0xd2cfc7,
      envMapIntensity: 0.5,
      moss: 0.35,
      dirt: 0.55,
      variation: 0.7,
    });
    const archMat = pbrStone(ashlar, {
      color: 0xd8d5cc,
      side: THREE.DoubleSide,
      envMapIntensity: 0.5,
      moss: 0.38,
      dirt: 0.55,
      variation: 0.7,
    });
    const floorMat = pbr(cobble, { color: 0xb8b0a2, envMapIntensity: 0.5 });
    const woodMat = pbr(wood, { color: 0x8c7a66, envMapIntensity: 0.3 });
    const ironMat = pbr(metal, { color: 0x4b4b4f, metalness: 1, roughness: 0.9, envMapIntensity: 0.9 });
    const clothMat = pbr(cloth, { color: 0x6f5b36, envMapIntensity: 0.3 });
    const glassMat = new THREE.MeshStandardMaterial({
      map: stained,
      emissiveMap: stained,
      emissive: 0xffc46a,
      emissiveIntensity: lowQuality ? 1.15 : 1.45,
      roughness: 0.55,
      metalness: 0.0,
      color: 0x8a6a3a,
      side: THREE.DoubleSide,
    });
    const glassAltMat = glassMat.clone();
    glassAltMat.map = stainedAlt;
    glassAltMat.emissiveMap = stainedAlt;
    const roseMat = new THREE.MeshStandardMaterial({
      map: rose,
      emissiveMap: rose,
      emissive: 0xffc978,
      emissiveIntensity: lowQuality ? 1.1 : 1.5,
      roughness: 0.5,
      color: 0x9a7a4a,
      side: THREE.DoubleSide,
    });
    const ivyMat = new THREE.MeshStandardMaterial({
      map: ivy,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 1,
      metalness: 0,
      color: 0xc9c6b4,
      envMapIntensity: 0.25,
    });
    return { wallMat, trimMat, archMat, floorMat, woodMat, ironMat, clothMat, glassMat, glassAltMat, roseMat, ivyMat };
  }, [wall, ashlar, cobble, wood, metal, cloth, stained, stainedAlt, rose, ivy, lowQuality]);

  const geo = useMemo(() => {
    const fz = -8.75; // facade back face; extrudes to -7.25
    const stone: THREE.BufferGeometry[] = [];
    const trim: THREE.BufferGeometry[] = [];
    const arches: THREE.BufferGeometry[] = [];
    const floors: THREE.BufferGeometry[] = [];
    const woods: THREE.BufferGeometry[] = [];
    const irons: THREE.BufferGeometry[] = [];
    const glassGeos: THREE.BufferGeometry[] = [];
    const glassAltGeos: THREE.BufferGeometry[] = [];
    const F = CHAPEL.floorY;

    // ---------------- facade ----------------
    stone.push(transformed(wallGeometry(5.4, 16.5, 1.5, [], 2.4), [-7.8, 0, fz]));
    stone.push(transformed(wallGeometry(5.4, 16.5, 1.5, [], 2.4), [2.4, 0, fz]));
    stone.push(
      transformed(wallGeometry(4.8, 16.5, 1.5, [{ cx: 2.4, bottom: 0.05, w: 4.3, springH: 5.15, rise: 2.85 }], 2.4), [-2.4, 0, fz]),
    );
    // exterior arch voussoir around the door, facing the player
    arches.push(transformed(archBandGeometry(4.55, 0.0, 2.85, 0.62, 2.4), [0, 5.2, -7.2]));
    // door jambs trim
    stone.push(transformed(boxGeo(0.45, 5.2, 1.8, 2.4), [-2.35, 2.6, -8.0]));
    stone.push(transformed(boxGeo(0.45, 5.2, 1.8, 2.4), [2.35, 2.6, -8.0]));
    // facade gable
    stone.push(transformed(trianglePrism(15.6, 6.9, 1.3, 2.4), [0, 16.5, -8.65]));
    // cross finial
    stone.push(transformed(boxGeo(0.42, 3.4, 0.42, 1.2), [0, 24.6, -8.0]));
    stone.push(transformed(boxGeo(1.9, 0.42, 0.42, 1.2), [0, 25.1, -8.0]));
    // facade buttresses
    for (const sx of [-1, 1]) {
      stone.push(transformed(boxGeo(1.25, 7.6, 1.7, 2.4), [sx * 5.7, 3.8, -7.05]));
      stone.push(transformed(boxGeo(1.0, 3.2, 1.35, 2.4), [sx * 5.7, 8.9, -7.2]));
      const cap = new THREE.ConeGeometry(0.82, 1.9, 4);
      scaleUV(cap, 1.4, 0.9);
      stone.push(transformed(cap, [sx * 5.7, 11.4, -7.2], [0, Math.PI / 4, 0]));
    }

    // ---------------- twin towers ----------------
    for (const sx of [-1, 1]) {
      const tx = sx * 7.95;
      stone.push(transformed(boxGeo(3.5, 22, 3.9, 2.4), [tx, 11, -9.4]));
      // belt course
      trim.push(transformed(boxGeo(3.9, 0.4, 4.3, 2.4), [tx, 12.6, -9.4]));
      trim.push(transformed(boxGeo(3.9, 0.45, 4.3, 2.4), [tx, 21.8, -9.4]));
      // merlons
      for (const cx of [-1.25, 0, 1.25]) {
        for (const cz of [-1.55, 1.55]) {
          if (Math.abs(cx) < 1 && cz > 0) continue;
          stone.push(transformed(boxGeo(0.78, 1.25, 0.62, 1.6), [tx + cx, 22.55, -9.4 + cz]));
        }
      }
      for (const cz of [-0.75, 0.75]) {
        stone.push(transformed(boxGeo(0.62, 1.25, 0.72, 1.6), [tx + sx * 1.52, 22.55, -9.4 + cz]));
      }
      // spire
      const spire = new THREE.ConeGeometry(2.0, 6.2, 8);
      scaleUV(spire, 4.8, 2.6);
      stone.push(transformed(spire, [tx, 25.4, -9.4]));
      // lucarne windows on the tower fronts
      for (const wy of [16.2, 9.0]) {
        const win = new THREE.PlaneGeometry(0.62, 2.9);
        glassAltGeos.push(transformed(win, [tx, wy, -7.43]));
      }
    }

    // ---------------- side walls ----------------
    const sideOpenings: WallOpening[] = [7.5, 12.5, 17.5, 22.5].map((cx) => ({
      cx,
      bottom: 3.4,
      w: 2.3,
      springH: 2.6,
      rise: 2.6,
    }));
    stone.push(transformed(wallGeometry(30, 13, 1.3, sideOpenings, 2.4, 10), [6.5, 0, -8], [0, Math.PI / 2, 0]));
    stone.push(transformed(wallGeometry(30, 13, 1.3, sideOpenings, 2.4, 10), [-7.8, 0, -8], [0, Math.PI / 2, 0]));
    // wall cap stones
    stone.push(transformed(boxGeo(1.7, 0.35, 30.2, 2.4), [7.15, 13.15, -23]));
    stone.push(transformed(boxGeo(1.7, 0.35, 30.2, 2.4), [-7.15, 13.15, -23]));

    const winZ = [-15.5, -20.5, -25.5, -30.5];
    winZ.forEach((z, wi) => {
      for (const sx of [-1, 1]) {
        // glass sits inside the wall thickness
        const pane = new THREE.PlaneGeometry(2.34, 5.3);
        const rotY = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
        const target = wi % 2 === 0 ? glassGeos : glassAltGeos;
        target.push(transformed(pane, [sx * 7.16, 6.02, z], [0, rotY, 0]));
        // stone mullion + sill + arch trim on the interior face
        stone.push(transformed(boxGeo(0.17, 5.0, 0.2, 2.0), [sx * 6.44, 5.95, z]));
        stone.push(transformed(boxGeo(0.55, 0.24, 2.85, 2.0), [sx * 6.32, 3.3, z]));
        const band = archBandGeometry(2.3, 0, 2.32, 0.46, 2.4);
        arches.push(transformed(band, [sx * 6.42, 6.02, z], [0, rotY, 0]));
        // exterior buttresses between windows
      }
    });
    for (const z of [-12.5, -18, -23, -28, -33.2]) {
      for (const sx of [-1, 1]) {
        trim.push(transformed(boxGeo(1.05, 6.6, 1.15, 2.4), [sx * 8.25, 3.3, z]));
        trim.push(transformed(boxGeo(0.85, 1.9, 1.0, 2.4), [sx * 8.2, 7.5, z]));
        const cap = new THREE.ConeGeometry(0.68, 1.5, 4);
        scaleUV(cap, 1.2, 0.8);
        trim.push(transformed(cap, [sx * 8.2, 9.15, z], [0, Math.PI / 4, 0]));
      }
    }

    // ---------------- apse ----------------
    const az = -38.75;
    stone.push(
      transformed(wallGeometry(15.6, 16.5, 1.5, [{ cx: 7.8, bottom: 3.0, w: 6.0, springH: 4.4, rise: 3.6 }], 2.4, 10), [-7.8, 0, az]),
    );
    stone.push(transformed(trianglePrism(15.6, 6.2, 1.3, 2.4), [0, 16.5, -38.65]));
    // big east window glass (inside wall) and tracery
    glassAltGeos.push(transformed(new THREE.PlaneGeometry(5.95, 8.0), [0, 7.0, -38.42]));
    stone.push(transformed(boxGeo(0.22, 5.2, 0.24, 2.0), [-1.05, 5.6, -37.12]));
    stone.push(transformed(boxGeo(0.22, 5.2, 0.24, 2.0), [1.05, 5.6, -37.12]));
    arches.push(transformed(archBandGeometry(6.0, 0, 3.45, 0.55, 2.4), [0, 7.4, -37.1]));
    stone.push(transformed(boxGeo(7.4, 0.3, 0.7, 2.0), [0, 3.0, -37.15]));

    // apse vault (half barrel arching overhead)
    const vault = new THREE.CylinderGeometry(6.6, 6.6, 10.4, 26, 1, true, -Math.PI / 2, Math.PI);
    vault.rotateX(-Math.PI / 2);
    scaleUV(vault, 8.6, 4.3);
    arches.push(transformed(vault, [0, 12.9, -33.2], undefined, [1, 0.78, 1]));
    // vault ribs
    arches.push(transformed(archBandGeometry(12.6, 0, 4.6, 0.55, 2.4), [0, 13.0, -31.6]));
    arches.push(transformed(archBandGeometry(12.6, 0, 4.6, 0.55, 2.4), [0, 13.0, -35.2]));

    // ---------------- towers / facade rose window ----------------
    trim.push(transformed(new THREE.TorusGeometry(2.75, 0.34, 10, 28), [0, 11.9, -7.18]));
    trim.push(transformed(new THREE.TorusGeometry(1.15, 0.16, 8, 20), [0, 11.9, -7.14]));
    trim.push(transformed(new THREE.TorusGeometry(1.95, 0.1, 6, 24), [0, 11.9, -7.16]));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spoke = boxGeo(0.14, 1.65, 0.16, 1.4);
      trim.push(transformed(spoke, [Math.sin(a) * 1.95, 11.9 + Math.cos(a) * 1.95, -7.14], [0, 0, -a]));
    }
    const roseDisc = new THREE.CircleGeometry(2.42, 36);
    const roseGeo = transformed(roseDisc, [0, 11.9, -7.2]);

    // ---------------- columns ----------------
    for (const x of CHAPEL.columnXs) {
      for (const z of CHAPEL.columnZs) {
        trim.push(transformed(boxGeo(1.35, 0.42, 1.35, 2.2), [x, F + 0.21, z]));
        stone.push(transformed(boxGeo(1.12, 0.28, 1.12, 2.2), [x, F + 0.56, z]));
        stone.push(transformed(cylGeo(0.43, 0.52, 8.3, 12, 2.2), [x, F + 0.7 + 4.15, z]));
        // capital rings
        const ring = new THREE.TorusGeometry(0.55, 0.1, 6, 14);
        ring.rotateX(Math.PI / 2);
        stone.push(transformed(ring, [x, F + 8.86, z]));
        trim.push(transformed(boxGeo(1.18, 0.34, 1.18, 2.2), [x, F + 9.05, z]));
        trim.push(transformed(boxGeo(1.5, 0.24, 1.5, 2.2), [x, F + 9.33, z]));
      }
    }

    // ---------------- arches ----------------
    const colZ = CHAPEL.columnZs;
    const spans: [number, number][] = [
      [-8.6, colZ[0]],
      [colZ[0], colZ[1]],
      [colZ[1], colZ[2]],
      [colZ[2], colZ[3]],
      [colZ[3], -33.8],
    ];
    for (const sx of [-1, 1]) {
      for (const [za, zb] of spans) {
        const span = Math.abs(zb - za);
        const mid = (za + zb) / 2;
        const rise = span * 0.52;
        arches.push(transformed(archBandGeometry(span, 0, rise, 0.5, 2.4), [sx * 4.6, 10.08, mid], [0, Math.PI / 2, 0]));
      }
    }
    for (const z of colZ) {
      arches.push(transformed(archBandGeometry(9.2, 0, 3.5, 0.55, 2.4), [0, 10.08, z]));
    }

    // broken remnants of the roof and beams
    woods.push(transformed(boxGeo(13.8, 0.38, 0.38, 1.6), [0, 12.2, -24.4]));
    woods.push(transformed(boxGeo(6.2, 0.3, 0.3, 1.6), [-2.7, 11.5, -20.2], [0.22, 0.35, 0.56]));
    woods.push(transformed(boxGeo(13.8, 0.34, 0.34, 1.6), [0, 13.1, -9.9], [0, 0, 0.04]));
    woods.push(transformed(boxGeo(5.8, 0.32, 0.34, 1.6), [-3.0, F + 0.34, -21.6], [0, 0.55, 0]));
    woods.push(transformed(boxGeo(3.2, 0.28, 0.3, 1.6), [2.6, F + 0.30, -27.2], [0, -0.8, 0]));
    // broken roof slabs over the front bay
    stone.push(transformed(boxGeo(7.2, 0.55, 3.4, 2.4), [3.0, 14.9, -10.8], [0.34, 0.1, 0.1]));
    stone.push(transformed(boxGeo(5.4, 0.5, 3.0, 2.4), [-3.6, 15.2, -12.4], [-0.3, -0.25, -0.22]));
    // fallen masonry inside the nave
    stone.push(transformed(boxGeo(1.6, 0.55, 1.1, 2.2), [-4.1, F + 0.3, -15.7], [0.08, 0.5, 0.12]));
    stone.push(transformed(boxGeo(1.2, 0.45, 1.3, 2.2), [3.9, F + 0.25, -26.6], [-0.1, -0.4, 0.05]));
    stone.push(transformed(boxGeo(1.8, 0.5, 0.9, 2.2), [-1.9, F + 0.27, -30.6], [0.06, 0.3, 0.1]));
    trim.push(transformed(cylGeo(0.38, 0.4, 2.4, 10, 2.0), [4.2, F + 0.4, -31.0], [0.1, 0.3, 1.42]));

    // ---------------- floor, dais, altar ----------------
    floors.push(transformed(boxGeo(13.0, 0.14, 29.4, 3.2), [0, 0.07, -22.9]));
    floors.push(transformed(boxGeo(7.6, 0.16, 6.0, 3.2), [0, 0.22, -34.2]));
    floors.push(transformed(boxGeo(4.4, 0.1, 1.5, 2.6), [0, 0.05, -7.8]));
    // courtyard apron in front of doors (cobbled threshold)
    floors.push(transformed(boxGeo(7.4, 0.12, 5.0, 3.2), [0, 0.02, -4.8]));
    // altar
    stone.push(transformed(boxGeo(2.9, 1.02, 1.15, 2.0), [0, 0.3 + 0.51, -36.3]));
    stone.push(transformed(boxGeo(3.2, 0.18, 1.4, 2.0), [0, 0.3 + 1.1, -36.3]));
    // altar cloth runner
    const runner = boxGeo(1.05, 0.035, 1.52, 0.9);
    const runnerGeo = transformed(runner, [0, 0.3 + 1.2, -36.28]);

    // chandelier chain
    irons.push(transformed(cylGeo(0.05, 0.05, 7.0, 6, 1.0), [0, 15.8, -22.5]));
    // iron door hinges handles omitted

    const stoneGeo = mergeGeos(stone);
    const trimGeo = mergeGeos(trim);
    const archGeo = mergeGeos(arches);
    const floorGeo = mergeGeos(floors);
    const woodGeo = mergeGeos(woods);
    const ironGeo = mergeGeos(irons);
    const glassGeo = glassGeos.length ? mergeGeos(glassGeos) : null;
    const glassAltGeo = glassAltGeos.length ? mergeGeos(glassAltGeos) : null;

    return { stoneGeo, trimGeo, archGeo, floorGeo, woodGeo, ironGeo, glassGeo, glassAltGeo, roseGeo, runnerGeo };
  }, []);

  // ivy card placements (original procedural clusters)
  const ivyCards = useMemo(() => {
    const cards: { pos: [number, number, number]; rot: [number, number, number]; w: number; h: number }[] = [
      { pos: [-6.2, 3.4, -7.18], rot: [0, 0, 0.06], w: 4.2, h: 5.6 },
      { pos: [-9.25, 5.2, -7.42], rot: [0, 0, 0.1], w: 2.8, h: 6.4 },
      { pos: [9.55, 4.0, -7.4], rot: [0, 0, -0.05], w: 2.6, h: 5.2 },
      { pos: [-8.9, 3.5, -14.5], rot: [0, -Math.PI / 2, 0.05], w: 4.4, h: 5.6 },
      { pos: [-8.9, 4.6, -25.5], rot: [0, -Math.PI / 2, 0], w: 5.0, h: 6.2 },
      { pos: [8.9, 3.2, -20.5], rot: [0, Math.PI / 2, 0], w: 4.0, h: 5.4 },
      { pos: [8.9, 5.4, -31.5], rot: [0, Math.PI / 2, 0], w: 3.8, h: 5.2 },
      { pos: [3.6, 5.6, -39.55], rot: [0, Math.PI, 0], w: 4.2, h: 6.0 },
      { pos: [-6.35, 4.2, -17.4], rot: [0, Math.PI / 2, 0.04], w: 2.4, h: 5.0 },
    ];
    void cloth;
    return cards;
  }, [cloth]);

  // position candleholders and chandelier
  const chandelierPos: [number, number, number] = [0, 12.55, -22.5];
  const candlesPos: [number, number, number] = [0, 0.3 + 1.19, -36.3];

  return (
    <group name="chapel">
      <mesh geometry={geo.stoneGeo} material={mats.wallMat} castShadow receiveShadow />
      <mesh geometry={geo.trimGeo} material={mats.trimMat} castShadow receiveShadow />
      <mesh geometry={geo.archGeo} material={mats.archMat} castShadow receiveShadow />
      <mesh geometry={geo.floorGeo} material={mats.floorMat} receiveShadow />
      <mesh geometry={geo.woodGeo} material={mats.woodMat} castShadow receiveShadow />
      <mesh geometry={geo.ironGeo} material={mats.ironMat} castShadow />
      {geo.glassGeo && <mesh geometry={geo.glassGeo} material={mats.glassMat} />}
      {geo.glassAltGeo && <mesh geometry={geo.glassAltGeo} material={mats.glassAltMat} />}
      <mesh geometry={geo.roseGeo} material={mats.roseMat} position={[0, 0, 0.0]} />
      <mesh geometry={geo.runnerGeo} material={mats.clothMat} receiveShadow castShadow />

      {/* ivy cards */}
      {ivyCards.map((c, i) => (
        <mesh key={i} position={c.pos} rotation={c.rot} material={mats.ivyMat}>
          <planeGeometry args={[c.w, c.h]} />
        </mesh>
      ))}

      {/* tattered banners */}
      <Banner position={[-4.4, 17.2, -7.05]} width={1.7} height={5.4} variant="umber" phase={0.4} />
      <Banner position={[4.4, 17.2, -7.05]} width={1.7} height={5.4} variant="olive" phase={2.1} />
      <Banner position={[6.3, 11.3, -18.0]} rotationY={-Math.PI / 2} width={1.6} height={4.9} variant="olive" phase={1.2} />
      <Banner position={[-6.3, 11.3, -18.0]} rotationY={Math.PI / 2} width={1.6} height={4.9} variant="umber" phase={2.7} />
      <Banner position={[6.3, 11.3, -28.0]} rotationY={-Math.PI / 2} width={1.6} height={4.9} variant="umber" phase={3.4} />
      <Banner position={[-6.3, 11.3, -28.0]} rotationY={Math.PI / 2} width={1.6} height={4.9} variant="olive" phase={4.9} />

      {/* door (Poly Haven, CC0) — opened inward */}
      <group position={[0.14, 0.05, -8.42]} scale={2.62}>
        <primitive object={doorModel} />
      </group>

      {/* altar candleholders */}
      <primitive object={candleModel} position={candlesPos} scale={1.2} />

      {/* chandelier */}
      <primitive object={chandelierModel} position={chandelierPos} scale={2.2} />

      {/* warm local lights */}
      <pointLight position={[0, 3.4, -34.5]} color="#ffb560" intensity={lowQuality ? 26 : 38} distance={17} decay={2} />
      <pointLight position={[0, 10.8, -22.5]} color="#ffb25c" intensity={lowQuality ? 18 : 26} distance={18} decay={2} />
      <pointLight position={[-5.2, 2.4, -3.0]} color="#ffb060" intensity={lowQuality ? 8 : 12} distance={11} decay={2} />
    </group>
  );
}
