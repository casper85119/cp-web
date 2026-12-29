import type { FootprintObject, Land, StandardObject } from '@cp-web/domain-model'

const entities = new WeakSet<FootprintObject>()

// Package internal. Only complete, validated candidates reach this point.
export function register<T extends FootprintObject>(entity: T): T {
  Object.freeze(entity)
  entities.add(entity)
  return entity
}

function isRegistered(value: unknown): value is FootprintObject {
  return entities.has(value as FootprintObject)
}

export function assertFootprintObject(value: unknown): asserts value is FootprintObject {
  if (!isRegistered(value)) throw new TypeError('Expected a registered standard object or land')
}

export function assertStandardObject(value: unknown): asserts value is StandardObject {
  if (!isRegistered(value) || value.kind === 'land') {
    throw new TypeError('Expected a registered standard object')
  }
}

export function assertLand(value: unknown): asserts value is Land {
  assertFootprintObject(value)
  if (value.kind !== 'land') throw new TypeError('Expected a land')
}
