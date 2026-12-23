import { describe, it, expect } from 'vitest'
import { parseDocReply, docPending, canReopenDoc, stalePendingIds, resultFromHistory } from './docReader.js'

const NOW = Date.parse('2026-12-22T01:00:00Z')
const raw = { category: 'rival_quote', title: 'ใบเสนอร้าน A', summary: 'ส่วนลด 50,000', keyPoints: ['ส่วนลด'], brand: 'BYD', models: 'Seal', rival: { dealer: 'ร้าน A', brand: 'BYD', model: 'Seal', price: 1000000, discount: 50000 }, customer: { name: 'ทดสอบ', phone: '0800000000' } }

describe('v1.0.2658 เปิดเอกสารที่ยังไม่บันทึกจากประวัติ', () => {
  it('docPending keeps only filled parts; no memory for person docs', () => {
    const r = parseDocReply(JSON.stringify({ ...raw, memory: 'x' }))
    const p = docPending(r)
    expect(Object.keys(p).sort()).toEqual(['customer', 'rival'])
  })
  it('round trip history → result keeps what save needs', () => {
    const r = parseDocReply(JSON.stringify(raw))
    const h = { category: r.category, title: r.title, summary: r.summary, keyPoints: r.keyPoints, brand: r.brand, models: r.models, validFrom: '', validTo: '', pending: docPending(r) }
    const back = resultFromHistory(h)
    for (const k of Object.keys(r)) expect(back[k]).toEqual(r[k])
  })
  it('sales target survives', () => {
    const r = parseDocReply(JSON.stringify({ category: 'sales_target', target: { year: 2027, total: 120 } }))
    expect(resultFromHistory({ category: 'sales_target', pending: docPending(r) }).target).toEqual(r.target)
  })
  it('LINE pending with quote key', () => {
    expect(resultFromHistory({ category: 'own_quote', pending: { quote: { dealer: 'เรา' } } }).quote).toEqual({ dealer: 'เรา' })
  })
  it('reopen only unsaved within 3 days', () => {
    const at = d => new Date(NOW - d * 86400000).toISOString()
    expect(canReopenDoc({ pending: {}, status: 'read', createdAt: at(1) }, NOW)).toBe(true)
    expect(canReopenDoc({ pending: {}, status: 'saved', createdAt: at(1) }, NOW)).toBe(false)
    expect(canReopenDoc({ pending: null, status: 'read', createdAt: at(1) }, NOW)).toBe(false)
    expect(canReopenDoc({ pending: {}, status: 'read', createdAt: at(4) }, NOW)).toBe(false)
    expect(canReopenDoc({ pending: {}, status: 'read', createdAt: { seconds: (NOW - 3600000) / 1000 } }, NOW)).toBe(true)
  })
  it('stale ids only old unsaved with pending', () => {
    const at = d => new Date(NOW - d * 86400000).toISOString()
    expect(stalePendingIds([{ id: 'a', pending: {}, status: 'read', createdAt: at(4) }, { id: 'b', pending: {}, status: 'read', createdAt: at(1) }, { id: 'c', pending: {}, status: 'saved', createdAt: at(9) }, { id: 'd', pending: null, createdAt: at(9) }], NOW)).toEqual(['a', 'c'])
  })
})

import { fileKind, audioDirectMime, wavPlan, wavBytes, hintFromName, AUDIO_HINT, unsupportedReason } from './docReader.js'
import { lineDocProblem } from '../../workers/lineDoc.js'
describe('v1.0.2660 ไฟล์เสียง', () => {
  it('kind + mime', () => {
    expect(fileKind({ name: 'คุยลูกค้า.m4a' })).toBe('audio')
    expect(fileKind({ name: 'x', type: 'audio/webm' })).toBe('audio')
    expect(unsupportedReason('audio')).toBe('')
    expect(audioDirectMime({ name: 'a.mp3' })).toBe('audio/mp3')
    expect(audioDirectMime({ name: 'a.m4a' })).toBe('')
    expect(hintFromName('voice.m4a')).toBe(AUDIO_HINT)
    expect(lineDocProblem({ kind: 'audio', size: 1 })).toBe('') // (v1.0.2669) LINE ฟังเสียงได้แล้ว
  })
  it('wavPlan fits 7MB', () => {
    expect(wavPlan(60)).toEqual({ rate: 16000, sec: 60, cut: false })
    const p = wavPlan(300); expect(p.rate).toBeLessThan(16000); expect(p.rate).toBeGreaterThanOrEqual(8000); expect(p.cut).toBe(false)
    const q = wavPlan(3600); expect(q.rate).toBe(8000); expect(q.cut).toBe(true); expect(q.sec * 2 * 8000).toBeLessThanOrEqual(7 * 1024 * 1024)
  })
  it('wav header', () => {
    const b = wavBytes(new Float32Array([0, 1, -1]), 8000)
    expect(b.length).toBe(50)
    expect(String.fromCharCode(...b.slice(0, 4))).toBe('RIFF')
    const v = new DataView(b.buffer); expect(v.getUint32(24, true)).toBe(8000); expect(v.getInt16(46, true)).toBe(32767); expect(v.getInt16(48, true)).toBe(-32768)
  })
})

