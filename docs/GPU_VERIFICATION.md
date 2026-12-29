# Real-GPU verification guide (RTX 4050)

Phase 1 was built and measured on a machine **without a GPU** (headless Chromium on SwiftShader CPU rendering), so the numbers in the README performance table are software-rendering figures. This guide explains how to run the same smoke test and screenshot capture on your RTX 4050 machine, **prove the GPU is actually being used**, and send the results back.

Nothing here requires a paid service or account.

---

## 0. Before you start

- **Node.js 18+** and npm (`node -v`).
- A Chromium-based browser installed: Google Chrome, Microsoft Edge, Chromium, or the Playwright Chromium build already in `~/.cache/ms-playwright`. The scripts find Chrome/Edge/Chromium automatically; set `CHROME_PATH` if yours is elsewhere.
- Dependencies installed in the repo (`cd getthere`, then `npm install` or `npm ci`). No extra packages are needed for GPU rendering.
- Laptop on **AC power** with the performance / "best performance" power mode selected, other GPU-heavy apps closed. On battery the GPU clocks drop and the FPS numbers will be lower than the machine is capable of.
- Note your **display refresh rate** (60 / 120 / 144 / 165 Hz). The benchmark measures `requestAnimationFrame` callbacks, which are vsync-capped to the refresh rate.

> The scripts run Chromium **headless** — no browser window appears while they work. That is expected.

---

## 1. Build the production bundle

```powershell
cd getthere
npm run build
```

This type-checks and writes `dist/` (takes ~10 s). Both scripts below serve `dist/`, so build once first. All commands work the same in PowerShell, cmd.exe, Linux and macOS shells.

---

## 2. Confirm the RTX 4050 is actually used (a few seconds)

```powershell
npm run gpu:check -- --gpu
```

`--gpu` means **strict**: the check exits with code 1 and a clear error if Chromium falls back to a software renderer, so a passing check is proof that the real GPU is in use.

Expected output on an RTX 4050 laptop (Windows 11, Chrome):

```text
GetThere GPU check
  Requested mode: hardware
  Chromium: C:\Program Files\Google\Chrome\Application\chrome.exe
  WebGL vendor:   Google Inc. (NVIDIA)
  WebGL renderer: ANGLE (NVIDIA, NVIDIA GeForce RTX 4050 Laptop GPU (0x000028E0) Direct3D11 vs_5_0 ps_5_0, D3D11)
  Verdict: HARDWARE GPU — the smoke test and capture script will render on this GPU.
```

The exact renderer string varies with driver and browser. The important part is the **Verdict: HARDWARE GPU** line together with **NVIDIA … RTX 4050** in the renderer string. On Linux with the NVIDIA driver the string is typically `ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 4050 ... OpenGL 4.6.0 NVIDIA ...)` or a Vulkan string; on macOS it is `ANGLE (Apple, ANGLE Metal Renderer: ...)`.

**What you must not see:** `SwiftShader`, `llvmpipe` or `Basic Render` in the renderer line.

If Chrome/Edge is in a non-standard place:

```powershell
$env:CHROME_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
npm run gpu:check -- --gpu
```

### If the verdict says SOFTWARE on your RTX 4050 machine

1. **Hybrid graphics:** plug in the AC adapter and set Windows → Settings → System → Display → Graphics → *Google Chrome* → **High performance**. In the NVIDIA Control Panel → Manage 3D Settings → Program Settings, set Chrome to use the **High-performance NVIDIA processor**.
2. **Browser hardware acceleration:** open `chrome://settings/system` and make sure *Use graphics acceleration when available* is on, then fully restart Chrome.
3. **Remote sessions:** RDP / VDI / VM sessions often have no direct GPU access and force software rendering. Run locally on the laptop's own display.
4. **Driver:** update to a current NVIDIA Game Ready or Studio driver.
5. **Lock the ANGLE backend** (one at a time) via `GETTHERE_CHROME_ARGS`:

   ```powershell
   $env:GETTHERE_CHROME_ARGS = "--use-angle=d3d11"; npm run gpu:check -- --gpu
   # Linux (X11 / Wayland), if d3d11 is not applicable:
   # GETTHERE_CHROME_ARGS="--use-angle=gl" npm run gpu:check -- --gpu
   # GETTHERE_CHROME_ARGS="--use-angle=vulkan" npm run gpu:check -- --gpu
   ```

6. Make sure `GETTHERE_SOFTWARE_RENDERING` is not set in your shell, and that `GETTHERE_CHROME_ARGS` does not contain `--use-angle=swiftshader` or `--disable-gpu`.

The check takes a few seconds on a normal machine; on software-only machines it takes longer because it launches Chromium twice (hardware probe, then SwiftShader fallback).

---

## 3. Run the smoke test with the FPS benchmark

```powershell
npm run test:smoke -- --fps 20 --gpu
```

- `--fps 20` samples `requestAnimationFrame` for 20 s on **High** and then **Low** quality (title view, 1280×800), printing FPS and scene cost (geometries / textures / shader programs).
- `--gpu` makes the run fail immediately if Chromium is not on the hardware GPU — a passing run therefore also proves the GPU was used.
- After the benchmark, 70 end-to-end checks run (boot, opening cinematic, movement, quest, pause tabs, quality presets, save export/import, reload persistence, runtime errors).

Save the console output to a file:

