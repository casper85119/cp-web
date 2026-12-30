import { Application, Graphics, RendererType } from 'pixi.js'
import { hitTest, type PickHandler, box, prepare, fit, type Status, pan, resize, world, xy, zoom, type Item, type Target, type XY, type Camera } from './index.ts'
import { guarded } from './events.ts'

const colors = {
  board: 0x7f9cff, outline: 0x59e2e1, lead: 0xffb458, Top: 0x49d6a2, Bottom: 0xf188a5,
  Soldermask_Top: 0xba8bff, Soldermask_Bottom: 0x648aff, Pastemask_Top: 0xff8072, Pastemask_Bottom: 0xffeb79,
  Internal: 0x60c4ff, Drill: 0xe1f0ff, land: 0x49d6a2
}
export type { Status } from './index.ts'
export function mount(host: HTMLElement, items: readonly Item[], status: (v: Status) => void, fail: (message: string) => void, pick: PickHandler, selection: readonly Target[]) {
  const app = new Application()
  const abort = new AbortController()
  const { signal } = abort
  let context: WebGLRenderingContext | WebGL2RenderingContext | undefined
  let observer: ResizeObserver | undefined
  let initialized = false, disposed = false, pending = true, limited = false
  let camera: Camera = { x: 0, y: 0, scale: 40 }, size = xy(0, 0)
  type Frame = ReturnType<typeof prepare>
  let accepted: Frame | undefined
  let click: { id: number, start: XY, frame: Frame, left: number, top: number } | undefined
  let pointer: XY | undefined, drag: { id: number, p: XY } | undefined
  const canvas = document.createElement('canvas')
  let boxes = items.map(i => box(i.bounds))
  function cancelClick() {
    const id = click?.id
    click = undefined
    if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
  }
  function release() {
    cancelClick()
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
  }
  function error(reason: unknown) {
    if (disposed) return
    try { dispose() } finally { fail(String(reason)) }
  }
  function report() {
    status({ scale: camera.scale, limited, cursor: pointer ? world(camera, pointer) : undefined })
  }
  function draw() {
    cancelClick()
    accepted = undefined
    if (!initialized || disposed || !host.clientWidth || !host.clientHeight) return
    try {
      const next = xy(host.clientWidth, host.clientHeight)
      if (pending) {
        const result = fit(next, boxes)
        if (!result) return
        camera = result.camera
        limited = result.limited
        pending = false
      } else if (next.x !== size.x || next.y !== size.y) camera = resize(camera, size, next)
      size = next
      if (app.screen.width !== size.x || app.screen.height !== size.y || app.renderer.resolution !== devicePixelRatio) {
        app.renderer.resize(size.x, size.y, devicePixelRatio)
      }
      const frame = prepare(items, camera, size, selection)
      paint(frame)
      accepted = frame
      report()
    } catch (reason) { error(reason) }
  }
  function paint({ lines, paths }: ReturnType<typeof prepare>) {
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
    app.render()
  }
  function ready() {
    if (!disposed && context?.isContextLost()) error('WebGL context lost')
    return !!accepted && initialized && !disposed && !pending && canvas.parentNode === host &&
      size.x > 0 && size.y > 0 && size.x === host.clientWidth && size.y === host.clientHeight &&
      app.renderer.resolution === devicePixelRatio
  }
  function accept(next: readonly Item[], target: readonly Target[]) {
    if (!ready()) throw new Error('Renderer not ready')
    const view = camera
    // Preparation errors propagate without touching Pixi or disposing the view.
    const frame = prepare(next, view, size, target)
    if (!ready() || view !== camera) throw new Error('Viewport changed')
    try {
      paint(frame)
      if (!ready() || camera !== view) {
        error('Renderer changed during draw')
        return false
      }
      cancelClick()
      accepted = frame
      items = next
      boxes = frame.boxes
      selection = target
      return true
    } catch (reason) {
      error(reason)
      return false
    }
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
    app.stage.addChild(new Graphics())
    host.append(canvas)
    listen('wheel', e => {
      e.preventDefault()
      const p = local(e)
      camera = zoom(camera, p, e.deltaY, e.deltaMode, size.y)
      pointer = p
      limited = false
      draw()
    })
    listen('mousedown', e => {
      if (e.button !== 0) cancelClick()
      if (e.button === 1) e.preventDefault()
    })
    listen('pointerdown', e => {
      if (app.renderer.resolution !== devicePixelRatio) draw()
      cancelClick()
      if (drag || e.pointerType !== 'mouse' || !e.isPrimary) return
      if (e.button === 0 && e.buttons === 1 && accepted && ready()) {
        const { left, top } = canvas.getBoundingClientRect()
        canvas.setPointerCapture(e.pointerId)
        click = { id: e.pointerId, start: local(e), frame: accepted, left, top }
        return
      }
      if (e.button !== 1) return
      e.preventDefault()
      const p = local(e)
      canvas.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, p }
    })
    function within(start: XY, event: PointerEvent) {
      const p = local(event)
      return Math.hypot(p.x - start.x, p.y - start.y) <= 4
    }
    listen('pointermove', e => {
      const pendingClick = click
      if (pendingClick?.id === e.pointerId && (e.buttons !== 1 || !within(pendingClick.start, e) ||
          e.getCoalescedEvents?.().some(sample => !within(pendingClick.start, sample)))) cancelClick()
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
        if (!click || click.id !== e.pointerId) return
        const { frame, start, left, top } = click
        cancelClick()
        if (type !== 'pointerup' || e.button !== 0 || e.buttons !== 0 ||
            !e.isPrimary || e.pointerType !== 'mouse' || !within(start, e)) return
        const rect = canvas.getBoundingClientRect()
        const p = local(e)
        const current = () => frame === accepted && ready()
        if (left !== rect.left || top !== rect.top || p.x < 0 || p.y < 0 ||
            p.x >= rect.width || p.y >= rect.height || !current()) return
        pick(hitTest(frame.paths, p), e, current)
      })
    }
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
  return { dispose, ready, accept, fit() { pending = true; draw() } }
}
