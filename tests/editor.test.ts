import { expect, test, vi } from 'vitest'
import { decimal as d } from '@cp-web/shared'
import { point2D, type ObjectId } from '@cp-web/domain-model'
import { type CollectionObjectOperation as Op, updateCollectionObject } from '@cp-web/application-core'
import * as geometry from '@cp-web/geometry-core'
import { prepare, xy, type Item, type Target } from '@cp-web/renderer-2d'
import { createEditor } from '../apps/web/src/editor.ts'
import { build } from '../apps/web/src/samples.ts'
import { properties, project } from '../apps/web/src/scene.ts'

const ic = 'IC Package', gallery = 'Shape Gallery'
const size = xy(800, 600)
const position = point2D(d('2'), d('3'))
const parameters = { width: d('4'), height: d('3') }
const rename = (name: string): Op => ({ kind: 'renameObject', name })
const resize = (radius: string): Op => ({ kind: 'resizeObject', parameters: { radius: d(radius) } })
const visible = (visible: boolean): Op => ({ kind: 'setObjectVisible', visible })
const original = build(ic).objects
const [board, body, circle, lead, land] = original
const extra = build(gallery).objects.find(o => o.kind === 'land')
if (land.kind !== 'land' || !extra) throw new Error('Missing fixture')
const [primary, secondary] = land.layers
const layerId = secondary.id
const pad = land.common.id
const pin = lead.common.id
const id = body.common.id
const operations: [ObjectId, Op][] = [
  [pin, rename('Changed')], [pin, visible(false)], [pin, { kind: 'setObjectLocked', locked: true }],
  [pin, { kind: 'setLeadPinNumber', pinNumber: 'A' }], [pin, { kind: 'setObjectPosition', position }],
  [pin, { kind: 'setObjectRotation', rotation: d('90') }], [pin, { kind: 'resizeObject', parameters }],
  [pad, { kind: 'setLandPinNumber', pinNumber: 'A' }], [pad, { kind: 'setLandPosition', position }],
  [pad, { kind: 'setLandRotation', rotation: d('90') }],
  [pad, { kind: 'addPadstackLayer', layer: extra.layers[2] }],
  [pad, { kind: 'removePadstackLayer', layerId }],
  [pad, { kind: 'reorderPadstackLayers', ids: [layerId, primary.id] }],
  [pad, { kind: 'setPadstackLayerType', layerId, type: 'Bottom' }],
  [pad, { kind: 'setPadstackLayerVisible', layerId, visible: false }],
  [pad, { kind: 'setPadstackLayerLocked', layerId, locked: true }],
  [pad, { kind: 'setPadstackLayerLocalPosition', layerId, position }],
  [pad, { kind: 'setPadstackLayerLocalRotation', layerId, rotation: d('90') }],
  [pad, { kind: 'resizePadstackLayer', layerId, parameters }],
]

async function setup() {
  const e = createEditor(ic)
  const camera = { x: 400, y: 300, scale: 100 }
  const paint = vi.fn()
  const ready = vi.fn(() => true)
  const dispose = vi.fn()
  const accept = vi.fn((items: readonly Item[], target?: Target) => {
    paint(prepare(items, camera, size, target))
    return true
  })
  let fail: (reason: string) => void = () => { throw new Error('Not connected') }
  const view = { ready, accept, dispose, select: vi.fn(), fit: vi.fn() }
  await e.connect(async () => (_, report, fatal) => {
    report({ scale: camera.scale, limited: false })
    fail = fatal
    return view
  })
  const update = (id: ObjectId, operation: Op) => e.dispatch({ kind: 'update', id, operation })
  return { ...e, update, camera, view, paint, fail }
}

test.each(operations)('04 dispatch %s %j', async (id, op) => {
  const e = await setup()
  const before = e.snapshot()
  expect(before.dirty).toBe(false)
  expect(before.selection).toBeUndefined()
  const expected = updateCollectionObject(before.scene.collection!, id, op)
  expect(e.update(id, op).ok).toBe(true)
  expect(e.snapshot().scene.collection).toEqual(expected)
  expect(e.snapshot().dirty).toBe(true)
  expect(e.view.accept.mock.calls[0][0]).toBe(e.snapshot().scene.items)
  expect(e.paint).toHaveBeenCalledOnce()
  expect(e.view.fit).not.toHaveBeenCalled()
})

