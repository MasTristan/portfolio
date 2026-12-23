import { typeset } from '../data/typeset.js';

export const pageLang = () => (document.documentElement.lang === 'en' ? 'en' : 'fr');

/** Textes de la langue courante seulement, chargés quand un outil en a besoin. */
export const loadContent = async (lang = pageLang()) =>
  lang === 'fr' ? typeset((await import('../data/fr.js')).default) : (await import('../data/en.js')).default;

/** Crée un élément. Les textes passent par textContent : aucun fichier déposé ne peut injecter de HTML. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...children.filter((c) => c !== null && c !== undefined));
  return el;
}

/** Transmet un résumé au formulaire de contact, présent sur la même page. */
export const attachToBrief = (topic, text) => window.dispatchEvent(new CustomEvent('brief:attach', { detail: { topic, text } }));
