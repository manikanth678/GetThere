import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

/** Low, hazy sun direction (unit vector pointing from the world toward the sun). */
export const SUN_DIR = new THREE.Vector3(-0.62, 0.3, 0.72).normalize();
/** Rotation aligning the Poly Haven HDRI sun (u≈0.62 → azimuth ≈ +0.75 rad) with SUN_DIR. */
export const HDRI_ROTATION_Y = -1.46;

const CLOUD_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z = gl_Position.w; // push to far plane
}
`;

const CLOUD_FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uFogColor;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; }
  return v;
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 sun = normalize(uSunDir);
  float sunDot = max(dot(d, sun), 0.0);

  // Dusk gradient: indigo zenith -> slate mid sky -> grey-blue horizon haze, warmed toward the sun.
  vec3 zenith = vec3(0.012, 0.022, 0.062);
  vec3 upper = vec3(0.045, 0.072, 0.145);
  vec3 haze = vec3(0.20, 0.245, 0.33);
  vec3 col = mix(upper, zenith, smoothstep(0.06, 0.72, h));
  float hband = exp(-max(h, 0.0) * 4.4);
  col = mix(col, haze, hband * 0.92);

  // Warm sunset bloom hugging the horizon around the sun azimuth.
  float az = pow(sunDot, 2.2);
  col += vec3(1.0, 0.42, 0.13) * az * hband * 0.86;
  col += vec3(0.86, 0.4, 0.16) * pow(sunDot, 9.0) * 0.42;
  // Solar disc (HDR so bloom picks it up) and inner corona.
  col += vec3(1.5, 0.72, 0.3) * pow(sunDot, 90.0) * 0.75;
  col += vec3(10.0, 5.2, 2.1) * pow(sunDot, 1600.0);

  // Below the horizon: deep misty valley tone that merges with the height fog.
  float below = smoothstep(0.0, -0.22, h);
  col = mix(col, uFogColor * 0.5, below);

  // Cloud deck projected onto a flat plane overhead for natural perspective stretching.
  if (h > 0.012) {
    vec2 p = d.xz / (h + 0.14);
    vec2 wind = vec2(uTime * 0.0055, uTime * 0.0022);
    float n = fbm(p * 0.72 + wind);
    float n2 = fbm(p * 1.85 - wind * 1.6 + 4.2);
    float shape = n * 0.72 + n2 * 0.28;
    float density = smoothstep(0.47, 0.75, shape);
    float cover = density * smoothstep(0.015, 0.22, h);
    float rim = smoothstep(0.44, 0.6, shape) * (1.0 - smoothstep(0.6, 0.82, shape));
    vec3 cShadow = vec3(0.022, 0.03, 0.058);
    vec3 cMid = vec3(0.115, 0.115, 0.155);
    vec3 cLit = vec3(1.15, 0.5, 0.24);
    float lightSide = pow(sunDot, 1.7);
    vec3 ccol = mix(cShadow, cMid, smoothstep(0.5, 0.82, shape));
    ccol = mix(ccol, cLit, clamp(rim * (0.18 + lightSide * 0.95) + pow(sunDot, 7.0) * 0.75, 0.0, 1.0));
    // far clouds fade into the horizon haze so the dome has no hard seam
    ccol = mix(ccol, col, (1.0 - smoothstep(0.0, 0.2, h)) * 0.55);
    col = mix(col, ccol, cover * 0.9);
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

export default function Sky({ lowQuality = false }: { lowQuality?: boolean }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const hdr = useLoader(RGBELoader, './assets/hdri/belfast_sunset_puresky_2k.hdr');
  const cloudRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    hdr.colorSpace = THREE.LinearSRGBColorSpace;
    hdr.needsUpdate = true;
    let rt: THREE.WebGLRenderTarget | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(gl);
      pmrem.compileEquirectangularShader();
      rt = pmrem.fromEquirectangular(hdr);
      scene.environment = rt.texture;
      pmrem.dispose();
    } catch (e) {
      console.warn('[getthere] PMREM failed, using raw HDRI as environment', e);
      scene.environment = hdr;
    }
    scene.background = hdr;
    scene.backgroundBlurriness = 0;
    scene.backgroundIntensity = 0.34;
    scene.backgroundRotation.set(0, HDRI_ROTATION_Y, 0);
    scene.environmentIntensity = 0.44;
    scene.environmentRotation.set(0, HDRI_ROTATION_Y, 0);
    return () => {
      rt?.dispose();
    };
  }, [hdr, gl, scene]);

  const cloudMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CLOUD_VERT,
        fragmentShader: CLOUD_FRAG,
        // Opaque pass + negative renderOrder: painted first, then the whole world draws over it.
        transparent: false,
        depthWrite: false,
        depthTest: false,
        side: THREE.BackSide,
        fog: false,
        toneMapped: true,
        uniforms: {
          uTime: { value: 0 },
          uSunDir: { value: SUN_DIR.clone() },
          uFogColor: { value: new THREE.Color('#3d4759') },
        },
      }),
    [],
  );

  useFrame((_, dt) => {
    const m = cloudRef.current?.material as THREE.ShaderMaterial | undefined;
    if (m?.uniforms?.uTime) m.uniforms.uTime.value += dt;
  });

  return (
    <mesh ref={cloudRef} name="cloud-dome" renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[900, lowQuality ? 32 : 56, lowQuality ? 16 : 28, 0, Math.PI * 2, 0, Math.PI]} />
      <primitive object={cloudMat} attach="material" />
    </mesh>
  );
}
