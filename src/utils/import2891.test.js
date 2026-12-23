import { describe, it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { tableToImport, importFromExcel } from './importExport.js'
import { planStockImport } from './stockImport.js'
import { planLeadImport } from './leadImport.js'
describe('v1.0.2891 นำเข้าไฟล์ Excel จริง', () => {
  it('ข้ามชื่อรายงาน จำเลขแถว', () => {
    const r = tableToImport([['รายชื่อลูกค้า เดือนธันวาคม'], [], ['ชื่อ', 'โทรศัพท์', ''], ['วิภา', 812345678, 'x'], [], ['', '', ''], ['สมชาย', '0820000000']])
    expect(r.headers).toEqual(['ชื่อ', 'โทรศัพท์']); expect(r.rows).toEqual([{ ชื่อ: 'วิภา', โทรศัพท์: '812345678' }, { ชื่อ: 'สมชาย', โทรศัพท์: '0820000000' }]); expect(r.rows[1].__row).toBe(7)
    expect(planLeadImport(r.rows, [{ phone: '0820000000', firstName: 'ก' }]).duplicates[0].row).toBe(7)
    expect(tableToImport([['ชื่อ'], ['วิภา']]).total).toBe(1); expect(tableToImport([]).total).toBe(0); expect(tableToImport([['ชื่อ', 'เบอร์']]).total).toBe(0)
  })
  it('สูตร วันที่ ตัวหนาบางส่วน ช่องผสาน หน้าปก', async () => {
    const wb = new ExcelJS.Workbook(); wb.addWorksheet('ปก')
    const ws = wb.addWorksheet('สต็อก'); ws.addRow(['รายงานสต็อก']); ws.mergeCells('A1:F1')
    ws.addRow(['ยี่ห้อ', 'รุ่น', 'ปี', 'ราคา', 'VIN', 'รับมา'])
    ws.addRow(['DEEPAL', { richText: [{ text: 'S0' }, { text: '5' }] }, 2026, { formula: 'A1+1', result: 799000 }, 'LS00001', new Date(Date.UTC(2026, 11, 5))])
    const buf = await wb.xlsx.writeBuffer()
    const r = await importFromExcel({ arrayBuffer: async () => buf })
    expect(planStockImport(r.rows, [], { today: '2026-12-23' }).creates[0]).toMatchObject({ brand: 'DEEPAL', model: 'S05', price: 799000, arrivedAt: '2026-12-05', year: 2026 })
  })
})
