import { describe, expect, it } from 'vitest'
import { readControls } from './controls'

describe('the buttons that Windows lists', () => {
  it('reads one or many', () => {
    expect(readControls('[{"name":"Send","id":"42.7.1"},{"name":"Reply","id":"42.-3"}]')).toEqual([{ name: 'Send', id: '42.7.1' }, { name: 'Reply', id: '42.-3' }])
    expect(readControls('{"name":"Send","id":"4"}')).toEqual([{ name: 'Send', id: '4' }])
    expect(readControls('')).toEqual([])
  })
  it('drops what it cannot use safely', () => {
    expect(readControls('not json')).toEqual([])
    expect(readControls('[{"name":" ","id":"1"},{"name":"A","id":"1 2"},{"name":"B","id":"1;calc"},{"name":3,"id":"1"},null]')).toEqual([])
  })
})
