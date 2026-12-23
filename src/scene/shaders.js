import { shadowChunk } from './cinema.js';

export const skyVertex = `#version 300 es
in vec2 position; out vec2 vUv;
void main() { vUv = position * 0.5 + 0.5; gl_Position = vec4(position, 1.0, 1.0); }`;

export const skyFragment = `#version 300 es
precision highp float;
uniform vec3 uTop, uMid, uLow, uGlow;
uniform vec3 uSun; // x, y, force
uniform float uAspect, uTime;
in vec2 vUv; out vec4 color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float y = vUv.y + (noise(vec2(vUv.x * 1.6 + uTime * 0.02, vUv.y * 2.2 - uTime * 0.015)) - 0.5) * 0.22;
  vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.46, y));
  c = mix(c, uTop, smoothstep(0.36, 1.0, y));
  vec2 d = (vUv - uSun.xy) * vec2(uAspect, 1.0);
  c += uGlow * uSun.z * (exp(-dot(d, d) * 5.0) * 0.55 + exp(-length(d) * 2.4) * 0.35);
  color = vec4(c + (hash(vUv * 913.0 + fract(uTime)) - 0.5) * 0.018, 1.0); // le grain évite les bandes du dégradé
}`;

export const cellVertex = `#version 300 es
precision highp float;
in vec3 position, normal;
in vec4 a0, a1, a2, a3, a4, a5, flags, seed, tag;
uniform mat4 viewMatrix, projectionMatrix;
uniform float uState, uTime, uMotion, uQuiet, uLift;
uniform vec2 uShift, uTitle; // uTitle : haut du titre à l'écran, puis 1 s'il est à gauche
uniform vec3 uMouse;
uniform mat4 uCameraView, uLightView; // la passe d'ombre a besoin du cadrage réel
uniform float uKind, uCast; // composition d'ouverture : 0 nuage, 1 Bâle, 2 scoring ; 1 pendant la passe d'ombre
uniform vec2 uKnob; // réglage du visiteur
uniform vec3 uTint[5];
out vec3 vNormal, vWorld; out vec4 vFlags, vLight, vTint; out float vDepth, vMix, vWave;

vec4 shape(int i) { return i == 0 ? a0 : i == 1 ? a1 : i == 2 ? a2 : i == 3 ? a3 : i == 4 ? a4 : a5; }
mat3 spin(vec3 a) { vec3 s = sin(a), c = cos(a);
  return mat3(c.y*c.z, c.y*s.z, -s.y, s.x*s.y*c.z-c.x*s.z, s.x*s.y*s.z+c.x*c.z, s.x*c.y, c.x*s.y*c.z+s.x*s.z, c.x*s.y*s.z-s.x*c.z, c.x*c.y); }

// Mouvement propre à chaque forme.
vec4 live(int i, out float wave) {
  vec4 p = shape(i); wave = 0.0;
  if (i == 0 && uKind > 1.5) {
    // Un dossier par cellule. tag : probabilité de défaut, départ, vitesse.
    float s = fract(tag.y + uTime * tag.z);
    float way = smoothstep(uKnob.x - 0.004, uKnob.x + 0.004, tag.x) + smoothstep(uKnob.y - 0.004, uKnob.y + 0.004, tag.x);
    float gate = smoothstep(0.30, 0.46, s), split = smoothstep(0.44, 0.80, s);
    vec2 cloud = p.yz * mix(1.0, 0.20, gate) + sin(uTime * 0.5 + seed.xy * 6.28) * 0.14 * (1.0 - gate);
    vec2 lane = vec2((1.0 - way) * 2.35, (way - 1.0) * 0.5) + p.yz * vec2(0.24, 0.42);
    p.xyz = vec3((s - 0.5) * 11.5, mix(cloud, lane, split));
    p.w *= smoothstep(0.0, 0.07, s) * smoothstep(1.0, 0.93, s);
    wave = exp(-pow((s - 0.46) * 26.0, 2.0)) * 0.7;
  } else if (i == 0 && uKind > 0.5) {
    // Une cellule par contrat. tag : segment, pondération. La hauteur suit le montant affiché.
    p.y = (p.y + 2.0) * mix(1.0, tag.y, uKnob.x) - 2.0;
    p.y += pow(1.0 - clamp(uTime * 0.75 - seed.x * 0.8 - (p.y + 2.0) * 0.10, 0.0, 1.0), 3.0) * 9.0 * uMotion;
    float a = sin(uTime * 0.16) * 0.16;
    p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz;
  } else if (i == 0) {
    float a = uTime * (0.10 + 0.35 / (1.0 + length(p.xz)));
    p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz;
    p.y += sin(uTime * 0.6 + seed.x * 6.28) * 0.18;
  } else if (i == 1) {
    float front = mod(uTime * 2.4, 19.0) - 9.5;
    wave = exp(-pow(p.x + p.z * 0.35 - front, 2.0) * 1.3);
    p.y += wave * 0.55 + sin(p.x * 0.7 + uTime * 0.7) * cos(p.z * 0.8 - uTime * 0.5) * 0.14;
  } else if (i == 2) {
    if (p.w > 0.05) p.y *= 1.0 + sin(uTime * 0.8 + p.x * 1.4) * 0.018;
  } else if (i == 3) {
    p.y += sin(p.x * 1.1 - uTime * 0.7) * 0.10 * (1.0 + flags.y * 1.6);
  } else if (i == 4) {
    p.y += sin(p.x * 0.5 + uTime * 0.6) * 0.28 + cos(p.z * 0.9 + uTime * 0.4) * 0.22;
  } else {
    if (p.w > 0.05 && length(p.xyz) < 2.6) p.xyz *= 1.0 + sin(uTime * 0.9 + p.y * 2.5) * 0.025;
    float a = uTime * 0.12;
    p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz;
  }
  return p;
}

void main() {
  int i = int(min(floor(uState), 4.0));
  float f = clamp(uState - float(i), 0.0, 1.0);
  float e = smoothstep(seed.x * 0.45, seed.x * 0.45 + 0.55, f); // départs décalés
  float w0, w1;
  vec4 A = live(i, w0), B = live(i + 1, w1);
  vec4 p = mix(A, B, e);
  float arc = sin(3.14159 * e) * uMotion;
  p.xyz += arc * (seed.yzw - 0.5) * vec3(3.2, 3.6, 3.2);
  p.w *= 1.0 + arc * 0.25;
  vWave = mix(w0, w1, e);

  float disorder = i == 0 ? 1.0 - e : 0.0;
  vec3 box = vec3(1.0);
  vTint = vec4(0.0);
  if (i == 0 && uKind > 1.5) {
    float s = fract(tag.y + uTime * tag.z);
    float way = smoothstep(uKnob.x - 0.004, uKnob.x + 0.004, tag.x) + smoothstep(uKnob.y - 0.004, uKnob.y + 0.004, tag.x);
    disorder *= 1.0 - smoothstep(0.32, 0.5, s);
    vTint = vec4(way < 0.5 ? uTint[0] : way < 1.5 ? uTint[1] : uTint[2], smoothstep(0.42, 0.52, s) * (1.0 - e));
  } else if (i == 0 && uKind > 0.5) {
    disorder = 0.0;
    box.y = mix(1.0, tag.y, uKnob.x * (1.0 - e));
    vTint = vec4(uTint[int(tag.x)], 1.0 - e);
  }
  mat3 r = spin((seed.yzw * 6.28 + uTime * (seed.yzw - 0.5) * 1.6) * disorder + arc * (seed.wyz * 5.0));
  vec3 world = p.xyz;
  vec2 away = world.xy - uMouse.xy;
  world.xy += normalize(away + 0.0001) * exp(-dot(away, away) * 1.1) * uMouse.z * 0.75;
  // Derrière le titre, les cellules se réduisent à une poussière.
  vec4 at = uCameraView * vec4(world, 1.0);
  vec2 screen = at.xy / max(at.w, 0.1) + uShift - vec2(0.0, uLift);
  float above = screen.y - uTitle.x;
  float calm = uTitle.y > 0.5 ? smoothstep(0.32, 0.68, screen.x + max(above, 0.0) * 1.1) : smoothstep(0.0, 0.2, above);
  p.w = mix(p.w, min(p.w, mix(0.006, 0.0095, uTitle.y)) + p.w * calm, uQuiet);
  world += r * (position * box) * p.w;

  vec4 view = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * view;
  gl_Position.xy += uShift * gl_Position.w * (1.0 - uCast);
  vLight = uLightView * vec4(world, 1.0);
  vNormal = r * normal; vWorld = world; vDepth = -view.z; vFlags = flags; vMix = float(i) + e;
}`;

