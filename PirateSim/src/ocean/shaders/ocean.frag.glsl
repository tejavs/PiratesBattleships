// skyColor(), uSunDir, uSunColor, uZenith, uHorizon, uTime come from sky_common.glsl

uniform sampler2D uNormalMap;
uniform sampler2D uFoamMap;
uniform vec3 uDeepColor;
uniform vec3 uScatterColor;
uniform vec2 uWindDir;
uniform float uDetailStrength;
uniform float uFoamAmount;
uniform float uFoamThreshold;
uniform float uFogDensity;
uniform float uMaxHeight;
uniform vec3 uFoamColor;
uniform float uReflectivity; // < 1 = more opaque body colour (slime)
uniform float uGloss;        // broad wet sheen (slime)

varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vHeight;
varying float vJacobian;

void main() {
  vec3 toCam = cameraPosition - vWorldPos;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec3 L = uSunDir;
  vec2 wp = vWorldPos.xz;
  vec2 w = uWindDir;

  // ---- detail normals: three scrolling layers of the ripple normal map
  vec3 n1 = texture2D(uNormalMap, wp / 37.0 + w * uTime * 0.030).xyz * 2.0 - 1.0;
  vec3 n2 = texture2D(uNormalMap, wp / 13.0 + vec2(-w.y, w.x) * uTime * 0.025 + 0.37).xyz * 2.0 - 1.0;
  vec3 n3 = texture2D(uNormalMap, wp / 4.3 + w * uTime * 0.055 + 0.71).xyz * 2.0 - 1.0;
  vec2 detail = n1.xy + n2.xy * 0.7 + n3.xy * 0.5 * exp(-dist * 0.015);
  detail *= uDetailStrength * mix(1.0, 0.35, smoothstep(60.0, 2000.0, dist));

  vec3 N = normalize(normalize(vNormal) + vec3(detail.x, 0.0, detail.y));
  float ndv = dot(N, V);
  if (ndv < 0.0) { N = normalize(N - V * ndv * 1.05); ndv = dot(N, V); }

  // ---- reflection
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  float fresnel = 0.02 + 0.98 * pow(1.0 - clamp(ndv, 0.0, 1.0), 5.0);
  vec3 refl = skyColor(R, true);

  // ---- water body + subsurface scattering through wave crests
  float sunUp = clamp(L.y * 4.0, 0.0, 1.0);
  float sunLum = dot(uSunColor, vec3(0.2126, 0.7152, 0.0722));
  vec3 ambient = mix(uHorizon, uZenith, 0.5);
  float h = clamp(vHeight / max(uMaxHeight, 1e-3) * 0.5 + 0.5, 0.0, 1.0);

  vec3 body = uDeepColor * (0.35 + 0.65 * ambient);
  float towardSun = pow(clamp(dot(-V, L) * 0.5 + 0.5, 0.0, 1.0), 4.0);
  float sss = pow(h, 2.5) * (0.25 + 2.5 * towardSun);
  vec3 scatter = uScatterColor * (sss * 0.11 + 0.025 * max(dot(N, L), 0.0)) * sunLum * sunUp;
  vec3 water = body + scatter;

  vec3 col = mix(water, refl, fresnel * uReflectivity);

  // ---- foam
  float foamMask = smoothstep(uFoamThreshold, uFoamThreshold - 0.45, vJacobian);
  foamMask += smoothstep(0.72, 1.0, h) * 0.25;
  float ft1 = texture2D(uFoamMap, wp / 6.0 + w * uTime * 0.02).r;
  float ft2 = texture2D(uFoamMap, wp / 17.0 - w * uTime * 0.012 + 0.5).r;
  float foamTex = mix(max(ft1, ft2 * 0.8), 0.4, smoothstep(80.0, 700.0, dist));
  float foam = clamp(foamMask * (foamTex * 1.8 + 0.1), 0.0, 1.0) * uFoamAmount;
  vec3 foamLight = ambient * 0.7 + uSunColor * 0.3 * max(dot(N, L), 0.0);
  col = mix(col, uFoamColor * foamLight, foam);

  // ---- sun glints
  float rl = max(dot(R, L), 0.0);
  float spec = pow(rl, 1400.0) * 50.0 + pow(rl, 160.0) * 0.8 + uGloss * pow(rl, 24.0) * 0.35;
  // slime: dark gooey troughs, bright crests and a wet highlight from the bright sky
  col *= mix(1.0, 0.45 + 1.1 * h, uGloss * 0.7);
  vec3 skyLight = normalize(vec3(-0.35, 1.0, 0.3));
  float wet = pow(max(dot(R, skyLight), 0.0), 40.0) + 0.5 * pow(max(dot(R, skyLight), 0.0), 8.0);
  col += uGloss * wet * mix(uHorizon, vec3(1.0), 0.6) * 0.55;
  col += uSunColor * spec * (1.0 - foam) * sunUp;

  // ---- distance haze toward the horizon colour
  vec3 horizonDir = normalize(vec3(-V.x, 0.0, -V.z));
  float fog = 1.0 - exp(-dist * uFogDensity);
  col = mix(col, skyColor(horizonDir, false), fog);

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
