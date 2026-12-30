import { Application, Graphics, RendererType } from 'pixi.js'
import { box, commands, fit, grid, pan, resize, world, xy, zoom, type Item, type Target, type XY, type Camera } from './index.ts'
import { guarded } from './events.ts'

const colors = {
  board: 0x7f9cff, outline: 0x59e2e1, lead: 0xffb458, Top: 0x49d6a2, Bottom: 0xf188a5,
  Soldermask_Top: 0xba8bff, Soldermask_Bottom: 0x648aff, Pastemask_Top: 0xff8072, Pastemask_Bottom: 0xffeb79,
  Internal: 0x60c4ff, Drill: 0xe1f0ff, land: 0x49d6a2
}
export type Status = { scale: number, cursor?: XY, limited: boolean }
export function mount(host: HTMLElement, items: readonly Item[], status: (v: Status) => void, fail: (message: string) => void) {
  const app = new Application()
  const abort = new AbortController()
  const { signal } = abort
  let observer: ResizeObserver | undefined
  let initialized = false, disposed = false, pending = true, limited = false
  let camera: Camera = { x: 0, y: 0, scale: 40 }, size = xy(0, 0)
  let selection: Target | undefined, pointer: XY | undefined, drag: { id: number, p: XY } | undefined
  const canvas = document.createElement('canvas')
  const boxes = items.map(i => box(i.bounds))
  function release() {
    const id = drag?.id
    drag = undefined
    if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
  }
  // Destroy only this view. Passing true releases global Pixi pools used by concurrent mounts.
  function dispose() {
    if (disposed) return
    disposed = true
    abort.abort()
    observer?.disconnect()
    release()
    canvas.remove()
    if (initialized) app.destroy({ removeView: true }, { children: true, context: true })
  }
  function error(reason: unknown) {
    if (disposed) return
    dispose()
    fail(String(reason))
  }
  function report() {
    status({ scale: camera.scale, limited, cursor: pointer ? world(camera, pointer) : undefined })
  }
  function draw() {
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
      const lines = grid(camera, size)
      const paths = commands(items, camera, selection)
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
      report()
    } catch (reason) { error(reason) }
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
    await app.init({
      canvas, preference: 'webgl', autoStart: false, autoDensity: true, resolution: devicePixelRatio,
      background: 0x0c1623, antialias: true, width: 1, height: 1
    })
    initialized = true
    if (disposed) { app.destroy({ removeView: true }, { children: true, context: true }); return }
    if (app.renderer.type !== RendererType.WEBGL) throw new Error('WebGL unavailable')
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
    listen('mousedown', e => { if (e.button === 1) e.preventDefault() })
    listen('pointerdown', e => {
      if (e.button !== 1 || drag) return
      e.preventDefault()
      const p = local(e)
      canvas.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, p }
    })
    listen('pointermove', e => {
      const p = local(e)
      pointer = p.x >= 0 && p.y >= 0 && p.x < size.x && p.y < size.y ? p : undefined
      if (drag?.id === e.pointerId) {
        if (!(e.buttons & 4)) { release(); return }
        camera = pan(camera, p.x - drag.p.x, p.y - drag.p.y)
        drag.p = p
        draw()
      } else report()
    })
    listen('pointerleave', () => { pointer = undefined; report() })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      listen(type, e => { if (e.pointerId === drag?.id) release() })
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
  return { dispose, select(target?: Target) { selection = target; draw() }, fit() { pending = true; draw() } }
}
