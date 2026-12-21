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
    expect(stalePendingIds([{ id: 'a', pending: {}, status: 'read', createdAt: at(4) }, { id: 'b', pending: {}, status: 'read', createdAt: at(1) }, { id: 'c', pending: {}, status: 'saved', createdAt: at(9) }, { id: 'd', pending: null, createdAt: at(9) }], NOW)).toEqual(['a'])
  })
})
