import { describe, it, expect } from 'vitest'
import { linkPlan, linkMore, linkNeeds, linkCopy } from './docLinks.js'
import { parseDocReply, catFromWords, defaultSavePlan, leadRowsFromDoc } from './docReader.js'
import { planLeadImport } from './leadImport.js'

const T = '2026-12-24', now = '2026-12-24T03:00:00.000Z'
const ctx = { today: T, now, by: 'วิภา', byUid: 'u', staff: [], bookings: [], customers: [], existing: {} }
const read = (category, link) => parseDocReply(JSON.stringify({ category, title: 'เอกสาร', summary: 's', keyPoints: ['k'], link }))

describe('v1.0.2953 ใบแนะนำเพื่อน', () => {
  const r = read('referral_form', [{ referrer: 'คุณสมศรี ทดสอบ', referrerPhone: '081-234-5678', referee: 'ก้อง ใจกล้า', refereePhone: '089 999 8888', model: 'S05', reward: '3,000' }, { referrer: 'สมศรี', referee: 'แนน' }, { referrer: 'สมศรี', referee: 'สมศรี' }])
  it('ลงหน้าแนะนำเพื่อน + เพื่อนเป็นลีดแหล่งที่มา "แนะนำ"', () => {
    const p = linkPlan(r, ctx)
    expect(p.items).toHaveLength(2)
    expect(p.items[0]).toMatchObject({ col: 'referrals', data: { referrer: 'คุณสมศรี ทดสอบ', refereePhone: '0899998888', status: 'pending', reward: 3000, submitDate: now } })
    expect(defaultSavePlan(r)).toMatchObject({ links: true, leads: true })
    const l = planLeadImport(leadRowsFromDoc(r, 'referral'), [], { assignedTo: 'วิภา' })
    expect(l.creates).toHaveLength(1)
    expect(l.creates[0]).toMatchObject({ firstName: 'ก้อง', phone: '0899998888', source: 'referral' })
    expect(l.creates[0].notes).toContain('แนะนำโดย คุณสมศรี ทดสอบ')
    expect(linkMore(r, ctx).join()).toMatch(/ค่าแนะนำ.*แนน ไม่มีเบอร์/)
    expect(linkCopy(r).text).toContain('ขอบคุณคุณสมศรี')
  })
  it('โยนซ้ำ = ไม่เพิ่ม', () => {
    const old = linkPlan(r, ctx).items.map((i, n) => ({ id: 'r' + n, ...i.data }))
    expect(linkPlan(r, { ...ctx, existing: { referrals: old } })).toMatchObject({ items: [], dups: 2 })
  })
})
describe('v1.0.2953 ใบยินยอม PDPA', () => {
  const c = { id: 'c1', firstName: 'สมศรี', lastName: 'ทดสอบ', phone: '0812345678', marketingConsent: 'yes' }
  const row = { name: 'นางสมศรี ทดสอบ', phone: '081 234 5678', date: '20/12/2569', marketing: false, analytics: 'ยินยอม', signed: true }
  it('ไม่ยินยอมข่าวสาร → แฟ้มลูกค้าไม่รับโปร + เก็บในทะเบียน', () => {
    const r = read('pdpa_form', [row]), p = linkPlan(r, { ...ctx, customers: [c] })
    expect(linkNeeds(r).customers).toBe(true)
    expect(p.items[0].data).toMatchObject({ customer: 'นางสมศรี ทดสอบ', consentDate: '2026-12-20', consents: { service: true, marketing: false, analytics: true, third_party: false } })
    expect(p.updates).toMatchObject([{ col: 'customers', id: 'c1', patch: { marketingConsent: 'no', marketingConsentBy: 'วิภา' }, before: { marketingConsent: 'yes' } }])
    expect(linkMore(r, { ...ctx, customers: [c] }).join()).toContain('ไม่รับข่าวสาร')
  })
  it('ไม่ติ๊ก = ไม่เดา · หลายคน/คนละเบอร์ = ไม่แก้แฟ้ม · ไม่เซ็น = ไม่เก็บ', () => {
    expect(linkPlan(read('pdpa_form', [{ ...row, marketing: null }]), { ...ctx, customers: [c] }).updates).toEqual([])
    expect(linkPlan(read('pdpa_form', [row]), { ...ctx, customers: [c, { ...c, id: 'c2' }] }).updates).toEqual([])
    expect(linkPlan(read('pdpa_form', [row]), { ...ctx, customers: [{ ...c, phone: '0800000000' }] }).updates).toEqual([])
    const no = linkPlan(read('pdpa_form', [{ ...row, signed: false }]), { ...ctx, customers: [c] })
    expect([no.items.length, no.updates.length, no.blocked.length]).toEqual([0, 0, 1])
  })
  it('เคยมีในทะเบียน → แก้ของเดิมเฉพาะข้อที่ติ๊กในใบใหม่', () => {
    const old = { id: 'p1', customer: 'สมศรี ทดสอบ', phone: '0812345678', consents: { service: true, marketing: true, analytics: true, third_party: true } }
    const p = linkPlan(read('pdpa_form', [{ ...row, analytics: null }]), { ...ctx, existing: { pdpa_consents: [old] } })
    expect(p.items).toEqual([])
    expect(p.updates[0].patch.consents).toEqual({ service: true, marketing: false, analytics: true, third_party: true })
  })
  it('คำที่พิมพ์', () => { expect(catFromWords('ใบแนะนำเพื่อน')).toBe('referral_form'); expect(catFromWords('ใบยินยอม PDPA')).toBe('pdpa_form') })
})
