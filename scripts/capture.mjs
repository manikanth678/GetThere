#!/usr/bin/env node
// Captures the acceptance screenshots with a deterministic camera and game state.
//
//   node scripts/capture.mjs                 # all shots
//   node scripts/capture.mjs vista closeup   # only the named shots
//
// Requires a production build in dist/ (`npm run build`).
// Rendering: uses the hardware GPU when Chromium can provide one; otherwise relaunches on
// SwiftShader (expect ~10–20 s per rendered frame there). `--gpu` requires a real GPU and
// `--swiftshader` forces software rendering. See docs/GPU_VERIFICATION.md.
// Environment overrides: CHROME_PATH, PORT (default 4178), CAPTURE_OUT (default ./screenshots),
// CAPTURE_QUALITY (high | low, default high), GETTHERE_CHROME_ARGS (extra Chromium flags),
// GETTHERE_SOFTWARE_RENDERING=1.
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { launchGameBrowser, describeGpu } from './browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const { chromium } = require('playwright-core');

const PORT = Number(process.env.PORT || 4178);
const OUT = path.resolve(ROOT, process.env.CAPTURE_OUT || 'screenshots');
const only = new Set(process.argv.slice(2).filter((a) => !a.startsWith('--')));
const want = (name) => only.size === 0 || only.has(name);

if (!fs.existsSync(path.join(ROOT, 'dist/index.html'))) {
  console.log('dist/ missing — running production build first…');
  const b = spawnSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit' });
  if (b.status !== 0) process.exit(1);
}
fs.mkdirSync(OUT, { recursive: true });

// Spawn vite directly so that killing the child reliably releases the port.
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
  async function waitFrames(n, timeout = 180000) {
    const f0 = await ev(() => window.__getthere.getState().frame);
    await page.waitForFunction(([f, k]) => window.__getthere.getState().frame >= f + k, [f0, n], { timeout, polling: 300 });
  }
  /** GSAP-animated buttons may never pass Playwright's "stable" check on very slow software WebGL. */
  async function click(sel) {
    // Wait for the control to mount first: on software WebGL the first rendered frames after
    // `isReady` can stall the main thread for tens of seconds while shaders compile.
    await page.waitForSelector(sel, { state: 'attached', timeout: 180000 });
    try {
      await page.click(sel, { timeout: 45000 });
    } catch {
      // The main thread can stay stalled long enough for hit-testing to time out; dispatch the
      // click straight to the element (same React handler) instead of failing the capture.
      await page.evaluate((s) => document.querySelector(s)?.click(), sel);
    }
  }
  async function shot(file, frames = 3) {
    await waitFrames(frames);
    await page.waitForTimeout(1100);
    const dest = path.join(OUT, file);
    await page.screenshot({ path: dest, timeout: 180000 });
    console.log(`captured ${path.relative(ROOT, dest)} (frame ${await ev(() => window.__getthere.getState().frame)})`);
  }

  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__getthere && window.__getthere.isReady(), null, { timeout: 240000 });
  const quality = process.env.CAPTURE_QUALITY === 'low' ? 'low' : 'high';
  if (quality === 'low') {
    await ev(() => window.__getthere.setQuality('low'));
    await waitFrames(2);
    console.log('quality preset: low');
  }

  // ---- title / opening / dialog (UI extras) ----
  if (want('title')) await shot('04-title.png', 3);

  if (want('opening') || want('vista') || want('sanctuary') || want('closeup') || only.has('ruins') || want('hud') || want('dialog')) {
    await click('[data-testid="btn-start"]');
    await page.waitForSelector('[data-testid="opening-cinematic"]', { timeout: 60000 });
    await page.waitForTimeout(900);
    if (want('opening')) {
      await page.screenshot({ path: path.join(OUT, '05-opening-cinematic.png'), timeout: 180000 });
      console.log('captured 05-opening-cinematic.png');
    }
    await page.keyboard.press('Space');
    await page.waitForFunction(() => window.__getthere.getState().screen === 'playing', null, { timeout: 60000 });
    await waitFrames(1);

    // Fixed deterministic story state for the beauty shots: quest accepted and all braziers lit.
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
      return { x: s.player.pos[0], z: s.player.pos[2] };
    });
    const views = {
      vista: { file: '01-spawn-vista.png', x: spawn.x, z: spawn.z + 0.4, yaw: Math.PI },
      sanctuary: { file: '02-sanctuary-interior.png', x: 0.25, z: -25.2, yaw: Math.PI },
      // The Wanderer faces the close-up camera (yaw -0.592 rad) on the pilgrim path, lit by the low sun.
      closeup: { file: '03-character-closeup.png', x: spawn.x, z: spawn.z + 0.4, yaw: -0.592 },
      // Western cloister from the pilgrim path; explicit-only (`capture.mjs ruins`) so the default
      // run keeps its 7 acceptance shots. Uses a free camera so it needs no gameplay viewpoint.
      ruins: {
        file: '08-ruins-cloister.png',
        x: spawn.x,
        z: spawn.z + 0.4,
        yaw: Math.PI,
        cam: { pos: [-15.5, 3.8, 1.0], look: [-24.0, 5.2, -19.0], fov: 42 },
      },
    };
    for (const [name, v] of Object.entries(views)) {
      if (!want(name)) continue;
      if (name === 'ruins' && only.size === 0) continue;
      await ev(([x, z, yaw, n, hide, cam]) => {
        const d = window.__getthere;
        d.hideHud(hide);
        d.clearView();
        d.teleport(x, z, yaw);
        d.simulate(0.4);
        if (cam) d.setView(cam.pos, cam.look, cam.fov);
        else if (hide) d.viewpoint(n);
      }, [v.x, v.z, v.yaw, name, true, v.cam ?? null]);
      await shot(v.file, 3);
    }

    if (want('hud')) {
      await ev(([x, z]) => {
        const d = window.__getthere;
        d.clearView();
        d.hideHud(false);
        d.teleport(x, z, Math.PI);
        d.setOrbit(Math.PI, 0.17, 5.0);
        d.simulate(0.5);
      }, [spawn.x, spawn.z]);
      await shot('06-hud-gameplay.png', 3);
    }

    if (want('dialog')) {
      await ev(() => {
        const d = window.__getthere;
        d.hideHud(true);
        d.clearView();
        d.teleport(0.2, -31.2, Math.PI);
        d.setOrbit(Math.PI, 0.13, 4.4);
        d.simulate(0.3);
        d.pressInteract();
        d.simulate(0.05);
      });
      await waitFrames(1);
      await page.waitForSelector('[data-testid="shrine-dialog"]', { timeout: 60000 });
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(OUT, '07-shrine-dialog.png'), timeout: 180000 });
      console.log('captured 07-shrine-dialog.png');
    }
  }

  if (errors.length) {
    console.error('Page errors during capture:\n' + errors.slice(0, 10).join('\n'));
    exitCode = 1;
  }
} catch (err) {
  console.error('CAPTURE FAILED:', err);
  exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
  server.kill('SIGTERM');
}
process.exit(exitCode);
