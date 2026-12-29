import { describe, it, expect } from 'vitest'
import { joinForm, handleAgentJoin } from './agentJoin.js'
import { joinPendingLine } from './daily-report.js'
import { freelanceBoard, isPendingJoin, joinWelcomeText, joinUrl } from '../src/utils/freelance.js'
import { handleAgentView } from './agentPortal.js'

const req = b => ({ json: async () => b })
const good = { name: 'สมชาย ใจดี', phone: '081-234-5678', line: 'som', area: 'บางบัวทอง', how: 'มีเพจ', consent: true, c: 'co1' }

describe('v1.0.3415 ฟรีแลนซ์สมัครเอง', () => {
  it('ตรวจใบสมัคร', () => {
    expect(joinForm(good).ok).toBe(true)
    expect(joinForm(good).data.phone).toBe('0812345678')
    expect(joinForm({ ...good, phone: '123' }).error).toMatch('เบอร์')
    expect(joinForm({ ...good, consent: false }).error).toMatch('ยินยอม')
    expect(joinForm({ ...good, name: ' ' }).error).toMatch('ชื่อ')
    expect(joinForm({ ...good, c: 'a/b<x>' }).data.companyId).toBe('abx')
  })
  it('สร้างใบสมัครรออนุมัติ ไม่มีข้อมูลบัญชี', async () => {
    let saved = null
    const r = await handleAgentJoin(req({ ...good, bankAccount: '123' }), { findByPhone: async () => [], codeTaken: async () => false, create: async d => { saved = d; return 'id1' }, today: '2026-12-30', now: 1 }, 'ip-a')
    expect(r.body.ok).toBe(true)
    expect(saved.status).toBe('pending'); expect(saved.kind).toBe('freelance'); expect(saved.companyId).toBe('co1')
    expect(saved.code).toMatch(/^F[A-Z0-9]{5}$/); expect(saved.portalToken.length).toBe(22)
    expect(saved.bankAccount).toBeUndefined()
    expect(r.body.code).toBeUndefined()
  })
  it('เบอร์ซ้ำ = ไม่สร้างซ้ำ · บอทกรอกช่องซ่อน = เงียบ', async () => {
    let n = 0
    const deps = { findByPhone: async () => [{ phone: '0812345678' }], codeTaken: async () => false, create: async () => { n++; return 'x' }, now: 1 }
    expect((await handleAgentJoin(req(good), deps, 'ip-b')).body.dup).toBe(true)
    expect((await handleAgentJoin(req({ ...good, hp: 'x' }), deps, 'ip-b')).body.ok).toBe(true)
    expect(n).toBe(0)
  })
  it('จำกัดส่งถี่', async () => {
    const deps = { findByPhone: async () => [], codeTaken: async () => false, create: async () => 'x', now: 5 }
    let last
    for (let i = 0; i < 6; i++) last = await handleAgentJoin(req(good), deps, 'ip-c')
    expect(last.status).toBe(429)
  })
  it('รออนุมัติไม่นับในบอร์ด ไม่เปิดหน้าผลงาน · รายงานบอกจำนวน', async () => {
    const p = { id: 'p', kind: 'freelance', status: 'pending', name: 'เอ', code: 'FAAAAA', portalToken: 'A'.repeat(22) }
    expect(isPendingJoin(p)).toBe(true)
    expect(freelanceBoard([p, { id: 'b', kind: 'freelance', status: 'active', name: 'บี', code: 'FBBBBB' }], [], '2026-12').rows.length).toBe(1)
    const v = await handleAgentView(new URL('https://x/agent/view?t=' + 'A'.repeat(22)), { findAgent: async () => p, now: 1 }, 'ip-d')
    expect(v.status).toBe(404)
    expect(joinPendingLine([p, { kind: 'freelance', status: 'active' }])).toBe('📝 มีคนสมัครเป็นฟรีแลนซ์รออนุมัติ 1 คน (เอ) — กดอนุมัติที่หน้า 🧑‍💼 ฟรีแลนซ์')
    expect(joinPendingLine([])).toBe('')
  })
  it('ข้อความต้อนรับมีรหัส ค่าตอบแทน ลิงก์ลูกค้า และลิงก์ดูผลงาน', () => {
    const t = joinWelcomeText({ name: 'เอ', code: 'FAAAAA', rate: 3000, portalToken: 'tok' })
    expect(t).toContain('FAAAAA'); expect(t).toContain('3,000'); expect(t).toContain('ref=FAAAAA'); expect(t).toContain('agent.html?t=tok')
    expect(joinUrl('co1')).toBe('https://lamom-one.pages.dev/join.html?c=co1')
  })
})
