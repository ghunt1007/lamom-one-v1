// (v1.0.3274) โหลดเรทจริงของร้าน (แยกจาก shopRate.js เพราะตัวตอบ LINE ใช้ไฟล์นั้นด้วย แต่ใช้ core/db.js ไม่ได้)
import { listLive } from '../core/db.js'
import { todayBangkok } from './format.js'

export async function loadShopRates() {
  const [banks, programs] = await Promise.all([listLive('finance_banks', [], 'name', 'asc', 50).catch(() => []), listLive('sales_programs', [], 'dateFrom', 'desc', 1000).catch(() => [])])
  return { banks, programs, today: todayBangkok() }
}
