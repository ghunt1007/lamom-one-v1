import { describe, it, expect, vi } from 'vitest'
import { receiveToStock } from './stockIn.js'

const db = () => ({ createDoc: vi.fn(async () => 'new'), updateDocData: vi.fn(async () => {}) })
describe('รับรถเข้าสต็อก', () => {
  it('คันใหม่ ปีรถที่ไม่ได้ใส่ต้องว่าง ไม่เดา', async () => {
    const d = db()
    expect(await receiveToStock(d, { brand: 'DEEPAL', model: 'S07', vin: 'LS5A3000001', cost: 900000 }, { stock: [], today: '2026-12-29', companyId: 'c1' })).toEqual({ id: 'new', merged: false })
    expect(d.createDoc.mock.calls[0][1]).toMatchObject({ year: '', cost: 900000, status: 'available', companyId: 'c1', arrivedAt: '2026-12-29' })
  })
  it('เลขตัวถังซ้ำ เติมเฉพาะช่องที่ว่าง ไม่สร้างคันซ้ำ', async () => {
    const d = db()
    const r = await receiveToStock(d, { vin: 'ls5a-3000001', color: 'ดำ', cost: 900000 }, { stock: [{ id: 's1', vin: 'LS5A3000001', color: 'ขาว', cost: 0, arrivedAt: '2026-12-01', status: 'reserved' }], today: '2026-12-29' })
    expect(r).toEqual({ id: 's1', merged: true })
    expect(d.createDoc).not.toHaveBeenCalled()
    expect(d.updateDocData).toHaveBeenCalledWith('vehicles', 's1', { cost: 900000 })
  })
  it('บันทึกพลาดต้องแจ้ง ไม่กลืนข้อผิดพลาด', async () => {
    const d = db(); d.createDoc.mockRejectedValue(new Error('x'))
    await expect(receiveToStock(d, { vin: '' }, { today: '2026-12-29' })).rejects.toThrow()
  })
})
