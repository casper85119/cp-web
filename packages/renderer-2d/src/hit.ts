import { finite, type XY } from './camera.ts'
import type { Target } from './index.ts'

export type Modifiers = Readonly<{ shiftKey: boolean, ctrlKey: boolean, altKey: boolean, metaKey: boolean }>
export type PickResult = { kind: 'hit', target: Target } | { kind: 'miss' } | { kind: 'invalid' }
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

export function hitTest(paths: readonly Path[], point: XY): PickResult {
  try {
    finite(point.x)
    finite(point.y)
    for (let i = paths.length - 1; i >= 0; i--) {
      const command = paths[i]
      if (!command.highlight && matches(command, point)) return { kind: 'hit', target: command.item }
    }
    return { kind: 'miss' }
  } catch (error) {
    if (error instanceof RangeError) return { kind: 'invalid' }
    throw error
  }
}
