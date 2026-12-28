import { arcComponent, lineComponent, type ArcComponent, type LineComponent } from '@cp-web/domain-model'

// Structural inputs can come from JavaScript. Use the domain factories to
// validate and snapshot them once before passing them to internal operations.
export function checkedLine(line: LineComponent) {
  if (line.kind !== 'line') throw new TypeError('Expected line')
  return lineComponent(line.start, line.end)
}

export function checkedArc(arc: ArcComponent) {
  if (arc.kind !== 'arc') throw new TypeError('Expected arc')
  return arcComponent(arc.center, arc.radius, arc.startAngle, arc.sweepAngle)
}
