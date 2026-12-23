// (v1.0.2868) ✍️ ร่างข้อความตอบลูกค้าใน LINE
import { describe, it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'
import { parseDraftAsk, draftFacts, draftPrompt, cleanDraft, lineDraft } from './lineDraft.js'

describe('คำขอให้ร่างข้อความ', () => {
  it('จับประโยค', () => {
    for (const q of ['ช่วยเขียนข้อความตามวิภาหน่อย', 'คิดข้อความปิดการขายวิภาให้หน่อย', 'วิภาบอกว่าแพงไป ตอบยังไงดี', 'ลูกค้าบอก BYD ถูกกว่า', 'ลูกค้าถามเรื่องแบตเสื่อม ตอบยังไงดีครับ']) expect(parseLineCommand(q), q).toMatchObject({ type: 'draft' })
  })
  it('ไม่แย่งคำสั่งอื่น', () => {
    for (const q of ['ข้อความนัดรับรถ วิภา', 'เขียนประกาศถึงทุกคน', 'ส่งโปรให้วิภา', 'วิภาบอกร้านอื่นถูกกว่า', 'วิภาไม่ตอบ', 'ตอบยังไงดี']) expect(parseDraftAsk(q), q).toBe(null)
  })
})
describe('ข้อมูลที่ส่งให้ AI', () => {
  const c = { firstName: 'วิภา', lastName: 'ใจดี', phone: '0812345678', interestedModel: 'DEEPAL S07', monthlyIncome: 99999, budget: 900000 }
  const facts = draftFacts({ c, quote: { vehicleLabel: 'S07 Max', finalPrice: 1099000, monthlyPayment: 13293, term: 84 }, notes: [{ text: 'โทรกลับ 081-234-5678 รอโบนัส' }] })
  const p = JSON.stringify(draftPrompt('วิภาบอกว่าแพง เบอร์ 0812345678 ตอบยังไงดี', { facts }))
  it('ไม่มีเบอร์ นามสกุล รายได้', () => {
    for (const x of ['0812345678', '081-234-5678', 'ใจดี', '99999']) expect(p).not.toContain(x)
    for (const x of ['คุณวิภา', '1,099,000 บาท', 'รอโบนัส', '84 งวด']) expect(p).toContain(x)
  })
  it('ตัดเครื่องหมายส่วนเกิน + AI ล่ม = ว่าง', async () => {
    expect(cleanDraft('"สวัสดีครับ **คุณวิภา**"')).toBe('สวัสดีครับ คุณวิภา')
    const ok = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'สวัสดีครับคุณวิภา' }] } }] }) })
    expect(await lineDraft({ GEMINI_API_KEY: 'k' }, 'ช่วยเขียนข้อความตามวิภา', { facts }, ok)).toBe('สวัสดีครับคุณวิภา')
    expect(await lineDraft({ GEMINI_API_KEY: 'k' }, 'x', {}, async () => { throw new Error('net') })).toBe('')
    expect(await lineDraft({}, 'x', {}, ok)).toBe('')
  })
})
