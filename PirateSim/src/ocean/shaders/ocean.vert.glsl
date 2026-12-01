#define NUM_WAVES 8
const float G = 9.81;
const float TAU = 6.28318530718;

uniform vec4 uWaves[NUM_WAVES]; // xy = direction, z = steepness, w = wavelength
uniform float uTime;
uniform float uSpeed;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vHeight;
varying float vJacobian;

void main() {
  vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
  vec2 xz = p.xz;
  float dist = length(xz - cameraPosition.xz);

  vec3 disp = vec3(0.0);
  vec3 T = vec3(1.0, 0.0, 0.0);
  vec3 B = vec3(0.0, 0.0, 1.0);
  float jxx = 1.0, jzz = 1.0, jxz = 0.0;
  float t = uTime * uSpeed;

  for (int i = 0; i < NUM_WAVES; i++) {
    vec4 w = uWaves[i];
    vec2 d = w.xy;
    float L = w.w;
    // fade short waves far from the camera to avoid aliasing on the coarse grid
    float s = w.z * (1.0 - smoothstep(L * 8.0, L * 30.0, dist));
    float k = TAU / L;
    float c = sqrt(G / k);
    float f = k * (dot(d, xz) - c * t);
    float a = s / k;
    float sf = sin(f), cf = cos(f);

    disp += vec3(d.x * a * cf, a * sf, d.y * a * cf);
    T += vec3(-d.x * d.x * s * sf, d.x * s * cf, -d.x * d.y * s * sf);
    B += vec3(-d.x * d.y * s * sf, d.y * s * cf, -d.y * d.y * s * sf);
    jxx -= d.x * d.x * s * sf;
    jzz -= d.y * d.y * s * sf;
    jxz -= d.x * d.y * s * sf;
  }

  p += disp;
  vWorldPos = p;
  vNormal = normalize(cross(B, T));
  vHeight = disp.y;
  vJacobian = jxx * jzz - jxz * jxz; // < 1 where the surface is compressed (crests) -> foam

  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
