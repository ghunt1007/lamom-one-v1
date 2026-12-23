import { it, expect, vi, beforeEach } from 'vitest'
const db = { rows: [], writes: [] }
vi.mock('../core/db.js', () => ({
  listDocs: vi.fn(async () => db.rows), readDoc: vi.fn(async (c, id) => db.rows.find(x => x.id === id) || null),
  updateDocData: vi.fn(async (c, id, d) => { db.writes.push([id, d]) }),
}))
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [] }))
const { bookingNow, undoFinBooking } = await import('./finBookingSync.js')
const A = { id: 'a', customerId: 'c', model: 'S05', finStatus: 'ผ่าน' }, B = { ...A, id: 'b', bookingNo: 'BK9' }
beforeEach(() => { db.writes = [] })
it('ใบที่ถูกลบเพราะซ้ำ → ยกเลิกผลที่ใบที่เหลือ', async () => {
  db.rows = [{ ...A, deleted: true }, B]
  expect((await bookingNow('a')).id).toBe('b')
  await undoFinBooking({ id: 'a', patch: { finStatus: 'ผ่าน' }, before: { finStatus: 'รอผล' } })
  expect(db.writes).toEqual([['b', { finStatus: 'รอผล', __fromSheet: true }]])
})
it('ถอนแล้วย้ายเงินไปใบใหม่ / ใบปกติ', async () => {
  db.rows = [{ ...A, status: 'ถอนจอง', newBookingNo: 'BK9' }, { ...B, model: 'S07' }]
  expect((await bookingNow('a')).id).toBe('b')
  db.rows = [A, B]
  expect((await bookingNow('a')).id).toBe('a')
  expect(await bookingNow('zz')).toBe(null)
})
