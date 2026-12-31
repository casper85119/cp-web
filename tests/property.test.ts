import * as core from '@cp-web/application-core'
import { test, expect, vi } from 'vitest'
import { decimal, parseDecimalInput } from '@cp-web/shared'
import { point2D } from '@cp-web/domain-model'
import { createEditor, toggleFlag } from '../apps/web/src/editor.ts'
import { center, fields, propertySession } from '../apps/web/src/property.ts'
import type { Row } from '../apps/web/src/scene.ts'
import type { PickHandler, Status } from '@cp-web/renderer-2d'

const field = (row: Row, label: string) => {
  const found = Object.values(fields(row)).flat().find(f => f.label === label)
  if (!found) throw new Error('Missing ' + label)
  return found
}
async function setup(name = 'Package body', layer?: string, gallery = false) {
  const e = createEditor(gallery ? 'Shape Gallery' : 'IC Package')
  const accept = vi.fn(() => true)
  const ready = vi.fn(() => true)
  let pick!: PickHandler
  let fatal!: (message: string) => void
  await e.connect(async () => (_, __, fail, onPick) => {
    pick = onPick
    fatal = fail
    return { accept, ready, fit() {}, dispose() {} }
  })
  const row = () => e.snapshot().scene.rows.find(r => r.object.common.name === name && r.layer?.type === layer)!
  e.select(row())
  const session = propertySession(e, row())
  const detach = session.attach()
  const dispatch = vi.spyOn(e, 'dispatch')
  const change = (key: string, text: string, anchor = { x: 'center', y: 'center' } as const) =>
    session.change(field(row(), key), text, anchor)
  return { e, session, row, change, detach, dispatch, accept, ready, fatal, pick }
}

test('AC01/05/09/10 exact writable surfaces and available types', async () => {
  const { e } = await setup()
  const editable = (r: Row) => Object.values(fields(r)).flat().filter(f => f.operation).map(f => f.label)
  const [board, body, circle, lead, land, primary, child] = e.snapshot().scene.rows
  const standard = ['Object Name', 'X', 'Y', 'Rotation (°)', 'Width', 'Height']
  expect(editable(board)).toEqual(standard)
  expect(editable(body)).toEqual(standard)
  expect(editable(circle)).toEqual([...standard.slice(0, -2), 'Radius'])
  expect(editable(lead)).toContain('Pin Number')
  expect(editable(land)).toEqual(['Object Name', 'Pin Number', ...standard.slice(1, -2)])
  expect(editable(primary)).toEqual(['Layer Type', ...standard.slice(3)])
  expect(editable(child)).toEqual(['Layer Type', ...standard.slice(1)])
  expect(field(primary, 'Layer Type').options).toHaveLength(7)
  expect(field(primary, 'Layer Type').options).not.toContain(child.layer?.type)
})

test('AC18 signed decimal places, no coercion', async () => {
  const { row } = await setup()
  const parse = field(row(), 'X').operation!
  for (const text of ['', ' 2', '2 ', '.1', '1.', '1e3', '1,2', 'NaN', 'Infinity', '１', '0.00001'])
    expect(() => parse(text, center)).toThrow()
  for (let n = 0; n <= 4; n++) {
    const input = n ? '+0.' + '0'.repeat(n) : '-0'
    expect(parseDecimalInput(input, n).value.toString()).toBe('0')
    expect(() => parseDecimalInput('0.' + '1'.repeat(n + 1), n)).toThrow()
  }
})

test('AC19/20 unchanged exponent, latest sibling precision and resize identity', async () => {
  const { row, change, dispatch, e } = await setup()
  const id = row().id
  const y = decimal('1.23456789123456789123456789')
  const height = decimal('5.123456789123456789')
  const submit = change('X', '1')
  expect(e.dispatch({ kind: 'update', id, operation: { kind: 'setObjectPosition', position: point2D(decimal('0'), y) } }).ok).toBe(true)
  submit?.()
  expect(field(row(), 'Y').value).toBe(y.toString())
  expect(e.dispatch({ kind: 'update', id, operation: { kind: 'resizeObject', parameters: { width: decimal('5'), height } } }).ok).toBe(true)
  change('Width', '4')?.()
  expect(field(row(), 'Height').value).toBe(height.toString())
  expect(e.dispatch({ kind: 'update', id, operation: { kind: 'setObjectRotation', rotation: decimal('1e-8') } }).ok).toBe(true)
  dispatch.mockClear()
  expect(field(row(), 'Rotation (°)').value).toBe('1e-8')
  change('Rotation (°)', '1e-8')?.()
  expect(dispatch).not.toHaveBeenCalled()
})

