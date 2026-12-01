// (v1.0.1701) 🛰️ ศูนย์บัญชาการ — ใบจองทุกใบที่ยังเดินอยู่ในหน้าจอเดียว: ค้างที่ฝ่ายไหน เลยกำหนดไหม
// ตรรกะทั้งหมดอยู่ใน utils/commandCenter.js · หน้านี้แค่โหลดข้อมูล กรอง และแสดง
import { listAllDocs, updateDocData } from '../../core/db.js'
import { navigate } from '../../core/router.js'
import { showToast, getState } from '../../core/store.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { openModal } from '../../utils/modal.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { getVisibilityScope, scopeIncludesRecord } from '../../core/hierarchy.js'
import { escHtml } from '../../utils/escape.js'
import { copyText } from '../../utils/copyText.js'
import { todayBangkok, formatCurrency } from '../../utils/format.js'
import { DEPTS, commandRows, deptCounts, deptBriefText, handoffTarget, handoffMessage, lastHandoffFor } from '../../utils/commandCenter.js'

export default async function CommandCenterPage(container) {
  let rows = []
  let dept = ''
  let lateOnly = false
  let q = ''
  let seller = ''
  try { dept = localStorage.getItem('cc-dept') || '' } catch {}
  const today = todayBangkok()

  async function load() {
    try {
      const vis = await getVisibilityScope()
      const isMine = b => vis.unrestricted || vis.companyOnly || scopeIncludesRecord(vis, b.salesName, b)
      const all = await listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 500)
      rows = commandRows(all, { today, isMine })
    } catch (e) {
      rows = []
      showToast('โหลดใบจองไม่สำเร็จ: ' + (e?.message || e), 'error')
    }
  }

  const when = iso => { const t = Date.parse(iso || ''); return isNaN(t) ? '' : new Date(t).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) }
  const dot = s => {
    const c = s.done ? 'var(--success)' : s.late ? 'var(--danger)' : 'var(--text-muted)'
    const sym = s.done ? '✓' : s.late ? '!' : '•'
    return `<span title="${escHtml(DEPTS[s.dept]?.label + ': ' + s.label + (s.note ? ' — ' + s.note : ''))}" style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;font-size:0.7rem;font-weight:800;color:${s.done ? '#fff' : c};background:${s.done ? c : 'transparent'};border:2px solid ${c}">${sym}</span>`
  }

  function visibleRows() {
    const nq = q.trim().toLowerCase()
    return rows.filter(r => (!dept || r.dept === dept) && (!lateOnly || r.current.late) && (!seller || String(r.b.salesName || '').trim() === seller) &&
      (!nq || [r.b.bookingNo, r.b.custName, r.b.model, r.b.salesName, r.b.dealerPortalNo].some(v => String(v || '').toLowerCase().includes(nq))))
  }

  function render() {
    const counts = deptCounts(rows)
    const lateAll = rows.filter(r => r.current.late).length
    const list = visibleRows()
    const chip = (key, label, n, late) => `<button class="btn btn-sm ${dept === key ? 'btn-primary' : 'btn-secondary'} cc-dept" data-d="${key}" style="display:flex;flex-direction:column;align-items:flex-start;min-width:120px;padding:8px 12px;text-align:left">
        <span style="font-size:0.78rem">${label}</span>
        <span style="font-size:1.2rem;font-weight:800">${n}${late ? ` <span style="font-size:0.72rem;color:${dept === key ? '#fff' : 'var(--danger)'}">⚠️ ${late}</span>` : ''}</span></button>`
    container.innerHTML = `
      <div class="page-content animate-slide">
        <div class="page-header">
          <div>
            <div class="page-title">🛰️ ศูนย์บัญชาการ</div>
            <div class="page-subtitle">ใบจองทุกใบที่ยังเดินอยู่ ค้างที่ฝ่ายไหน และเลยกำหนดหรือยัง · ${rows.length} ใบ${lateAll ? ` · <b style="color:var(--danger)">⚠️ เลยกำหนด ${lateAll}</b>` : ''}</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-ghost btn-sm" id="cc-refresh">🔄 รีเฟรช</button>
            <button class="btn btn-secondary btn-sm" id="cc-copy">📋 คัดลอกสรุปส่ง LINE ${dept ? 'ฝ่ายนี้' : 'ทุกฝ่าย'}</button>
          </div>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
          ${chip('', '🛰️ ทุกฝ่าย', rows.length, lateAll)}
          ${Object.entries(DEPTS).map(([k, d]) => chip(k, d.icon + ' ' + d.label, counts[k].n, counts[k].late)).join('')}
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
          <input id="cc-q" class="form-control" placeholder="ค้นหาเลขใบจอง / ชื่อลูกค้า / รุ่น / เซลส์" value="${escHtml(q)}" style="flex:1;min-width:200px">
          ${((names) => names.length > 1 ? `<select id="cc-seller" class="form-control" style="max-width:200px"><option value="">👥 ทุกเซลส์</option>${names.map(n => `<option value="${escHtml(n)}"${n === seller ? ' selected' : ''}>${escHtml(n)} (${rows.filter(r => String(r.b.salesName || '').trim() === n).length})</option>`).join('')}</select>` : '')([...new Set(rows.map(r => String(r.b.salesName || '').trim()).filter(Boolean))].sort())}
          <label style="font-size:0.82rem;display:flex;gap:6px;align-items:center"><input type="checkbox" id="cc-late" ${lateOnly ? 'checked' : ''}> เฉพาะที่เลยกำหนด</label>
        </div>

        <div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:6px">ลำดับงาน: ข้อมูลครบ → คีย์ระบบแบรนด์ → ไฟแนนซ์/ซื้อสด → ผูกรถ → เตรียมส่งมอบ → ส่งมอบ → ทะเบียน · ✓ เสร็จ · ! เลยกำหนด · • ยังไม่ถึง (ชี้ที่วงกลมเพื่อดูรายละเอียด)</div>

        <div class="card" style="padding:0;overflow:auto">
          ${list.length ? `<table class="table" style="width:100%;min-width:760px;font-size:0.82rem">
            <thead><tr><th>ใบจอง</th><th>ลูกค้า / รถ</th><th>ขั้นงาน</th><th>ค้างที่</th><th style="text-align:right">ค้างขั้นนี้ / จองมา</th></tr></thead>
            <tbody>${list.map(r => `
              <tr class="cc-row" data-id="${escHtml(r.b.id)}" style="cursor:pointer${r.current.late ? ';background:color-mix(in srgb, var(--danger) 6%, transparent)' : ''}">
                <td><b>${escHtml(r.b.bookingNo || '-')}</b><div style="font-size:0.72rem;color:var(--text-muted)">${escHtml(r.b.status || '')}</div></td>
                <td>${escHtml(r.b.custName || '-')}<div style="font-size:0.72rem;color:var(--text-muted)">${escHtml(r.b.model || '')}${r.b.salesName ? ' · ' + escHtml(r.b.salesName) : ''} · ${formatCurrency(r.b.price || 0)}</div></td>
                <td style="white-space:nowrap">${r.stages.map(dot).join('<span style="display:inline-block;width:6px;height:2px;background:var(--border);vertical-align:middle"></span>')}</td>
                <td><span style="font-weight:700;color:${r.current.late ? 'var(--danger)' : 'var(--text-primary)'}">${DEPTS[r.dept].icon} ${escHtml(DEPTS[r.dept].label)}</span>
                  <div style="font-size:0.74rem">${escHtml(r.current.label)}${r.current.note ? ' — ' + escHtml(r.current.note) : ''}</div>
                  ${((h) => h ? `<div style="font-size:0.7rem;color:var(--text-muted)">📣 แจ้งแล้ว ${escHtml(when(h.at))}${h.by ? ' โดย ' + escHtml(h.by) : ''}</div>` : '')(lastHandoffFor(r))}
                  <button class="btn btn-ghost btn-sm cc-handoff" data-id="${escHtml(r.b.id)}" style="margin-top:4px;padding:2px 8px;font-size:0.74rem">📣 แจ้งฝ่าย</button></td>
                <td style="text-align:right;white-space:nowrap"><b style="color:${(r.stuck || 0) >= 7 ? 'var(--danger)' : (r.stuck || 0) >= 3 ? 'var(--warning)' : 'var(--text-primary)'}">${r.stuck != null ? r.stuck + ' วัน' : '-'}</b><div style="font-size:0.7rem;color:var(--text-muted)">จอง ${r.age != null ? r.age + ' วัน' : '-'}</div></td>
              </tr>`).join('')}</tbody></table>`
          : `<div style="padding:24px;text-align:center;color:var(--success)">✅ ไม่มีงานค้าง${dept ? 'ที่ฝ่าย' + escHtml(DEPTS[dept].label) : ''}${lateOnly ? ' ที่เลยกำหนด' : ''}</div>`}
        </div>
      </div>`

    container.querySelectorAll('.cc-dept').forEach(b => b.addEventListener('click', () => {
      dept = b.dataset.d; try { localStorage.setItem('cc-dept', dept) } catch {}; render()
    }))
    container.querySelector('#cc-late').addEventListener('change', e => { lateOnly = e.target.checked; render() })
    container.querySelector('#cc-seller')?.addEventListener('change', e => { seller = e.target.value; render() })
    const qi = container.querySelector('#cc-q')
    let t
    qi.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { q = qi.value; render(); const n = container.querySelector('#cc-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length) }, 250) })
    container.querySelectorAll('.cc-row').forEach(tr => tr.addEventListener('click', () => navigate('/crm/bookings?id=' + encodeURIComponent(tr.dataset.id))))
    container.querySelectorAll('.cc-handoff').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); openHandoff(rows.find(r => r.b.id === btn.dataset.id)) }))
    container.querySelector('#cc-refresh').addEventListener('click', async () => { await load(); render() })
    container.querySelector('#cc-copy').addEventListener('click', () => copyText(deptBriefText(visibleRows(), dept, { today }), '📋 คัดลอกแล้ว — วางในกลุ่ม LINE ทีมได้เลย'))
  }

  // 📣 แจ้งฝ่ายที่ค้าง: แจ้งเตือนในแอปถึงคนในฝ่าย + เซลส์เจ้าของใบ แล้วจดไว้ในใบจองว่าแจ้งแล้ว (ไม่แจ้งซ้ำโดยไม่รู้ตัว)
  function openHandoff(r) {
    if (!r) return
    const d = DEPTS[r.dept]
    const prev = lastHandoffFor(r)
    const { el } = openModal({
      title: `📣 แจ้งฝ่าย${escHtml(d.label)}`,
      size: 'sm',
      body: `<div style="font-size:0.84rem;line-height:1.6">
        <div><b>${escHtml(r.b.bookingNo || '-')}</b> · ${escHtml(r.b.custName || '-')} · ${escHtml(r.b.model || '')}</div>
        <div style="color:var(--text-muted)">ค้างที่: ${escHtml(r.current.label)}${r.current.note ? ' — ' + escHtml(r.current.note) : ''}</div>
        ${prev ? `<div style="color:var(--warning);margin-top:6px">⚠️ เคยแจ้งฝ่ายนี้แล้ว ${escHtml(when(prev.at))}${prev.by ? ' โดย ' + escHtml(prev.by) : ''}</div>` : ''}
        <label class="input-label" style="margin-top:8px">ข้อความเพิ่มเติม (ไม่บังคับ)</label>
        <textarea id="cc-ho-note" class="input" rows="2" placeholder="เช่น ลูกค้าส่งเอกสารครบแล้ว ช่วยยื่นไฟแนนซ์ให้ด้วย"></textarea>
        <div style="font-size:0.74rem;color:var(--text-muted);margin-top:6px">ส่งแจ้งเตือนในแอปถึงฝ่าย${escHtml(d.label)} และเซลส์เจ้าของใบจอง</div></div>`,
      confirmText: '📣 ส่งแจ้งฝ่าย',
      onConfirm: async () => {
        const note = (el.querySelector('#cc-ho-note')?.value || '').trim().slice(0, 300)
        const msg = handoffMessage(r, note)
        const me = getState('user')
        const by = me?.displayName || me?.email?.split('@')[0] || ''
        try {
          await notifyTeam({ type: 'handoff', ...msg, ...handoffTarget(r.dept, r.b) })
          const lastHandoff = { dept: r.dept, at: new Date().toISOString(), by, note }
          await updateDocData('bookings', r.b.id, { lastHandoff })
          r.b.lastHandoff = lastHandoff
          showToast(`📣 แจ้งฝ่าย${d.label}แล้ว`, 'success')
          render()
          return true
        } catch (e) { showToast('ส่งแจ้งไม่สำเร็จ: ' + (e?.message || e), 'error'); return false }
      },
    })
  }

  container.innerHTML = '<div class="page-content"><div class="skeleton" style="height:160px;border-radius:12px"></div></div>'
  await load()
  render()
}
