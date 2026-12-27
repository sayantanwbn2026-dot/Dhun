export const vinylVert = /* glsl */ `
varying vec3 vPos;
varying vec3 vNormal;
varying vec2 vUv;

void main() {
  vPos = position;
  vNormal = normalize(normalMatrix * normal);
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const vinylFrag = /* glsl */ `
uniform float uRotation;
uniform float uOpacity;
uniform float uLobeSweep;
uniform float uPointer;
uniform float uTime;

varying vec3 vPos;
varying vec3 vNormal;
varying vec2 vUv;

float angDiff(float a, float b) {
  float d = mod(a - b + 180.0, 360.0) - 180.0;
  return abs(d);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float lobe(float angle, float center, float halfW, float r, float rMin, float rMax) {
  float d = angDiff(angle, center);
  float angFall = exp(-0.5 * pow(d / max(halfW, 0.001), 2.0));
  float radIn = smoothstep(rMin, rMin + 0.06, r);
  float radOut = 1.0 - smoothstep(rMax - 0.08, rMax + 0.02, r);
  return angFall * radIn * radOut;
}

void main() {
  vec2 xz = vPos.xz;
  float r = length(xz);

  if (r > 1.002) discard;

  float angle = atan(-xz.y, xz.x) * 57.295779513;
  angle += uLobeSweep + uPointer;

  float nR = sin(r * 41.0) * 0.55 + sin(r * 73.3) * 0.28 + sin(r * 19.0) * 0.17;
  float aShift = nR * 2.0;
  float a = angle + aShift;

  vec3 light = vec3(0.0);

  // 318 yellow — strongest, lower right, white at rim
  {
    float t = lobe(a, 318.0, 10.0, r, 0.35, 1.0);
    vec3 c = mix(vec3(0.918, 0.980, 0.259), vec3(1.0, 1.0, 0.96), smoothstep(0.72, 1.0, r));
    light += t * c * 1.35;
  }
  // 60 orange → peach at rim, upper right
  {
    float t = lobe(a, 60.0, 12.0, r, 0.35, 0.8);
    vec3 c = mix(vec3(0.969, 0.608, 0.204), vec3(0.906, 0.824, 0.796), smoothstep(0.55, 0.82, r));
    light += t * c * 0.95;
  }
  // 75 darker orange
  {
    float t = lobe(a, 75.0, 7.0, r, 0.35, 0.6);
    light += t * vec3(0.839, 0.529, 0.169) * 0.55;
  }
  // 146 yellow-green
  {
    float t = lobe(a, 146.0, 7.0, r, 0.38, 0.68);
    light += t * vec3(0.851, 0.882, 0.227) * 0.42;
  }
  // 120 olive
  {
    float t = lobe(a, 120.0, 8.0, r, 0.55, 1.0);
    light += t * vec3(0.553, 0.561, 0.275) * 0.38;
  }
  // 240 silver / lavender, lower left, white at rim
  {
    float t = lobe(a, 240.0, 10.0, r, 0.55, 1.0);
    vec3 c = mix(vec3(0.745, 0.725, 0.800), vec3(0.96, 0.95, 0.98), smoothstep(0.78, 1.0, r));
    light += t * c * 0.85;
  }
  // 300 grey
  {
    float t = lobe(a, 300.0, 8.0, r, 0.38, 0.6);
    light += t * vec3(0.431, 0.424, 0.443) * 0.4;
  }
  // 24 cool grey-violet
  {
    float t = lobe(a, 24.0, 9.0, r, 0.55, 1.0);
    light += t * vec3(0.424, 0.416, 0.482) * 0.42;
  }
  // 192 brown rim
  {
    float t = lobe(a, 192.0, 8.0, r, 0.85, 1.0);
    light += t * vec3(0.408, 0.373, 0.325) * 0.5;
  }

  // grooves — concentric, AA with fwidth, ~200 rings
  float rings = r * 200.0;
  float gWave = sin(rings * 6.283185307);
  float fw = fwidth(rings);
  float groove = 0.70 + 0.30 * gWave;
  groove = mix(0.88, groove, smoothstep(0.55, 0.12, fw));

  // darker track bands
  float bands = 0.90 + 0.10 * (0.5 + 0.5 * sin(r * 6.283185307 * 7.0));
  float dead = smoothstep(0.33, 0.43, r);

  // rotating dust
  float ca = cos(uRotation);
  float sa = sin(uRotation);
  vec2 rot = vec2(xz.x * ca - xz.y * sa, xz.x * sa + xz.y * ca);
  float dust = step(0.9975, hash21(floor(rot * 230.0 + 0.5)));
  dust *= 0.3 * dead;

  vec3 base = vec3(0.05098, 0.05098, 0.0549); // #0D0D0E
  vec3 col = base;

  // The smooth gaps between songs have no grooves, so they catch the light in one thin clean line.
  float px = fwidth(r), gap = 0.0;
  gap += 1.0 - smoothstep(0.0015, 0.0035 + px, abs(r - 0.535));
  gap += 1.0 - smoothstep(0.0015, 0.0035 + px, abs(r - 0.648));
  gap += 1.0 - smoothstep(0.0015, 0.0035 + px, abs(r - 0.742));
  gap += 1.0 - smoothstep(0.0015, 0.0035 + px, abs(r - 0.861));
  gap += 1.0 - smoothstep(0.0015, 0.0035 + px, abs(r - 0.958));

  // dead wax: darker, almost no grooves
  vec3 wax = vec3(0.035, 0.035, 0.038) + light * 0.18;
  vec3 cut = base + light * groove * bands + vec3(dust);
  cut += gap * (light * 0.36 + vec3(0.026, 0.026, 0.032));
  col = mix(wax, cut, smoothstep(0.42 - px, 0.42 + px, r));

  // Seen at a low angle the far side is shinier than the near side.
  float far = smoothstep(0.1, 1.0, -xz.y);
  col += vec3(0.05, 0.05, 0.062) * far * far * smoothstep(0.42, 0.5, r);

  // silver rim, brightest far right and lower left
  float rim = smoothstep(0.978, 0.996, r);
  float rimMask = 0.25
    + 0.75 * exp(-pow(angDiff(angle, 8.0) / 38.0, 2.0))
    + 0.65 * exp(-pow(angDiff(angle, 240.0) / 42.0, 2.0));
  col = mix(col, vec3(0.78, 0.76, 0.84) * rimMask, rim * 0.85);
  // The bead on the very edge flashes where the two brightest bands of light reach it.
  float bead = 1.0 - smoothstep(0.0, 0.004 + px, abs(r - 0.991));
  col += bead * (vec3(1.0, 1.0, 0.86) * 0.9 * exp(-pow(angDiff(angle, 316.0) / 13.0, 2.0))
    + vec3(0.95, 0.95, 1.0) * 0.6 * exp(-pow(angDiff(angle, 238.0) / 16.0, 2.0))
    + vec3(1.0, 0.86, 0.68) * 0.4 * exp(-pow(angDiff(angle, 62.0) / 14.0, 2.0)));

  // keep blacks black
  col = max(col, vec3(0.0));

  gl_FragColor = vec4(col, uOpacity);
}
`;
