#!/usr/bin/env node
// M1-P spike capture: side-by-side screenshots of the current Wanderer and the CC0 Quaternius
// Universal Base Characters inside the real scene (same sun, sky, fog, shadows, tone-mapping and
// post-processing), opened through the throwaway `?spike=quaternius` flag.
//
//   node scripts/spike-quaternius.mjs               # all comparison shots
//   node scripts/spike-quaternius.mjs closeup vista # subset
//
// Requires a production build in dist/ (`npm run build`) and the spike assets produced by
// `node scripts/spike-quaternius-assets.mjs`. Output: screenshots/spike-quaternius/.
// Rendering: hardware GPU when available, otherwise SwiftShader fallback (see scripts/browser.mjs).
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { launchGameBrowser, describeGpu } from './browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const { chromium } = require('playwright-core');

const PORT = Number(process.env.PORT || 4180);
const OUT = path.resolve(ROOT, process.env.SPIKE_OUT || 'screenshots/spike-quaternius');
const only = new Set(process.argv.slice(2).filter((a) => !a.startsWith('--')));
const want = (name) => only.size === 0 || only.has(name);

if (!fs.existsSync(path.join(ROOT, 'dist/index.html'))) {
  console.log('dist/ missing — running production build first…');
  const b = spawnSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit' });
  if (b.status !== 0) process.exit(1);
}
if (!fs.existsSync(path.join(ROOT, 'dist/assets/spike/quaternius/animations.glb'))) {
  console.error('Spike assets missing under public/assets/spike/quaternius — run `node scripts/spike-quaternius-assets.mjs` first.');
  process.exit(1);
}
fs.mkdirSync(OUT, { recursive: true });

const viteBin = path.join(ROOT, 'node_modules/vite/bin/vite.js');
const server = spawn(process.execPath, [viteBin, 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('preview server did not start')), 20000);
  server.stdout.on('data', (d) => {
    if (d.toString().includes(String(PORT))) {
      clearTimeout(timer);
      resolve();
    }
  });
  server.stderr.on('data', (d) => process.stderr.write(d));
});

