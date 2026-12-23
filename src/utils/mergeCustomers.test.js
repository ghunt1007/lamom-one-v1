import { describe, it, expect, vi, beforeEach } from 'vitest'
const db = { rows: {}, writes: [], deny: null }
vi.mock('../core/db.js', () => ({
  listDocs: vi.fn(async (col, f) => { if (db.deny?.('read', col)) throw new Error('denied'); const [field, , v] = f[0]; return (db.rows[col] || []).filter(d => field.split('.').reduce((o, k) => o?.[k], d) === v) }),
  updateDocData: vi.fn(async (col, id, data) => { if (db.deny?.('update', col)) throw new Error('denied'); db.writes.push({ col, id, data }) }),
}))
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [] }))
const { mergePatch, mergeCustomerRecords, MERGE_CORE } = await import('./mergeCustomers.js')
beforeEach(() => { db.rows = {}; db.writes = []; db.deny = null })

describe('mergePatch', () => {
  it('รวม 3 เรคคอร์ด หมายเหตุ/แท็ก/เบอร์สองไม่หาย และไม่ทับของเดิม', () => {
    const p = mergePatch({ id: 'a', phone: '0811111111', notes: 'A', tags: ['x'], budget: 900000, stage: 'lead' }, [
      { id: 'b', phone: '+66811111111', notes: 'B', tags: ['y'], budget: 500000, email: 'b@x.co', stage: 'lead', vip: true },
      { id: 'c', phone: '0822222222', notes: 'C', occupation: 'ค้าขาย', stage: 'pp', docsReady: { idcard: true } },
    ])
    expect(p.notes).toBe('A | B | C | เบอร์สำรอง 0822222222')
    expect(p.tags).toEqual(['x', 'y'])
    expect([p.email, p.occupation, p.vip, p.stage, p.mergedFrom]).toEqual(['b@x.co', 'ค้าขาย', true, 'pp', ['b', 'c']])
    expect(p.docsReady).toEqual({ idcard: true })
    expect('budget' in p || 'phone' in p).toBe(false)
  })
  it('เรคคอร์ดเก่าเสียดีลแต่อีกอันจองแล้ว → กลับมาเป็นลูกค้าที่จอง', () => {
    const p = mergePatch({ id: 'a', isLost: true, lostReason: 'แพง', stage: 'pp' }, [{ id: 'b', stage: 'booking', bookingId: 'bk1', isLost: false }], 'T')
    expect([p.isLost, p.stage, p.bookingId, p.prevLostReason]).toEqual([false, 'booking', 'bk1', 'แพง'])
  })
  it('อันที่เก็บยังเดินอยู่ อีกอันเสียดีล → ไม่ถูกทำให้เสียดีล · ซื้อคันที่สองเอาอันล่าสุด', () => {
    const p = mergePatch({ id: 'a', stage: 'lead' }, [{ id: 'b', stage: 'pp', isLost: true, lostReason: 'x' }])
    expect(['isLost' in p, 'stage' in p, 'lostReason' in p]).toEqual([false, false, false])
    const q = mergePatch({ id: 'a', stage: 'delivered', bookingId: 'old', stageChangedAt: '2026-01-01' }, [{ id: 'b', stage: 'booking', bookingId: 'new', stageChangedAt: '2026-12-01' }])
    expect([q.stage, q.bookingId]).toEqual(['booking', 'new'])
  })
  it('รวมซ้ำหลังย้ายไม่ครบ หมายเหตุไม่ซ้อน', () => {
    expect(mergePatch({ id: 'a', notes: 'A | B', tags: [], mergedFrom: ['b'] }, [{ id: 'b', notes: 'B' }])).toEqual({})
  })
})

describe('mergeCustomerRecords', () => {
  const fill = () => { for (const c of [...MERGE_CORE, 'csat']) db.rows[c] = [{ id: `${c}1`, customerId: 'b' }, { id: `${c}2`, customerId: 'zz' }]; db.rows.ai_documents = [{ id: 'd1', savedTo: { customerId: 'b' } }] }
  it('ย้ายทุกอย่างก่อน แล้วจึงลบพร้อมชี้ไปเรคคอร์ดใหม่', async () => {
    fill()
    const res = await mergeCustomerRecords({ id: 'a' }, [{ id: 'b' }])
    expect([res.moved, res.removed, res.kept]).toEqual([MERGE_CORE.length + 2, ['b'], []])
    const last = db.writes.at(-1)
    expect([last.col, last.id, last.data.deleted, last.data.mergedInto]).toEqual(['customers', 'b', true, 'a'])
    expect(db.writes.find(w => w.col === 'bookings').data).toEqual({ customerId: 'a', __fromSheet: true })
    expect(db.writes.find(w => w.col === 'ai_documents').data).toEqual({ 'savedTo.customerId': 'a' })
  })
  it('ย้ายใบเสนอไม่ได้ → ไม่ลบเรคคอร์ดซ้ำ · ของเสริมไม่มีสิทธิ์ → ไม่ขวาง', async () => {
    fill(); db.deny = (op, c) => op === 'update' && c === 'quotations'
    const res = await mergeCustomerRecords({ id: 'a' }, [{ id: 'b' }])
    expect(res.kept).toEqual([{ id: 'b', cols: ['quotations'] }])
    expect(db.writes.some(w => w.col === 'customers' && w.data.deleted)).toBe(false)
    db.deny = (op, c) => c === 'csat'
    expect((await mergeCustomerRecords({ id: 'a' }, [{ id: 'b' }])).removed).toEqual(['b'])
  })
})
