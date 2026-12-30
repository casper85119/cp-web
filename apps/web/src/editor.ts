import {
  addCollectionObject, removeCollectionObject, updateCollectionObject,
  findCollectionObject, type CollectionObjectOperation,
} from '@cp-web/application-core'
import type { FootprintObject, ObjectCollection, ObjectId } from '@cp-web/domain-model'
import type { Item, Status, Target } from '@cp-web/renderer-2d'
import { loadSample, project } from './scene.ts'
import type { Sample } from './samples.ts'

type Edit =
  | { kind: 'add', object: FootprintObject }
  | { kind: 'remove', id: ObjectId }
  | { kind: 'update', id: ObjectId, operation: CollectionObjectOperation }

interface View {
  ready(): boolean
  accept(items: readonly Item[], target?: Target): boolean
  select(target?: Target): void
  fit(): void
  dispose(): void
}
type Connect = (items: readonly Item[], report: (status: Status) => void, fail: (reason: string) => void) => View

function candidate(collection: ObjectCollection, edit: Edit) {
  switch (edit.kind) {
    case 'add': return addCollectionObject(collection, edit.object)
    case 'remove': return removeCollectionObject(collection, edit.id)
    case 'update': return updateCollectionObject(collection, edit.id, edit.operation)
    default: throw new TypeError('Unknown edit')
  }
}

function reconcile(collection: ObjectCollection, target?: Target) {
  if (!target) return
  const object = findCollectionObject(collection, target.id)
  if (!object) return
  if (object.kind === 'land' && target.layerId && object.layers.some(l => l.id === target.layerId)) {
    return Object.freeze({ id: object.common.id, layerId: target.layerId })
  }
  return Object.freeze({ id: object.common.id })
}

type State = Readonly<{
  scene: ReturnType<typeof loadSample>
  dirty: boolean
  selection?: Target
  status?: Status
  fatal?: string
  rejection?: string
  generation: number
}>
function initial(sample: Sample, generation: number): State {
  return Object.freeze({ scene: loadSample(sample), dirty: false, generation })
}

export function createEditor(sample: Sample) {
  let state = initial(sample, 0)
  let view: View | undefined
  let epoch = 0
  let busy = false
  const listeners = new Set<() => void>()
  function publish(next: State) {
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
    const { items } = state.scene
    if (!items || state.fatal) return
    try {
      const mount = await load()
      if (epoch !== token) return
      const current = mount(items, status => {
        if (epoch === token) publish({ ...state, status })
      }, message => {
        if (epoch === token) fatal(message)
      })
      if (epoch !== token) return current.dispose()
      view = current
      current.select(state.selection)
    } catch (error) {
      if (epoch === token) fatal(String(error))
    }
  }
  function dispatch(edit: Edit) {
    if (busy) return { ok: false, error: 'Reentrant edit' }
    busy = true
    try {
      const { nextState, ...result } = attempt(edit)
      if (nextState) publish(nextState)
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
      const collection = candidate(scene.collection, edit)
      if (epoch !== token || !current.ready()) throw new Error('Renderer changed')
      if (collection === scene.collection) {
        return { ok: true, nextState: state.rejection ? { ...state, rejection: undefined } : undefined }
      }
      const target = reconcile(collection, selection)
      projecting = true
      const next = Object.freeze({ sample: scene.sample, error: undefined, ...project(collection) })
      if (epoch !== token) throw new Error('Renderer changed')
      const accepted = current.accept(next.items, target)
      if (!accepted && epoch === token) fatal('Renderer failed to draw')
      if (!accepted || epoch !== token) return { ok: false, error: state.fatal ?? 'Renderer changed' }
      return { ok: true, nextState: { ...state, scene: next, selection: target, dirty: true, rejection: undefined } }
    } catch (reason) {
      const error = String(reason) + (projecting ? ' — Adjust the view and retry.' : '')
      const nextState = epoch === token && !state.fatal ? { ...state, rejection: error } : undefined
      return { ok: false, error, nextState }
    }
  }
  return {
    connect, disconnect, dispatch,
    snapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    select(target: Target) {
      if (busy || !state.scene.collection) return
      const selection = reconcile(state.scene.collection, target)
      view?.select(selection)
      publish({ ...state, selection })
    },
    fit() { if (!busy) view?.fit() },
    change(next: Sample, confirm: () => boolean) {
      if (busy || next === state.scene.sample || (state.dirty && !confirm())) return
      disconnect()
      publish(initial(next, state.generation + 1))
    },
  }
}