test('05–09 sequential edits, structural sharing, rejection, no-op and sticky dirty', async () => {
  const e = await setup()
  e.select({ id })
  const old = e.snapshot()
  for (const result of [e.update(id, rename('')), e.update(pin, { kind: 'setLeadPinNumber', pinNumber: '8' }),
    e.dispatch({ kind: 'add', object: board })]) expect(result.ok).toBe(false)
  expect(e.snapshot().rejection).toBeTruthy()
  expect(e.update(id, rename(body.common.name)).ok).toBe(true)
  expect(e.snapshot()).toEqual(old)
  expect(e.snapshot().scene).toBe(old.scene)
  expect(e.paint).not.toHaveBeenCalled()
  e.update(id, rename('New'))
  e.update(id, { kind: 'resizeObject', parameters })
  e.update(id, { kind: 'setObjectPosition', position })
  const next = e.snapshot()
  expect(properties(next.scene.rows[1])).toMatchObject({ Name: 'New', width: '4', 'World X': '2' })
  expect(next.scene.collection!.objects[0]).toBe(old.scene.collection!.objects[0])
  expect(old.scene.rows[1].object.common.name).toBe('Package body')
  expect(e.paint.mock.lastCall![0].paths.at(-1)).toMatchObject({ highlight: true, item: { id } })
  e.update(id, { kind: 'setObjectLocked', locked: true })
  expect(e.update(id, rename('New')).ok).toBe(false)
  expect(e.paint).toHaveBeenCalledTimes(4)
})

test('10–13 layer identity follows type and order, fallback only for removed target', async () => {
  const e = await setup()
  e.select({ id: pad, layerId })
  e.update(pad, { kind: 'setPadstackLayerType', layerId, type: 'Bottom' })
  e.update(pad, { kind: 'reorderPadstackLayers', ids: [layerId, primary.id] })
  expect(e.snapshot().selection).toEqual({ id: pad, layerId })
  expect(e.snapshot().scene.rows.find(r => r.layerId === layerId)?.layer?.type).toBe('Bottom')
  e.update(pad, { kind: 'removePadstackLayer', layerId })
  expect(e.snapshot().selection).toEqual({ id: pad })
  e.dispatch({ kind: 'remove', id: pad })
  expect(e.snapshot().selection).toBeUndefined()
  expect(e.dispatch({ kind: 'add', object: land }).ok).toBe(true)
  expect(e.snapshot().selection).toBeUndefined()
  e.select({ id: pad, layerId: primary.id })
  e.update(pad, { kind: 'removePadstackLayer', layerId })
  expect(e.snapshot().selection?.layerId).toBe(primary.id)
  e.dispatch({ kind: 'remove', id: pad })
  expect(e.snapshot().selection).toBeUndefined()
})

test('14–17 actual bounds pass, arc commands reject, retry at smaller scale', async () => {
  const e = await setup()
  const key = circle.common.id
  e.select({ id: key })
  const old = e.snapshot()
  const op = resize('100000')
  expect(project(updateCollectionObject(old.scene.collection!, key, op)).items.length).toBeGreaterThan(0)
  expect(e.update(key, op).error).toMatch(/budget.*Adjust/)
  expect(e.update(key, resize('1e400')).ok).toBe(false)
  expect(e.snapshot().scene).toBe(old.scene)
  expect(e.snapshot().selection).toBe(old.selection)
  expect(e.snapshot().dirty).toBe(false)
  expect(e.paint).not.toHaveBeenCalled()
  expect(e.view.dispose).not.toHaveBeenCalled()
  e.camera.scale = 1
  expect(e.update(key, op).ok).toBe(true)
  expect(e.paint).toHaveBeenCalledOnce()
  expect(() => prepare([], e.camera, xy(0, 1))).toThrow()
})

test('18 unavailable, reentrant and invalidated edits never commit', async () => {
  const e = await setup()
  const old = e.snapshot().scene
  e.view.ready.mockReturnValueOnce(false)
  expect(e.update(id, rename('No')).ok).toBe(false)
  e.view.accept.mockImplementationOnce(() => {
    expect(e.update(id, rename('Nested')).error).toMatch(/Reentrant/)
    e.disconnect()
    return true
  })
  expect(e.update(id, rename('Outer')).ok).toBe(false)
  expect(e.update(id, rename('Disposed')).ok).toBe(false)
  expect(e.snapshot().scene).toBe(old)
})

test('21–25 hidden extreme, sticky flag and discard decisions', async () => {
  const e = await setup()
  const key = circle.common.id
  e.select({ id: key })
  e.update(key, visible(false))
  e.update(key, visible(true))
  expect(e.snapshot().dirty).toBe(true)
  e.update(key, visible(false))
  expect(e.update(key, resize('1e400')).ok).toBe(true)
  expect(e.paint.mock.lastCall![0].paths.some((p: { highlight: boolean }) => p.highlight)).toBe(false)
  expect(e.update(key, visible(true)).ok).toBe(false)
  const old = e.snapshot()
  const cancel = vi.fn(() => false)
  e.change(ic, cancel)
  e.change(gallery, cancel)
  expect(cancel).toHaveBeenCalledOnce()
  expect(e.snapshot()).toBe(old)
  e.change(gallery, () => true)
  expect(e.snapshot().dirty).toBe(false)
  expect(e.snapshot().selection).toBeUndefined()
  e.change(ic, cancel)
  expect(cancel).toHaveBeenCalledOnce()
  expect(e.snapshot().scene.collection).toEqual(build(ic))
})

