// Shared Chromium launcher for the smoke-test, capture and GPU-check scripts.
//
// Rendering mode is chosen automatically so the same scripts work on a gaming PC and on a
// headless no-GPU CI box:
//
//   default        try the hardware GPU first; if Chromium cannot give us a hardware WebGL
//                  context (or silently falls back to SwiftShader / llvmpipe) relaunch on SwiftShader
//   --gpu          require a hardware GPU; fail with a clear error instead of falling back
//   --swiftshader  always use SwiftShader CPU rendering (also: GETTHERE_SOFTWARE_RENDERING=1)
//
// Extra Chromium flags can be appended with GETTHERE_CHROME_ARGS="--use-angle=d3d11 ...".
// CHROME_PATH selects the Chrome/Chromium executable.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'package.json'));

export function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    path.join(os.homedir(), '.cache/ms-playwright/chromium-1140/chrome-linux/chrome'),
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return c;
  try {
    const { chromium } = require('playwright-core');
    const p = chromium.executablePath();
    if (p && fs.existsSync(p)) return p;
  } catch {
    /* playwright browser not downloaded */
  }
  throw new Error('No Chromium/Chrome binary found. Set CHROME_PATH to a Chrome/Chromium/Edge executable.');
}

/** 'auto' | 'hardware' | 'software' — see the header comment. */
export function gpuPreference(argv = process.argv) {
  if (argv.includes('--swiftshader') || process.env.GETTHERE_SOFTWARE_RENDERING === '1') return 'software';
  if (argv.includes('--gpu')) return 'hardware';
  return 'auto';
}

const BASE_ARGS = ['--ignore-gpu-blocklist', '--enable-webgl', '--disable-dev-shm-usage', '--no-sandbox'];
const SOFTWARE_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const EXTRA_ARGS = (process.env.GETTHERE_CHROME_ARGS || '').split(/\s+/).filter(Boolean);
const SOFTWARE_RE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/** Create a throwaway WebGL2 context in Chromium and report which renderer backs it. */
export async function probeWebGL(browser) {
  let page;
  try {
    page = await browser.newPage();
    return await page.evaluate(() => {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return { ok: false, renderer: 'WebGL unavailable', vendor: '', software: true };
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      const vendor = String(ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR));
      return { ok: true, renderer, vendor, software: /swiftshader|llvmpipe|softpipe|software|basic render/i.test(`${renderer} ${vendor}`) };
    });
  } catch (err) {
    return { ok: false, renderer: `probe failed: ${err.message}`, vendor: '', software: true };
  } finally {
    await page?.close().catch(() => {});
  }
}

/**
 * Launch Chromium and verify which WebGL renderer it really uses.
 * Returns { browser, gpu } where gpu = { ok, renderer, vendor, software, preference, fallbackFrom }.
 * Throws (code GPU_REQUIRED) when --gpu was requested and only a software renderer is available.
 */
export async function launchGameBrowser(chromium, { headless = true } = {}) {
  const pref = gpuPreference();
  const executablePath = findChrome();

  async function attempt(software) {
    const browser = await chromium.launch({
      executablePath,
      headless,
      args: [...BASE_ARGS, ...(software ? SOFTWARE_ARGS : []), ...EXTRA_ARGS],
    });
    const gpu = await probeWebGL(browser);
    return { browser, gpu };
  }

  let software = pref === 'software';
  let res = await attempt(software);
  let fallbackFrom = null;

  if (!software && !(res.gpu.ok && !res.gpu.software)) {
    if (pref === 'hardware') {
      await res.browser.close().catch(() => {});
      const err = new Error(
        `A hardware GPU was requested (--gpu) but Chromium is using a software renderer: ${res.gpu.renderer}. ` +
          'Install/update the GPU driver, make sure hardware acceleration is enabled, or drop --gpu to allow the SwiftShader fallback.',
      );
      err.code = 'GPU_REQUIRED';
      throw err;
    }
    fallbackFrom = res.gpu.renderer;
    await res.browser.close().catch(() => {});
    software = true;
    res = await attempt(true);
  }

  return {
    browser: res.browser,
    gpu: { ...res.gpu, software, preference: pref, fallbackFrom },
  };
}

/** Human-readable two-line summary for console output. */
export function describeGpu(gpu) {
  const lines = [`  WebGL: ${gpu.renderer}${gpu.vendor ? ` [${gpu.vendor}]` : ''}`];
  if (!gpu.software) {
    lines.push('  Renderer mode: HARDWARE GPU');
  } else if (gpu.preference === 'software') {
    lines.push('  Renderer mode: SOFTWARE (SwiftShader) — forced with --swiftshader');
  } else if (gpu.fallbackFrom) {
    lines.push(`  Renderer mode: SOFTWARE (SwiftShader) — no usable hardware GPU, automatic fallback (hardware probe: ${gpu.fallbackFrom})`);
  } else {
    lines.push('  Renderer mode: SOFTWARE (SwiftShader)');
  }
  return lines.join('\n');
}

export { SOFTWARE_RE };
