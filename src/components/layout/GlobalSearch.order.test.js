import { describe, it, expect, vi } from 'vitest'
vi.mock('../../core/db.js', () => ({ listDocs: async () => [], seedDemoData: async () => {} }))
vi.mock('../../core/router.js', () => ({ navigate: () => {} }))
import { reorderDataFirst } from './GlobalSearch.js'

const page = t => ({ type: 'page', title: t })
const data = t => ({ type: 'data', title: t })

describe('reorderDataFirst', () => {
  it('ชื่อลูกค้าตรงทั้งคำ แต่เมนูตรงแค่บางคำ → ลูกค้าขึ้นก่อน', () => {
    const r = [page('หลักสูตร & ทดสอบ'), data('ลูกค้าทดสอบ1 นามสกุล')]
    reorderDataFirst(r, 'ลูกค้าทดสอบ1')
    expect(r.map(x => x.type)).toEqual(['data', 'page'])
  })
  it('เมนูตรงทั้งคำ → เมนูยังขึ้นก่อน', () => {
    const r = [page('จองรถ'), data('จองรถ สมชาย')]
    reorderDataFirst(r, 'จองรถ')
    expect(r.map(x => x.type)).toEqual(['page', 'data'])
  })
  it('คำสั่งอยู่บนสุดเสมอ', () => {
    const r = [{ type: 'cmd', title: 'x' }, page('ทดสอบ'), data('สมชาย ใจดี')]
    reorderDataFirst(r, 'สมชาย')
    expect(r.map(x => x.type)).toEqual(['cmd', 'data', 'page'])
  })
})
