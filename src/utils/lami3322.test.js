import { describe, it, expect, vi, beforeEach } from 'vitest'
const listDocs = vi.fn()
const st = {}
vi.mock('../core/db.js', () => ({ listDocs: (...a) => listDocs(...a) }))
vi.mock('../core/store.js', () => ({ getState: k => st[k] }))
import { loadRolePermissions, roleSeesCost } from '../core/permissions.js'
import { seesCost, costRows } from './costView.js'
import { loadPeople, staffAsUsers } from './shopPeople.js'
import { hrDueText } from './hrAsk.js'

describe('v1.0.3322 เห็นต้นทุนตามตำแหน่ง', () => {
  beforeEach(() => { listDocs.mockReset(); st.role = 'sales'; st.user = { uid: 'u1', role: 'sales' } })
  it('เซลส์ซ่อนไว้ก่อน (v1.0.3326) · เอาติ๊กออกแล้วเห็น · ตำแหน่งอื่นเห็นตามเดิม · มีสิทธิ์เสริมการเงินยังเห็น', async () => {
    listDocs.mockResolvedValueOnce([{ id: 'sales', modules: ['dms'] }]); await loadRolePermissions(true)
    expect(seesCost()).toBe(false)
    listDocs.mockResolvedValueOnce([{ id: 'sales', modules: ['dms'], hideCost: false }]); await loadRolePermissions(true)
    expect(seesCost()).toBe(true)
    listDocs.mockResolvedValueOnce([{ id: 'sales', modules: ['dms'], hideCost: true }]); await loadRolePermissions(true)
    expect(seesCost()).toBe(false)
    expect(roleSeesCost('manager')).toBe(true)
    expect(roleSeesCost('sales', ['finance'])).toBe(true)
    expect(costRows([{ รุ่น: 'S07', ราคา: 1, ต้นทุน: 2, กำไร: 3 }])).toEqual([{ รุ่น: 'S07', ราคา: 1 }])
  })
  it('v1.0.3327 กำไรขั้นต้น/Margin ก็ไม่ออกใน Excel', () => expect(costRows([{ ราคา: 1, กำไรขั้นต้น: 2, Margin: 3 }], false)).toEqual([{ ราคา: 1 }]))
  it('ส่งออกครบเมื่อเห็นต้นทุน', () => expect(costRows([{ ต้นทุน: 2 }], true)).toEqual([{ ต้นทุน: 2 }]))
})
describe('v1.0.3322 HR ประกาศแล้วต้องถึงคน', () => {
  it('อ่านทะเบียนผู้ใช้ไม่ได้ ใช้ทะเบียนพนักงานที่ผูกบัญชี', async () => {
    listDocs.mockImplementation(async c => { if (c === 'users') throw new Error('denied'); return [{ id: 's1', uid: 'a', firstName: 'ก', dept: 'ขาย', companyIds: ['c1', 'c2'] }, { id: 's2', firstName: 'ไม่มีบัญชี' }, { id: 's3', uid: 'b', status: 'inactive' }] })
    const p = await loadPeople()
    expect(p.map(u => u.uid)).toEqual(['a'])
    expect(p[0].companyMemberships).toEqual([{ companyId: 'c1', department: 'ขาย' }, { companyId: 'c2', department: 'ขาย' }])
  })
  it('ไม่มีบริษัทก็ยังนับแผนก', () => expect(staffAsUsers([{ uid: 'x', dept: 'บัญชี' }])[0].companyMemberships).toEqual([{ companyId: null, department: 'บัญชี' }]))
})
it('v1.0.3322 HR อ่านรายการจ่ายไม่ได้ ต้องไม่บอกว่าจ่ายครบ', () => {
  expect(hrDueText({ today: '2026-12-29', payKnown: false })).not.toContain('ไม่มีเงินเดือนค้าง')
  expect(hrDueText({ today: '2026-12-29' })).toContain('ไม่มีเงินเดือนค้าง')
})

import { waitingRows, payWrites } from './cashierFlow.js'
import { ownOrTeam } from './sellerView.js'
describe('v1.0.3322 เซลส์ขายของแต่ง', () => {
  const s = { id: 'a1', awaitPay: true, customerName: 'มาลี', total: 3000, items: [{ name: 'ฟิล์ม', qty: 1 }] }
  it('ขึ้นรอเก็บที่จุดรับเงิน จ่ายครบหรือยกเลิกแล้วหาย ของเก่าที่เปิดบิลไปแล้วไม่ซ้ำ', () => {
    const [r, x] = waitingRows({ sales: [s, { ...s, id: 'a2', paidAt: '2026-12-29' }, { ...s, id: 'a3', cancelled: true }, { ...s, id: 'a4', awaitPay: undefined, billId: 'b' }], today: '2026-12-29' })
    expect([r.key, r.amount, x]).toEqual(['acc:a1', 3000, undefined])
    expect(payWrites(r, 1000, '2026-12-29')).toEqual([{ col: 'accessory_sales', id: 'a1', patch: { paidSoFar: 1000 } }])
    expect(payWrites(r, 3000, '2026-12-29')[0].patch).toEqual({ paidSoFar: 3000, paidAt: '2026-12-29' })
  })
})
it('v1.0.3322 ใบลา/ใบเบิก: เซลส์เห็นของตัวเอง HR เห็นทั้งร้าน', async () => {
  listDocs.mockReset(); listDocs.mockResolvedValue([])
  st.role = 'sales'; st.user = { uid: 'u1', role: 'sales', displayName: 'วิภา' }
  const rows = [{ staff: 'วิภา' }, { staff: 'กมล' }, { staff: 'กมล', createdByUid: 'u1' }]
  expect(await ownOrTeam(rows, 'staff')).toEqual([rows[0], rows[2]])
  st.role = 'hr'; expect(await ownOrTeam(rows, 'staff')).toHaveLength(3)
  st.role = 'finance'; expect(await ownOrTeam(rows, 'staff', ['finance'])).toHaveLength(3)
})
