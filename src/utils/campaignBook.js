// (v1.0.3290) แคมเปญโฆษณาชุดเดียว: เดิมมีสองที่ (หน้าแคมเปญ กับหน้าหา Lead) เก็บคนละกล่อง และยอดใช้ ลีด การจอง เป็น 0 ตลอดเพราะไม่มีช่องให้แก้
// ลีด การจอง ส่งมอบ รายได้ นับจากลูกค้าจริง · ไม่ย้ายข้อมูล: อ่านรวม แล้วเขียนกลับที่เดิมของแต่ละรายการ (_col)
import { summarizeSources, normSource, reachedOf, liveBookings, SOURCE_INFO } from './sourcePerformance.js'
import { bangkokDate } from './myDay.js'

export const CAMPAIGN_COLS = ['marketing_campaigns', 'lead_gen_campaigns']
export const CHANNELS = { ...Object.fromEntries(Object.entries(SOURCE_INFO).filter(([k]) => !['phone', 'other'].includes(k)).map(([k, v]) => [k, v])), email: ['📧', 'อีเมล'], sms: ['💬', 'SMS'], social: ['📱', 'โซเชียลหลายช่องทาง'] }
const OLD = { walkin: 'walk-in', organic: 'website' }
/** ช่องทาง → ที่มาของลูกค้าที่นับให้แคมเปญ */
export const sourcesOf = ch => ch === 'social' ? ['facebook', 'instagram', 'tiktok'] : ['email', 'sms'].includes(ch) ? [] : [normSource(ch)]
/** type เดิมที่หน้าอื่นยังใช้ */
export const typeOf = ch => ({ google: 'google', line: 'line', event: 'event', email: 'email', sms: 'sms' })[ch] || 'social'
const day = v => String(v || '').slice(0, 10), num = v => Number(v) || 0
const key = v => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ')

export function campaignState(c, today) {
  if (['draft', 'paused', 'ended'].includes(c.status)) return c.status
  if (day(c.startDate) > today) return 'planned'
  return day(c.endDate) && day(c.endDate) < today ? 'ended' : 'active'
}
/** d = { marketing_campaigns, lead_gen_campaigns } → แถวรวม ใหม่สุดก่อน */
export function unifyCampaigns(d = {}, today = '') {
  return CAMPAIGN_COLS.flatMap(col => (d[col] || []).filter(c => c && !c.deleted).map(c => {
    const channel = OLD[c.channel] || c.channel || c.type || 'other'
    return { ...c, _col: col, channel, type: c.type || typeOf(channel), target: c.target || c.audience || '', budget: num(c.budget), spent: num(c.spent), reach: num(c.reach || c.impressions), clicks: num(c.clicks), state: campaignState(c, today) }
  })).sort((a, b) => day(b.startDate).localeCompare(day(a.startDate)))
}
/** ผลจริงของแต่ละแคมเปญ · exact = ลูกค้าที่ระบบรู้ว่ามาจากแคมเปญนี้ (ชื่อโฆษณาจากเฟซบุ๊ก หรือรหัสในลิงก์)
 *  ไม่มีเลยจึงนับทุกคนที่เข้ามาทางช่องทางนี้ในช่วงแคมเปญ (แคมเปญที่ทับกันจะนับคนเดียวกัน) */
export function withResults(rows, { customers = [], bookings = [] } = {}, today = '') {
  const live = customers.filter(c => c && !c.deleted).map(c => ({ c, on: bangkokDate(c.createdAt), src: normSource(c.source), tags: [c.fbCampaignName, c.utmCampaign].map(key).filter(Boolean) }))
  const byCust = liveBookings(bookings)
  return rows.map(p => {
    const names = [p.name, p.utmCampaign].map(key).filter(Boolean), from = day(p.startDate), to = day(p.endDate) || today, srcs = sourcesOf(p.channel)
    let hit = live.filter(x => x.tags.some(t => names.includes(t)))
    const exact = hit.length > 0
    if (!exact) hit = p.state === 'draft' || !from ? [] : live.filter(x => srcs.includes(x.src) && x.on >= from && x.on <= to)
    const t = summarizeSources({ customers: hit.map(x => x.c), bookings }, {}).total
    return { ...p, reported: num(p.leads), exact, leadIds: hit.map(x => x.c.id), bookedIds: hit.filter(x => reachedOf(x.c, byCust.get(x.c.id)).booked).map(x => x.c.id), leads: t.leads, booked: t.booked, delivered: t.delivered, sales: t.delivered, income: t.income,
      cpl: p.spent && t.leads ? Math.round(p.spent / t.leads) : null, perBooking: p.spent && t.booked ? Math.round(p.spent / t.booked) : null,
      roi: p.spent && t.income ? Math.round((t.income - p.spent) / p.spent * 100) : null }
  })
}
/** จำนวนคนไม่ซ้ำของหลายแคมเปญรวมกัน (แคมเปญที่ทับช่วงกันเห็นลูกค้าคนเดียวกัน) */
export const uniq = (rows, k) => new Set(rows.flatMap(r => r[k] || [])).size
export { spentIn } from './spentIn.js'
