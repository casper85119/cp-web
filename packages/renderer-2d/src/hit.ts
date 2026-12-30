import { finite, type XY } from './camera.ts'
import type { Target } from './index.ts'

export type Modifiers = Readonly<{ shiftKey: boolean, ctrlKey: boolean, altKey: boolean, metaKey: boolean }>
export type BoxResult = { kind: 'box', window: boolean, tests: readonly { target: Target, match: boolean }[] }
type Invalid = { kind: 'invalid', reason?: string }
type PointResult = { kind: 'hit', target: Target } | { kind: 'miss' } | Invalid
export type PickResult = BoxResult | PointResult
export type PickHandler = (result: PickResult, keys: Modifiers, current: () => boolean) => void
type Path = { path: readonly XY[], fill: boolean, highlight: boolean, item: Target }

// Every finite binary64 CSS coordinate is an integer multiple of 2^-1074.
// Use that common unit only after broad-phase pruning. Dot/cross products
// then remain exact even for subnormal edges and opposite extreme endpoints.
function units(value: number) {
  const bits = new DataView(new ArrayBuffer(8))
  bits.setFloat64(0, Math.abs(value))
  const exponent = bits.getUint16(0) >> 4
  const fraction = bits.getBigUint64(0) & ((1n << 52n) - 1n)
  const magnitude = exponent ? ((1n << 52n) + fraction) << BigInt(exponent - 1) : fraction
  return value < 0 ? -magnitude : magnitude
}
const tolerance = 5
const squared = units(tolerance) ** 2n

function matches({ path, fill }: Path, p: XY) {
  if (!path.length) throw new RangeError('Empty path')
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
  for (const { x, y } of path) {
    left = Math.min(left, finite(x))
    right = Math.max(right, x)
    top = Math.min(top, finite(y))
    bottom = Math.max(bottom, y)
  }
  if (p.x < left - tolerance || p.x > right + tolerance ||
      p.y < top - tolerance || p.y > bottom + tolerance) return false

  const x = units(p.x), y = units(p.y)
  const last = path[path.length - 1]
  let ax = units(last.x) - x, ay = units(last.y) - y
  let inside = false
  for (const vertex of path) {
    const bx = units(vertex.x) - x, by = units(vertex.y) - y
    // Each endpoint is visited once, including zero-length edges.
    if (bx * bx + by * by <= squared) return true
    const dx = bx - ax, dy = by - ay
    const cross = ax * by - ay * bx
    if (ax * dx + ay * dy < 0n && bx * dx + by * dy > 0n &&
        cross * cross <= squared * (dx * dx + dy * dy)) return true
    // Half-open ray crossings avoid counting shared vertices twice.
    if (fill && (ay > 0n) !== (by > 0n) && (cross > 0n) === (dy > 0n)) inside = !inside
    ax = bx
    ay = by
  }
  return inside
}

export function hitTest(paths: readonly Path[], point: XY): PointResult {
  try {
    finite(point.x)
    finite(point.y)
    for (let i = paths.length - 1; i >= 0; i--) {
      const command = paths[i]
      if (!command.highlight && matches(command, point)) return { kind: 'hit', target: command.item }
    }
    return { kind: 'miss' }
  } catch (error) {
    if (error instanceof RangeError) return { kind: 'invalid', reason: String(error) }
    throw error
  }
}

// Segment vs rectangle separating axes: X, Y and the segment normal.
// Exact signed areas also give the half-open ray test at the top-left corner.
function crosses({ path, fill }: Path, left: number, top: number, right: number, bottom: number) {
  const x = units(left), y = units(top), w = units(right) - x, h = units(bottom) - y
  let a = path[path.length - 1], inside = false
  for (const b of path) {
    if (Math.max(a.x, b.x) >= left && Math.min(a.x, b.x) <= right &&
        Math.max(a.y, b.y) >= top && Math.min(a.y, b.y) <= bottom) {
      const ax = units(a.x) - x, ay = units(a.y) - y
      const dx = units(b.x) - x - ax, dy = units(b.y) - y - ay
      const area = ax * dy - ay * dx
      const horizontal = -dy * w, vertical = dx * h
      const min = area + (horizontal < 0n ? horizontal : 0n) + (vertical < 0n ? vertical : 0n)
      const max = area + (horizontal > 0n ? horizontal : 0n) + (vertical > 0n ? vertical : 0n)
      if (min <= 0n && max >= 0n) return true
    }
    if (fill && (a.y > top) !== (b.y > top)) {
      const area = (units(a.x) - x) * (units(b.y) - y) - (units(a.y) - y) * (units(b.x) - x)
      if ((area > 0n) === (b.y > a.y)) inside = !inside
    }
    a = b
  }
  return inside
}

export function boxTest(paths: readonly Path[], start: XY, end: XY): BoxResult | Invalid {
  try {
    const left = finite(Math.min(start.x, end.x)), right = finite(Math.max(start.x, end.x))
    const top = finite(Math.min(start.y, end.y)), bottom = finite(Math.max(start.y, end.y))
    if (left === right || top === bottom) return { kind: 'invalid' }
    const window = end.x > start.x
    const tests = []
    for (const command of paths) {
      if (command.highlight) continue
      const { path, item } = command
      if (!path.length) throw new RangeError('Empty path')
      let contained = true
      for (const point of path) {
        const x = finite(point.x), y = finite(point.y)
        if (x < left || x > right || y < top || y > bottom) contained = false
      }
      tests.push({ target: item, match: contained || (!window && crosses(command, left, top, right, bottom)) })
    }
    return { kind: 'box', window, tests }
  } catch (error) {
    if (error instanceof RangeError) return { kind: 'invalid', reason: String(error) }
    throw error
  }
}
