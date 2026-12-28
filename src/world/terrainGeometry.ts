import * as THREE from 'three';
import {
  TERRAIN_HALF,
  TERRAIN_SEGMENTS,
  TERRAIN_SIZE,
  pathWeight,
  plateauR,
  terrainHeight,
} from './terrainMath';

let cached: THREE.BufferGeometry | null = null;

/** Single shared terrain geometry (mesh + trimesh collider use identical vertices). */
export function getTerrainGeometry(): THREE.BufferGeometry {
  if (cached) return cached;
  const g = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
  g.rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const splat = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = terrainHeight(x, z);
    pos.setY(i, y);
    splat[i * 3 + 0] = pathWeight(x, z);
    splat[i * 3 + 1] = 1;
    splat[i * 3 + 2] = plateauR(x, z) > 1.02 ? 1 : 0;
  }
  g.setAttribute('aSplat', new THREE.BufferAttribute(splat, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.computeBoundingBox();
  cached = g;
  return g;
}

export function getTerrainColliderData(): { vertices: Float32Array; indices: Uint32Array } {
  const g = getTerrainGeometry();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const idx = g.getIndex()!;
  const vertices = new Float32Array(pos.array as Float32Array);
  const indices = new Uint32Array(idx.array as ArrayLike<number>);
  return { vertices, indices };
}

export { TERRAIN_HALF };