import { chatQuotePrefill } from './docReader.js'
describe('v1.0.2661 แชต → ใบเสนอราคา', () => {
  it('prefill', () => {
    expect(chatQuotePrefill({ chat: { model: 'Seal', interest: 'cold' } })).toBe(null)
    expect(chatQuotePrefill({ chat: { interest: 'hot' } })).toBe(null)
    expect(chatQuotePrefill({ chat: { model: 'Seal', color: 'ขาว', months: 60, interest: 'hot' }, customer: { name: 'ก', phone: '081' } })).toMatchObject({ customerName: 'ก', phone: '081', interestedModel: 'Seal', interestedColor: 'ขาว', term: 60 })
    expect(chatQuotePrefill({ chat: { model: 'Seal', months: 50 } }).term).toBeUndefined()
  })
})

import { chatFollowup } from './docReader.js'
describe('v1.0.2665 เสียงคุย → โทรตาม', () => {
  it('voice follow-up is a call', () => {
    const f = chatFollowup({ nextStep: 'ส่งตารางผ่อน' }, { id: 'c1', firstName: 'ก' }, { today: '2026-12-22', voice: true })
    expect(f).toMatchObject({ type: 'call', purpose: 'ติดตามหลังคุย', note: '🎙 ส่งตารางผ่อน' })
    expect(chatFollowup({ nextStep: 'x' }, { id: 'c1' }, { today: '2026-12-22' })).toMatchObject({ type: 'line', purpose: 'ตอบแชต' })
  })
})

import { licensePlan, licenseLine, parseDocReply as pdr } from './docReader.js'
import { docReadReply } from '../../workers/lineDoc.js'
describe('v1.0.2667 ใบขับขี่', () => {
  const c = { id: 'c1', phone: '081-234-5678' }
  const tds = [{ id: 't1', customerId: 'c1', date: '2026-12-24', status: 'scheduled' }, { id: 't2', phone: '0812345678', date: '2026-12-30', status: 'confirmed' }, { id: 't3', customerId: 'c1', date: '2026-12-20', status: 'scheduled' }, { id: 't4', customerId: 'c1', date: '2026-12-25', status: 'done' }]
  it('parse', () => {
    expect(pdr(JSON.stringify({ category: 'customer_doc', customer: { name: 'ก', licenseExpiry: '2028-01-01' } })).customer.licenseExpiry).toBe('2028-01-01')
    expect(pdr(JSON.stringify({ category: 'customer_doc', customer: { name: 'ก' } })).customer.licenseExpiry).toBeUndefined()
  })
  it('plan ok / expired', () => {
    const ok = licensePlan({ licenseExpiry: '2028-01-01' }, c, tds, '2026-12-22')
    expect(ok).toMatchObject({ ok: true, tdIds: ['t1', 't2'] })
    expect(licenseLine(ok)).toMatch(/24\/12/)
    const bad = licensePlan({ licenseExpiry: '2026-12-23' }, c, tds, '2026-12-22')
    expect(bad.ok).toBe(false); expect(licenseLine(bad)).toMatch(/⚠️/)
    expect(licensePlan({}, c, tds, '2026-12-22')).toBe(null)
  })
  it('LINE line', () => {
    const r = pdr(JSON.stringify({ category: 'customer_doc', title: 'ใบขับขี่', customer: { name: 'ก', licenseExpiry: '2020-01-01' } }))
    expect(docReadReply(r, { code: 'abcde', today: '2026-12-22' }).text).toMatch(/ใบขับขี่หมดอายุแล้ว/)
  })
})

import { ownQuoteRecord, ownQuoteLine } from './docReader.js'
describe('v1.0.2674 ใบเสนอที่ลูกค้าเซ็นแล้ว', () => {
  const c = { id: 'c1', firstName: 'ก', phone: '0811111111' }
  it('parse signed only for true', () => {
    const r = pdr(JSON.stringify({ category: 'own_quote', rival: { dealer: 'เรา', model: 'Seal', price: 1000000, signed: true }, customer: { name: 'ก' } }))
    expect(r.quote.signed).toBe(true)
    expect(pdr(JSON.stringify({ category: 'own_quote', rival: { model: 'Seal', price: 1, signed: 'no' } })).quote.signed).toBeUndefined()
    expect(ownQuoteLine(r.quote)).toMatch(/เซ็นยอมรับ/)
  })
  it('new signed quote → accepted', () => {
    expect(ownQuoteRecord({ model: 'Seal', price: 1000000, signed: true }, c, { today: '2026-12-22' }).record.status).toBe('accepted')
  })
  it('dup signed → accept patch; already accepted → none', () => {
    const q = { id: 'q1', customerId: 'c1', model: 'Seal', basePrice: 1000000, createdDate: '2026-12-20', status: 'sent' }
    expect(ownQuoteRecord({ model: 'Seal', price: 1000000, signed: true }, c, { today: '2026-12-22', quotes: [q] }).accept.status).toBe('accepted')
    expect(ownQuoteRecord({ model: 'Seal', price: 1000000, signed: true }, c, { today: '2026-12-22', quotes: [{ ...q, status: 'accepted' }] }).accept).toBeUndefined()
    expect(ownQuoteRecord({ model: 'Seal', price: 1000000 }, c, { today: '2026-12-22', quotes: [q] }).accept).toBeUndefined()
  })
})

