// Rendu commun aux scènes 3D : ombres portées, profondeur de champ et halo des hautes lumières.
import { Camera, Geometry, Mesh, Program, RenderTarget } from 'ogl';

const vertex = `#version 300 es
in vec2 position; out vec2 vUv;
void main() { vUv = position * 0.5 + 0.5; gl_Position = vec4(position, 0.0, 1.0); }`;
const head = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 color;
`;

// Flou de profondeur, en demi-définition. Un point flou déborde sur ses voisins, un point net non.
const lens = `${head}
uniform sampler2D tMap, tDepth;
uniform vec2 uTexel, uClip; // taille d'un point ; plans proche et lointain
uniform float uFocus, uAperture, uRadius;
float z(vec2 uv) { float d = texture(tDepth, uv).r; return uClip.x * uClip.y / (uClip.y - d * (uClip.y - uClip.x)); }
float blur(float d) { return d > uClip.y * 0.98 ? 0.0 : clamp(abs(d - uFocus) / d * uAperture, 0.0, 1.0) * uRadius; }
void main() {
  float here = z(vUv), own = blur(here), most = own, total = 1.0;
  vec3 sum = texture(tMap, vUv).rgb;
  float r = 0.6;
  for (int i = 0; i < 34; i++) {
    float a = float(i) * 2.39996;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * r * uTexel;
    float d = z(uv), b = blur(d);
    if (d > here) b = min(b, own * 2.0);
    float m = smoothstep(r - 0.7, r + 0.7, b);
    sum += mix(sum / total, texture(tMap, uv).rgb, m);
    total += 1.0; most = max(most, b * m);
    r += 0.62 / r * uRadius * 0.16;
  }
  color = vec4(sum / total, smoothstep(0.8, 2.6, most));
}`;

// Seules les cellules brillent : le ciel garde ses couleurs, donc le texte son contraste.
const bright = `${head}
uniform sampler2D tMap, tDepth;
void main() {
  vec3 c = texture(tMap, vUv).rgb;
  float lit = max(c.r, max(c.g, c.b));
  color = vec4(min(c, 2.5) * smoothstep(0.95, 1.7, lit) * step(texture(tDepth, vUv).r, 0.9999), 1.0);
}`;
const smear = `${head}
uniform sampler2D tMap; uniform vec2 uStep;
void main() {
  vec3 c = texture(tMap, vUv).rgb * 0.227;
  c += (texture(tMap, vUv + uStep * 1.385).rgb + texture(tMap, vUv - uStep * 1.385).rgb) * 0.316;
  c += (texture(tMap, vUv + uStep * 3.231).rgb + texture(tMap, vUv - uStep * 3.231).rgb) * 0.0703;
  color = vec4(c, 1.0);
}`;
const finish = `${head}
uniform sampler2D tMap, tLens, tNear, tFar; uniform float uLens, uBloom;
void main() {
  vec3 c = texture(tMap, vUv).rgb;
  vec4 soft = texture(tLens, vUv);
  c = mix(c, soft.rgb, soft.a * uLens);
  c += (texture(tNear, vUv).rgb * 0.4 + texture(tFar, vUv).rgb * 0.6) * uBloom;
  vec3 over = max(c - 0.86, 0.0); // les hautes lumières s'arrondissent au lieu de brûler
  color = vec4(min(c, 0.86) + 0.14 * (1.0 - exp(-over / 0.14)), 1.0);
}`;

/** Ombre portée, à inclure dans les nuanceurs des matériaux. */
export const shadowChunk = `
uniform highp sampler2D uShadowMap; uniform float uShadowOn;
float shadowAt(vec4 at, vec3 n, vec3 l) {
  if (uShadowOn < 0.5) return 1.0;
  vec3 p = at.xyz / at.w * 0.5 + 0.5;
  if (any(lessThan(p, vec3(0.0))) || any(greaterThan(p, vec3(1.0)))) return 1.0;
  float bias = mix(0.0045, 0.0012, max(dot(n, l), 0.0)), lit = 0.0;
  float turn = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))) * 6.2832;
  for (int i = 0; i < 10; i++) {
    float a = float(i) * 2.39996 + turn;
    vec2 o = vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 10.0) * 0.0032;
    lit += step(p.z - bias, texture(uShadowMap, p.xy + o).r);
  }
  return lit / 10.0;
}`;

export function cinema(renderer, { phone = false } = {}) {
  const { gl } = renderer;
  const float = gl.getExtension('EXT_color_buffer_float') && gl.getExtension('OES_texture_float_linear') !== undefined;
  const hdr = float ? { type: gl.HALF_FLOAT, internalFormat: gl.RGBA16F } : { type: gl.UNSIGNED_BYTE, internalFormat: gl.RGBA8 };
  const samples = Math.min(phone ? 2 : 4, gl.getInternalformatParameter(gl.RENDERBUFFER, hdr.internalFormat, gl.SAMPLES)?.[0] ?? 0);
  const quad = new Geometry(gl, { position: { size: 2, data: new Float32Array([-1, -1, 3, -1, -1, 3]) } });
  const pass = (fragment, uniforms) => new Mesh(gl, { geometry: quad, program: new Program(gl, { vertex, fragment, uniforms, depthTest: false, depthWrite: false }), frustumCulled: false });
  const target = (w, h, extra) => new RenderTarget(gl, { width: w, height: h, ...hdr, depth: false, ...extra });

  // Tampon multi-échantillonné : ogl n'en propose pas, il est créé à la main puis résolu vers des textures.
  const raw = { target: gl.FRAMEBUFFER, buffer: gl.createFramebuffer(), depth: true, width: 0, height: 0 };
  const paint = gl.createRenderbuffer();
  const depth = gl.createRenderbuffer();
  const flat = target(4, 4, { depth: true, depthTexture: true });
  const half = target(4, 4);
  const near = [target(4, 4), target(4, 4)];
  const far = [target(4, 4), target(4, 4)];

  const size = phone ? 1024 : 2048;
  const shadow = new RenderTarget(gl, { width: size, height: size, depth: true, depthTexture: true });
  const sun = new Camera(gl, { near: 16, far: 42 });
  const shade = { uShadowMap: { value: shadow.depthTexture }, uShadowOn: { value: 1 }, uLightView: { value: sun.projectionViewMatrix } };

  const texel = { value: [0, 0] };
  const step = { value: [0, 0] };
  const source = { value: null };
  const lensPass = pass(lens, { tMap: { value: flat.texture }, tDepth: { value: flat.depthTexture }, uTexel: texel, uClip: { value: [1, 60] }, uFocus: { value: 10 }, uAperture: { value: 1 }, uRadius: { value: 8 } });
  const brightPass = pass(bright, { tMap: { value: flat.texture }, tDepth: { value: flat.depthTexture } });
  const smearPass = pass(smear, { tMap: source, uStep: step });
  const last = pass(finish, { tMap: { value: flat.texture }, tLens: { value: half.texture }, tNear: { value: near[0].texture }, tFar: { value: far[0].texture }, uLens: { value: 1 }, uBloom: { value: 1 } });

  const film = {
    shade,
    lens: !phone, // sur téléphone, ni flou de profondeur ni définition d'ombre élevée
    shadows: true,

    resize(w, h) {
      if (raw.width === w && raw.height === h) return;
      [raw.width, raw.height] = [w, h];
      renderer.bindFramebuffer(raw);
      gl.bindRenderbuffer(gl.RENDERBUFFER, paint);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, hdr.internalFormat, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, paint);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT16, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer');
      renderer.bindFramebuffer();
      const part = (n) => [Math.max(2, Math.round(w / n)), Math.max(2, Math.round(h / n))];
      flat.setSize(w, h);
      half.setSize(...part(2));
      near.forEach((t) => t.setSize(...part(4)));
      far.forEach((t) => t.setSize(...part(12)));
      texel.value = [1 / w, 1 / h];
      lensPass.program.uniforms.uRadius.value = Math.min(16, h / 95);
    },

    /** casters : scène simplifiée des objets qui portent ombre. light : direction. focus : distance nette. */
    render({ scene, casters, camera, light, reach = 8, focus, aperture = 0, bloom = 1 }) {
      shade.uShadowOn.value = film.shadows ? 1 : 0;
      if (film.shadows) {
        const l = Math.hypot(...light);
        sun.orthographic({ left: -reach, right: reach, top: reach, bottom: -reach, near: 16, far: 42 });
        sun.position.set(...light.map((v) => (v / l) * 28));
        sun.lookAt([0, 0, 0]);
        sun.updateMatrixWorld();
        renderer.render({ scene: casters, camera: sun, target: shadow });
      }
      renderer.render({ scene, camera, target: raw });

      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, raw.buffer);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat.buffer);
      gl.blitFramebuffer(0, 0, raw.width, raw.height, 0, 0, raw.width, raw.height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      renderer.state.framebuffer = undefined; // ogl doit rattacher son tampon au prochain rendu

      const blit = (mesh, to) => renderer.render({ scene: mesh, target: to, clear: false });
      const useLens = film.lens && aperture > 0.01;
      if (useLens) {
        Object.assign(lensPass.program.uniforms.uClip, { value: [camera.near, camera.far] });
        lensPass.program.uniforms.uFocus.value = focus;
        lensPass.program.uniforms.uAperture.value = aperture;
        blit(lensPass, half);
      }
      last.program.uniforms.uLens.value = useLens ? 1 : 0;
      blit(brightPass, near[0]);
      for (const [pair, from] of [[near, near[0]], [far, near[0]]]) {
        source.value = from.texture;
        step.value = [1 / pair[0].width, 0];
        blit(smearPass, pair[1]);
        source.value = pair[1].texture;
        step.value = [0, 1 / pair[0].height];
        blit(smearPass, pair[0]);
      }
      last.program.uniforms.uBloom.value = bloom;
      blit(last, null);
    },
  };
  return film;
}

/** Cube simple, pour le calcul des ombres : douze triangles au lieu de quarante-quatre. */
export function plainCube(size = 0.95) {
  const p = [];
  for (let axis = 0; axis < 3; axis++)
    for (const s of [-1, 1])
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
        const v = [0, 0, 0];
        v[axis] = s; v[(axis + 1) % 3] = a * s; v[(axis + 2) % 3] = b;
        p.push(...v.map((x) => x * size));
      }
  return new Float32Array(p);
}
