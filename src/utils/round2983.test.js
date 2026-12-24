// (v1.0.2983) ไฟแนนซ์มีเงื่อนไข / คนค้ำ
import { describe, it, expect } from 'vitest'
import { condFinAsk, condFinAnswer, condText, guarDocs, guarSavedLine } from './finCond.js'
import { parseOpsSpec } from './opsQuestions.js'
const doc = (o = {}) => ({ id: 'd', category: 'customer_doc', status: 'saved', title: 'บัตรประชาชน สมศรี', savedTo: { customerId: 'c1', other: 'สมศรี ดี', docTypes: ['บัตรประชาชน'] }, ...o })
const app = (note, o = {}) => ({ id: 'a', customerId: 'c1', custName: 'วิภา ใจดี', bank: 'KBank', status: 'pending', note, ...o })
const C = [{ id: 'c1', firstName: 'วิภา', lastName: 'ใจดี' }]
describe('v1.0.2983', () => {
  it.each([['ลูกค้าคนไหนต้องมีคนค้ำ', 'guar'], ['ใครต้องหาคนค้ำ', 'guar'], ['แบงก์ให้หาคนค้ำมีใครบ้าง', 'guar'], ['ใครมีคนค้ำแล้ว', 'has'], ['ใครติดเงื่อนไขไฟแนนซ์', 'cond'], ['ใครอนุมัติแบบมีเงื่อนไข', 'cond'], ['ไฟแนนซ์มีเงื่อนไขมีใครบ้าง', 'cond'], ['คนค้ำวิภาชื่ออะไร', 'who'], ['ผู้ค้ำของวิภาคือใคร', 'who'], ['วิภามีคนค้ำหรือยัง', 'who'], ['ใครค้ำให้วิภา', null]])('%s → %s', (q, m) => { if (m) { expect(condFinAsk(q)?.m).toBe(m); expect(parseOpsSpec(q)?.kind).toBe('condfin'); if (m === 'who') expect(condFinAsk(q).name).toBe('วิภา') } })
  it.each(['วิภาต้องมีคนค้ำไหม', 'คนค้ำใช้เอกสารอะไร', 'คนค้ำต้องใช้อะไรบ้าง', 'ไม่มีคนค้ำได้ไหม', 'จด วิภา คนค้ำชื่อสมหมาย', 'ต้องมีคนค้ำไหม', 'โปรมีเงื่อนไขอะไร'])('ไม่แย่ง: %s', q => expect(condFinAsk(q)).toBe(null))
  it('อ่านเงื่อนไขล่าสุดจากหมายเหตุ', () => expect(condText(app('โน้ตเดิม\nเงื่อนไขไฟแนนซ์: ขอผู้ค้ำ 1 คน (AI อ่านเอกสาร 20/12/2569)'))).toBe('ขอผู้ค้ำ 1 คน'))
  it('รายการ: แยกเรื่องคนค้ำ + บอกเอกสารผู้ค้ำที่ได้แล้ว · ปิดเคสแล้วไม่นับ', () => {
    const apps = [app('เงื่อนไขไฟแนนซ์: ขอผู้ค้ำ'), app('เงื่อนไขไฟแนนซ์: ขอสเตทเมนต์เพิ่ม', { id: 'b', customerId: 'c2', custName: 'มานะ' }), app('เงื่อนไขไฟแนนซ์: ขอผู้ค้ำ', { id: 'x', status: 'approved' })]
    expect(condFinAnswer({ m: 'cond' }, { apps }).n).toBe(2)
    const g = condFinAnswer({ m: 'guar' }, { apps, docs: [doc()] })
    expect(g.n).toBe(1); expect(g.text).toContain('สมศรี ดี: ได้ บัตรประชาชน · ขาด ทะเบียนบ้าน, เอกสารรายได้')
  })
  it('คนค้ำของวิภา: เอกสาร + โน้ต · ไม่มี = บอกวิธีใส่', () => {
    expect(condFinAnswer({ m: 'who', name: 'วิภา' }, { customers: C, docs: [doc()], notes: [{ customerId: 'c1', text: 'คนค้ำชื่อสมศรี 081', time: '2026-12-20' }] }).text).toMatch(/สมศรี ดี[\s\S]*คนค้ำชื่อสมศรี/)
    expect(condFinAnswer({ m: 'who', name: 'วิภา' }, { customers: C }).text).toContain('ยังไม่มีในระบบ')
    expect(condFinAnswer({ m: 'who', name: 'มานะ' }, { customers: C, docs: [doc()] }).n).toBe(0)
  })
  it('มีคนค้ำแล้ว: โน้ต "ต้องหาคนค้ำ" ไม่นับ', () => {
    expect(condFinAnswer({ m: 'has' }, { customers: C, notes: [{ customerId: 'c1', text: 'แบงก์ให้หาคนค้ำ' }] }).n).toBe(0)
    expect(condFinAnswer({ m: 'has' }, { customers: C, notes: [{ customerId: 'c1', text: 'คนค้ำชื่อสมศรี' }] }).n).toBe(1)
  })
  it('บันทึกเอกสารผู้ค้ำ: รวมใบก่อนหน้า บอกที่ยังขาด และแบงก์ที่รอ', () => {
    const r = { category: 'customer_doc', title: 'สลิปเงินเดือน', customer: { docTypes: ['สลิปเงินเดือน'] } }
    expect(guarSavedLine('c1', 'สมศรี ดี', r, [doc()], [app('เงื่อนไขไฟแนนซ์: ขอผู้ค้ำ')])).toBe('📋 ถ้าใช้เป็นผู้ค้ำ: ยังขาด ทะเบียนบ้าน\n🏦 KBank ขอผู้ค้ำอยู่')
    expect(guarSavedLine('c1', '', r)).toBe('')
    expect(guarDocs('c2', [doc()])).toEqual([])
  })
})
