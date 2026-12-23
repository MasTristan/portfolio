// Imprime les CV et les images de partage à partir du site construit.
// Prérequis : npm run build, et Playwright avec Chromium installé sur la machine.
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { preview } from 'astro';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = 'http://localhost:4390/portfolio/';
const server = await preview({ root: '.', server: { port: 4390 }, logLevel: 'error' });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); // rendu 3D sans carte graphique
await mkdir('public/cv', { recursive: true });
try {
  await Promise.all(['fr', 'en'].map(async (lang) => {
    const prefix = lang === 'en' ? 'en/' : '';
    const cv = await browser.newPage();
    await cv.goto(`${root}${prefix}cv/`);
    await cv.evaluate(() => document.fonts.ready);
    await cv.pdf({ path: `public/cv/CV_Tristan_Mas_${lang.toUpperCase()}.pdf`, preferCSSPageSize: true, printBackground: true, tagged: true });

    const og = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
    await og.goto(`${root}${prefix}`);
    await og.addStyleTag({ content: `
      html { scrollbar-width: none } .site-header, .hero .actions { display: none !important }
      .hero { padding-block: 0 48px !important } .hero .wrap { max-width: none; padding-inline: 56px }
      h1 { font-size: 86px !important } .hero-foot { margin-top: 32px !important } .hero-foot p { font-size: 24px !important; max-width: 40rem !important }` });
    await og.evaluate(() => document.fonts.ready);
    await og.waitForSelector('html.gl');
    await og.waitForTimeout(1500);
    await og.screenshot({ path: `public/og-${lang}.jpg`, type: 'jpeg', quality: 86 });
  }));
} finally {
  await browser.close();
  await server.stop();
}
