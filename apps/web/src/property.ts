import type { createEditor } from './editor.ts'
import { same } from './selection.ts'
import type { CollectionObjectOperation } from '@cp-web/application-core'
import { point2D, type LayerType } from '@cp-web/domain-model'
import type { ResizeAnchor } from '@cp-web/geometry-core'
import { parseDecimalInput } from '@cp-web/shared'
import { environment } from './samples.ts'
import type { Row } from './scene.ts'

const types: LayerType[] = ['Top', 'Bottom', 'Soldermask_Top', 'Soldermask_Bottom',
  'Pastemask_Top', 'Pastemask_Bottom', 'Internal', 'Drill']

export interface Field {
  label: string
  value: string
  disabled?: boolean
  options?: LayerType[]
  checkbox?: boolean
  operation?: (text: string, anchor: ResizeAnchor) => CollectionObjectOperation
}

export function fields({ object, layer, visible, locked, primary }: Row) {
  const { common } = object
  const general: Field[] = []
  const transform: Field[] = []
  const shape: Field[] = []
  const layerId = layer?.id
  if (layer && object.kind === 'land') {
    general.push(
      { label: 'Layer ID', value: layer.id },
      { label: 'Parent Name', value: common.name },
      { label: 'Parent ID', value: common.id },
      { label: 'Primary', value: String(primary) },
      { label: 'Layer Type', value: layer.type, disabled: locked,
        options: types.filter(type => !object.layers.some(l => l.id !== layer.id && l.type === type)),
        operation: text => {
          const type = types.find(t => t === text)
          if (!type) throw new Error('Invalid layer type')
          return { kind: 'setPadstackLayerType', layerId: layer.id, type }
        } })
  } else {
    general.push({ label: 'Object Type', value: object.kind }, { label: 'ID', value: common.id },
      { label: 'Object Name', value: common.name, disabled: locked, operation: name => ({ kind: 'renameObject', name }) })
    if (object.kind === 'land' || object.kind === 'lead') general.push({
      label: 'Pin Number', value: object.pinNumber, disabled: locked,
      operation: pinNumber => ({ kind: object.kind === 'land' ? 'setLandPinNumber' : 'setLeadPinNumber', pinNumber })
    })
    if (object.kind === 'land') general.push({ label: 'Primary Layer', value: object.primaryLayerId },
      { label: 'Layer Count', value: String(object.layers.length) })
  }
  const own = layer ?? common
  general.push(
    { label: 'Visible', value: String(own.visible), checkbox: true, operation: text => layerId ?
      { kind: 'setPadstackLayerVisible', layerId, visible: text === 'true' } : { kind: 'setObjectVisible', visible: text === 'true' } },
    { label: 'Locked', value: String(own.locked), checkbox: true, disabled: !!layer && common.locked,
      operation: text => layerId ? { kind: 'setPadstackLayerLocked', layerId, locked: text === 'true' } :
        { kind: 'setObjectLocked', locked: text === 'true' } })
  if (layer) general.push({ label: 'Effective Visible', value: String(visible) }, { label: 'Effective Locked', value: String(locked) })

  const placed = layer?.placedShape ?? (object.kind === 'land' ? undefined : object.placedShape)
  const { position, rotation } = layer?.placedShape.transform ?? (object.kind === 'land' ? object.transform : object.placedShape.transform)
  const parse = (text: string) => parseDecimalInput(text, environment.decimalPlaces).value
  for (const axis of ['x', 'y'] as const) transform.push({
    label: axis.toUpperCase(), value: position[axis].toString(), disabled: locked,
    operation: primary ? undefined : text => {
      const value = parse(text)
      const point = point2D(axis === 'x' ? value : position.x, axis === 'y' ? value : position.y)
      return layerId ? { kind: 'setPadstackLayerLocalPosition', layerId, position: point } :
        { kind: object.kind === 'land' ? 'setLandPosition' : 'setObjectPosition', position: point }
    }
  })
  transform.push({ label: 'Rotation (°)', value: rotation.toString(), disabled: locked,
    operation: text => layerId ? { kind: 'setPadstackLayerLocalRotation', layerId, rotation: parse(text) } :
      { kind: object.kind === 'land' ? 'setLandRotation' : 'setObjectRotation', rotation: parse(text) } })

  if (placed) {
    const { kind, parameters } = placed.shape
    shape.push({ label: 'Shape Type', value: kind })
    if (kind === 'dShape') shape.push({ label: 'Direction', value: parameters.direction })
    if (kind === 'oblong') shape.push({ label: 'Long Axis', value: parameters.width.compare(parameters.height) > 0 ? 'Horizontal' : 'Vertical' })
    for (const [key, value] of Object.entries(parameters)) {
      if (key === 'direction') continue
      shape.push({ label: key[0].toUpperCase() + key.slice(1), value: value.toString(), disabled: locked,
        operation: (text, anchor) => {
          const next = { ...parameters, [key]: parse(text) }
          return layerId ? { kind: 'resizePadstackLayer', layerId, parameters: next, anchor } :
            { kind: 'resizeObject', parameters: next, anchor }
        } })
    }
  }
  return { General: general, [layer ? 'Local Transform' : 'World Transform']: transform, Shape: shape }
}

