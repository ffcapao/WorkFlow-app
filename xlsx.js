/* WorkFlow — xlsx.js
   Escreve um ficheiro Excel (.xlsx) sem bibliotecas de fora e sem internet.
   Um .xlsx é um .zip com ficheiros XML; aqui o zip é "guardado" (sem compressão), o que o Excel aceita.
   folhas = [{nome, colunas:[{t, w}], linhas:[[valor | {v, estado}]]}]; estado = 'nao'|'and'|'pausa'|'feito' (pinta a célula). */
'use strict';

const XLSX_ESTILO = {cab: 1, nao: 2, and: 3, pausa: 4, feito: 5};
const xesc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
function xcol(i) { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

function xlsxFolha(f) {
  const ncol = f.colunas.length, nlin = f.linhas.length + 1;
  const cel = (v, r, c) => {
    const ref = xcol(c) + r;
    let est = 0, val = v;
    if (v && typeof v === 'object') { est = XLSX_ESTILO[v.estado] || 0; val = v.v; }
    if (r === 1) est = XLSX_ESTILO.cab;
    if (typeof val === 'number' && isFinite(val)) return `<c r="${ref}"${est ? ` s="${est}"` : ''}><v>${val}</v></c>`;
    if (val == null || val === '') return est ? `<c r="${ref}" s="${est}"/>` : '';
    return `<c r="${ref}" t="inlineStr"${est ? ` s="${est}"` : ''}><is><t xml:space="preserve">${xesc(val)}</t></is></c>`;
  };
  const rows = [`<row r="1">${f.colunas.map((c, i) => cel(c.t, 1, i)).join('')}</row>`];
  f.linhas.forEach((l, j) => rows.push(`<row r="${j + 2}">${l.map((v, i) => cel(v, j + 2, i)).join('')}</row>`));
  const cols = f.colunas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.w || 12}" customWidth="1"/>`).join('');
  const ultima = xcol(Math.max(0, ncol - 1)) + nlin;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${cols}</cols><sheetData>${rows.join('')}</sheetData>${ncol ? `<autoFilter ref="A1:${ultima}"/>` : ''}</worksheet>`;
}
function xlsxFicheiros(folhas) {
  const ws = folhas.map((f, i) => [`xl/worksheets/sheet${i + 1}.xml`, xlsxFolha(f)]);
  const nomes = folhas.map((f, i) => xesc(String(f.nome || 'Folha' + (i + 1)).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31)));
  const fill = c => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`;
  return [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${ws.map(w => `<Override PartName="/${w[0]}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nomes.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${folhas.map((f, i) => f.colunas.length ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${nomes[i].replace(/'/g, "''")}'!$A$1:$${xcol(f.colunas.length - 1)}$${f.linhas.length + 1}</definedName>` : '').join('')}</definedNames></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${ws.map((w, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${ws.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
<fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill('2F5597')}${fill('F8CBCB')}${fill('CFE2F7')}${fill('FFE9A8')}${fill('C9EBD3')}</fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="4" borderId="0" xfId="0" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="5" borderId="0" xfId="0" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="6" borderId="0" xfId="0" applyFill="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...ws
  ];
}

/* zip "guardado" (sem compressão), com CRC32 */
const XCRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function xcrc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = XCRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function xzip(ficheiros) {
  const enc = new TextEncoder(), partes = [], central = []; let off = 0;
  const d = new Date(), dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  for (const [nome, txt] of ficheiros) {
    const n = enc.encode(nome), dados = enc.encode(txt), crc = xcrc32(dados);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, tm, true); h.setUint16(12, dt, true);
    h.setUint32(14, crc, true); h.setUint32(18, dados.length, true); h.setUint32(22, dados.length, true); h.setUint16(26, n.length, true); h.setUint16(28, 0, true);
    partes.push(new Uint8Array(h.buffer), n, dados);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, tm, true); c.setUint16(14, dt, true);
    c.setUint32(16, crc, true); c.setUint32(20, dados.length, true); c.setUint32(24, dados.length, true); c.setUint16(28, n.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), n);
    off += 30 + n.length + dados.length;
  }
  const tamCentral = central.reduce((s, b) => s + b.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, ficheiros.length, true); e.setUint16(10, ficheiros.length, true); e.setUint32(12, tamCentral, true); e.setUint32(16, off, true);
  const tudo = [...partes, ...central, new Uint8Array(e.buffer)], out = new Uint8Array(tudo.reduce((s, b) => s + b.length, 0));
  let p = 0; for (const b of tudo) { out.set(b, p); p += b.length; }
  return out;
}
function xlsxBytes(folhas) { return xzip(xlsxFicheiros(folhas)); }

if (typeof module !== 'undefined') module.exports = {xlsxBytes};