test('AC21/23/25 cancelled, failed, repeated and obsolete callbacks', async () => {
  const { change, session, dispatch, row, e } = await setup()
  const stale = change('Width', '8')
  session.cancel()
  const current = change('Width', '0')
  stale?.()
  current?.()
  current?.()
  expect(dispatch).toHaveBeenCalledTimes(1)
  expect(session.snapshot().error).toBeTruthy()
  e.select(row())
  expect(session.snapshot().text).toBe('0')
  const late = change('Width', '6')
  e.select(e.snapshot().scene.rows[0])
  e.select(row())
  late?.()
  change('Width', '9')?.()
  expect(dispatch).toHaveBeenCalledTimes(2)
  expect(field(row(), 'Width').value).toBe('6')
})

test('AC24 box without DOM blur flushes before selection and retains latest scene', async () => {
  const { e, change, pick, row } = await setup()
  change('Width', '6')
  const tests = e.snapshot().scene.items!.map((target, i) => ({ target, match: i === 0 }))
  pick({ kind: 'box', tests, window: true }, { altKey: false, shiftKey: false, ctrlKey: false, metaKey: false }, () => true)
  expect(e.snapshot().selection).toEqual([{ id: tests[0].target.id }])
  expect(field(row(), 'Width').value).toBe('6')
})

test('AC28 latest dirty before confirmation, invalid draft on cancel', async () => {
  const { e, change, session } = await setup()
  const confirm = vi.fn(() => false)
  change('Width', '6')
  e.change('Shape Gallery', confirm)
  expect(confirm).toHaveBeenCalledOnce()
  change('Width', 'bad')
  e.change('Shape Gallery', confirm)
  expect(session.snapshot().text).toBe('bad')
  e.change('Shape Gallery', () => true)
  expect(e.snapshot()).toMatchObject({ dirty: false, generation: 1, selection: [] })
})

test.each(['fatal', 'detach', 'loading'])('AC30 %s invalidates pending work', async mode => {
  const { change, dispatch, detach, ready, fatal } = await setup()
  const submit = change('X', '4')
  if (mode === 'fatal') fatal('lost')
  if (mode === 'detach') detach()
  if (mode === 'loading') ready.mockReturnValue(false)
  submit?.()
  expect(dispatch).not.toHaveBeenCalled()
})

test('AC29 renderer rejection keeps accepted state and exposes reason', async () => {
  const { e, session, change, accept } = await setup()
  const before = e.snapshot()
  accept.mockImplementationOnce(() => { throw new Error('projection budget') })
  change('Width', '4')?.()
  expect(session.snapshot().error).toContain('projection budget')
  expect(e.snapshot().scene).toBe(before.scene)
  expect(e.snapshot().selection).toBe(before.selection)
  expect(e.snapshot().dirty).toBe(false)
  session.cancel()
  expect(e.snapshot().rejection).toBeUndefined()
})

test.each([
  ['Circle', 'Radius', '2', '0'],
  ['Horizontal slot', 'Width', '4', '1'],
  ['D · left', 'Width', '4', '1'],
])('AC13 %s legal resize and rejected degeneration or axis change', async (name, key, valid, invalid) => {
  const { change, row, session, e } = await setup(name, undefined, true)
  change(key, valid)?.()
  expect(field(row(), key).value).toBe(valid)
  const accepted = e.snapshot().scene
  change(key, invalid)?.()
  expect(session.snapshot().error).toBeTruthy()
  expect(e.snapshot().scene).toBe(accepted)
  if (name === 'D · left') expect(field(row(), 'Direction').value).toBe('left')
})

test('AC03/04 raw names, same-kind pin uniqueness and cross-kind reuse', async () => {
  const { e, row, session, change } = await setup('Pad 1')
  change('Pin Number', '8')?.()
  expect(session.snapshot().error).toBeTruthy()
  change('Pin Number', '')?.()
  expect(field(row(), 'Pin Number').value).toBe('')
  change('Pin Number', '1')?.()
  expect(field(row(), 'Pin Number').value).toBe('1')
  const id = row().id
  change('Object Name', 'Pad 8')?.()
  expect(e.snapshot().scene.rows.find(r => r.id === id)?.object.common.name).toBe('Pad 8')
})

