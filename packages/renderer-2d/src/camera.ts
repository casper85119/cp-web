export type XY = Readonly<{ x: number, y: number }>
export type Camera = XY & { readonly scale: number }
export type Box = { left: number, right: number, bottom: number, top: number }

export function finite(value: number) {
  if (!Number.isFinite(value)) throw new RangeError('Non-finite display value')
  return value
}
export function xy(x: number, y: number) {
  return { x: finite(x), y: finite(y) }
}
function scale(c: Camera) {
  if (finite(c.scale) <= 0) throw new RangeError('Invalid scale')
  return c.scale
}
const clamp = (s: number) => Math.max(0.01, Math.min(100000, finite(s)))
export const screen = (c: Camera, p: XY) => xy(c.x + p.x * scale(c), c.y - p.y * c.scale)
export const world = (c: Camera, p: XY) => xy((p.x - c.x) / scale(c), (c.y - p.y) / c.scale)
export const pan = (c: Camera, dx: number, dy: number) => ({ ...xy(c.x + dx, c.y + dy), scale: scale(c) })
function anchor(pos: XY, p: XY, s: number) {
  return { ...xy(pos.x - p.x * s, pos.y + p.y * s), scale: s }
}
export function zoom(c: Camera, p: XY, delta: number, mode: number, height: number) {
  const pixels = finite(delta * (mode === 1 ? 16 : mode === 2 ? height : 1))
  const factor = Math.exp(Math.max(-20, Math.min(20, -0.0015 * pixels)))
  return anchor(p, world(c, p), clamp(c.scale * factor))
}
export const center = (size: XY) => xy(size.x / 2, size.y / 2)
export function resize(c: Camera, old: XY, size: XY) {
  return anchor(center(size), world(c, center(old)), c.scale)
}
export function fit(size: XY, boxes: readonly Box[]) {
  const target = center(size)
  if (size.x <= 0 || size.y <= 0) return
  if (!boxes.length) return { camera: { ...target, scale: 40 }, limited: false }
  const b = boxes.reduce((a, v) => ({
    left: Math.min(a.left, v.left), right: Math.max(a.right, v.right),
    bottom: Math.min(a.bottom, v.bottom), top: Math.max(a.top, v.top),
  }))
  const w = finite(b.right - b.left), h = finite(b.top - b.bottom)
  if (w <= 0 || h <= 0) throw new RangeError('Collapsed bounds')
  const padding = Math.min(size.x, size.y) > 48 ? 24 : Math.min(size.x, size.y) / 4
  const requested = Math.min((size.x - 2 * padding) / w, (size.y - 2 * padding) / h)
  return { camera: anchor(target, xy(b.left + w / 2, b.bottom + h / 2), clamp(requested)), limited: requested < 0.01 }
}
export function grid(c: Camera, size: XY) {
  const minimum = Math.max(40, finite(size.x) / 511, finite(size.y) / 511) / scale(c)
  const decade = 10 ** Math.floor(Math.log10(minimum))
  const step = [1, 2, 5, 10].map(k => k * decade).find(n => n >= minimum)
  if (!step || !Number.isFinite(step)) throw new RangeError('Grid range')
  const pitch = finite(step * c.scale)
  function lines(offset: number, length: number) {
    const first = Math.ceil(-offset / pitch)
    const last = Math.floor((length - offset) / pitch)
    if (![first, last].every(Number.isSafeInteger) || last - first >= 512) throw new RangeError('Unsafe grid')
    return Array.from({ length: last - first + 1 }, (_, i) => finite(offset + (first + i) * pitch))
  }
  return { step, x: lines(c.x, size.x), y: lines(c.y, size.y) }
}
