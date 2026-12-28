/**
 * AI Deal Coach — แนะนำ Sales Real-time per deal
 * Route: /crm/deal-coach
 */
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { getSalesStaff } from '../../data/masterData.js'
import { navigate } from '../../core/router.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { needNum } from '../../utils/numInput.js'

const DEAL_STAGES = ['เจรจา', 'เสนอราคา', 'รอตัดสินใจ', 'รอไฟแนนซ์', 'ปิดการขาย']

const TIPS = [
  'ลูกค้าบอก "ราคาสูง" → เทียบค่าใช้จ่ายรวม 5 ปี (ค่าไฟ/น้ำมัน + ค่าบำรุงรักษา) ให้ดู',
  'ถามคำถามปลายเปิด: "หากทุกอย่างโอเค คุณจะตัดสินใจได้เมื่อไหร่?" — จะได้รู้กรอบเวลาของลูกค้า',
  'ดีลที่ค้างนานเกิน 14 วัน ควรขอให้ผู้จัดการช่วยดู',
  'ลูกค้าองค์กร/ฟลีต อยากเห็นความคุ้มค่า — เตรียมตัวเลขค่าน้ำมันเทียบค่าไฟ EV',
  'โทรติดตามภายใน 24 ชม. หลังลองขับ ตอนที่ลูกค้ายังจำความรู้สึกตอนขับได้ชัด',
]