import { chatTdPrefill } from './docReader.js'
describe('v1.0.2680 แชต/เสียง → นัดทดลองขับ', () => {
  it('parse + prefill', () => {
    const r = pdr(JSON.stringify({ category: 'chat_capture', chat: { model: 'Seal', tdDate: '2026-12-26', tdTime: '9.30' }, customer: { name: 'ก', phone: '081' } }))
    expect(r.chat).toMatchObject({ tdDate: '2026-12-26', tdTime: '09:30' })
    expect(chatTdPrefill(r, null, '2026-12-22')).toMatchObject({ name: 'ก', phone: '081', model: 'Seal', date: '2026-12-26', time: '09:30' })
    expect(chatTdPrefill(r, null, '2026-12-27')).toBe(null)
    expect(pdr(JSON.stringify({ category: 'chat_capture', chat: { model: 'Seal' } })).chat.tdDate).toBeUndefined()
  })
})

describe('v1.0.2681 ถามต่อเกี่ยวกับเอกสาร', async () => {
  const { docAskContext, docAskPrompt, parseAskReply } = await import('./docReader.js')
  it('context จากสรุป + โปร', () => {
    const t = docAskContext({ title: 'โปรธันวา', summary: 'ดาวน์ 0%', keyPoints: ['ฟรีประกัน'], programs: [{ name: 'ดอกเบี้ย 0%', models: 'S07' }] })
    expect(t).toContain('โปรธันวา'); expect(t).toContain('- ฟรีประกัน'); expect(t).toContain('ดอกเบี้ย 0% · S07')
  })
  it('prompt มีคำถาม + ประวัติ 3 ข้อล่าสุด + โหมดสรุป', () => {
    const p = docAskPrompt({ question: 'ผ่อน 72 งวดเท่าไร', today: '2026-12-22', history: [{ q: 'a', a: '1' }, { q: 'b', a: '2' }, { q: 'c', a: '3' }, { q: 'd', a: '4' }], fromSummary: true })
    expect(p).toContain('คำถาม: ผ่อน 72 งวดเท่าไร'); expect(p).not.toContain('ถาม: a'); expect(p).toContain('ถาม: d'); expect(p).toContain('มีแค่สรุป')
  })
  it('parse JSON / ตัดกลาง / ข้อความเปล่า / ปิดเลขบัตร', () => {
    expect(parseAskReply('{"answer":"งวดละ 9,900 บาท"}')).toBe('งวดละ 9,900 บาท')
    expect(parseAskReply('{"answer":"งวดละ 9,9')).toBe('งวดละ 9,9')
    expect(parseAskReply('ตอบตรงๆ')).toBe('ตอบตรงๆ')
    expect(parseAskReply('{}')).toContain('ลองถามใหม่')
    expect(parseAskReply('{"answer":"บัตร 1234567890123"}')).not.toContain('1234567890123')
  })
})

describe('v1.0.2683 เปิดใบยื่นไฟแนนซ์จากเอกสาร', async () => {
  const { finAppPrefillFromDoc } = await import('./finDocList.js')
  it('รวมเอกสารไฟล์นี้ + ที่เคยส่ง', () => {
    const p = finAppPrefillFromDoc({ id: 'c1', firstName: 'วิภา', lastName: 'ใจดี', phone: '0812345678', interestedModel: 'S07' }, 'บัตรประชาชน', ['ทะเบียนบ้าน ของวิภา', 'สเตทเม้น 3 เดือน'], 'พนักงานบริษัทเอกชน')
    expect(p.custName).toBe('วิภา ใจดี'); expect(p.customerId).toBe('c1'); expect(p.vehicle).toBe('S07')
    expect(p.documents).toContain('บัตรประชาชน'); expect(p.documents).toContain('ทะเบียนบ้าน'); expect(p.documents.some(d => /Statement/.test(d))).toBe(true)
    expect(p.note).toContain('เอกสารที่ได้แล้ว')
  })
  it('ไม่มีเอกสารที่รู้จัก → ว่าง', () => {
    const p = finAppPrefillFromDoc({ name: 'เอ' }, 'ใบขับขี่')
    expect(p.documents).toEqual([]); expect(p.note).toBe('')
  })
})

