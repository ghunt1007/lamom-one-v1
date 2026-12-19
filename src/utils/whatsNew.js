// "✨ มีอะไรใหม่" — โชว์ครั้งเดียวต่อเครื่องหลังอัปเดตใหญ่ ให้ทีมรู้ว่ามีปุ่ม/ความสามารถใหม่อะไรบ้าง
// (ฟีเจอร์ใหม่ที่ไม่มีใครรู้ว่ามี = ไม่มีใครใช้) · จำว่าเห็นแล้วใน localStorage ถ้าเบราว์เซอร์ไม่ให้เก็บก็แค่ไม่โชว์
import { openModal } from './modal.js'
import { escHtml as esc } from './escape.js'

export const WHATS_NEW_ID = '2026-12-20-newyear'
// roles: ถ้าใส่ไว้ = โชว์เฉพาะตำแหน่งนั้น (เจ้าของ/แอดมินเห็นทุกข้อ) · ไม่ใส่ = โชว์ทุกคน
export const HIGHLIGHTS = [
  // (v1.0.2434) รอบ 20/12/2569 — เตรียมขึ้นปี 2570
  { icon: '🎯', title: 'ตั้งเป้าปี 2570 ได้ในคลิกเดียว', desc: 'หน้า "เป้าทั้งปี & งบแถม" กดร่างเป้าจากยอดส่งมอบจริงปี 2569 (+%) หรือคัดลอกเป้าปีก่อน แล้วแก้รายเดือนได้ · แท็บ 👤 แยกเซลส์ กดปุ่มเดียวแบ่งเป้ารายเดือนให้เซลส์ทุกคน — หน้าภาพรวม ตัวชี้วัด และคาดการณ์ส่งมอบใช้เป้านี้ทันที', path: '/finance/sales-budget', roles: ['manager'] },
  { icon: '🎆', title: 'หน้าใหม่ "สรุปทั้งปี"', desc: 'ส่งมอบ จอง มูลค่า เดือนที่ขายดีสุด อันดับเซลส์ รุ่น สี เทียบปีก่อนและเทียบเป้า พร้อมปุ่มคัดลอกส่งกลุ่มทีม', path: '/analytics/year-summary', roles: ['manager'] },
  { icon: '🎌', title: 'วันหยุดปี 2570 เพิ่มได้ในคลิกเดียว', desc: 'หน้าวันหยุด กด "📥 เพิ่มทั้ง 23 วัน" (วันหยุดธนาคาร) — เลือกวันที่ตรงวันหยุดจะขึ้นสีแดงเตือน และ LINE 09:00/18:00 บอกล่วงหน้า 3 วัน', path: '/settings/holidays' },
  { icon: '🏦', title: 'ถาม "พรุ่งนี้ธนาคารหยุดไหม"', desc: 'พิมพ์ใน LINE, LAMI หรือช่องค้นหา ตอบวันหยุด 60 วันข้างหน้า และเตือนใบจองที่นัดส่งมอบตรงวันธนาคารปิด', path: '/ai/ask' },
  { icon: '💳', title: 'เงินเดือนปี 2570 พร้อม', desc: 'ประกันสังคมคิดเพดานใหม่ให้เอง (สูงสุด 875 บาท) มีปุ่มปรับรายการเก่าในคลิกเดียว · ช่องหักภาษีมีปุ่ม 🧮 คำนวณให้ · สิทธิ์ลาเริ่มนับใหม่ทุกปี · ปฏิทินภาษีมี ภงด.1ก (สิ้น ก.พ.)', path: '/finance/payroll', roles: ['manager', 'hr', 'finance'] },
  { icon: '📅', title: 'นัดตรงวันหยุด ระบบเตือนเอง', desc: 'นัดทดลองขับ/นัดโชว์รูมทาง LINE ตรงวันหยุดจะบอกทันที · วันที่ติ๊ก 🔴 โชว์รูมปิด ลูกค้าเลือกนัดทดลองขับผ่านฟอร์มไม่ได้', path: '/settings/holidays' },
  { icon: '🎉', title: 'ข้อความอวยพรปีใหม่/ตรุษจีน/สงกรานต์', desc: 'หน้าส่งข้อความหาลูกค้า (Broadcast) แตะเทมเพลตเทศกาลแล้วแก้ก่อนส่งได้', path: '/comms/broadcast', roles: ['manager'] },
  // (v1.0.2368) รอบ 15/12/2569 — ใช้มือถือง่ายขึ้นแบบแอปทั่วไป
  { icon: '⚡', title: 'เปิดหน้าลูกค้า งานวันนี้ และ Pipeline เร็วขึ้นมาก', desc: 'ลูกค้าเยอะแค่ไหนก็ไม่ค้าง (เร็วขึ้น 3–6 เท่าบนมือถือ) · ป้ายสีเล็กๆ อ่านชัดขึ้นทั้งโหมดมืดและสว่าง · ข้อมูลช่องไหนว่างจะไม่ขึ้นคำแปลกๆ อีก', path: '/crm/customers' },
  { icon: '👆', title: 'แตะการ์ดเพื่อเปิดดูได้เลย', desc: 'การ์ดใบเสนอราคา ติดตามลูกค้า ทดลองขับ ใบส่งมอบ และตารางที่เป็นการ์ดบนมือถือ แตะตรงไหนของการ์ดก็เปิดรายละเอียด ไม่ต้องเล็งปุ่ม "ดู" เล็กๆ', path: '/crm/quotation' },
  { icon: '👇', title: 'ปัดหัวหน้าต่างลงเพื่อปิด', desc: 'หน้าต่างทุกอันบนมือถือ (ฟอร์ม รายละเอียดลูกค้า ใบจอง เมนู) จับแถบเล็กด้านบนแล้วปัดลงก็ปิดได้ เหมือนแอปทั่วไป', path: '/crm/customers' },
  { icon: '🔙', title: 'ปุ่มย้อนกลับมุมซ้ายบน', desc: 'หน้าที่เปิดจากเมนู กดปุ่ม ‹ มุมซ้ายบนเพื่อกลับหน้าก่อน · แตะปุ่มแถบล่างของหน้าที่เปิดอยู่ซ้ำ = เลื่อนกลับขึ้นบนสุด', path: '/finance/loan-calc' },
  { icon: '🔍', title: 'ค้นหาชื่อลูกค้า เจอคนก่อน + ปุ่มโทรสีเขียว', desc: 'กด 🔍 มุมบนพิมพ์ชื่อหรือเบอร์ รายชื่อลูกค้าขึ้นบนสุด เบอร์อ่านง่าย แตะปุ่มเขียวโทรได้ทันที · เบอร์ในใบจองแตะโทรได้แล้ว', path: '/crm/customers' },
  { icon: '📱', title: 'หัวหน้าทุกหน้ากะทัดรัด อ่านง่ายขึ้น', desc: 'ชื่อหน้า ปุ่ม ⋯ และปุ่มหลักอยู่แถวเดียว เห็นข้อมูลเร็วขึ้น · เบอร์โทรโชว์แบบ 0xx-xxx-xxxx · ตัวหนังสือเล็กเกินขยายให้แล้ว', path: '/crm/bookings' },
  { icon: '📱', title: 'หน้าจอมือถือแบบใหม่ (คอมเหมือนเดิม)', desc: 'เปิดในมือถือได้หน้าตาสำหรับมือถืออัตโนมัติ ตัวใหญ่ ปุ่มใหญ่ แถบล่างมี ➕ สร้างใหม่ และ ☰ เมนู กดย้อนกลับปิดหน้าต่างได้ · ติดตั้งเป็นแอปบนหน้าจอหลักได้ที่ ☰ เมนู → 📲', path: '/crm/my-day' },
  { icon: '📺', title: 'โชว์ลูกค้า + ส่งเป็นรูปเข้า LINE', desc: 'หันจอให้ลูกค้าดูค่างวดตัวใหญ่ ตารางเปลี่ยนเงินดาวน์ หรือเทียบหลายรุ่น แล้วกดส่งเป็นรูปให้ลูกค้า — มีในใบเสนอราคา หน้าคำนวณค่างวด หน้าเทียบรถ และคำตอบ LAMI', path: '/finance/loan-calc', roles: ['manager', 'sales'] },
  { icon: '🧭', title: 'เห็นว่าลูกค้าถึงขั้นไหนแล้ว', desc: 'เปิดลูกค้าเห็นเส้นทาง ติดต่อ → ลองขับ → ใบเสนอ → ไฟแนนซ์ → จอง → ส่งมอบ พร้อมปุ่ม ▶ ขั้นถัดไป กดทำได้เลย (ถาม LAMI หรือ LINE "หา ชื่อ" ก็เห็น)', path: '/crm/customers', roles: ['manager', 'sales'] },
  { icon: '📞', title: 'โทรไล่ทีละคน + บันทึกผลแตะเดียว', desc: 'กด "📞 โทรไล่ทีละคน" ในงานวันนี้ / ลูกค้า / ติดตามลูกค้า / Pipeline / ใบเสนอราคา / ทดลองขับ / ปลุกลีดเก่า / เตือนเช็คระยะ / ต่อประกัน — ก่อนโทรเห็นว่าควรคุยเรื่องอะไรและครั้งก่อนคุยอะไรไว้ วางสายเลือกผล (คัดลอกข้อความ LINE ส่งลูกค้าได้) → คนถัดไปเอง จบคิวคัดลอกสรุปส่งหัวหน้า · ตั้งเป้าโทรต่อวันได้ · ถาม LAMI "วันนี้โทรไปกี่สาย"', path: '/crm/my-day', roles: ['manager', 'sales'] },
  { icon: '📤', title: 'แชร์แชตลูกค้าเข้าแอปเป็นลีด', desc: 'Android ที่ติดตั้งแอปแล้ว: กดค้างข้อความลูกค้าใน LINE → แชร์ → LAMOM ONE ระบบกรอกชื่อ เบอร์ รุ่นให้ · หรือกด 📇 เลือกจากรายชื่อในโทรศัพท์', action: 'quickLead', roles: ['manager', 'sales', 'marketing'] },
  { icon: '📇', title: 'QR นามบัตรของเซลส์แต่ละคน', desc: 'หน้า งานของฉันวันนี้ กด 📇 QR ของฉัน บันทึกรูปไปใส่นามบัตรหรือส่งในแชต ลูกค้าสแกนฝากชื่อ ลีดเข้าชื่อคุณทันทีและแจ้งเตือนทาง LINE', path: '/crm/my-day', roles: ['manager', 'sales'] },
  { icon: '🔳', title: 'QR ที่บูธและที่รถโชว์ ลูกค้าสแกนฝากชื่อเอง', desc: 'พิมพ์ป้าย QR จากตารางออกบูธ หรือหน้า QR ประจำรุ่นรถ ลูกค้าสแกนกรอกชื่อ-เบอร์ ลีดเข้าระบบติดชื่องาน/รุ่น และแจ้งเซลส์ทันที ถ้า 10 นาทียังไม่ติดต่อจะเตือนซ้ำ', path: '/marketing/events', roles: ['manager', 'sales', 'marketing'] },
  { icon: '🤝', title: 'ลิงก์แนะนำเพื่อนใช้ได้จริง', desc: 'สร้างลิงก์ + QR ให้ลูกค้าเก่าส่งต่อเพื่อน เพื่อนสแกนหรือกรอกชื่อ-เบอร์แล้วลีดเข้าระบบทันทีพร้อมรหัสผู้แนะนำ ระบบนับลีด/จอง/ขายได้และค่าคอมให้เอง', path: '/crm/referral-qr', roles: ['manager', 'sales', 'marketing'] },
  { icon: '📣', title: 'ลูกค้าเดิมทักกลับมา ขึ้นให้โทรกลับก่อน', desc: 'ลูกค้าที่เคยคุยแล้วกรอกฟอร์ม/สแกน QR เข้ามาอีกครั้ง ระบบแจ้งผู้ดูแลเดิมทันที และขึ้นหัวข้อ 📣 ในหน้างานวันนี้กับรายงาน 09:00 จนกว่าจะกด ✅ ติดต่อแล้ว ถาม LAMI ว่า "ใครทักกลับมาบ้าง" ก็ได้', path: '/crm/my-day', roles: ['manager', 'sales'] },
  { icon: '📞', title: 'ฟอร์มลูกค้ามีปุ่มโทรหาโชว์รูม', desc: 'ลูกค้าที่สแกน QR/กดลิงก์ เห็นชื่อโชว์รูมและกดโทรหาได้ทันที (ตอนฟอร์มยังไม่เปิดก็โทรได้) ใส่ชื่อบริษัทและเบอร์โชว์รูมที่หน้า ข้อมูลบริษัท', path: '/settings/company', roles: [] },
  { icon: '📅', title: 'ปฏิทินงานรวมที่เดียว', desc: 'นัดลูกค้า ทดลองขับ ส่งมอบ ตามไฟแนนซ์ และงานติดตาม รวมในปฏิทินเดียว ทำเสร็จกด ✓ ได้เลย', path: '/calendar' },
  { icon: '🤖', title: 'สั่ง LAMI เป็นประโยคได้', desc: 'พิมพ์เช่น "นัดสมชายพรุ่งนี้ 10 โมง" หรือ "จดว่า สมชาย ขอส่วนลด" แล้วกด ✅ ทำเลย ไม่ต้องเปิดฟอร์ม', path: '/ai/ask' },
  { icon: '🌞', title: 'งานของฉันวันนี้', desc: 'ใครต้องโทร ใครต้องตาม โปรไหนใกล้หมด เรียงให้แล้วในหน้าเดียว กดเบอร์เพื่อโทรได้ทันที', path: '/crm/my-day' },
  { icon: '🔔', title: 'ลีดใหม่เด้งเข้า LINE ทันที', desc: 'ลีดจากฟอร์ม/เว็บ/Facebook แจ้งเซลส์ที่ดูแลทันที ถ้า 30 นาทียังไม่ได้ติดต่อจะเตือนอีกครั้ง', path: '/crm/customers', roles: ['manager', 'sales', 'marketing'] },
  { icon: '🗗', title: 'เปิดหลายหน้าต่างพร้อมกัน', desc: 'กดปุ่ม 🗗 หรือ Ctrl+คลิกเมนู เพื่อเปิดอีกหน้าคู่กัน เช่น ใบจองคู่กับลูกค้า ข้อมูลอัปเดตตรงกันเอง', path: '/crm/bookings', desktop: true },
  { icon: '📣', title: 'ตั้งเวลาโพสต์ Facebook / Instagram', desc: 'เขียนโพสต์ล่วงหน้า ระบบโพสต์ให้ตามเวลา และดูผลโฆษณาต่อแคมเปญว่าได้ลีด/ยอดจองเท่าไร', path: '/marketing/channels', roles: ['marketing'] },
  { icon: '🧹', title: 'ใบจองที่ต้องแก้ใน Sheet', desc: 'ปุ่ม 🧹 ในหน้าใบจองชี้ใบที่ข้อมูลขาดจนรายงานนับพลาด เช่น ส่งมอบแล้วไม่มีวันที่ หรือชื่อเซลส์ไม่ตรงกับพนักงาน บอกคอลัมน์ที่ต้องแก้ให้เลย', path: '/crm/bookings', roles: [] },
  { icon: '🚦', title: 'เช็กความพร้อมระบบในหน้าเดียว', desc: 'ดูว่ากุญแจ LINE/Meta/AI ใส่ครบไหม รายงาน LINE ส่งออกจริงไหม โควตา LINE เหลือเท่าไร และสำรองข้อมูลล่าสุดเมื่อไร — ถ้ามีปัญหาจะขึ้นแถบเตือนที่หน้าแรกเอง', path: '/settings/health', roles: [] },
]
const ALL_ROLES = ['owner', 'admin']
export function highlightsFor(role, owner = false) {
  if (owner || ALL_ROLES.includes(role)) return HIGHLIGHTS
  return HIGHLIGHTS.filter(h => !h.roles || h.roles.includes(role))
}

