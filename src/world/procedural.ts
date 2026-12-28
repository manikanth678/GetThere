// Original procedural artwork painted onto canvases at runtime: stained glass, rose window,
// tattered banners, ivy, sigils and flame sprites. Nothing here is copied from another work.
import * as THREE from 'three';

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function tex(canvas: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const GLASS_PALETTE = ['#b8741f', '#d99a35', '#e9bf62', '#7e6a2b', '#5a4a22', '#34425e', '#6e2f26', '#c9b98a', '#8f6a2c'];

/** Tall gothic stained-glass window texture (use as map + emissiveMap). */
export function makeStainedGlass(seed = 5): THREE.CanvasTexture {
  const W = 384;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const r = rng(seed);
  g.fillStyle = '#120d08';
  g.fillRect(0, 0, W, H);

  // mosaic cells
  const cols = 6;
  const rows = 16;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const cw = W / cols;
      const ch = H / rows;
      const jx = (r() - 0.5) * cw * 0.35;
      const jy = (r() - 0.5) * ch * 0.35;
      const col = GLASS_PALETTE[Math.floor(r() * GLASS_PALETTE.length)];
      const cx = i * cw + cw / 2 + jx;
      const cy = j * ch + ch / 2 + jy;
      // radial glow: brighter toward the central column
      const central = 1 - Math.abs(i - (cols - 1) / 2) / (cols / 2);
      g.globalAlpha = 0.55 + central * 0.45;
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(cx - cw * 0.46, cy - ch * 0.4);
      g.lineTo(cx + cw * 0.44, cy - ch * 0.46 + (r() - 0.5) * 8);
      g.lineTo(cx + cw * 0.48, cy + ch * 0.42);
      g.lineTo(cx - cw * 0.42, cy + ch * 0.45);
      g.closePath();
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = 'rgba(10,7,4,0.9)';
      g.lineWidth = 4;
      g.stroke();
      // highlights
      g.fillStyle = 'rgba(255,225,160,0.14)';
      g.beginPath();
      g.arc(cx - 6, cy - 8, Math.min(cw, ch) * 0.2, 0, Math.PI * 2);
      g.fill();
    }
  }
  // emblem: ring and rising flame in the upper mid
  const ex = W / 2;
  const ey = H * 0.34;
  g.strokeStyle = '#f4cf78';
  g.lineWidth = 10;
  g.beginPath();
  g.arc(ex, ey, 78, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 5;
  g.beginPath();
  g.arc(ex, ey, 52, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#f7d98c';
  g.beginPath();
  g.moveTo(ex, ey - 92);
  g.quadraticCurveTo(ex + 30, ey - 10, ex, ey + 46);
  g.quadraticCurveTo(ex - 30, ey - 10, ex, ey - 92);
  g.fill();
  // lead tracery: vertical mullions
  g.strokeStyle = 'rgba(8,6,4,0.95)';
  g.lineWidth = 9;
  for (const x of [W * 0.34, W * 0.66]) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, H);
    g.stroke();
  }
  // chevrons below
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(12,8,5,0.85)';
  for (let k = 0; k < 4; k++) {
    const y = H * 0.62 + k * 70;
    g.beginPath();
    g.moveTo(W * 0.12, y + 40);
    g.lineTo(W * 0.5, y - 30);
    g.lineTo(W * 0.88, y + 40);
    g.stroke();
  }
  // soft top-to-bottom shading
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(0,0,0,0.4)');
  grad.addColorStop(0.4, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  return tex(c);
}

/** Circular rose window glass texture. */
export function makeRoseWindow(seed = 9): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r = rng(seed);
  g.fillStyle = '#0c0906';
  g.fillRect(0, 0, S, S);
  const cx = S / 2;
  const cy = S / 2;
  const petals = 12;
  for (let ring = 0; ring < 2; ring++) {
    const r0 = ring === 0 ? 52 : 128;
    const r1 = ring === 0 ? 118 : 236;
    for (let i = 0; i < petals; i++) {
      const a0 = (i / petals) * Math.PI * 2 + (ring ? Math.PI / petals : 0);
      const a1 = ((i + 1) / petals) * Math.PI * 2 + (ring ? Math.PI / petals : 0);
      const am = (a0 + a1) / 2;
      const col = GLASS_PALETTE[Math.floor(r() * GLASS_PALETTE.length)];
      g.fillStyle = col;
      g.globalAlpha = 0.75 + r() * 0.25;
      g.beginPath();
      g.moveTo(cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0);
      g.lineTo(cx + Math.cos(am) * (r0 + (r1 - r0) * 0.72), cy + Math.sin(am) * (r0 + (r1 - r0) * 0.72));
      g.lineTo(cx + Math.cos(a1) * r0, cy + Math.sin(a1) * r0);
      g.arc(cx, cy, r1, a1, a0, true);
      g.closePath();
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = 'rgba(8,6,4,0.95)';
      g.lineWidth = 5;
      g.stroke();
    }
  }
  // centre sun
  const grad = g.createRadialGradient(cx, cy, 4, cx, cy, 56);
  grad.addColorStop(0, '#fff0c4');
  grad.addColorStop(0.5, '#e8b04a');
  grad.addColorStop(1, '#8a5a1c');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(cx, cy, 54, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#0a0705';
  g.lineWidth = 8;
  g.stroke();
  // outer ring + spokes
  g.strokeStyle = 'rgba(10,7,5,0.95)';
  g.lineWidth = 10;
  for (const rad of [120, 238]) {
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.stroke();
  }
  return tex(c);
}