export const cellFragment = `#version 300 es
precision highp float;
uniform vec3 uBase[6], uAccent[6];
uniform vec3 uTop, uMid, uLow, uGlow, uLight, uEye;
uniform float uReach;
in vec3 vNormal, vWorld; in vec4 vFlags, vLight, vTint; in float vDepth, vMix, vWave;
out vec4 color;
${shadowChunk}
float accent(int i) { return i == 0 ? vFlags.w : i == 2 ? vFlags.x : i == 3 ? vFlags.y : i == 5 ? vFlags.z * 0.8 : 0.0; }
vec3 paint(int i) { return mix(uBase[i], uAccent[i], accent(i)); }
void main() {
  int i = int(min(floor(vMix), 4.0)); float f = clamp(vMix - float(i), 0.0, 1.0);
  vec3 base = mix(paint(i), paint(i + 1), f) * (1.0 + (vFlags.z - 0.5) * (i == 2 || (i == 1 && f > 0.5) ? 0.08 : 0.3));
  base = mix(base, vTint.rgb * (0.9 + vFlags.z * 0.2), vTint.a);
  float hot = (1.0 - vTint.a) * mix(accent(i), accent(i + 1), f);
  vec3 n = normalize(vNormal), l = normalize(uLight), v = normalize(uEye - vWorld);
  float lit = shadowAt(vLight, n, l);
  float key = max(dot(n, l), 0.0) * lit;
  vec3 sky = mix(uLow, uTop, n.y * 0.5 + 0.5);
  sky = mix(sky, vec3(0.62), vTint.a * 0.75); // les couleurs qui portent un sens ne prennent pas celle du ciel
  float spec = pow(max(dot(n, normalize(l + v)), 0.0), 38.0);
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  vec3 c = base * ((0.24 + sky * 0.6) * (0.62 + 0.38 * lit) + key * (vec3(0.62) + uGlow * 0.4));
  c += spec * lit * 0.8 * (uGlow * 0.6 + 0.4) + rim * uGlow * 0.32;
  c += base * hot * 0.22 + vWave * uGlow * 1.0;
  float fog = smoothstep(12.0 * uReach, 27.0 * uReach, vDepth);
  color = vec4(mix(c, uMid, fog), 1.0);
}`;

export const castVertex = cellVertex.replace('in vec3 position, normal;', 'in vec3 position; const vec3 normal = vec3(0.0, 1.0, 0.0);');
export const castFragment = `#version 300 es
precision highp float; out vec4 color; void main() { color = vec4(1.0); }`;

/** Sol invisible : seule l'ombre des piles s'y voit. */
export const floorVertex = `#version 300 es
in vec2 position; uniform mat4 uCameraView, uLightView; uniform vec2 uShift; uniform float uFloor;
out vec4 vLight; out vec2 vAt;
void main() { vec4 w = vec4(position.x * 9.0, uFloor, position.y * 9.0, 1.0); vAt = position;
  vLight = uLightView * w; gl_Position = uCameraView * w; gl_Position.xy += uShift * gl_Position.w; }`;
export const floorFragment = `#version 300 es
precision highp float; in vec4 vLight; in vec2 vAt; out vec4 color; uniform float uDark; uniform vec3 uLight;
${shadowChunk}
void main() { float lit = shadowAt(vLight, vec3(0.0, 1.0, 0.0), normalize(uLight));
  color = vec4(vec3(0.004, 0.03, 0.05), (1.0 - lit) * uDark * smoothstep(1.0, 0.45, length(vAt))); }`;
