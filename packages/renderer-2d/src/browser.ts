import { Application, Container, Text, TextStyle, Graphics, RendererType } from 'pixi.js'
import { boxTest, hitTest, type PickHandler, box, prepare, fit, type Status, pan, resize, world, xy, zoom, type PinLabel, type Item, type Target, type XY, type Camera } from './index.ts'
import { guarded } from './events.ts'

const colors = {
  board: 0x7f9cff, outline: 0x59e2e1, lead: 0xffb458, Top: 0x49d6a2, Bottom: 0xf188a5,
  Soldermask_Top: 0xba8bff, Soldermask_Bottom: 0x648aff, Pastemask_Top: 0xff8072, Pastemask_Bottom: 0xffeb79,
  Internal: 0x60c4ff, Drill: 0xe1f0ff, land: 0x49d6a2
}
export type { Status } from './index.ts'
export function mount(host: HTMLElement, items: readonly Item[], status: (v: Status) => void, fail: (message: string) => void, pick: PickHandler, selection: readonly Target[], labels: readonly PinLabel[] = []) {
  const app = new Application()
  const abort = new AbortController()
  const { signal } = abort
  let context: WebGLRenderingContext | WebGL2RenderingContext | undefined
  let observer: ResizeObserver | undefined
  let initialized = false, disposed = false, pending = true, limited = false
  let camera: Camera = { x: 0, y: 0, scale: 40 }, size = xy(0, 0)
  type Frame = ReturnType<typeof prepare>
  let pinStyle: TextStyle | undefined
  let layer: Container<Text> | undefined
  let resolution = 0
  let maxTextureSize = 0
  let accepted: Frame | undefined
  type Gesture = {
    id: number, start: XY, frame: Frame, rect: DOMRect, dpr: number,
    mode: 'blank' | 'object' | 'box'
  }
  let gesture: Gesture | undefined
  const overlay = document.createElement('div')
  overlay.setAttribute('aria-hidden', 'true')
  overlay.style.cssText = 'position:absolute;pointer-events:none;box-sizing:border-box'
  let layoutFrame: number | undefined
  let pointer: XY | undefined, drag: { id: number, p: XY } | undefined
  const canvas = document.createElement('canvas')
  let boxes = items.map(i => box(i.bounds))
  function cancelGesture() {
    const id = gesture?.id
    gesture = undefined
    if (layoutFrame !== undefined) cancelAnimationFrame(layoutFrame)
    layoutFrame = undefined
    overlay.remove()
    if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
  }
  function current(g: Gesture) {
    const r = canvas.getBoundingClientRect()
    return g.frame === accepted && ready() && g.dpr === devicePixelRatio &&
      g.rect.left === r.left && g.rect.top === r.top && g.rect.width === r.width && g.rect.height === r.height
  }
  function checkLayout() {
    if (gesture && !current(gesture)) cancelGesture()
  }
  // Sibling reflow can move the canvas without a resize or attribute mutation.
  // Check position only during capture, without scheduling any WebGL redraw.
  const watchLayout = guarded(signal, error, () => {
    checkLayout()
    if (gesture) layoutFrame = requestAnimationFrame(watchLayout)
  })
  function release() {
    cancelGesture()
    const id = drag?.id
    drag = undefined
    if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
  }
  // Destroy only this view. Passing true releases global Pixi pools used by concurrent mounts.
  function dispose() {
    if (disposed) return
    disposed = true
    accepted = undefined
    abort.abort()
    observer?.disconnect()
    release()
    canvas.remove()
    if (initialized) app.destroy({ removeView: true }, { children: true, context: true })
    pinStyle?.destroy()
  }
  function error(reason: unknown) {
    if (disposed) return
    try { dispose() } finally { fail(String(reason)) }
  }
  let unavailable: string | undefined
  function report() {
    status({ scale: camera.scale, limited, cursor: pointer ? world(camera, pointer) : undefined, unavailable })
  }
  function draw() {
    cancelGesture()
    if (!initialized || disposed) return
    if (!host.clientWidth || !host.clientHeight) {
      unavailable = 'Empty viewport'
      report()
      return
    }
    try {
      const next = xy(host.clientWidth, host.clientHeight)
      const fitted = pending ? fit(next, boxes) : undefined
      const view = fitted?.camera ?? (next.x !== size.x || next.y !== size.y ? resize(camera, size, next) : camera)
      const frame = prepare(items, view, next, selection, labels)
      let pins
      try {
        pins = preparePins(frame, labels)
      } catch (reason) {
        // A different DPR may exceed the texture budget of an accepted label.
        if (!accepted) throw reason
        unavailable = String(reason)
        report()
        return
      }
      try {
        camera = view
        if (fitted) limited = fitted.limited
        pending = false
        size = next
        if (app.screen.width !== size.x || app.screen.height !== size.y || app.renderer.resolution !== devicePixelRatio) {
          app.renderer.resize(size.x, size.y, devicePixelRatio)
        }
        paint(frame, pins.container)
      } finally { pins.release() }
      accepted = frame
      unavailable = undefined
      report()
    } catch (reason) { error(reason) }
  }
  function preparePins(frame: Frame, next: readonly PinLabel[]) {
    if (layer && next === labels && resolution === devicePixelRatio) {
      return { container: layer, release() {} }
    }
    const container = new Container<Text>({ eventMode: 'none' })
    const textures = app.renderer.canvasText
    const keys: string[] = []
    // Hold temporary references until Pixi's render pipe owns the painted Text.
    function release() {
      if (!disposed) for (const key of keys) textures.decreaseReferenceCount(key)
      if (container !== layer) container.destroy({ children: true })
    }
    try {
      for (const { text } of frame.labels) {
        const pin = container.addChild(new Text({
          text, resolution: devicePixelRatio, anchor: 0.5, eventMode: 'none',
          style: pinStyle ??= new TextStyle({
            fontFamily: 'sans-serif', fontSize: 12, lineHeight: 18, fill: 0xffffff,
            stroke: { color: 0x0c1623, width: 2 }, padding: 2,
            align: 'center', wordWrap: false, whiteSpace: 'pre'
          })
        }))
        // CanvasTextGenerator rounds padded CSS dimensions before applying DPR.
        for (const extent of [pin.width, pin.height]) {
          if (!(Math.ceil(extent + 2 * pin.style.padding) * pin.resolution <= maxTextureSize)) {
            throw new RangeError('Pin number exceeds WebGL texture limit (' + maxTextureSize + ' px)')
          }
        }
        textures.getManagedTexture(pin)
        keys.push(pin.styleKey)
      }
      return { container, release }
    } catch (reason) {
      release()
      throw reason
    }
  }
  function paint({ lines, paths, labels: projected }: Frame, container: Container<Text>) {
    const g = app.stage.getChildAt<Graphics>(0).clear()
    for (const x of lines.x) g.moveTo(x, 0).lineTo(x, size.y)
    for (const y of lines.y) g.moveTo(0, y).lineTo(size.x, y)
    g.stroke({ color: 0x203043, width: 1 })
    const { x, y } = camera
    const insideX = x >= 0 && x <= size.x, insideY = y >= 0 && y <= size.y
    if (insideX) g.moveTo(x, 0).lineTo(x, size.y).stroke({ color: 0x367567, width: 1 })
    if (insideY) g.moveTo(0, y).lineTo(size.x, y).stroke({ color: 0x884754, width: 1 })
    if (insideX && insideY) g.circle(x, y, 3).fill(0xffffff)
    for (const { path, fill, item, highlight } of paths) {
      const color = colors[item.type ?? item.kind]
      g.poly(path.flatMap(p => [p.x, p.y]), true)
      if (fill) g.fill({ color, alpha: 0.28 })
      g.stroke({ color: highlight ? 0xfffa93 : color, width: highlight ? 3 : 1.5, join: 'round' })
    }
    if (container !== layer) {
      layer?.destroy({ children: true })
      layer = app.stage.addChild(container)
      resolution = devicePixelRatio
    }
    projected.forEach(({ position }, index) => container.children[index].position.copyFrom(position))
    app.render()
  }
  function ready() {
    if (!disposed && context?.isContextLost()) error('WebGL context lost')
    return !unavailable && !!accepted && initialized && !disposed && !pending && canvas.parentNode === host &&
      size.x > 0 && size.y > 0 && size.x === host.clientWidth && size.y === host.clientHeight &&
      app.renderer.resolution === devicePixelRatio
  }
  function accept(next: readonly Item[], target: readonly Target[], nextLabels: readonly PinLabel[]) {
    if (!ready()) throw new Error('Renderer not ready')
    const view = camera
    // Preparation errors propagate before modifying the live stage.
    const frame = prepare(next, view, size, target, nextLabels)
    const pins = preparePins(frame, nextLabels)
    if (!ready() || view !== camera) {
      pins.release()
      throw new Error('Viewport changed')
    }
    try {
      paint(frame, pins.container)
      if (!ready() || camera !== view) {
        error('Renderer changed during draw')
        return false
      }
      cancelGesture()
      accepted = frame
      labels = nextLabels
      items = next
      boxes = frame.boxes
      selection = target
      return true
    } catch (reason) {
      error(reason)
      return false
    } finally { pins.release() }
  }
  function local(e: MouseEvent) {
    const rect = canvas.getBoundingClientRect()
    return xy(e.clientX - rect.left, e.clientY - rect.top)
  }
  function listen<K extends keyof HTMLElementEventMap>(type: K, handler: (event: HTMLElementEventMap[K]) => void) {
    canvas.addEventListener(type, guarded(signal, error, handler), { signal, passive: false })
  }
  async function init() {
    if (!window.WebGLRenderingContext) throw new Error('WebGL unavailable')
    canvas.addEventListener('webglcontextlost', () => error('WebGL context lost'), { signal })
    await app.init({
      canvas, preference: 'webgl', autoStart: false, autoDensity: true, resolution: devicePixelRatio,
      background: 0x0c1623, antialias: true, width: 1, height: 1
    })
    initialized = true
    if (disposed) { app.destroy({ removeView: true }, { children: true, context: true }); return }
    if (app.renderer.type !== RendererType.WEBGL) throw new Error('WebGL unavailable')
    if (!('gl' in app.renderer)) throw new Error('WebGL unavailable')
    context = app.renderer.gl
    maxTextureSize = context.getParameter(context.MAX_TEXTURE_SIZE)
    app.stage.addChild(new Graphics())
    host.append(canvas)
    listen('wheel', e => {
      e.preventDefault()
      cancelGesture()
      const p = local(e)
      camera = zoom(camera, p, e.deltaY, e.deltaMode, size.y)
      pointer = p
      limited = false
      draw()
    })
    listen('mousedown', e => {
      if (e.button !== 0) cancelGesture()
      if (e.button === 1) e.preventDefault()
    })
    listen('pointerdown', e => {
      if (app.renderer.resolution !== devicePixelRatio) draw()
      cancelGesture()
      if (drag || e.pointerType !== 'mouse' || !e.isPrimary) return
      if (e.button === 0 && e.buttons === 1 && accepted && ready()) {
        const rect = canvas.getBoundingClientRect(), start = local(e)
        if (start.x < 0 || start.y < 0 || start.x >= rect.width || start.y >= rect.height) return
        const result = hitTest(accepted.paths, start)
        if (result.kind === 'invalid') {
          const frame = accepted
          pick(result, e, () => accepted === frame && ready())
          return
        }
        canvas.setPointerCapture(e.pointerId)
        gesture = { id: e.pointerId, start, frame: accepted, rect, dpr: devicePixelRatio,
          mode: result.kind === 'hit' ? 'object' : 'blank' }
        layoutFrame = requestAnimationFrame(watchLayout)
        return
      }
      if (e.button !== 1) return
      e.preventDefault()
      const p = local(e)
      canvas.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, p }
    })
    function advance(g: Gesture, e: PointerEvent) {
      if (!current(g) || !e.isPrimary || e.pointerType !== 'mouse') return false
      for (const sample of [...(e.getCoalescedEvents?.() ?? []), e]) {
        if (sample !== e && sample.buttons !== 1) return false
        const p = local(sample)
        if (Math.hypot(p.x - g.start.x, p.y - g.start.y) > 4) {
          if (g.mode === 'object') return false
          g.mode = 'box'
        }
      }
      return true
    }
    function clamp(p: XY) {
      return xy(Math.max(0, Math.min(size.x, p.x)), Math.max(0, Math.min(size.y, p.y)))
    }
    function preview(start: XY, end: XY) {
      const window = end.x > start.x
      Object.assign(overlay.style, {
        left: Math.min(start.x, end.x) + 'px', top: Math.min(start.y, end.y) + 'px',
        width: Math.abs(end.x - start.x) + 'px', height: Math.abs(end.y - start.y) + 'px',
        border: window ? '2px solid #469aff' : '2px dashed #38df93',
        background: window ? '#469aff29' : '#38df9329'
      })
      if (!overlay.parentNode) host.append(overlay)
    }
    listen('pointermove', e => {
      const g = gesture
      if (g?.id === e.pointerId) {
        if (e.buttons !== 1 || !advance(g, e)) cancelGesture()
        else if (g.mode === 'box') preview(g.start, clamp(local(e)))
      }
      const p = local(e)
      pointer = p.x >= 0 && p.y >= 0 && p.x < size.x && p.y < size.y ? p : undefined
      if (drag?.id === e.pointerId) {
        if (!(e.buttons & 4)) { release(); return }
        camera = pan(camera, p.x - drag.p.x, p.y - drag.p.y)
        drag.p = p
        draw()
      } else if (app.renderer.resolution !== devicePixelRatio) {
        // Some environments change DPR without a resize or media-query event.
        draw()
      } else report()
    })
    listen('pointerleave', () => { pointer = undefined; report() })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      listen(type, e => {
        if (e.pointerId === drag?.id) release()
        if (type === 'pointerup' && app.renderer.resolution !== devicePixelRatio) draw()
        if (!gesture || gesture.id !== e.pointerId) return
        const g = gesture
        cancelGesture()
        if (type !== 'pointerup' || e.button !== 0 || e.buttons !== 0 || !advance(g, e)) return
        const p = local(e)
        if (g.mode === 'box') {
          const end = clamp(p)
          if (g.start.x === end.x || g.start.y === end.y) return
          pick(boxTest(g.frame.paths, g.start, end), e, () => current(g))
        } else if (p.x >= 0 && p.y >= 0 && p.x < g.rect.width && p.y < g.rect.height) {
          pick(hitTest(g.frame.paths, p), e, () => current(g))
        }
      })
    }
    window.addEventListener('keydown', guarded<KeyboardEvent>(signal, error, e => {
      if (gesture && e.key === 'Escape') cancelGesture()
    }), { signal })
    window.addEventListener('scroll', guarded(signal, error, checkLayout), { signal, capture: true })
    window.addEventListener('blur', guarded(signal, error, release), { signal })
    window.addEventListener('resize', draw, { signal })
    function watchResolution() {
      matchMedia('(resolution: ' + devicePixelRatio + 'dppx)').addEventListener('change', guarded(signal, error, () => {
        draw()
        if (!disposed) watchResolution()
      }), { once: true, signal })
    }
    watchResolution()
    observer = new ResizeObserver(draw)
    observer.observe(host)
    draw()
  }
  queueMicrotask(() => { if (!disposed) void init().catch(error) })
  return { dispose, ready, accept, fit() { cancelGesture(); pending = true; draw() } }
}
