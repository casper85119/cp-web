import type { ObjectId, PadstackLayerId, ObjectKind, LayerType, ShapeComponent, Point2D } from '@cp-web/domain-model'
import type { BoundingBox2D } from '@cp-web/geometry-core'
import type { DecimalValue } from '@cp-web/shared'
import { grid, finite, screen, xy, type Camera, type XY } from './camera.ts'
export * from './camera.ts'
export * from './hit.ts'

export type PinLabel = Readonly<{ text: string, center: Point2D }>
export type Target = Readonly<{ id: ObjectId, layerId?: PadstackLayerId }>
export type Item = Target & Readonly<{
  kind: ObjectKind, type?: LayerType, components: readonly ShapeComponent[], bounds: BoundingBox2D
}>
const number = (d: DecimalValue) => d.toRendererNumber()
export function box(b: BoundingBox2D) {
  const left = number(b.minX), right = number(b.maxX), top = number(b.maxY), bottom = number(b.minY)
  if (finite(right - left) <= 0 || finite(top - bottom) <= 0) throw new RangeError('Collapsed world bounds')
  return { left, right, top, bottom }
}
export function points(g: ShapeComponent['geometry'], c: Camera): XY[] {
  const project = (p: Point2D) => screen(c, xy(number(p.x), number(p.y)))
  if (g.kind === 'line') {
    const a = project(g.start), b = project(g.end)
    if (a.x === b.x && a.y === b.y) throw new RangeError('Collapsed line')
    return [a, b]
  }
  const o = project(g.center), r = finite(number(g.radius) * c.scale)
  const start = number(g.startAngle) * Math.PI / 180, sweep = number(g.sweepAngle) * Math.PI / 180
  if (r <= 0 || !sweep || start + sweep === start) throw new RangeError('Collapsed arc')
  // 1 - cos(t/2) <= t²/8. Even small full circles get at least 16 segments.
  const count = Math.max(2, Math.ceil(Math.abs(sweep) * Math.max(8 / Math.PI, Math.sqrt(r) / 2)))
  if (count > 8192) throw new RangeError('Arc exceeds display budget')
  const full = g.sweepAngle.abs().toString() === '360'
  const path: XY[] = []
  for (let i = 0; i <= count; i++) {
    const angle = start + sweep * i / count
    const p = full && i === count ? path[0] : xy(o.x + r * Math.cos(angle), o.y - r * Math.sin(angle))
    const last = path.at(-1)
    if ((p.x === o.x && p.y === o.y) || (last?.x === p.x && last.y === p.y)) throw new RangeError('Collapsed arc sample')
    path.push(p)
  }
  return path
}
export function commands(items: readonly Item[], c: Camera, selection: readonly Target[] = []) {
  const normal = items.map(item => {
    const b = box(item.bounds)
    const lo = screen(c, xy(b.left, b.bottom)), hi = screen(c, xy(b.right, b.top))
    if (lo.x === hi.x || lo.y === hi.y) throw new RangeError('Collapsed screen bounds')
    const path = item.components.flatMap(({ geometry }, i) => points(geometry, c).slice(i ? 1 : 0))
    return { item, path, fill: item.kind === 'land' || item.kind === 'lead', highlight: false }
  })
  const overlay = normal.filter(({ item }) => selection.some(target => target.id === item.id &&
    (target.layerId === undefined || target.layerId === item.layerId)))
  return [...normal, ...overlay.map(cmd => ({ ...cmd, highlight: true, fill: false }))]
}

export type Status = { scale: number, cursor?: XY, limited: boolean, unavailable?: string, canHidePins?: boolean }

export function prepare(items: readonly Item[], camera: Camera, size: XY, selection: readonly Target[] = [], labels: readonly PinLabel[] = []) {
  if (!(size.x > 0 && size.y > 0)) throw new RangeError('Empty viewport')
  return {
    labels: labels.map(({ text, center }) => ({
      text, position: screen(camera, xy(number(center.x), number(center.y)))
    })),
    boxes: items.map(item => box(item.bounds)),
    lines: grid(camera, size),
    paths: commands(items, camera, selection),
  }
}
