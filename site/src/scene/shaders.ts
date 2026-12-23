/** All light in the page comes from the top left. The hand, the balls and the soft shapes share these lines. */
const LIGHT = /* glsl */ `
const vec3 KEY = normalize(vec3(-0.5, 0.74, 0.62));
const vec3 FILL = normalize(vec3(0.85, -0.35, 0.4));
float sq(float v) { return v * v; }
/* A window reflected in something wet: soft edges, and brighter toward the light. */
float window(vec3 r, vec3 dir, vec2 size, float soft) {
  vec3 side = normalize(cross(vec3(0., 1., 0.), dir));
  vec3 up = cross(dir, side);
  vec2 q = abs(vec2(dot(r, side), dot(r, up))) / max(dot(r, dir), 0.001) - size;
  return dot(r, dir) > 0. ? 1. - smoothstep(-soft, soft, max(q.x, q.y)) : 0.;
}
`

export const HAND_VERT = /* glsl */ `#version 300 es
in vec2 corner;
uniform vec4 box;      /* x0, y0, x1, y1 in palms */
uniform vec2 origin;   /* where the wrist is, in pixels */
uniform float palm;    /* pixels in one palm */
uniform vec2 view;
out vec2 at;
void main() {
  at = mix(box.xy, box.zw, corner);
  vec2 px = origin + vec2(at.x, -at.y) * palm;
  gl_Position = vec4(px / view * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`

