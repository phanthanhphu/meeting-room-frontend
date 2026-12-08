import { formatDateTime } from './date.js';
import { APP_BRANDING } from '../constants/branding.js';
import { REPORT_FILENAME_PREFIX, REPORT_SHEET_NAMES } from '../constants/reports.js';
import { DATE_TIME } from '../constants/dateTime.js';
/**
 * YOUNGONE Meeting Room booking list. Creates Office Open XML (.xlsx) files
 * with exactly one worksheet, without external npm dependencies. Keeps installs
 * portable when only src/ is copied to another machine.
 * All external text is explicitly emitted as inline strings, never formulas.
 */

const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const columnName = (number) => {
  let result = '';
  for (let value = number; value > 0; value = Math.floor((value - 1) / 26)) {
    result = String.fromCharCode(65 + ((value - 1) % 26)) + result;
  }
  return result;
};
const xml = (value) => String(value ?? '')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ' ')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const safeText = (value) => String(value ?? '').slice(0, 32767);
const textCell = (address, value, style = 6) =>
  `<c r="${address}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(safeText(value))}</t></is></c>`;
const numberCell = (address, value, style = 6) =>
  `<c r="${address}" s="${style}" t="n"><v>${Number.isFinite(Number(value)) ? Number(value) : 0}</v></c>`;
const blankCell = (address, style) => `<c r="${address}" s="${style}" t="inlineStr"><is><t></t></is></c>`;
const rowXml = (number, cells, height = 24) =>
  `<row r="${number}" ht="${height}" customHeight="1">${cells.join('')}</row>`;
const band = (row, lastColumn, firstText, style, height = 26) => rowXml(row,
  Array.from({ length: lastColumn }, (_, index) => index === 0
    ? textCell(`${columnName(index + 1)}${row}`, firstText, style)
    : blankCell(`${columnName(index + 1)}${row}`, style)), height);
const excelDateSerial = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const timestamp = Date.UTC(year, month - 1, day);
  const calendar = new Date(timestamp);
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day) return null;
  return (timestamp - Date.UTC(1899, 11, 30)) / 86400000;
};
const displayDate = (value, tr) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  return match ? `${match[3]}/${match[2]}/${match[1]}` : tr('All dates');
};
const displayTimestamp = (value) => value ? formatDateTime(value) : '';
const statusStyle = (status) => ({ APPROVED: 12, COMPLETED: 12, PENDING: 13, REJECTED: 14, CANCELLED: 15 }[status] || 6);

const headerCells = (labels, rowNumber) => rowXml(rowNumber,
  labels.map((label, index) => textCell(`${columnName(index + 1)}${rowNumber}`, label, 5)), 32);

function detailsXml(rows, filters, roomName, requesterName, exportedAt, tr) {
  const headers = ['No.', 'Meeting', 'Booked By', 'Account', 'Email', 'Department', 'Room', 'Meeting Date', 'Time', 'People', 'Status', 'Requested At', 'Approved By', 'Reject Reason'];
  const sheetRows = [
    band(1, 14, tr(APP_BRANDING.reportHeader), 1, 39),
    band(2, 14, tr('BOOKING LIST  |  PEOPLE WHO BOOKED MEETING ROOMS'), 2, 30),
    band(3, 14, '', 2, 12),
    band(4, 14, tr('Period: {0} – {1}     |     Room: {2}     |     Requested by: {3}     |     Status: {4}').replace(/\{(\d+)\}/g, (_, i) => [displayDate(filters.fromDate, tr), displayDate(filters.toDate, tr), roomName, requesterName, tr(filters.status || 'All')][Number(i)]), 3, 28),
    band(5, 14, tr('Total bookings: {0}     |     Exported at: {1} (Vietnam time)     |     All rows matching the applied screen filters.').replace(/\{(\d+)\}/g, (_, i) => [rows.length, exportedAt][Number(i)]), 20, 26),
    headerCells(headers.map(tr), 6)
  ];
  rows.forEach((item, index) => {
    const number = index + 7;
    const baseStyle = index % 2 === 0 ? 6 : 7;
    const serialDate = excelDateSerial(item.date);
    const cellValue = [
      numberCell(`A${number}`, index + 1, baseStyle),
      textCell(`B${number}`, item.title, baseStyle),
      textCell(`C${number}`, item.user, baseStyle),
      textCell(`D${number}`, item.account, baseStyle),
      textCell(`E${number}`, item.email, baseStyle),
      textCell(`F${number}`, item.department, baseStyle),
      textCell(`G${number}`, item.room, baseStyle),
      serialDate === null ? textCell(`H${number}`, item.date, baseStyle) : numberCell(`H${number}`, serialDate, index % 2 ? 9 : 8),
      textCell(`I${number}`, item.time, baseStyle),
      numberCell(`J${number}`, item.participants, baseStyle),
      textCell(`K${number}`, tr(item.status), statusStyle(item.status)),
      textCell(`L${number}`, displayTimestamp(item.createdAt), baseStyle),
      textCell(`M${number}`, item.approvedBy, baseStyle),
      textCell(`N${number}`, item.rejectReason, baseStyle)
    ];
    sheetRows.push(rowXml(number, cellValue, 27));
  });
  const lastRow = Math.max(7, rows.length + 6);
  const colWidths = [7, 34, 22, 20, 29, 20, 22, 17, 18, 11, 18, 22, 22, 38];
  return `<worksheet xmlns="${NS}"><sheetViews><sheetView showGridLines="0" workbookViewId="0">`
    + '<pane ySplit="6" topLeftCell="A7" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A7" sqref="A7"/>'
    + `</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/>`
    + `<cols>${colWidths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join('')}</cols>`
    + `<sheetData>${sheetRows.join('')}</sheetData>`
    // SpreadsheetML CT_Worksheet requires autoFilter BEFORE mergeCells.
    // Reversing these elements causes desktop Excel to repair/replace sheet1.xml,
    // which makes exported booking rows disappear even though the ZIP/XML parses.
    + `<autoFilter ref="A6:N${lastRow}"/>`
    + '<mergeCells count="5"><mergeCell ref="A1:N1"/><mergeCell ref="A2:N2"/><mergeCell ref="A3:N3"/><mergeCell ref="A4:N4"/><mergeCell ref="A5:N5"/></mergeCells>'
    + '<printOptions horizontalCentered="1"/><pageMargins left="0.25" right="0.25" top="0.45" bottom="0.45" header="0.2" footer="0.2"/>'
    + '<pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/>'
    + '</worksheet>';
}