| Shell | Command |
| --- | --- |
| PowerShell | `npm run test:smoke -- --fps 20 --gpu 2>&1 \| Tee-Object -FilePath gpu-smoke.txt` |
| cmd.exe | `npm run test:smoke -- --fps 20 --gpu > gpu-smoke.txt 2>&1` |
| Linux / macOS | `npm run test:smoke -- --fps 20 --gpu 2>&1 \| tee gpu-smoke.txt` |

The output starts like this:

```text
Renderer: HARDWARE
  WebGL: ANGLE (NVIDIA, NVIDIA GeForce RTX 4050 Laptop GPU ... Direct3D11 vs_5_0 ps_5_0, D3D11) [Google Inc. (NVIDIA)]
  Renderer mode: HARDWARE GPU

[1] Boot & title screen
  world ready in 3.2 s (hardware GPU)
...
[FPS] Measuring rAF frame rate (20s per quality preset, title view; rAF is vsync-capped at the display refresh rate)
  HIGH 144.00 fps over 2880 frames in 20.0 s — geometries 172, textures 129, shader programs 44
  LOW  144.00 fps over 2880 frames in 20.0 s — geometries 181, textures 122, shader programs 67
...
SMOKE TEST PASSED: 70 checks passed, 0 failed
```

(FPS values above are illustrative.)

**Run it twice** and send both files if convenient — the first run right after boot can be slower while shaders and textures are cached.

### How to read the FPS numbers

- **At the refresh-rate cap:** if both High and Low report roughly your display refresh rate (e.g. 60, 120, 144 or 165 fps), the scene is simply hitting vsync and there is headroom — the rAF benchmark cannot show how far above the cap the GPU could go.
- **Below the cap:** the reported value is the real sustained frame rate for the title view. Low should be at or above High.
- **Lower than expected?** Check AC power, power mode, NVIDIA Control Panel "Max Frame Rate"/"Whisper Mode", background GPU load, and whether the laptop is in hybrid vs. dGPU-only (MUX / Advanced Optimus) mode. The `--use-angle=d3d11` flag from step 2 can also be combined with the benchmark.

The scene cost line (geometries / textures / shader programs) is printed next to each FPS line; please keep it in what you send back.

---

## 4. Capture the seven screenshots on the GPU

```powershell
npm run capture -- --gpu
```

- `--gpu` again refuses to run on software rendering.
- Writes `screenshots/01-spawn-vista.png` … `07-shrine-dialog.png` at **1440×900** (overwrites the committed SwiftShader versions):
  1. `01-spawn-vista.png` — spawn vista
  2. `02-sanctuary-interior.png` — sanctuary interior
  3. `03-character-closeup.png` — character close-up
  4. `04-title.png` — title screen
  5. `05-opening-cinematic.png` — opening cinematic
  6. `06-hud-gameplay.png` — gameplay HUD
  7. `07-shrine-dialog.png` — shrine dialog
- To write them somewhere else instead of overwriting the repo copies:

  ```powershell
  $env:CAPTURE_OUT = "C:\temp\getthere-gpu-shots"; npm run capture -- --gpu
  ```

On a GPU this takes only a few seconds (the CPU/SwiftShader run in this repo takes minutes).

---

## 5. What to send back

1. **`gpu-smoke.txt`** from step 3 (at minimum: the `Renderer:` lines, both `[FPS]` lines and the final `SMOKE TEST …` line).
2. **The output of `npm run gpu:check -- --gpu`** from step 2.
3. **The seven screenshots** from step 4 (or the folder zipped).
4. **Context:** Windows version, NVIDIA driver version, display refresh rate, resolution, AC power / performance mode, and whether the laptop uses hybrid graphics or a MUX / dGPU-only mode.

What I will do with it:

- Replace the SwiftShader figures in the README performance table with your real-GPU measurements and record the GPU/browser context.
- Review the seven hardware-rendered screenshots for visual problems the software path could hide (anti-aliasing, N8AO, bloom, shadow quality, grass density, pop-in, texture filtering).
- Tune the High/Low presets and fix anything you report (stutter, input latency, look sensitivity, visual glitches) **before** any Phase 2 feature work starts.

---

## 6. Quick reference

| Switch / variable | Effect |
| --- | --- |
| *(none)* | Auto: use the hardware GPU if Chromium provides one, otherwise relaunch on SwiftShader |
| `--gpu` | Strict: require a hardware GPU; exit 1 if Chromium would use software rendering |
| `--swiftshader` | Always use SwiftShader CPU rendering |
| `GETTHERE_SOFTWARE_RENDERING=1` | Same as `--swiftshader` |
| `CHROME_PATH` | Chrome / Chromium / Edge executable to launch |
| `GETTHERE_CHROME_ARGS` | Extra Chromium flags, e.g. `--use-angle=d3d11` |
| `PORT` | Preview server port (capture default 4178, smoke test default 4179) |
| `CAPTURE_OUT` | Output directory for `capture.mjs` (default `screenshots/`) |

All three scripts (`gpu:check`, `capture`, `test:smoke`) use the same launcher (`scripts/browser.mjs`) and print the detected WebGL renderer, so they cannot silently disagree.

> When invoking through npm, put `--` before script flags: `npm run gpu:check -- --gpu`. Direct invocation (`node scripts/gpu-check.mjs --gpu`) needs no `--`.
