import { describe, it, expect } from 'vitest'
import { parseTables, tableCell, tableFileName, canTable } from './docTable.js'
describe('v1.0.2865 ตารางในเอกสาร → Excel', () => {
  it('ตัวเลขรวมได้ เบอร์โทร/รหัส/% คงเดิม', () => {
    expect(['1,199,000', '5,000.-', '฿900', '12.5', '-300', 7].map(tableCell)).toEqual([1199000, 5000, 900, 12.5, -300, 7])
    expect(['0812345678', '1.99%', '1234567890123', '23/12/2569', '', null].map(tableCell)).toEqual(['0812345678', '1.99%', '1234567890123', '23/12/2569', '', ''])
  })
  it('หลายตาราง ชื่อซ้ำ/อักขระต้องห้าม หัวซ้ำ แถวขาด', () => {
    const r = parseTables(JSON.stringify({ tables: [{ name: 'เรท [ธ.ค./69]', columns: ['ดาวน์', '48', '48'], rows: [['25%', '1.99', '2.09'], ['30%', '1.89'], ['', '']] }, { name: 'เรท ธ.ค. 69', rows: [['a', 'b']] }, { name: 'x', rows: [] }] }))
    expect(r.sheets.map(s => s.name)).toEqual(['เรท ธ.ค. 69', 'เรท ธ.ค. 69 2'])
    expect(r.sheets[0].data).toEqual([{ 'ดาวน์': '25%', '48 ': 1.99, '48  (2)': 2.09 }, { 'ดาวน์': '30%', '48 ': 1.89, '48  (2)': '' }])
    expect(Object.keys(r.sheets[0].data[0])[0]).toBe('ดาวน์') // หัวเลขล้วนต้องไม่แย่งไปอยู่คอลัมน์แรก
    expect(r.sheets[1].data[0]).toEqual({ 'คอลัมน์ 1': 'a', 'คอลัมน์ 2': 'b' }); expect(r.rows).toBe(3)
  })
  it('แถวเป็น object · ตอบไม่จบ · ตอบเพี้ยน', () => {
    expect(parseTables('{"tables":[{"name":"n","rows":[{"ชื่อ":"เอ","ราคา":"100"}]}]}').sheets[0].data).toEqual([{ 'ชื่อ': 'เอ', 'ราคา': 100 }])
    const cut = parseTables('{"tables":[{"name":"n","columns":["a"],"rows":[["1"],["2"],["3')
    expect(cut.partial).toBe(true); expect(cut.sheets[0].data.length).toBeGreaterThanOrEqual(2)
    expect(parseTables('ไม่มีตาราง').sheets).toEqual([]); expect(parseTables('{"tables":[null,5]}').sheets).toEqual([])
  })
  it('ชื่อไฟล์ + ปุ่ม', () => {
    expect(tableFileName('เรท 1/12: S07')).toBe('เรท 1 12 S07.xlsx'); expect(tableFileName('')).toBe('ตารางจากเอกสาร.xlsx')
    expect(canTable({ kind: 'image', input: {} })).toBe(true); expect(canTable({ kind: 'excel', input: {} })).toBe(false); expect(canTable({ kind: 'pdf' })).toBe(false)
  })
})
