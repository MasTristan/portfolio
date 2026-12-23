// Contrôles sur le site construit : liens internes, ancres, titres et descriptions uniques.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync } from 'node:fs';

const pages = globSync('dist/**/*.html').map((file) => ({ file, html: readFileSync(file, 'utf8') }));
const onDisk = (path) => `dist/${path.replace(/^\/portfolio\//, '')}${path.endsWith('/') ? 'index.html' : ''}`;

test('chaque lien interne mène à un fichier, chaque ancre existe', () => {
  assert.ok(pages.length > 20);
  for (const { file, html } of pages)
    for (const [, link] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (/^(https?:|mailto:|data:)/.test(link)) continue;
      const [path, hash] = link.split('#');
      const target = path ? onDisk(path) : file;
      assert.ok(existsSync(target), `${file} : ${link}`);
      if (hash && !/^(exemple|example)$/.test(hash)) assert.ok(readFileSync(target, 'utf8').includes(`id="${hash}"`), `${file} : ${link}`);
    }
});

test('un seul h1, titre et description uniques et de longueur utile', () => {
  const seen = new Set();
  for (const { file, html } of pages.filter((p) => !p.html.includes('content="noindex"'))) {
    assert.equal(html.match(/<h1/g)?.length, 1, file);
    const title = html.match(/<title>([^<]+)/)[1];
    const description = html.match(/name="description" content="([^"]+)/)[1];
    assert.ok(title.length <= 65, `${file} : titre de ${title.length} caractères`);
    assert.ok(description.length <= 170, `${file} : description de ${description.length} caractères`);
    for (const text of [title, description]) { assert.ok(!seen.has(text), text); seen.add(text); }
  }
});

test('aucune ressource chargée depuis un tiers', () => {
  for (const { file, html } of pages) assert.doesNotMatch(html, /<(script|link|img)[^>]+(src|href)="https?:\/\/(?!mastristan\.github\.io)/, file);
});
