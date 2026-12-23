import { describe, it, expect } from 'vitest'
import { parseLineCommand } from '../../workers/daily-report.js'
import { parseLamiCommand, runLamiCommand } from './lamiCommands.js'
import { giftPlan, parseGiftCmd } from './giftForm.js'
import { saleTotals } from './saleDoc.js'
import { linkPlan, linkMore, linkNeeds, linkSellerNotices } from './docLinks.js'
import { parseDocReply, catFromWords } from './docReader.js'

const T = '2026-12-24', now = '2026-12-23T23:00:00.000Z'
const bk = { id: 'b1', bookingNo: 'BK-9', custName: 'สมศรี ทดสอบ', phone: '0812345678', brand: 'DEEPAL', model: 'S05', price: 799000, down: 199000, financeAmount: 600000, financeCo: 'TTB', deliveryDate: '2026-12-30', salesName: 'วิภา', status: 'รอรถ' }
const ctx = { today: T, now, by: 'กอล์ฟ', byUid: 'u1', staff: [], bookings: [bk], customers: [], catalog: [], existing: {} }
const read = link => parseDocReply(JSON.stringify({ category: 'gift_form', title: 'เอกสาร', summary: 's', keyPoints: ['k'], link }))
const items = [{ name: 'ฟิล์มกรองแสง', detail: 'รอบคัน', price: 8000, free: true }, { name: 'ชุดแต่ง', detail: '', price: 15000, free: false }, { name: 'พรม', detail: '', price: 0, free: true }]

describe('v1.0.2945 ใบเบิกของแถม/ของแต่ง', () => {
  it('ลงรายการในใบจอง: แถม ≠ ซื้อเพิ่ม และยอดเก็บวันรับรถเพิ่มเฉพาะที่ซื้อ', () => {
    const p = giftPlan({ items }, bk), f = n => p.patch.sale.items.find(i => i.name === n)
    expect(f('ฟิล์มกรองแสง')).toMatchObject({ giftValue: 8000, salePrice: '', detail: 'รอบคัน' })
    expect(f('ชุดแต่ง')).toMatchObject({ salePrice: 15000, giftValue: '' })
    expect(f('พรม').detail).toBe('แถม')
    expect(p.patch.sale.items.filter(i => i.name === 'พรม')).toHaveLength(1)
    const a = { ...bk, ...p.patch }
    expect(saleTotals(a).balance - saleTotals(bk).balance).toBe(15000)
    expect(p.rows.join()).toContain('เพิ่มขึ้น 15,000 บาท')
    expect(giftPlan({ items }, a).patch).toEqual({}) // โยนซ้ำ = ไม่ลงซ้ำ
  })
  it('ใบจองที่ทำจากใบเสนอราคา: ของที่เพิ่มทีหลังไม่หลุดเข้ายอดจัด', () => {
    const q = { ...bk, financeAmount: 605000, sale: { items: [{ name: 'กล้อง', salePrice: 5000 }] } }
    const p = giftPlan({ items: [items[1]] }, q)
    expect(p.patch.sale.loanShift).toBe(5000)
    expect(saleTotals({ ...q, ...p.patch }).balance - saleTotals(q).balance).toBe(15000)
  })
  it('ยอดไม่ตรงกับที่กรอกไว้ = เตือน ไม่ทับ · เกินงบของแถม = เตือน', () => {
    const b = { ...bk, sale: { giftBudget: 5000, items: [{ name: 'ฟิล์มกรองแสง', giftValue: 6000 }] } }
    const p = giftPlan({ items: [items[0], { name: 'กล้องหน้า', detail: '', price: 3000, free: true }] }, b)
    expect(p.patch.sale.items[0].giftValue).toBe(6000)
    expect(p.warn.join('|')).toMatch(/ไม่แก้ให้.*เกินงบ 4,000/)
  })
  it('อ่านเอกสาร → แก้ใบจอง + งานเตรียมของก่อนวันส่งมอบ + บอกเซลส์', () => {
    const r = read([{ custName: 'นางสมศรี ทดสอบ', phone: '081 234 5678', items: [{ name: 'ฟิล์ม', price: '8,000', free: true }, { name: 'กล้อง', price: 4500 }, { price: 3 }] }])
    expect(r.links[0].items).toEqual([{ name: 'ฟิล์ม', detail: '', price: 8000, free: true }, { name: 'กล้อง', detail: '', price: 4500, free: false }])
    expect(linkNeeds(r)).toMatchObject({ bookings: true, customers: true })
    const p = linkPlan(r, ctx)
    expect(p.updates[0]).toMatchObject({ col: 'bookings', id: 'b1', before: { sale: null } })
    expect(p.tasks[0]).toMatchObject({ dueDate: '2026-12-29', assignedTo: 'วิภา', desc: 'ฟิล์ม, กล้อง' })
    expect(linkMore(r, ctx).join()).toContain('🛒 ลูกค้าซื้อ กล้อง 4,500 บาท')
    expect(linkSellerNotices(r, p, ctx)[0].names).toEqual(['วิภา'])
    const again = linkPlan(r, { ...ctx, bookings: [{ ...bk, ...p.updates[0].patch }] })
    expect([again.updates.length, again.tasks.length]).toEqual([0, 0])
  })
  it('ไม่พบใบจอง = ไม่เดา · คำที่พิมพ์', () => {
    const r = read([{ custName: 'ใคร ไม่รู้', items: [{ name: 'ฟิล์ม', free: true }] }])
    expect(linkPlan(r, ctx).updates).toEqual([])
    expect(catFromWords('ใบเบิกของแถม')).toBe('gift_form')
    expect(catFromWords('ราคาของแต่ง')).toBe('accessory_list')
  })
})

