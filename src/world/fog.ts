// Custom height fog patched into three's shared fog chunks, so every standard/lit material in
// the scene (terrain, stone, props, grass, cloth) receives exponential distance fog plus extra
// valley mist below the plateau. Called once before any material compiles.
import * as THREE from 'three';

let installed = false;

export function installHeightFog() {
  if (installed) return;
  installed = true;

  THREE.ShaderChunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  varying float vFogWorldY;
#endif
`;

  THREE.ShaderChunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  #ifdef USE_INSTANCING
    vec4 gtFogWorld = modelMatrix * instanceMatrix * vec4( transformed, 1.0 );
  #else
    vec4 gtFogWorld = modelMatrix * vec4( transformed, 1.0 );
  #endif
  vFogWorldY = gtFogWorld.y;
#endif
`;

  THREE.ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying float vFogWorldY;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
`;

  THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float gtDist = vFogDepth * fogDensity;
    // thicker mist pooled in the fallen kingdom below the cliff (y < 0)
    float gtMist = 1.0 - smoothstep( -62.0, 2.0, vFogWorldY );
    gtMist = gtMist * gtMist;
    float gtLow = 1.0 - smoothstep( -24.0, 8.0, vFogWorldY );
    float fogFactor = 1.0 - exp( - gtDist * gtDist * ( 1.0 + 8.0 * gtMist + 0.7 * gtLow ) );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, clamp( fogFactor, 0.0, 1.0 ) );
#endif
`;
}

/** Fog colour (linear) — cool slate blue-grey that keeps shadows readable. */
export const FOG_COLOR = new THREE.Color('#3b465a');
export const FOG_DENSITY = 0.0034;