test('26 failed target cannot resurrect discarded edits', async () => {
  const e = await setup()
  e.update(id, rename('Discard'))
  const spy = vi.spyOn(geometry, 'shapeWorldBounds').mockImplementationOnce(() => { throw Error('bounds') })
  try { e.change(gallery, () => true) } finally { spy.mockRestore() }
  expect(e.snapshot().scene.collection).toBeUndefined()
  expect(e.snapshot().scene.error).toContain('bounds')
  e.change(ic, () => false)
  expect(e.snapshot().scene.collection).toEqual(build(ic))
})

test.each([true, false])('27 fatal during accept %s', async during => {
  const e = await setup()
  e.select({ id })
  const old = e.snapshot()
  if (during) e.view.accept.mockImplementationOnce(() => { e.fail('GPU'); return false })
  expect(e.update(id, rename('After')).ok).toBe(!during)
  if (!during) e.fail('GPU')
  expect(e.snapshot().fatal).toBe('GPU')
  expect(e.snapshot().status).toBeUndefined()
  expect(e.snapshot().dirty).toBe(!during)
  expect(e.snapshot().selection).toEqual(old.selection)
  expect(e.snapshot().scene.rows[1].object.common.name).toBe(during ? body.common.name : 'After')
  expect(e.update(id, rename('Late')).ok).toBe(false)
  expect(e.view.dispose).toHaveBeenCalledOnce()
})

test('28 disconnected callbacks and late initialization ignored', async () => {
  const e = await setup()
  const mount = vi.fn(() => e.view)
  const pending = e.connect(async () => mount)
  e.disconnect()
  e.change(gallery, () => true)
  const current = e.snapshot()
  e.fail('stale')
  await pending
  expect(mount).not.toHaveBeenCalled()
  expect(e.snapshot()).toBe(current)
  expect(e.view.dispose).toHaveBeenCalledOnce()
})

test('dirty no-op clears only rejection, locked highlight and direct deletion', async () => {
  const e = await setup()
  e.select({ id })
  e.update(id, { kind: 'setObjectLocked', locked: true })
  expect(e.paint.mock.lastCall![0].paths.at(-1).highlight).toBe(true)
  e.update(id, rename(body.common.name))
  const rejected = e.snapshot()
  expect(rejected.rejection).toBeTruthy()
  expect(e.update(id, visible(true)).ok).toBe(true)
  expect(e.snapshot()).toEqual({ ...rejected, rejection: undefined })
  expect(e.snapshot().scene).toBe(rejected.scene)
  expect(e.paint).toHaveBeenCalledOnce()
  e.update(id, { kind: 'setObjectLocked', locked: false })
  expect(e.dispatch({ kind: 'remove', id }).ok).toBe(true)
  expect(e.snapshot().selection).toBeUndefined()
})

test('late status and failure from the old renderer cannot change a new sample', async () => {
  const e = await setup()
  let late: () => void = () => undefined
  await e.connect(async () => (_, report, fail) => {
    late = () => {
      report({ scale: 20, limited: false })
      fail('old')
    }
    return e.view
  })
  e.change(gallery, () => true)
  const next = e.snapshot()
  late()
  expect(e.snapshot()).toBe(next)
})

test('011-01 throwing subscriber cannot reject an accepted frame or block later notifications', async () => {
  const e = await setup()
  const failure = new Error('subscriber failed')
  const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const observed = vi.fn(e.snapshot)
  e.subscribe(() => { throw failure })
  e.subscribe(observed)
  try {
    expect(e.update(id, rename('Accepted'))).toEqual({ ok: true })
    const accepted = e.snapshot()
    expect(accepted.scene.collection!.objects[1].common.name).toBe('Accepted')
    expect(accepted.dirty).toBe(true)
    expect(accepted.rejection).toBeUndefined()
    expect(e.view.accept.mock.calls[0][0]).toBe(accepted.scene.items)
    expect(e.paint).toHaveBeenCalledOnce()
    expect(observed.mock.results[0].value).toBe(accepted)
    expect(diagnostic).toHaveBeenCalledWith('Editor subscriber failed', failure)

    expect(e.update(id, rename('')).ok).toBe(false)
    expect(e.snapshot().scene).toBe(accepted.scene)
    expect(e.snapshot().rejection).toBeTruthy()
    expect(e.update(id, rename('Accepted'))).toEqual({ ok: true })
    expect(e.snapshot().rejection).toBeUndefined()
    expect(e.paint).toHaveBeenCalledOnce()

    expect(e.update(id, visible(false))).toEqual({ ok: true })
    const latest = e.snapshot()
    expect(latest.scene.rows[1].object.common).toMatchObject({ name: 'Accepted', visible: false })
    expect(e.view.accept.mock.calls[1][0]).toBe(latest.scene.items)
    expect(e.paint).toHaveBeenCalledTimes(2)
    expect(e.view.dispose).not.toHaveBeenCalled()
    expect(observed.mock.results[3].value).toBe(latest)
    expect(diagnostic).toHaveBeenCalledTimes(4)
  } finally {
    diagnostic.mockRestore()
  }
})