test('AC12/15/16 primary compensation moves parent, secondary moves locally, sibling lock protects parent', async () => {
  const { e, session, row, change } = await setup('Pad 1', 'Top')
  const left = { x: 'left', y: 'center' } as const
  const parent = () => e.snapshot().scene.rows.find(r => r.id === row().id && !r.layer)!
  const secondary = () => e.snapshot().scene.rows.find(r => r.id === row().id && r.layer && !r.primary)!
  session.change(field(row(), 'Width'), '2', left)?.()
  expect(field(parent(), 'X').value).toBe('-4')
  expect(field(secondary(), 'X').value).toBe('0')
  expect(e.dispatch({ kind: 'update', id: row().id, operation: {
    kind: 'setPadstackLayerLocked', layerId: secondary().layer!.id, locked: true
  } }).ok).toBe(true)
  session.change(field(row(), 'Width'), '3', left)?.()
  expect(session.snapshot().error).toBeTruthy()
  expect(field(parent(), 'X').value).toBe('-4')
  change('Width', '3')?.()
  expect(field(row(), 'Width').value).toBe('3')
  const other = await setup('Pad 1', 'Soldermask_Top')
  other.change('Rotation (°)', '90')?.()
  other.session.change(field(other.row(), 'Width'), '2', left)?.()
  expect(field(other.row(), 'Y').value).toBe('0.1')
  expect(field(other.row(), 'X').value).toBe('0')
})

test('013-01 rejected width survives immediate toggles without replay, including a lock cycle', async () => {
  const { session, row, change, dispatch, e } = await setup()
  const blur = change('Width', '0')
  blur?.()
  const reason = session.snapshot().error
  expect(reason).toBeTruthy()
  for (const [label, value] of [['Visible', 'false'], ['Locked', 'true'], ['Locked', 'false']] as const) {
    toggleFlag(e, 0, row(), label)
    blur?.()
    session.finish()
    expect(String(label === 'Visible' ? row().visible : row().locked)).toBe(value)
    expect(session.snapshot()).toMatchObject({ label: 'Width', text: '0', error: reason })
    expect(field(row(), 'Width').value).toBe('5')
  }
  e.select(e.snapshot().scene.rows[0])
  blur?.()
  expect(dispatch).toHaveBeenCalledTimes(4)
})

test('013-02 correction and Escape restore accepted width without leaving a diagnostic', async () => {
  const { session, row, change, e, dispatch } = await setup()
  change('Width', '0')?.()
  expect(e.snapshot().rejection).toBeTruthy()
  const blur = change('Width', '7')
  session.cancel()
  blur?.()
  expect(e.snapshot().rejection).toBeUndefined()
  expect(session.snapshot().text).toBeUndefined()
  expect(field(row(), 'Width').value).toBe('5')
  expect(dispatch).toHaveBeenCalledOnce()
})

test('013-02 Escape cannot dismiss an identical diagnostic from another operation', async () => {
  const { session, row, change, e } = await setup()
  change('Width', '0')?.()
  const reason = e.snapshot().rejection
  expect(reason).toBeTruthy()
  const operation = field(row(), 'Height').operation!('0', center)
  expect(e.dispatch({ kind: 'update', id: row().id, operation }).error).toBe(reason)
  session.cancel()
  expect(e.snapshot().rejection).toBe(reason)
})

test('013-01 only the pending field commits, and corrections never replay a rejected token', async () => {
  const { session, change, dispatch, row, e } = await setup()
  const stale = change('Width', '0')
  const height = change('Height', '7')
  stale?.()
  height?.()
  height?.()
  expect(dispatch).toHaveBeenCalledTimes(2)
  expect(field(row(), 'Height').value).toBe('7')
  expect(session.snapshot()).toMatchObject({ label: 'Width', text: '0' })
  change('Height', '0')?.()
  expect(session.snapshot().rejected.map(r => r.label)).toEqual(['Width', 'Height'])
  const message = e.snapshot().rejection
  expect(message).toBeTruthy()
  session.cancel('Width')
  expect(e.snapshot().rejection).toBe(message)
  expect(session.snapshot()).toMatchObject({ label: 'Height', text: '0' })
  const correction = change('Height', '8')
  height?.()
  expect(dispatch).toHaveBeenCalledTimes(3)
  correction?.()
  expect(dispatch).toHaveBeenCalledTimes(4)
  expect(field(row(), 'Height').value).toBe('8')
  expect(session.snapshot().rejected).toEqual([])
})

