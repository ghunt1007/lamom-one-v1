import { describe, it, expect } from 'vitest'
import { decodeText } from './textDecode.js'
import { bankRows } from './bankCsv.js'
import { parseCSV } from './importExport.js'
const T = 'ชื่อ,เบอร์\nวิภา ทดสอบ,0820000000\n'
const tis = s => new Uint8Array([...s].map(c => { const k = c.charCodeAt(0); return k >= 0xe01 ? k - 0xd60 : k }))
const u16 = (s, big, bom) => { const a = bom ? (big ? [0xfe, 0xff] : [0xff, 0xfe]) : []; for (const c of s) { const k = c.charCodeAt(0); big ? a.push(k >> 8, k & 255) : a.push(k & 255, k >> 8) } return new Uint8Array(a) }
describe('v1.0.2890 ภาษาไทยในไฟล์ CSV/ข้อความ', () => {
  it('ทุกรหัสได้ข้อความเดียวกัน', () => {
    expect(decodeText(new TextEncoder().encode(T))).toBe(T); expect(decodeText(new TextEncoder().encode('\uFEFF' + T)).replace(/^\uFEFF/, '')).toBe(T); expect(decodeText(tis(T))).toBe(T)
    for (const big of [false, true]) for (const bom of [false, true]) expect(decodeText(u16(T, big, bom)), `${big}${bom}`).toBe(T)
    expect(decodeText(new TextEncoder().encode(T).slice(0, 14))).toContain('ชื่อ'); expect(decodeText(new Uint8Array())).toBe('')
  })
  it('CSV ธนาคาร', () => {
    expect(bankRows(parseCSV('Date,Description,Amount\n01/02/2026,โอนเข้า,"1,500.00"\n2026-02-03,จ่าย,-200\n'))).toEqual([{ date: '2026-02-01', desc: 'โอนเข้า', amount: 1500 }, { date: '2026-02-03', desc: 'จ่าย', amount: -200 }])
    expect(bankRows(parseCSV('บัญชี xxx\nวันที่,รายการ,ถอนเงิน,ฝากเงิน,ยอดคงเหลือ\n5/12/2569,ค่าน้ำ,"1,000.00",,5000\n6/12/2569,รับโอน,,300,5300\nรวม,,1000,300,\n'))).toEqual([{ date: '2026-12-05', desc: 'ค่าน้ำ', amount: -1000, balance: 5000 }, { date: '2026-12-06', desc: 'รับโอน', amount: 300, balance: 5300 }])
    expect(bankRows([['2026-02-03', 'x', '5']])).toHaveLength(1); expect(bankRows([])).toEqual([])
  })
})
