import { useLayoutEffect, useRef, useState } from 'react'
import { defaults, type CreateDraft } from './creation.ts'
import { layerTypes, type Editor } from './property.ts'
import { environment } from './samples.ts'

type Props = { editor: Editor, disabled: boolean }

export function AddObject({ editor, disabled, fatal }: Props & { fatal: boolean }) {
  const [guard, setGuard] = useState<{ x: number, y: number }>()
  useLayoutEffect(() => {
    if (!guard) return
    const timer = window.setTimeout(() => setGuard(undefined), 450)
    return () => window.clearTimeout(timer)
  }, [guard])
  const [generation, setGeneration] = useState<number>()
  return <>
    <button disabled={disabled} aria-haspopup="dialog"
      onKeyDown={e => { if (e.repeat && e.key === 'Enter') e.preventDefault() }}
      onClick={() => {
        editor.finishDraft()
        if (editor.canEdit()) setGeneration(editor.snapshot().generation)
      }}>Add Object</button>
    {/* Absorb the second press of a double click where Create covered the canvas. */}
    {guard && <span aria-hidden="true" style={{ position: 'fixed', zIndex: 100,
      left: guard.x - 6, top: guard.y - 6, width: 12, height: 12 }} />}
    {generation !== undefined && !fatal && <CreateDialog editor={editor} disabled={disabled}
      generation={generation} guard={setGuard} close={() => setGeneration(undefined)} />}
  </>
}

function CreateDialog({ editor, disabled, generation, close, guard }: Props & { generation: number, guard: (point: { x: number, y: number }) => void, close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const click = useRef<{ x: number, y: number } | undefined>(undefined)
  const composing = useRef(false)
  const [draft, setDraft] = useState<CreateDraft>(defaults)
  const [error, setError] = useState('')
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])

  function choice<K extends 'kind' | 'shape' | 'direction' | 'layer'>(key: K, label: string,
    options: CreateDraft[K][]) {
    return <label>{label}
      <select value={draft[key]} onChange={e => {
        const value = options[e.target.selectedIndex]
        setDraft({ ...draft, [key]: value })
      }}>
        {options.map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
      </select>
    </label>
  }
  function numberField(key: 'width' | 'height' | 'radius' | 'x' | 'y' | 'rotation', label: string) {
    return <label key={key}>{label} ({key === 'rotation' ? '°' : environment.primaryUnit})
      <input inputMode="decimal" value={draft[key]} onChange={e => setDraft({ ...draft, [key]: e.target.value })} />
    </label>
  }
  return <dialog className="create" ref={dialog} aria-labelledby="create-title"
    onCancel={e => { e.preventDefault(); if (!composing.current) close() }}>
    <form autoComplete="off" onCompositionStart={() => { composing.current = true }}
      onCompositionEnd={() => { composing.current = false }}
      onKeyDown={e => {
        e.stopPropagation()
        if (e.key !== 'Enter') return
        if (e.repeat || composing.current || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) {
          e.preventDefault()
        } else if (e.target instanceof HTMLTextAreaElement) {
          e.preventDefault()
          e.currentTarget.requestSubmit()
        }
      }}
      onSubmit={e => {
        e.preventDefault()
        if (!dialog.current?.open || composing.current || disabled) return
        const result = editor.dispatch({ kind: 'create', generation, draft })
        if (!result.ok) click.current = undefined
        if (!result.ok) return setError(result.error ?? 'Could not create object')
        if (click.current) guard(click.current)
        dialog.current.close()
        close()
      }}>
      <h2 id="create-title">Add Object</h2>
      {choice('kind', 'Object Type', ['outline', 'lead', 'land', 'board'])}
      {choice('shape', 'Shape Type', ['rectangle', 'circle', 'oblong', 'dShape'])}
      {draft.shape === 'circle' ? numberField('radius', 'Radius') : <>
        {numberField('width', 'Width')}
        {numberField('height', 'Height')}
      </>}
      {draft.shape === 'dShape' && choice('direction', 'Direction', ['right', 'left', 'top', 'bottom'])}
      {draft.kind === 'land' && choice('layer', 'Primary Layer Type', layerTypes)}
      <h3>World Transform</h3>
      {numberField('x', 'Position X')}
      {numberField('y', 'Position Y')}
      {numberField('rotation', 'Rotation')}
      {(draft.kind === 'lead' || draft.kind === 'land') && <label>Pin Number
        {/* Preserve pasted line breaks for validation even at the end of a pin. */}
        <textarea rows={1} spellCheck={false} value={draft.pinNumber}
          onChange={e => setDraft({ ...draft, pinNumber: e.target.value })}
          onPaste={e => {
            e.preventDefault()
            const input = e.currentTarget
            input.setRangeText(e.clipboardData.getData('text/plain'), input.selectionStart, input.selectionEnd, 'end')
            setDraft({ ...draft, pinNumber: input.value })
          }} />
      </label>}
      {error && <div role="alert">{error}</div>}
      <div className="actions">
        <button type="button" onClick={close}>Cancel</button>
        <button type="submit" disabled={disabled} onClick={e => {
          click.current = e.detail ? { x: e.clientX, y: e.clientY } : undefined
        }}>Create</button>
      </div>
    </form>
  </dialog>
}
