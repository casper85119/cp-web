import { decimal } from '@cp-web/shared'
import { convertLength } from '@cp-web/domain-model'

export const result = convertLength(decimal('1'), 'inch', 'mm').toString()
