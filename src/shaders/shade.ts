/*
  Shadows of the record scene. One soft lamp stands behind the record and to the left, so everything
  falls forward and to the right. The arm and the spindle never move, so their shadows are worked out
  from their shape: sharp where a part nearly touches, softer the higher it is. That is done once, into two
  small pictures that lie on the record and under it, so a frame costs no more than drawing a picture.
*/
const shape = /* glsl */ `
#define PARTS 9
uniform vec4 uFrom[PARTS]; // x, height, z, half the width
uniform vec4 uTo[PARTS];
varying vec2 vUv;

const vec2 LAMP = vec2(0.42, 0.62); // how far a shadow moves for each unit of height

/** How much of the lamp the arm and the spindle hide from a point on a surface that lies at this height. */
float thrown(vec2 p, float floorY) {
  float dark = 0.0;
  for (int i = 0; i < PARTS; i++) {
    vec4 f = uFrom[i], t = uTo[i];
    float hf = f.y - floorY, ht = t.y - floorY;
    vec2 a = f.xz + LAMP * hf, b = t.xz + LAMP * ht, ab = b - a;
    float k = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    float wide = mix(f.w, t.w, k), soft = 0.006 + 0.26 * mix(hf, ht, k), d = length(p - a - ab * k);
    dark = max(dark, (1.0 - smoothstep(wide - soft, wide + soft, d)) * min(1.0, 0.35 + wide / (wide + soft)));
  }
  return dark;
}
`;

/** The floor's piece, in units of the record's radius: its size and its middle. */
export const FLOOR = { w: 4.6, d: 5.2, x: 0.04, z: -0.75, y: -0.17 };

export const bakeVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Shows a finished picture. Light is kept four times too bright in it, so its soft end has enough steps. */
export const shadeVert = /* glsl */ `
varying vec2 vUv;
varying vec4 vClip;
void main() { vUv = uv; vClip = gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
export const shadeFrag = /* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity;
uniform float uLight;
varying vec2 vUv;
varying vec4 vClip;
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5; }
void main() {
  vec4 c = texture2D(uMap, vUv);
  vec3 light = c.rgb * uLight;
  light = max(light + grain(gl_FragCoord.xy) / 255.0 * step(0.003, light.b), 0.0);
  // Round, and gone before the canvas ends, so no straight edge ever shows. The record itself lies well inside.
  vec2 at = vClip.xy / vClip.w;
  float inside = uLight < 1.0 ? 1.0 - smoothstep(0.42, 0.99, length(vec2(at.x, at.y + 0.05))) : 1.0;
  gl_FragColor = vec4(light, max(c.a, max(light.r, max(light.g, light.b)))) * uOpacity * inside;
}
`;

/** Lies on the record: the shadow of the arm and the spindle, and the lamp on the paper label. */
export const onDiscFrag = /* glsl */ `
${shape}
void main() {
  vec2 p = vec2(vUv.x * 2.0 - 1.0, 1.0 - vUv.y * 2.0);
  float r = length(p);
  float dark = thrown(p, 0.0) * 0.86;

  // The label is a separate piece of paper: a pressed ring inside it, and a thin lit edge towards the lamp.
  float away = dot(p / max(r, 0.001), normalize(LAMP)), px = fwidth(r);
  float paper = 1.0 - smoothstep(0.329 - px, 0.329 + px, r);
  dark = max(dark, 0.34 * (1.0 - smoothstep(0.0, 0.05, abs(r - 0.35))) * (0.55 + 0.45 * away));
  dark = max(dark, paper * 0.3 * smoothstep(-0.3, 1.0, away) * smoothstep(0.1, 0.33, r));
  dark = max(dark, 0.5 * (1.0 - smoothstep(0.02, 0.05, r)));

  float sheen = paper * 0.2 * exp(-dot(p - vec2(-0.1, -0.17), p - vec2(-0.1, -0.17)) / 0.022);
  float edge = 0.55 * (1.0 - smoothstep(0.0, 0.0035 + px, abs(r - 0.328))) * smoothstep(0.1, 0.95, -away);
  float lit = (sheen + edge) * (1.0 - dark);
  gl_FragColor = vec4(vec3(1.0, 0.99, 0.92) * lit, lit + dark * (1.0 - lit));
}
`;

/** Lies under the record: a faint pool of light, without which a shadow on black can't be seen, and the shadow in it. */
export const onFloorFrag = /* glsl */ `
${shape}
void main() {
  vec2 p = vec2((vUv.x - 0.5) * ${FLOOR.w.toFixed(2)} + ${FLOOR.x.toFixed(2)}, (0.5 - vUv.y) * ${FLOOR.d.toFixed(2)} + ${FLOOR.z.toFixed(2)});
  float up = ${(-FLOOR.y).toFixed(2)};
  float d = length(p - LAMP * up) - 1.0;
  float full = 1.0 - smoothstep(-0.09, 0.075, d);
  float around = 0.62 * exp(-max(d, 0.0) / 0.17);
  float dark = max(max(full, around), thrown(p, -up) * 0.8);

  vec2 q = (p - vec2(0.12, 0.22)) / vec2(1.25, 1.2);
  float pool = 0.21 * exp(-dot(q, q) * 0.62);
  // What the bright side of the record throws back on the floor.
  vec2 y = p - vec2(0.84, 0.74);
  float warm = 0.05 * exp(-dot(y, y) / 0.13);

  float lit = pool * (1.0 - dark);
  vec3 light = vec3(0.80, 0.80, 0.90) * lit + vec3(0.92, 0.98, 0.26) * warm;
  float a = lit + warm;
  float shadow = dark * 0.9;
  gl_FragColor = vec4(light * 4.0, a + shadow * (1.0 - a));
}
`;
