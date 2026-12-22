import { describe, it, expect } from 'vitest'
import { cleanCommissionRows, commissionCheck, mergeCommission, commissionLines, commissionAskText, historySafe } from './commissionDoc.js'
import { parseDocReply, NO_KB_CATEGORIES, docPending } from './docReader.js'
const d = (id, n, x = {}) => ({ id, bookingNo: 'BK-' + id, custName: n, model: 'S07', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-15', salesName: 'วิภา', ...x })
const bk = [d('1', 'สมชาย ทดสอบ', { totalIncome: 12000 }), d('2', 'มานี ทดสอบ', { totalIncome: 9000 }), d('3', 'วิชัย ทดสอบ', { totalIncome: 7000 }), d('4', 'จ่ายแล้ว ทดสอบ', { comPaid: 'Y' }), d('5', 'คนละเซลส์ ทดสอบ', { salesName: 'อื่น' }), d('6', 'คนละเดือน ทดสอบ', { actualDeliveryDate: '2026-10-01' })]
const run = rows => commissionCheck(cleanCommissionRows(rows), bk)
describe('ใบแจ้งค่าคอม เทียบใบจอง', () => {
  it('รวมหลายบรรทัดของคันเดียวกัน จับยอดขาด และคันที่ตกหล่น', () => {
    const c = run([{ custName: 'สมชาย ทดสอบ', amount: '10,000' }, { bookingNo: 'BK-1', amount: 2000 }, { custName: 'นาง มานี ทดสอบ', amount: 8000 }])
    expect(c.rows.map(x => x.state)).toEqual(['same', 'less'])
    expect(c.short).toBe(1000); expect(c.month).toBe('2026-11'); expect(c.omitted.map(b => b.id)).toEqual(['3'])
    expect(commissionLines(c).join('\n')).toContain('วิชัย'); expect(commissionAskText(c)).toContain('ขาด 1,000')
  })
  it('ครบทุกคัน → บอกว่าตรง ไม่มีข้อความทวง', () => {
    const c = run([{ bookingNo: 'BK-1', amount: 12000 }, { bookingNo: 'BK-2', amount: 9000 }, { bookingNo: 'BK-3', amount: 7000 }])
    expect(commissionLines(c).at(-1)).toContain('✅'); expect(commissionAskText(c)).toBe('')
  })
  it('อ่านใบได้แค่บางส่วน → ไม่บอกว่าคันไหนตกหล่น และไม่มีข้อความทวง', () => {
    const c = commissionCheck(cleanCommissionRows([{ bookingNo: 'BK-1', amount: 12000 }, { bookingNo: 'BK-2', amount: 8000 }]), bk, { whole: false })
    expect(c.omitted).toEqual([]); expect(commissionAskText(c)).toBe(''); expect(commissionLines(c).join('\n')).toContain('บางส่วน'); expect(commissionLines(c).join('\n')).not.toContain('✅')
  })
  it('หลายหน้าของเดือนเดียวกัน → รวมก่อนเทียบ · หน้าซ้ำไม่นับยอดซ้ำ · แบ่งไฟล์ยังอ่านไม่ครบ = ไม่ฟันธง', () => {
    const p1 = cleanCommissionRows([{ bookingNo: 'BK-1', amount: 12000 }, { bookingNo: 'BK-2', amount: 9000 }]), p2 = cleanCommissionRows([{ bookingNo: 'BK-3', amount: 7000 }])
    const g = mergeCommission([{ id: 1, rows: p1, month: '2026-11', ok: true }, { id: 2, rows: p2, month: '2026-11', ok: true }, { id: 3, rows: p1, month: '2026-11', ok: true }, { id: 4, rows: p2, month: '2026-10', ok: true }])
    expect(g.map(x => x.ids)).toEqual([[1, 2, 3], [4]])
    const c = commissionCheck(g[0].rows, bk, g[0]); expect(c.omitted).toEqual([]); expect(c.total).toBe(28000); expect(commissionLines(c).at(-1)).toContain('✅')
    expect(mergeCommission([{ id: 1, rows: p1, month: '2026-11', ok: true, grp: 9, grpN: 2 }])[0].whole).toBe(false)
    expect(mergeCommission([{ id: 1, rows: p1, month: '', ok: true, grp: 9, grpN: 2 }, { id: 2, rows: p2, month: '2026-11', ok: true, grp: 9, grpN: 2 }])[0]).toMatchObject({ ids: [1, 2], whole: true })
  })
  it('ไม่เก็บตัวเลขลงประวัติ/คลังความรู้', () => {
    const r = parseDocReply(JSON.stringify({ category: 'commission_list', title: 'ค่าคอม วิภา', summary: 'ได้ 12,000', memory: 'ได้ 12,000', keyPoints: ['12,000'], cars: [{ custName: 'สมชาย', amount: 12000 }] }))
    expect(r.cars).toHaveLength(1); expect(NO_KB_CATEGORIES).toContain('commission_list')
    const h = historySafe(r); expect(JSON.stringify([h.title, h.summary, h.keyPoints, h.memory, docPending(h)])).not.toContain('12')
    expect(historySafe({ category: 'other', summary: 'x' }).summary).toBe('x')
  })
})
