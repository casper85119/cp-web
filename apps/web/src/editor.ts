import { createObject, type CreateDraft } from './creation.ts'
import { boxTargets, reduceBatch, empty, reconcile, reduceSelection, same, type Selection } from './selection.ts'
import {
  addCollectionObject, removeCollectionObject, updateCollectionObject,
  type CollectionObjectOperation,
} from '@cp-web/application-core'
import type { FootprintObject, ObjectCollection, ObjectId } from '@cp-web/domain-model'
import type { PinLabel, Item, Status, Target, Modifiers, PickHandler } from '@cp-web/renderer-2d'
import { loadSample, pinLabels, project } from './scene.ts'
import type { Sample } from './samples.ts'

type Edit =
  | { kind: 'create', draft: CreateDraft, generation: number }
  | { kind: 'add', object: FootprintObject }
  | { kind: 'remove', id: ObjectId }
  | { kind: 'update', id: ObjectId, operation: CollectionObjectOperation, context?: string }

interface View {
  ready(): boolean
  accept(items: readonly Item[], selection: Selection, labels: readonly PinLabel[]): boolean | Status
  fit(): void
  dispose(): void
}
type Connect = (items: readonly Item[], report: (status: Status) => void, fail: (reason: string) => void, pick: PickHandler, selection: Selection, labels: readonly PinLabel[]) => View

function candidate(collection: ObjectCollection, edit: Exclude<Edit, { kind: 'create' }>) {
  switch (edit.kind) {
    case 'add': return addCollectionObject(collection, edit.object)
    case 'remove': return removeCollectionObject(collection, edit.id)
    case 'update': return updateCollectionObject(collection, edit.id, edit.operation)
    default: throw new TypeError('Unknown edit')
  }
}

type State = Readonly<{
  scene: ReturnType<typeof loadSample>
  showPins: boolean
  pinError?: string
  dirty: boolean
  selection: Selection
  status?: Status
  fatal?: string
  rejection?: string
  generation: number
}>
function initial(sample: Sample, generation: number, showPins = true): State {
  return Object.freeze({ showPins, scene: loadSample(sample, showPins), dirty: false, generation, selection: empty })
}

