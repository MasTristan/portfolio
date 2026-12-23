// Démarrage de la scène, couleur de l'en-tête et apparitions au défilement.
const root = document.documentElement;
const canvas = document.querySelector('.stage');

window.stage = import('./scene.js')
  .then(({ start }) => {
    const scene = start(canvas, JSON.parse(canvas.dataset.values));
    root.classList.add('gl');
    return {
      show(host, values) {
        root.classList.remove('gl'); // l'en-tête reprend son dégradé CSS
        scene.show(host, values);
      },
    };
  })
  .catch(() => { canvas.remove(); return null; }); // sans WebGL 2, les dégradés CSS suffisent

// L'en-tête prend la teinte de la section qu'il survole.
const zones = [...document.querySelectorAll('[data-tone]')];
const tint = () => {
  const y = 40;
  const under = zones.find((z) => { const b = z.getBoundingClientRect(); return b.top <= y && b.bottom > y; });
  root.dataset.header = under?.dataset.tone ?? 'dark';
};
addEventListener('scroll', tint, { passive: true });
addEventListener('resize', tint);
tint();

const targets = document.querySelectorAll('.day :is(h2, .proofs li, .questions > div, .job, .bands li, .margins, .segments, .scrub-block, .panel, .steps li, .figures > div, .art-frame), .chapter-text, .brief h2, .brief-grid');
if ('IntersectionObserver' in window) {
  root.classList.add('reveal');
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  targets.forEach((t) => seen.observe(t));
}
