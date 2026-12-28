#!/usr/bin/env node
// Captures the acceptance screenshots with a deterministic camera and game state.
//
//   node scripts/capture.mjs                 # all shots
//   node scripts/capture.mjs vista closeup   # only the named shots
//
// Requires a production build in dist/ (`npm run build`). Uses headless Chromium with SwiftShader
// so it also works on machines without a GPU (expect ~10–20 s per rendered frame there).
// Environment overrides: CHROME_PATH, PORT (default 4178), CAPTURE_OUT (default ./screenshots).
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const { chromium } = require('playwright-core');

const PORT = Number(process.env.PORT || 4178);
const OUT = path.resolve(ROOT, process.env.CAPTURE_OUT || 'screenshots');
const only = new Set(process.argv.slice(2).filter((a) => !a.startsWith('--')));
const want = (name) => only.size === 0 || only.has(name);

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    path.join(os.homedir(), '.cache/ms-playwright/chromium-1140/chrome-linux/chrome'),
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return c;
  try {
    const p = chromium.executablePath();
    if (p && fs.existsSync(p)) return p;
  } catch {
    /* ignore */
  }
  throw new Error('No Chromium binary found. Set CHROME_PATH to a Chrome/Chromium executable.');
}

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
  browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--disable-dev-shm-usage', '--no-sandbox', '--window-size=1440,900'],
  });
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
  async function shot(file, frames = 3) {
    await waitFrames(frames);
    await page.waitForTimeout(1100);
    const dest = path.join(OUT, file);
    await page.screenshot({ path: dest });
    console.log(`captured ${path.relative(ROOT, dest)} (frame ${await ev(() => window.__getthere.getState().frame)})`);
  }

  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__getthere && window.__getthere.isReady(), null, { timeout: 240000 });

  // ---- title / opening / dialog (UI extras) ----
  if (want('title')) await shot('04-title.png', 3);

  if (want('opening') || want('vista') || want('sanctuary') || want('closeup') || want('hud') || want('dialog')) {
    await page.click('[data-testid="btn-start"]');
    await page.waitForSelector('[data-testid="opening-cinematic"]', { timeout: 15000 });
    await page.waitForTimeout(900);
    if (want('opening')) {
      await page.screenshot({ path: path.join(OUT, '05-opening-cinematic.png') });
      console.log('captured 05-opening-cinematic.png');
    }
    await page.keyboard.press('Space');
    await page.waitForFunction(() => window.__getthere.getState().screen === 'playing', null, { timeout: 30000 });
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
    };
    for (const [name, v] of Object.entries(views)) {
      if (!want(name)) continue;
      await ev(([x, z, yaw, n, hide]) => {
        const d = window.__getthere;
        d.hideHud(hide);
        d.clearView();
        d.teleport(x, z, yaw);
        d.simulate(0.4);
        if (hide) d.viewpoint(n);
      }, [v.x, v.z, v.yaw, name, true]);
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
      await page.waitForSelector('[data-testid="shrine-dialog"]', { timeout: 10000 });
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(OUT, '07-shrine-dialog.png') });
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
