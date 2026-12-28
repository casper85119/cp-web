import { decimal, isDecimalValue, type DecimalValue } from '@cp-web/shared'
import type { ArcComponent, LineComponent, Point2D } from './index.ts'

export type DShapeDirection = 'bottom' | 'right' | 'top' | 'left'
export type ShapeComponentKey = DShapeDirection | 'arc'
export type ShapeComponent = Readonly<{
  key: ShapeComponentKey
  geometry: LineComponent | ArcComponent
}>

export type RectangleParameters = Readonly<{ width: DecimalValue, height: DecimalValue }>
export type OblongParameters = RectangleParameters
export type CircleParameters = Readonly<{ radius: DecimalValue }>
export type DShapeParameters = RectangleParameters & Readonly<{ direction: DShapeDirection }>

type StandardShape<K, P> = Readonly<{ kind: K, parameters: P, components: readonly ShapeComponent[] }>
export type RectangleShape = StandardShape<'rectangle', RectangleParameters>
export type CircleShape = StandardShape<'circle', CircleParameters>
export type OblongShape = StandardShape<'oblong', OblongParameters>
export type DShape = StandardShape<'dShape', DShapeParameters>
export type Shape = RectangleShape | CircleShape | OblongShape | DShape

export type Transform2D = Readonly<{ position: Point2D, rotation: DecimalValue }>
export type PlacedShape = Readonly<{ shape: Shape, transform: Transform2D }>

function positive(value: DecimalValue) {
  if (!isDecimalValue(value)) throw new TypeError('Expected a decimal dimension')
  if (value.compare(decimal('0')) <= 0) throw new RangeError('Expected a positive dimension')
  return value
}

// Read each field once. Do not silently drop a direction or a second source of size.
export function shapeParameters(kind: 'circle', input: CircleParameters): CircleParameters
export function shapeParameters(kind: 'dShape', input: DShapeParameters): DShapeParameters
export function shapeParameters(kind: 'rectangle' | 'oblong', input: RectangleParameters): RectangleParameters
export function shapeParameters(kind: Shape['kind'], input: Shape['parameters']) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Expected parameters')
  const keys = kind === 'circle' ? ['radius'] : kind === 'dShape' ? ['width', 'height', 'direction'] : ['width', 'height']
  if (Reflect.ownKeys(input).length !== keys.length || !keys.every(key => Object.hasOwn(input, key))) {
    throw new TypeError('Unexpected shape parameters')
  }
  if (kind === 'circle' && 'radius' in input) return Object.freeze({ radius: positive(input.radius) })
  if (!('width' in input && 'height' in input)) throw new TypeError('Missing dimensions')
  const width = positive(input.width)
  const height = positive(input.height)
  if (kind === 'dShape' && 'direction' in input) {
    const direction = input.direction
    if (!['bottom', 'right', 'top', 'left'].includes(direction)) throw new TypeError('Invalid direction')
    return Object.freeze({ width, height, direction })
  }
  if (kind === 'oblong' && width.equals(height)) throw new RangeError('Oblong requires unequal dimensions')
  if (kind !== 'rectangle' && kind !== 'oblong') throw new TypeError('Invalid shape kind')
  return Object.freeze({ width, height })
}
