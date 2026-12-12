// (v1.0.2176) 📅 ลงปฏิทินมือถือ — ลิงก์ Google Calendar พร้อมกรอกนัดให้ (Android เปิดแอปปฏิทิน · iPhone เปิดหน้าเว็บ)
// มือถือจะเตือนเองแม้ไม่ได้เปิดแอป LAMOM (ตัวเตือนในแอปทำงานเฉพาะตอนเปิดแอปอยู่)
const pad = n => String(n).padStart(2, '0')
const ymd = d => String(d || '').slice(0, 10).replace(/-/g, '')

function addMinutes(date, time, minutes) {
  const [y, mo, d] = String(date).slice(0, 10).split('-').map(Number)
  const [h, mi] = String(time).split(':').map(Number)
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi + minutes))
  return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00`
}

export function gcalLink({ title = '', date = '', time = '', minutes = 60, details = '', location = '' } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(String(date))) return ''
  let dates
  if (/^\d{1,2}:\d{2}$/.test(String(time || '').trim())) {
    const t = String(time).trim().padStart(5, '0')
    dates = `${ymd(date)}T${t.replace(':', '')}00/${addMinutes(date, t, minutes)}`
  } else {
    const [y, mo, d] = String(date).slice(0, 10).split('-').map(Number)
    const n = new Date(Date.UTC(y, mo - 1, d + 1))
    dates = `${ymd(date)}/${n.getUTCFullYear()}${pad(n.getUTCMonth() + 1)}${pad(n.getUTCDate())}`
  }
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, dates, ctz: 'Asia/Bangkok' })
  if (details) q.set('details', details)
  if (location) q.set('location', location)
  return 'https://calendar.google.com/calendar/render?' + q.toString()
}

export function calButton(args, label = '📅 ลงปฏิทินมือถือ') {
  const url = gcalLink(args)
  return url ? `<a class="btn btn-secondary btn-sm" href="${url.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" target="_blank" rel="noopener" title="เพิ่มนัดนี้ลงปฏิทินในมือถือ มือถือจะเตือนเองแม้ไม่ได้เปิดแอป">${label}</a>` : ''
}
