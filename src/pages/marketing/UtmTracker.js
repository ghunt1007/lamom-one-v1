/**
 * UTM Tracker — วัดที่มา Lead แม่นยำ ด้วย UTM Parameters
 * Route: /marketing/utm-tracker
 */
import { editBtn, bindEdit } from '../../utils/recordForm.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, seedDemoData, listLive } from '../../core/db.js'
import { todayBangkok } from '../../utils/format.js'
import { escHtml as esc } from '../../utils/escape.js'
import { withUtm, utmLeadCounts, utmKey, leadFormUrl } from '../../utils/publicLinks.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { openQrModal } from '../../utils/qrModal.js'

// แก้รหัสในลิงก์ที่แจกไปแล้ว = คนที่สแกนลิงก์เก่าจะไม่ถูกนับที่นี่ จึงแก้ได้แค่ชื่อ (รหัสผิดให้ลบแล้วสร้างใหม่)
const UTM_FORM = { col: 'utm_links', nameOf: u => u.name, fields: [{ key: 'name', label: 'ชื่อลิงก์', required: true, wide: true }], keep: u => u.leads > 0 ? `มีลูกค้าเข้ามาทางลิงก์นี้แล้ว ${u.leads} ราย จึงลบไม่ได้` : '' }

export default async function UtmTrackerPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let UTM_LINKS = []
  let liveCounts = false
  let filterSrc = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try { UTM_LINKS = await listLive('utm_links', [], 'created', 'desc', 500) } catch (e) { UTM_LINKS = [] }
    // (v1.0.1176) นับลีดจริงที่เข้าฟอร์มของเราผ่านลิงก์ UTM (ลีดอัตโนมัติที่มี utmCampaign) — อ่านไม่ได้ = ใช้ตัวเลขที่บันทึกไว้
    let counts = null
    try { counts = utmLeadCounts(await listLive('customers', [...companyScopeFilters(), ['autoLead', '==', true]], 'createdAt', 'desc', 2000)) } catch (e) { counts = null }
    liveCounts = !!counts
    UTM_LINKS = UTM_LINKS.map(u => ({ ...u, clicks: Number(u.clicks) || 0, leads: counts ? (counts[utmKey(u.source, u.campaign)] || 0) : (Number(u.leads) || 0), link: withUtm(u.url, u) }))
    loading = false
    if (container.__routerGen === myGen) render()
  }

  function linkRow(u) {
    const utmUrl = u.link
    return `<div class="card" style="padding:14px">
      <div style="display:flex;align-items:flex-start;gap:12px">
        <div style="font-size:1.5rem">🔗</div>
        <div style="flex:1">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span style="font-weight:700;font-size:0.88rem">${esc(u.name)}</span>
            <span style="font-size:0.62rem;background:var(--surface-2);padding:1px 8px;border-radius:8px">${esc(u.source)}</span>
            <span style="font-size:0.62rem;background:var(--surface-2);padding:1px 8px;border-radius:8px">${esc(u.medium)}</span>
          </div>
          <div style="font-size:0.64rem;color:var(--text-muted);margin-bottom:8px;word-break:break-all">${esc(utmUrl)}</div>
          <div style="display:flex;gap:14px;font-size:0.74rem">
            <span>🎯 ${u.leads} ลีด</span>
            <span style="color:var(--text-muted)">${esc(u.campaign)}</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:4px;flex-shrink:0">
          <button class="btn btn-xs btn-secondary copy-btn" data-id="${u.id}" style="font-size:0.68rem">📋 คัดลอก</button>
          <button class="btn btn-xs btn-secondary qr-btn" data-id="${u.id}" style="font-size:0.68rem">🔳 QR</button>${editBtn(u.id)}
        </div>
      </div>
    </div>`
  }

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const sources = [...new Set(UTM_LINKS.map(u=>u.source))]
    let rows = filterSrc === 'all' ? UTM_LINKS : UTM_LINKS.filter(u=>u.source===filterSrc)

    const totLeads  = UTM_LINKS.reduce((s,u)=>s+u.leads,0)
    const best      = [...UTM_LINKS].sort((a,b)=>b.leads-a.leads)[0] || null

    const srcBtns = ['all',...sources].map(s=>{
      const label = s==='all' ? 'ทั้งหมด' : s
      return '<button class="btn btn-xs ' + (filterSrc===s?'btn-primary':'btn-secondary') + ' src-btn" data-s="' + s + '">' + label + '</button>'
    }).join('')

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🔗 ลิงก์วัดผล</div>
            <div class="page-subtitle">ดูว่าลิงก์หรือ QR ไหนได้ลูกค้า</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="new-utm-btn">+ สร้างลิงก์</button>
          </div>
        </div>
        </section>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:12px;margin-bottom:12px">
          ${sc('🔗 ลิงก์', UTM_LINKS.length+' ลิงก์', 'var(--primary)')}
          ${sc('🎯 ลีดรวม', totLeads+' ราย', 'var(--success)')}
          ${sc('🏆 ได้ลีดมากสุด', best && best.leads ? esc(best.name)+' ('+best.leads+')' : '—', 'var(--success)')}
        </div>
        <div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:14px;line-height:1.6">${liveCounts ? '🎯 นับลีดจริงจากคนที่กรอกฟอร์มของเราผ่านลิงก์นั้น (ลิงก์ต้องชี้ไปฟอร์มของเรา ลิงก์ไปเว็บอื่นนับไม่ได้) · ระบบนับจำนวนคลิกไม่ได้' : 'อ่านข้อมูลลูกค้าไม่ได้ จึงแสดงตัวเลขที่บันทึกไว้'}</div>

        <div style="display:flex;gap:6px;margin-bottom:14px;flex-wrap:wrap">${srcBtns}</div>

        <div style="display:flex;flex-direction:column;gap:8px">
          ${rows.map(u=>linkRow(u)).join('')}
          ${rows.length===0?'<div style="text-align:center;padding:30px;color:var(--text-muted)">ไม่พบลิงก์</div>':''}
        </div>
      </div>`

    container.querySelectorAll('.src-btn').forEach(b=>b.addEventListener('click',()=>{filterSrc=b.dataset.s;render()}))
    bindEdit(container, UTM_FORM, UTM_LINKS, loadData)
    container.querySelectorAll('.copy-btn').forEach(b=>b.addEventListener('click',()=>{
      const u=UTM_LINKS.find(x=>x.id===b.dataset.id)
      if(u){
        navigator.clipboard?.writeText(u.link).catch(()=>{})
        showToast('📋 คัดลอกแล้ว '+u.name,'success')
      }
    }))
    container.querySelectorAll('.qr-btn').forEach(b=>b.addEventListener('click',()=>{
      const u=UTM_LINKS.find(x=>x.id===b.dataset.id)
      if(u) openQrModal({ title:'QR — '+u.name, url:u.link, filename:'QR-'+(u.campaign||u.name||'utm'), note:'พิมพ์ติดบูธ/ใบปลิว ใครสแกนแล้วกรอกฟอร์ม ลีดจะนับให้ลิงก์นี้', poster:{ heading:'สแกนฝากชื่อ-เบอร์', lines:['รับข้อมูลรถและข้อเสนอจากเจ้าหน้าที่'] } })
    }))
    document.getElementById('new-utm-btn')?.addEventListener('click',()=>openNewModal())
  }

  function openNewModal() {
    openModal({
      title:'🔗 สร้างลิงก์วัดผล', size:'sm',
      body:`<div style="font-size:0.8rem;display:flex;flex-direction:column;gap:8px">
        <div><label style="font-size:0.72rem;color:var(--text-muted)">ชื่อลิงก์ *</label><input class="input" id="utm-name" style="width:100%;margin-top:3px" placeholder="เช่น โพสต์โปรสิ้นปีในเฟซ"></div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">พาไปหน้าไหน *</label><input class="input" id="utm-url" style="width:100%;margin-top:3px" placeholder="https://..." value="${esc(leadFormUrl())}"><div style="font-size:0.66rem;color:var(--text-muted);margin-top:3px">ค่าเริ่มต้น = ฟอร์มฝากชื่อ-เบอร์ของเรา (นับลีดให้อัตโนมัติ)</div></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div><label style="font-size:0.72rem;color:var(--text-muted)">ลงที่ไหน</label>
            <select class="input" id="utm-src" style="width:100%;margin-top:3px">
              <option>facebook</option><option>google</option><option>line</option><option>tiktok</option><option>email</option><option>organic</option>
            </select></div>
          <div><label style="font-size:0.72rem;color:var(--text-muted)">แบบไหน</label>
            <select class="input" id="utm-med" style="width:100%;margin-top:3px">
              <option>paid</option><option>cpc</option><option>social</option><option>video</option><option>email</option><option>organic</option>
            </select></div>
        </div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">รหัสแคมเปญ (ภาษาอังกฤษ) *</label><input class="input" id="utm-camp" style="width:100%;margin-top:3px" placeholder="year_end_sale"></div>
      </div>`,
      confirmText:'🔗 สร้างลิงก์',
      async onConfirm() {
        const name=document.getElementById('utm-name')?.value?.trim()
        const url=document.getElementById('utm-url')?.value?.trim()
        const camp=document.getElementById('utm-camp')?.value?.trim()
        if(!name||!url||!camp){showToast('กรอกข้อมูลให้ครบ','warning');return false}
        const src=document.getElementById('utm-src')?.value||'facebook'
        const med=document.getElementById('utm-med')?.value||'paid'
        try {
          await createDoc('utm_links', { name, url, source:src, medium:med, campaign:camp, leads:0, created:todayBangkok() })
          showToast('🔗 สร้างลิงก์แล้ว '+name,'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  function sc(l,v,c) {
    return `<div class="card" style="padding:14px 16px">
      <div style="font-size:0.72rem;color:var(--text-muted)">${l}</div>
      <div style="font-size:1.1rem;font-weight:900;color:${c};margin-top:2px">${v}</div>
    </div>`
  }

  await loadData()
}
