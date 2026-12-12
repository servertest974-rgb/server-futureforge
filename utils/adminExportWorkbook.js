const ExcelJS = require('exceljs');

const sanitizeExcelCell = (val) => {
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  const raw = String(val ?? '').replace(/\r?\n/g, ' ').trim();
  return /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
};

/**
 * Build a styled Excel (.xlsx) workbook buffer from arbitrary tabular headers and rows.
 */
async function buildDatasetWorkbookBuffer(sheetTitle, headers, rows) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Future Forge Foundation Admin';
  workbook.created = new Date();

  const safeSheetName = String(sheetTitle || 'Export')
    .replace(/[*?:\\/[\]]/g, ' ')
    .trim()
    .slice(0, 31) || 'Data';

  const sheet = workbook.addWorksheet(safeSheetName, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const cleanHeaders = headers.map((h) => String(h || 'Column'));
  const headerRow = sheet.addRow(cleanHeaders);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0B2C52' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  const colWidths = cleanHeaders.map((h) => Math.max(12, h.length + 4));

  for (const row of rows) {
    const cleanRow = row.map((v) => sanitizeExcelCell(v));
    const added = sheet.addRow(cleanRow);
    added.eachCell((cell, idx) => {
      const len = String(cell.value ?? '').length;
      if (len + 4 > (colWidths[idx - 1] || 12)) {
        colWidths[idx - 1] = Math.min(48, len + 4);
      }
      cell.alignment = { vertical: 'top', wrapText: true };
    });
  }

  colWidths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = Math.min(48, Math.max(12, w));
  });

  return workbook.xlsx.writeBuffer();
}

module.exports = {
  buildDatasetWorkbookBuffer,
};
