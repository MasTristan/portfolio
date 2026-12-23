// Scène unique du site : les mêmes cellules, du désordre de la nuit au soleil levé.
// Chaque section marquée data-scene="n" demande une forme ; le défilement passe de l'une à l'autre.
import { Camera, Geometry, Mesh, Program, Renderer, Transform } from 'ogl';
import { cinema, plainCube } from './cinema.js';
import { applicants, bars, buildShapes, chamferedCube, portfolio } from './shapes.js';
import { castFragment, castVertex, cellFragment, cellVertex, floorFragment, floorVertex, skyFragment, skyVertex } from './shaders.js';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

// Une heure du jour par forme. Les fonds CSS de secours reprennent ces valeurs (global.css).
const HOURS = [
  { top: '#03101a', mid: '#07293a', low: '#0c4757', glow: '#23808a', sun: [0.74, 0.34, 0.62], base: '#cfe6ea', accent: '#ff5a36', eye: [0, 2.3, 13.5], look: [0, 0, 0] },
  { top: '#06202f', mid: '#12465a', low: '#c4705a', glow: '#ffb08a', sun: [0.7, -0.05, 0.7], base: '#dcecee', accent: '#dcecee', eye: [-1.5, 5.6, 11.5], look: [0, -0.2, 0] },
  { top: '#10293f', mid: '#4a4460', low: '#ff6a45', glow: '#ff9a62', sun: [0.74, 0.02, 0.6], base: '#fbe9d8', accent: '#ff3d1c', eye: [1.6, 1.5, 12.6], look: [0, 0.9, 0] },
  { top: '#f08463', mid: '#ffa873', low: '#ffdba0', glow: '#ffdcae', sun: [0.76, 0.42, 0.2], base: '#0c3a4a', accent: '#fffaf0', eye: [-2.4, 1.6, 13], look: [0, 0.3, 0] },
  { top: '#a9d5ea', mid: '#d8edf4', low: '#fff1de', glow: '#fff6e2', sun: [0.7, 0.6, 0.12], base: '#5fa9cc', accent: '#5fa9cc', eye: [0, 1.2, 13], look: [0, -0.6, 0] },
  { top: '#0b2a3e', mid: '#8a4552', low: '#ff8a54', glow: '#ffb36b', sun: [0.72, 0.5, 1.0], base: '#ff9a4d', accent: '#ffe2a6', eye: [0, 1.7, 13], look: [0, 0, 0] },
].map((h) => ({ ...h, top: rgb(h.top), mid: rgb(h.mid), low: rgb(h.low), glow: rgb(h.glow), base: rgb(h.base), accent: rgb(h.accent) }));

// Cadrage par forme : distance de caméra, puis décalage horizontal et vertical à l'écran.
// Texte à gauche sur grand écran, en bas sur téléphone : la scène occupe la place libre.
const WIDE = [[1.4, 0.47, 0.34], [1.4, 0.56, 0.04], [1.62, 0.47, 0.06], [1.5, 0.52, 0.04], [1.4, 0.47, 0.04], [1.4, 0.47, 0.04]];
const TALL = [[2.1, 0, 0.52], [1.75, 0, 0.42], [2.9, 0, 0.42], [2.7, 0, 0.46], [2.2, 0, 0.5], [2.5, 0, 0.5]];

// Profondeur de champ par forme : généreuse sur le nuage et le soleil, discrète sur les données.
const LENS = [0.95, 0.75, 0.3, 0.6, 0.3, 0.7];
// Force du halo : franche sur le soleil, retenue là où des couleurs portent un sens.
const HALO = [0.7, 0.6, 0.25, 0.35, 0.2, 0.9];

// Ouverture propre à chaque page projet, à la place du nuage de l'accueil.
const KINDS = {
  basel: { kind: 1, eye: [-3.0, 5.2, 12.2], look: [0, 0.1, 0], wide: [1.42, 0.42, 0.2], tall: [2.5, 0, 0.52], lens: 0.35, knob: [0, 0], tint: ['#ffd49a', '#5cc3cc', '#e9f6f8', '#ff5a36', '#ff9d6b'] },
  scoring: { kind: 2, eye: [-2.2, 1.6, 13], look: [0, 0, 0], wide: [1.38, 0.55, 0.28], tall: [2.3, 0, 0.5], lens: 0.6, knob: [0.14, 0.365], tint: ['#5cc3cc', '#ffcf8f', '#ff5a36', '#ffffff', '#ffffff'] },
};

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const ease = (t) => t * t * (3 - 2 * t);

