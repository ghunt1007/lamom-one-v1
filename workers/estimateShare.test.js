import { describe, it, expect, vi } from 'vitest'
import { handleEstView, handleEstReply } from './estimateShare.js'
import { estBadge, estCanReply, estMessage } from '../src/utils/estimateShare.js'

const T = 'ABCDEFGHJKLMNPQRSTUVWX', now = Date.parse('2026-12-29T05:00:00Z')
const E = { id: 'e1', shareToken: T, shareAt: '2026-12-28T05:00:00Z', customer: 'คุณวิภา สุขใจ', phone: '0812345678', plate: 'กก 1', model: 'S07', by: 'สมศรี', items: [{ name: 'ผ้าเบรก', qty: 2, price: 500, cost: 111 }], laborTotal: 300, vat: 91, grand: 1391 }
const mk = (e = E) => ({ now, findEst: async () => e, patchEst: vi.fn(async () => true), shop: async () => ({ name: 'ศูนย์', phone: '021234567' }), notifySeller: vi.fn(async () => true), notifyApp: vi.fn(async () => true) })
const view = (d, ip, p = '') => handleEstView(new URL('https://w/est/view?t=' + T + p), d, ip)
const post = (d, act, ip) => handleEstReply(new Request('https://w/est/reply', { method: 'POST', body: JSON.stringify({ t: T, act }) }), d, ip)

describe('ลิงก์ใบประเมินซ่อม (v1.0.3332)', () => {
  it('ไม่เปิดเผยเบอร์ นามสกุล ต้นทุน และนับการเปิดดู', async () => {
    const d = mk(), r = await view(d, '1')
    expect(r.body.e).toMatchObject({ first: 'วิภา', grand: 1391, open: true, items: [{ name: 'ผ้าเบรก', qty: 2, total: 1000 }] })
    expect(JSON.stringify(r.body)).not.toMatch(/0812345678|สุขใจ|สมศรี|111|cost/)
    expect(d.patchEst.mock.calls[0][1].shareViews).toBe(1)
    const p = mk(); await view(p, '2', '&p=1'); expect(p.patchEst).not.toHaveBeenCalled()
  })
  it('ลูกค้าตกลง บันทึกยอดที่เห็นและแจ้งพนักงานครั้งเดียว', async () => {
    const d = mk()
    expect((await post(d, 'ok', '3')).status).toBe(200)
    expect(d.patchEst.mock.calls[0][1].custReply).toMatchObject({ act: 'ok', grand: 1391 })
    expect(d.notifySeller).toHaveBeenCalledWith('สมศรี', expect.stringContaining('ซ่อมเลย'))
    const again = mk({ ...E, custReply: { act: 'ok', at: '2026-12-29T04:50:00Z' } }); await post(again, 'ok', '4'); expect(again.notifySeller).not.toHaveBeenCalled()
  })
  it('เปิดใบงานแล้ว เกิน 30 วัน ลบแล้ว หรือคำสั่งแปลก ตอบไม่ได้', async () => {
    expect((await post(mk({ ...E, jobNo: 'JC1' }), 'ok', '5')).status).toBe(400)
    expect((await post(mk({ ...E, shareAt: '2026-11-20T00:00:00Z' }), 'ok', '6')).status).toBe(400)
    expect((await post(mk({ ...E, deleted: true }), 'ok', '7')).status).toBe(404)
    expect((await post(mk(), 'constructor', '8')).status).toBe(400)
    expect((await view(mk({ ...E, shareToken: 'X'.repeat(22) }), '9')).status).toBe(404)
    expect(estCanReply({ createdAt: '2026-12-20' }, now)).toBe(true)
  })
  it('ป้ายและข้อความ', () => {
    expect(estBadge({ custReply: { act: 'ok' } })[1]).toBe('success')
    expect(estBadge({})).toBeNull()
    expect(estMessage(E, 'https://x')).toContain('1,391 บาท')
  })
})