describe('v1.0.2687 โปรของคู่แข่ง', async () => {
  const { ourBrandsFrom, rivalPromoFix, undoRivalPromo, docReaderPrompt, defaultSavePlan, parseDocReply } = await import('./docReader.js')
  const ours = ourBrandsFrom([{ brand: 'DEEPAL' }, { brand: 'Changan, Deepal' }, { brand: '' }, { brand: 'BYD', deleted: true }])
  it('ยี่ห้อของเรา', () => { expect(ours).toEqual(['DEEPAL', 'Changan']) })
  it('แคมเปญยี่ห้ออื่น → rival_promo ไม่เข้าศูนย์แคมเปญ + undo', () => {
    const r = rivalPromoFix({ category: 'campaign', brand: 'BYD', title: 'BYD ลด 1 แสน', memory: 'BYD Seal ลด 100,000', programs: [{ type: 'brand', brand: 'BYD', title: 'x' }] }, ours)
    expect(r.category).toBe('rival_promo'); expect(r.programs).toEqual([]); expect(r.memory).toContain('คู่แข่ง'); expect(r.title).toContain('โปรคู่แข่ง BYD')
    const p = defaultSavePlan(r); expect(p.programs).toBe(false); expect(p.knowledge).toBe(true)
    const u = undoRivalPromo(r); expect(u.category).toBe('campaign'); expect(u.programs.length).toBe(1); expect(u.title).toBe('BYD ลด 1 แสน')
  })
  it('ยี่ห้อเรา / ไม่มีข้อมูลยี่ห้อเรา / โปรไฟแนนซ์ → เหมือนเดิม', () => {
    expect(rivalPromoFix({ category: 'campaign', brand: 'Deepal S07', programs: [] }, ours).category).toBe('campaign')
    expect(rivalPromoFix({ category: 'campaign', brand: 'BYD', programs: [] }, []).category).toBe('campaign')
    expect(rivalPromoFix({ category: 'campaign', brand: 'กรุงศรี', programs: [{ type: 'finance' }] }, ours).category).toBe('campaign')
  })
  it('AI ตอบ rival_promo เอง', () => {
    const r = rivalPromoFix(parseDocReply('{"category":"rival_promo","title":"MG ลดแรง","brand":"MG","summary":"MG4 ลด 50,000"}'), ours)
    expect(r.category).toBe('rival_promo'); expect(r.memory).toContain('MG4 ลด 50,000'); expect(r.rivalAuto).toBeUndefined()
  })
  it('prompt บอกยี่ห้อเรา', () => { expect(docReaderPrompt({ brands: ours })).toContain('ยี่ห้อที่โชว์รูมเราขาย: DEEPAL, Changan') })
})

describe('v1.0.2688 โปรคู่แข่งที่ยังไม่หมด', async () => {
  const { rivalPromoList, rivalPromoText, isRivalPromoQuestion } = await import('./docReader.js')
  const docs = [
    { id: 'a', category: 'rival_promo', title: 'โปรคู่แข่ง BYD: Seal ลด 1 แสน', brand: 'BYD', models: 'Seal', validTo: '2026-12-31', createdAt: '2026-12-20T03:00:00Z', summary: 'ลด 100,000' },
    { id: 'b', category: 'rival_promo', title: 'หมดแล้ว', validTo: '2026-12-01', createdAt: '2026-11-20T03:00:00Z' },
    { id: 'c', category: 'campaign', title: 'ของเรา', createdAt: '2026-12-20T03:00:00Z' },
    { id: 'd', category: 'rival_promo', title: 'เก่าเกิน', createdAt: '2026-09-01T03:00:00Z' },
  ]
  it('list', () => { const l = rivalPromoList(docs, '2026-12-22'); expect(l.map(x => x.id)).toEqual(['a']); expect(l[0].title).toBe('Seal ลด 1 แสน') })
  it('text', () => { expect(rivalPromoText(rivalPromoList(docs, '2026-12-22'))).toContain('BYD Seal: Seal ลด 1 แสน (ถึง 31/12/2569)'); expect(rivalPromoText([])).toContain('ยังไม่มี') })
  it('question', () => {
    for (const q of ['โปรคู่แข่ง', 'คู่แข่งมีโปรอะไร', 'คู่แข่งมีโปรอะไรบ้าง?', 'โปรโมชั่นของคู่แข่ง', '📢 โปรคู่แข่งล่าสุด']) expect(isRivalPromoQuestion(q), q).toBe(true)
    for (const q of ['โปรเรามีอะไร', 'ใบเสนอคู่แข่ง', 'โปร']) expect(isRivalPromoQuestion(q), q).toBe(false)
  })
})

