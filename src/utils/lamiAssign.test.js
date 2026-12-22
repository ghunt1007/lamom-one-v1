import { describe, it, expect, vi } from 'vitest'
vi.mock('../core/db.js', () => ({ listDocs: vi.fn(), updateDocData: vi.fn(), createDoc: vi.fn(), readDoc: vi.fn() }))
const { runLamiCommand } = await import('./lamiCommands.js')
const { autoLeadFollowupsToClose } = await import('./leadFollowups.js')

describe('เปลี่ยนผู้ดูแลผ่าน LAMI (v1.0.2795)', () => {
  it('นัดค้างของคนเดิมย้ายตาม · นัดที่มอบให้คนอื่นไว้ไม่แตะ', async () => {
    const saved = []
    const db = { updateDocData: async (...a) => { saved.push(a) }, listDocs: async () => [
      { id: 'f1', customerId: 'c1', status: 'pending', salesperson: 'วิภา' }, { id: 'f2', customerId: 'c1', status: 'pending', salesperson: 'การเงิน' },
      { id: 'f3', customerId: 'c1', status: 'done', salesperson: 'วิภา' }, { id: 'f4', customerId: 'c2', status: 'pending', salesperson: 'วิภา' }] }
    const c = { id: 'c1', firstName: 'ทดสอบ', assignedTo: 'วิภา' }
    const msg = await runLamiCommand({ kind: 'assign', customer: c, to: 'บี' }, { db })
    expect(saved).toEqual([['customers', 'c1', { assignedTo: 'บี' }], ['followups', 'f1', { salesperson: 'บี' }]])
    expect(msg).toContain('ย้ายนัดติดตาม 1 นัด')
  })
  it('กลับมาจอง → ปิดนัดโทรตามลูกค้าถอนจองด้วย', () => {
    expect(autoLeadFollowupsToClose([{ id: 'w', winBack: true, status: 'pending', customerId: 'c1' }], 'c1').length).toBe(1)
  })
})
