import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function scaleUV(geom: THREE.BufferGeometry, su: number, sv: number, ou = 0, ov = 0) {
  const uv = geom.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!uv) return geom;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * su + ou, uv.getY(i) * sv + ov);
  }
  uv.needsUpdate = true;
  return geom;
}

/** BoxGeometry with UVs scaled to physical size so texture density is uniform (tile in metres). */
export function boxGeo(w: number, h: number, d: number, tile = 2.4): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const dims: [number, number][] = [
    [d, h], // +x
    [d, h], // -x
    [w, d], // +y
    [w, d], // -y
    [w, h], // +z
    [w, h], // -z
  ];
  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / 4);
    const [du, dv] = dims[face];
    uv.setXY(i, uv.getX(i) * (du / tile), uv.getY(i) * (dv / tile));
  }
  uv.needsUpdate = true;
  return g;
}

export function cylGeo(rTop: number, rBot: number, h: number, radial = 12, tile = 2.4, open = false, thetaStart = 0, thetaLength = Math.PI * 2) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, radial, 1, open, thetaStart, thetaLength);
  scaleUV(g, ((rTop + rBot) * Math.PI * thetaLength / Math.PI) / tile, h / tile);
  return g;
}

/** Outline of a gothic pointed arch opening, from the bottom-left corner, clockwise-ish. */
export function pointedArchOutline(w: number, springH: number, rise: number, cx = 0, bottom = 0): THREE.Vector2[] {
  const hw = w / 2;
  const pts: THREE.Vector2[] = [];
  const steps = 7;
  pts.push(new THREE.Vector2(cx - hw, bottom));
  pts.push(new THREE.Vector2(cx - hw, bottom + springH));
  // left curve to apex using quadratic bezier sampled
  const p0 = new THREE.Vector2(cx - hw, bottom + springH);
  const c1 = new THREE.Vector2(cx - hw * 0.94, bottom + springH + rise * 0.68);
  const p1 = new THREE.Vector2(cx, bottom + springH + rise);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push(new THREE.Vector2(mt * mt * p0.x + 2 * mt * t * c1.x + t * t * p1.x, mt * mt * p0.y + 2 * mt * t * c1.y + t * t * p1.y));
  }
  const c2 = new THREE.Vector2(cx + hw * 0.94, bottom + springH + rise * 0.68);
  const p2 = new THREE.Vector2(cx + hw, bottom + springH);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push(new THREE.Vector2(mt * mt * p1.x + 2 * mt * t * c2.x + t * t * p2.x, mt * mt * p1.y + 2 * mt * t * c2.y + t * t * p2.y));
  }
  pts.push(new THREE.Vector2(cx + hw, bottom));
  return pts;
}

export function archHole(w: number, springH: number, rise: number, cx = 0, bottom = 0): THREE.Path {
  const pts = pointedArchOutline(w, springH, rise, cx, bottom);
  const path = new THREE.Path();
  pts.forEach((p, i) => (i === 0 ? path.moveTo(p.x, p.y) : path.lineTo(p.x, p.y)));
  path.closePath();
  return path;
}

export interface WallOpening {
  cx: number;
  bottom: number;
  w: number;
  springH: number;
  rise: number;
}

/** Extrudes a rectangular wall (origin bottom-left) with pointed-arch holes, UVs scaled in metres. */
export function wallGeometry(width: number, height: number, depth: number, openings: WallOpening[], tile = 2.4, curveSegments = 8): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(width, 0);
  shape.lineTo(width, height);
  shape.lineTo(0, height);
  shape.closePath();
  for (const o of openings) {
    shape.holes.push(archHole(o.w, o.springH, o.rise, o.cx, o.bottom));
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments });
  scaleUV(g, 1 / tile, 1 / tile);
  return g;
}

/**
 * A pointing arch band (voussoir ring) in the XY plane, springing at y=0 centred on x=0.
 * Built as a ribbon quad strip following the arch centreline — cheap, robust, smooth.
 */
export function archBandGeometry(span: number, springH: number, rise: number, band = 0.6, tile = 2.4): THREE.BufferGeometry {
  // centreline from left foot, up the leg, over the pointed arch, down the right leg
  const cl: THREE.Vector2[] = [];
  const legY = Math.max(0, springH - rise * 0.12);
  const hw = span / 2;
  cl.push(new THREE.Vector2(-hw, 0));
  cl.push(new THREE.Vector2(-hw, legY));
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const p = new THREE.Vector2(
      mt * mt * -hw + 2 * mt * t * (-hw * 0.94) + t * t * 0,
      mt * mt * legY + 2 * mt * t * (legY + rise * 0.68) + t * t * (legY + rise + band * 0.6),
    );
    cl.push(p);
  }
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const p = new THREE.Vector2(
      mt * mt * 0 + 2 * mt * t * (hw * 0.94) + t * t * hw,
      mt * mt * (legY + rise + band * 0.6) + 2 * mt * t * (legY + rise * 0.68) + t * t * legY,
    );
    cl.push(p);
  }
  cl.push(new THREE.Vector2(hw, 0));

  const positions: number[] = [];
  const uvs: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  let arc = 0;
  const half = band / 2;
  for (let i = 0; i < cl.length; i++) {
    const a = cl[Math.max(0, i - 1)];
    const b = cl[Math.min(cl.length - 1, i + 1)];
    const dir = new THREE.Vector2().subVectors(b, a).normalize();
    const nrm = new THREE.Vector2(-dir.y, dir.x);
    if (i > 0) arc += cl[i].distanceTo(cl[i - 1]);
    const p = cl[i];
    positions.push(p.x + nrm.x * half, p.y + nrm.y * half, 0);
    positions.push(p.x - nrm.x * half, p.y - nrm.y * half, 0);
    uvs.push(arc / tile, 0, arc / tile, band / tile);
    normals.push(0, 0, 1, 0, 0, 1);
    if (i < cl.length - 1) {
      const k = i * 2;
      indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setIndex(indices);
  return g;
}

/** Merges heterogeneous geometries into one non-indexed geometry with position/normal/uv only. */
export function mergeGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const cleaned = geos.map((g0) => {
    let g = g0.index ? g0.toNonIndexed() : g0.clone();
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    }
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) {
      const n = g.getAttribute('position').count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    return g;
  });
  const merged = mergeGeometries(cleaned, false);
  if (!merged) throw new Error('mergeGeometries failed');
  return merged;
}

export function transformed(g: THREE.BufferGeometry, pos: [number, number, number], rot?: [number, number, number], scale?: [number, number, number] | number) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  if (rot) q.setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
  const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : scale ? new THREE.Vector3(...scale) : new THREE.Vector3(1, 1, 1);
  m.compose(new THREE.Vector3(...pos), q, s);
  return g.clone().applyMatrix4(m);
}

/** Radial gradient sprite texture (canvas) used for glows, motes, fog puffs. */
export function radialTexture(size = 128, stops: [number, string][] = [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) g.addColorStop(o, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
