import { it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { excelTables } from './importExport.js'
import { bankRows } from './bankCsv.js'

it('ไฟล์ Excel ธนาคารที่มีหัวรายงานและช่องวันที่จริง', async () => {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Statement')
  ws.addRow(['ธนาคารทดสอบ']); ws.addRow([]); ws.addRow(['วันที่', 'รายการ', 'ถอน', 'ฝาก', 'คงเหลือ'])
  ws.addRow([new Date('2026-12-05T00:00:00Z'), 'รับโอน', null, 1500.5, 9000]); ws.addRow(['06/12/2569', 'ค่าธรรมเนียม', '30.00', '', 8970])
  const [table] = await excelTables(await wb.xlsx.writeBuffer())
  expect(bankRows(table)).toEqual([{ date: '2026-12-05', desc: 'รับโอน', amount: 1500.5, balance: 9000 }, { date: '2026-12-06', desc: 'ค่าธรรมเนียม', amount: -30, balance: 8970 }])
})
