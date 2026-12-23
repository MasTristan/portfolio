import { decode, parseDelimited } from './parse.js';
import { readXlsx } from './xlsx.js';
import { analyse, guessMapping, splitHeader } from './margin.js';
import { barScale, euros, percent } from './format.js';
import { attachToBrief, h, loadContent } from './client.js';

const MAX_BYTES = 20 * 1024 * 1024;
const SHOWN = 20;
const $ = (s) => document.querySelector(s);
const [error, result, drop] = ['[data-error]', '[data-result]', '[data-drop]'].map($);
const c = await loadContent();
const t = c.diagnostic.ui;
const eur = euros(c.locale);
const pct = percent(c.locale);

let table = null; // { headers, rows }
let map = null;
let dropDuplicates = true;

function fail(key) {
  table = null;
  result.replaceChildren();
  error.textContent = t.errors[key];
}

function open(cells) {
  const { headers, rows } = splitHeader(cells);
  if (!rows.length || headers.length < 2) return fail('empty');
  error.textContent = '';
  table = { headers, rows };
  map = guessMapping(headers, rows);
  dropDuplicates = true;
  render();
  result.focus({ preventScroll: true });
  result.scrollIntoView();
}

async function openFile(file) {
  if (!file) return;
  if (file.size > MAX_BYTES) return fail('large');
  if (/\.xls$/i.test(file.name)) return fail('old');
  try {
    const buffer = await file.arrayBuffer();
    // Un .xlsx est un zip : il commence par "PK", quelle que soit l'extension.
    const zipped = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength)).join() === '80,75';
    open(zipped ? await readXlsx(buffer) : parseDelimited(decode(new Uint8Array(buffer))));
  } catch (e) {
    fail(e.message === 'too-large' ? 'large' : 'read');
  }
}

const select = (id, label, value, options, onpick) =>
  h('label', { class: 'field' }, label,
    h('select', { id, onchange: (e) => { onpick(e.target.value); render(); $(`#${id}`).focus(); } },
      ...options.map(([v, text]) => h('option', { value: String(v), selected: String(v) === String(value) }, text))));

function columnsForm() {
  const columns = [[-1, t.none], ...table.headers.map((name, i) => [i, name || `Col. ${i + 1}`])];
  const pick = (key) => (v) => { map[key] = Number(v); };
  return h('fieldset', { class: 'columns' },
    h('legend', {}, t.columns),
    select('col-label', t.label, map.label, columns, pick('label')),
    select('col-revenue', t.revenue, map.revenue, columns, pick('revenue')),
    select('col-second', t.second, map.second, columns, pick('second')),
    select('col-kind', t.secondIs, map.secondIs, [['cost', t.cost], ['margin', t.margin]], (v) => { map.secondIs = v; }),
    h('label', { class: 'check' },
      h('input', { type: 'checkbox', id: 'dedupe', checked: dropDuplicates, onchange: (e) => { dropDuplicates = e.target.checked; render(); $('#dedupe').focus(); } }), t.drop));
}

function chart(items) {
  const half = SHOWN / 2;
  const shown = items.length > SHOWN ? [...items.slice(0, half), ...items.slice(-half)] : items;
  const bar = barScale(shown.map((i) => i.margin));
  return h('section', {},
    h('h3', {}, t.chart),
    h('p', { class: 'key' }, h('i', { class: 'swatch' }), t.gain, h('i', { class: 'swatch neg' }), t.lossKey,
      items.length > SHOWN ? h('span', { class: 'muted' }, t.showing(SHOWN, items.length)) : null),
    h('table', { class: 'margins' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, t.cols[0]), h('th', { scope: 'col', class: 'num rev' }, t.cols[1]), h('th', { 'aria-hidden': 'true' }), h('th', { scope: 'col', class: 'num' }, t.cols[2]), h('th', { scope: 'col', class: 'num' }, t.cols[3]))),
      h('tbody', {}, ...shown.map((i, n) =>
        h('tr', { class: items.length > SHOWN && n === half ? 'cut' : '' },
          h('th', { scope: 'row' }, i.label), h('td', { class: 'num rev' }, eur(i.revenue)),
          h('td', { class: 'track' }, h('i', { class: i.margin < 0 ? 'bar neg' : 'bar', style: bar(i.margin) })),
          h('td', { class: 'num' }, eur(i.margin)), h('td', { class: 'num' }, pct(i.rate)))))));
}

const stage = h('div', { class: 'finding-stage', 'aria-hidden': 'true' });

function render() {
  const parts = [columnsForm()];
  let shown = null;
  const chosen = [map.label, map.revenue, map.second];
  if (chosen.some((x) => x < 0) || new Set(chosen).size < 3) parts.push(h('p', { class: 'notice' }, t.errors.columns));
  else {
    const r = analyse(table.rows, map, { dropDuplicates });
    if (!r.items.length) parts.push(h('p', { class: 'notice' }, t.errors.empty));
    else {
      const q = r.quality;
      const summary = t.summary({
        items: r.items.length, revenue: eur(r.revenue), margin: eur(r.margin), rate: pct(r.rate),
        losers: r.losers.length, loss: eur(-r.loss), duplicates: q.duplicates, missing: q.missing,
      });
      shown = r.items.length > 14 ? [...r.items.slice(0, 7), ...r.items.slice(-7)] : r.items;
      parts.push(
        h('div', { class: 'finding' }, stage,
          h('h2', {}, t.losing(r.losers.length, r.items.length, eur(-r.loss))),
          r.carriers ? h('p', {}, t.carried(r.carriers)) : null,
          h('dl', {}, ...[eur(r.revenue), eur(r.margin), pct(r.rate)].map((v, i) => h('div', {}, h('dt', {}, t.figures[i]), h('dd', {}, v))))),
        chart(r.items),
        h('section', {}, h('h3', {}, t.quality),
          h('ul', { class: 'bands compact' }, ...Object.entries(t.q).filter(([k]) => k === 'rows' || q[k] > 0).map(([k, text]) => h('li', {}, text(q[k], dropDuplicates)))),
          h('p', { class: 'muted' }, t.limits)),
        h('div', { class: 'actions' },
          h('button', { type: 'button', class: 'button', onclick: () => attachToBrief('margin', summary) }, t.use),
          h('span', { class: 'muted' }, t.useNote)));
    }
  }
  result.replaceChildren(...parts);
  // Les cellules de la scène d'en-tête descendent former les barres du fichier déposé.
  if (shown) window.stage?.then((s) => s?.show(stage, shown.map((i) => i.margin)));
}

const example = () => open(parseDelimited(c.sample));

$('[data-file]').addEventListener('change', (e) => { openFile(e.target.files[0]); e.target.value = ''; });
$('[data-example]').addEventListener('click', example);
$('[data-paste]').addEventListener('submit', (e) => {
  e.preventDefault();
  open(parseDelimited(new FormData(e.target).get('cells')));
});
for (const type of ['dragover', 'dragleave', 'drop'])
  drop.addEventListener(type, (e) => {
    e.preventDefault();
    drop.classList.toggle('over', type === 'dragover');
    if (type === 'drop') openFile(e.dataTransfer.files[0]);
  });
// Un fichier lâché à côté de la zone ferait quitter la page.
for (const type of ['dragover', 'drop']) window.addEventListener(type, (e) => e.preventDefault());

if (/^#(exemple|example)$/.test(location.hash)) example();
document.documentElement.dataset.ready = 'diagnostic';
