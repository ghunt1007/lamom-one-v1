import { describe, it, expect, vi, afterEach } from 'vitest'
import { lineTdBook } from './daily-report.js'

// (v1.0.2450) นัดทดลองขับทาง LINE ตรงวันที่โชว์รูมปิด → คำตอบมีคำเตือนต่อท้าย
const S = v => ({ stringValue: v })
const doc = (id, f) => ({ document: { name: `p/${id}`, fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'boolean' ? { booleanValue: v } : S(v)])) } })
function mockFs() {
  return vi.fn(async (url, opt = {}) => {
    if (String(url).endsWith(':runQuery')) {
      const col = JSON.parse(opt.body).structuredQuery.from[0].collectionId
      const rows = col === 'customers' ? [doc('c1', { firstName: 'สมชาย', lastName: 'ทดสอบ', phone: '0812345678', assignedTo: 'วิภา', interestedModel: 'S07' })]
        : col === 'holidays' ? [doc('h1', { date: '2027-01-01', name: 'วันขึ้นปีใหม่', type: 'national', showroomOpen: false })] : []
      return { ok: true, json: async () => rows }
    }
    return { ok: true, json: async () => ({ name: 'p/new' }) }
  })
}
describe('LINE test-drive booking on a closed day', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
  it('books and warns that the showroom is closed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-30T03:00:00Z'))
    vi.stubGlobal('fetch', mockFs())
    const r = await lineTdBook({ FIREBASE_PROJECT_ID: 'p' }, 't', { q: 'สมชาย', when: '1/1', time: '10:00' }, { name: 'วิภา' }, false)
    expect(r).toContain('🚙 นัดทดลองขับแล้ว')
    expect(r).toContain('วันขึ้นปีใหม่ — โชว์รูมปิด')
  })
  it('normal day → no note', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-30T03:00:00Z'))
    vi.stubGlobal('fetch', mockFs())
    const r = await lineTdBook({ FIREBASE_PROJECT_ID: 'p' }, 't', { q: 'สมชาย', when: '4/1', time: '10:00' }, { name: 'วิภา' }, false)
    expect(r).toContain('🚙 นัดทดลองขับแล้ว')
    expect(r).not.toContain('โชว์รูมปิด')
  })
})
