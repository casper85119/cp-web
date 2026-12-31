import { parseDecimalInput } from '@cp-web/shared'
import {
  createObjectId, createPadstackLayerId, generateDefaultObjectName, point2D,
  type DShapeDirection, type LayerType, type ObjectCollection, type ObjectKind, type Shape,
} from '@cp-web/domain-model'
import { createRectangle, createCircle, createOblong, createDShape, placeShape, transform2D } from '@cp-web/geometry-core'
import { createOutline, createLead, createLand, createBoard, createPadstackLayer } from '@cp-web/application-core'
import { environment } from './samples.ts'

export interface CreateDraft {
  kind: ObjectKind
  shape: Shape['kind']
  direction: DShapeDirection
  layer: LayerType
  width: string
  height: string
  radius: string
  x: string
  y: string
  rotation: string
  pinNumber: string
}

export const defaults: Readonly<CreateDraft> = Object.freeze({
  kind: 'outline', shape: 'rectangle', direction: 'right', layer: 'Top',
  width: '2', height: '1', radius: '1', x: '0', y: '0', rotation: '0', pinNumber: '',
})

function parse(label: string, text: string) {
  try {
    return parseDecimalInput(text, environment.decimalPlaces).value
  } catch (reason) {
    const message = label + ' — ' + String(reason)
    if (reason instanceof TypeError) throw new TypeError(message, { cause: reason })
    if (reason instanceof RangeError) throw new RangeError(message, { cause: reason })
    throw reason
  }
}

function createShape(draft: CreateDraft) {
  if (draft.shape === 'circle') return createCircle({ radius: parse('Radius', draft.radius) })
  const size = { width: parse('Width', draft.width), height: parse('Height', draft.height) }
  switch (draft.shape) {
    case 'rectangle': return createRectangle(size)
    case 'oblong': return createOblong(size)
    case 'dShape': return createDShape({ ...size, direction: draft.direction })
    default: throw new TypeError('Invalid shape type')
  }
}

function uuid() {
  if (!globalThis.crypto?.randomUUID) throw new Error('Secure UUID generation is unavailable')
  return crypto.randomUUID()
}

export function createObject(collection: ObjectCollection, draft: CreateDraft) {
  const shape = createShape(draft)
  const transform = transform2D(point2D(parse('X', draft.x), parse('Y', draft.y)), parse('Rotation', draft.rotation))
  const names = collection.objects.filter(o => o.kind === draft.kind).map(o => o.common.name)
  const name = generateDefaultObjectName(shape.kind, names)
  const id = createObjectId(uuid())
  if (draft.kind === 'land') {
    const primary = createPadstackLayer({ id: createPadstackLayerId(uuid()), type: draft.layer, shape })
    return createLand({ id, name, transform, layers: [primary], pinNumber: draft.pinNumber })
  }
  const input = { id, name, placedShape: placeShape(shape, transform) }
  switch (draft.kind) {
    case 'outline': return createOutline(input)
    case 'lead': return createLead({ ...input, pinNumber: draft.pinNumber })
    case 'board': return createBoard(input)
    default: throw new TypeError('Invalid object type')
  }
}
