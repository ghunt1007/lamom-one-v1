import { describe, it, expect, vi } from 'vitest'
import fs from 'node:fs'
import { isWriting } from './lamiAnswer.js'
import { reportAsk } from './reportAsk.js'
import { normalizeQuery } from './queryNormalize.js'
import { buyAsk, baysText } from './buyAsk.js'
import { buildInsights } from './aiInsights.js'

describe('3321 คำตอบชุดเดียวทุกหน้า', () => {
  it('แผง หน้าถาม LAMI และทีมผู้ช่วย AI ใช้ตัวตอบเดียวกัน', () => {
    for (const p of ['src/utils/lamiPanel.js', 'src/pages/ai/AiAssistantChat.js']) expect(fs.readFileSync(p, 'utf8')).toContain('.shopAnswer(')
    expect(fs.readFileSync('src/pages/ai/AiOfficers.js', 'utf8')).toContain('.plainAnswer(')
  })
  it('ขอให้เขียนโพสต์ = ให้ AI เขียน · ตรวจโพสต์และคำถามอื่นไม่ใช่', () => {
    expect(isWriting('ช่วยคิดโพสต์ชวนทดลองขับ')).toBe(true); expect(isWriting('เขียนแคปชั่น S07')).toBe(true)
    expect(isWriting('ตรวจโพสต์ S07 ลด 50,000')).toBe(false); expect(isWriting('วันนี้มีนัดทดลองขับไหม')).toBe(false)
  })
  it('รุ่นขายดีปีนี้ ช่องซ่อม และเทียบปีที่แล้ว', () => {
    expect(reportAsk('รุ่นไหนขายดีสุดปีนี้')).toMatchObject({ subject: 'sold', by: 'car', span: 'year' })
    expect(reportAsk('รุ่นไหนขายดีสุดเดือนนี้')).toBeNull()
    expect(normalizeQuery('เทียบยอดขายกับปีที่แล้ว')).toBe('ยอดปีนี้เทียบปีที่แล้ว')
    expect(buyAsk('ช่องซ่อมไหนว่างบ้าง')).toEqual({ kind: 'bays' }); expect(buyAsk('คิวซ่อมวันนี้')).toEqual({ kind: 'bays' })
    const t = baysText([{ id: 'A' }, { id: 'B' }], [{ bay: 'A', status: 'inprogress', plate: '1กข 1' }, { status: 'waiting', plate: '2ขค 2' }])
    expect(t).toContain('ว่าง 1 จาก 2 ช่อง: B'); expect(t).toContain('A · 1กข 1'); expect(t).toContain('รอเข้าช่อง 1 คัน: 2ขค 2')
  })
  it('ข้อสังเกต: รุ่นที่คนสนใจแต่ไม่มีรถ ใบซ่อมค้าง และเรื่องร้องเรียนด่วน', () => {
    const by = Object.fromEntries(buildInsights({ today: '2026-12-29',
      customers: [{ stage: 'lead', interestedModel: 'S07' }, { stage: 'pp', interestedModel: 's07' }, { stage: 'pp', interestedModel: 'S05' }],
      vehicles: [{ brand: 'DEEPAL', model: 'S05', status: 'available', arrivedAt: '2026-12-20' }],
      jobs: [{ status: 'inprogress', createdAt: '2026-12-10', jobNo: 'JC-1' }, { status: 'delivered', createdAt: '2026-12-01' }],
      complaints: [{ status: 'open', priority: 'high', custName: 'มานี', subject: 'รถมีเสียง' }, { status: 'closed', priority: 'high' }] }).map(i => [i.kind, i]))
    expect(by.wantnostock.title).toBe('มีคนสนใจ S07 2 คน แต่ไม่มีรถพร้อมขาย')
    expect(by.jobstuck.detail).toBe('JC-1 19 วัน'); expect(by.complaint.detail).toBe('มานี รถมีเสียง')
  })
})
describe('3321 ส่งออกไฟล์บอกผลตามจริง', () => {
  it('ไม่มีข้อมูล = บอกว่าไม่มี ไม่ใช่สำเร็จ', async () => {
    const showToast = vi.fn(); vi.doMock('../core/store.js', () => ({ showToast }))
    const { exportToExcel, exportToCSV } = await import('./importExport.js')
    expect(await exportToCSV(undefined)).toBe(0)
    await vi.waitFor(() => expect(showToast).toHaveBeenCalledWith('ยังไม่มีข้อมูลให้ส่งออก', 'info'))
    expect(await exportToExcel([], 'x')).toBe(0)
  })
})
