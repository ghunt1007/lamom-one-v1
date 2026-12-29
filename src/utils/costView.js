// (v1.0.3322) ใครเห็นต้นทุนและกำไรของรถ/ของแต่ง — ตั้งรายตำแหน่งที่ /settings/roles (roles/{id}.hideCost)
// ช่องที่ใส่ class="cost-only" ถูกซ่อนด้วย CSS เมื่อ <html data-no-cost> · ค่าในฟอร์มยังอยู่ กดบันทึกแล้วต้นทุนเดิมไม่หาย
import { getState } from '../core/store.js'
import { roleSeesCost } from '../core/permissions.js'

export const seesCost = () => roleSeesCost(getState('role') || getState('user')?.role, getState('user')?.extraGrants)

const COST_KEYS = ['ต้นทุน', 'กำไร', 'กำไรขั้นต้น', 'Margin', 'มูลค่ารวม']
/** แถวสำหรับส่งออก Excel: ตัดช่องต้นทุน/กำไรออกถ้าตำแหน่งนี้ไม่เห็นต้นทุน */
export const costRows = (rows, see = seesCost()) => see ? rows : rows.map(r => Object.fromEntries(Object.entries(r).filter(([k]) => !COST_KEYS.includes(k))))
