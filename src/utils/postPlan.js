// (v1.0.3316) งานโพสต์เส้นเดียว: วางแผน (ปฏิทิน) → AI เขียนจากราคาและแคมเปญจริง → โพสต์/ตั้งเวลาในหน้าช่องทาง
import { CUSTOMER_TYPES, programLine, programsForCar } from './salesPrograms.js'

export const PLATS = { facebook: { icon: '📘', label: 'เฟซบุ๊ก' }, instagram: { icon: '📸', label: 'ไอจี' }, tiktok: { icon: '🎵', label: 'ติ๊กต็อก' }, line: { icon: '💚', label: 'ไลน์' }, youtube: { icon: '▶️', label: 'ยูทูบ' }, website: { icon: '🌐', label: 'เว็บ' }, twitter: { icon: '🐦', label: 'เอ็กซ์' } }
export const KINDS = {
  promo: { icon: '🔥', name: 'โปรโมชันรถ', car: true }, intro: { icon: '🚗', name: 'แนะนำรุ่น', car: true }, drive: { icon: '🛞', name: 'ชวนทดลองขับ', car: true },
  handover: { icon: '🎉', name: 'ส่งมอบรถ', car: true, note: 'ใส่ชื่อหรือรูปลูกค้าเฉพาะที่ลูกค้าอนุญาตแล้ว' }, service: { icon: '🔧', name: 'ดูแลรถและศูนย์บริการ' }, event: { icon: '🎪', name: 'ชวนมางาน' }, tip: { icon: '💡', name: 'ความรู้เรื่องรถ' },
}
const price = n => Number(n).toLocaleString('en-US')

/** ข้อเท็จจริงที่ให้ AI ใช้ = ราคาตั้งในระบบ + แคมเปญที่ลูกค้าได้และใช้ได้ในวันที่จะลง (ไม่มีข้อมูลภายในร้าน) */
export function postFacts({ brand = '', model = '', vehicles = [], programs = [], date }) {
  if (!model) return []
  const trims = vehicles.filter(v => v.brand === brand && v.model === model && Number(v.price) > 0)
  const promos = programsForCar(programs, { brand, model, date }).filter(p => CUSTOMER_TYPES.includes(p.type))
  return [...trims.slice(0, 8).map(v => `ราคา ${[brand, model, v.variant || v.trim || v.subModel].filter(Boolean).join(' ')} ${price(v.price)} บาท`), ...promos.slice(0, 8).map(p => programLine({ ...p, subsidy: 0, owner: '' }))]
}

const KEY = 'lamom_post_draft', OLD = 'lamom_social_draft'
/** ส่งข้อความไปหน้าโพสต์ (from = รายการในปฏิทินที่จะเปลี่ยนเป็น "ลงแล้ว" หลังโพสต์สำเร็จ) */
export function sendToPost(d, store = globalThis.sessionStorage) { try { store.setItem(KEY, JSON.stringify(d)) } catch { /* เปิดหน้าโพสต์เปล่า */ } }
export function takeDraft(store = globalThis.sessionStorage) {
  try {
    const raw = store.getItem(KEY), old = store.getItem(OLD); store.removeItem(KEY); store.removeItem(OLD)
    const d = raw ? JSON.parse(raw) : old ? { text: old } : null
    return d?.text ? { text: String(d.text), from: d.from || '', imageUrl: d.imageUrl || '' } : null
  } catch { return null }
}

const day = x => String(x || '').slice(0, 10)
/** แบ่งแผนตามเวลา + รวมโพสต์ที่ระบบโพสต์ให้จริง */
export function planGroups(rows, posts, today) {
  const wk = new Date(Date.parse(today + 'T00:00:00Z') + 7 * 864e5).toISOString().slice(0, 10), open = rows.filter(r => r.status !== 'published').sort((a, b) => (day(a.publishDate) || '9').localeCompare(day(b.publishDate) || '9'))
  const d = r => day(r.publishDate)
  const auto = posts.filter(p => p.status === 'published' && p.content && !rows.some(r => r.postId && r.postId === p.id)).map(p => ({ id: p.id, _post: true, title: p.content, publishDate: day(p.publishedAt), platforms: p.platforms || (p.platform ? [p.platform, ...(p.toInstagram ? ['instagram'] : [])] : []), author: p.postedBy || '' }))
  return {
    late: open.filter(r => d(r) && d(r) < today), today: open.filter(r => d(r) === today), week: open.filter(r => d(r) > today && d(r) <= wk), later: open.filter(r => d(r) > wk || !d(r)),
    done: [...rows.filter(r => r.status === 'published'), ...auto].sort((a, b) => d(b).localeCompare(d(a))),
  }
}
/** ร่าง/ตั้งเวลาจากหน้าโซเชียลเดิม (ไม่เคยถูกโพสต์จริง) → รายการในปฏิทิน */
export const oldDrafts = posts => posts.filter(p => p && !p.deleted && !p.movedTo && ['draft', 'scheduled'].includes(p.status) && p.content)
export const oldToPlan = p => ({ title: p.content.split('\n').find(x => x.trim())?.trim().slice(0, 80) || 'โพสต์', caption: p.content, platforms: p.platforms || [], publishDate: day(p.scheduledAt), status: 'planned', type: 'post', author: '' })