describe('v1.0.2691 ใบจองกระดาษ', async () => {
  const { bookingFormCheck, bookingCheckLines, parseDocReply, defaultSavePlan } = await import('./docReader.js')
  const bookings = [
    { id: 'b1', bookingNo: 'BK-1001', custName: 'วิภา ใจดี', phone: '0812345678', model: 'S07', variant: 'Max', color: 'ขาว', price: 1099000, bookingDeposit: 10000, down: 200000, bookingDate: '2026-12-01' },
    { id: 'b2', bookingNo: 'BK-0900', custName: 'วิภา ใจดี', phone: '0812345678', model: 'S05', status: 'ถอนจอง', bookingDate: '2026-12-10' },
  ]
  it('parse booking', () => {
    const r = parseDocReply('{"category":"booking_form","title":"ใบจอง","booking":{"bookingNo":"BK-1001","price":"1,099,000","deposit":10000,"signed":true},"customer":{"name":"วิภา ใจดี","phone":"0812345678"}}')
    expect(r.booking.price).toBe(1099000); expect(r.booking.signed).toBe(true); expect(r.customer.name).toBe('วิภา ใจดี')
    expect(defaultSavePlan(r).knowledge).toBe(false); expect(defaultSavePlan(r).customer).toBe(true)
  })
  it('ตรงกัน (หาด้วยเลขที่ใบจอง)', () => {
    const chk = bookingFormCheck({ bookingNo: 'bk 1001', model: 'S07', variant: 'Max', color: 'ขาว', price: 1099000, deposit: 10000, signed: true }, null, bookings)
    expect(chk.booking.id).toBe('b1'); expect(chk.diffs).toEqual([])
    expect(bookingCheckLines(chk, { signed: true })[0]).toContain('✅ ใบจองกระดาษตรงกับใบจอง BK-1001 ในแอป · ลูกค้าเซ็นแล้ว')
  })
  it('ไม่ตรง (หาด้วยลูกค้า ข้ามใบถอนจอง)', () => {
    const chk = bookingFormCheck({ color: 'ดำ', price: 1050000, deposit: 10000 }, { id: 'cX', firstName: 'วิภา', lastName: 'ใจดี', phone: '0812345678' }, bookings)
    expect(chk.booking.id).toBe('b1')
    expect(chk.diffs.map(d => d.label)).toEqual(['สี', 'ราคารถ'])
    const l = bookingCheckLines(chk); expect(l[0]).toContain('2 จุด'); expect(l[2]).toBe('• ราคารถ: กระดาษ 1,050,000 / ในแอป 1,099,000')
  })
  it('ไม่พบ', () => { expect(bookingCheckLines(bookingFormCheck({ bookingNo: 'X9' }, null, bookings), { bookingNo: 'X9' })[0]).toContain('ยังไม่พบใบจอง X9') })
})

describe('v1.0.2696 ใบขอทดลองขับ', async () => {
  const { tdFormMatch, chatTdPrefill, parseDocReply, defaultSavePlan } = await import('./docReader.js')
  const c = { id: 'c1', firstName: 'วิภา', lastName: 'ใจดี', phone: '0812345678', interestedModel: 'S07' }
  const tds = [{ id: 't1', customerName: 'วิภา ใจดี', date: '2026-12-22', time: '14:00', status: 'scheduled' }, { id: 't2', customerId: 'c1', date: '2026-12-23', status: 'cancelled' }]
  it('parse', () => {
    const r = parseDocReply('{"category":"testdrive_form","title":"ใบขอทดลองขับ","td":{"model":"S07","time":"9:30","signed":true},"customer":{"name":"วิภา ใจดี","licenseExpiry":"2030-01-01"}}')
    expect(r.td).toEqual({ model: 'S07', date: '', time: '09:30', signed: true }); expect(r.customer.licenseExpiry).toBe('2030-01-01')
    expect(defaultSavePlan(r).knowledge).toBe(false)
  })
  it('เจอนัดวันนี้ (ชื่อ) → ติ๊ก · ไม่เจอ → day', () => {
    expect(tdFormMatch({ signed: true }, c, tds, '2026-12-22')).toEqual({ drive: tds[0], patch: { formSigned: true, formAt: '2026-12-22' } })
    expect(tdFormMatch({ date: '2026-12-23' }, c, tds, '2026-12-22')).toEqual({ drive: null, day: '2026-12-23' })
  })
  it('prefill ฟอร์มนัดจากใบ', () => {
    expect(chatTdPrefill({ td: { model: 'S07', date: '', time: '09:30' } }, c, '2026-12-22')).toMatchObject({ customerId: 'c1', model: 'S07', date: '2026-12-22', time: '09:30' })
  })
})

describe('v1.0.2698 retake (blurry photo)', async () => {
  const { parseDocReply, retakeText, docReaderPrompt } = await import('./docReader.js')
  it('keeps a real reason, drops empty/none', () => {
    expect(retakeText('รูปเบลอ ยอดเงินอ่านไม่ชัด')).toBe('รูปเบลอ ยอดเงินอ่านไม่ชัด')
    for (const v of ['', '-', 'ไม่มี', 'ชัดเจน', 'none', 'N/A', null, false]) expect(retakeText(v)).toBe('')
  })
  it('parser sets res.retake only when given', () => {
    expect(parseDocReply('{"category":"payment_slip","retake":"แสงสะท้อน อ่านเวลาโอนไม่ได้","customer":{"name":"ทดสอบ"}}').retake).toBe('แสงสะท้อน อ่านเวลาโอนไม่ได้')
    expect(parseDocReply('{"category":"payment_slip","retake":""}').retake).toBeUndefined()
  })
  it('prompt asks for retake', () => { expect(docReaderPrompt({})).toMatch(/"retake"/) })
})

