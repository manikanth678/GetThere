import { EffectComposer, N8AO, Bloom, ToneMapping, Vignette, BrightnessContrast, SMAA, wrapEffect } from '@react-three/postprocessing';
import { BlendFunction, Effect, ToneMappingMode } from 'postprocessing';
import { Uniform } from 'three';
import { useMemo } from 'react';

/**
 * Custom colour grade: gentle desaturation with a warm-highlight / cool-shadow split tone so the
 * palette settles into muted olive, umber and slate. Implemented as a plain shader effect (no 3D
 * LUT texture, which is unreliable on software WebGL implementations).
 */
const gradeFrag = /* glsl */ `
uniform float uSaturation;
uniform float uWarmth;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb;
  c = max(c, vec3(0.0));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSaturation);
  float hi = smoothstep(0.28, 1.15, l);
  float lo = 1.0 - smoothstep(0.0, 0.32, l);
  c += uWarmth * vec3(0.038, 0.018, -0.02) * hi;
  c += uWarmth * vec3(-0.012, 0.0, 0.028) * lo;
  outputColor = vec4(max(c, vec3(0.0)), inputColor.a);
}
`;

class GradeEffectImpl extends Effect {
  constructor({ saturation = 0.93, warmth = 1 }: { saturation?: number; warmth?: number } = {}) {
    super('GetThereGradeEffect', gradeFrag, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform<number>>([
        ['uSaturation', new Uniform(saturation)],
        ['uWarmth', new Uniform(warmth)],
      ]),
    });
  }
}

const Grade = wrapEffect(GradeEffectImpl);

const ALL = ['ao', 'bloom', 'grade', 'bc', 'tone', 'vig', 'smaa'] as const;

/**
 * Post-processing chain. Tone mapping is applied exactly once, here (ACES Filmic) — the renderer's
 * built-in tone mapping is disabled. High quality adds N8AO ambient occlusion; low quality drops it
 * and uses SMAA instead.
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
      {on('bloom') && <Bloom mipmapBlur intensity={0.62} luminanceThreshold={1.05} luminanceSmoothing={0.28} radius={0.74} />}
      {on('grade') && <Grade args={[{ saturation: lowQuality ? 0.96 : 0.93, warmth: 1 }]} />}
      {on('bc') && <BrightnessContrast brightness={0.012} contrast={0.085} />}
      {on('tone') && <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />}
      {on('vig') && <Vignette eskil={false} offset={0.26} darkness={0.6} blendFunction={BlendFunction.NORMAL} />}
      {on('smaa') && lowQuality && <SMAA />}
    </EffectComposer>
  );
}
