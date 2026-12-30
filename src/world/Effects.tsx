import { EffectComposer, N8AO, Bloom, ToneMapping, Vignette, BrightnessContrast, wrapEffect } from '@react-three/postprocessing';
import { BlendFunction, Effect, ToneMappingMode } from 'postprocessing';
import { Uniform } from 'three';
import { useMemo } from 'react';

/**
 * Custom colour grade: cool, desaturated base with blue-teal shadows and silver highlights, so the
 * world settles into slate, weathered stone and muted olive. Strong warm gold is reserved for
 * bright, saturated orange/gold light — the Aurelian Crown, flames and chapel windows — which is
 * detected by value + saturation + hue and exempted from desaturation and cooling, so it stays the
 * only vivid warm note in the frame. Implemented as a plain shader effect (no 3D LUT texture, which
 * is unreliable on software WebGL implementations).
 */
const gradeFrag = /* glsl */ `
uniform float uSaturation;
uniform float uCool;
uniform float uGold;
float gtLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = max(inputColor.rgb, vec3(0.0));
  float l0 = gtLuma(c);
  vec3 s0 = c + vec3(1e-4);
  float v = max(s0.r, max(s0.g, s0.b));
  float mn = min(s0.r, min(s0.g, s0.b));
  float sat = (v - mn) / v;
  // Gold/orange hue band: red >= green >= blue, hue ratio (g - b) / (r - b) from red-orange
  // through amber to pale yellow (flames, the Crown, chapel glass).
  float hue = clamp((s0.g - s0.b) / max(s0.r - s0.b, 1e-4), 0.0, 1.0);
  float warmHue = smoothstep(0.06, 0.22, hue) * (1.0 - smoothstep(0.86, 0.98, hue)) * smoothstep(-0.03, 0.03, s0.r - s0.g);
  // Only bright, highly saturated warm light counts as protected gold (stone/soil/rust never reach it).
  float gold = smoothstep(0.34, 0.62, sat) * smoothstep(0.58, 0.98, v) * warmHue * uGold;

  float s = mix(uSaturation, 1.06, gold);
  vec3 g = mix(vec3(l0), c, s);

  // Cool white balance outside protected gold.
  g *= mix(vec3(0.905, 0.995, 1.13) * uCool, vec3(1.0), gold);

  // Split-tone: blue-teal shadows, slightly silver highlights, skipped on gold.
  float l = gtLuma(g);
  float hi = smoothstep(0.22, 1.0, l);
  float lo = 1.0 - smoothstep(0.0, 0.30, l);
  float free = 1.0 - gold;
  g += uCool * free * vec3(-0.014, 0.004, 0.032) * lo;
  g += uCool * free * vec3(-0.020, -0.002, 0.028) * hi * 0.7;

  // Let preserved gold glow a touch warmer so it separates from the cooled surroundings.
  g = mix(g, g * vec3(1.05, 1.01, 0.94), gold);
  outputColor = vec4(max(g, vec3(0.0)), inputColor.a);
}
`;

class GradeEffectImpl extends Effect {
  constructor({ saturation = 0.66, cool = 1, gold = 1 }: { saturation?: number; cool?: number; gold?: number } = {}) {
    super('GetThereGradeEffect', gradeFrag, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform<number>>([
        ['uSaturation', new Uniform(saturation)],
        ['uCool', new Uniform(cool)],
        ['uGold', new Uniform(gold)],
      ]),
    });
  }
}

const Grade = wrapEffect(GradeEffectImpl);

const ALL = ['ao', 'bloom', 'grade', 'bc', 'tone', 'vig'] as const;

/**
 * Post-processing chain. Tone mapping is applied exactly once, here (ACES Filmic) — the renderer's
 * built-in tone mapping is disabled.
 *
 * High: N8AO ambient occlusion · bloom · grade · brightness/contrast · ACES · vignette.
 * Low:  grade · brightness/contrast · ACES · vignette only. Bloom's mip-chain blur and the SMAA
 *       passes are dropped (the lower internal render scale keeps edges acceptably clean), which
 *       removes the two most expensive effects on integrated GPUs while keeping the grade and
 *       tone curve identical to High.
 *
 * `?fx=bloom,tone` in the URL restricts the chain for diagnostics; default is the full chain.
 */
export default function Effects({ lowQuality = false }: { lowQuality?: boolean }) {
  const mode = useMemo(() => {
    const raw = new URLSearchParams(window.location.search).get('fx');
    if (!raw) return null;
    return new Set(raw.split(',').map((s) => s.trim()).filter(Boolean));
  }, []);
  const on = (k: (typeof ALL)[number]) => (mode ? mode.has(k) : true);

  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      {on('ao') && !lowQuality ? (
        <N8AO
          halfRes
          aoRadius={1.15}
          distanceFalloff={1.1}
          intensity={2.1}
          quality="medium"
          aoSamples={12}
          denoiseSamples={4}
          denoiseRadius={10}
          depthAwareUpsampling
        />
      ) : null}
      {on('bloom') && !lowQuality && <Bloom mipmapBlur intensity={0.62} luminanceThreshold={1.05} luminanceSmoothing={0.28} radius={0.74} />}
      {on('grade') && <Grade args={[{ saturation: lowQuality ? 0.72 : 0.66, cool: 1, gold: 1 }]} />}
      {on('bc') && <BrightnessContrast brightness={0.012} contrast={0.085} />}
      {on('tone') && <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />}
      {on('vig') && <Vignette eskil={false} offset={0.26} darkness={0.6} blendFunction={BlendFunction.NORMAL} />}
    </EffectComposer>
  );
}