describe('v1.0.2698 LINE reply tells to retake', async () => {
  const { docReadReply } = await import('../../workers/lineDoc.js')
  const { parseDocReply } = await import('./docReader.js')
  it('adds 📷 line', () => {
    const res = parseDocReply('{"category":"other","title":"x","retake":"รูปเบลอ"}')
    const out = JSON.stringify(docReadReply(res, { code: 'AB123' }))
    expect(out).toMatch(/📷 รูปเบลอ/)
  })
})

describe('v1.0.2701 doc of another person', async () => {
  const { otherPersonDoc } = await import('./docReader.js')
  const c = { firstName: 'สมชาย', lastName: 'ใจดี', nickname: 'ต้น', phone: '081-111-1111' }
  it('same person (exact, typo, nickname, phone)', () => {
    expect(otherPersonDoc({ name: 'สมชาย ใจดี' }, c)).toBe('')
    expect(otherPersonDoc({ name: 'สมชาบ ใจดี' }, c)).toBe('')
    expect(otherPersonDoc({ name: 'นายสมชาย ใจดีมาก' }, c)).toBe('')
    expect(otherPersonDoc({ name: 'ต้น' }, c)).toBe('')
    expect(otherPersonDoc({ name: 'วิภา ใจดี', phone: '0811111111' }, c)).toBe('')
    expect(otherPersonDoc({ name: '' }, c)).toBe('')
  })
  it('spouse / guarantor', () => {
    expect(otherPersonDoc({ name: 'วิภา ใจดี' }, c)).toBe('วิภา ใจดี')
    expect(otherPersonDoc({ name: 'นางสาวมานี มีนา' }, c)).toBe('มานี มีนา')
  })
})

describe('v1.0.2705 last name fill', async () => {
  const { lastNameFill } = await import('./docReader.js')
  it('fills only when empty + same first name + official doc', () => {
    expect(lastNameFill('customer_doc', { name: 'นางสาววิภา ทองดี' }, { firstName: 'วิภา' })).toEqual({ lastName: 'ทองดี' })
    expect(lastNameFill('customer_doc', { name: 'วิภา ทองดี' }, { firstName: 'วิภา', lastName: 'เดิม' })).toBeNull()
    expect(lastNameFill('chat_capture', { name: 'วิภา ทองดี' }, { firstName: 'วิภา' })).toBeNull()
    expect(lastNameFill('customer_doc', { name: 'มานี ทองดี' }, { firstName: 'วิภา' })).toBeNull()
    expect(lastNameFill('customer_doc', { name: 'วิภา' }, { firstName: 'วิภา' })).toBeNull()
    expect(lastNameFill('booking_form', { name: 'วิภา 0812345678' }, { firstName: 'วิภา' })).toBeNull()
  })
})

describe('v1.0.2708 duplicate slip', async () => {
  const { slipKey, slipDupOf, slipDupLine } = await import('./docReader.js')
  const { docReadReply } = await import('../../workers/lineDoc.js')
  it('key + dup', () => {
    const s = { amount: 5000, paidAt: '2026-12-21T14:05', ref: '1234' }
    expect(slipKey(s)).toBe('500000|2026-12-21T14:05|1234')
    expect(slipKey({ amount: 5000, paidAt: '' })).toBe('')
    const docs = [{ id: 'a', slipKey: slipKey(s), customerName: 'วิภา', byName: 'บี', createdAt: '2026-12-21T08:00:00Z' }]
    expect(slipDupOf(slipKey(s), docs, 'a')).toBeNull()
    const d = slipDupOf(slipKey(s), docs, 'x')
    expect(slipDupLine(d)).toContain('ของ วิภา')
    const r = docReadReply({ category: 'payment_slip', title: 'สลิป', summary: '', keyPoints: [], programs: [], slip: s, slipDup: d, customer: { name: 'วิภา' } }, { code: 'ab3cd' })
    expect(r.text).toContain('⚠️ สลิปนี้เคยส่งให้ AI อ่านแล้ว')
  })
})