export type Editor = ReturnType<typeof createEditor>
export const center = { x: 'center', y: 'center' } as const

// Selection identity survives reconciliation for updates, but not A → B → A.
export function propertySession(editor: Editor, { id, layerId }: Row) {
  const target = { id, layerId }
  const { generation, selection } = editor.snapshot()
  let active = false
  // Only pending has a submission token. Rejections are display-only results,
  // never a queue of edits to replay when focus or selection changes.
  type Feedback = Readonly<{ label: string, text?: string, error: string, owner: symbol }>
  type Display = { label?: string, text?: string, error?: string, rejected: readonly Feedback[] }
  let pending: { label: string, initial: string, text: string, anchor: ResizeAnchor } | undefined
  let state: Display = { rejected: [] }
  const listeners = new Set<() => void>()
  function show(rejected: readonly Feedback[]) {
    const latest = pending ?? rejected.at(-1)
    state = { label: latest?.label, text: latest?.text, error: pending ? undefined : rejected.at(-1)?.error, rejected }
    listeners.forEach(listener => listener())
  }
  function current() {
    const snapshot = editor.snapshot()
    if (!active || snapshot.generation !== generation || snapshot.selection !== selection ||
      selection.length !== 1 || !same(selection[0], target) || !editor.canEdit()) return
    return snapshot.scene.rows.find(row => same(row, target))
  }
  function clear(label: string) {
    const prior = state.rejected.find(item => item.label === label)
    if (prior) editor.dismiss(prior.owner)
    return state.rejected.filter(item => item.label !== label)
  }
  function cancel(label = state.label) {
    if (!active || !label) return
    if (pending?.label === label) pending = undefined
    show(clear(label))
  }
  function commit(label: string, text: string, anchor: ResizeAnchor, retain = false) {
    const row = current()
    if (!row) return
    const field = Object.values(fields(row)).flat().find(f => f.label === label)
    if (!field?.operation || field.disabled) return
    const owner = Symbol(label)
    let error
    try {
      const operation = field.operation(text, anchor)
      error = editor.dispatch({ kind: 'update', id: row.id, operation }, owner).error
    } catch (reason) {
      error = String(reason)
    }
    const remaining = clear(label)
    show(error ? [...remaining, { label, text: retain ? text : undefined, error, owner }] : remaining)
  }
  function finish(token = pending) {
    if (!token || token !== pending) return
    pending = undefined
    if (token.text === token.initial) show(clear(token.label))
    else commit(token.label, token.text, token.anchor, true)
  }
  return {
    attach() {
      active = true
      const unbind = editor.bindDraft(finish)
      return () => { active = false; pending = undefined; unbind() }
    },
    snapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    change(field: Field, text: string, anchor: ResizeAnchor) {
      if (!current()) return
      if (pending?.label !== field.label) {
        finish()
        pending = { label: field.label, initial: field.value, text, anchor }
      }
      pending.text = text
      const token = pending
      show(clear(field.label))
      return () => finish(token)
    },
    immediate(field: Field, text: string) {
      finish()
      commit(field.label, text, center)
    },
    cancel, finish
  }
}
