import { useState, useRef, useEffect } from 'react'
import type { Target } from '@cp-web/renderer-2d'
import type { mount, Status } from '@cp-web/renderer-2d/browser'
import { loadSample, properties, rowKey, type Row } from './scene.ts'
import { samples, environment, type Sample } from './samples.ts'
import './App.css'

function Viewer({ scene, change }: { scene: ReturnType<typeof loadSample>, change: (s: Sample) => void }) {
  const host = useRef<HTMLDivElement>(null)
  const adapter = useRef<ReturnType<typeof mount> | null>(null)
  const [selected, select] = useState<Row>()
  const target = useRef<Target | undefined>(undefined)
  const [status, update] = useState<Status>()
  const [failure, fail] = useState(scene.error ?? '')
  useEffect(() => {
    const items = scene.items
    if (!items) return
    let active = true
    void import('@cp-web/renderer-2d/browser').then(({ mount }) => {
      if (!active || !host.current) return
      adapter.current = mount(host.current, items, update, message => {
        update(undefined)
        fail(message)
      })
      adapter.current.select(target.current)
    }).catch(error => {
      if (active) fail(String(error))
    })
    return () => {
      active = false
      adapter.current?.dispose()
      adapter.current = null
    }
  }, [scene])
  const cursor = status?.cursor
  return <>
    <header><b><span>◈</span> CP Web</b><strong>Geometry Viewer</strong><small>DEMO 0.1</small>
      <select aria-label="Sample" value={scene.sample} onChange={e => {
        const sample = samples.find(s => s === e.target.value)
        if (sample) change(sample)
      }}>{samples.map(s => <option key={s}>{s}</option>)}</select>
      <button disabled={!!failure} onClick={() => adapter.current?.fit()}>⛶ Zoom Fit</button>
    </header>
    <aside><h2>Object List <small>{scene.collection?.objects.length ?? 0}</small></h2>
      {['outline', 'lead', 'land', 'board'].map(kind => {
        const rows = scene.rows.filter(r => r.object.kind === kind)
        return <section key={kind} className={kind}><h3>{kind}</h3>
          {rows.map(row => <button key={rowKey(row)} className={row.layer ? 'child' : ''}
            aria-pressed={selected?.id === row.id && selected.layerId === row.layerId}
            onClick={() => {
              target.current = { id: row.id, layerId: row.layerId }
              select(row)
              adapter.current?.select(target.current)
            }}>
            {row.layer?.type ?? row.object.common.name}
            {row.primary && <em title="Primary layer" aria-label="Primary layer">★</em>}
            <i>{!row.visible && 'Hidden '}{row.locked && 'Locked'}</i>
          </button>)}
        </section>
      })}
    </aside>
    <main><div ref={host} className="host" />
      {failure ? <p role="alert">{failure}</p> : !status ? <p>Loading WebGL…</p> : status.limited ? <p>Scale limit · partial fit</p> : null}
    </main>
    <aside><h2>Property Viewer <small>Read only</small></h2>
      {selected ? <dl>{Object.entries(properties(selected)).map(([key, value]) =>
        <div key={key}><dt>{key}</dt><dd>{String(value) || '—'}</dd></div>)}</dl> :
        <article><strong>No selection</strong><p>Select an object or a layer in the Object List to inspect its properties.</p></article>}
    </aside>
    <footer>{environment.primaryUnit} │ X {cursor ? cursor.x.toFixed(4) : '—'}  Y {cursor ? cursor.y.toFixed(4) : '—'}
      <span>{status?.scale.toFixed(2) ?? '—'} px/mm</span>
      <i>Wheel to zoom · Middle drag to pan</i>
    </footer>
  </>
}
export default function App() {
  const [scene, setScene] = useState(() => loadSample(samples[0]))
  return <Viewer key={scene.sample} scene={scene} change={s => setScene(loadSample(s))} />
}
