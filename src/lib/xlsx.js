// Lecteur .xlsx minimal : un .xlsx est un zip de fichiers XML, et le navigateur sait
// décompresser. On évite ainsi une dépendance de plusieurs centaines de Ko.

const MAX_UNZIPPED = 80 * 1024 * 1024;

async function inflate(bytes) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_UNZIPPED) {
      await reader.cancel();
      throw new Error('too-large');
    }
    chunks.push(value);
  }
  return new Blob(chunks).text();
}

function listEntries(buffer) {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not-xlsx');
  const entries = new Map();
  let p = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    const nameLength = view.getUint16(p + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, p + 46, nameLength));
    entries.set(name, {
      method: view.getUint16(p + 10, true),
      size: view.getUint32(p + 20, true),
      offset: view.getUint32(p + 42, true),
    });
    p += 46 + nameLength + view.getUint16(p + 30, true) + view.getUint16(p + 32, true);
  }
  return async (name) => {
    const e = entries.get(name);
    if (!e) return null;
    const start = e.offset + 30 + view.getUint16(e.offset + 26, true) + view.getUint16(e.offset + 28, true);
    const bytes = new Uint8Array(buffer, start, e.size);
    return e.method === 0 ? new TextDecoder().decode(bytes) : inflate(bytes);
  };
}

const unescapeXml = (s) =>
  s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
    if (hex) return String.fromCodePoint(parseInt(hex, 16));
    if (dec) return String.fromCodePoint(Number(dec));
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[name] ?? all;
  });

const attribute = (tag, name) => tag.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1];

// Les annotations phonétiques (rPh) ne font pas partie du texte affiché.
const textOf = (xml) =>
  [...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
    .map((m) => unescapeXml(m[1]))
    .join('');

const columnIndex = (ref) =>
  [...ref.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** Première feuille visible, en tableau de lignes. Les nombres restent des nombres. */
export async function readXlsx(buffer) {
  const read = listEntries(buffer);
  const workbook = await read('xl/workbook.xml');
  const rels = await read('xl/_rels/workbook.xml.rels');
  if (!workbook || !rels) throw new Error('not-xlsx');

  const sheets = [...workbook.matchAll(/<sheet\s([^>]*?)\/?>/g)].map((m) => m[1]);
  const sheet = sheets.find((s) => !/state="(hidden|veryHidden)"/.test(s)) ?? sheets[0];
  const rel = [...rels.matchAll(/<Relationship\s([^>]*?)\/?>/g)]
    .map((m) => m[1])
    .find((r) => attribute(r, 'Id') === attribute(sheet, 'r:id'));
  const target = attribute(rel, 'Target');
  const xml = await read(target.startsWith('/') ? target.slice(1) : `xl/${target}`);
  if (!xml) throw new Error('not-xlsx');

  const strings = [...((await read('xl/sharedStrings.xml')) ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]));

  const rows = [];
  for (const [, rowXml] of xml.matchAll(/<row(?:\s[^>]*[^/])?>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const [, attrs, body = ''] of rowXml.matchAll(/<c((?:\s[^>]*?)?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attribute(attrs, 'r');
      const at = ref ? columnIndex(ref) : row.length;
      if (at > 500) continue;
      const type = attribute(attrs, 't');
      const v = body.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/)?.[1];
      while (row.length < at) row.push('');
      if (type === 's') row[at] = strings[Number(v)] ?? '';
      else if (type === 'inlineStr') row[at] = textOf(body);
      else if (type === 'str') row[at] = unescapeXml(v ?? '');
      else if (type === 'e') row[at] = '';
      else row[at] = v === undefined ? '' : Number(v);
    }
    if (row.some((c) => String(c).trim() !== '')) rows.push(row);
  }
  return rows;
}