// (v1.0.2711) เล่มทะเบียนรถที่ร้านเราขายเอง ≠ รถเทิร์น
import { ownSoldCar as _own2711, ownSoldCarLines as _ownL2711, plateReadyMsg as _plm2711, tradeInPlan as _tip2711, parseDocReply as _pdr2711 } from './docReader.js'
describe('v1.0.2711 ownSoldCar', () => {
  const bks = [{ id: 'b1', bookingNo: 'BK-1', custName: 'สมชาย', model: 'DEEPAL S07', vin: 'LVTDB21B0RD000123', redPlate: 'ป้ายแดง 1234', whitePlate: '' }, { id: 'b2', bookingNo: 'BK-2', custName: 'ก', vin: 'X', whitePlate: '2กข 555' }]
  it('matches by VIN and flags missing white plate', () => {
    const o = _own2711({ vin: 'LVTDB21B0RD000123', plate: '3ขข 789', province: 'นนทบุรี' }, bks)
    expect(o).toMatchObject({ id: 'b1', bookingNo: 'BK-1', plate: '3ขข 789 นนทบุรี', whiteMissing: true })
    expect(_ownL2711(o).join('\n')).toMatch(/ไม่ใช่รถเทิร์น/)
    expect(_plm2711(o)).toMatch(/3ขข 789 นนทบุรี/)
  })
  it('matches by plate equal to white plate, no missing', () => {
    expect(_own2711({ plate: '2กข-555' }, bks)).toMatchObject({ id: 'b2', whiteMissing: false })
  })
  it('no match → null; deleted ignored', () => {
    expect(_own2711({ vin: 'ZZZZZZZZZZZZZZZZZ', plate: '9ฮฮ 1' }, bks)).toBeNull()
    expect(_own2711({ vin: 'LVTDB21B0RD000123' }, [{ ...bks[0], deleted: true }])).toBeNull()
  })
  it('tradeInPlan skips own car', () => {
    expect(_tip2711({ brand: 'DEEPAL', model: 'S07', own: { id: 'b1' } }, { id: 'c1' }, [])).toBeNull()
    expect(_tip2711({ brand: 'Honda', model: 'City' }, { id: 'c1' }, [])).toHaveProperty('create')
  })
  it('parser keeps vin', () => {
    const r = _pdr2711(JSON.stringify({ category: 'trade_in', title: 'เล่ม', summary: 's', keyPoints: [], car: { brand: 'DEEPAL', vin: 'lvtdb21b0rd-000123' }, customer: { name: 'สมชาย ใจดี' } }))
    expect(r.car.vin).toBe('LVTDB21B0RD000123')
  })
})

import { carPhotoLines as _cpl2713 } from './docReader.js'
describe('v1.0.2713 car photo trade-in', () => {
  it('parser keeps photo/issues, drops price guesses', () => {
    const r = _pdr2711(JSON.stringify({ category: 'trade_in', title: 'รูปรถ', summary: 's', keyPoints: [], car: { brand: 'Honda', model: 'City', mileage: 98000, grade: 'b', photo: true, offer: 300000, market: 350000, issues: ['ยางสึก', '', 'ไฟเตือนติด'] }, customer: null }))
    expect(r.car).toMatchObject({ photo: true, issues: ['ยางสึก', 'ไฟเตือนติด'], grade: 'B' }); expect(r.car.offer).toBeUndefined(); expect(r.car.market).toBeUndefined()
    expect(_cpl2713(r.car)[0]).toMatch(/เกรด B/)
    expect(_cpl2713({ brand: 'x' })).toEqual([])
  })
  it('tradeInPlan create note carries issues', () => {
    expect(_tip2711({ brand: 'Honda', model: 'City', photo: true, issues: ['ยางสึก'] }, { id: 'c1', firstName: 'ก' }, []).create.note).toMatch(/ดูจากรูป \(ต้องตรวจจริง\): ยางสึก/)
  })
})

import { idExpiryLine as _iel2715, finDocSaid as _fds2715 } from './docReader.js'
describe('v1.0.2715 ID card expiry', () => {
  it('parses idExpiry; lifetime ignored', () => {
    const r = _pdr2711(JSON.stringify({ category: 'customer_doc', title: 'บัตร', summary: 's', keyPoints: [], customer: { name: 'สมชาย ใจดี', docTypes: ['บัตรประชาชน'], idExpiry: '2026-12-01' } }))
    expect(r.customer.idExpiry).toBe('2026-12-01')
    const r2 = _pdr2711(JSON.stringify({ category: 'customer_doc', title: 'บัตร', summary: 's', keyPoints: [], customer: { name: 'สมชาย ใจดี', docTypes: ['บัตรประชาชน'], idExpiry: 'lifetime' } }))
    expect(r2.customer.idExpiry).toBeUndefined()
  })
  it('expired → warning + no ID tick; soon → heads-up; far → nothing', () => {
    const c = { docTypes: ['บัตรประชาชน', 'ทะเบียนบ้าน'], idExpiry: '2026-12-01' }
    expect(_iel2715(c, '2026-12-22')).toMatch(/หมดอายุแล้ว/)
    expect(_fds2715(c, '2026-12-22')).toBe('ทะเบียนบ้าน')
    expect(_fds2715(c)).toBe('บัตรประชาชน ทะเบียนบ้าน')
    expect(_iel2715({ idExpiry: '2027-01-21' }, '2026-12-22')).toMatch(/อีก 30 วัน/)
    expect(_iel2715({ idExpiry: '2028-01-21' }, '2026-12-22')).toBe('')
    expect(_iel2715({}, '2026-12-22')).toBe('')
  })
})

