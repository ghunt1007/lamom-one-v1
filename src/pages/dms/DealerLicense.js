/**
 * ใบอนุญาตของร้าน
 * Route: /dms/licenses
 * (v1.0.3294) แก้และลบได้ ต่ออายุแล้วเก็บประวัติใบเดิม วันหมดอายุขึ้นปฏิทินงานเอง (เดิมเพิ่มได้อย่างเดียว พิมพ์ผิดแก้ไม่ได้)
 */
import { recordBook } from '../../utils/recordBook.js'
import { openRecord, setTo } from '../../utils/recordForm.js'
import { formatDate, todayBangkok, daysFromToday } from '../../utils/format.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc } from '../../core/db.js'
import { escHtml } from '../../utils/escape.js'
import { dueText } from '../../utils/officeDates.js'

const NOTIFY_ROLES = ['manager', 'owner', 'admin']
const SOON = 60
const ST = { expired: ['หมดอายุแล้ว', 'danger'], expiring: ['ใกล้หมดอายุ', 'warning'], ok: ['ใช้ได้', 'success'], none: ['ไม่มีวันหมดอายุ', 'secondary'], stopped: ['เลิกใช้แล้ว', 'secondary'] }

/** สถานะคิดจากวันนี้ทุกครั้ง */
export function licenseState(l) {
  if (l.status === 'stopped') return 'stopped'
  if (!l.expiry) return 'none'
  const n = daysFromToday(l.expiry)
  return n < 0 ? 'expired' : n <= (l.renewDays ?? SOON) ? 'expiring' : 'ok'
}

async function remind(l) {
  try {
    const to = (await listDocs('users', [], 'createdAt', 'desc', 500)).filter(u => u.uid && NOTIFY_ROLES.includes(u.role))
    await Promise.all(to.map(u => createDoc('notifications', { type: 'system', title: `⚠️ ใบอนุญาต: ${l.name}`, body: `${l.no ? `เลขที่ ${l.no} · ` : ''}หมดอายุ ${formatDate(l.expiry)} (${dueText(l.expiry)})`, userId: u.uid, read: false, link: '/dms/licenses' })))
    showToast(`🔔 แจ้งผู้บริหาร ${to.length} คนแล้ว`, 'success')
  } catch { showToast('ส่งการแจ้งเตือนไม่สำเร็จ', 'error') }
}

const renew = (l, reload) => openRecord({
  icon: '🔄', editText: `ต่ออายุ ${escHtml(l.name)}`, col: 'licenses', step: true,
  detail: r => `<p style="font-size:0.85rem;color:var(--text-muted);margin:0 0 12px">ใบเดิมหมดอายุ ${formatDate(r.expiry)}</p>`,
  fields: [{ key: 'expiry', label: 'วันหมดอายุใหม่', type: 'date', required: true }, { key: 'issue', label: 'วันออกใบใหม่', type: 'date' }, { key: 'no', label: 'เลขที่ใบใหม่', wide: true }],
  formValue: r => ({ expiry: '', issue: todayBangkok(), no: r.no }),
  check: (row, r) => row.expiry <= String(r.expiry || '') ? 'วันหมดอายุใหม่ต้องหลังวันเดิม' : '',
  toSave: (row, r) => ({ ...row, status: 'ok', past: [...(r.past || []), { no: r.no || '', issue: r.issue || '', expiry: r.expiry || '' }] }),
}, l, { reload })

export default function DealerLicensePage(container) {
  return recordBook(container, {
    title: 'ใบอนุญาตของร้าน', sub: 'วันหมดอายุขึ้นปฏิทินงานให้เอง', icon: '🎫', addText: 'เพิ่มใบอนุญาต', col: 'licenses', sort: ['expiry', 'asc'], empty: 'ยังไม่มีใบอนุญาต',
    fields: [
      { key: 'name', label: 'ชื่อใบอนุญาต', required: true, wide: true }, { key: 'issuer', label: 'หน่วยงานที่ออก', suggest: [] }, { key: 'no', label: 'เลขที่' },
      { key: 'issue', label: 'วันออก', type: 'date' }, { key: 'expiry', label: 'วันหมดอายุ', type: 'date', required: true },
      { key: 'renewDays', label: 'เริ่มเตือนก่อนหมด (วัน)', type: 'number' }, { key: 'dept', label: 'ฝ่ายที่ดูแล', suggest: [] },
    ],
    defaults: () => ({ renewDays: SOON }),
    formValue: r => ({ ...r, dept: r.dept === '-' ? '' : r.dept }),
    check: row => row.issue && row.expiry < row.issue ? 'วันหมดอายุต้องหลังวันออก' : '',
    toSave: (row, r) => ({ ...row, renewDays: row.renewDays ?? SOON, ...(r ? {} : { status: 'ok' }) }),
    prepare: rows => rows.forEach(l => { l.state = licenseState(l) }),
    groups: { key: 'state', labels: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])) },
    kpis: rows => { const n = k => rows.filter(l => l.state === k).length; return [['ทั้งหมด', rows.length + ' ใบ', 'primary'], ['ใกล้หมดอายุ', n('expiring') + ' ใบ', n('expiring') ? 'warning' : 'success'], ['หมดอายุแล้ว', n('expired') + ' ใบ', n('expired') ? 'danger' : 'success']] },
    card: l => ({ title: l.name || '-', badge: ST[l.state], lines: [[l.issuer, l.no && `เลขที่ ${l.no}`].filter(Boolean).map(escHtml).join(' · '), l.expiry && `หมดอายุ ${formatDate(l.expiry)}${l.state === 'stopped' ? '' : ` · ${dueText(l.expiry)}`}`, l.dept && l.dept !== '-' && escHtml(l.dept)] }),
    detail: l => l.past?.length ? `<p style="font-size:0.82rem;color:var(--text-muted);margin:0 0 12px">ต่ออายุมาแล้ว ${l.past.length} ครั้ง ใบก่อนหน้าหมด ${formatDate(l.past.at(-1).expiry)}</p>` : '',
    actions: (l, reload) => l.state === 'stopped' ? [setTo('licenses', l, 'กลับมาใช้', { status: 'ok' }, reload)] : [{ label: '🔄 ต่ออายุ', run: () => renew(l, reload) }, { label: '🔔 แจ้งผู้บริหาร', run: () => remind(l) }, setTo('licenses', l, 'เลิกใช้ใบนี้', { status: 'stopped' }, reload)],
  })
}
