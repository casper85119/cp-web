import Decimal from 'decimal.js'
import { expect, test } from 'vitest'

type Ops<T> = {
  read: (v: string) => T
  add: (a: T, b: T) => T
  sub: (a: T, b: T) => T
  mul: (a: T, b: T) => T
  div: (a: T, b: T) => T
  sin: (a: T) => T
  cos: (a: T) => T
}

const Ref = Decimal.clone({ precision: 80 })
function drift<T extends number | Decimal>(p: number, ops: Ops<T>) {
  const { read, add, sub, mul, div, sin, cos } = ops
  const step = read('0.1'), factor = read('1.00037'), inch = read('25.4')
  const c = cos(read('0.375')), s = sin(read('0.375'))
  let a = read('3'), m = a, u = a, x = a, y = read('4')
  const checkpoints = [100, 1000, 10000]
  function error(v: T, target: number) {
    // Subtract before conversion to avoid decimal formatting of binary64 inputs.
    return new Ref(typeof v === 'number' ? v - target : v.sub(target).toString()).abs()
  }
  for (let n = 1; n <= 10000; n++) {
    a = add(a, step)
    m = mul(m, factor)
    u = mul(div(u, inch), inch)
    const rx = sub(mul(x, c), mul(y, s))
    const ry = add(mul(x, s), mul(y, c))
    x = rx
    y = ry
    if (!checkpoints.includes(n)) continue
    let sum = a, product = m, bx = x, by = y
    for (let j = 0; j < n; j++) {
      sum = sub(sum, step)
      product = div(product, factor)
      const previousX = bx
      bx = add(mul(bx, c), mul(by, s))
      by = sub(mul(by, c), mul(previousX, s))
    }
    const errors = [
      error(sum, 3), error(product, 3), error(u, 3),
      error(bx, 3).pow(2).add(error(by, 4).pow(2)).sqrt(),
    ]
    const metrics = errors.map((e, i) => {
      // Fixture-specific regression bounds, not product tolerances.
      expect(e.lte(p ? '1e' + (8 - p) : '1e-9')).toBe(true)
      return [e, e.div(i === 3 ? 5 : 3)].map(v => v.toSD(3).toString()).join('/')
    })
    console.log('drift', p || 'number', n, ...metrics)
  }
}

test('binary64 drift', () => {
  drift<number>(0, {
    read: Number, add: (a, b) => a + b, sub: (a, b) => a - b,
    mul: (a, b) => a * b, div: (a, b) => a / b, sin: Math.sin, cos: Math.cos,
  })
})

for (const p of [20, 30, 40, 50]) {
  test('decimal drift P' + p, () => {
    const D = Decimal.clone({ precision: p, rounding: Decimal.ROUND_HALF_EVEN })
    drift<Decimal>(p, {
      read: v => new D(v), add: (a, b) => a.add(b), sub: (a, b) => a.sub(b),
      mul: (a, b) => a.mul(b), div: (a, b) => a.div(b), sin: a => a.sin(), cos: a => a.cos(),
    })
  })
}
