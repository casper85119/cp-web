import Decimal from 'decimal.js'
import { describe, expect, test } from 'vitest'

const exact = '12.1234567890123456789'
const piRef = '3.141592653589793238462643383279502884197169399375105820974944592307816'
const root = '1.41421356237309504880168872420969807856967187537694807317667973799'
const Ref = Decimal.clone({ precision: 70 })

test('NUM: exact decimal inputs, comparison and exceptional values', () => {
  const D = Decimal.clone({ precision: 40 })
  expect(0.1 + 0.2).not.toBe(0.3)
  expect(D.add('0.1', '0.2').eq('0.3')).toBe(true)
  expect(D.sub('-3', '2').mul('-4').div('5').eq(4)).toBe(true)
  expect(D.mul('1e-800', '1e800').eq(1)).toBe(true)
  expect(new D('-0').eq('0')).toBe(true)
  expect(new D('-1').cmp('0')).toBe(-1)
  expect(new D(exact).gt('12.1234567890123456788')).toBe(true)
  expect(new D('NaN').eq('NaN')).toBe(false)
  expect(D.div(0, 0).isNaN()).toBe(true)
  expect(D.div(1, 0).toString()).toBe('Infinity')
  expect(new D('-Infinity').isFinite()).toBe(false)
  expect(() => new D('invalid')).toThrow()
  expect(D.sqrt('-1').isNaN()).toBe(true)
})

test('SER: retain display and SPEC lexemes separately', () => {
  const D = Decimal.clone({ precision: 40 })
  const display = ['0.20', '5.00']
  const source = { raw: '0.123450', unit: 'inch' }
  const values = [exact, ...display].map(s => new D(s).toString())
  expect(values).toEqual([exact, '0.2', '5'])
  const json = JSON.stringify({ values, display, source })
  const data = JSON.parse(json)
  expect(data).toEqual({ values, display, source })
  expect(new D(data.values[0]).eq(exact)).toBe(true)
  expect(new D(data.source.raw).mul('25.4').toString()).toBe('3.13563')
  expect(data.source).toEqual(source)
})

test('renderer: loss, overflow and underflow are confined to projection', () => {
  const D = Decimal.clone({ precision: 40 })
  const value = new D(exact)
  expect(new D(value.toNumber()).eq(value)).toBe(false)
  expect(value.toString()).toBe(exact)
  expect(new D('1e400').toNumber()).toBe(Infinity)
  expect(new D('1e-400').toNumber()).toBe(0)
})

test('π constant has a finite precision limit', () => {
  const D = Decimal.clone({ precision: 1100 })
  expect(() => D.acos(-1)).toThrow(/Precision limit/)
})

