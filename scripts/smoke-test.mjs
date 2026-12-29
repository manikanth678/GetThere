#!/usr/bin/env node
// End-to-end smoke test for GetThere.
//
//   node scripts/smoke-test.mjs            # gameplay, quest, persistence, controls, UI, save transfer, v1→v2 migration
//   node scripts/smoke-test.mjs --fps 15   # additionally benchmark rAF frame rate on High and Low
//
// It serves the production build (`dist/`) with `vite preview`, drives a headless Chromium through
// the in-game debug bridge (window.__getthere — the same runtime + store actions the UI calls) and
// checks the acceptance criteria. Exit code 0 = every check passed.
//
// Rendering: the hardware GPU is used automatically when Chromium can provide one; otherwise the
// script relaunches on SwiftShader (software WebGL). `--gpu` requires a real GPU (fails instead of
// falling back) and `--swiftshader` forces software rendering. See docs/GPU_VERIFICATION.md.
// Environment overrides: CHROME_PATH (Chromium/Chrome binary), PORT (preview port, default 4179),
// GETTHERE_CHROME_ARGS (extra Chromium flags), GETTHERE_SOFTWARE_RENDERING=1 (same as --swiftshader).
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launchGameBrowser, describeGpu } from './browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const { chromium } = require('playwright-core');

const PORT = Number(process.env.PORT || 4179);
const URL = `http://localhost:${PORT}/`;
const FPS_INDEX = process.argv.indexOf('--fps');
const FPS_SECONDS = FPS_INDEX >= 0 ? Number(process.argv[FPS_INDEX + 1] || 12) : 0;

let passed = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`  ok   ${name}${detail ? ' — ' + detail : ''}`);
  } else {
    failures.push(name + (detail ? ' — ' + detail : ''));
    console.log(`  FAIL ${name}${detail ? ' — ' + detail : ''}`);
  }
}

if (!fs.existsSync(path.join(ROOT, 'dist/index.html'))) {
  console.log('dist/ missing — running production build first…');
  const b = spawnSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit' });
  if (b.status !== 0) process.exit(1);
}

// Spawn vite directly (not via npx) so killing the child reliably frees the port.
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
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'getthere-smoke-'));

