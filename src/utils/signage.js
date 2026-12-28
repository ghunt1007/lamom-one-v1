// (v1.0.3286) จอโชว์รูม: ป้ายที่ขึ้นจอ = แคมเปญที่ลูกค้าได้และใช้ได้วันนี้ (หมดเขตแล้วหายเอง) + ป้ายที่ร้านทำเอง
import { isActiveOn, sortPrograms } from './salesPrograms.js'
import { promoLines } from './campaignLeads.js'
import { dmy } from './format.js'

export const SLIDE_BG = ['#1565C0', '#00796B', '#B45309', '#4A148C', '#B71C1C', '#1B5E20', '#212121', '#880E4F']
// แคมเปญเซลส์/ทีมคิดเองเป็นข้อเสนอเฉพาะคน ไม่ขึ้นจอให้ทุกคนเห็น
export const SCREEN_TYPES = ['brand', 'showroom', 'finance']
export const slideSecs = s => Math.min(120, Math.max(3, Math.round(Number(s?.duration)) || 8))

export function programSlides(programs, { today, hidden = [] } = {}) {
  return sortPrograms((programs || []).filter(p => SCREEN_TYPES.includes(p.type) && isActiveOn(p, today)))
    .map((p, i) => ({
      id: 'p:' + p.id, auto: true, active: !hidden.includes(p.id), programId: p.id,
      title: [p.brand, p.models?.length ? p.models.join(' / ') : 'ทุกรุ่น'].filter(Boolean).join(' '),
      kicker: p.title || '', lines: promoLines([p]), model: p.models?.length === 1 ? p.models[0] : '',
      foot: [p.dateTo && `ถึง ${dmy(p.dateTo)}`, 'เงื่อนไขเป็นไปตามที่ร้านกำหนด'].filter(Boolean).join(' · '),
      bg: SLIDE_BG[i % SLIDE_BG.length], duration: 10,
    }))
    .filter(s => s.lines.length)
}

export function ownSlides(slides, today) {
  return (slides || []).filter(s => !s.deleted).map(s => {
    const ended = !!s.until && s.until < today
    return { ...s, ended, active: s.active !== false && !ended, lines: [s.desc].filter(Boolean), foot: s.until ? `ถึง ${dmy(s.until)}` : '' }
  })
}

export const screenSlides = (programs, slides, { today, hidden = [] } = {}) => [...ownSlides(slides, today), ...programSlides(programs, { today, hidden })]