test('013-02 cancellation cannot erase a fatal renderer failure', async () => {
  const { change, session, fatal, e } = await setup()
  change('Width', '0')?.()
  fatal('Context lost')
  const before = e.snapshot()
  session.cancel()
  expect(e.snapshot()).toBe(before)
  expect(e.snapshot().fatal).toBe('Context lost')
})

test('PIN AC16–22,25–29 view acceptance is independent of drafts and formal edits', async () => {
  const { e, change, dispatch, accept, ready } = await setup('Lead 1')
  const before = e.snapshot()
  expect(before.showPins).toBe(true)
  const submit = change('Pin Number', '00-A')
  expect(e.snapshot().scene.labels?.at(-8)?.text).toBe('1')
  ready.mockReturnValueOnce(false)
  e.setShowPins(false)
  expect(e.snapshot()).toBe(before)
  e.setShowPins(false)
  expect(dispatch).not.toHaveBeenCalled()
  expect(e.snapshot().scene.collection).toBe(before.scene.collection)
  expect(e.snapshot().selection).toBe(before.selection)
  expect(e.snapshot().dirty).toBe(false)
  submit?.()
  expect(e.snapshot().dirty).toBe(true)
  expect(e.snapshot().scene.labels).toEqual([])
  const off = e.snapshot()
  accept.mockImplementationOnce(() => { throw RangeError('texture') })
  e.setShowPins(true)
  expect(e.snapshot().scene).toBe(off.scene)
  expect(e.snapshot().showPins).toBe(false)
  expect(e.snapshot().pinError).toContain('texture')
  e.change('Shape Gallery', () => false)
  expect(e.snapshot().scene).toBe(off.scene)
  e.setShowPins(true)
  expect(e.snapshot().scene.labels?.at(-8)?.text).toBe('00-A')
  e.setShowPins(false)
  e.change('Shape Gallery', () => true)
  expect(e.snapshot().showPins).toBe(false)
  const fatal = await setup()
  fatal.accept.mockReturnValueOnce(false)
  fatal.e.setShowPins(false)
  expect(fatal.e.snapshot().fatal).toMatch(/draw/)
})

test('PIN R1 only label recovery can hide pins while unavailable, with one publication', async () => {
  const editor = createEditor('IC Package')
  const initial = editor.snapshot()
  const accept = vi.fn(() => ({ scale: 25, limited: true }))
  let report!: (status: Status) => void
  await editor.connect(async () => (_, update) => {
    report = update
    return { ready: () => false, accept, fit() {}, dispose() {} }
  })
  report({ scale: 25, limited: true, unavailable: 'geometry' })
  editor.setShowPins(false)
  expect(accept).not.toHaveBeenCalled()
  report({ scale: 25, limited: true, unavailable: 'texture', canHidePins: true })
  const listener = vi.fn()
  editor.subscribe(listener)
  editor.setShowPins(false)
  expect(listener).toHaveBeenCalledTimes(1)
  expect(accept).toHaveBeenCalledWith(initial.scene.items, initial.selection, [])
  expect(editor.snapshot().status).toEqual({ scale: 25, limited: true })
  expect(editor.snapshot().scene.collection).toBe(initial.scene.collection)
  expect(editor.snapshot().showPins).toBe(false)
  editor.setShowPins(true)
  expect(accept).toHaveBeenCalledTimes(1)
})

