/**
 * excelExport.js — ส่งออกข้อมูลเป็นไฟล์ Excel (.xlsx) พร้อมปรับความกว้างคอลัมน์อัตโนมัติ
 */

import * as XLSX from 'xlsx';

export function exportRowsToExcel(rows, sheetName = 'รายงาน', fileName = 'report.xlsx') {
  const safeRows = rows && rows.length > 0 ? rows : [{ หมายเหตุ: 'ไม่มีข้อมูล' }];
  const ws = XLSX.utils.json_to_sheet(safeRows);

  // ปรับความกว้างคอลัมน์อัตโนมัติตามความยาวข้อความ
  const keys = Object.keys(safeRows[0]);
  ws['!cols'] = keys.map((k) => {
    const maxLen = Math.max(
      k.length + 4,
      ...safeRows.map((r) => String(r[k] ?? '').length + 2)
    );
    return { wch: Math.min(Math.max(maxLen, 10), 42) };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
}
