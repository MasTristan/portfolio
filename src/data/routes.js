// Une ligne par page : le même identifiant relie les versions française et anglaise.
export const routes = {
  home: { fr: '', en: 'en' },
  diagnostic: { fr: 'diagnostic', en: 'en/diagnostic' },
  background: { fr: 'parcours', en: 'en/background' },
  reporting: { fr: 'reporting-automatise', en: 'en/automated-reporting' },
  margin: { fr: 'analyse-de-marge', en: 'en/margin-analysis' },
  forecast: { fr: 'prevision-des-ventes', en: 'en/sales-forecasting' },
  basel: { fr: 'projets/moteur-bale-3', en: 'en/projects/basel-3-engine' },
  scoring: { fr: 'projets/scoring-credit', en: 'en/projects/credit-scoring' },
  legal: { fr: 'mentions', en: 'en/legal' },
};

const base = import.meta.env.BASE_URL.replace(/\/$/, '');
export const asset = (path) => `${base}/${path}`;
export const href = (id, lang) => (routes[id][lang] ? `${base}/${routes[id][lang]}/` : `${base}/`);
