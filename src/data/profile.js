export const profile = {
  name: 'Tristan Mas',
  email: 'tristan.mas@telecom-st-etienne.fr',
  linkedin: 'https://www.linkedin.com/in/tristan-mas/',
  github: 'https://github.com/MasTristan',
  baselRepo: 'https://github.com/MasTristan/basel3-credit-scoring-engine',
  baselDemo: 'https://basel3-credit-scoring-engine.streamlit.app/',
  scoringRepo: 'https://github.com/MasTristan/credit-scoring-engine',
  scoringDemo: 'https://tm-credit-scoring-engine.streamlit.app/',
};

// Source : data/portfolio_risk.csv du dépôt basel3-credit-scoring-engine (M€).
export const baselSegments = [
  { id: 'corporate', contracts: 928, ead: 601.85, rwa: 601.85, weight: 1 },
  { id: 'smeRetail', contracts: 1824, ead: 122.27, rwa: 91.7, weight: 0.75 },
  { id: 'retail', contracts: 1864, ead: 19.56, rwa: 14.67, weight: 0.75 },
  { id: 'defaulted', contracts: 164, ead: 8.97, rwa: 13.45, weight: 1.5 },
  { id: 'smeCorp', contracts: 40, ead: 3.09, rwa: 2.63, weight: 0.85 },
];
