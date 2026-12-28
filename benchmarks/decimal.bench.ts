import Decimal from 'decimal.js'
import { test, describe } from 'vitest'

// Keep results observable and use the same loop harness for each backend.
let sink: unknown
const inputs = ['12.3456', '7.8912', '0.375', '1.2345']
const options = { warmupTime: 100, time: 300, iterations: 50 }
function measure(name: string, operation: (i: number) => unknown) {
  let i = 0
  test(name, async ({ bench }) => {
    const batch = new Array<unknown>(64)
    const result = await bench(name, () => {
      for (let k = 0; k < batch.length; k++) batch[k] = operation(i++ & 3)
      sink = batch
    }).run(options)
    const ns = result.latency.mean * 1e6 / batch.length
    console.log('metric', name, ns, 'ns/op', 1e9 / ns, 'ops/s')
  })
}

describe('number', () => {
  const x = inputs.map(Number)
  const y = 3.25
  const c = Math.cos(0.375), s = Math.sin(0.375)
  measure('parse', i => Number(inputs[i]))
  measure('add', i => x[i] + y)
  measure('sub', i => x[i] - y)
  measure('mul', i => x[i] * y)
  measure('div', i => x[i] / y)
  measure('sqrt', i => Math.sqrt(x[i]))
  measure('sin', i => Math.sin(x[i]))
  measure('rotate', i => [x[i] * c - y * s, x[i] * s + y * c])
})

for (const precision of [20, 30, 40, 50]) {
  describe('P' + precision, () => {
    const D = Decimal.clone({ precision, rounding: Decimal.ROUND_HALF_EVEN })
    const x = inputs.map(v => new D(v))
    const y = new D('3.25')
    const c = D.cos('0.375'), s = D.sin('0.375')
    measure('parse', i => new D(inputs[i]))
    measure('add', i => x[i].plus(y))
    measure('sub', i => x[i].minus(y))
    measure('mul', i => x[i].times(y))
    measure('div', i => x[i].div(y))
    measure('sqrt', i => x[i].sqrt())
    measure('sin', i => x[i].sin())
    measure('rotate', i => [x[i].mul(c).sub(y.mul(s)), x[i].mul(s).add(y.mul(c))])
  })
}

export { sink }
