import { decimal as d } from '@cp-web/shared'
import { createEnvironmentSettings, createObjectId, createPadstackLayerId, point2D, type FootprintObject, type LayerType, type Shape } from '@cp-web/domain-model'
import { createBoard, createOutline, createLead, createLand, createPadstackLayer, createObjectCollection } from '@cp-web/application-core'
import { placeShape, transform2D, createDShape, createCircle, createOblong, createRectangle } from '@cp-web/geometry-core'

export const environment = createEnvironmentSettings()
export const samples = ['IC Package', 'Shape Gallery'] as const
export type Sample = typeof samples[number]
const size = (w: string, h: string) => ({ width: d(w), height: d(h) })
const frame = (x: string, y: string, r = '0') => transform2D(point2D(d(x), d(y)), d(r))
const rect = (w: string, h: string) => createRectangle(size(w, h))
const circle = (r: string) => createCircle({ radius: d(r) })

export function build(sample: Sample) {
  let serial = sample === samples[0] ? 0 : 100
  const uuid = () => '871e7fca-6804-43de-904a-' + String(++serial).padStart(12, '0')
  const common = (name: string) => ({ id: createObjectId(uuid()), name })
  const layer = (type: LayerType, shape: Shape, visible = true, transform = frame('0', '0')) =>
    createPadstackLayer({ id: createPadstackLayerId(uuid()), type, shape, visible, transform })
  const objects: FootprintObject[] = []
  if (sample === samples[0]) {
    objects.push(createBoard({ ...common('Board perimeter'), placedShape: placeShape(rect('12', '9'), frame('0', '0')) }),
      createOutline({ ...common('Package body'), placedShape: placeShape(rect('5', '6'), frame('0', '0')) }),
      createOutline({ ...common('Pin 1 mark'), placedShape: placeShape(circle('0.27'), frame('-1.8', '2.25')) }))
    for (const [i, y] of ['2.25', '0.75', '-0.75', '-2.25'].entries()) {
      for (const left of [true, false]) {
        const pinNumber = String(left ? i + 1 : 8 - i)
        objects.push(createLead({
          ...common('Lead ' + pinNumber), pinNumber,
          placedShape: placeShape(rect('1.8', '0.52'), frame(left ? '-3.4' : '3.4', y))
        }),
          createLand({
            ...common('Pad ' + pinNumber), pinNumber, transform: frame(left ? '-4.2' : '4.2', y),
            layers: [layer('Top', rect('1.6', '0.84')), layer('Soldermask_Top', rect('1.8', '1.04'))]
          }))
      }
    }
  } else {
    objects.push(createBoard({ ...common('Gallery frame'), placedShape: placeShape(rect('20', '14'), frame('0', '0')) }))
    const upper = [rect('3', '2'), circle('1.35'), createOblong(size('3.6', '1.7')), createOblong(size('1.7', '3.6'))]
    for (const [i, direction] of (['left', 'right', 'top', 'bottom'] as const).entries()) {
      const x = ['-7.5', '-2.5', '2.5', '7.5'][i]
      objects.push(createOutline({
        ...common(['Rectangle', 'Circle', 'Horizontal slot', 'Vertical slot'][i]),
        locked: i === 0, placedShape: placeShape(upper[i], frame(x, '4.5', ['30', '90', '0', '0'][i]))
      }),
        createLead({ ...common('D · ' + direction), placedShape: placeShape(createDShape({ ...size('3', '3'), direction }), frame(x, '0')) }))
    }
    objects.push(createLand({
      ...common('Offset stack'), transform: frame('-7.5', '-4.5', '30'),
      layers: [layer('Top', rect('3', '2')), layer('Bottom', rect('2', '1'), true, frame('0.65', '0.3', '45')), layer('Drill', circle('0.4'))]
    }),
      createLand({
        ...common('Mask stack'), transform: frame('-2.5', '-4.5'),
        layers: [layer('Soldermask_Top', circle('1.55')), layer('Soldermask_Bottom', circle('1.1')), layer('Internal', circle('30'), false)]
      }),
      createLand({
        ...common('Paste stack'), transform: frame('2.5', '-4.5', '-25'),
        layers: [layer('Pastemask_Top', rect('3', '2')), layer('Pastemask_Bottom', rect('2', '1'))]
      }),
      createLand({ ...common('Inner pad'), transform: frame('7.5', '-4.5'), layers: [layer('Internal', circle('1.4'))] }),
      createLand({ ...common('Hidden stack'), visible: false, transform: frame('40', '0'), layers: [layer('Top', circle('1'))] }))
  }
  return createObjectCollection(objects)
}