/** The hand is a distance field: 21 rounded bones that melt into each other. Rays go straight into the page. */
export const HAND_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 at;
out vec4 color;
uniform vec3 j[21];
uniform float palm;
uniform vec3 top, low, glow, ink, tips;
uniform float wobble, time, mark, fat;
${LIGHT}
float bone(vec3 p, vec3 a, vec3 b, float ra, float rb) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.);
  return length(pa - ba * h) - mix(ra, rb, h) * fat;
}
float melt(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.) / k;
  return min(a, b) - h * h * k * 0.25;
}
float map(vec3 p) {
  p += wobble * 0.035 * vec3(sin(p.y * 5. + time * 9.), sin(p.x * 5. + time * 8.), 0.);
  vec3 w = (j[17] - j[5]) * 0.2;
  float d = bone(p, j[0] - w, j[5], 0.27, 0.19);
  d = melt(d, bone(p, j[0] - w * 0.3, j[9], 0.28, 0.19), 0.16);
  d = melt(d, bone(p, j[0] + w * 0.5, j[13], 0.28, 0.185), 0.16);
  d = melt(d, bone(p, j[0] + w, j[17], 0.27, 0.175), 0.16);
  d = melt(d, bone(p, j[5], j[17], 0.18, 0.17), 0.14);
  float t = bone(p, mix(j[0], j[1], 0.2), j[1], 0.23, 0.215);
  t = min(t, bone(p, j[1], j[2], 0.215, 0.205));
  t = min(t, bone(p, j[2], j[3], 0.205, 0.192));
  t = min(t, bone(p, j[3], j[4], 0.192, 0.178));
  d = melt(d, t, 0.15);
  for (int f = 5; f < 21; f += 4) {
    float g = bone(p, j[f], j[f + 1], 0.186, 0.18);
    g = min(g, bone(p, j[f + 1], j[f + 2], 0.18, 0.172));
    g = min(g, bone(p, j[f + 2], j[f + 3], 0.172, 0.162));
    d = melt(d, g, 0.085);
  }
  return d;
}
float side(vec2 p, vec2 a, vec2 b, inout float s) {
  vec2 e = b - a, w = p - a;
  vec2 q = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.);
  bvec3 c = bvec3(p.y >= a.y, p.y < b.y, e.x * w.y > e.y * w.x);
  if (all(c) || all(not(c))) s = -s;
  return dot(q, q);
}
/* The mouse pointer from the icon, pressed into the palm. */
float pointer(vec2 p) {
  vec2 v[7] = vec2[7](vec2(0., 0.), vec2(0., -.82), vec2(.2, -.63), vec2(.33, -.93), vec2(.49, -.86), vec2(.36, -.57), vec2(.64, -.57));
  float s = 1., d = 1e5;
  for (int i = 0, k = 6; i < 7; k = i, i++) d = min(d, side(p, v[i], v[k], s));
  return s * sqrt(d);
}
void main() {
  vec3 ro = vec3(at, 1.9);
  float t = 0., d = 1., near = 1e5;
  bool hit = false;
  for (int i = 0; i < 40; i++) {
    d = map(ro - vec3(0., 0., t));
    near = min(near, d);
    if (d < 0.004) { hit = true; break; }
    t += d * 0.93;
    if (t > 3.6) break;
  }
  float px = 1.2 / palm;
  if (!hit && near > px * 1.5) discard;
  vec3 p = ro - vec3(0., 0., min(t, 3.6));
  vec2 e = vec2(0.012, -0.012);
  vec3 n = normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));

  /* Inside of the palm, for the pressed pointer. */
  vec3 across = normalize(j[17] - j[5]), along = normalize(j[9] - j[0]);
  along = normalize(along - across * dot(along, across));
  vec3 out3 = cross(across, along);
  vec3 c = (j[0] + j[5] + j[17]) / 3.;
  vec2 q = vec2(dot(p - c, across), dot(p - c, along));
  float stamp = pointer((q - vec2(-0.2, 0.33)) / 0.72) * 0.72 - 0.025;
  float facing = smoothstep(0.35, 0.75, dot(n, out3)) * step(dot(p - c, out3), 0.4) * mark;
  float inside = (1. - smoothstep(-px, px, stamp)) * facing;
  float lip = (1. - smoothstep(0., 0.05, abs(stamp))) * facing;
  n = normalize(n + (across * 0.5 - along * 0.6) * lip * 0.35);

  float lit = dot(n, KEY);
  float wrap = smoothstep(-0.75, 1., lit);
  /* Light that went through: strong where the flesh is thin and on the far side from the light. */
  float thick = clamp(-map(p - n * 0.24 - KEY * 0.05) / 0.22, 0., 1.);
  float edge = 1. - max(n.z, 0.);
  float shade = clamp(map(p + n * 0.22) / 0.22, 0., 1.);
  shade *= mix(0.72, 1., clamp(map(p + KEY * 0.34 + n * 0.04) / 0.28, 0., 1.));
  vec3 body = mix(low, top, clamp(wrap * 0.85 + 0.12, 0., 1.));
  /* The candy fade: cream in the palm, coral at the fingertips. */
  float tip = smoothstep(0.72, 1.75, length(p - c));
  body = mix(body, mix(tips * 0.93, tips + 0.1, wrap), tip * 0.72);
  body = mix(body, glow, (1. - thick) * 0.2 + sq(1. - wrap) * 0.62 + sq(edge) * edge * 0.36);
  body *= mix(vec3(0.80, 0.42, 0.36), vec3(1.), shade * 0.72 + 0.28);
  body = mix(body, ink * (0.8 + 0.35 * wrap), inside);
  vec3 r = reflect(vec3(0., 0., -1.), n);
  float shine = window(r, normalize(vec3(-0.42, 0.66, 0.62)), vec2(0.3, 0.19), 0.09) * 0.78;
  shine += window(r, FILL, vec2(0.16, 0.5), 0.2) * 0.2;
  shine += pow(max(dot(r, KEY), 0.), 18.) * 0.22;
  body += (vec3(1., 0.97, 0.92) - body * 0.4) * shine * (1. - inside * 0.55);
  body += glow * pow(edge, 3.) * 0.35 * max(dot(n, FILL), 0.);
  float a = hit ? 1. : 1. - smoothstep(0., px * 1.5, near);
  color = vec4(body * a, a);
}`

/** Balls: one square each, painted as a wet sphere. */
export const BALL_VERT = /* glsl */ `#version 300 es
in vec2 corner;
in vec4 ball;     /* x, y, radius, how see-through */
in vec4 pull;     /* direction x, y, stretch, blur of the shadow */
in vec3 top;
in vec3 low;
uniform vec2 view;
uniform float shadow;
out vec2 uv;
out vec3 a, b;
out float px, clear;
void main() {
  vec2 c = corner * 2. - 1.;
  uv = c * 1.06;
  vec2 dir = pull.xy, s = vec2(1. + pull.z, 1. / (1. + pull.z));
  vec2 o = uv;
  o = vec2(dot(o, dir), dot(o, vec2(-dir.y, dir.x))) * s;
  o = dir * o.x + vec2(-dir.y, dir.x) * o.y;
  vec2 at = ball.xy + o * ball.z * mix(1., 1.5, shadow) + shadow * vec2(ball.z * 0.16, ball.z * 0.5);
  a = top; b = low; px = 1.4 / max(ball.z, 1.); clear = ball.w;
  gl_Position = vec4(at / view * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`

export const BALL_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv;
in vec3 a, b;
in float px, clear;
out vec4 color;
uniform float shadow;
uniform vec3 deep;
${LIGHT}
void main() {
  float r = length(uv);
  if (shadow > 0.5) {
    float s = sq(1. - smoothstep(0.15, 1., r)) * 0.42 * clear;
    color = vec4(deep * s, s);
    return;
  }
  if (r > 1. + px) discard;
  vec3 n = vec3(uv.x, -uv.y, sqrt(max(0., 1. - r * r)));
  float wrap = smoothstep(-0.8, 1., dot(n, KEY));
  vec3 body = mix(b, a, wrap);
  /* Light gathers on the side away from the lamp, as it does in a gummy sweet. */
  float through = pow(max(dot(normalize(vec3(uv.x, -uv.y, 0.25)), -KEY), 0.), 2.) * smoothstep(0.2, 0.95, r);
  body = mix(body, b * vec3(0.9, 0.62, 0.68), sq(1. - wrap) * 0.55);
  body += a * through * 0.5;
  vec3 ref = reflect(vec3(0., 0., -1.), n);
  float shine = window(ref, normalize(vec3(-0.42, 0.66, 0.62)), vec2(0.32, 0.18), 0.17) * 0.9 + pow(max(dot(ref, KEY), 0.), 20.) * 0.2;
  body += (vec3(1.) - body * 0.35) * shine;
  float al = (1. - smoothstep(1. - px, 1. + px * 0.2, r)) * clear;
  color = vec4(body * al, al);
}`

/** The big soft shapes: a fan of triangles from the middle to a springy edge. `far` is 0 in the middle and 1 at the edge. */
export const BLOB_VERT = /* glsl */ `#version 300 es
in vec2 pos;
in vec3 rim;   /* direction, and how far out */
uniform vec2 view;
out vec3 r;
void main() {
  r = rim;
  gl_Position = vec4(pos / view * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`

export const BLOB_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec3 r;
out vec4 color;
uniform vec3 a, b;
uniform float alpha;
${LIGHT}
void main() {
  float d = clamp(r.z, 0., 1.);
  float px = fwidth(r.z);
  /* Flat on top and round at the edge, like a cushion. */
  float lean = pow(d, 3.2);
  vec3 n = normalize(vec3(r.xy / max(length(r.xy), 0.001) * lean, sqrt(max(0.02, 1. - lean * lean))));
  float wrap = smoothstep(-0.9, 1., dot(n, KEY));
  vec3 body = mix(b, a, wrap);
  body = mix(body, b * vec3(0.86, 0.58, 0.66), sq(1. - wrap) * 0.6);
  body += a * pow(max(dot(n, -KEY), 0.), 2.) * 0.5;
  vec3 ref = reflect(vec3(0., 0., -1.), n);
  float shine = window(ref, normalize(vec3(-0.42, 0.66, 0.62)), vec2(0.4, 0.14), 0.26) * 0.75;
  body += (vec3(1.) - body * 0.4) * shine;
  float al = (1. - smoothstep(1. - px * 1.5, 1., d)) * alpha;
  color = vec4(body * al, al);
}`
