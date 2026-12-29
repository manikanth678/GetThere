#!/usr/bin/env node
// Fast GPU check (~5–10 s): confirms which WebGL renderer Chromium really uses for the smoke test
// and screenshot capture, using the exact same launcher as those scripts.
//
//   npm run gpu:check                # auto: hardware GPU if available, otherwise SwiftShader
//   npm run gpu:check -- --gpu       # strict: exit 1 unless a hardware GPU is used
//   npm run gpu:check -- --swiftshader
//
// Environment: CHROME_PATH (Chrome/Chromium/Edge executable), GETTHERE_CHROME_ARGS (extra flags).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { findChrome, launchGameBrowser, gpuPreference } from './browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const { chromium } = require('playwright-core');

const pref = gpuPreference();
console.log('GetThere GPU check');
console.log(`  Requested mode: ${pref}${pref === 'auto' ? ' (hardware preferred, software fallback)' : ''}`);
try {
  console.log(`  Chromium: ${findChrome()}`);
} catch (err) {
  console.error(`  ERROR: ${err.message}`);
  process.exit(1);
}

let browser;
let exitCode = 0;
try {
  const launched = await launchGameBrowser(chromium, { headless: true });
  browser = launched.browser;
  const gpu = launched.gpu;
  console.log(`  WebGL vendor:   ${gpu.vendor || '(unknown)'}`);
  console.log(`  WebGL renderer: ${gpu.renderer}`);
  if (!gpu.ok) {
    console.log('  Verdict: WebGL could NOT be created.');
    exitCode = 1;
  } else if (!gpu.software) {
    console.log('  Verdict: HARDWARE GPU — the smoke test and capture script will render on this GPU.');
  } else if (gpu.preference === 'hardware') {
    console.error('  Verdict: SOFTWARE renderer, but --gpu requires a hardware GPU. Check the driver / hardware acceleration.');
    exitCode = 1;
  } else if (gpu.preference === 'software') {
    console.log('  Verdict: SOFTWARE (SwiftShader) — forced with --swiftshader.');
  } else {
    console.log('  Verdict: SOFTWARE (SwiftShader) — no usable hardware GPU; the smoke test and capture script will fall back to software rendering.');
    console.log('  If this machine has a GPU: update the driver, enable hardware acceleration, and see docs/GPU_VERIFICATION.md.');
  }
} catch (err) {
  console.error(`  ERROR: ${err.message || err}`);
  exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
}
process.exit(exitCode);