let browser;
let exitCode = 0;
try {
  const launched = await launchGameBrowser(chromium, { headless: true });
  browser = launched.browser;
  const gpu = launched.gpu;
  console.log(`Renderer:${gpu.software ? ' SOFTWARE' : ' HARDWARE'}\n${describeGpu(gpu)}`);
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  async function waitFrames(n, timeout = 240000) {
    const f0 = await ev(() => window.__getthere.getState().frame);
    await page.waitForFunction(([f, k]) => window.__getthere.getState().frame >= f + k, [f0, n], { timeout, polling: 300 });
  }
  async function click(sel) {
    try {
      await page.click(sel, { timeout: 8000 });
    } catch {
      await page.click(sel, { force: true, timeout: 10000 });
    }
  }
  async function shot(file, frames = 3) {
    await waitFrames(frames);
    await page.waitForTimeout(1100);
    const dest = path.join(OUT, file);
    await page.screenshot({ path: dest });
    const s = await ev(() => window.__getthere.getState());
    console.log(`captured ${path.relative(ROOT, dest)} — frame ${s.frame}, geometries ${s.render.geometries}, textures ${s.render.textures}, programs ${s.render.programs}`);
  }

  await page.goto(`http://localhost:${PORT}/?spike=quaternius`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__getthere && window.__getthere.isReady(), null, { timeout: 240000 });
  await page.waitForFunction(() => window.__spike && window.__spike.loaded === true, null, { timeout: 240000 });

  // Enter gameplay, hide the HUD, and put the Wanderer in the same story state as the acceptance capture.
  await click('[data-testid="btn-start"]');
  await page.waitForSelector('[data-testid="opening-cinematic"]', { timeout: 15000 });
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__getthere.getState().screen === 'playing', null, { timeout: 30000 });
  await waitFrames(1);
  await ev(() => {
    const d = window.__getthere;
    d.acceptQuest();
    d.kindle('court');
    d.kindle('west');
    d.kindle('east');
    d.closeDialog();
    d.hideHud(true);
    d.simulate(0.2);
  });

  const spawn = await ev(() => {
    const s = window.__getthere.getState();
    return { x: s.player.pos[0], y: s.player.pos[1], z: s.player.pos[2] };
  });
  const YAW_CAMERA = -0.592;
  // screen-right on the pilgrim path close-up (camera sits at spawn + (-1.85, *, +2.75))
  const right = { x: 0.83, z: 0.56 };
  const hide = async () => ev(() => {
    Object.assign(window.__spike.poses.male, { visible: false });
    Object.assign(window.__spike.poses.female, { visible: false });
  });
  const pose = (variant, p) => ev(([k, v]) => Object.assign(window.__spike.poses[k], v), [variant, p]);
  const place = async (px, pz, yaw) => {
    await ev(([x, z, y]) => {
      const d = window.__getthere;
      d.clearView();
      d.teleport(x, z, y);
      d.simulate(0.4);
    }, [px, pz, yaw]);
    return ev(() => window.__getthere.getState().player.pos[1]);
  };

  const cz = spawn.z + 0.4; // the Wanderer's close-up spot on the path
  const midX = spawn.x + right.x * 0.36;
  const midZ = cz + right.z * 0.36;

  if (want('closeup')) {
    const gy = await place(spawn.x, cz, YAW_CAMERA);
    // Both figures face the close-up camera; the Quaternius character stands 0.72 m to the Wanderer's screen-right.
    const q = { x: spawn.x + right.x * 0.72, z: cz + right.z * 0.72, y: gy, yaw: YAW_CAMERA };
    const cam = { pos: [midX - 0.558 * 3.55, gy + 1.5, midZ + 0.83 * 3.55], look: [midX, gy + 1.06, midZ], fov: 36 };
    await ev(([p, l, f]) => window.__getthere.setView(p, l, f), [cam.pos, cam.look, cam.fov]);

    await hide();
    await pose('male', { ...q, visible: true, hair: ['short'] });
    await shot('01-closeup-wanderer-vs-quaternius-male.png');

    await hide();
    await pose('female', { ...q, visible: true, hair: ['long'] });
    await shot('02-closeup-wanderer-vs-quaternius-female.png');

    await hide();
    await pose('male', { ...q, visible: true, hair: ['short', 'beard'] });
    await pose('female', { x: q.x + right.x * 0.72, z: q.z + right.z * 0.72, y: gy, yaw: YAW_CAMERA, visible: true, hair: ['buns'] });
    const mid2X = midX + right.x * 0.36;
    const mid2Z = midZ + right.z * 0.36;
    await ev(([p, l, f]) => window.__getthere.setView(p, l, f), [[mid2X - 0.558 * 4.1, gy + 1.5, mid2Z + 0.83 * 4.1], [mid2X, gy + 1.06, mid2Z], 36]);
    await shot('03-closeup-all-three.png');
  }

  if (want('vista')) {
    await hide();
    const gy = await place(spawn.x, cz, Math.PI);
    await pose('male', { x: spawn.x - 0.62, z: cz - 0.12, y: gy, yaw: Math.PI, visible: true, hair: ['short'] });
    await pose('female', { x: spawn.x + 0.62, z: cz - 0.12, y: gy, yaw: Math.PI, visible: true, hair: ['long'] });
    await ev(() => window.__getthere.viewpoint('vista'));
    await shot('04-path-trio-chapel-behind.png');
  }

  if (want('sanctuary')) {
    await hide();
    const gy = await place(0.45, -25.7, 0);
    await pose('male', { x: -0.55, z: -25.7, y: gy, yaw: 0, visible: true, hair: ['short'] });
    await pose('female', { x: 1.45, z: -25.7, y: gy, yaw: 0, visible: true, hair: ['long'] });
    await ev(() => window.__getthere.setView([0.95, 1.72, -21.9], [0.45, 1.16, -25.7], 42));
    await shot('05-sanctuary-interior-trio.png');
  }

  if (errors.length) {
    console.error('Page errors during spike capture:\n' + errors.slice(0, 10).join('\n'));
    exitCode = 1;
  }
} catch (err) {
  console.error('SPIKE CAPTURE FAILED:', err);
  exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
  server.kill('SIGTERM');
}
process.exit(exitCode);
