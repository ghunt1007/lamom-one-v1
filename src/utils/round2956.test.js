import { describe, it, expect } from 'vitest'
import { linkPlan, linkMore, linkAllowed, linkDenyText } from './docLinks.js'
import { parseDocReply, catFromWords } from './docReader.js'
import { faqMatch } from './shopFaq.js'
import { docReadReply } from '../../workers/lineDoc.js'

const ctx = { today: '2026-12-24', now: '2026-12-24T03:00:00.000Z', by: 'กอล์ฟ', existing: {} }
describe('v1.0.2956 ฟอร์มคำถาม–คำตอบของร้าน', () => {
  const r = parseDocReply(JSON.stringify({ category: 'shop_faq', title: 'FAQ', summary: 's', keyPoints: ['k'], link: [{ q: 'จองแล้วยกเลิกได้เงินคืนไหม', a: 'คืนเต็ม\nภายใน 7 วัน' }, { q: 'ป้ายแดงใช้ได้กี่วัน', a: '' }, { q: 'กู้ร่วมได้ไหม', a: '-' }] }))
  it('เก็บเฉพาะข้อที่ตอบแล้ว และถามได้ทันที', () => {
    const p = linkPlan(r, ctx)
    expect(p.items).toHaveLength(1)
    expect(p.items[0]).toMatchObject({ col: 'kb_articles', data: { title: 'จองแล้วยกเลิกได้เงินคืนไหม', cat: 'faq', content: 'คืนเต็ม\nภายใน 7 วัน', author: 'กอล์ฟ' } })
    expect(faqMatch([p.items[0].data], 'จองแล้วยกเลิกได้เงินคืนมั้ย')).toBeTruthy()
    expect(linkMore(r, ctx).join()).toMatch(/ยังเหลือ.*ข้อ/)
  })
  it('ตอบใหม่ = แก้ของเดิม · เหมือนเดิม = ไม่ทำอะไร', () => {
    const old = { id: 'k1', title: 'จองแล้วยกเลิกได้เงินคืนไหม', cat: 'faq', content: 'ไม่คืน', excerpt: 'ไม่คืน' }
    const p = linkPlan(r, { ...ctx, existing: { kb_articles: [old] } })
    expect(p.items).toEqual([]); expect(p.updates[0]).toMatchObject({ id: 'k1', patch: { content: 'คืนเต็ม\nภายใน 7 วัน' }, before: { content: 'ไม่คืน' } })
    expect(linkPlan(r, { ...ctx, existing: { kb_articles: [{ ...old, content: 'คืนเต็ม\nภายใน 7 วัน' }] } }).updates).toEqual([])
  })
  it('เฉพาะเจ้าของ/ผู้จัดการ', () => {
    expect(linkAllowed('shop_faq', 'sales')).toBe(false); expect(linkAllowed('shop_faq', 'manager')).toBe(true)
    expect(linkDenyText('shop_faq')).toMatch(/ให้ผู้จัดการเป็นคนโยน/)
    expect(docReadReply(r, { code: 'ABCDE', isOwner: false, today: ctx.today }).text).toContain('ให้เจ้าของหรือผู้จัดการ')
    expect(docReadReply(r, { code: 'ABCDE', isOwner: true, today: ctx.today }).text).not.toContain('ให้เจ้าของหรือผู้จัดการ')
  })
  it('คำที่พิมพ์', () => { expect(catFromWords('คำถามที่ลูกค้าถามบ่อย')).toBe('shop_faq'); expect(catFromWords('คู่มือรถ')).toBe('knowledge') })
})
describe('v1.0.2956 ทะเบียนคุมป้ายแดง', () => {
  const b1 = { id: 'b1', bookingNo: 'BK-1', custName: 'สมศรี ทดสอบ', phone: '0812345678', status: 'ส่งมอบแล้ว' }, b2 = { id: 'b2', bookingNo: 'BK-2', custName: 'มานะ ใจดี', phone: '0899999999', redPlate: 'ก 0041', status: 'ส่งมอบแล้ว' }
  const read = link => parseDocReply(JSON.stringify({ category: 'red_plate', title: 'ป้ายแดง', summary: 's', keyPoints: ['k'], link }))
  it('ใส่ป้ายแดงในใบจองที่ยังว่าง + เตือนป้ายซ้ำ/ใช้นาน', () => {
    const r = read([{ plate: 'ก-0041', custName: 'สมศรี ทดสอบ', out: '01/11/2569', deposit: 3000 }]), c = { ...ctx, bookings: [b1, b2] }
    const p = linkPlan(r, c)
    expect(p.items).toEqual([])
    expect(p.updates).toMatchObject([{ col: 'bookings', id: 'b1', patch: { redPlate: 'ก-0041' }, before: { redPlate: null } }])
    expect(linkMore(r, c).join()).toMatch(/ยังอยู่กับ มานะ.*53 วัน/)
  })
  it('มีป้ายอื่นอยู่แล้ว = ไม่ทับ · คืนแล้ว = ไม่ใส่ · ได้ป้ายขาวแล้ว = ให้ตามคืน', () => {
    expect(linkPlan(read([{ plate: 'ก-0099', bookingNo: 'BK-2' }]), { ...ctx, bookings: [b1, b2] })).toMatchObject({ updates: [], blocked: [{}] })
    expect(linkPlan(read([{ plate: 'ก-0099', bookingNo: 'BK-1', back: '2026-12-01' }]), { ...ctx, bookings: [b1] }).updates).toEqual([])
    expect(linkMore(read([{ plate: 'ก-0099', bookingNo: 'BK-1', deposit: 3000 }]), { ...ctx, bookings: [{ ...b1, whitePlate: '1กก 11' }] }).join()).toMatch(/ตามป้ายแดง ก-0099 คืน แล้วคืนมัดจำ/)
  })
  it('คำที่พิมพ์', () => { expect(catFromWords('ทะเบียนคุมป้ายแดง')).toBe('red_plate'); expect(catFromWords('รายการป้ายขาว')).toBe('plate_list') })
})
import { parseOpsSpec, plateAnswer } from './opsQuestions.js'
describe('v1.0.2956 ป้ายนี้ของใคร', () => {
  it('หาจากป้ายแดงและป้ายขาว', () => {
    for (const [q, no] of [['ป้ายแดง ก-0041 อยู่กับใคร', 'ก-0041'], ['ทะเบียน 1กข 1234 ของใคร', '1กข 1234'], ['ใครใช้ป้ายแดง ก-0041', 'ก-0041']]) expect([q, parseOpsSpec(q)]).toEqual([q, { kind: 'plate', no }])
    expect(parseOpsSpec('ป้ายแดงใครยังไม่คืน')).toEqual({ kind: 'plate' })
    const rows = [{ custName: 'เก่า', redPlate: 'ก-0041', whitePlate: '1กข 1234', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-10-01' }, { custName: 'ใหม่', redPlate: 'ก 0041', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-12-20' }]
    expect(plateAnswer(rows, { today: '2026-12-24', no: 'ก-0041' }).text).toMatch(/ใหม่.*ใช้ป้ายแดงนี้อยู่[\s\S]*เก่า.*ควรคืนแล้ว/)
    expect(plateAnswer(rows, { today: '2026-12-24', no: '1กข1234' })).toMatchObject({ n: 1 })
    expect(plateAnswer(rows, { today: '2026-12-24', no: 'ก-9' }).n).toBe(0)
  })
})