try {
  const launched = await launchGameBrowser(chromium, { headless: true });
  browser = launched.browser;
  const gpu = launched.gpu;
  console.log(`Renderer:${gpu.software ? ' SOFTWARE' : ' HARDWARE'}\n${describeGpu(gpu)}`);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const state = () => ev(() => window.__getthere.getState());
  const waitReady = () => page.waitForFunction(() => window.__getthere && window.__getthere.isReady(), null, { timeout: 240000 });
  const waitScreen = (name) => page.waitForFunction((n) => window.__getthere && window.__getthere.getState().screen === n, name, { timeout: 60000 });
  async function waitFrames(n) {
    const f0 = await ev(() => window.__getthere.getState().frame);
    await page.waitForFunction(([f, k]) => window.__getthere.getState().frame >= f + k, [f0, n], { timeout: 180000, polling: 300 });
  }
  /**
   * Click a UI control. Buttons animated with GSAP can never satisfy Playwright's actionability
   * "stable" check when SwiftShader frames take seconds, so fall back to a forced click.
   */
  async function uiClick(sel, opts = {}) {
    try {
      await page.click(sel, { timeout: 8000, ...opts });
    } catch (err) {
      if (opts.trial) throw err;
      await page.click(sel, { force: true, timeout: 10000, ...opts });
    }
  }
  /** Teleport, let physics settle, return the prompt the player would see. */
  async function goTo(x, z, yaw = Math.PI, settle = 0.3) {
    await ev(([px, pz, py, s]) => {
      const d = window.__getthere;
      d.stop();
      d.teleport(px, pz, py);
      d.simulate(s);
    }, [x, z, yaw, settle]);
    return ev(() => window.__getthere.getState().prompt);
  }

  // ------------------------------------------------------------------ boot & title
  console.log('\n[1] Boot & title screen');
  const t0 = Date.now();
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await waitReady();
  console.log(`  world ready in ${((Date.now() - t0) / 1000).toFixed(1)} s (${gpu.software ? 'software WebGL' : 'hardware GPU'})`);
  let s = await state();
  check('boots to title screen', s.screen === 'title', `screen=${s.screen}`);
  check('title screen rendered', await page.isVisible('[data-testid="title-screen"]'));
  check('fresh profile offers Begin New Journey', await page.isVisible('[data-testid="btn-start"]'));

  // ------------------------------------------------------------------ optional FPS benchmark
  if (FPS_SECONDS > 0) {
    console.log(`\n[FPS] Measuring rAF frame rate (${FPS_SECONDS}s per quality preset, title view${gpu.software ? '' : '; rAF is vsync-capped at the display refresh rate'})`);
    for (const q of ['high', 'low']) {
      await ev((qq) => window.__getthere.setQuality(qq), q);
      await waitFrames(2);
      const res = await ev(async (secs) => {
        const st = window.__getthere.getState();
        const f0 = st.frame;
        const t = performance.now();
        await new Promise((r) => setTimeout(r, secs * 1000));
        const st2 = window.__getthere.getState();
        const dt = (performance.now() - t) / 1000;
        return { frames: st2.frame - f0, seconds: dt, fps: (st2.frame - f0) / dt, render: st2.render };
      }, FPS_SECONDS);
      console.log(`  ${q.toUpperCase().padEnd(4)} ${res.fps.toFixed(2)} fps over ${res.frames} frames in ${res.seconds.toFixed(1)} s — geometries ${res.render.geometries}, textures ${res.render.textures}, shader programs ${res.render.programs}`);
    }
    await ev(() => window.__getthere.setQuality('high'));
  }

  // ------------------------------------------------------------------ new journey + opening
  console.log('\n[2] New journey & opening cinematic');
  await uiClick('[data-testid="btn-start"]');
  await page.waitForSelector('[data-testid="opening-cinematic"]', { timeout: 15000 });
  check('opening cinematic appears after Begin New Journey', true);
  check('opening shows first title card', (await page.textContent('[data-testid="opening-title"]'))?.length > 2);
  await page.keyboard.press('Space');
  await waitScreen('playing');
  await waitFrames(1);
  s = await state();
  check('Space skips opening into gameplay', s.screen === 'playing');
  check('HUD visible in gameplay', await page.isVisible('[data-testid="hud"]'));
  check('intro flag recorded', s.flags.introSeen === true);
  check('new journey starts at level 1 with 0 XP', s.character.level === 1 && s.character.xp === 0, `level=${s.character.level} xp=${s.character.xp}`);
  check('available quest tracked', s.quest?.status === 'available');
  check('autosave wrote a save after opening', (await ev(() => window.__getthere.getPersisted()))?.character?.level === 1);

  // ------------------------------------------------------------------ controls & physics
  console.log('\n[3] Movement, sprint, jump (deterministic 60 Hz stepping)');
  await ev(() => {
    const d = window.__getthere;
    d.stop();
    d.teleport(-2.06, 27.4, Math.PI);
    d.setOrbit(Math.PI, 0.18);
    d.simulate(0.4);
  });
  let a = (await state()).player;
  await ev(() => {
    const d = window.__getthere;
    d.setInput({ fwd: true });
    d.simulate(1.5);
    d.setInput({ fwd: false });
  });
  let b = (await state()).player;
  const walkDist = Math.hypot(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]);
  check('W walks the character forward', walkDist > 3.0, `${walkDist.toFixed(2)} m in 1.5 s`);
  check('walking toward the chapel reduces z', b.pos[2] < a.pos[2] - 2.5);
  check('feet stay on the terrain (grounded)', b.grounded === true);
  await ev(() => window.__getthere.simulate(0.3));
  a = (await state()).player;
  await ev(() => {
    const d = window.__getthere;
    d.setInput({ fwd: true, sprint: true });
    d.simulate(1.5);
    d.setInput({ fwd: false, sprint: false });
  });
  b = (await state()).player;
  const runDist = Math.hypot(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]);
  check('Shift sprint is faster than walking', runDist > walkDist * 1.25, `${runDist.toFixed(2)} m vs ${walkDist.toFixed(2)} m`);
  check('sprinting drains stamina', b.stamina < 99, `stamina=${b.stamina.toFixed(1)}`);
  await ev(() => window.__getthere.simulate(0.35));
  a = (await state()).player;
  await ev(() => {
    const d = window.__getthere;
    d.pressJump();
    d.simulate(0.2);
  });
  b = (await state()).player;
  check('Space jumps (leaves the ground)', b.grounded === false && b.pos[1] > a.pos[1] + 0.15, `Δy=${(b.pos[1] - a.pos[1]).toFixed(2)} m`);
  await ev(() => window.__getthere.simulate(1.3));
  b = (await state()).player;
  check('lands back on the terrain', b.grounded === true && Math.abs(b.pos[1] - a.pos[1]) < 0.35, `Δy=${(b.pos[1] - a.pos[1]).toFixed(2)} m`);
  check('footstep counter advances while moving', b.stepCount > 0, `steps=${b.stepCount}`);

  // walk through the chapel doorway using physics (no teleport inside)
  await ev(() => {
    const d = window.__getthere;
    d.stop();
    d.teleport(0, -3.6, Math.PI);
    d.setOrbit(Math.PI, 0.2);
    d.simulate(0.3);
    d.setInput({ fwd: true });
    d.simulate(3.0);
    d.setInput({ fwd: false });
    d.simulate(0.2);
  });
  b = (await state()).player;
  check('character walks through the chapel doorway without clipping', b.pos[2] < -10.5 && b.inChapel === true && b.grounded === true, `pos=(${b.pos[0].toFixed(2)}, ${b.pos[1].toFixed(2)}, ${b.pos[2].toFixed(2)}) inChapel=${b.inChapel}`);
  check('entering the chapel is recorded in flags', (await state()).flags.visitedChapel === true);

  // ------------------------------------------------------------------ quest flow through real UI
  console.log('\n[4] Quest "The First Ember" — accept, kindle, confirm, no double reward');
  let prompt = await goTo(0.2, -31.2, Math.PI);
  check('shrine prompt appears near the Shrine of First Light', prompt?.kind === 'shrine', JSON.stringify(prompt));
  await ev(() => {
    const d = window.__getthere;
    d.pressInteract();
    d.simulate(0.05);
  });
  await page.waitForSelector('[data-testid="shrine-dialog"]', { timeout: 10000 });
  check('E opens the shrine dialog', true);
  await uiClick('[data-testid="btn-accept-quest"]');
  await page.waitForSelector('[data-testid="btn-accept-quest"]', { state: 'detached', timeout: 10000 });
  s = await state();
  check('quest accepted', s.quest.status === 'active');
  await ev(() => {
    const d = window.__getthere;
    d.closeDialog();
    d.simulate(0.15);
  });
  check('"enter the chapel" objective satisfied while standing in the chapel', (await state()).quest.objectives.enter === true);

  // negative check: confirming before the braziers are lit must not grant XP
  prompt = await goTo(0.2, -31.2, Math.PI);
  check('confirm prompt shows before braziers are lit', prompt?.kind === 'shrine');
  await ev(() => {
    const d = window.__getthere;
    d.pressInteract();
    d.simulate(0.05);
  });
  await page.waitForSelector('[data-testid="shrine-dialog"]', { timeout: 10000 });
  await uiClick('[data-testid="btn-confirm-quest"]');
  await page.waitForSelector('[data-testid="rejected-panel"]', { timeout: 10000 });
  const prematureReason = (await page.textContent('[data-testid="rejected-reason"]'))?.trim();
  const pre = await state();
  check('shrine refuses premature confirmation', !!prematureReason && pre.quest.status === 'active', prematureReason);
  check('no XP granted before completion', pre.character.xp === 0 && pre.character.level === 1);
  await uiClick('[data-testid="btn-close-rejected"]');
  await page.waitForSelector('[data-testid="rejected-panel"]', { state: 'detached', timeout: 10000 });
  await ev(() => window.__getthere.simulate(0.1));

  for (const [id, x, z, label] of [
    ['west', -2.3, -11.6, 'Western Nave Brazier'],
    ['east', 2.3, -11.6, 'Eastern Nave Brazier'],
    ['court', -4.8, -1.0, 'Courtyard Brazier'],
  ]) {
    prompt = await goTo(x, z, Math.PI, 0.35);
    check(`brazier "${id}" prompt offers to kindle (${label})`, prompt?.kind === 'brazier' && prompt?.id === id, JSON.stringify(prompt));
    await ev(() => {
      const d = window.__getthere;
      d.pressInteract();
      d.simulate(0.1);
    });
    s = await state();
    check(`brazier "${id}" objective complete`, s.quest.objectives[`brazier-${id}`] === true);
  }
  check('no XP yet after kindling all three braziers', (await state()).character.xp === 0, 'reward is only granted at shrine confirmation');

  prompt = await goTo(0.2, -31.2, Math.PI);
  check('shrine now asks to confirm the deed', prompt?.kind === 'shrine' && /confirm/i.test(prompt.label), prompt?.label);
  await ev(() => {
    const d = window.__getthere;
    d.pressInteract();
    d.simulate(0.05);
  });
  await page.waitForSelector('[data-testid="btn-confirm-quest"]', { timeout: 10000 });
  check('confirm button enabled once objectives are done', !(await page.isDisabled('[data-testid="btn-confirm-quest"]')));
  await uiClick('[data-testid="btn-confirm-quest"]');
  await page.waitForSelector('[data-testid="reward-panel"]', { timeout: 10000 });
  s = await state();
  check('quest completed and reward granted', s.quest.status === 'completed' && s.quest.rewardGranted === true);
  check('+500 XP applied once (overflow XP 150 → level 3)', s.character.level === 3 && s.character.xp === 150, `level=${s.character.level} xp=${s.character.xp}`);
  check('attribute reward applied (Strength 12 → 13)', s.character.attributes.strength === 13, `str=${s.character.attributes.strength}`);
  check('reward ring & amulet granted', s.inventory['ember-sigil']?.owned === true && s.inventory['ember-of-aetherion']?.owned === true);
  check('title "Warden of the First Light" granted', s.inventory['title-warden']?.owned === true);
  const unlocked = Object.entries(s.achievements).filter(([, v]) => !!v).map(([k]) => k).sort();
  check('achievements unlocked (Awakened, Threshold, Flames, The First Ember, Ascendant)', ['awakened', 'chapel', 'flames', 'first-ember', 'ascendant'].every((k) => unlocked.includes(k)), unlocked.join(', '));
  await uiClick('[data-testid="btn-close-reward"]');
  await page.waitForSelector('[data-testid="reward-panel"]', { state: 'detached', timeout: 10000 });
  await ev(() => window.__getthere.simulate(0.1));

  // repeat confirmation must be refused and must not award anything again
  await ev(() => {
    const d = window.__getthere;
    d.pressInteract();
    d.simulate(0.05);
  });
  await page.waitForSelector('[data-testid="btn-repeat-confirm"]', { timeout: 10000 });
  await uiClick('[data-testid="btn-repeat-confirm"]');
  await page.waitForSelector('[data-testid="rejected-panel"]', { timeout: 10000 });
  const reason = (await page.textContent('[data-testid="rejected-reason"]'))?.trim();
  s = await state();
  check('repeat confirmation is rejected with a reason', !!reason && reason.length > 10, reason);
  check('rejected confirmation grants no extra XP', s.character.level === 3 && s.character.xp === 150, `level=${s.character.level} xp=${s.character.xp}`);
  const direct = await ev(() => window.__getthere.confirm());
  check('store-level guard also blocks a second reward', direct?.ok === false, JSON.stringify(direct));
  await uiClick('[data-testid="btn-close-rejected"]');
  await page.waitForSelector('[data-testid="rejected-panel"]', { state: 'detached', timeout: 10000 });

  // ------------------------------------------------------------------ pause menu & settings
  console.log('\n[5] Pause menu, tabs, quality presets');
  await ev(() => window.__getthere.openPause());
  check('Escape-equivalent opens the pause menu', (await state()).paused === true);
  const tabExpect = { character: 'Wanderer', journal: 'The First Ember', inventory: 'Inventory', skills: 'Calling', map: 'Map', achievements: 'Achievements', settings: 'Settings', save: 'Save & Exit' };
  for (const [tab, heading] of Object.entries(tabExpect)) {
    await uiClick(`[data-testid="pause-tab-${tab}"]`);
    await page.waitForTimeout(120);
    const txt = await page.textContent('[data-testid="pause-menu"]');
    check(`pause tab "${tab}" renders`, txt.includes(heading));
  }
  await uiClick('[data-testid="pause-tab-settings"]');
  await page.waitForSelector('[data-testid="quality-low"]', { timeout: 10000 });
  await uiClick('[data-testid="quality-low"]');
  await page.waitForTimeout(200);
  check('Low quality preset applies', (await state()).settings.quality === 'low');
  await uiClick('[data-testid="quality-high"]');
  await page.waitForTimeout(200);
  check('High quality preset applies', (await state()).settings.quality === 'high');
  await ev(() => window.__getthere.closePause());
  check('pause closes back to gameplay', (await state()).paused === false);

  // ------------------------------------------------------------------ save transfer (export / import)
  console.log('\n[6] Save export / import');
  await ev(() => window.__getthere.openPause('save'));
  await page.waitForSelector('[data-testid="btn-export"]', { timeout: 10000 });
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), uiClick('[data-testid="btn-export"]')]);
  const exportPath = path.join(tmpDir, 'getthere-export.json');
  await download.saveAs(exportPath);
  const exported = JSON.parse(fs.readFileSync(exportPath, 'utf8'));
  check('export produces a JSON save with completed quest', exported?.data?.quests?.['first-ember']?.status === 'completed' || exported?.quests?.['first-ember']?.status === 'completed', `suggested name: ${download.suggestedFilename()}`);
  const badPath = path.join(tmpDir, 'bad.json');
  fs.writeFileSync(badPath, '{"totally":"wrong"}');
  await page.setInputFiles('[data-testid="import-file"]', badPath);
  await page.waitForSelector('[data-testid="save-msg"]', { timeout: 10000 });
  const badMsg = await page.textContent('[data-testid="save-msg"]');
  check('corrupted import is rejected safely', /reject/i.test(badMsg), badMsg.trim());
  await page.setInputFiles('[data-testid="import-file"]', exportPath);
  await page.waitForFunction(() => /imported/i.test(document.querySelector('[data-testid="save-msg"]')?.textContent || ''), null, { timeout: 10000 });
  check('valid export re-imports cleanly', true);
  await ev(() => window.__getthere.closePause());
  await ev(() => window.__getthere.save('manual'));
  await page.waitForTimeout(400);

  // ------------------------------------------------------------------ reload & persistence
  console.log('\n[7] Reload & persistence');
  const before = await state();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitReady();
  s = await state();
  check('after reload the title offers Continue', await page.isVisible('[data-testid="btn-continue"]'));
  check('reloaded state is hydrated from storage', s.quest.status === 'completed' && s.character.level === 3 && s.character.xp === 150, `quest=${s.quest.status} level=${s.character.level} xp=${s.character.xp}`);
  await uiClick('[data-testid="btn-continue"]');
  await waitScreen('playing');
  await waitFrames(1);
  s = await state();
  check('Continue resumes gameplay', s.screen === 'playing');
  check('progress survives reload (quest, reward, level, XP)', s.quest.status === 'completed' && s.quest.rewardGranted === true && s.character.level === 3 && s.character.xp === 150);
  check('inventory & achievements survive reload', s.inventory['ember-sigil']?.owned === true && s.inventory['title-warden']?.owned === true && !!s.achievements['first-ember']);
  check('strength reward survives reload', s.character.attributes.strength === 13);
  check('player respawns at the pilgrim path spawn', Math.hypot(s.player.pos[0] - before.player.pos[0], s.player.pos[2] - before.player.pos[2]) < 400 && s.player.grounded === true, `pos=(${s.player.pos.map((n) => n.toFixed(1)).join(', ')})`);
  // repeat confirm after reload is still refused
  prompt = await goTo(0.2, -31.2, Math.PI);
  await ev(() => {
    const d = window.__getthere;
    d.pressInteract();
    d.simulate(0.05);
  });
  await page.waitForSelector('[data-testid="btn-repeat-confirm"]', { timeout: 10000 });
  await uiClick('[data-testid="btn-repeat-confirm"]');
  await page.waitForSelector('[data-testid="rejected-panel"]', { timeout: 10000 });
  s = await state();
  check('after reload, repeat confirmation still grants no XP', s.character.level === 3 && s.character.xp === 150);
  await uiClick('[data-testid="btn-close-rejected"]');

  // ------------------------------------------------------------------ save schema v2 migration harness
  console.log('\n[8] Save schema v2 — v1 migration harness');
  // Hand-written Phase 1-shaped fixtures: no xpTotal / createdAt / appearance / journal / quest kind / inventory count+seen.
  const v1Fresh = {
    version: 1,
    character: { name: 'Aeron', classId: 'scholar', level: 2, xp: 40, attributes: { strength: 9, intelligence: 15, dexterity: 11, endurance: 10, wisdom: 12 }, health: 115, maxHealth: 115 },
    quests: { 'first-ember': { status: 'available', objectives: { enter: true }, optional: {}, rewardGranted: false } },
    inventory: { 'great-helm': { owned: true, equipped: true, obtainedAt: 0 }, 'ember-sigil': { owned: false, equipped: false } },
    achievements: { awakened: 1700000001000 },
    flags: { introSeen: true, visitedChapel: false, regionBannerSeen: true, questDialogSeen: false },
    settings: { quality: 'high', master: 0.8, ambience: 0.7, sfx: 0.8, muted: false, sensitivity: 1, invertY: false, showHud: true },
    stats: { playSeconds: 120, distanceWalked: 55, braziersLit: 0, restsTaken: 0, savesMade: 2, gameStartedAt: 1700000000000 },
  };
  const freshRes = await ev((fx) => window.__getthere.validateSave(fx), v1Fresh);
  const fd = freshRes.ok ? freshRes.data : null;
  check('v1 fresh save migrates to v2', !!fd && fd.version === 2, freshRes.ok ? freshRes.warnings.join(' ') : freshRes.error);
  check('character preserved; xpTotal, createdAt and appearance defaults filled', !!fd && fd.character.name === 'Aeron' && fd.character.classId === 'scholar' && fd.character.level === 2 && fd.character.xp === 40 && fd.character.xpTotal === 190 && fd.character.createdAt === 1700000000000 && fd.character.appearance.presentation === 'masculine' && fd.character.appearance.hair === 'short' && fd.character.appearance.helm === true, fd ? `xpTotal=${fd.character.xpTotal} createdAt=${fd.character.createdAt}` : '');
  check('quest, inventory and journal fields enriched', !!fd && fd.quests['first-ember'].kind === 'main' && fd.quests['first-ember'].category === 'strength' && fd.quests['first-ember'].status === 'available' && fd.inventory['great-helm'].count === 1 && fd.inventory['great-helm'].seen === true && fd.inventory['ember-sigil'].count === 0 && fd.journal.trackedQuestId === 'first-ember', fd ? JSON.stringify({ q: fd.quests['first-ember'], helm: fd.inventory['great-helm'], journal: fd.journal }) : '');

  const wrapRes = await ev((fx) => window.__getthere.validateSave({ app: 'getthere', version: 1, savedAt: 1700000002000, data: fx }), v1Fresh);
  check('v1 export wrapper ({ app, version, data }) migrates identically', wrapRes.ok && wrapRes.data.character.name === 'Aeron' && wrapRes.data.character.xpTotal === 190 && wrapRes.data.version === 2);

  const v1Done = JSON.parse(JSON.stringify(v1Fresh));
  v1Done.character.level = 3;
  v1Done.character.xp = 150;
  v1Done.character.attributes.strength = 13;
  v1Done.quests['first-ember'] = { status: 'completed', objectives: { enter: true }, optional: {}, acceptedAt: 1700000001000, completedAt: 1700000005000, rewardGranted: true };
  v1Done.inventory['ember-sigil'] = { owned: true, equipped: true, obtainedAt: 1700000005000 };
  v1Done.inventory['ember-of-aetherion'] = { owned: true, equipped: false, obtainedAt: 1700000005000 };
  v1Done.inventory['title-warden'] = { owned: true, equipped: true, obtainedAt: 1700000005000 };
  v1Done.achievements['first-ember'] = 1700000005000;
  const doneRes = await ev((fx) => window.__getthere.validateSave(fx), v1Done);
  const dd = doneRes.ok ? doneRes.data : null;
  check('completed v1 quest stays completed/rewarded; lifetime XP = 500', !!dd && dd.quests['first-ember'].status === 'completed' && dd.quests['first-ember'].rewardGranted === true && dd.character.level === 3 && dd.character.xp === 150 && dd.character.xpTotal === 500 && dd.inventory['ember-sigil'].owned === true && dd.inventory['ember-sigil'].count === 1, dd ? `xpTotal=${dd.character.xpTotal}` : doneRes.error);

  const badShape = await ev(() => window.__getthere.validateSave({ totally: 'wrong' }));
  check('unversioned / malformed payload is rejected', badShape.ok === false && /version/i.test(badShape.error || ''), badShape.ok ? 'accepted' : badShape.error);
  const futureRes = await ev((fx) => window.__getthere.validateSave({ ...fx, version: 99 }), v1Fresh);
  check('save from a newer build is rejected before migration', futureRes.ok === false && /newer/i.test(futureRes.error || ''), futureRes.ok ? 'accepted' : futureRes.error);

  // v2 input, so this exercises the v2 sanitise path directly (no migration overwrite of `journal`).
  const nasty = {
    version: 2,
    character: { name: '   ', classId: 'necromancer', level: 1, xp: 0, attributes: { strength: 99999, intelligence: -5, dexterity: 'x' }, health: 99999, maxHealth: 1, appearance: { presentation: 'robot', skinTone: 99, hair: 'not a hairstyle!', hairColor: -2, cloak: 9, patina: 'x', helm: 'yes' } },
    quests: { 'first-ember': { status: 'weird', objectives: { enter: 'yes', bogus: true }, optional: {}, rewardGranted: 'no' }, 'unknown-quest': { status: 'active', rewardGranted: true } },
    journal: { trackedQuestId: 'ghost-quest', dayKey: 'yesterday', weekKey: '2026-9', customCooldowns: { legendary: -5, epic: 1234.7, mythic: 50 } },
    inventory: { 'great-helm': { owned: true, equipped: true, count: 500, seen: 'nope' }, 'ember-sigil': { owned: false, equipped: true, count: 7 }, 'forged-item': { owned: true, equipped: true } },
    achievements: { awakened: 5, bogus: 5 },
  };
  const nastyRes = await ev((fx) => window.__getthere.validateSave(fx), nasty);
  const nd = nastyRes.ok ? nastyRes.data : null;
  check('character fields clamped / defaulted', !!nd && nd.character.classId === 'warrior' && nd.character.name === 'Wanderer' && nd.character.attributes.strength === 999 && nd.character.attributes.intelligence === 1 && nd.character.attributes.dexterity === 10 && nd.character.maxHealth === 100 && nd.character.health === 100 && nd.character.appearance.presentation === 'masculine' && nd.character.appearance.skinTone === 4 && nd.character.appearance.hair === 'short' && nd.character.appearance.hairColor === 0 && nd.character.appearance.cloak === 3 && nd.character.appearance.patina === 0 && nd.character.appearance.helm === true, nd ? JSON.stringify({ attributes: nd.character.attributes, appearance: nd.character.appearance }) : nastyRes.error);
  check('invalid quest, journal, inventory and achievement entries sanitised', !!nd && nd.quests['first-ember'].status === 'available' && nd.quests['first-ember'].objectives.enter === false && !('bogus' in nd.quests['first-ember'].objectives) && !('unknown-quest' in nd.quests) && nd.journal.trackedQuestId === null && nd.journal.dayKey === '' && nd.journal.weekKey === '' && nd.journal.customCooldowns.legendary === undefined && nd.journal.customCooldowns.epic === 1235 && nd.journal.customCooldowns.mythic === undefined && nd.inventory['great-helm'].count === 99 && nd.inventory['ember-sigil'].equipped === false && nd.inventory['ember-sigil'].count === 0 && !('forged-item' in nd.inventory) && Object.keys(nd.achievements).join(',') === 'awakened', nd ? JSON.stringify({ quest: nd.quests['first-ember'], journal: nd.journal, sigil: nd.inventory['ember-sigil'], achievements: nd.achievements }) : '');

  const forcedRes = await ev(() => window.__getthere.validateSave({ version: 1, character: { name: 'Test', classId: 'warrior', level: 1, xp: 0, attributes: {}, health: 100, maxHealth: 100 }, quests: { 'first-ember': { status: 'completed', objectives: {}, optional: {}, rewardGranted: false } }, inventory: {}, achievements: {}, flags: {}, settings: {}, stats: {} }));
  check('completed quest without reward flag is repaired to paid', forcedRes.ok && forcedRes.data.quests['first-ember'].status === 'completed' && forcedRes.data.quests['first-ember'].rewardGranted === true);

  // ---- end-to-end: a real Phase 1 (v1) save in IndexedDB boots, migrates, backs up, continues, saves as v2
  async function idbOp(mode, record) {
    return ev(([m, rec]) => new Promise((resolve, reject) => {
      const open = indexedDB.open('getthere');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('saves', 'readwrite');
        const store = tx.objectStore('saves');
        let out = null;
        if (m === 'put') store.put(rec);
        else if (m === 'delete') store.delete(rec);
        else if (m === 'get') {
          const req = store.get(rec);
          req.onsuccess = () => { out = req.result ?? null; };
        }
        tx.oncomplete = () => { db.close(); resolve(out); };
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      };
    }), [mode, record]);
  }
  const v1Downgraded = await ev(() => {
    const cur = window.__getthere.getPersisted();
    const c = cur.character;
    const quests = {};
    for (const [id, q] of Object.entries(cur.quests)) {
      quests[id] = { status: q.status, objectives: q.objectives, optional: q.optional, acceptedAt: q.acceptedAt, completedAt: q.completedAt, rewardGranted: q.rewardGranted };
    }
    const inventory = {};
    for (const [id, e] of Object.entries(cur.inventory)) {
      inventory[id] = { owned: e.owned, equipped: e.equipped, ...(e.obtainedAt !== undefined ? { obtainedAt: e.obtainedAt } : {}) };
    }
    return {
      version: 1,
      character: { name: c.name, classId: c.classId, level: c.level, xp: c.xp, attributes: c.attributes, health: c.health, maxHealth: c.maxHealth },
      quests, inventory, achievements: cur.achievements, flags: cur.flags, settings: cur.settings, stats: cur.stats,
    };
  });
  await idbOp('delete', 'primary-v1-backup');
  await idbOp('put', { id: 'primary', version: 1, savedAt: Date.now(), data: v1Downgraded });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitReady();
  s = await state();
  check('v1 primary save boots into a migrated v2 state', s.character.xpTotal === 500 && s.character.level === 3 && s.character.xp === 150 && s.character.createdAt > 0 && s.character.appearance?.presentation === 'masculine' && s.character.appearance?.helm === true && s.quests['first-ember'].kind === 'main' && s.journal?.trackedQuestId === 'first-ember', `xpTotal=${s.character.xpTotal} level=${s.character.level} xp=${s.character.xp}`);
  check('v1 quest progress, inventory and attributes survived migration', s.quest.status === 'completed' && s.quest.rewardGranted === true && s.character.attributes.strength === 13 && s.inventory['ember-sigil']?.owned === true && s.inventory['ember-sigil']?.count === 1 && s.inventory['ember-of-aetherion']?.count === 1 && s.inventory['title-warden']?.owned === true && !!s.achievements['first-ember']);
  const backup = await idbOp('get', 'primary-v1-backup');
  check('untouched v1 backup written before migration', backup?.id === 'primary-v1-backup' && backup?.version === 1 && backup?.data?.version === 1 && backup?.data?.character?.appearance === undefined && backup?.data?.quests?.['first-ember']?.status === 'completed' && backup?.data?.character?.level === 3, `version=${backup?.version}`);
  const primaryAtTitle = await idbOp('get', 'primary');
  check('boot migration leaves the stored primary record untouched until the next save', primaryAtTitle?.version === 1, `version=${primaryAtTitle?.version}`);
  check('after v1 migration the title offers Continue', await page.isVisible('[data-testid="btn-continue"]'));
  await uiClick('[data-testid="btn-continue"]');
  await waitScreen('playing');
  await waitFrames(1);
  await ev(() => window.__getthere.save('manual'));
  const primaryMigrated = await idbOp('get', 'primary');
  check('next save writes the migrated state as v2', primaryMigrated?.version === 2 && primaryMigrated?.data?.version === 2 && primaryMigrated?.data?.character?.xpTotal === 500 && !!primaryMigrated?.data?.journal && primaryMigrated?.data?.character?.appearance?.presentation === 'masculine' && primaryMigrated?.data?.quests?.['first-ember']?.status === 'completed' && primaryMigrated?.data?.quests?.['first-ember']?.rewardGranted === true && primaryMigrated?.data?.inventory?.['ember-sigil']?.count === 1, `record=${primaryMigrated?.version} data=${primaryMigrated?.data?.version}`);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitReady();
  s = await state();
  check('v2 save reloads with the migrated character intact', s.character.level === 3 && s.character.xp === 150 && s.character.xpTotal === 500 && s.character.appearance?.helm === true && s.quest.status === 'completed' && s.quest.rewardGranted === true && s.inventory['ember-of-aetherion']?.count === 1, `xpTotal=${s.character.xpTotal} level=${s.character.level} xp=${s.character.xp}`);
  await uiClick('[data-testid="btn-continue"]');
  await waitScreen('playing');
  await waitFrames(1);
  prompt = await goTo(0.2, -31.2, Math.PI);
  await ev(() => {
    const d = window.__getthere;
    d.pressInteract();
    d.simulate(0.05);
  });
  await page.waitForSelector('[data-testid="btn-repeat-confirm"]', { timeout: 10000 });
  await uiClick('[data-testid="btn-repeat-confirm"]');
  await page.waitForSelector('[data-testid="rejected-panel"]', { timeout: 10000 });
  s = await state();
  check('migrated save still refuses a second First Ember reward', s.character.level === 3 && s.character.xp === 150 && s.character.xpTotal === 500 && s.character.attributes.strength === 13, `level=${s.character.level} xp=${s.character.xp} xpTotal=${s.character.xpTotal}`);
  await uiClick('[data-testid="btn-close-rejected"]');

  // ------------------------------------------------------------------ console errors
  console.log('\n[9] Runtime errors');
  check('no uncaught page errors or console errors during the session', errors.length === 0, errors.slice(0, 5).join(' | '));

  console.log(`\nSMOKE TEST ${failures.length === 0 ? 'PASSED' : 'FAILED'}: ${passed} checks passed, ${failures.length} failed`);
  if (failures.length) {
    for (const f of failures) console.log('  - ' + f);
    exitCode = 1;
  }
} catch (err) {
  console.error('\nSMOKE TEST ERROR:', err);
  exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
  server.kill('SIGTERM');
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
process.exit(exitCode);