/** Tattered cloth banner: albedo with painted sigil and a matching alpha mask. */
export function makeBannerTexture(variant: 'olive' | 'umber' = 'olive'): { map: THREE.CanvasTexture; alphaMap: THREE.CanvasTexture } {
  const W = 256;
  const H = 768;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const r = rng(variant === 'olive' ? 21 : 47);
  const base = variant === 'olive' ? '#4d4a2c' : '#4a3323';
  const dark = variant === 'olive' ? '#2b2a18' : '#2a1b12';
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, base);
  grad.addColorStop(0.6, dark);
  grad.addColorStop(1, base);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  // weave + stains
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${20 + r() * 40},${18 + r() * 30},${10 + r() * 20},${0.05 + r() * 0.08})`;
    g.fillRect(r() * W, r() * H, 2 + r() * 30, 1 + r() * 5);
  }
  // gold border lines
  g.strokeStyle = 'rgba(214,168,84,0.75)';
  g.lineWidth = 5;
  g.strokeRect(14, 18, W - 28, H - 60);
  g.lineWidth = 2;
  g.strokeRect(24, 28, W - 48, H - 80);

  // sigil: ring + spear/flame (original "First Light" mark)
  const cx = W / 2;
  const cy = H * 0.36;
  g.strokeStyle = '#d9ab55';
  g.lineWidth = 11;
  g.beginPath();
  g.arc(cx, cy, 58, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#e6bd6c';
  g.beginPath();
  g.moveTo(cx, cy - 96);
  g.quadraticCurveTo(cx + 26, cy - 10, cx, cy + 62);
  g.quadraticCurveTo(cx - 26, cy - 10, cx, cy - 96);
  g.fill();
  g.strokeStyle = '#d9ab55';
  g.lineWidth = 4;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * 68, cy + Math.sin(a) * 68);
    g.lineTo(cx + Math.cos(a) * 86, cy + Math.sin(a) * 86);
    g.stroke();
  }
  // lower diamond ornament
  g.beginPath();
  g.moveTo(cx, H * 0.62);
  g.lineTo(cx + 30, H * 0.68);
  g.lineTo(cx, H * 0.74);
  g.lineTo(cx - 30, H * 0.68);
  g.closePath();
  g.stroke();

  // alpha mask: torn lower edge + holes
  const a = document.createElement('canvas');
  a.width = W;
  a.height = H;
  const ag = a.getContext('2d')!;
  ag.fillStyle = '#fff';
  ag.fillRect(0, 0, W, H);
  ag.fillStyle = '#000';
  // ragged bottom
  ag.beginPath();
  ag.moveTo(0, H);
  let x = 0;
  while (x < W) {
    const w = 10 + r() * 18;
    const depth = 40 + r() * 150 + (r() > 0.78 ? 130 : 0);
    ag.lineTo(x, H - depth);
    ag.lineTo(x + w * 0.5, H - depth * (0.55 + r() * 0.4));
    ag.lineTo(x + w, H - depth * (0.7 + r() * 0.3));
    x += w;
  }
  ag.lineTo(W, H);
  ag.closePath();
  ag.fill();
  // small tears
  for (let i = 0; i < 10; i++) {
    const tx = 20 + r() * (W - 40);
    const ty = H * (0.45 + r() * 0.4);
    ag.beginPath();
    ag.ellipse(tx, ty, 3 + r() * 7, 10 + r() * 28, r() * 0.6 - 0.3, 0, Math.PI * 2);
    ag.fill();
  }
  // streaks of wear
  for (let i = 0; i < 14; i++) {
    ag.globalAlpha = 0.25 + r() * 0.35;
    ag.fillRect(r() * W, H * (0.3 + r() * 0.55), 2 + r() * 4, 30 + r() * 90);
  }
  return { map: tex(c), alphaMap: tex(a, false) };
}

/** Cluster of ivy leaves with transparent background for alpha-tested cards. */
export function makeIvyTexture(seed = 3): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = S;
  const g = c.getContext('2d')!;
  const r = rng(seed);
  g.clearRect(0, 0, S, S);
  // vines
  g.strokeStyle = 'rgba(52,42,26,0.95)';
  g.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    let x = 40 + r() * (S - 80);
    let y = S * (0.78 + r() * 0.2);
    g.lineWidth = 2 + r() * 3;
    g.beginPath();
    g.moveTo(x, y);
    const segs = 7 + Math.floor(r() * 5);
    for (let k = 0; k < segs; k++) {
      const nx = x + (r() - 0.5) * 110;
      const ny = y - 30 - r() * 55;
      g.quadraticCurveTo(x + (r() - 0.5) * 40, (y + ny) / 2, nx, ny);
      // leaves along vine
      const leaves = 3 + Math.floor(r() * 4);
      for (let l = 0; l < leaves; l++) {
        const lx = nx + (r() - 0.5) * 60;
        const ly = ny + (r() - 0.5) * 45;
        const size = 11 + r() * 15;
        const rot = r() * Math.PI * 2;
        const shade = 0.55 + r() * 0.45;
        const red = Math.round(52 + 40 * shade + r() * 14);
        const grn = Math.round(66 + 52 * shade + r() * 18);
        const blu = Math.round(28 + 20 * shade);
        g.save();
        g.translate(lx, ly);
        g.rotate(rot);
        g.fillStyle = `rgb(${red},${grn},${blu})`;
        g.beginPath();
        // heart-ish leaf
        g.moveTo(0, -size);
        g.bezierCurveTo(size * 0.9, -size * 0.7, size * 1.0, size * 0.35, 0, size * 0.9);
        g.bezierCurveTo(-size * 1.0, size * 0.35, -size * 0.9, -size * 0.7, 0, -size);
        g.fill();
        g.strokeStyle = 'rgba(25,32,14,0.55)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(0, -size * 0.8);
        g.lineTo(0, size * 0.8);
        g.stroke();
        g.restore();
      }
      x = nx;
      y = ny;
    }
  }
  return tex(c);
}

/** Soft flame sprite. */
export function makeFlameTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 128, 256);
  const grad = g.createRadialGradient(64, 170, 4, 64, 150, 110);
  grad.addColorStop(0, 'rgba(255,250,220,1)');
  grad.addColorStop(0.22, 'rgba(255,214,110,0.95)');
  grad.addColorStop(0.5, 'rgba(255,138,40,0.72)');
  grad.addColorStop(0.8, 'rgba(200,60,10,0.25)');
  grad.addColorStop(1, 'rgba(120,20,0,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(64, 8);
  g.bezierCurveTo(100, 90, 116, 170, 64, 240);
  g.bezierCurveTo(12, 170, 28, 90, 64, 8);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Glowing rune columns for the shrine stele (white-gold on transparent). */
export function makeSigilTexture(seed = 13): THREE.CanvasTexture {
  const W = 256;
  const H = 768;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const r = rng(seed);
  g.clearRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,214,130,0.95)';
  g.shadowColor = 'rgba(255,170,60,0.95)';
  g.shadowBlur = 14;
  g.lineWidth = 6;
  g.lineCap = 'round';
  // central spine with glyph rows
  g.beginPath();
  g.moveTo(W / 2, 40);
  g.lineTo(W / 2, H - 40);
  g.stroke();
  for (let row = 0; row < 7; row++) {
    const y = 90 + row * 92;
    const kind = Math.floor(r() * 4);
    g.lineWidth = 5;
    g.beginPath();
    if (kind === 0) {
      g.moveTo(W / 2 - 42, y - 24);
      g.lineTo(W / 2, y);
      g.lineTo(W / 2 - 42, y + 24);
      g.moveTo(W / 2 + 42, y - 24);
      g.lineTo(W / 2, y);
      g.lineTo(W / 2 + 42, y + 24);
    } else if (kind === 1) {
      g.arc(W / 2 - 46, y, 18, 0, Math.PI * 2);
      g.moveTo(W / 2 + 28, y - 22);
      g.lineTo(W / 2 + 58, y);
      g.lineTo(W / 2 + 28, y + 22);
    } else if (kind === 2) {
      g.moveTo(W / 2 - 52, y + 18);
      g.lineTo(W / 2 - 26, y - 22);
      g.lineTo(W / 2 - 4, y + 18);
      g.moveTo(W / 2 + 20, y - 22);
      g.lineTo(W / 2 + 20, y + 22);
      g.moveTo(W / 2 + 20, y);
      g.lineTo(W / 2 + 56, y - 18);
    } else {
      g.moveTo(W / 2 - 48, y - 20);
      g.lineTo(W / 2 - 20, y - 20);
      g.lineTo(W / 2 - 20, y + 20);
      g.lineTo(W / 2 + 14, y + 20);
      g.moveTo(W / 2 + 34, y - 20);
      g.lineTo(W / 2 + 56, y + 20);
    }
    g.stroke();
  }
  // crown star
  g.beginPath();
  g.arc(W / 2, 54, 26, 0, Math.PI * 2);
  g.stroke();
  return tex(c);
}