describe('พิมพ์สั่งลงของแถม', () => {
  it('จับคำสั่ง ไม่จับคำถาม', () => {
    expect(parseGiftCmd('แถมฟิล์มให้วิภา')).toEqual({ q: 'วิภา', items: [{ name: 'ฟิล์ม', detail: '', price: 0, free: true }] })
    expect(parseGiftCmd('ใส่ของแถมวิภา ฟิล์มเซรามิก 8000 พรม')).toEqual({ q: 'วิภา', items: [{ name: 'ฟิล์มเซรามิก', detail: '', price: 8000, free: true }, { name: 'พรม', detail: '', price: 0, free: true }] })
    expect(parseGiftCmd('วิภาซื้อชุดแต่งเพิ่ม 15,000')).toEqual({ q: 'วิภา', items: [{ name: 'ชุดแต่ง', detail: '', price: 15000, free: false }] })
    expect(parseGiftCmd('ใส่ของแถม BK-1000 ฟิล์ม 8000').q).toBe('BK-1000')
    for (const q of ['แถมฟิล์มให้ลูกค้าไหม', 'วิภาแถมอะไรไปบ้าง', 'S07 แถมประกันไหม', 'วิภาซื้อชุดแต่ง', 'วิภาซื้อประกันแล้ว', 'แถมอะไรให้วิภา']) expect(parseGiftCmd(q)).toBeNull()
    expect(parseLineCommand('แถมฟิล์มให้วิภา')).toMatchObject({ type: 'giftset', q: 'วิภา' })
  })
  it('LAMI: มีใบจอง → ปุ่มลงใบจอง แล้วบันทึกจริง', async () => {
    const c = { id: 'c1', firstName: 'สมศรี', lastName: 'ทดสอบ', phone: '0812345678', stage: 'booking', bookingId: 'b1' }
    const cmd = parseLamiCommand('แถมฟิล์มให้สมศรี', [c], T)[0], saved = []
    expect(cmd).toMatchObject({ kind: 'bkgift' })
    const msg = await runLamiCommand(cmd, { db: { listDocs: async () => [bk], updateDocData: async (...a) => saved.push(a) } })
    expect(msg).toContain('🎁 ลงในใบจอง สมศรี ทดสอบ · BK-9 แล้ว')
    expect(saved[0][2].sale.items.find(i => i.name === 'ฟิล์ม')).toBeTruthy()
  })
})
