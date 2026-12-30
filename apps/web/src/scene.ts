import { type ObjectCollection, type FootprintObject, type PadstackLayer, type Transform2D } from '@cp-web/domain-model'
import { worldComponents, shapeWorldBounds } from '@cp-web/geometry-core'
import {
  assertObjectCollection, getPadstackLayerWorldComponents, getPadstackLayerWorldBounds,
  isPadstackLayerEffectivelyVisible, isPadstackLayerEffectivelyLocked
} from '@cp-web/application-core'
import { box, type Item, type Target } from '@cp-web/renderer-2d'
import { build, type Sample } from './samples.ts'

export type Row = Target & { object: FootprintObject, layer?: PadstackLayer, visible: boolean, locked: boolean, primary?: boolean }
export function rowKey({ id, layerId }: Target) {
  return layerId === undefined ? 'object:' + id : 'layer:' + id + ':' + layerId
}

export function project(collection: ObjectCollection) {
  assertObjectCollection(collection)
  const rows: Row[] = [], items: Item[] = []
  for (const object of collection.objects) {
    const { kind, common: { id, visible, locked } } = object
    rows.push({ object, id, visible, locked })
    if (kind === 'land') {
      for (const layer of object.layers) {
        const layerId = layer.id
        const show = isPadstackLayerEffectivelyVisible(object, layerId)
        rows.push({
          object, id, layer, layerId, primary: layerId === object.primaryLayerId,
          visible: show, locked: isPadstackLayerEffectivelyLocked(object, layerId)
        })
        if (show) items.push({
          kind, id, layerId, type: layer.type, components: getPadstackLayerWorldComponents(object, layerId),
          bounds: getPadstackLayerWorldBounds(object, layerId)
        })
      }
    } else if (visible) {
      items.push({ kind, id, components: worldComponents(object.placedShape), bounds: shapeWorldBounds(object.placedShape) })
    }
  }
  const order = { board: 0, outline: 1, land: 2, lead: 3 }
  items.sort((a, b) => order[a.kind] - order[b.kind])
  items.forEach(item => box(item.bounds))
  rows.forEach(Object.freeze)
  items.forEach(Object.freeze)
  return { collection, rows: Object.freeze(rows), items: Object.freeze(items) }
}
export function loadSample(sample: Sample) {
  try { return Object.freeze({ sample, error: undefined, ...project(build(sample)) }) }
  catch (error) { return Object.freeze({ sample, error: String(error), rows: Object.freeze([]), items: undefined, collection: undefined }) }
}
function position(t: Transform2D, label: string) {
  return { [label + ' X']: t.position.x.toString(), [label + ' Y']: t.position.y.toString(), [label + ' rotation']: t.rotation.toString() + '°' }
}
export function properties({ object: o, layer, visible, locked, primary }: Row): Record<string, string | boolean | number> {
  const { common } = o
  if (!layer && o.kind === 'land') return {
    Type: o.kind, Name: common.name, ID: common.id, 'Pin number': o.pinNumber,
    Visible: common.visible, Locked: common.locked, ...position(o.transform, 'World'), 'Primary layer': o.primaryLayerId, Layers: o.layers.length
  }
  const placed = layer?.placedShape ?? (o.kind === 'land' ? undefined : o.placedShape)
  if (!placed) throw new Error('Missing shape')
  const details: Record<string, string | number | boolean> = layer ? {
    Type: layer.type, ID: layer.id, Parent: common.name, 'Parent ID': common.id, Primary: !!primary,
    Visible: layer.visible, Locked: layer.locked, 'Effective visible': visible, 'Effective locked': locked
  } :
    { Type: o.kind, Name: common.name, ID: common.id, Visible: visible, Locked: locked, ...(o.kind === 'lead' ? { 'Pin number': o.pinNumber } : {}) }
  return {
    ...details, ...position(placed.transform, layer ? 'Local' : 'World'), Shape: placed.shape.kind,
    ...Object.fromEntries(Object.entries(placed.shape.parameters).map(([k, v]) => [k, v.toString()]))
  }
}
