import { normalizeAngle } from '@cp-web/geometry-core'
import { decimal } from '@cp-web/shared'
import { convertLength } from '@cp-web/domain-model'

export const result = convertLength(normalizeAngle(decimal('361')), 'inch', 'mm').toString()
