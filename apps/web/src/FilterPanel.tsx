import { useEffect, useId, useRef, useState } from 'react'

type Props = {
  checked: boolean
  disabled: boolean
  onChange: (checked: boolean) => void
}

export function FilterPanel({ checked, disabled, onChange }: Props) {
  const id = useId()
  const region = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const hovering = useRef(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !region.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [open])

  return <div className="filters" ref={region}
    onPointerEnter={event => {
      if (event.pointerType === 'touch') return
      hovering.current = true
      setOpen(true)
    }}
    onPointerLeave={event => {
      if (event.pointerType === 'touch') return
      hovering.current = false
      if (!event.currentTarget.contains(document.activeElement)) setOpen(false)
    }}
    onBlur={event => {
      if (!hovering.current && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }}
    onKeyDown={event => {
      if (event.key === 'Escape' && open) {
        event.stopPropagation()
        setOpen(false)
        trigger.current?.focus()
      }
    }}>
    <button type="button" ref={trigger} aria-label="Filter" aria-expanded={open} aria-controls={id}
      onClick={event => {
        const touch = event.nativeEvent instanceof PointerEvent && event.nativeEvent.pointerType === 'touch'
        setOpen(touch ? !open : true)
      }}>
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <path d="M3 5h18l-7 8v6l-4 2v-8Z" />
      </svg>
    </button>
    <div id={id} hidden={!open}>
      <strong>FILTER</strong>
      <label><input type="checkbox" checked={checked} disabled={disabled}
        onChange={event => onChange(event.target.checked)} /> Show Pin Numbers</label>
    </div>
  </div>
}
