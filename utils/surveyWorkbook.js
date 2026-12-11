const ExcelJS = require('exceljs');

const sanitizeExcelValue = (val) => {
  if (typeof val === 'number') return val;
  const raw = String(val ?? '').trim();
  return /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
};

const GROUP_COLORS = {
  base: 'FF0B2C52',
  student: 'FF5B21B6',
  employed: 'FF15803D',
  unemployed: 'FFD97706',
  dropout: 'FFDC2626',
  skilled: 'FF0284C7',
  health: 'FFDB2777',
  problem: 'FF334155',
};

const CELL_BORDER = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

const HEADER_GROUPS = [
  { range: 'A1:A2', color: GROUP_COLORS.base },
  { range: 'B1:B2', color: GROUP_COLORS.base },
  { range: 'C1:C2', color: GROUP_COLORS.base },
  { range: 'D1:D2', color: GROUP_COLORS.base },
  { range: 'E1:E2', color: GROUP_COLORS.base },
  { range: 'F1:F2', color: GROUP_COLORS.base },
  { range: 'G1:K1', color: GROUP_COLORS.student },
  { range: 'L1:P1', color: GROUP_COLORS.employed },
  { range: 'Q1:U1', color: GROUP_COLORS.unemployed },
  { range: 'V1:Y1', color: GROUP_COLORS.dropout },
  { range: 'Z1:AC1', color: GROUP_COLORS.skilled },
  { range: 'AD1:AE1', color: GROUP_COLORS.health },
  { range: 'AF1:AF2', color: GROUP_COLORS.problem },
];

/**
 * Build a formatted .xlsx workbook matching "ग्राम परिवार सर्वेक्षण फॉर्म" (Columns A-AF).
 */
