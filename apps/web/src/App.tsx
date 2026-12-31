import { AddObject } from './AddObject.tsx'
import { FilterPanel } from './FilterPanel.tsx'
import { same, summary } from './selection.ts'
import { useState, useRef, useEffect, useSyncExternalStore } from 'react'
import { createEditor, toggleFlag } from './editor.ts'
import { PropertyEditor } from './PropertyEditor.tsx'
import { rowKey, type Row } from './scene.ts'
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
  const disabled = !status || !!status.unavailable || !!fatal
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
      <AddObject key={generation} editor={editor} disabled={disabled} fatal={!!fatal} />
      <button disabled={!!(scene.error || fatal)} onClick={() => editor.fit()}>⛶ Zoom Fit</button>
    </header>
    <aside><h2>Object List <small>{scene.collection?.objects.length ?? 0}</small></h2>
      {['outline', 'lead', 'land', 'board'].map(kind => {
        const rows = scene.rows.filter(r => r.object.kind === kind)
        return <section key={kind} className={kind}><h3>{kind}</h3>
          {rows.map(row => <div key={rowKey(row)} className="object-row">
            <button className={row.layer ? 'child' : ''}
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
            </button>
            {(['Visible', 'Locked'] as const).map(flag =>
              <FlagButton key={flag} flag={flag} row={row} disabled={disabled}
                toggle={() => toggleFlag(editor, generation, row, flag)} />)}
          </div>)}
        </section>
      })}
    </aside>
    <main><div ref={host} className="host" onPointerDownCapture={e => {
      // Blur after pointerdown would replace the frame captured by the gesture.
      if (e.button === 0 && e.pointerType === 'mouse') editor.finishDraft()
    }} />
      {failure ? <p role="alert">{failure}</p> : !status ? <p>Loading WebGL…</p> : status.limited ? <p>Scale limit · partial fit</p> : null}
      <FilterPanel key={fatal ? "fatal" : generation} checked={showPins}
        disabled={!status || !!fatal || (!!status.unavailable && !(showPins && status.canHidePins))}
        onChange={editor.setShowPins} />
    </main>
    <aside><h2>Property Editor {details && <small>Read only</small>}</h2>
      {selected.length === 1 ?
        <PropertyEditor key={generation + rowKey(selected[0])} editor={editor} row={selected[0]} disabled={disabled} /> :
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

function FlagButton({ row, flag, disabled, toggle }: {
  row: Row, flag: 'Visible' | 'Locked', disabled: boolean, toggle: () => void
}) {
  const { layer, object: { common } } = row
  const eye = flag === 'Visible'
  const own = layer ?? common
  const checked = eye ? own.visible : own.locked
  const effective = eye ? row.visible : row.locked
  const inherited = layer && (eye ? !common.visible : common.locked)
  const target = layer ? common.name + ' / ' + layer.type : common.name
  const reason = inherited ? (eye ? 'Parent hidden' : 'Parent locked, cannot change lock') : ''
  const description = [reason, 'Own ' + checked, 'Effective ' + effective].filter(Boolean).join(' · ')
  const name = target + ' · ' + flag
  return <button className="flag" role="switch" aria-checked={checked} aria-label={name}
    aria-description={description} title={name + ' — ' + description}
    disabled={disabled || (!!inherited && !eye)} onClick={toggle}
    onKeyDown={e => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault() }}>
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {eye ? <>
        <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" />
        <circle cx="12" cy="12" r="3" />
        {!effective && <path d="M3 3L21 21" />}
      </> : effective ? <g className="locked">
        <path d="M7 11V7a5 5 0 0 1 10 0v4" strokeWidth="2.5" />
        <rect x="3" y="9" width="18" height="13" rx="2" fill="currentColor" stroke="none" />
        <path d="M12 14v3" stroke="#152335" strokeWidth="3" />
      </g> : <g className="unlocked">
        <path d="M13 11V6a4.5 4.5 0 0 1 9 0v1" />
        <rect x="2" y="11" width="14" height="10" rx="2" />
      </g>}
    </svg>
    {inherited && <small aria-hidden="true">↑{checked ? 'on' : 'off'}</small>}
  </button>
}