export function start(canvas, values, project) {
  const opening = KINDS[project?.id];
  const hours = opening ? [{ ...HOURS[0], eye: opening.eye, look: opening.look }, ...HOURS.slice(1)] : HOURS;
  const lenses = opening ? [opening.lens, ...LENS.slice(1)] : LENS;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const phone = Math.min(innerWidth, innerHeight) < 600;
  const count = phone ? (opening?.kind === 1 ? 4820 : 2600) : 6400;
  let dpr = Math.min(devicePixelRatio || 1, phone ? 2 : 1.75);

  const renderer = new Renderer({ canvas, antialias: false, dpr, powerPreference: 'high-performance' });
  const { gl } = renderer;
  if (!renderer.isWebgl2) throw new Error('webgl2');
  const camera = new Camera(gl, { fov: 34, near: 4, far: 70 });
  const scene = new Transform();
  const casters = new Transform();
  const film = cinema(renderer, { phone });

  const shared = Object.fromEntries(['uTop', 'uMid', 'uLow', 'uGlow'].map((k) => [k, { value: [0, 0, 0] }]));
  const time = { value: 0 };
  const sky = new Program(gl, { vertex: skyVertex, fragment: skyFragment, depthTest: false, depthWrite: false, uniforms: { ...shared, uTime: time, uSun: { value: [0, 0, 0] }, uAspect: { value: 1 } } });
  const skyMesh = new Mesh(gl, { geometry: new Geometry(gl, { position: { size: 2, data: new Float32Array([-1, -1, 3, -1, -1, 3]) } }), program: sky, frustumCulled: false });
  skyMesh.renderOrder = -1;
  skyMesh.setParent(scene);

  const { shapes, flags, seeds, tags } = buildShapes(count, values);
  if (opening?.kind === 1) portfolio(shapes[0], tags, project.data);
  if (opening?.kind === 2) applicants(shapes[0], tags, project.data);
  const cube = chamferedCube();
  const per = (data) => ({ instanced: 1, size: 4, data });
  const cellData = { ...Object.fromEntries(shapes.map((s, i) => [`a${i}`, per(s)])), flags: per(flags), seed: per(seeds), tag: per(tags) };
  const geometry = new Geometry(gl, { position: { size: 3, data: cube.position }, normal: { size: 3, data: cube.normal }, ...cellData });
  // Mêmes cellules, même mémoire : seul le modèle du cube est allégé pour les ombres.
  const castGeometry = new Geometry(gl, { position: { size: 3, data: plainCube() }, ...geometry.attributes });
  const cells = new Program(gl, {
    vertex: cellVertex, fragment: cellFragment,
    uniforms: {
      ...shared, uTime: time, uState: { value: 0 }, uMotion: { value: calm.matches ? 0 : 1 }, uShift: { value: [0, 0] }, uReach: { value: 1 }, uQuiet: { value: 0 }, uLift: { value: 0 }, uTitle: { value: [0, 1] }, uMouse: { value: [0, 0, 0] },
      uBase: { value: HOURS.map((h) => h.base) }, uAccent: { value: HOURS.map((h) => h.accent) },
      uLight: { value: [0, 0, 0] }, uEye: { value: [0, 0, 0] },
      uKind: { value: opening?.kind ?? 0 }, uKnob: { value: [...(opening?.knob ?? [0, 0])] }, uTint: { value: (opening?.tint ?? Array(5).fill('#ffffff')).map(rgb) },
      uCast: { value: 0 }, uCameraView: { value: camera.projectionViewMatrix }, ...film.shade,
    },
  });
  // Les réglages sont partagés ; les matrices de caméra et l'indicateur de passe, non.
  const { uShadowMap, uShadowOn, ...castUniforms } = cells.uniforms;
  const cast = new Program(gl, { vertex: castVertex, fragment: castFragment, cullFace: null, uniforms: { ...castUniforms, uCast: { value: 1 } } });
  new Mesh(gl, { geometry: castGeometry, program: cast, frustumCulled: false }).setParent(casters);
  new Mesh(gl, { geometry, program: cells, frustumCulled: false }).setParent(scene);
  const u = cells.uniforms;
  const floor = opening?.kind === 1 && new Mesh(gl, {
    geometry: new Geometry(gl, { position: { size: 2, data: new Float32Array([-1, -1, 1, 1, 1, -1, -1, -1, -1, 1, 1, 1]) } }), frustumCulled: false,
    program: new Program(gl, { vertex: floorVertex, fragment: floorFragment, transparent: true, depthWrite: false, cullFace: null, uniforms: { uCameraView: u.uCameraView, uLight: u.uLight, uShift: u.uShift, uFloor: { value: -2 }, uDark: { value: 0.8 }, ...film.shade } }),
  });
  if (floor) floor.setParent(scene);

  const root = document.documentElement;
  const sections = [...document.querySelectorAll('[data-scene]')];
  let stops = [];
  let visible = true;
  let quiet = 0;
  let framing = WIDE;
  let target = 0;
  let lift = 0;
  let state = null;
  let knob = [...u.uKnob.value];
  let dirty = false;
  let fixed = null; // forme imposée par une page, sans tenir compte du défilement
  const pointer = { x: 0, y: 0, force: 0, tx: 0, ty: 0, tf: 0 };

  const measure = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    renderer.dpr = dpr;
    renderer.setSize(w, h);
    canvas.style.width = canvas.style.height = '';
    film.resize(gl.canvas.width, gl.canvas.height);
    camera.perspective({ aspect: w / h });
    sky.uniforms.uAspect.value = w / h;
    const wide = w / h > 1.45;
    framing = fixed !== null ? WIDE.map(() => wide ? [1.3, 0.28, -0.12] : [3.2, 0, 0.02]) : wide ? WIDE : TALL.map(([d, ...at]) => [d * Math.min(1, Math.max(0.66, 0.62 / (w / h) + 0.2)), ...at]);
    if (opening && fixed === null) framing = [wide ? opening.wide : [opening.tall[0] * Math.min(1, Math.max(0.66, 0.62 / (w / h) + 0.2)), ...opening.tall.slice(1)], ...framing.slice(1)];
    quiet = fixed === null && !opening ? 1 : 0;
    const title = document.querySelector('[data-scene="0"] h1');
    const top = title ? 1 - (2 * (title.getBoundingClientRect().top + scrollY)) / h : 0;
    u.uTitle.value = [top, wide ? 1 : 0];
    // Sur téléphone, le nuage se centre entre l'en-tête et le titre.
    if (!wide && title && fixed === null) framing[0][2] = (0.84 + top) / 2 + 0.04;
    stops = sections.map((el) => {
      const box = el.getBoundingClientRect();
      return { top: box.top + scrollY, bottom: box.bottom + scrollY, scene: Number(el.dataset.scene) };
    });
  };

  const locate = () => {
    visible = fixed !== null || stops.some((s) => s.bottom > scrollY && s.top < scrollY + innerHeight);
    // La première forme monte avec son titre, pour ne jamais passer derrière lui.
    lift = fixed !== null ? 0 : Math.min(2.6, (scrollY / innerHeight) * 2);
    if (fixed !== null) return (target = fixed);
    const middle = scrollY + innerHeight / 2;
    const centre = (s) => (s.top + s.bottom) / 2;
    const next = stops.findIndex((s) => centre(s) > middle);
    if (next === 0 || !stops.length) target = stops[0]?.scene ?? 0;
    else if (next < 0) target = stops.at(-1).scene;
    else {
      const [a, b] = [stops[next - 1], stops[next]];
      // Le passage se fait autour de la frontière entre deux sections, pas pendant la lecture.
      // Le premier attend que le titre soit sorti de l'écran.
      const span = innerHeight * (next === 1 ? 0.7 : 0.95);
      const edge = (a.bottom + b.top) / 2 + (next === 1 ? innerHeight * 0.22 : 0);
      target = a.scene + (b.scene - a.scene) * ease(Math.min(1, Math.max(0, (middle - edge) / span + 0.5)));
    }
  };

  const draw = () => {
    const i = Math.min(4, Math.floor(state));
    const f = state - i;
    const [a, b] = [hours[i], hours[i + 1]];
    for (const [k, key] of [['uTop', 'top'], ['uMid', 'mid'], ['uLow', 'low'], ['uGlow', 'glow']]) shared[k].value = mix(a[key], b[key], f);
    const sun = mix(a.sun, b.sun, f);
    if (fixed !== null) sun[0] = 0.7;
    sky.uniforms.uSun.value = sun;
    u.uLight.value = [(sun[0] - 0.35) * 5, 1.2 + sun[1] * 5, 3.2];
    u.uState.value = state;
    const [distance, x, y] = mix(framing[i], framing[i + 1], f);
    u.uReach.value = camera.distance = distance;
    u.uLift.value = lift * (1 - ease(Math.min(1, Math.max(0, (state - (stops[0]?.scene ?? 0)) * 1.4 - 0.4))));
    u.uShift.value = [x, y + u.uLift.value];
    u.uQuiet.value = quiet * Math.min(1, Math.max(0, 1.6 - state * 1.9));
    const eye = mix(a.eye, b.eye, f);
    camera.position.set(...[eye[0] + pointer.x * 0.7, eye[1] + pointer.y * 0.45, eye[2]].map((v) => v * camera.distance));
    const look = mix(a.look, b.look, f);
    camera.lookAt(look);
    camera.updateMatrixWorld(); // la passe d'ombre lit ce cadrage
    u.uEye.value = [...camera.position];
    u.uMouse.value = [(pointer.x - u.uShift.value[0]) * 6.4 * camera.distance, (pointer.y - u.uShift.value[1]) * 4 * camera.distance, pointer.force];
    if (floor) floor.visible = state < 0.05;
    film.render({
      scene, casters, camera, light: u.uLight.value, reach: 8.5,
      focus: Math.hypot(...eye.map((v, k) => v * distance - look[k])), aperture: lenses[i] + (lenses[i + 1] - lenses[i]) * f,
      bloom: opening && i === 0 ? 0.35 : HALO[i] + (HALO[i + 1] - HALO[i]) * f,
    });
  };

  let last = 0;
  let drawn = 0;
  let slow = 0;
  let frames = 0;
  const loop = (now) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    const raw = now - last;
    last = now;
    if (!visible || document.hidden) return;
    if (calm.matches) {
      if (state === target && lift === drawn && !dirty) return;
      dirty = false;
      u.uKnob.value = [...knob];
      state = target;
      drawn = lift;
      return draw();
    }
    // Machine lente : on réduit la définition, puis le nombre de cellules.
    if (raw < 250 && ++frames > 20) {
      slow = slow * 0.95 + raw * 0.05;
      if (frames > 90 && slow > 30) {
        frames = slow = 0;
        if (dpr > 1) { dpr = 1; measure(); }
        else if (film.lens) film.lens = false;
        else if (film.shadows) film.shadows = false;
        else if (!opening && geometry.instancedCount > 1500) geometry.setInstancedCount(Math.round(geometry.instancedCount * 0.6));
      }
    }
    time.value += dt;
    const k = 1 - Math.exp(-dt * 7);
    state += (target - state) * k;
    pointer.x += (pointer.tx - pointer.x) * k * 0.6;
    pointer.y += (pointer.ty - pointer.y) * k * 0.6;
    pointer.force += (pointer.tf - pointer.force) * k;
    u.uKnob.value = mix(u.uKnob.value, knob, k * 0.8);
    draw();
  };

  addEventListener('scroll', locate, { passive: true });
  if (matchMedia('(hover: hover)').matches) {
    addEventListener('pointermove', (e) => {
      const box = canvas.getBoundingClientRect();
      pointer.tx = ((e.clientX - box.left) / box.width) * 2 - 1;
      pointer.ty = 1 - ((e.clientY - box.top) / box.height) * 2;
      pointer.tf = 1;
    }, { passive: true });
    root.addEventListener('pointerleave', () => { pointer.tf = 0; });
  }
  const refresh = () => { measure(); locate(); if (state !== null) draw(); };
  new ResizeObserver(refresh).observe(canvas);
  new ResizeObserver(refresh).observe(document.body);
  measure();
  locate();
  state = target;
  draw();
  requestAnimationFrame(loop);

  return {
    /** Réglage d'une page projet : mesure affichée (Bâle) ou seuils de décision (scoring). */
    set(values) { knob = [...values]; dirty = true; },
    /** Montre des valeurs réelles : les cellules se rangent en barres dans l'élément donné. */
    show(host, list) {
      if (canvas.parentElement !== host) host.prepend(canvas);
      bars(shapes[2], flags, count, list);
      geometry.attributes.a2.needsUpdate = geometry.attributes.flags.needsUpdate = true;
      if (fixed === null) { fixed = 2; state = calm.matches ? 2 : 1.05; }
      measure();
      locate();
      draw();
    },
  };
}
