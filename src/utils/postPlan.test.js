import { it, expect } from 'vitest'
import { postFacts, planGroups, oldDrafts, oldToPlan, sendToPost, takeDraft } from './postPlan.js'
it('ข้อเท็จจริงที่ส่งให้ AI มีแต่ราคาจริงกับแคมเปญที่ลูกค้าได้ ไม่มีเรื่องภายใน', () => {
  const f = postFacts({ brand: 'DEEPAL', model: 'S07', date: '2026-12-29', vehicles: [{ brand: 'DEEPAL', model: 'S07', variant: 'Max', price: 1199000 }, { brand: 'DEEPAL', model: 'S05', price: 1 }], programs: [
    { type: 'brand', title: 'ส่งท้ายปี', brand: 'DEEPAL', models: ['S07'], amount: 50000, dateFrom: '2026-12-01', dateTo: '2026-12-31' },
    { type: 'brand', title: 'หมดแล้ว', brand: 'DEEPAL', models: ['S07'], amount: 9, dateFrom: '2026-11-01', dateTo: '2026-11-30' },
    { type: 'finance', title: 'ผ่อนสบาย', brand: 'DEEPAL', models: ['S07'], subsidy: 12345, rates: [{ rate: 1.99, down: 25, months: 60 }], dateFrom: '2026-12-01', dateTo: '2026-12-31' },
    { type: 'margin', title: 'มาร์จิ้นลับ', brand: 'DEEPAL', models: ['S07'], amount: 777, dateFrom: '2026-12-01', dateTo: '2026-12-31' }] }).join('\n')
  expect(f).toContain('1,199,000'); expect(f).toContain('ส่งท้ายปี'); expect(f).toContain('1.99%')
  expect(f).not.toMatch(/หมดแล้ว|12,345|มาร์จิ้น|S05/)
})
it('แบ่งแผนตามวัน และโพสต์จากหน้าช่องทาง (ไม่มี platforms) ไม่ทำให้หน้าพัง', () => {
  const g = planGroups([{ id: 1, publishDate: '2026-12-28' }, { id: 2, publishDate: '2026-12-29' }, { id: 3, publishDate: '2027-01-05' }, { id: 4, publishDate: '2027-02-01' }, { id: 5 }, { id: 6, status: 'published', publishDate: '2026-12-01', postId: 'x' }], [{ id: 'x', status: 'published', content: 'ก', platform: 'facebook', publishedAt: '2026-12-01T01:00:00Z' }, { id: 'y', status: 'published', content: 'ข', platform: 'facebook', toInstagram: true, publishedAt: '2026-12-20T01:00:00Z' }], '2026-12-29')
  expect([g.late, g.today, g.week, g.later].map(x => x.map(r => r.id))).toEqual([[1], [2], [3], [4, 5]])
  expect(g.done.map(r => r.id)).toEqual(['y', 6]); expect(g.done[0].platforms).toEqual(['facebook', 'instagram'])
})
it('ร่างเก่าย้ายเข้าปฏิทิน และส่งข้อความไปหน้าโพสต์ใช้ได้ครั้งเดียว', () => {
  const l = oldDrafts([{ status: 'draft', content: '\nหัวเรื่อง\nเนื้อ' }, { status: 'published', content: 'ก' }, { status: 'draft', content: 'ข', movedTo: 'z' }])
  expect(l.length).toBe(1); expect(oldToPlan(l[0]).title).toBe('หัวเรื่อง')
  const m = new Map(), s = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }
  sendToPost({ text: 'ส', from: 'c1' }, s); expect(takeDraft(s)).toEqual({ text: 'ส', from: 'c1', imageUrl: '' }); expect(takeDraft(s)).toBe(null)
  m.set('lamom_social_draft', 'เก่า'); expect(takeDraft(s).text).toBe('เก่า')
})