test('013B AC02–06 stale row toggles latest own flags, preserves multi-selection and reprojects pins', async () => {
  const { e, accept, dispatch } = await setup()
  const rows = () => e.snapshot().scene.rows
  const [, , , lead, land, primary, secondary] = rows()
  e.select(lead, { shiftKey: true })
  const { selection, scene } = e.snapshot()
  expect(selection).toHaveLength(2)
  accept.mockClear()
  toggleFlag(e, 0, primary, 'Visible')
  expect(e.snapshot().scene.labels).toEqual(scene.labels)
  expect(e.snapshot().scene.items).toHaveLength(scene.items!.length - 1)
  toggleFlag(e, 0, land, 'Visible')
  expect(e.snapshot().scene.labels).toHaveLength(scene.labels!.length - 1)
  toggleFlag(e, 0, land, 'Locked')
  toggleFlag(e, 0, secondary, 'Locked')
  expect(dispatch).toHaveBeenCalledTimes(3)
  toggleFlag(e, 0, primary, 'Visible')
  expect(rows()[5]).toMatchObject({ visible: false, locked: true, layer: { visible: true, locked: false } })
  toggleFlag(e, 0, land, 'Visible')
  expect(e.snapshot().scene.labels).toEqual(scene.labels)
  toggleFlag(e, 0, land, 'Locked')
  toggleFlag(e, 0, lead, 'Locked')
  expect(rows()[6].locked).toBe(false)
  expect(rows()[3].locked).toBe(true)
  expect(e.snapshot().selection).toBe(selection)
  expect(e.snapshot().dirty).toBe(true)
  expect(accept).toHaveBeenCalledTimes(7)
})

test('013B AC07–09 rejection preserves latest acceptance, readiness and generation gate callbacks', async () => {
  const { e, accept, change, row, ready, dispatch } = await setup()
  const target = row()
  const toggle = () => toggleFlag(e, 0, target, 'Locked')
  const initial = e.snapshot()
  const update = vi.spyOn(core, 'updateCollectionObject').mockImplementationOnce(() => { throw Error('Core rejected') })
  try {
    toggle()
    expect(e.snapshot().rejection).toMatch(/Package body.*Locked.*Core rejected/)
    expect(e.snapshot().scene).toBe(initial.scene)
    expect(e.snapshot().dirty).toBe(false)
  } finally {
    update.mockRestore()
  }
  const blur = change('Width', '6')
  blur?.()
  const accepted = e.snapshot()
  accept.mockImplementationOnce(() => { throw Error('frame rejected') })
  toggle()
  blur?.()
  expect(e.snapshot().rejection).toMatch(/Package body.*Locked.*frame rejected/)
  expect(e.snapshot().selection).toBe(initial.selection)
  expect(e.snapshot().scene).toBe(accepted.scene)
  expect(e.snapshot().dirty).toBe(true)
  expect(field(row(), 'Width').value).toBe('6')
  expect(row().locked).toBe(false)
  ready.mockReturnValueOnce(false)
  toggle()
  e.change('Shape Gallery', () => true)
  e.change('IC Package', () => true)
  await e.connect(async () => () => ({ accept, ready, fit() {}, dispose() {} }))
  toggle()
  expect(dispatch).toHaveBeenCalledTimes(3)
  expect(e.snapshot().dirty).toBe(false)
  accept.mockReturnValueOnce(false)
  toggleFlag(e, 2, target, 'Visible')
  expect(e.snapshot().fatal).toBeTruthy()
  toggleFlag(e, 2, target, 'Visible')
  expect(dispatch).toHaveBeenCalledTimes(4)
})

test.each(['Lead 1', 'Pad 1'])('PNV AC07–09 %s keeps rejected drafts outside acceptance', async name => {
  const { e, change, session, accept, dispatch, row } = await setup(name)
  change('Pin Number', '1')?.()
  expect(e.snapshot().dirty).toBe(false)
  for (const dirty of [false, true]) {
    const before = e.snapshot()
    accept.mockClear()
    dispatch.mockClear()
    const submit = change('Pin Number', 'A Ω')
    submit?.()
    session.finish()
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(accept).not.toHaveBeenCalled()
    expect(e.snapshot().scene).toBe(before.scene)
    expect(e.snapshot().selection).toBe(before.selection)
    expect(e.snapshot().dirty).toBe(dirty)
    expect(session.snapshot().rejected[0]).toMatchObject({ text: 'A Ω', error: expect.stringContaining('ASCII') })
    const value = dirty ? '' : '001+'
    change('Pin Number', value)?.()
    expect(field(row(), 'Pin Number').value).toBe(value)
    expect(e.snapshot().scene.labels?.some(label => label.text === '001+')).toBe(!dirty)
    expect(e.snapshot().dirty).toBe(true)
  }
})