for (const p of [20, 30, 40, 50]) {
  describe('P' + p, () => {
    const D = Decimal.clone({ precision: p, rounding: Decimal.ROUND_HALF_EVEN })
    const pi = D.acos(-1)
    const rad = (degrees: string) => pi.mul(degrees).div(180)
    const deg = (radians: Decimal) => radians.mul(180).div(pi)
    // Absolute bounds for these fixtures only. Reference arithmetic has guard digits.
    function near(value: Decimal, expected: Decimal.Value, guard = 3) {
      expect(value.isFinite()).toBe(true)
      expect(new Ref(value.toString()).sub(expected).abs().lte('1e' + (guard - p))).toBe(true)
    }

    test('significant digits, recurring fractions and cancellation', () => {
      const third = D.div(1, 3), seventh = D.div(1, 7)
      expect(third.toString()).toBe('0.' + '3'.repeat(p))
      near(seventh, '0.' + '142857'.repeat(11), 0)
      expect(D.div(1, 8).mul(8).eq(1)).toBe(true)
      near(D.sqrt(2), root, 1)
      const residual = D.add('1e20', '1e-15').sub('1e20')
      expect(residual.eq(p < 36 ? 0 : '1e-15')).toBe(true)
      expect(third.mul(3).eq('0.' + '9'.repeat(p))).toBe(true)
      console.log('precision', p, 'sqrt error', new Ref(D.sqrt(2).toString()).sub(root).abs().toString())
    })

    test('ENV-003: all directed conversions and round trips', () => {
      // mm, inch, mil, μm, cm. Independent integer counts in nm.
      const mm = ['1', '25.4', '0.0254', '0.001', '10']
      const nm = [1000000, 25400000, 25400, 1000, 10000000]
      const convert = (v: Decimal, a: number, b: number) => v.mul(mm[a]).div(mm[b])
      let max = new D(0)
      for (const [a, from] of nm.entries()) {
        for (const [b, to] of nm.entries()) {
          const v = new D('12.3456')
          const out = convert(v, a, b)
          const target = BigInt(123456) * BigInt(from)
          const denominator = BigInt(10000) * BigInt(to)
          const scaled = target * 10n ** 60n
          const ref = new Ref((scaled / denominator).toString() + 'e-60')
          if (scaled % denominator === 0n) expect(out.eq(ref)).toBe(true)
          else near(out, ref, 6)
          const back = convert(out, b, a)
          near(back, v)
          max = D.max(max, back.sub(v).abs())
        }
      }
      console.log('unit max', p, max.toString())
    })

    test('DIM-003: auxiliary display only, including signed ties', () => {
      for (const [text, expected] of Object.entries({
        '5.00': '0.1969', '25.4': '1.0000', '12.7': '0.5000', '0.0127': '0.0005',
      })) {
        const main = new D(text)
        expect(main.div('25.4').toFixed(4, D.ROUND_HALF_UP)).toBe(expected)
        expect(main.eq(text)).toBe(true)
      }
      for (const sign of ['', '-']) {
        for (let dp = 0; dp <= 4; dp++) {
          const prefix = sign + '2.' + '4'.repeat(dp)
          const up = dp ? sign + '2.' + '4'.repeat(dp - 1) + '5' : sign + '3'
          const down = dp ? prefix : sign + '2'
          for (const tail of ['499', '500', '501']) {
            expect(new D(prefix + tail).toFixed(dp, D.ROUND_HALF_UP)).toBe(tail === '499' ? down : up)
          }
        }
      }
      expect(new D('2.5').toFixed(0)).toBe('2')
    })

    test('GEO-005: trigonometry, quadrants and singularities', () => {
      near(pi, piRef, 1)
      const halfRoot = new Ref(root).div(2)
      const cos30 = '0.866025403784438646763723170752936183471402626905190314027903'
      const cases: [string, Decimal.Value, Decimal.Value][] = [
        ['0', 0, 1], ['30', '0.5', cos30], ['45', halfRoot, halfRoot],
        ['90', 1, 0], ['180', 0, -1], ['270', -1, 0], ['360', 0, 1], ['-90', -1, 0],
      ]
      for (const [angle, sin, cos] of cases) {
        const r = rad(angle)
        near(r.sin(), sin)
        near(r.cos(), cos)
        near(deg(r), angle, 5)
        if (cos === 0) {
          // Undefined mathematically. A rounded radian argument misses the pole.
          expect(r.tan().abs().gt('1e10')).toBe(true)
          console.log('pole', p, angle, r.tan().toString())
        } else near(r.tan(), new Ref(sin).div(cos))
      }
      near(deg(D.asin('0.5')), 30, 5)
      near(deg(D.acos('0.5')), 60, 5)
      near(deg(D.atan(1)), 45, 5)
      near(deg(D.atan2(-1, -1)), -135, 5)
      expect(D.asin(2).isNaN()).toBe(true)
      // cot(x) = 1/x - x/3 - x³/45 - 2x⁵/945 ... for x = π/180000.
      const x = new Ref(piRef).div(180000)
      const cot = x.pow(-1).sub(x.div(3)).sub(x.pow(3).div(45)).sub(x.pow(5).mul(2).div(945))
        .sub(x.pow(7).div(4725)).sub(x.pow(9).mul(2).div(93555))
      near(rad('89.999').tan(), cot, 12)
      near(rad('90.001').tan(), cot.neg(), 12)
    })

    test('GEO-001/005/006: distance, vector, rotation and signed arcs', () => {
      const length = (x: Decimal, y: Decimal) => x.mul(x).add(y.mul(y)).sqrt()
      expect(length(new D(3), new D(-4)).eq(5)).toBe(true)
      expect(length(D.sub(8, -1), D.sub(-7, 5)).eq(15)).toBe(true)
      for (const direction of [-1, 1]) {
        const r = rad(String(direction * 90))
        near(r.cos().mul(3).sub(r.sin().mul(4)), -4 * direction)
        near(r.sin().mul(3).add(r.cos().mul(4)), 3 * direction)
        near(r.cos().mul(2).add(1), 1)
        near(r.sin().mul(2).add(3), 3 + 2 * direction)
        near(r.abs().mul(2), piRef)
        near(rad(String(direction * 360)).abs().mul(2), new Ref(piRef).mul(4))
      }
    })
  })
}
