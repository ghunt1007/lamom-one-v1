import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import { salesRowsFromBookings, soldRows } from './salesRows.js'

describe('soldRows (v1.0.3257)', () => {
  it('เหลือเฉพาะคันที่ส่งมอบ/ตัดตัวเลข และใช้วันตัดตัวเลขเป็นวันที่ขาย', () => {
    const rows = soldRows(salesRowsFromBookings([
      { id: '1', status: 'ส่งมอบแล้ว', price: 100, cutDate: '2026-11-30', actualDeliveryDate: '2026-12-02', bookingDate: '2026-10-01' },
      { id: '2', status: 'ตัดตัวเลขรอส่งมอบ', price: 200, cutDate: '2026-12-05', bookingDate: '2026-10-01' },
      { id: '3', status: 'รอรถ', price: 400, bookingDate: '2026-12-01' },
      { id: '4', status: 'ถอนจอง', price: 800, bookingDate: '2026-12-01' },
    ]))
    expect(rows.map(r => [r.id, r.date])).toEqual([['1', '2026-11-30'], ['2', '2026-12-05']])
  })

  // getSalesData มีใบจองที่ยังไม่ส่งมอบปนอยู่ หน้าใหม่ที่จะโชว์ "ยอดขาย" ต้องใช้ getSoldData
  // หน้าในรายการนี้ตรวจแล้วว่ากรองเอง หรือตั้งใจดูใบจองทั้งหมด (มาร์จิ้น กรวยการขาย ฤดูกาลการจอง ฯลฯ)
  it('หน้าที่ใช้ getSalesData ต้องอยู่ในรายการที่ตรวจแล้ว', () => {
    const OK = ['Dashboard', 'BranchComparison', 'TvDisplay', 'AiOfficers', 'PricingAdvisor', 'UpsellAdvisor', 'CompanyKpi', 'FinancialGoals', 'ConversionFunnel', 'CustomerJourney', 'ModelProfitability', 'ProfitAnalysis', 'SalesChannelComparison', 'SeasonalTrends', 'BirthdayGreetings', 'CrmDashboard', 'WarRoom', 'DmsDashboard', 'Stock', 'CashFlow', 'Commission', 'FinanceDashboard', 'GpFoc', 'Margin', 'PL', 'SalesBudget', 'TargetActual', 'TaxReport', 'VatReport', 'Challenges', 'gamificationData', 'GamificationDashboard', 'CampaignBuilder', 'MarketingDashboard', 'DataExport']
    const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') && !p.includes('.test.') && !/changelog/.test(p) ? [p] : [] })
    const used = walk('src/pages').filter(p => readFileSync(p, 'utf8').split('\n').some(l => !/^\s*(\/\/|\*)/.test(l) && /\bgetSalesData\(\)/.test(l.replace(/\/\/.*$/, '')))).map(p => p.split(/[\\/]/).pop().replace('.js', ''))
    expect(used.filter(n => !OK.includes(n))).toEqual([])
  })
})
