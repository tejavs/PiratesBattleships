// Shared sky model: used by the sky dome AND by the ocean for reflections / fog,
// so the water always matches the sky above it.
uniform vec3 uSunDir;      // normalized, points toward the sun
uniform vec3 uSunColor;    // HDR sun radiance
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform float uCloudCover; // 0..1
uniform float uTime;
uniform float uStorm;      // 0 = fair weather, 1 = full thunderstorm
uniform vec3 uFlash;       // lightning flash colour * strength
uniform vec3 uFlashDir;    // direction toward the current lightning bolt
uniform vec3 uCloudA;      // weather cloud colours (blended by noise)
uniform vec3 uCloudB;

float skyHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float skyNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), u.x),
             mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0)), u.x), u.y);
}

float skyFbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * skyNoise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

vec3 skyColor(vec3 dir, bool withClouds) {
  float y = dir.y;
  float up = max(y, 0.0);
  vec3 col = mix(uHorizon, uZenith, pow(up, 0.45));
  // below the horizon: fade toward a darker haze (never visible past the ocean)
  col = mix(col, uHorizon * 0.55, smoothstep(0.0, -0.25, y));

  float sd = max(dot(dir, uSunDir), 0.0);
  col += uSunColor * (pow(sd, 6.0) * 0.06 + pow(sd, 48.0) * 0.15);

  if (withClouds && y > 0.0) {
    vec2 uv = dir.xz / (y + 0.12) * 0.9 + vec2(uTime * 0.004, uTime * 0.0015);
    float n = skyFbm(uv);
    float c = smoothstep(1.0 - uCloudCover, 1.15 - uCloudCover * 0.6, n);
    c *= smoothstep(0.0, 0.18, y);
    float lit = 0.75 + 0.25 * skyFbm(uv * 1.7 + 3.1);
    vec3 cloudCol = mix(uHorizon * 0.9, vec3(1.0), 0.6) * lit
                  + uSunColor * 0.08 * pow(sd, 4.0);
    // weather clouds: dark thunderheads, or pink/blue candy floss, depending on the preset
    vec3 weatherCloud = mix(uCloudA, uCloudB, smoothstep(0.35, 0.75, skyFbm(uv * 0.6 + 7.3)))
                      * (0.55 + 0.6 * lit);
    cloudCol = mix(cloudCol, weatherCloud, uStorm * 0.9);
    col = mix(col, cloudCol, c * mix(0.85, 0.97, uStorm));
  }
  // lightning lights up the sky, strongest around the bolt
  float toward = max(dot(dir, uFlashDir), 0.0);
  col += uFlash * (0.25 + 0.75 * pow(toward, 3.0)) * (0.4 + 0.6 * smoothstep(-0.1, 0.3, y));
  return col;
}
