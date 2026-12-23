import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://mastristan.github.io',
  base: '/portfolio',
  trailingSlash: 'always',
  integrations: [sitemap({ filter: (page) => !/\/(cv|lien)\/$/.test(page) })],
});
