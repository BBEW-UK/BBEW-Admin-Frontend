import { readZip, writeZip } from './zip';

/**
 * Spreadsheet files as plain rows of text: CSV (RFC 4180) and Excel .xlsx (first matching
 * worksheet). Cell values are read as the text Excel shows for strings and the stored
 * value for numbers; booleans become "yes"/"no". Dates are not converted (product sheets
 * carry none).
 */

/** @param {string} input */
export function parseCsv(input) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const source = input.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const csvCell = (value) => {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(text) || /^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** @param {Array<Array<string | number | null | undefined>>} rows */
export const toCsv = (rows) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

// ------------------------------------------------------------------------------- .xlsx

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodeXml = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) =>
    e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e.toLowerCase()],
  );
const encodeXml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Text of every <t> inside a fragment (rich text runs are joined). */
const textOf = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decodeXml(m[1])).join('');

const columnIndex = (ref) => {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

/** "A", "B", … "AA" for a 0-based column index. */
export function columnLetter(index) {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function sheetRows(xml, shared) {
  const rows = [];
  for (const rowMatch of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rowNumber = Number(/\br="(\d+)"/.exec(rowMatch[1])?.[1] ?? rows.length + 1);
    const cells = [];
    let next = 0;
    for (const c of (rowMatch[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1];
      const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1];
      const index = ref ? columnIndex(ref) : next;
      next = index + 1;
      const type = /\bt="([^"]+)"/.exec(attrs)?.[1];
      const body = c[2] ?? '';
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let text = '';
      if (type === 's') text = v === undefined ? '' : (shared[Number(v)] ?? '');
      else if (type === 'inlineStr') text = textOf(body);
      else if (type === 'b') text = v === '1' ? 'yes' : v === '0' ? 'no' : '';
      else if (type === 'e') text = '';
      else if (v !== undefined) text = decodeXml(v);
      cells[index] = text;
    }
    while (rows.length < rowNumber - 1) rows.push([]);
    rows.push(Array.from(cells, (x) => x ?? ''));
  }
  return rows;
}

/**
 * Worksheets of an .xlsx file in workbook order, read lazily.
 * @param {ArrayBuffer} buffer
 * @returns {Promise<Array<{ name: string, rows: () => string[][] }>>}
 */
async function xlsxSheets(buffer) {
  const parts = await readZip(buffer, (name) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name));
  // Some writers prefix every tag (<x:sheet>, <x:c>); drop the prefixes so one set of patterns reads both.
  const text = (name) => (parts.has(name) ? new TextDecoder().decode(parts.get(name)).replace(/<(\/?)[A-Za-z][\w.-]*:/g, '<$1') : '');
  const workbook = text('xl/workbook.xml');
  if (!workbook) throw new Error('This is not an Excel workbook (.xlsx).');
  const rels = new Map(
    [...text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b([^>]*)>/g)].map((m) => [/\bId="([^"]+)"/.exec(m[1])?.[1], /\bTarget="([^"]+)"/.exec(m[1])?.[1] ?? '']),
  );
  const shared = [...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]));
  return [...workbook.matchAll(/<sheet\b([^>]*?)\/?>/g)].map((m) => {
    const name = decodeXml(/\bname="([^"]*)"/.exec(m[1])?.[1] ?? 'Sheet');
    const rid = /\br:id="([^"]+)"/.exec(m[1])?.[1];
    const target = (rels.get(rid) ?? '').replace(/^\/?(xl\/)?/, 'xl/');
    return { name, rows: () => sheetRows(text(target), shared) };
  });
}

/**
 * Rows of a .csv or .xlsx file. For a workbook, the first sheet that `pick` accepts (or
 * the first sheet).
 * @param {File} file
 * @param {(rows: string[][]) => boolean} [pick]
 * @returns {Promise<{ rows: string[][], sheet: string | null }>}
 */
export async function readSpreadsheet(file, pick = () => true) {
  if (/\.xlsx$/i.test(file.name)) {
    const sheets = await xlsxSheets(await file.arrayBuffer());
    if (sheets.length === 0) throw new Error('The workbook has no sheets.');
    for (const sheet of sheets) {
      const rows = sheet.rows();
      if (pick(rows)) return { rows, sheet: sheet.name };
    }
    return { rows: sheets[0].rows(), sheet: sheets[0].name };
  }
  if (/\.xls$/i.test(file.name)) throw new Error('Old .xls workbooks are not supported. Save it as .xlsx or CSV.');
  return { rows: parseCsv(await file.text()), sheet: null };
}

/**
 * A one-sheet .xlsx workbook of text cells, with the first row bold and frozen.
 * @param {string[][]} rows
 * @param {string} [sheetName]
 */
export function writeXlsx(rows, sheetName = 'Products') {
  const cellXml = (value, r, c) => {
    const text = value === null || value === undefined ? '' : String(value);
    if (text === '') return '';
    return `<c r="${columnLetter(c)}${r + 1}" t="inlineStr"${r === 0 ? ' s="1"' : ''}><is><t xml:space="preserve">${encodeXml(text)}</t></is></c>`;
  };
  const widths = (rows[0] ?? []).map((h, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.min(40, Math.max(12, String(h).length + 4))}" customWidth="1"/>`).join('');
  const sheet =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    (widths ? `<cols>${widths}</cols>` : '') +
    `<sheetData>${rows.map((row, r) => `<row r="${r + 1}">${row.map((v, c) => cellXml(v, r, c)).join('')}</row>`).join('')}</sheetData>` +
    '</worksheet>';
  const safeName = encodeXml(sheetName.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
  return writeZip(
    [
      {
        name: '[Content_Types].xml',
        text:
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
          '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
          '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
          '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
      },
      {
        name: '_rels/.rels',
        text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      },
      {
        name: 'xl/workbook.xml',
        text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${safeName}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
      },
      {
        name: 'xl/styles.xml',
        text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>',
      },
      { name: 'xl/worksheets/sheet1.xml', text: sheet },
    ],
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
}
