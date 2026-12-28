import { normalizeAngle, createRectangle, localBounds, width } from '@cp-web/geometry-core'
import { decimal } from '@cp-web/shared'
import { convertLength } from '@cp-web/domain-model'

const rectangle = createRectangle({ width: normalizeAngle(decimal('361')), height: decimal('2') })
export const result = convertLength(width(localBounds(rectangle)), 'inch', 'mm').toString()