async function buildSurveyWorkbookBuffer(records = [], meta = {}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Future Forge Foundation';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('ग्राम परिवार सर्वेक्षण फॉर्म', {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 2 }],
  });

  // Row 1: Group Headers across Columns A - AF (32 columns)
  sheet.getRow(1).values = [
    'क्र.',
    'मुखिया का नाम',
    'दूरभाष',
    'कुल सदस्य',
    '15 से 50 वर्ष',
    '50+ वर्ष',
    'विद्यार्थी',
    null,
    null,
    null,
    null,
    'रोजगार/ व्यवसाय/ धनोपार्जन करने वाले',
    null,
    null,
    null,
    null,
    'बेरोजगार युवा',
    null,
    null,
    null,
    null,
    'पढ़ाई छोड़ने वाले युवा / विद्यार्थी',
    null,
    null,
    null,
    'अन्य कौशल युक्त सदस्य',
    null,
    null,
    null,
    'स्वास्थ्य',
    null,
    'परिवार की प्रमुख समस्या',
  ];

  // Row 2: Sub-column Headers
  sheet.getRow(2).values = [
    null,
    null,
    null,
    null,
    null,
    null,
    'नाम',
    'कक्षा',
    'कौशल',
    'रुचि',
    'दूरभाष',
    'नाम',
    'कार्य',
    'कौशल',
    'रुचि',
    'दूरभाष',
    'नाम',
    'शिक्षा',
    'कौशल',
    'रुचि',
    'दूरभाष',
    'नाम',
    'पिछली उत्तीर्ण कक्षा',
    'दूरभाष',
    'पढ़ाई छोड़ने का कारण',
    'नाम',
    'कौशल',
    'आयु',
    'दूरभाष',
    'अस्वस्थ का नाम',
    'बीमारी/रोग',
    null,
  ];

  HEADER_GROUPS.forEach((grp) => {
    sheet.mergeCells(grp.range);
  });

  // Style rows 1 and 2 uniformly per column group
  const colColorMap = [
    GROUP_COLORS.base, GROUP_COLORS.base, GROUP_COLORS.base, GROUP_COLORS.base, GROUP_COLORS.base, GROUP_COLORS.base,
    GROUP_COLORS.student, GROUP_COLORS.student, GROUP_COLORS.student, GROUP_COLORS.student, GROUP_COLORS.student,
    GROUP_COLORS.employed, GROUP_COLORS.employed, GROUP_COLORS.employed, GROUP_COLORS.employed, GROUP_COLORS.employed,
    GROUP_COLORS.unemployed, GROUP_COLORS.unemployed, GROUP_COLORS.unemployed, GROUP_COLORS.unemployed, GROUP_COLORS.unemployed,
    GROUP_COLORS.dropout, GROUP_COLORS.dropout, GROUP_COLORS.dropout, GROUP_COLORS.dropout,
    GROUP_COLORS.skilled, GROUP_COLORS.skilled, GROUP_COLORS.skilled, GROUP_COLORS.skilled,
    GROUP_COLORS.health, GROUP_COLORS.health,
    GROUP_COLORS.problem,
  ];

  [1, 2].forEach((rowIdx) => {
    const row = sheet.getRow(rowIdx);
    row.height = rowIdx === 1 ? 26 : 22;
    for (let col = 1; col <= 32; col += 1) {
      const cell = row.getCell(col);
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: colColorMap[col - 1] },
      };
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: rowIdx === 1 ? 11 : 10 };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = CELL_BORDER;
    }
  });

  // Data Rows
  records.forEach((item, index) => {
    const rowValues = [
      item.serialNo || index + 1,
      sanitizeExcelValue(item.headName),
      sanitizeExcelValue(item.headPhone),
      Number(item.totalMembers || 0),
      Number(item.members15To50 || 0),
      Number(item.members50Plus || 0),
      sanitizeExcelValue(item.student?.name),
      sanitizeExcelValue(item.student?.className),
      sanitizeExcelValue(item.student?.skill),
      sanitizeExcelValue(item.student?.interest),
      sanitizeExcelValue(item.student?.phone),
      sanitizeExcelValue(item.employed?.name),
      sanitizeExcelValue(item.employed?.work),
      sanitizeExcelValue(item.employed?.skill),
      sanitizeExcelValue(item.employed?.interest),
      sanitizeExcelValue(item.employed?.phone),
      sanitizeExcelValue(item.unemployed?.name),
      sanitizeExcelValue(item.unemployed?.education),
      sanitizeExcelValue(item.unemployed?.skill),
      sanitizeExcelValue(item.unemployed?.interest),
      sanitizeExcelValue(item.unemployed?.phone),
      sanitizeExcelValue(item.dropout?.name),
      sanitizeExcelValue(item.dropout?.lastPassedClass),
      sanitizeExcelValue(item.dropout?.phone),
      sanitizeExcelValue(item.dropout?.reason),
      sanitizeExcelValue(item.skilledMember?.name),
      sanitizeExcelValue(item.skilledMember?.skill),
      sanitizeExcelValue(item.skilledMember?.age),
      sanitizeExcelValue(item.skilledMember?.phone),
      sanitizeExcelValue(item.health?.patientName),
      sanitizeExcelValue(item.health?.disease),
      sanitizeExcelValue(item.majorProblem),
    ];

    const dataRow = sheet.addRow(rowValues);
    dataRow.height = 20;
    dataRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.border = CELL_BORDER;
      cell.alignment = {
        horizontal: colNumber === 1 || colNumber === 4 || colNumber === 5 || colNumber === 6 ? 'center' : 'left',
        vertical: 'middle',
        wrapText: true,
      };
      if (index % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
    });
  });

  // Balanced column widths across A - AF
  const widths = [
    7, 22, 15, 11, 12, 11,
    18, 12, 15, 15, 14,
    18, 16, 15, 15, 14,
    18, 14, 15, 15, 14,
    18, 18, 14, 22,
    18, 15, 9, 14,
    18, 18, 28,
  ];
  widths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });

  // Sheet 2: Village & Volunteer Survey Metadata Log
  const metaSheet = workbook.addWorksheet('ग्राम एवं स्वयंसेवक विवरण');
  metaSheet.addRow(['सर्वेक्षण रिपोर्ट विवरण', meta.title || 'Future Forge Gram Parivar Survey']);
  metaSheet.addRow(['स्वयंसेवक / समन्वयक', meta.volunteerName || 'All Approved Volunteers']);
  metaSheet.addRow(['स्वयंसेवक आईडी', meta.volunteerId || 'ALL']);
  metaSheet.addRow(['कुल सर्वेक्षित परिवार', records.length]);
  metaSheet.addRow(['निर्यात तिथि', new Date().toLocaleString('en-IN')]);
  metaSheet.addRow([]);

  const logHeader = metaSheet.addRow([
    'क्र.',
    'मुखिया का नाम',
    'ग्राम / वार्ड',
    'ब्लॉक',
    'जिला',
    'स्वयंसेवक आईडी',
    'स्वयंसेवक का नाम',
    'पंजीकृत तिथि',
  ]);
  logHeader.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2C52' } };
    c.border = CELL_BORDER;
  });

  records.forEach((r, i) => {
    const row = metaSheet.addRow([
      r.serialNo || i + 1,
      sanitizeExcelValue(r.headName),
      sanitizeExcelValue(r.villageName),
      sanitizeExcelValue(r.block),
      sanitizeExcelValue(r.district),
      sanitizeExcelValue(r.volunteerId),
      sanitizeExcelValue(r.volunteerName),
      r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-IN') : '',
    ]);
    row.eachCell((c) => {
      c.border = CELL_BORDER;
    });
  });

  [8, 22, 20, 16, 16, 20, 22, 16].forEach((w, i) => {
    metaSheet.getColumn(i + 1).width = w;
  });

  return workbook.xlsx.writeBuffer();
}

module.exports = {
  buildSurveyWorkbookBuffer,
};
