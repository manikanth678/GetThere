import { useMemo } from 'react';
import * as THREE from 'three';
import { useTexSet, type TexSet } from './tex';
import { getTerrainGeometry } from './terrainGeometry';

/**
 * Splat-shaded terrain: PBR ground (mossy grass), worn dirt path and cliff rock blended by
 * vertex weights and slope, with world-space UVs so there are no seams and texture tiling is
 * broken by multi-scale sampling.
 */
function makeTerrainMaterial(ground: TexSet, path: TexSet, cliff: TexSet): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.45,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGroundD = { value: ground.diff };
    shader.uniforms.uGroundN = { value: ground.nor };
    shader.uniforms.uGroundA = { value: ground.arm };
    shader.uniforms.uPathD = { value: path.diff };
    shader.uniforms.uPathN = { value: path.nor };
    shader.uniforms.uPathA = { value: path.arm };
    shader.uniforms.uCliffD = { value: cliff.diff };
    shader.uniforms.uCliffN = { value: cliff.nor };
    shader.uniforms.uCliffA = { value: cliff.arm };

    shader.vertexShader =
      /* glsl */ `
varying vec3 vWPos;
varying vec3 vWNormal;
varying vec3 vSplat;
attribute vec3 aSplat;
` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vWNormal = normalize(mat3(modelMatrix) * normal);
  vSplat = aSplat;
`,
      );

    shader.fragmentShader =
      /* glsl */ `
varying vec3 vWPos;
varying vec3 vWNormal;
varying vec3 vSplat;
uniform sampler2D uGroundD;
uniform sampler2D uGroundN;
uniform sampler2D uGroundA;
uniform sampler2D uPathD;
uniform sampler2D uPathN;
uniform sampler2D uPathA;
uniform sampler2D uCliffD;
uniform sampler2D uCliffN;
uniform sampler2D uCliffA;
` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
  vec3 gtWp = vWPos;
  vec3 gtWn = normalize(vWNormal);
  vec2 gtUvG = gtWp.xz * 0.155;
  vec2 gtUvP = gtWp.xz * 0.24;
  vec2 gtUvC = vec2(gtWp.x + gtWp.z, gtWp.y) * 0.058;
  float gtSlope = 1.0 - clamp(gtWn.y, 0.0, 1.0);
  float gtWPath = clamp(vSplat.x, 0.0, 1.0) * (1.0 - smoothstep(0.30, 0.60, gtSlope));
  float gtWCliff = clamp(smoothstep(0.16, 0.46, gtSlope) * 1.25 + vSplat.z * 0.9, 0.0, 1.0);

  vec3 gtGD = mix(texture2D(uGroundD, gtUvG).rgb, texture2D(uGroundD, gtUvG * 0.23 + 0.31).rgb, 0.45);
  gtGD = mix(gtGD, texture2D(uGroundD, gtUvG * 4.7).rgb, 0.16);
  vec3 gtPD = texture2D(uPathD, gtUvP).rgb;
  vec3 gtPD2 = texture2D(uPathD, gtUvP * 0.21 + 0.17).rgb;
  gtPD = mix(gtPD, gtPD2, 0.35);
  vec3 gtCD = mix(texture2D(uCliffD, gtUvC).rgb, texture2D(uCliffD, gtUvC * 0.29 + 0.5).rgb, 0.4);

  vec3 gtAlb = mix(gtGD, gtPD, gtWPath);
  gtAlb = mix(gtAlb, gtCD, gtWCliff);

  // macro colour variation breaks repetition and adds olive / umber patches
  float gtMacro = texture2D(uGroundD, gtWp.xz * 0.011 + 0.2).g;
  float gtMacro2 = texture2D(uPathD, gtWp.xz * 0.017 + 0.6).r;
  vec3 gtGrassTint = mix(vec3(0.62, 0.66, 0.44), vec3(1.02, 1.0, 0.86), smoothstep(0.18, 0.78, gtMacro));
  gtGrassTint = mix(gtGrassTint, gtGrassTint * vec3(1.12, 0.98, 0.82), smoothstep(0.5, 0.9, gtMacro2));
  vec3 gtPathTint = mix(vec3(0.86, 0.82, 0.74), vec3(1.05, 1.0, 0.92), gtMacro);
  vec3 gtCliffTint = mix(vec3(0.70, 0.76, 0.86), vec3(0.94, 0.94, 0.95), gtMacro2);
  gtAlb = gtAlb * gtGrassTint;
  gtAlb = mix(gtAlb, gtCD * gtCliffTint, gtWCliff);
  gtAlb = mix(gtAlb, gtPD * gtPathTint, gtWPath);

  float gtAO = mix(
    mix(texture2D(uGroundA, gtUvG).r, texture2D(uPathA, gtUvP).r, gtWPath),
    texture2D(uCliffA, gtUvC).r, gtWCliff
  );
  diffuseColor.rgb *= gtAlb * mix(0.62, 1.06, gtAO) * 1.22;
`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          /* glsl */ `
  float roughnessFactor = roughness;
  float gtRG = texture2D(uGroundA, gtUvG).g;
  float gtRP = texture2D(uPathA, gtUvP).g;
  float gtRC = texture2D(uCliffA, gtUvC).g;
  roughnessFactor *= clamp(mix(mix(gtRG, gtRP, gtWPath), gtRC, gtWCliff) * 1.25, 0.55, 1.0);
`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `
  vec3 gtNtG = texture2D(uGroundN, gtUvG).xyz * 2.0 - 1.0;
  vec3 gtNtP = texture2D(uPathN, gtUvP).xyz * 2.0 - 1.0;
  vec3 gtNtC = texture2D(uCliffN, gtUvC).xyz * 2.0 - 1.0;
  vec3 gtNt = normalize(mix(mix(gtNtG, gtNtP, gtWPath), gtNtC, gtWCliff));
  vec3 gtT = normalize(vec3(1.0, 0.0, 0.0) - gtWn * gtWn.x);
  vec3 gtB = normalize(cross(gtT, gtWn));
  float gtNStr = mix(0.95, 1.45, gtWCliff);
  vec3 gtPert = normalize(gtT * gtNt.x * gtNStr * vec3(1.0, 1.0, 1.0).x + gtB * gtNt.y * gtNStr + gtWn * max(gtNt.z, 0.2));
  normal = normalize((viewMatrix * vec4(gtPert, 0.0)).xyz);
`,
        );
  };
  mat.customProgramCacheKey = () => 'getthere-terrain-splat-v2';
  return mat;
}

export default function Terrain() {
  const ground = useTexSet('ground', 8);
  const path = useTexSet('path', 8);
  const cliff = useTexSet('cliff', 8);
  const geometry = useMemo(() => getTerrainGeometry(), []);
  const material = useMemo(() => makeTerrainMaterial(ground, path, cliff), [ground, path, cliff]);
  return <mesh name="terrain" geometry={geometry} material={material} receiveShadow frustumCulled={false} />;
}