export function createEditor(sample: Sample) {
  let state = initial(sample, 0)
  let view: View | undefined
  let epoch = 0
  let busy = false
  let finish: (() => void) | undefined
  const listeners = new Set<() => void>()
  let rejectionOwner: symbol | undefined
  function publish(next: State, owner?: symbol) {
    rejectionOwner = owner
    state = Object.freeze(next)
    for (const listener of listeners) {
      try {
        listener()
      } catch (error) {
        console.error('Editor subscriber failed', error)
      }
    }
  }
  function disconnect() {
    epoch++
    const old = view
    view = undefined
    old?.dispose()
  }
  function fatal(message: string) {
    disconnect()
    publish({ ...state, fatal: message, status: undefined })
  }
  async function connect(load: () => Promise<Connect>) {
    disconnect()
    const token = epoch
    const { items, labels } = state.scene
    if (!items || state.fatal) return
    try {
      const mount = await load()
      if (epoch !== token) return
      const current = mount(items, status => {
        if (epoch === token) publish({ ...state, status }, rejectionOwner)
      }, message => {
        if (epoch === token) fatal(message)
      }, (result, keys, currentFrame) => {
        if (epoch !== token || busy || !currentFrame() || !state.scene.items) return
        if (result.kind === 'invalid') {
          if (result.reason) publish({ ...state, rejection: result.reason })
          return
        }
        if (result.kind === 'box') {
          const targets = boxTargets(result, state.scene.items, keys.altKey)
          if (targets && currentFrame()) applySelection(reduceBatch(state.selection, targets, keys))
          return
        }
        const hit = result.kind === 'hit' ? result.target : undefined
        if (hit && !state.scene.items?.some(item => same(item, hit))) return
        select(hit && !keys.altKey ? { id: hit.id } : hit, keys)
      }, state.selection, labels)
      if (epoch !== token) return current.dispose()
      view = current
    } catch (error) {
      if (epoch === token) fatal(String(error))
    }
  }
  function select(target?: Target, keys?: Partial<Modifiers>) {
    const { scene } = state
    if (busy || !scene.items || !view || (target && !scene.rows.some(row => same(row, target)))) return
    applySelection(reduceSelection(state.selection, target, keys))
  }
  function applySelection(selection: Selection) {
    if (busy || !view || selection === state.selection) return
    finish?.()
    // Finishing a draft can replace the entire scene or disconnect the renderer.
    const { scene } = state
    if (!view || !scene.items) return
    const token = epoch
    busy = true
    try {
      if (!view.ready()) throw new Error('Renderer not ready')
      const accepted = view.accept(scene.items, selection, scene.labels)
      if (epoch !== token) return
      if (!accepted) fatal('Renderer failed to draw')
      else publish({ ...state, selection, rejection: undefined })
    } catch (error) {
      if (epoch === token) publish({ ...state, rejection: String(error) })
    } finally {
      busy = false
    }
  }
  function dispatch(edit: Edit, owner?: symbol) {
    if (busy) return { ok: false, error: 'Reentrant edit' }
    busy = true
    try {
      const { nextState, ...result } = attempt(edit)
      if (nextState) publish(nextState, result.error ? owner : undefined)
      return result
    } finally {
      busy = false
    }
  }
  function attempt(edit: Edit): { ok: boolean, error?: string, nextState?: State } {
    const token = epoch
    const current = view
    const { scene, selection } = state
    let projecting = false
    try {
      if (!scene.collection || !current?.ready()) throw new Error('Renderer not ready')
      if (edit.kind === 'create' && edit.generation !== state.generation) throw new Error('Sample changed')
      const operation = edit.kind === 'create'
        ? { kind: 'add' as const, object: createObject(scene.collection, edit.draft) } : edit
      const collection = candidate(scene.collection, operation)
      if (epoch !== token || !current.ready()) throw new Error('Renderer changed')
      if (collection === scene.collection) {
        return { ok: true, nextState: state.rejection ? { ...state, rejection: undefined } : undefined }
      }
      const target = operation.kind === 'add'
        ? reduceSelection(empty, { id: collection.objects[collection.objects.length - 1].common.id }) : reconcile(collection, selection)
      projecting = true
      const next = Object.freeze({ sample: scene.sample, error: undefined, ...project(collection, state.showPins) })
      if (epoch !== token) throw new Error('Renderer changed')
      const accepted = current.accept(next.items, target, next.labels)
      if (!accepted && epoch === token) fatal('Renderer failed to draw')
      if (!accepted || epoch !== token) return { ok: false, error: state.fatal ?? 'Renderer changed' }
      return { ok: true, nextState: { ...state, scene: next, selection: target, dirty: true, rejection: undefined } }
    } catch (reason) {
      const prefix = edit.kind === 'update' && edit.context ? edit.context + ' — ' : ''
      const error = prefix + String(reason) + (projecting ? ' — Adjust the view and retry.' : '')
      const nextState = edit.kind !== 'create' && epoch === token && !state.fatal ? { ...state, rejection: error } : undefined
      return { ok: false, error, nextState }
    }
  }
  return {
    connect, disconnect, dispatch,
    setShowPins(showPins: boolean) {
      const { scene, selection } = state
      if (busy || state.fatal || showPins === state.showPins || !scene.collection || !view) return
      if (!view.ready() && (showPins || !state.status?.canHidePins)) return
      const token = epoch
      busy = true
      try {
        const labels = showPins ? pinLabels(scene.collection, scene.items) : Object.freeze([])
        const next = Object.freeze({ ...scene, labels })
        const accepted = view.accept(next.items, selection, next.labels)
        if (epoch !== token) return
        if (!accepted) fatal('Renderer failed to draw')
        else {
          const status = accepted === true ? state.status : accepted
          publish({ ...state, scene: next, showPins, status, pinError: undefined }, rejectionOwner)
        }
      } catch (reason) {
        if (epoch === token) publish({ ...state, pinError: String(reason) }, rejectionOwner)
      } finally {
        busy = false
      }
    },
    finishDraft() { if (!busy) finish?.() },
    bindDraft(callback: () => void) {
      finish = callback
      return () => { if (finish === callback) finish = undefined }
    },
    canEdit: () => !busy && !!view?.ready() && !state.fatal,
    dismiss(owner: symbol) {
      if (!busy && !state.fatal && owner === rejectionOwner) publish({ ...state, rejection: undefined })
    },
    snapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    select,
    fit() { if (!busy) view?.fit() },
    change(next: Sample, confirm: () => boolean) {
      if (busy || next === state.scene.sample) return
      finish?.()
      if (state.dirty && !confirm()) return
      disconnect()
      publish(initial(next, state.generation + 1, state.showPins))
    },
  }
}

export function toggleFlag(editor: ReturnType<typeof createEditor>, generation: number,
  target: Target, flag: 'Visible' | 'Locked') {
  const state = editor.snapshot()
  if (generation !== state.generation || !editor.canEdit()) return
  const row = state.scene.rows.find(item => same(item, target))
  if (!row) return
  const { id, layer, object: { common } } = row
  if (layer && flag === 'Locked' && common.locked) return
  const own = layer ?? common
  let operation: CollectionObjectOperation
  if (flag === 'Visible') {
    const visible = !own.visible
    operation = layer ? { kind: 'setPadstackLayerVisible', layerId: layer.id, visible } :
      { kind: 'setObjectVisible', visible }
  } else {
    const locked = !own.locked
    operation = layer ? { kind: 'setPadstackLayerLocked', layerId: layer.id, locked } :
      { kind: 'setObjectLocked', locked }
  }
  const context = [common.name, layer?.type, flag, layer?.id ?? id].filter(Boolean).join(' · ')
  return editor.dispatch({ kind: 'update', id, operation, context })
}