export default async function DealCoachPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let DEALS = []
  let filterSales = 'all'
  let selDealId = null
  let loading = true

  async function loadData() {
    loading = true
    try { DEALS = await listDocs('deals', [], 'winPct', 'desc', 100) } catch (e) { DEALS = [] }
    loading = false
    if (container.__routerGen === myGen) render()
  }

  function winColor(pct) {
    return pct>=80?'var(--success)':pct>=50?'var(--warning)':'var(--danger)'
  }

  function dealCard(d) {
    const isSel = d.id===selDealId
    const wc = winColor(d.winPct)
    return '<div class="card deal-card" data-id="'+d.id+'" style="padding:14px;cursor:pointer;border:2px solid '+(isSel?'var(--primary)':'transparent')+';margin-bottom:8px">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px">' +
        '<div>' +
          '<div style="font-weight:700;font-size:0.84rem">'+escHtml(d.customer)+'</div>' +
          '<div style="font-size:0.7rem;color:var(--text-muted)">'+escHtml(d.model)+'</div>' +
        '</div>' +
        '<div style="text-align:right">' +
          '<div style="font-size:1rem;font-weight:900;color:'+wc+'">'+d.winPct+'%</div>' +
          '<div style="font-size:0.62rem;color:var(--text-muted)">โอกาสปิด</div>' +
        '</div>' +
      '</div>' +
      '<div style="display:flex;justify-content:space-between;font-size:0.72rem;margin-bottom:8px">' +
        '<span style="background:var(--surface-2);padding:2px 8px;border-radius:6px">'+escHtml(d.stage)+'</span>' +
        '<span style="color:var(--text-muted)">'+escHtml(d.salesperson)+' · '+d.days+' วัน</span>' +
      '</div>' +
      '<div style="height:6px;background:var(--surface-2);border-radius:3px;overflow:hidden">' +
        '<div style="height:100%;width:'+d.winPct+'%;background:'+wc+';border-radius:3px"></div>' +
      '</div>' +
    '</div>'
  }

  function renderDetail(d) {
    const advHtml = d.advice.map((a,i)=>'<div style="display:flex;gap:8px;margin-bottom:8px;font-size:0.76rem">' +
      '<span style="color:var(--primary);font-weight:700;flex-shrink:0">'+(i+1)+'.</span><span>'+escHtml(a)+'</span></div>').join('')
    const objHtml = d.objections.length ? d.objections.map(o=>'<span style="font-size:0.7rem;background:var(--danger-solid);color:#fff;padding:2px 8px;border-radius:8px;margin-right:4px">'+escHtml(o)+'</span>').join('') : '<span style="font-size:0.72rem;color:var(--text-muted)">ไม่มี</span>'
    const compHtml = d.competitors.length ? d.competitors.map(c=>'<span style="font-size:0.7rem;background:var(--surface-2);padding:2px 8px;border-radius:8px;margin-right:4px">'+escHtml(c)+'</span>').join('') : '<span style="font-size:0.72rem;color:var(--text-muted)">ไม่มี</span>'
    return '<div class="card" style="padding:16px">' +
      '<div class="dash-h" style="font-weight:700;font-size:0.88rem;margin-bottom:4px"><span class="fx-chip fx-chip-sm">🤖</span> AI Coaching — '+escHtml(d.customer)+'</div>' +
      '<div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:14px">฿'+d.price.toLocaleString()+' · โอกาสปิด: <span style="color:'+winColor(d.winPct)+';font-weight:700">'+d.winPct+'%</span></div>' +
      '<div style="font-size:0.76rem;font-weight:700;margin-bottom:8px;color:var(--primary)">💡 แนะนำขั้นตอนต่อไป</div>' +
      advHtml +
      '<div style="font-size:0.76rem;font-weight:700;margin:12px 0 6px;color:var(--danger)">⚠️ ข้อโต้แย้งของลูกค้า</div>' +
      '<div style="margin-bottom:10px">'+objHtml+'</div>' +
      '<div style="font-size:0.76rem;font-weight:700;margin-bottom:6px;color:var(--text-muted)">🏁 คู่แข่ง</div>' +
      '<div style="margin-bottom:14px">'+compHtml+'</div>' +
      '<button class="btn btn-primary btn-sm" id="log-action-btn" style="width:100%">✅ บันทึกการดำเนินการ</button>' +
    '</div>'
  }

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = filterSales==='all' ? DEALS : DEALS.filter(d=>d.salesperson===filterSales)
    const avgWin = Math.round(list.reduce((s,d)=>s+d.winPct,0)/Math.max(list.length,1))
    const hot = list.filter(d=>d.winPct>=80).length
    const salespeople = [...new Set(DEALS.map(d=>d.salesperson))]
    const filterBtns = ['all',...salespeople].map(s=>'<button class="btn btn-sm '+(filterSales===s?'btn-primary':'btn-secondary')+' sales-filter" data-s="'+s+'">'+( s==='all'?'ทั้งหมด':escHtml(s))+'</button>').join('')
    const tipOfDay = TIPS[Math.floor(Math.random()*TIPS.length)]
    const detailPanel = selDealId ? renderDetail(DEALS.find(d=>d.id===selDealId)) : '<div class="card" style="padding:40px;text-align:center;color:var(--text-muted)"><div style="font-size:2rem">🤖</div><div style="font-size:0.82rem;margin-top:8px">เลือก Deal เพื่อดูคำแนะนำ AI</div></div>'

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🤖 AI โค้ชปิดการขาย</div>
            <div class="page-subtitle">คำแนะนำการขายรายดีล · ${list.length} ดีลที่กำลังดำเนินการ</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="add-deal-btn">+ เพิ่มดีล</button>
            <button class="btn btn-primary" id="train-btn">🎯 ฝึกตอบข้อโต้แย้ง</button>
          </div>
        </div>
        </section>

        <div class="card" style="padding:12px 14px;margin-bottom:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;--tone:var(--primary)">
          <div style="flex:1;min-width:200px;font-size:0.8rem">🤖 <b>โค้ช AI กับลูกค้าจริงในระบบ</b> — LAMI ดูโอกาสปิด มูลค่า และวันที่ไม่ได้คุยของทุกดีล แล้วบอกว่าควรปิดใครก่อน พูดอะไรดี</div>
          <button class="btn btn-primary btn-sm" id="dc-ask-lami">🎯 ดีลไหนควรปิดก่อน</button>
          <button class="btn btn-secondary btn-sm" id="dc-myday">☀️ งานของฉันวันนี้</button>
        </div>

        ${!DEALS.length ? `<div style="padding:10px 14px;background:var(--surface-2);--tone:var(--warning);border-radius:var(--radius-sm);margin-bottom:14px;font-size:0.78rem">
          ⚠️ ยังไม่มีดีลที่บันทึกในหน้านี้ — กด "+ เพิ่มดีล" เพื่อบันทึกดีลที่กำลังเจรจา หรือกด "🎯 ดีลไหนควรปิดก่อน" ให้ AI ดูจากลูกค้าจริงได้เลย
        </div>` : ''}

        <div style="background:var(--surface-2);border:1px solid var(--primary);border-radius:8px;padding:12px 14px;margin-bottom:14px;font-size:0.78rem">
          <span style="color:var(--primary);font-weight:700">💡 เคล็ดลับวันนี้:</span> ${tipOfDay}
        </div>

        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:14px">
          ${sc('🎯 ดีลทั้งหมด', list.length+' ดีล', 'var(--primary)')}
          ${sc('🔥 โอกาสปิดสูง (≥80%)', hot+' ดีล', 'var(--success)')}
          ${sc('📊 โอกาสปิดเฉลี่ย', avgWin+'%', avgWin>=60?'var(--success)':'var(--warning)')}
          ${sc('⏳ ค้างนานสุด', Math.max(...list.map(d=>d.days), 0)+' วัน', 'var(--danger)')}
        </div>

        <div style="display:flex;gap:6px;margin-bottom:14px">${filterBtns}</div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div style="display:flex;flex-direction:column">
            ${list.map(d=>dealCard(d)).join('')}
          </div>
          <div>${detailPanel}</div>
        </div>
      </div>`

    container.querySelectorAll('.deal-card').forEach(c=>c.addEventListener('click',()=>{selDealId=c.dataset.id;render()}))
    document.getElementById('dc-ask-lami')?.addEventListener('click', () => navigate('/ai/ask?q=' + encodeURIComponent('จากดีลที่กำลังคุยทั้งหมด ดีลไหนควรเร่งปิดภายในสัปดาห์นี้ 3 อันดับแรก เพราะอะไร และควรพูดอะไรกับแต่ละคน?')))
    document.getElementById('dc-myday')?.addEventListener('click', () => navigate('/crm/my-day'))
    container.querySelectorAll('.sales-filter').forEach(b=>b.addEventListener('click',()=>{filterSales=b.dataset.s;selDealId=null;render()}))
    document.getElementById('log-action-btn')?.addEventListener('click',()=>openLogActionModal())
    document.getElementById('train-btn')?.addEventListener('click',()=>openTrainingModal())
    document.getElementById('add-deal-btn')?.addEventListener('click',()=>openAddDealModal())
  }

  // (v1.0.xxx) เดิมหน้านี้อ่านจาก collection 'deals' อย่างเดียว แต่ไม่มีจุดไหนในระบบทั้งหมดเขียนสร้าง doc
  // ลง 'deals' เลย — หน้านี้จึงว่างตลอดในการใช้งานจริง เพิ่มฟอร์มสร้างดีลจริงเพื่อให้ collection มีข้อมูลได้จริง
  // (เลือกวิธีนี้แทนการชี้ไปอ่าน bookings/customers เพราะ schema ของหน้านี้ต้องมี winPct/advice/objections/
  // competitors ที่ bookings/customers ไม่มี — ปั้นค่าพวกนั้นขึ้นมาเองจะกลายเป็นข้อมูลปลอมอีกชุดแทน)
  function openAddDealModal() {
    const salesList = getSalesStaff().length ? getSalesStaff() : ['ยังไม่ระบุ']
    openModal({
      title: '+ เพิ่มดีลที่กำลังเจรจา',
      size: 'sm',
      body: `
        <div style="display:flex;flex-direction:column;gap:10px;font-size:0.82rem">
          <div><label style="font-size:0.74rem;color:var(--text-muted)">ลูกค้า *</label><input id="ad-cust" class="input" placeholder="ชื่อลูกค้า"></div>
          <div><label style="font-size:0.74rem;color:var(--text-muted)">รุ่นรถ</label><input id="ad-model" class="input" placeholder="เช่น DEEPAL S07"></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label style="font-size:0.74rem;color:var(--text-muted)">ราคา (บ.)</label><input id="ad-price" type="number" class="input" value="0"></div>
            <div><label style="font-size:0.74rem;color:var(--text-muted)">เซลส์</label>
              <select id="ad-sales" class="input">${salesList.map(s => `<option>${escHtml(s)}</option>`).join('')}</select></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label style="font-size:0.74rem;color:var(--text-muted)">Stage</label>
              <select id="ad-stage" class="input">${DEAL_STAGES.map(s => `<option>${s}</option>`).join('')}</select></div>
            <div><label style="font-size:0.74rem;color:var(--text-muted)">โอกาสปิดโดยประมาณ (%)</label><input id="ad-win" type="number" min="0" max="100" class="input" placeholder="0-100"></div>
          </div>
        </div>
      `,
      confirmText: '💾 บันทึกดีล',
      async onConfirm() {
        const customer = document.getElementById('ad-cust')?.value?.trim()
        if (!customer) { showToast('❗ กรุณากรอกชื่อลูกค้า', 'error'); return false }
        const winPct = needNum('#ad-win', 'โอกาสปิด', { max: 100 }); if (winPct === null) return false
        try {
          await createDoc('deals', {
            customer, model: document.getElementById('ad-model')?.value?.trim() || '',
            price: +document.getElementById('ad-price')?.value || 0,
            salesperson: document.getElementById('ad-sales')?.value || '',
            stage: document.getElementById('ad-stage')?.value || DEAL_STAGES[0],
            winPct,
            days: 0, advice: [], objections: [], competitors: [],
          })
          showToast('✅ เพิ่มดีล ' + customer + ' แล้ว', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ: ' + e.message, 'error') }
      }
    })
  }

  function openLogActionModal() {
    const deal = DEALS.find(d => d.id === selDealId)
    if (!deal) { showToast('⚠️ เลือก Deal ก่อน', 'warning'); return }
    openModal({
      title: '✅ บันทึกการดำเนินการ — ' + escHtml(deal.customer),
      size: 'sm',
      body: `
        <div style="display:flex;flex-direction:column;gap:12px;font-size:0.82rem">
          <div style="background:var(--surface-2);border-radius:8px;padding:8px 12px;font-size:0.76rem">
            <span style="color:var(--text-muted)">รุ่น: </span><span style="font-weight:700">${escHtml(deal.model)}</span>
            &nbsp;·&nbsp;<span style="color:var(--text-muted)">โอกาสปิด: </span><span style="font-weight:700;color:${winColor(deal.winPct)}">${deal.winPct}%</span>
          </div>
          <div><label style="font-size:0.74rem;color:var(--text-muted)">สิ่งที่ทำไป *</label>
            <input id="la-action" class="input" placeholder="โทรหาลูกค้า / ส่งใบเสนอ / นัดประชุม..."></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label style="font-size:0.74rem;color:var(--text-muted)">ผลลัพธ์</label>
              <select id="la-result" class="input">
                <option value="positive">✅ ตอบรับดี</option>
                <option value="neutral">➡️ รอติดตาม</option>
                <option value="negative">❌ ยังลังเล</option>
              </select>
            </div>
            <div><label style="font-size:0.74rem;color:var(--text-muted)">อัปเดตโอกาสปิด (%)</label>
              <input id="la-win" type="number" min="0" max="100" class="input" value="${__escA(deal.winPct)}"></div>
          </div>
          <div><label style="font-size:0.74rem;color:var(--text-muted)">Action ต่อไป</label>
            <input id="la-next" class="input" placeholder="นัดลองขับ / ส่งสัญญา..."></div>
        </div>
      `,
      footer: `
        <span></span>
        <div style="display:flex;gap:8px">
          <button class="btn btn-secondary btn-sm" onclick="this.closest('.modal-overlay').remove()">ยกเลิก</button>
          <button class="btn btn-primary btn-sm" id="la-save">💾 บันทึก</button>
        </div>
      `
    })
    document.getElementById('la-save')?.addEventListener('click', async () => {
      const action = document.getElementById('la-action')?.value.trim()
      if (!action) { showToast('⚠️ กรุณากรอกสิ่งที่ทำไป', 'warning'); return }
      const newWin = parseInt(document.getElementById('la-win')?.value)
      const next   = document.getElementById('la-next')?.value.trim()
      const result = document.getElementById('la-result')?.value
      const fields = { days: 0, lastResult: result }
      if (!isNaN(newWin) && newWin >= 0 && newWin <= 100) fields.winPct = newWin
      if (next) fields.advice = [next, ...deal.advice.slice(0, 2)]
      try {
        await updateDocData('deals', deal.id, fields)
        document.querySelector('.modal-overlay')?.remove()
        showToast('✅ บันทึกการดำเนินการ: ' + action, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function openTrainingModal() {
    const OBJECTIONS = [
      { obj: 'ราคาสูงไป', response: 'เปรียบ TCO 5 ปี: ค่าน้ำมัน ≈ ฿8,000/เดือน vs ชาร์จไฟ ≈ ฿800/เดือน ประหยัดได้ ฿432,000 ใน 5 ปี — ราคารถคุ้มทุนแล้ว' },
      { obj: 'กลัวแบตเสื่อม', response: 'BYD รับประกันแบตเตอรี่ 8 ปี / 200,000 กม. และ Blade Battery ผ่าน Nail Penetration Test แบตแข็งแรงที่สุดในตลาด' },
      { obj: 'ชาร์จไฟยาก', response: 'LAMOM ONE ติดตั้ง Wallbox ฟรีที่บ้าน + สถานีชาร์จสาธารณะ 2,000+ จุดทั่วไทย ชาร์จ DC Fast 30 นาทีได้ 80%' },
      { obj: 'ยังเปรียบเทียบอยู่', response: 'ถามตรงๆ ว่า "รุ่นไหนที่กำลังเปรียบ?" แล้ว Present จุดแข็งของ BYD/MG เทียบโดยตรง พร้อม Test Drive ทันที' },
      { obj: 'รอรุ่นใหม่', response: 'รุ่นใหม่มาอีก 6-12 เดือน ราคาปัจจุบันจะถูกกว่า ประหยัดค่าน้ำมันระหว่างรอได้ถึง ฿48,000 — ไม่คุ้มที่จะรอ' },
      { obj: 'ไม่มีสีที่ต้องการ', response: 'เช็คสต็อกสาขาอื่น / สั่งจองล่วงหน้า 2-4 สัปดาห์ เสนอของแถม (ฟิล์ม / ยางสำรอง) เพื่อชดเชยระหว่างรอ' },
    ]
    openModal({
      title: '🎯 ฝึกตอบข้อโต้แย้งของลูกค้า',
      size: 'lg',
      body: `
        <div style="font-size:0.82rem">
          <div style="background:var(--primary)11;border:1px solid var(--primary)33;border-radius:8px;padding:10px 14px;margin-bottom:14px;font-size:0.76rem">
            <span style="color:var(--primary);font-weight:700">🎓 เป้าหมาย:</span> ฝึกตอบ Objection ลูกค้าได้อย่างมั่นใจ ด้วยข้อมูลที่ถูกต้องและน่าเชื่อถือ
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;max-height:380px;overflow-y:auto">
            ${OBJECTIONS.map((item, i) => `
              <div class="card" style="padding:12px">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
                  <span style="background:var(--danger-solid);color:#fff;border-radius:50%;width:22px;height:22px;display:flex;align-items:center;justify-content:center;font-size:0.72rem;font-weight:700;flex-shrink:0">${i+1}</span>
                  <span style="font-weight:700;color:var(--danger)">"${item.obj}"</span>
                </div>
                <div style="font-size:0.76rem;color:var(--text-muted);margin-bottom:4px;padding-left:30px">✅ วิธีตอบ:</div>
                <div style="font-size:0.76rem;line-height:1.6;padding-left:30px;border-left:3px solid var(--success);margin-left:11px;padding-right:4px">${item.response}</div>
              </div>
            `).join('')}
          </div>
          <div style="margin-top:12px;padding:10px 14px;background:var(--surface-2);border-radius:8px">
            <div style="font-size:0.74rem;font-weight:700;margin-bottom:6px">📌 Tips ที่ควรจำ</div>
            ${TIPS.map(t => `<div style="font-size:0.72rem;color:var(--text-muted);padding:3px 0;border-bottom:1px solid var(--border-subtle)">• ${t}</div>`).join('')}
          </div>
        </div>
      `
    })
  }

  function sc(l,v,c){
    return `<div class="card" style="padding:14px 16px"><div style="font-size:0.72rem;color:var(--text-muted)">${l}</div><div style="font-size:1.1rem;font-weight:900;color:${c};margin-top:2px">${v}</div></div>`
  }

  await loadData()
}
