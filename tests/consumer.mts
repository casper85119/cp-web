import { normalizeAngle, createRectangle, localBounds, width } from '@cp-web/geometry-core'
import { decimal } from '@cp-web/shared'
import {
  convertLength, createObjectCommonFields, createObjectId, generateDefaultObjectName,
} from '@cp-web/domain-model'

const rectangle = createRectangle({ width: normalizeAngle(decimal('361')), height: decimal('2') })
const fields = createObjectCommonFields({
  id: createObjectId('550E8400-E29B-41D4-A716-446655440000'),
  name: generateDefaultObjectName(rectangle.kind, []),
})
if (fields.name !== 'Rectangle_1') throw new Error('Unexpected default name')
export const result = convertLength(width(localBounds(rectangle)), 'inch', 'mm').toString()
