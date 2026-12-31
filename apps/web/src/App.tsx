import { same, summary } from './selection.ts'
import { useState, useRef, useEffect, useSyncExternalStore } from 'react'
import { createEditor } from './editor.ts'
import { PropertyEditor } from './PropertyEditor.tsx'
import { rowKey } from './scene.ts'
import { samples, environment } from './samples.ts'
import './App.css'

export function Viewer({ editor }: { editor: ReturnType<typeof createEditor> }) {
  const host = useRef<HTMLDivElement>(null)
  const { scene, selection, status, fatal, rejection, generation, dirty, showPins, pinError } = useSyncExternalStore(editor.subscribe, editor.snapshot)
  const failure = scene.error ?? fatal ?? [rejection, pinError, status?.unavailable].filter(Boolean).join(' · ')
  const selected = scene.rows.filter(row => selection.some(target => same(target, row)))
  const details = selected.length > 1 ? summary(selected) : undefined
  useEffect(() => {
    const node = host.current
    if (!node) return
    void editor.connect(async () => {
      const { mount } = await import('@cp-web/renderer-2d/browser')
      return (...args) => mount(node, ...args)
    })
    return editor.disconnect
  }, [editor, generation])
  const cursor = status?.cursor
  const preview = import.meta.env.CP_PREVIEW
  return <>
    <header><b><span>◈</span> CP Web</b><strong>Geometry Viewer</strong>
      {preview ? <a className="preview" href={`https://github.com/casper85119/cp-web/pull/${preview.pr}`}
        title={preview.sha}>Preview #{preview.pr} · {preview.sha.slice(0, 10)} · Compare SHA on PR</a> : <small>DEMO 0.1</small>}
      {dirty && <small className="dirty">Unsaved changes</small>}
      <select aria-label="Sample" value={scene.sample} onChange={e => {
        const sample = samples.find(s => s === e.target.value)
        if (sample) editor.change(sample, () => window.confirm('Discard unsaved changes?'))
      }}>{samples.map(s => <option key={s}>{s}</option>)}</select>
      <label><input type="checkbox" checked={showPins}
        disabled={!status || !!fatal || (!!status.unavailable && !(showPins && status.canHidePins))}
        onChange={event => editor.setShowPins(event.target.checked)} /> Show Pin Numbers</label>
      <button disabled={!!(scene.error || fatal)} onClick={() => editor.fit()}>⛶ Zoom Fit</button>
    </header>
    <aside><h2>Object List <small>{scene.collection?.objects.length ?? 0}</small></h2>
      {['outline', 'lead', 'land', 'board'].map(kind => {
        const rows = scene.rows.filter(r => r.object.kind === kind)
        return <section key={kind} className={kind}><h3>{kind}</h3>
          {rows.map(row => <button key={rowKey(row)} className={row.layer ? 'child' : ''}
            aria-pressed={selected.includes(row)}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                if (!e.repeat) editor.select(row, e)
              }
            }}
            onClick={e => editor.select(row, e)}>
            {row.layer?.type ?? row.object.common.name}
            {row.primary && <em title="Primary layer" aria-label="Primary layer">★</em>}
            <i>{!row.visible && 'Hidden '}{row.locked && 'Locked'}</i>
          </button>)}
        </section>
      })}
    </aside>
    <main><div ref={host} className="host" onPointerDownCapture={e => {
      // Blur after pointerdown would replace the frame captured by the gesture.
      if (e.button === 0 && e.pointerType === 'mouse') editor.finishDraft()
    }} />
      {failure ? <p role="alert">{failure}</p> : !status ? <p>Loading WebGL…</p> : status.limited ? <p>Scale limit · partial fit</p> : null}
    </main>
    <aside><h2>Property Editor {details && <small>Read only</small>}</h2>
      {selected.length === 1 ?
        <PropertyEditor key={generation + rowKey(selected[0])} editor={editor} row={selected[0]} disabled={!status || !!status.unavailable || !!fatal} /> :
        details ? <dl>{Object.entries(details).map(([key, value]) =>
        <div key={key}><dt>{key}</dt><dd>{String(value) || '—'}</dd></div>)}</dl> :
        <article><strong>No selection</strong><p>Select an object or a layer on the canvas or in the Object List to inspect its properties.</p></article>}
    </aside>
    <footer>{environment.primaryUnit} │ X {cursor ? cursor.x.toFixed(4) : '—'}  Y {cursor ? cursor.y.toFixed(4) : '—'}
      <span>{status?.scale.toFixed(2) ?? '—'} px/mm</span>
      <i>Drag from blank → Window · ← Crossing · Shift add · Ctrl subtract · Alt layer · Wheel zoom · Middle pan</i>
    </footer>
  </>
}
export default function App() {
  const [editor] = useState(() => createEditor(samples[0]))
  return <Viewer editor={editor} />
}