export function shouldShowWhatsNew(seen, id = WHATS_NEW_ID) { return seen !== id }

const KEY = 'lamom.whatsNewSeen'
export function maybeShowWhatsNew({ navigate, openQuickLead, role, owner } = {}) {
  const phone = globalThis.document?.documentElement?.dataset?.device === 'mobile'
  const items = highlightsFor(role, owner).filter(h => !(phone && h.desktop))
  let seen = null
  try { seen = localStorage.getItem(KEY) } catch { return }
  if (!shouldShowWhatsNew(seen)) return
  try { localStorage.setItem(KEY, WHATS_NEW_ID) } catch { return }
  const { el, close } = openModal({
    title: '✨ มีอะไรใหม่ใน LAMOM ONE', size: 'md',
    body: `<div style="display:flex;flex-direction:column;gap:8px">${items.map((h, i) => `
      <div class="card" style="padding:10px 12px;display:flex;gap:10px;align-items:flex-start">
        <div style="font-size:1.5rem;line-height:1">${h.icon}</div>
        <div style="flex:1;min-width:0"><div style="font-weight:700;font-size:0.88rem">${esc(h.title)}</div><div style="font-size:0.78rem;color:var(--text-muted);line-height:1.55">${esc(h.desc)}</div>
          <button class="btn btn-secondary btn-xs wn-go" data-i="${i}" style="margin-top:6px">ลองเลย →</button></div>
      </div>`).join('')}</div>`,
    footer: `<button class="btn btn-primary" id="wn-ok">เข้าใจแล้ว 👍</button>`,
  })
  el.querySelector('#wn-ok').addEventListener('click', close)
  el.querySelectorAll('.wn-go').forEach(b => b.addEventListener('click', () => {
    const h = items[+b.dataset.i]
    close()
    if (h.path) navigate?.(h.path)
    else if (h.action === 'quickLead') openQuickLead?.()
  }))
}
