import { it, expect } from 'vitest'
import { renameFields } from './fieldMap.js'
it('เปลี่ยนชื่อช่องตอนนำเข้า ไม่ทับของที่มี', () => {
  expect(renameFields({ cname: 'ก', tel: '1', phone: '2', x: 1 }, [{ v8Field: 'cname', v1Field: 'name' }, { v8Field: 'tel', v1Field: 'phone' }])).toEqual({ name: 'ก', phone: '2', x: 1 })
  expect(renameFields({ a: 1 }, undefined)).toEqual({ a: 1 })
})
