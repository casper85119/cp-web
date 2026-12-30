import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ResizeAnchor } from '@cp-web/geometry-core'
import { center, fields, propertySession, type Editor, type Field } from './property.ts'
import type { Row } from './scene.ts'

export function PropertyEditor({ editor, row, disabled }: { editor: Editor, row: Row, disabled: boolean }) {
  const [session] = useState(() => propertySession(editor, row))
  const [anchor, setAnchor] = useState<ResizeAnchor>(center)
  useLayoutEffect(() => session.attach(), [session])
  const draft = useSyncExternalStore(session.subscribe, session.snapshot)
  const groups = fields(row)
  return <div className="properties">
    {Object.entries(groups).map(([title, group]) => group.length > 0 && <section key={title}>
      <h3>{title}</h3>
      {group.map(field => {
        const { label, value } = field
        const display = draft.label === label ? draft : draft.rejected.find(item => item.label === label)
        const error = display?.error
        const errorId = 'field-error-' + label.replaceAll(' ', '-')
        const props = { disabled: disabled || field.disabled, 'aria-label': label,
          'aria-invalid': !!error, 'aria-describedby': error ? errorId : undefined }
        return <div key={label}>
          <label><span>{label}</span>
            {!field.operation ? <output>{value}</output> :
              field.checkbox ? <input {...props} type="checkbox" checked={value === 'true'}
                onChange={e => session.immediate(field, String(e.target.checked))} /> :
              field.options ? <select {...props} value={value} onChange={e => session.immediate(field, e.target.value)}>
                {field.options.map(type => <option key={type}>{type}</option>)}
              </select> :
              <TextField {...props} field={field} anchor={anchor} session={session}
                text={display?.text ?? value} />}
          </label>
          {error && <div id={errorId} className="field-error" role="alert">{error}</div>}
        </div>
      })}
    </section>)}
    {groups.Shape.length > 0 && <section>
      <h3>Resize Anchor</h3>
      <div className="anchors" role="group" aria-label="Local Coordinate">
        {(['top', 'center', 'bottom'] as const).map(y =>
          (['left', 'center', 'right'] as const).map(x =>
            <button key={x+y} disabled={disabled || row.locked} aria-label={y + ' ' + x}
              aria-pressed={anchor.x === x && anchor.y === y}
              onClick={() => { session.finish(); setAnchor({ x, y }) }}>●</button>))}
      </div>
      <p>Local Coordinate</p>
    </section>}
  </div>
}

function TextField({ field, anchor, session, text, ...props }: {
  field: Field, anchor: ResizeAnchor, session: ReturnType<typeof propertySession>, text: string
}) {
  const submit = useRef<(() => void) | undefined>(undefined)
  return <input {...props} value={text} spellCheck={false}
    onChange={e => { submit.current = session.change(field, e.target.value, anchor) }}
    onBlur={() => submit.current?.()}
    onKeyDown={e => {
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return
      if (e.key === 'Escape') session.cancel(field.label)
      if (e.key === 'Enter' && !e.repeat) submit.current?.()
    }} />
}