function stylesXml() {
  const font = (color, opts = '') => `<font><sz val="${opts.includes('large') ? 20 : opts.includes('kpi') ? 22 : 11}"/><name val="Aptos"/>${opts.includes('bold') ? '<b/>' : ''}${opts.includes('italic') ? '<i/>' : ''}<color rgb="FF${color}"/></font>`;
  const fonts = [
    font('263D58'), font('FFFFFF', 'large bold'), font('DCE9F8'), font('FFFFFF', 'bold'),
    font('17365D', 'bold'), font('64748B'), font('17365D', 'kpi bold'), font('2A4C74', 'bold'),
    font('17603E', 'bold'), font('9A580A', 'bold'), font('A2262A', 'bold'), font('64748B', 'italic')
  ];
  const fills = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    ...['17365D', '2563EB', 'EDF4FE', 'F7FAFE', 'DFF6EA', 'FFF2D6', 'FCE9E9', 'EEF1F6'].map((color) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${color}"/><bgColor indexed="64"/></patternFill></fill>`)
  ];
  const noBorder = '<border><left/><right/><top/><bottom/><diagonal/></border>';
  const lineBorder = '<border><left/><right/><top/><bottom style="hair"><color rgb="FFE4EAF2"/></bottom><diagonal/></border>';
  const fullBorder = '<border><left style="hair"><color rgb="FFDBE6F3"/></left><right style="hair"><color rgb="FFDBE6F3"/></right><top/><bottom style="thin"><color rgb="FFCFDDEC"/></bottom><diagonal/></border>';
  const xf = (fontId, fillId = 0, borderId = 0, numFmtId = 0, align = '') =>
    `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0" applyFont="1" applyFill="1" applyBorder="1"${numFmtId ? ' applyNumberFormat="1"' : ''}>` +
    (align ? `<alignment horizontal="${align}" vertical="center" wrapText="1"/>` : '<alignment vertical="center" wrapText="1"/>') + '</xf>';
  const formats = [
    xf(0), xf(1, 2), xf(2, 2), xf(5, 4), xf(4, 4, 1), xf(3, 3, 2),
    xf(0, 0, 1), xf(0, 5, 1), xf(0, 0, 1, 164, 'center'), xf(0, 5, 1, 164, 'center'),
    xf(0, 0, 1, 0, 'center'), xf(0, 5, 1, 0, 'center'),
    xf(8, 6, 1), xf(9, 7, 1), xf(10, 8, 1), xf(5, 9, 1),
    xf(4, 4), xf(4, 4), xf(6, 4), xf(5, 0, 0), xf(11, 0), xf(0, 0, 1, 165)
  ];
  return XML_DECL + `<styleSheet xmlns="${NS}"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="0.0%"/></numFmts>`
    + `<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills>`
    + `<borders count="3">${noBorder}${lineBorder}${fullBorder}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
    + `<cellXfs count="${formats.length}">${formats.join('')}</cellXfs>`
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}

// ZIP "store" writer; avoiding XLSX dependencies keeps source portable.
const encode = (value) => new TextEncoder().encode(value);
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let i = 0; i < 8; i += 1) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
const crc32 = (bytes) => {
  let crc = 0xFFFFFFFF;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
};
const set16 = (view, offset, value) => view.setUint16(offset, value, true);
const set32 = (view, offset, value) => view.setUint32(offset, value, true);
function createZip(files) {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const [path, content] of Object.entries(files)) {
    const name = encode(path);
    const data = encode(content);
    const checksum = crc32(data);
    const head = new Uint8Array(30 + name.length);
    const hv = new DataView(head.buffer);
    set32(hv, 0, 0x04034B50); set16(hv, 4, 20); set16(hv, 6, 0x0800);
    set16(hv, 8, 0); set32(hv, 14, checksum); set32(hv, 18, data.length); set32(hv, 22, data.length);
    set16(hv, 26, name.length); head.set(name, 30);
    locals.push(head, data);
    const dir = new Uint8Array(46 + name.length);
    const dv = new DataView(dir.buffer);
    set32(dv, 0, 0x02014B50); set16(dv, 4, 20); set16(dv, 6, 20);
    set16(dv, 8, 0x0800); set32(dv, 16, checksum);
    set32(dv, 20, data.length); set32(dv, 24, data.length);
    set16(dv, 28, name.length); set32(dv, 42, offset); dir.set(name, 46);
    central.push(dir);
    offset += head.length + data.length;
  }
  const centralSize = central.reduce((acc, section) => acc + section.length, 0);
  const footer = new Uint8Array(22);
  const fv = new DataView(footer.buffer);
  set32(fv, 0, 0x06054B50);
  set16(fv, 8, central.length); set16(fv, 10, central.length);
  set32(fv, 12, centralSize); set32(fv, 16, offset);
  const output = new Uint8Array(offset + centralSize + footer.length);
  let cursor = 0;
  for (const part of [...locals, ...central, footer]) { output.set(part, cursor); cursor += part.length; }
  return output;
}

/** Pure function, also unit-testable in Node without a DOM. */
export function buildBookingReportWorkbook({ rows, filters, rooms = [], requesters = [], exportedAt = new Date().toISOString(), translate: tr = value => value }) {
  const roomName = rooms.find((room) => room.id === filters.room)?.name || (filters.room ? String(filters.room) : tr('All rooms'));
  const requesterName = requesters.find((item) => item.id === filters.requester)?.name || (filters.requester ? String(filters.requester) : tr('All users'));
  const worksheets = [detailsXml(rows, filters, roomName, requesterName, displayTimestamp(exportedAt), tr)];
  const worksheetParts = worksheets.map((_, index) => `/xl/worksheets/sheet${index + 1}.xml`);
  const files = {
    '[Content_Types].xml': XML_DECL + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + worksheetParts.map((part) => `<Override PartName="${part}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels': XML_DECL + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': XML_DECL + `<workbook xmlns="${NS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>`
      + REPORT_SHEET_NAMES.map((name, index) => `<sheet name="${xml(tr(name))}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')
      + '</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>',
    'xl/_rels/workbook.xml.rels': XML_DECL + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + worksheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('')
      + `<Relationship Id="rId${worksheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': stylesXml()
  };
  worksheets.forEach((content, index) => { files[`xl/worksheets/sheet${index + 1}.xml`] = XML_DECL + content; });
  return createZip(files);
}

/** Use the report's generation instant in Asia/Ho_Chi_Minh for the filename suffix. */
export function bookingReportFilename(exportedAt = new Date().toISOString()) {
  const instant = new Date(exportedAt);
  if (Number.isNaN(instant.getTime())) throw new Error('Invalid booking report export time.');
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: DATE_TIME.timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(instant).map((part) => [part.type, part.value]));
  return `${REPORT_FILENAME_PREFIX}_${parts.year}${parts.month}${parts.day}_${parts.hour}${parts.minute}${parts.second}.xlsx`;
}

/** Export exactly the currently applied screen-filter result, including every table page. */
export function downloadBookingReportXlsx(args) {
  const exportedAt = args.exportedAt || new Date().toISOString();
  const content = buildBookingReportWorkbook({ ...args, exportedAt });
  const blob = new Blob([content], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const element = document.createElement('a');
  element.href = url;
  element.download = bookingReportFilename(exportedAt);
  document.body.appendChild(element);
  element.click();
  element.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return element.download;
}
