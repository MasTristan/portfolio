// L'avant/après en 3D : l'export brut se couche en lignes de cellules, les anomalies rougissent et tombent,
// puis chaque ligne conservée se dresse en barre de marge. Un seul réglage, de 0 (brut) à 1 (résultat).
import { Camera, Geometry, Mesh, Program, Renderer, Transform } from 'ogl';
import { cinema, plainCube, shadowChunk } from './cinema.js';
import { chamferedCube } from './shapes.js';
import { skyFragment, skyVertex } from './shaders.js';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const vertex = (shadow) => `#version 300 es
precision highp float;
in vec3 position; ${shadow ? 'const vec3 normal = vec3(0.0, 1.0, 0.0);' : 'in vec3 normal;'}
in vec4 raw, bar, line, seed; // line : rang brut, rang final, anomalie, perte
uniform mat4 viewMatrix, projectionMatrix, uLightView;
uniform float uAt, uTilt, uTime; uniform vec2 uGap; // écarts entre lignes, brut puis final
uniform vec2 uRows; // nombre de lignes, brut puis final
out vec3 vNormal, vWorld; out vec4 vLight; out vec3 vState;
mat3 spin(vec3 a) { vec3 s = sin(a), c = cos(a);
  return mat3(c.y*c.z, c.y*s.z, -s.y, s.x*s.y*c.z-c.x*s.z, s.x*s.y*s.z+c.x*c.z, s.x*c.y, c.x*s.y*c.z+s.x*s.z, c.x*s.y*s.z-s.x*c.z, c.x*c.y); }
void main() {
  float late = line.x / uRows.x * 0.10;
  float order = smoothstep(0.02 + late, 0.20 + late, uAt);            // les cellules s'alignent
  float fall = line.z * smoothstep(0.24 + seed.x * 0.14, 0.62 + seed.x * 0.1, uAt);
  float move = smoothstep(0.42, 0.66, uAt);                            // les lignes se regroupent
  float rise = smoothstep(0.52 + seed.y * 0.16 + line.y * 0.012, 0.76 + seed.y * 0.12 + line.y * 0.012, uAt);
  float y0 = ((uRows.x - 1.0) * 0.5 - line.x) * uGap.x, y1 = ((uRows.y - 1.0) * 0.5 - line.y) * uGap.y;
  vec3 a = raw.xyz + (seed.xyz - 0.5) * vec3(0.20, 0.24, 0.85) * (1.0 - order) * (1.0 + line.z);
  float arc = sin(3.14159 * rise) * (1.0 - line.z);
  vec3 p = mix(a, bar.xyz, rise * (1.0 - line.z));
  p.y += line.z > 0.5 ? y0 : mix(y0, y1, move);
  p.z += arc * (0.8 + seed.z * 2.2);
  float size = line.z > 0.5 ? raw.w : mix(raw.w, bar.w, rise);
  mat3 r = spin((seed.xyz - 0.5) * (1.1 * (1.0 - order) + 14.0 * fall) + (seed.zxy - 0.5) * arc * 4.0);
  float c = cos(uTilt), s = sin(uTilt);
  mat3 lay = mat3(1.0, 0.0, 0.0, 0.0, c, -s, 0.0, s, c);
  vec3 world = lay * p;
  world += vec3((seed.y - 0.5) * 3.0 * fall, 1.6 * fall - 19.0 * fall * fall, (0.5 + seed.z) * 5.0 * fall);
  world += lay * r * position * size;
  vNormal = lay * r * normal; vWorld = world; vLight = uLightView * vec4(world, 1.0);
  vState = vec3(line.z * smoothstep(0.08 + late, 0.2 + late, uAt), rise * (1.0 - line.z), line.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;
const fragment = `#version 300 es
precision highp float;
uniform vec3 uTop, uLow, uGlow, uLight, uEye, uRaw, uBad, uGain, uLoss;
in vec3 vNormal, vWorld, vState; in vec4 vLight; out vec4 color;
${shadowChunk}
void main() {
  vec3 base = mix(mix(uRaw, uBad, vState.x), vState.z > 0.5 ? uLoss : uGain, vState.y);
  vec3 n = normalize(vNormal), l = normalize(uLight), v = normalize(uEye - vWorld);
  float lit = shadowAt(vLight, n, l), key = max(dot(n, l), 0.0) * lit;
  vec3 sky = mix(mix(uLow, uTop, n.y * 0.5 + 0.5), vec3(0.6), 0.6);
  vec3 c = base * ((0.22 + sky * 0.55) * (0.6 + 0.4 * lit) + key * (vec3(0.62) + uGlow * 0.4) + 0.25 * max(vState.x, vState.y * vState.z));
  c += pow(max(dot(n, normalize(l + v)), 0.0), 36.0) * lit * 0.5 + pow(1.0 - max(dot(n, v), 0.0), 3.0) * uGlow * 0.3;
  color = vec4(c, 1.0);
}`;
const casting = `#version 300 es
precision highp float; out vec4 color; void main() { color = vec4(1.0); }`;
const back = `#version 300 es
in vec2 position; uniform mat4 uCameraView, uLightView; uniform vec2 uSpan; out vec4 vLight; out vec2 vAt;
void main() { vec4 w = vec4(position * uSpan, -1.35, 1.0); vAt = position; vLight = uLightView * w; gl_Position = uCameraView * w; }`;
const backFragment = `#version 300 es
precision highp float; in vec4 vLight; in vec2 vAt; out vec4 color; uniform float uWall; uniform vec3 uLight;
${shadowChunk}
void main() { color = vec4(0.004, 0.03, 0.05, (1.0 - shadowAt(vLight, vec3(0.0, 0.0, 1.0), normalize(uLight))) * uWall); }`;

export function start(host, rows) {
  const phone = Math.min(innerWidth, innerHeight) < 600;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.createElement('canvas');
  let dpr = Math.min(devicePixelRatio || 1, phone ? 2 : 1.75);
  const renderer = new Renderer({ canvas, antialias: false, dpr, powerPreference: 'high-performance' });
  const { gl } = renderer;
  if (!renderer.isWebgl2) throw new Error('webgl2');
  const film = cinema(renderer, { phone });
  const camera = new Camera(gl, { fov: 26, near: 8, far: 90 });
  const scene = new Transform();
  const casters = new Transform();

  const kept = rows.map((r, i) => ({ ...r, i })).filter((r) => r.kept).sort((a, b) => b.margin - a.margin);
  const rank = new Map(kept.map((r, k) => [r.i, k]));
  const each = phone ? 176 : 280;
  const count = rows.length * each;
  const field = () => new Float32Array(count * 4);
  const [raw, bar, line, seed] = [field(), field(), field(), field()];
  let n = 1;
  for (let i = 0; i < count * 4; i++) { n = (n * 16807) % 2147483647; seed[i] = n / 2147483647; }

  const colors = { uTop: '#03101a', uMid: '#07293a', uLow: '#0c4757', uGlow: '#23808a' };
  const shared = Object.fromEntries(Object.entries(colors).map(([k, v]) => [k, { value: rgb(v) }]));
  const time = { value: 0 };
  const plane = new Geometry(gl, { position: { size: 2, data: new Float32Array([-1, -1, 1, 1, 1, -1, -1, -1, -1, 1, 1, 1]) } });
  const sky = new Program(gl, { vertex: skyVertex, fragment: skyFragment, cullFace: null, depthTest: false, depthWrite: false, uniforms: { ...shared, uTime: time, uSun: { value: [0.62, 0.1, 0.5] }, uAspect: { value: 1 } } });
  const skyMesh = new Mesh(gl, { geometry: plane, program: sky, frustumCulled: false });
  skyMesh.renderOrder = -1;
  skyMesh.setParent(scene);

  const uniforms = {
    ...shared, uTime: time, uAt: { value: 0 }, uTilt: { value: 0 }, uGap: { value: [1, 1.4] }, uRows: { value: [rows.length, kept.length] },
    uLight: { value: [-4, 6, 9] }, uEye: { value: [0, 0, 0] }, uRaw: { value: rgb('#7fa6b3') }, uBad: { value: rgb('#ff5a36') }, uGain: { value: rgb('#7fe0e2') }, uLoss: { value: rgb('#ff5a36') }, ...film.shade,
  };
  const cube = chamferedCube();
  const per = (data) => ({ instanced: 1, size: 4, data });
  const geometry = new Geometry(gl, { position: { size: 3, data: cube.position }, normal: { size: 3, data: cube.normal }, raw: per(raw), bar: per(bar), line: per(line), seed: per(seed) });
  const { position, normal, ...cells } = geometry.attributes;
  new Mesh(gl, { geometry, program: new Program(gl, { vertex: vertex(false), fragment, uniforms }), frustumCulled: false }).setParent(scene);
  const { uShadowMap, uShadowOn, ...own } = uniforms;
  new Mesh(gl, { geometry: new Geometry(gl, { position: { size: 3, data: plainCube() }, ...cells }), program: new Program(gl, { vertex: vertex(true), fragment: casting, cullFace: null, uniforms: { ...own } }), frustumCulled: false }).setParent(casters);
  // Mur du fond : il reçoit l'ombre des barres une fois dressées.
  const wall = { uCameraView: { value: camera.projectionViewMatrix }, uSpan: { value: [20, 12] }, uWall: { value: 0 }, uLight: uniforms.uLight, ...film.shade };
  new Mesh(gl, { geometry: plane, program: new Program(gl, { vertex: back, fragment: backFragment, transparent: true, depthWrite: false, cullFace: null, uniforms: wall }), frustumCulled: false }).setParent(scene);

  const labels = rows.map((r) => {
    const el = document.createElement('div');
    el.className = r.kept ? 'sheet-row' : 'sheet-row bad';
    const parts = (r.kept ? [['before', r.raw], ['after', r.name], ['amount', r.text]] : [['before', r.raw], ['note', r.text]]).map(([name, text]) => {
      const span = document.createElement('span');
      span.className = name;
      span.textContent = text;
      el.append(span);
      return span;
    });
    host.append(el);
    return { el, parts };
  });
  host.prepend(canvas);

  let half = [1, 1];
  let size = [1, 1];
  const layout = () => {
    const { clientWidth: w, clientHeight: h } = host;
    size = [w, h];
    renderer.dpr = dpr;
    renderer.setSize(w, h);
    canvas.style.width = canvas.style.height = '';
    film.resize(canvas.width, canvas.height);
    camera.perspective({ aspect: w / h });
    sky.uniforms.uAspect.value = w / h;
    // Hauteur visible : les lignes brutes, leurs marges et la place du curseur.
    half = [((rows.length + 3.4) / 2) * (w / h), (rows.length + 3.4) / 2];
    const narrow = w < 600;
    host.classList.toggle('narrow', narrow); // la mise en page des étiquettes suit le même seuil
    // Sur téléphone, le nom passe au-dessus de sa barre, qui prend toute la largeur.
    const across = (f) => half[0] * (2 * f - 1);
    const [rawLeft, rawRight] = [across(narrow ? 0.44 : 0.38), across(narrow ? 0.92 : w < 1100 ? 0.74 : 0.82)];
    const [left, barRight] = [across(narrow ? 0.05 : 0.38), across(narrow ? 0.7 : 0.84)];
    const [most, least] = [Math.max(...kept.map((r) => r.margin), 0), Math.min(...kept.map((r) => r.margin), 0)];
    const unit = (barRight - left) / (most - least);
    const zero = left - least * unit;
    const section = 3; // trois cellules de haut, trois de profondeur
    const pitch = narrow ? 0.2 : 0.3;
    const longest = Math.floor(each / section ** 2);
    const along = Math.max(pitch * 0.9, (Math.max(most, -least) * unit) / longest);
    const columns = Math.floor(each / 4);
    const spread = (rawRight - rawLeft) / columns;
    rows.forEach((r, i) => {
      const length = r.kept ? Math.max(1, Math.round((Math.abs(r.margin) * unit) / along)) : 0;
      for (let k = 0; k < each; k++) {
        const at = (i * each + k) * 4;
        // Une colonne par caractère de la ligne exportée : une espace laisse un vide.
        const col = Math.floor(k / 4);
        const char = r.raw[Math.floor((col / columns) * r.raw.length)] ?? ' ';
        raw.set([rawLeft + (col + 0.5) * spread, ((k & 1) - 0.5) * 0.3, ((k >> 1 & 1) - 0.5) * 0.3, char === ' ' || char === ';' ? 0 : Math.min(0.135, spread * 0.46)], at);
        const [y, z, x] = [k % section, Math.floor(k / section) % section, Math.floor(k / section ** 2)];
        const side = r.margin < 0 ? -1 : 1;
        bar.set([zero + side * (Math.min(x, length - 1) + 0.5) * along, (y - 1) * pitch - (narrow ? 0.34 : 0), (z - 1) * pitch, x < length ? pitch * 0.477 : 0], at);
        line.set([i, rank.get(i) ?? 0, r.kept ? 0 : 1, r.margin < 0 ? 1 : 0], at);
      }
    });
    for (const a of [raw, bar, line]) Object.values(cells).find((c) => c.data === a).needsUpdate = true;
    uniforms.uGap.value = [1, (rows.length - 1) / Math.max(1, kept.length - 1) * 0.94];
  };

  let at = 0;
  let goal = 0;
  let sway = [0, 0];
  let aim = [0, 0];
  const point = [0, 0, 0, 1];
  const draw = () => {
    uniforms.uAt.value = at;
    const tilt = -0.86 * (1 - smooth(0.3, 0.72, at));
    uniforms.uTilt.value = tilt;
    wall.uWall.value = 0.7 * smooth(0.62, 0.95, at);
    const distance = half[1] / Math.tan((camera.fov * Math.PI) / 360);
    const drop = 0.75; // la place du curseur, en bas
    const turn = smooth(0.4, 0.9, at);
    camera.position.set(sway[0] * 1.6 - 3.2 * turn, sway[1] * 1.1 - drop + 2.6 * turn, distance);
    camera.lookAt([0, -drop, 0]);
    camera.updateMatrixWorld();
    uniforms.uEye.value = [...camera.position];
    film.render({ scene, casters, camera, light: uniforms.uLight.value, reach: Math.min(16, Math.max(half[0], 9)), focus: distance, aperture: 1.9 * (1 - smooth(0.4, 0.75, at)), bloom: 0.45 });

    // Les textes suivent leurs lignes, projetées avec le même cadrage.
    const m = camera.projectionViewMatrix;
    const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
    const move = smooth(0.42, 0.66, at);
    const { uGap: { value: gap } } = uniforms;
    labels.forEach(({ el, parts }, i) => {
      const y0 = ((rows.length - 1) / 2 - i) * gap[0];
      const y = rows[i].kept ? y0 + (((kept.length - 1) / 2 - rank.get(i)) * gap[1] - y0) * move : y0;
      [point[1], point[2]] = [y * c, -y * s];
      const clip = [1, 3].map((k) => m[k + 4] * point[1] + m[k + 8] * point[2] + m[k + 12]);
      el.style.transform = `translateY(${((1 - clip[0] / clip[1]) / 2) * size[1]}px)`;
      const gone = smooth(0.24, 0.42, at);
      const shown = smooth(0.62, 0.8, at);
      const [first, ...rest] = parts;
      first.style.opacity = rows[i].kept ? 1 - smooth(0.36, 0.52, at) : 1 - gone;
      rest.forEach((p) => { p.style.opacity = rows[i].kept ? shown : smooth(0.1, 0.18, at) * (1 - smooth(0.36, 0.5, at)); });
    });
  };

  let visible = true;
  let last = 0;
  let slow = 0;
  let frames = 0;
  const loop = (now) => {
    requestAnimationFrame(loop);
    const span = now - last;
    last = now;
    if (!visible || document.hidden) return;
    if (span < 250 && ++frames > 20) {
      slow = slow * 0.95 + span * 0.05;
      if (frames > 70 && slow > 30) {
        frames = slow = 0;
        if (dpr > 1) { dpr = 1; layout(); } else if (film.lens) film.lens = false; else film.shadows = false;
      }
    }
    const dt = Math.min(0.05, span / 1000);
    time.value += dt;
    const k = 1 - Math.exp(-dt * 9);
    at += (goal - at) * k;
    sway = sway.map((v, i) => v + (aim[i] - v) * k * 0.4);
    draw();
  };
  layout();
  new ResizeObserver(() => { layout(); draw(); }).observe(host);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(host);
  if (!still) {
    host.parentElement.addEventListener('pointermove', (e) => {
      const box = host.getBoundingClientRect();
      aim = [((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2];
    }, { passive: true });
    requestAnimationFrame(loop);
  }
  return { set(v) { goal = v; if (still) { at = v; draw(); } } };
}