import { accListDiff as _ald2718, accDiffLines as _adl2718, resultFromHistory as _rfh2718, docPending as _dp2718 } from './docReader.js'
describe('v1.0.2718 accessory price list', () => {
  const raw = { category: 'accessory_list', title: 'ราคาของแต่ง', summary: 's', keyPoints: [], accs: [{ name: 'ฟิล์มกรองแสง 3M', price: 12900, cat: 'protect' }, { name: 'Wall Charger 7kW', price: 25000, cat: 'charging' }, { name: 'พรม', price: 10 }, { name: 'ถาดท้าย', price: '2,500', cat: 'xx' }] }
  it('parses accs (drops tiny price, bad cat → comfort) and persists in pending/history', () => {
    const r = _pdr2711(JSON.stringify(raw))
    expect(r.category).toBe('accessory_list')
    expect(r.accs.map(x => x.name)).toEqual(['ฟิล์มกรองแสง 3M', 'Wall Charger 7kW', 'ถาดท้าย'])
    expect(r.accs[2]).toMatchObject({ price: 2500, cat: 'comfort' })
    const p = _dp2718(r); expect(p.accs).toHaveLength(3)
    expect(_rfh2718({ category: 'accessory_list', title: 't', pending: p }).accs).toHaveLength(3)
  })
  it('diff: add / change / same by name ignoring spaces & case', () => {
    const d = _ald2718([{ name: 'ฟิล์มกรองแสง 3M', price: 12900 }, { name: 'wall charger 7 kW', price: 25000 }, { name: 'ถาดท้าย', price: 2500, cat: 'comfort' }],
      [{ id: 'a1', name: 'ฟิล์มกรองแสง3M', price: 11900 }, { id: 'a2', name: 'Wall Charger 7kW', price: 25000 }, { id: 'a3', name: 'old', price: 1, deleted: true }])
    expect(d.change).toEqual([{ id: 'a1', name: 'ฟิล์มกรองแสง3M', oldPrice: 11900, newPrice: 12900 }])
    expect(d.add.map(x => x.name)).toEqual(['ถาดท้าย']); expect(d.same).toBe(1)
    expect(_adl2718(d).join('\n')).toMatch(/11,900 → 12,900/)
    expect(_adl2718({ add: [], change: [], same: 2 })[0]).toMatch(/ตรงกับเอกสาร \(2 รายการ\)/)
  })
})

import { accMasterNext as _amn2719 } from './docReader.js'
describe('v1.0.2719 quotation accessories (master data) update', () => {
  it('changes price keeping priceByVehicle, appends new with id', () => {
    const list = [{ id: 'A001', name: 'ฟิล์มกันรอย Full Body', price: 18000, priceByVehicle: { TY007: 35000 } }, { id: 'A002', name: 'พรม', price: 4500, priceByVehicle: {} }]
    const d = _ald2718([{ name: 'ฟิล์มกันรอย full body', price: 19000 }, { name: 'ถาดท้าย', price: 2500, cat: 'comfort' }, { name: 'พรม', price: 4500 }], list)
    const next = _amn2719(list, d, 1234567890)
    expect(next[0]).toEqual({ id: 'A001', name: 'ฟิล์มกันรอย Full Body', price: 19000, priceByVehicle: { TY007: 35000 } })
    expect(next[1]).toBe(list[1])
    expect(next[2]).toEqual({ id: 'AI45678900', name: 'ถาดท้าย', price: 2500, priceByVehicle: {} })
    expect(_amn2719(list, null)).toBe(list)
    expect(_adl2718(d, 'ในใบเสนอราคา')[0]).toMatch(/ราคาในใบเสนอราคาไม่ตรง 1 รายการ/)
  })
})
describe('v1.0.2719 fuzzy accessory names', () => {
  it('containment match when unique', () => {
    const d = _ald2718([{ name: 'Wall Charger 7kW', price: 9000 }], [{ id: 'A003', name: 'Wall Charger 7kW (ติดตั้ง)', price: 8500 }])
    expect(d.change).toEqual([{ id: 'A003', name: 'Wall Charger 7kW (ติดตั้ง)', oldPrice: 8500, newPrice: 9000 }])
    const d2 = _ald2718([{ name: 'ฟิล์ม', price: 9000 }], [{ id: 'x', name: 'ฟิล์มกรองแสง', price: 1 }, { id: 'y', name: 'ฟิล์มกันรอย', price: 2 }])
    expect(d2.add).toHaveLength(1)
  })
})

import { giftValue as _gv2723, rivalCompare as _rc2723 } from './docReader.js'
describe('v1.0.2723 rival gifts valued with our accessory prices', () => {
  const ACCS = [{ name: 'ฟิล์มกันรอย Full Body', price: 18000 }, { name: 'ฟิล์มกรองแสง 4 ประตู', price: 7800 }, { name: 'กล้องหน้า-หลัง', price: 5500 }]
  it('values gifts (cheapest match for generic ฟิล์ม)', () => {
    const g = _gv2723(['ฟิล์มกรองแสงรอบคัน', 'กล้องติดรถหน้าหลัง', 'ประกันชั้น 1', 'ฟิล์ม'], ACCS)
    expect(g.hits.map(h => h.price)).toEqual([7800, 5500, 7800]); expect(g.sum).toBe(21100)
    expect(_gv2723(['ประกัน'], ACCS).sum).toBe(0)
  })
  it('rivalCompare adds line', () => {
    const r = _rc2723({ brand: 'DEEPAL', model: 'S07', discount: 50000, gifts: ['ฟิล์มกรองแสง'] }, [], { today: '2026-12-22', accs: ACCS })
    expect(r.lines.join('\n')).toMatch(/ของแถมร้านอื่นประเมินจากราคาของแต่งเรา ≈ 7,800 บาท/)
  })
})
