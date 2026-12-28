/**
 * ตู้กุญแจ — กุญแจแต่ละดอกอยู่ในตู้หรืออยู่กับใคร พร้อมประวัติการเบิกคืน
 * Route: /dms/keys
 */
import { formatDate, timeAgo } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState, on } from '../../core/store.js'
import { watchDocs, listLive, updateDocData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { carOf } from '../../utils/carLabel.js'
import { openRecord } from '../../utils/recordForm.js'
import { KEY_STATUS, keyBoard, keyMove, carsWithoutKey } from '../../utils/keyBoard.js'

const WHY = ['พาลูกค้าดูรถ', 'ลูกค้าทดลองขับ', 'ย้ายที่จอด', 'ล้างรถ', 'ตรวจรถหรือซ่อม', 'ส่งมอบลูกค้า']

export default async function KeyManagementPage(container) {
  const myGen = container.__routerGen
  let keys = null, staff = [], cars = [], view = 'all', q = '', off = () => {}
  const me = () => getState('user')?.displayName || ''
  const extras = () => Promise.all([listLive('staff', companyScopeFilters(), 'firstName', 'asc', 500).catch(() => []), listLive('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 5000).catch(() => [])])
    .then(([s, v]) => { staff = s.map(x => `${x.firstName || ''} ${x.lastName || ''}`.trim() || x.name).filter(Boolean); cars = v; if (keys && container.__routerGen === myGen) render() })
  off = watchDocs('keys', [], 'slot', 'asc', 3000, r => { if (container.__routerGen !== myGen) return off(); keys = r.filter(k => !k.deleted); render() })
  const offFilter = on('activeCompanyFilter', extras)
  const move = async (k, to, holder, purpose, msg) => { try { await updateDocData('keys', k.id, keyMove(k, to, { holder, purpose, by: me() })); showToast(msg, 'success') } catch { showToast('บันทึกไม่สำเร็จ', 'error') } }

  const FORM = {
    icon: '🔑', addText: 'เพิ่มกุญแจ', editText: 'แก้ไขกุญแจ', col: 'keys', nameOf: k => `${k.slot} ${k.vehicle}`,
    fields: [{ key: 'vehicle', label: 'รถ', required: true, wide: true }, { key: 'slot', label: 'ช่องในตู้', required: true }, { key: 'vin', label: 'เลขตัวถัง' }],
    check: (r, old) => { const dup = keys.find(k => k.id !== old?.id && String(k.slot).trim().toLowerCase() === r.slot.toLowerCase()); return dup ? `ช่อง ${r.slot} มีกุญแจของ ${dup.vehicle} อยู่แล้ว` : '' },
    toSave: (r, old) => old ? r : { ...r, status: 'in_cabinet', holder: null, purpose: null, since: new Date().toISOString() },
    more: {
      html: (v, r) => { const free = r ? [] : carsWithoutKey(cars, keys); return free.length ? `<div class="input-group" style="margin:12px 0 0"><label class="input-label" for="ky-car">หรือเลือกรถในสต็อกที่ยังไม่มีกุญแจ (${free.length})</label><select class="input" id="ky-car"><option value="">เลือกรถ</option>${free.slice(0, 300).map(c => `<option value="${escHtml(c.id)}">${escHtml([carOf(c), c.color, c.vin && '…' + String(c.vin).slice(-6)].filter(Boolean).join(' · '))}</option>`).join('')}</select></div>` : '' },
      bind: el => el.querySelector('#ky-car')?.addEventListener('change', e => { const c = cars.find(x => x.id === e.target.value); if (!c) return; el.querySelector('#rb-vehicle').value = [carOf(c), c.color].filter(Boolean).join(' '); el.querySelector('#rb-vin').value = c.vin || '' }),
    },
  }
  function take(k) {
    openModal({
      title: `🔑 เบิกกุญแจ ${escHtml(k.slot)}`, size: 'sm', confirmText: 'เบิก',
      body: `<div style="display:grid;gap:12px"><b style="font-size:0.9rem">${escHtml(k.vehicle)}</b>
        <div class="input-group" style="margin:0"><label class="input-label" for="ky-who">ใครเบิก *</label><input class="input" id="ky-who" list="ky-who-l" value="${escHtml(me())}" autocomplete="off"><datalist id="ky-who-l">${staff.map(n => `<option value="${escHtml(n)}"></option>`).join('')}</datalist></div>
        <div class="input-group" style="margin:0"><label class="input-label" for="ky-why">เอาไปทำอะไร</label><input class="input" id="ky-why" list="ky-why-l" value="${WHY[0]}" autocomplete="off"><datalist id="ky-why-l">${WHY.map(n => `<option value="${n}"></option>`).join('')}</datalist></div></div>`,
      onConfirm() { const who = document.getElementById('ky-who').value.trim(); if (!who) { showToast('❗ ใส่ชื่อคนเบิก', 'error'); return false } move(k, 'checked_out', who, document.getElementById('ky-why').value.trim(), `${who} เบิกกุญแจ ${k.slot} แล้ว`) },
    })
  }
  const history = k => openModal({ title: `🕘 ประวัติกุญแจ ${escHtml(k.slot)}`, size: 'sm', body: `<b style="font-size:0.9rem">${escHtml(k.vehicle)}</b>${[...(k.log || [])].reverse().map(l => `<div style="padding:8px 0;border-top:1px solid var(--border);font-size:0.84rem">${KEY_STATUS[l.to]?.[1] || ''} ${KEY_STATUS[l.to]?.[3] || ''}${l.holder ? ` <b>${escHtml(l.holder)}</b>` : ''}${l.purpose ? ` · ${escHtml(l.purpose)}` : ''}<div style="font-size:0.75rem;color:var(--text-muted)">${formatDate(l.at)} ${new Date(l.at).toLocaleTimeString('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' })} น.${l.by ? ` · บันทึกโดย ${escHtml(l.by)}` : ''}</div></div>`).join('') || '<div style="font-size:0.84rem;color:var(--text-muted);padding:10px 0">ยังไม่มีประวัติ (เริ่มเก็บตั้งแต่การเบิกครั้งต่อไป)</div>'}` })

  function render() {
    const b = keyBoard(keys, cars), n = s => keys.filter(k => k.status === s).length, ql = q.trim().toLowerCase()
    const list = b.list.filter(k => (view === 'all' || (view === 'long' ? k.long : view === 'sold' ? k.sold : k.status === view)) && (!ql || `${k.vehicle} ${k.slot} ${k.vin} ${k.holder || ''}`.toLowerCase().includes(ql)))
    const tabs = [['all', 'ทั้งหมด', keys.length], ['checked_out', 'เบิกอยู่', n('checked_out')], ['long', 'เบิกเกิน 24 ชม.', b.long], ['missing', 'หาไม่เจอ', n('missing')], ...(b.sold ? [['sold', 'รถขายไปแล้ว', b.sold]] : [])]
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">🔑 ตู้กุญแจ</div><div class="page-subtitle">กุญแจรถแต่ละคันอยู่ที่ไหน อยู่กับใคร</div></div><div class="page-actions"><button class="btn btn-primary" id="ky-add">+ เพิ่มกุญแจ</button></div></div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">${kpi('🔐 อยู่ในตู้', `${n('in_cabinet')}/${keys.length}`, 'success')}${kpi('🔑 เบิกอยู่', n('checked_out') + ' ดอก', n('checked_out') ? 'warning' : 'success')}${kpi('⏰ เบิกเกิน 24 ชม.', b.long + ' ดอก', b.long ? 'danger' : 'success')}${kpi('🚨 หาไม่เจอ', n('missing') + ' ดอก', n('missing') ? 'danger' : 'success')}</div>
        ${keys.length ? `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px"><div class="chip-scroll" style="display:flex;gap:6px;overflow-x:auto">${tabs.map(([k, l, c]) => `<button class="btn btn-sm ${view === k ? 'btn-primary' : 'btn-secondary'} ky-v" data-v="${k}" style="flex:none">${l} ${c}</button>`).join('')}</div><input class="input" id="ky-q" placeholder="🔍 รถ ช่อง หรือคนเบิก" aria-label="ค้นหากุญแจ" value="${escHtml(q)}" style="flex:1 1 200px;width:auto"></div>` : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(280px,100%),1fr));gap:11px">${list.map(k => { const s = KEY_STATUS[k.status] || KEY_STATUS.in_cabinet, id = escHtml(k.id); return `<div class="card" style="padding:13px 15px;display:flex;flex-direction:column;gap:5px;--tone:var(--${k.long ? 'danger' : s[2]})">
          <div style="display:flex;justify-content:space-between;gap:10px"><b style="min-width:0;overflow-wrap:anywhere">${escHtml(k.vehicle)}</b><span class="badge badge-${s[2]}" style="flex:none">${s[1]} ${s[0]}</span></div>
          <div style="font-size:0.78rem;color:var(--text-muted)">ช่อง ${escHtml(k.slot)}${k.vin ? ` · …${escHtml(String(k.vin).slice(-8))}` : ''}${k.sold ? ' · <b style="color:var(--warning)">รถขายไปแล้ว</b>' : ''}</div>
          ${k.status !== 'in_cabinet' && k.holder ? `<div style="font-size:0.84rem">👤 ${k.status === 'missing' ? 'อยู่กับคนล่าสุด ' : ''}<b>${escHtml(k.holder)}</b>${k.since ? ` · ${timeAgo(k.since)}` : ''}${k.purpose ? `<div style="font-size:0.78rem;color:var(--text-muted)">${escHtml(k.purpose)}</div>` : ''}</div>` : ''}
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:auto;padding-top:5px">${k.status === 'in_cabinet' ? `<button class="btn btn-sm btn-primary ky-do" data-id="${id}" data-do="take">เบิก</button>` : `<button class="btn btn-sm btn-primary ky-do" data-id="${id}" data-do="back">${k.status === 'missing' ? 'เจอแล้ว คืนตู้' : 'คืนตู้'}</button>`}${k.status === 'checked_out' ? `<button class="btn btn-sm btn-secondary ky-do" data-id="${id}" data-do="lost">หาไม่เจอ</button>` : ''}<button class="btn btn-sm btn-ghost ky-do" data-id="${id}" data-do="log" aria-label="ประวัติ">🕘</button><button class="btn btn-sm btn-ghost ky-do" data-id="${id}" data-do="edit" aria-label="แก้ไข">✏️</button></div></div>` }).join('') || `<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">🔑</div><div class="empty-title">${keys.length ? 'ไม่มีกุญแจในกลุ่มนี้' : 'ยังไม่มีกุญแจในตู้'}</div></div>`}</div>
      </div>`
    container.querySelector('#ky-add').addEventListener('click', () => openRecord(FORM))
    container.querySelectorAll('.ky-v').forEach(x => x.addEventListener('click', () => { view = x.dataset.v; render() }))
    container.querySelector('#ky-q')?.addEventListener('input', e => { q = e.target.value; const at = e.target.selectionStart; render(); const i = container.querySelector('#ky-q'); i?.focus(); i?.setSelectionRange(at, at) })
    container.querySelectorAll('.ky-do').forEach(x => x.addEventListener('click', async () => {
      const k = keys.find(v => v.id === x.dataset.id), a = x.dataset.do
      if (a === 'take') take(k); else if (a === 'log') history(k); else if (a === 'edit') openRecord(FORM, k)
      else if (a === 'back') move(k, 'in_cabinet', null, null, 'คืนกุญแจเข้าตู้แล้ว')
      else if (await confirmDialog({ title: 'แจ้งกุญแจหาไม่เจอ', message: `กุญแจ ${escHtml(k.vehicle)} อยู่กับ ${escHtml(k.holder || 'ไม่ทราบ')} ล่าสุด`, confirmText: 'หาไม่เจอ' })) move(k, 'missing', k.holder, k.purpose, 'บันทึกว่าหาไม่เจอแล้ว')
    }))
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  extras()
  return function cleanupKeyManagement() { off(); offFilter() }
}
