// (v1.0.2967) ถามต่อหลังโยนเอกสาร: ใบล่าสุดทำอะไรต่อได้ · ลูกค้าส่งอะไรมาแล้ว · เอกสารเดือนนี้
import { describe, it, expect } from 'vitest'
import { docAskSpec, docAskAnswer } from './docAsk.js'
import { salesAlias } from './salesPhrase.js'

const today = '2026-12-24', cats = { customer_doc: { icon: '🪪', label: 'เอกสารลูกค้า' }, campaign: { icon: '🎁', label: 'แคมเปญ' } }
const doc = o => ({ id: 'd', createdAt: '2026-12-24T03:00:00Z', status: 'saved', category: 'customer_doc', title: 'บัตรประชาชน', ...o })
const next = (d, q = 'บันทึกแล้วทำอะไรต่อ') => docAskAnswer({ docs: d ? [d] : [], cats }, docAskSpec(q), { today }).text

describe('เอกสารล่าสุดทำอะไรต่อ', () => {
  it('รู้ลูกค้า → บอกคำสั่งพร้อมชื่อ', () => {
    const d = doc({ savedTo: { customerId: 'c', customerName: 'มาลี ทดสอบ' } })
    expect(next(d)).toMatch(/ทำใบเสนอให้ มาลี[\s\S]*ยื่นไฟแนนซ์ให้ มาลี/)
    expect(next(d, 'ทำใบจองจากเอกสารล่าสุด')).toMatch(/ทำใบจองให้ มาลี/)
    expect(next(d, 'ทำใบจองจากเอกสารล่าสุด')).not.toMatch(/ยื่นไฟแนนซ์/)
  })
  it('ยังไม่บันทึก · ไม่มีเจ้าของ · เอกสารร้าน · ไม่มีเลย', () => {
    expect(next(doc({ status: 'read', customerName: 'มาลี' }))).toMatch(/ยังไม่บันทึก/)
    expect(next(doc({}))).toMatch(/ยังไม่ได้ผูก/)
    expect(next(doc({ category: 'campaign' }))).toMatch(/เอกสารของร้าน/)
    expect(next(null)).toMatch(/ยังไม่มีเอกสาร/)
  })
  it('เอกสารที่โยนเดือนนี้ = ทั้งเดือน ไม่ใช่วันนี้', () => {
    expect(docAskSpec('เอกสารที่โยนเดือนนี้')).toMatchObject({ mode: 'list', day: 'month' })
    expect(docAskSpec('เอกสารที่โยนวันนี้')).toMatchObject({ mode: 'list', day: 'today' })
  })
  it('ประโยคถามต่อ', () => {
    expect(salesAlias('มาลีส่งอะไรมาแล้วบ้าง')).toBe('มาลีส่งเอกสารอะไรมาแล้ว')
    expect(salesAlias('เอกสารมาลีครบส่งแบงก์ได้ยัง')).toBe('เอกสารมาลีครบหรือยัง')
    expect(salesAlias('เปลี่ยนเอกสารล่าสุดเป็นของมาลี')).toBe('เอกสารล่าสุดเป็นของมาลี')
    expect(salesAlias('ลูกค้าส่งอะไรมาบ้าง')).not.toBe('ลูกค้าส่งเอกสารอะไรมาแล้ว')
  })
})

describe('ย้ายเจ้าของเอกสารล่าสุด (LINE)', () => {
  it('เปลี่ยน/ย้ายเอกสารล่าสุด', async () => {
    const { parseLastDocCmd } = await import('../../workers/lineDoc.js')
    for (const t of ['เปลี่ยนเอกสารล่าสุดเป็นของมาลี', 'ย้ายเอกสารล่าสุดไปมาลี', 'ย้ายเอกสารล่าสุดไปแฟ้มมาลี']) expect(parseLastDocCmd(t)).toMatchObject({ act: 'to', q: 'มาลี' })
    expect(parseLastDocCmd('เอกสารล่าสุดของมาลี')).toBe(null)
    expect(parseLastDocCmd('เอกสารเมื่อกี้ของมาลี')).toMatchObject({ act: 'to' })
  })
})

describe('ลูกค้าคนนี้ติดอะไรอยู่', () => {
  it('จับคำถามหลายแบบ ไม่ชนคำสั่งอื่น', async () => {
    const { custAsk } = await import('./custAsk.js')
    for (const t of ['ทำไมมาลียังไม่จอง', 'มาลีติดเรื่องอะไรอยู่', 'โอกาสปิดมาลีกี่เปอร์เซ็นต์', 'มาลีคุ้มไหมที่จะตาม', 'ควรเสนออะไรให้มาลี', 'มาลีจะซื้อไหม']) expect(custAsk(t), t).toEqual({ who: 'มาลี', topic: 'why' })
    expect(custAsk('มาลีซื้อสดหรือผ่อน')).toEqual({ who: 'มาลี', topic: 'paytype' })
    expect(custAsk('มาลีสะดวกคุยกี่โมง')).toEqual({ who: 'มาลี', topic: 'notes' })
    expect(custAsk('มาลีเทียบกับรุ่นไหนอยู่')).toEqual({ who: 'มาลี', topic: 'rival' })
    for (const t of ['ทำไมลูกค้าไม่จอง', 'ทำไมใครไม่จอง', 'ลูกค้าติดเรื่องอะไรบ้าง']) expect(custAsk(t), t).toBe(null)
  })
  it('สรุปข้อเท็จจริง + สิ่งที่ควรทำก่อน', async () => {
    const { custAskLine } = await import('./custAsk.js')
    const c = { firstName: 'มาลี', interestedModel: 'DEEPAL S07' }
    expect(custAskLine('why', { c, quotes: [], today })).toMatch(/ยังไม่เคยได้ใบเสนอ[\s\S]*ทำใบเสนอให้ มาลี S07/)
    const q = { status: 'sent', createdDate: '2026-12-20', vehicleLabel: 'S07' }
    expect(custAskLine('why', { c: { ...c, lastContactAt: '2026-12-10' }, quotes: [q], today })).toMatch(/14 วันก่อน[\s\S]*โทรถาม/)
    expect(custAskLine('why', { c: { ...c, lastContactAt: '2026-12-23' }, quotes: [q], today })).toMatch(/นัดลองขับ มาลี/)
    expect(custAskLine('why', { c, b: { status: 'รอรถ', model: 'S07' }, today })).toMatch(/จองแล้ว/)
    expect(custAskLine('paytype', { c, quotes: [{ ...q, payType: 'cash' }] })).toMatch(/ซื้อสด/)
  })
})
