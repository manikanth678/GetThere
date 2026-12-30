#!/usr/bin/env node
// Captures the title screen at several window widths and verifies the "GetThere" wordmark is not
// clipped. Regression guard for the final "E" being cut off by the `.gold-text` background-clip box
// on narrow/medium viewports.
//
//   node scripts/capture-title-widths.mjs            # report + screenshots
//   node scripts/capture-title-widths.mjs --strict   # exit 1 if the logo is clipped anywhere
//
// Requires a production build in dist/. Environment overrides: CHROME_PATH, PORT (default 4177),
// CAPTURE_OUT (default ./screenshots/visual-pass/step1-title), GETTHERE_SOFTWARE_RENDERING=1.
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { launchGameBrowser, describeGpu } from './browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const { chromium } = require('playwright-core');

const PORT = Number(process.env.PORT || 4177);
const OUT = path.resolve(ROOT, process.env.CAPTURE_OUT || 'screenshots/visual-pass/step1-title');
const STRICT = process.argv.includes('--strict');

// Width sweep across wide desktop, laptop, tablet and phone viewports.
const VIEWPORTS = [
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1280x800', width: 1280, height: 800 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '820x1180', width: 820, height: 1180 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '390x844', width: 390, height: 844 },
];

if (!fs.existsSync(path.join(ROOT, 'dist/index.html'))) {
  console.log('dist/ missing — running production build first…');
  const b = spawnSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit' });
  if (b.status !== 0) process.exit(1);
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
});

let browser;
let exitCode = 0;
const failures = [];
try {
  const launched = await launchGameBrowser(chromium, { headless: true });
  browser = launched.browser;
  console.log(`Renderer:${launched.gpu.software ? ' SOFTWARE' : ' HARDWARE'}\n${describeGpu(launched.gpu)}`);
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });

  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__getthere && window.__getthere.isReady(), null, { timeout: 240000 });
  // On software WebGL the first frames after `isReady` can stall the main thread while shaders
  // compile, so allow plenty of time for the title screen to mount and paint.
  await page.waitForSelector('[data-testid="game-title"]', { state: 'attached', timeout: 180000 });
  await page.waitForSelector('[data-testid="game-title"]', { state: 'visible', timeout: 180000 });

  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(350);
    // Let the intro animations settle at their final state so screenshots are deterministic.
    await page.evaluate(() => {
      document.getAnimations().forEach((a) => {
        try {
          a.finish();
        } catch {
          /* infinite/indeterminate animations */
        }
      });
    });
    await page.waitForTimeout(250);
    const m = await page.evaluate(() => {
      const h1 = document.querySelector('[data-testid="game-title"]');
      const range = document.createRange();
      range.selectNodeContents(h1);
      const tr = range.getBoundingClientRect();
      const hr = h1.getBoundingClientRect();
      const cs = getComputedStyle(h1);
      const sub = h1.parentElement.querySelector('p');
      const sb = sub ? sub.getBoundingClientRect() : null;
      return {
        fontPx: Number.parseFloat(cs.fontSize),
        letterSpacingPx: Number.parseFloat(cs.letterSpacing) || 0,
        textLeft: tr.left,
        textRight: tr.right,
        textWidth: tr.width,
        boxLeft: hr.left,
        boxRight: hr.right,
        boxWidth: hr.width,
        lineHeight: hr.height,
        subtitleTop: sb ? sb.top : null,
        h1Bottom: hr.bottom,
        docScrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      };
    });
    const clippedByBox = m.textRight > m.boxRight + 0.5;
    const offViewport = m.textRight > m.innerWidth + 0.5 || m.textLeft < -0.5;
    const horizontalScroll = m.docScrollWidth > m.innerWidth + 1;
    const ok = !clippedByBox && !offViewport && !horizontalScroll;
    const overflowPx = Math.max(0, m.textRight - m.boxRight, m.textRight - m.innerWidth);
    if (!ok) failures.push(`${vp.name}: overflow ${overflowPx.toFixed(1)}px (clippedByBox=${clippedByBox}, offViewport=${offViewport}, hScroll=${horizontalScroll})`);
    const dest = path.join(OUT, `title-${vp.name}.png`);
    // Software WebGL can stall a frame for a long time right after the first viewport resize.
    await page.screenshot({ path: dest, timeout: 180000 });
    console.log(
      `${ok ? 'ok  ' : 'FAIL'} ${vp.name.padEnd(9)} font ${m.fontPx.toFixed(1)}px  text ${m.textWidth.toFixed(1)}px  box ${m.boxWidth.toFixed(1)}px  ` +
        `textRight ${m.textRight.toFixed(1)}  boxRight ${m.boxRight.toFixed(1)}  overflow ${overflowPx.toFixed(1)}px  -> ${path.relative(ROOT, dest)}`,
    );
  }

  if (errors.length) {
    console.error('Page errors during capture:\n' + errors.slice(0, 10).join('\n'));
    exitCode = 1;
  }
  if (failures.length) {
    console.error(`Title logo clipped at ${failures.length} viewport(s):\n  ` + failures.join('\n  '));
    if (STRICT) exitCode = 1;
  } else {
    console.log('Title logo fits cleanly at all tested widths.');
  }
} catch (err) {
  console.error('TITLE WIDTH CAPTURE FAILED:', err);
  exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
  server.kill('SIGTERM');
}
process.exit(exitCode);
